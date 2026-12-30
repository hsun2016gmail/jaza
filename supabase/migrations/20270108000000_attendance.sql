-- كاشير جازة: الحضور والانصراف من جوال الموظف داخل نطاق الفرع.
--
--   * المالك يحدد موقع كل فرع والمسافة المسموحة، ودوام كل موظف وأيام راحته.
--   * الموظف يضغط زراً، والمسافة تنحسب هنا. موقعه ما ينحفظ، المحفوظ كم متراً يبعد عن الفرع.
--   * الوقت من الخادم، فتغيير ساعة الجوال ما يفيد.
--   * التصحيح للمالك فقط ومعه سبب، والوقت القديم يبقى محفوظاً.
--   * تغيير الدوام يبدأ من يومه، وما يغيّر حساب الأيام السابقة.
--   * الملف آمن لو تشغّل أكثر من مرة. شغّله بعد ملف البيجر (20270107000000).

alter table public.branches add column if not exists lat double precision check (lat between -90 and 90);
alter table public.branches add column if not exists lng double precision check (lng between -180 and 180);
alter table public.branches add column if not exists geo_radius integer not null default 100 check (geo_radius between 50 and 1000);
alter table public.branches drop constraint if exists whole_place;
alter table public.branches add constraint whole_place check ((lat is null) = (lng is null));
grant update (lat, lng, geo_radius) on public.branches to authenticated;

create table if not exists private.shifts (
  user_id uuid not null references public.profiles,
  from_day date not null,
  starts time, -- فاضي = توقف الدوام المحدد من هذا اليوم
  ends time,
  off_days smallint[] not null default '{}', -- 0 = الأحد
  primary key (user_id, from_day),
  check ((starts is null) = (ends is null) and (starts is null or starts <> ends))
);
create table if not exists private.attendance (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  branch_id uuid not null references public.branches,
  user_id uuid not null references public.profiles,
  day date not null,
  in_at timestamptz not null,
  out_at timestamptz,
  in_distance integer, -- متر. فاضي إذا سجّله المالك
  out_distance integer,
  edited boolean not null default false,
  removed boolean not null default false,
  check (out_at > in_at)
);
create index if not exists attendance_user on private.attendance (user_id, day);
create index if not exists attendance_org on private.attendance (org_id, day);
create index if not exists attendance_branch on private.attendance (branch_id);
create table if not exists private.attendance_edits (
  id bigint generated always as identity primary key,
  attendance_id uuid not null references private.attendance,
  at timestamptz not null default now(),
  by_name text not null,
  reason text not null check (length(btrim(reason)) between 1 and 200),
  old_in timestamptz,
  old_out timestamptz,
  new_in timestamptz, -- فاضي = انحذف التسجيل
  new_out timestamptz
);
create index if not exists attendance_edits_row on private.attendance_edits (attendance_id);

create or replace function private.shift_of(p_user uuid, p_day date) returns private.shifts
language sql stable security definer set search_path = '' as $$
  select s from private.shifts s where s.user_id = p_user and s.from_day <= p_day order by s.from_day desc limit 1
$$;

-- ساعة من يوم العمل إلى وقت فعلي. بعد منتصف الليل تتبع اليوم السابق، إلا الحضور قبل دوام الفجر بشوي.
create or replace function private.at_time(p_org uuid, p_user uuid, p_day date, p_time time) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select (p_day + p_time + case when p_time < make_time(o.day_start_hour, 0, 0)
      and not coalesce(s.starts >= make_time(o.day_start_hour, 0, 0) and s.starts - p_time <= interval '2 hours', false)
    then interval '1 day' else interval '0' end) at time zone o.timezone
  from public.organizations o left join lateral private.shift_of(p_user, p_day) s on true where o.id = p_org
$$;
create or replace function private.shift_end(p_org uuid, p_user uuid, p_day date) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select e + case when e <= b then interval '1 day' else interval '0' end
  from (select private.at_time(p_org, p_user, p_day, s.starts) b, private.at_time(p_org, p_user, p_day, s.ends) e from private.shift_of(p_user, p_day) s) x
$$;

-- للحين في الدوام؟ إذا نسي الانصراف ينقفل التسجيل بعد 16 ساعة، أو بعد نهاية دوامه بأربع ساعات من يوم سابق.
create or replace function private.is_in(a private.attendance) returns boolean
language sql stable security definer set search_path = '' as $$
  select a.out_at is null and not a.removed and a.in_at > now() - interval '16 hours'
    and (a.day >= private.business_day(a.org_id, now()) or coalesce(now() < private.shift_end(a.org_id, a.user_id, a.day) + interval '4 hours', true))
$$;

create or replace function private.clock(p_org uuid, p_at timestamptz) returns text
language sql stable security definer set search_path = '' as $$
  select to_char(p_at at time zone timezone, 'HH24:MI') from public.organizations where id = p_org
$$;

-- دوام الموظف وتسجيلات يومه، لشاشته هو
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
    'shift', case when s.starts is not null then jsonb_build_object('starts', to_char(s.starts, 'HH24:MI'), 'ends', to_char(s.ends, 'HH24:MI'), 'off', s.off_days) end,
    'today', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'in', private.clock(a.org_id, a.in_at), 'out', private.clock(a.org_id, a.out_at)) order by a.in_at), '[]')
      from private.attendance a where a.user_id = me.user_id and a.day >= v_day and not a.removed));
end $$;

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
    return jsonb_build_object('problem', 'far', 'distance', v_distance);
  end if;

  v_day := private.business_day(me.org_id, now());
  select x.* into a from private.attendance x where x.user_id = me.user_id and x.day >= v_day - 1 and private.is_in(x) order by x.in_at desc limit 1;
  if p_in then
    if found then return '{}'; end if; -- انعاد الطلب
    s := private.shift_of(me.user_id, v_day + 1); -- جاء قبل دوام الفجر، واليوم ما بدأ بعد
    if s.starts is not null and private.at_time(me.org_id, me.user_id, v_day + 1, s.starts) - now() between interval '0' and interval '2 hours' then
      v_day := v_day + 1;
    end if;
    insert into private.attendance (org_id, branch_id, user_id, day, in_at, in_distance) values (me.org_id, b.id, me.user_id, v_day, now(), v_distance);
  elsif found then
    update private.attendance set out_at = greatest(now(), in_at + interval '1 second'), out_distance = v_distance where id = a.id;
  elsif not exists (select 1 from private.attendance where user_id = me.user_id and not removed and out_at > now() - interval '2 minutes') then
    return '{"problem": "not_in"}';
  end if;
  return '{}';
end $$;

create or replace function private.my_staff(p_user uuid) returns public.profiles
language plpgsql stable security definer set search_path = '' as $$
declare p public.profiles;
begin
  if not coalesce(private.is_owner(), false) then raise exception 'not_allowed'; end if;
  select * into p from public.profiles where user_id = p_user and org_id = private.my_org() and role = 'cashier';
  if not found then raise exception 'not_allowed'; end if;
  return p;
end $$;

create or replace function public.set_shift(p_user uuid, p_starts time, p_ends time, p_off smallint[]) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.profiles := private.my_staff(p_user);
begin
  if (p_starts is null) <> (p_ends is null) or p_starts = p_ends or p_off is null
    or not p_off <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[] then raise exception 'bad_shift'; end if;
  insert into private.shifts (user_id, from_day, starts, ends, off_days) values (p.user_id, private.business_day(p.org_id, now()), p_starts, p_ends, p_off)
  on conflict (user_id, from_day) do update set starts = excluded.starts, ends = excluded.ends, off_days = excluded.off_days;
end $$;

-- تصحيح تسجيل (p_id)، أو إضافة ناقص (p_id فاضي)، أو حذفه (p_in فاضي)
create or replace function public.fix_attendance(p_user uuid, p_id uuid, p_day date, p_in time, p_out time, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.profiles := private.my_staff(p_user); a private.attendance; v_day date := p_day; v_in timestamptz; v_out timestamptz; v_name text;
begin
  perform 1 from public.profiles where user_id = p.user_id for update;
  if p_reason is null or length(btrim(p_reason)) not between 1 and 200 then raise exception 'bad_reason'; end if;
  if p_id is not null then
    select * into a from private.attendance where id = p_id and user_id = p.user_id and not removed;
    if not found then raise exception 'not_found'; end if;
    v_day := a.day;
  end if;
  if p_in is null and (p_id is null or p_out is not null) or v_day is null or v_day > private.business_day(p.org_id, now()) then raise exception 'bad_time'; end if;
  select name into v_name from public.profiles where user_id = auth.uid();
  if p_in is not null then
    v_in := private.at_time(p.org_id, p.user_id, v_day, p_in);
    v_out := private.at_time(p.org_id, p.user_id, v_day, p_out);
    if v_out <= v_in then v_out := v_out + interval '1 day'; end if;
    if v_in > now() or v_out > now() or v_out - v_in > interval '20 hours' then raise exception 'bad_time'; end if;
    if exists (select 1 from private.attendance x where x.user_id = p.user_id and not x.removed and x.id is distinct from p_id
      and tstzrange(x.in_at, coalesce(x.out_at, x.in_at + interval '1 second')) && tstzrange(v_in, coalesce(v_out, v_in + interval '1 second'))) then raise exception 'overlap'; end if;
  end if;
  if p_id is null then
    insert into private.attendance (org_id, branch_id, user_id, day, in_at, out_at, edited) values (p.org_id, p.branch_id, p.user_id, v_day, v_in, v_out, true) returning id into p_id;
  elsif v_in is null then
    update private.attendance set removed = true, edited = true where id = p_id;
  else
    update private.attendance set in_at = v_in, out_at = v_out, edited = true where id = p_id;
  end if;
  insert into private.attendance_edits (attendance_id, by_name, reason, old_in, old_out, new_in, new_out) values (p_id, v_name, btrim(p_reason), a.in_at, a.out_at, v_in, v_out);
end $$;

-- حضور الشهر للمالك. p_user لموظف واحد.
create or replace function public.attendance_month(p_month date, p_user uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_org uuid := private.my_org(); v_from date := date_trunc('month', p_month)::date; v_to date;
begin
  if not coalesce(private.is_owner(), false) then raise exception 'not_allowed'; end if;
  v_to := (v_from + interval '1 month')::date;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.user_id, 'name', p.name, 'active', p.active, 'branch', b.name, 'place', b.lat is not null,
    'shifts', (select coalesce(jsonb_agg(jsonb_build_object('from', s.from_day, 'starts', to_char(s.starts, 'HH24:MI'), 'ends', to_char(s.ends, 'HH24:MI'), 'off', s.off_days) order by s.from_day), '[]')
      from private.shifts s where s.user_id = p.user_id and s.from_day < v_to),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'day', a.day, 'in', private.clock(v_org, a.in_at), 'out', private.clock(v_org, a.out_at),
        'here', private.is_in(a), 'minutes', floor(extract(epoch from a.out_at - a.in_at) / 60)::int,
        'late', (select greatest(0, floor(extract(epoch from a.in_at - private.at_time(v_org, p.user_id, a.day, s.starts)) / 60))::int
          from private.shift_of(p.user_id, a.day) s where s.starts is not null and extract(dow from a.day)::smallint <> all (s.off_days)),
        'edits', (select jsonb_agg(jsonb_build_object('by', e.by_name, 'reason', e.reason, 'old_in', private.clock(v_org, e.old_in), 'old_out', private.clock(v_org, e.old_out)) order by e.id)
          from private.attendance_edits e where e.attendance_id = a.id)) order by a.in_at), '[]')
      from private.attendance a where a.user_id = p.user_id and not a.removed and a.day >= v_from and a.day < v_to)) order by p.active desc, p.name), '[]')
    from public.profiles p join public.branches b on b.id = p.branch_id
    where p.org_id = v_org and p.role = 'cashier' and (p_user is null or p.user_id = p_user)
      and (p.active or p_user is not null or exists (select 1 from private.attendance a where a.user_id = p.user_id and not a.removed and a.day >= v_from and a.day < v_to)));
end $$;

revoke all on function private.shift_of(uuid, date), private.at_time(uuid, uuid, date, time), private.shift_end(uuid, uuid, date), private.is_in(private.attendance),
  private.clock(uuid, timestamptz), private.my_staff(uuid) from public, anon, authenticated;
revoke all on function public.my_attendance(), public.attend(boolean, double precision, double precision, double precision), public.set_shift(uuid, time, time, smallint[]),
  public.fix_attendance(uuid, uuid, date, time, time, text), public.attendance_month(date, uuid) from public, anon, service_role;
grant execute on function public.my_attendance(), public.attend(boolean, double precision, double precision, double precision), public.set_shift(uuid, time, time, smallint[]),
  public.fix_attendance(uuid, uuid, date, time, time, text), public.attendance_month(date, uuid) to authenticated;

notify pgrst, 'reload schema';
