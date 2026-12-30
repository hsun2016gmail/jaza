-- كاشير جازة: من وين سجّل الموظف حضوره وانصرافه، والمحاولات المرفوضة من خارج الفرع.
--
--   * المكان يظهر للمالك فقط، وينحفظ لحظة الضغط داخل الفرع، وينحذف بعد 90 يوماً.
--   * المحاولة من بعيد تنحفظ مسافتها فقط، بدون مكانها.
--   * الملف آمن لو تشغّل أكثر من مرة. شغّله بعد ملف الحضور (20270108000000).

alter table private.attendance add column if not exists in_lat double precision;
alter table private.attendance add column if not exists in_lng double precision;
alter table private.attendance add column if not exists out_lat double precision;
alter table private.attendance add column if not exists out_lng double precision;
create table if not exists private.attendance_refused (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations,
  user_id uuid not null references public.profiles,
  at timestamptz not null default now(),
  day date not null,
  entering boolean not null, -- حضور أو انصراف
  distance integer not null
);
create index if not exists attendance_refused_user on private.attendance_refused (user_id, day);
create index if not exists attendance_refused_org on private.attendance_refused (org_id);

create or replace function private.spot(p_distance integer, p_lat double precision, p_lng double precision) returns jsonb
language sql immutable set search_path = '' as $$
  select case when p_distance is not null then jsonb_build_object('distance', p_distance, 'lat', p_lat, 'lng', p_lng) end
$$;
revoke all on function private.spot(integer, double precision, double precision) from public, anon, authenticated;

create or replace function public.attend(p_in boolean, p_lat double precision, p_lng double precision, p_accuracy double precision) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.profiles; b public.branches; a private.attendance; s private.shifts; v_day date; v_distance integer;
begin
  -- القفل يمنع تسجيلين من ضغطتين معاً
  select * into me from public.profiles where user_id = auth.uid() and active and role = 'cashier' for update;
  if not found then raise exception 'not_allowed'; end if;
  if p_in is null or p_lat is null or p_lng is null or p_accuracy is null
    or not (p_lat between -90 and 90 and p_lng between -180 and 180 and p_accuracy >= 0) then raise exception 'bad_place'; end if;
  select * into b from public.branches where id = me.branch_id;
  if b.lat is null then return '{"problem": "no_place"}'; end if;
  if p_accuracy > 200 then return '{"problem": "weak"}'; end if;
  v_distance := round(12742000 * asin(least(1, sqrt(
    power(sin(radians(p_lat - b.lat) / 2), 2) + cos(radians(p_lat)) * cos(radians(b.lat)) * power(sin(radians(p_lng - b.lng) / 2), 2)))));
  if v_distance - least(p_accuracy, 50) > b.geo_radius then
    -- المسافة فقط بدون المكان، لأنه مو في الدوام. والضغط المتكرر ينحفظ مرة.
    if not exists (select 1 from private.attendance_refused where user_id = me.user_id and at > now() - interval '5 minutes') then
      insert into private.attendance_refused (org_id, user_id, day, entering, distance) values (me.org_id, me.user_id, private.business_day(me.org_id, now()), p_in, v_distance);
    end if;
    return jsonb_build_object('problem', 'far', 'distance', v_distance);
  end if;

  -- مكان الضغط يبقى 90 يوماً، وبعدها تبقى المسافة والوقت فقط
  update private.attendance set in_lat = null, in_lng = null, out_lat = null, out_lng = null
  where user_id = me.user_id and day < current_date - 90 and (in_lat is not null or out_lat is not null);
  delete from private.attendance_refused where user_id = me.user_id and day < current_date - 90;

  v_day := private.business_day(me.org_id, now());
  select x.* into a from private.attendance x where x.user_id = me.user_id and x.day >= v_day - 1 and private.is_in(x) order by x.in_at desc limit 1;
  if p_in then
    if found then return '{}'; end if; -- انعاد الطلب
    s := private.shift_of(me.user_id, v_day + 1); -- جاء قبل دوام الفجر، واليوم ما بدأ بعد
    if s.starts is not null and private.at_time(me.org_id, me.user_id, v_day + 1, s.starts) - now() between interval '0' and interval '2 hours' then
      v_day := v_day + 1;
    end if;
    insert into private.attendance (org_id, branch_id, user_id, day, in_at, in_distance, in_lat, in_lng)
    values (me.org_id, b.id, me.user_id, v_day, now(), v_distance, p_lat, p_lng);
  elsif found then
    update private.attendance set out_at = greatest(now(), in_at + interval '1 second'), out_distance = v_distance, out_lat = p_lat, out_lng = p_lng where id = a.id;
  elsif not exists (select 1 from private.attendance where user_id = me.user_id and not removed and out_at > now() - interval '2 minutes') then
    return '{"problem": "not_in"}';
  end if;
  return '{}';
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
        'here', private.is_in(a), 'in_at', private.spot(a.in_distance, a.in_lat, a.in_lng), 'out_at', private.spot(a.out_distance, a.out_lat, a.out_lng), 'minutes', floor(extract(epoch from a.out_at - a.in_at) / 60)::int,
        'late', (select greatest(0, floor(extract(epoch from a.in_at - private.at_time(v_org, p.user_id, a.day, s.starts)) / 60))::int
          from private.shift_of(p.user_id, a.day) s where s.starts is not null and extract(dow from a.day)::smallint <> all (s.off_days)),
        'edits', (select jsonb_agg(jsonb_build_object('by', e.by_name, 'reason', e.reason, 'old_in', private.clock(v_org, e.old_in), 'old_out', private.clock(v_org, e.old_out)) order by e.id)
          from private.attendance_edits e where e.attendance_id = a.id)) order by a.in_at), '[]')
      from private.attendance a where a.user_id = p.user_id and not a.removed and a.day >= v_from and a.day < v_to)) order by p.active desc, p.name), '[]')
    from public.profiles p join public.branches b on b.id = p.branch_id
    where p.org_id = v_org and p.role = 'cashier' and (p_user is null or p.user_id = p_user)
      and (p.active or p_user is not null or exists (select 1 from private.attendance a where a.user_id = p.user_id and not a.removed and a.day >= v_from and a.day < v_to)));
end $$;

revoke all on function public.attend(boolean, double precision, double precision, double precision), public.attendance_month(date, uuid) from public, anon, service_role;
grant execute on function public.attend(boolean, double precision, double precision, double precision), public.attendance_month(date, uuid) to authenticated;

notify pgrst, 'reload schema';
