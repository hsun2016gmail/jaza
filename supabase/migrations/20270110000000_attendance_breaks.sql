-- كاشير جازة: «طالع مؤقتاً» و«رجعت» خلال الدوام.
--
--   * الخروج ينقبل من أي مكان ويسجّل كم يبعد، والرجوع ما ينقبل إلا داخل نطاق الفرع.
--   * الوقت خارج المحل يظهر للمالك وحده، وما ينقص من ساعات الدوام.
--   * الانصراف يقفل الخروج المفتوح.
--   * الملف آمن لو تشغّل أكثر من مرة. شغّله بعد ملف مكان الحضور (20270109000000).

create table if not exists private.attendance_breaks (
  id bigint generated always as identity primary key,
  attendance_id uuid not null references private.attendance,
  out_at timestamptz not null default now(),
  back_at timestamptz check (back_at >= out_at),
  out_distance integer -- متر. فاضي إذا الجوال ما حدد موقعه
);
create index if not exists attendance_breaks_row on private.attendance_breaks (attendance_id);
create unique index if not exists attendance_breaks_open on private.attendance_breaks (attendance_id) where back_at is null;

create or replace function private.close_break() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update private.attendance_breaks set back_at = greatest(new.out_at, out_at) where attendance_id = new.id and back_at is null;
  return new;
end $$;
drop trigger if exists close_break on private.attendance;
create trigger close_break after update of out_at on private.attendance for each row when (new.out_at is not null) execute function private.close_break();

create or replace function private.breaks_of(a private.attendance) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'out', private.clock(a.org_id, k.out_at), 'back', private.clock(a.org_id, k.back_at),
    'minutes', floor(extract(epoch from k.back_at - k.out_at) / 60)::int, 'distance', k.out_distance) order by k.out_at), '[]')
  from private.attendance_breaks k where k.attendance_id = a.id
$$;

create or replace function public.step_out(p_out boolean, p_lat double precision, p_lng double precision, p_accuracy double precision) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.profiles; b public.branches; a private.attendance; v_distance integer;
begin
  -- القفل يمنع تسجيلين من ضغطتين معاً
  select * into me from public.profiles where user_id = auth.uid() and active and role = 'cashier' for update;
  if not found then raise exception 'not_allowed'; end if;
  if p_out is null or (p_lat is null) <> (p_lng is null) or (p_lat is null) <> (p_accuracy is null) or (p_lat is null and not p_out)
    or not coalesce(p_lat between -90 and 90 and p_lng between -180 and 180 and p_accuracy >= 0, true) then raise exception 'bad_place'; end if;
  select x.* into a from private.attendance x where x.user_id = me.user_id and x.day >= private.business_day(me.org_id, now()) - 1 and private.is_in(x) order by x.in_at desc limit 1;
  if not found then return '{"problem": "closed"}'; end if;
  select * into b from public.branches where id = me.branch_id;
  if b.lat is not null and p_lat is not null then
    v_distance := round(12742000 * asin(least(1, sqrt(
      power(sin(radians(p_lat - b.lat) / 2), 2) + cos(radians(p_lat)) * cos(radians(b.lat)) * power(sin(radians(p_lng - b.lng) / 2), 2)))));
  end if;
  if p_out then
    insert into private.attendance_breaks (attendance_id, out_distance)
    select a.id, case when p_accuracy <= 200 then v_distance end
    where not exists (select 1 from private.attendance_breaks where attendance_id = a.id and back_at is null);
    return '{}';
  end if;
  if b.lat is null then return '{"problem": "no_place"}'; end if;
  if p_accuracy > 200 then return '{"problem": "weak"}'; end if;
  if v_distance - least(p_accuracy, 50) > b.geo_radius then return jsonb_build_object('problem', 'far', 'distance', v_distance); end if;
  update private.attendance_breaks set back_at = now() where attendance_id = a.id and back_at is null;
  return '{}';
end $$;

create or replace function public.my_attendance() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles; s private.shifts; v_day date;
begin
  select * into me from public.profiles where user_id = auth.uid() and active and role = 'cashier';
  if not found then raise exception 'not_allowed'; end if;
  v_day := private.business_day(me.org_id, now());
  s := private.shift_of(me.user_id, v_day);
  return jsonb_build_object(
    'place', (select lat is not null from public.branches where id = me.branch_id),
    'in', (select private.clock(a.org_id, a.in_at) from private.attendance a where a.user_id = me.user_id and a.day >= v_day - 1 and private.is_in(a) order by a.in_at desc limit 1),
    'away', (select private.clock(me.org_id, k.out_at) from private.attendance a join private.attendance_breaks k on k.attendance_id = a.id and k.back_at is null
      where a.user_id = me.user_id and a.day >= v_day - 1 and private.is_in(a) order by a.in_at desc limit 1),
    'shift', case when s.starts is not null then jsonb_build_object('starts', to_char(s.starts, 'HH24:MI'), 'ends', to_char(s.ends, 'HH24:MI'), 'off', s.off_days) end,
    'today', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'in', private.clock(a.org_id, a.in_at), 'out', private.clock(a.org_id, a.out_at), 'breaks', private.breaks_of(a)) order by a.in_at), '[]')
      from private.attendance a where a.user_id = me.user_id and a.day >= v_day and not a.removed));
end $$;

create or replace function public.attendance_month(p_month date, p_user uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_org uuid := private.my_org(); v_from date := date_trunc('month', p_month)::date; v_to date;
begin
  if not coalesce(private.is_owner(), false) then raise exception 'not_allowed'; end if;
  v_to := (v_from + interval '1 month')::date;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.user_id, 'name', p.name, 'active', p.active, 'branch', b.name, 'place', b.lat is not null,
    'shifts', (select coalesce(jsonb_agg(jsonb_build_object('from', s.from_day, 'starts', to_char(s.starts, 'HH24:MI'), 'ends', to_char(s.ends, 'HH24:MI'), 'off', s.off_days) order by s.from_day), '[]')
      from private.shifts s where s.user_id = p.user_id and s.from_day < v_to),
    'refused', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'day', f.day, 'time', private.clock(v_org, f.at), 'entering', f.entering, 'distance', f.distance) order by f.id desc), '[]')
      from private.attendance_refused f where f.user_id = p.user_id and f.day >= v_from and f.day < v_to),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'day', a.day, 'in', private.clock(v_org, a.in_at), 'out', private.clock(v_org, a.out_at),
        'here', private.is_in(a), 'breaks', private.breaks_of(a), 'in_at', private.spot(a.in_distance, a.in_lat, a.in_lng), 'out_at', private.spot(a.out_distance, a.out_lat, a.out_lng), 'minutes', floor(extract(epoch from a.out_at - a.in_at) / 60)::int,
        'late', (select greatest(0, floor(extract(epoch from a.in_at - private.at_time(v_org, p.user_id, a.day, s.starts)) / 60))::int
          from private.shift_of(p.user_id, a.day) s where s.starts is not null and extract(dow from a.day)::smallint <> all (s.off_days)),
        'edits', (select jsonb_agg(jsonb_build_object('by', e.by_name, 'reason', e.reason, 'old_in', private.clock(v_org, e.old_in), 'old_out', private.clock(v_org, e.old_out)) order by e.id)
          from private.attendance_edits e where e.attendance_id = a.id)) order by a.in_at), '[]')
      from private.attendance a where a.user_id = p.user_id and not a.removed and a.day >= v_from and a.day < v_to)) order by p.active desc, p.name), '[]')
    from public.profiles p join public.branches b on b.id = p.branch_id
    where p.org_id = v_org and p.role = 'cashier' and (p_user is null or p.user_id = p_user)
      and (p.active or p_user is not null or exists (select 1 from private.attendance a where a.user_id = p.user_id and not a.removed and a.day >= v_from and a.day < v_to)));
end $$;

revoke all on function private.close_break(), private.breaks_of(private.attendance) from public, anon, authenticated;
revoke all on function public.step_out(boolean, double precision, double precision, double precision), public.my_attendance(), public.attendance_month(date, uuid) from public, anon, service_role;
grant execute on function public.step_out(boolean, double precision, double precision, double precision), public.my_attendance(), public.attendance_month(date, uuid) to authenticated;

notify pgrst, 'reload schema';
