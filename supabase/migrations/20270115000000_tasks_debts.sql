-- كاشير جازة: المهام والتذكيرات وديون العملاء وسجل العمليات.
--
--   * المهمة ينشئها المالك لموظف أو فرع أو الكل، والموظف يشوف مهامه فقط ويعلّم أنها تمت.
--   * التذكير خاص بالمالك اللي كتبه. قاعدة البيانات تفحص كل دقيقة، وتنادي الموقع فقط إذا حان وقت تذكير.
--   * دين العميل سجل مستقل: ما يدخل في المبيعات ولا الصافي. وما ينحذف ولا يتعدل، الغلط ينلغي بسبب مكتوب.
--   * الكاشير ما يشوف الديون إلا إذا فعّلها المالك، ويشوف فرعه فقط.
--   * الكتابة كلها من الدوال هنا، وكل عملية تنكتب في سجل العمليات.
--   * الملف آمن لو تشغّل أكثر من مرة. شغّله بعد ملف نسيت كلمة المرور (20270114000000).

-- وجود العمود يعني أن الملف تشغّل
alter table public.organizations add column if not exists debts_staff boolean not null default false;

-- ---------------------------------------------------------------- الجداول

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations,
  user_id uuid not null,
  user_name text not null,
  action text not null,
  detail text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists audit_log_org on public.audit_log (org_id, id desc);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  branch_id uuid, -- فاضي مع assignee فاضي = كل الفروع
  assignee uuid,
  assignee_name text not null default '',
  title text not null check (length(btrim(title)) between 2 and 120),
  details text not null default '' check (length(details) <= 1000),
  due_day date,
  request_id uuid not null,
  created_by_name text not null,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  done_by_name text,
  cancelled_at timestamptz,
  unique (org_id, request_id),
  foreign key (branch_id, org_id) references public.branches (id, org_id),
  foreign key (assignee, org_id) references public.profiles (user_id, org_id),
  check (num_nonnulls(done_at, done_by_name) in (0, 2)),
  check (done_at is null or cancelled_at is null)
);
create index if not exists tasks_org on public.tasks (org_id, created_at desc);
create index if not exists tasks_branch on public.tasks (branch_id);
create index if not exists tasks_assignee on public.tasks (assignee);

create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  user_id uuid not null,
  text text not null check (length(btrim(text)) between 2 and 200),
  repeat text not null default '' check (repeat in ('', 'day', 'week', 'month')),
  starts_at timestamptz not null, -- أول موعد، ومنه تنحسب المواعيد المتكررة
  next_at timestamptz, -- فاضي: انتهى وما يتكرر
  due_at timestamptz, -- حان وما قال المالك «تم»
  request_id uuid not null,
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  unique (org_id, request_id),
  foreign key (user_id, org_id) references public.profiles (user_id, org_id)
);
create index if not exists reminders_next on public.reminders (next_at) where closed_at is null;
create index if not exists reminders_user on public.reminders (user_id);

create table if not exists public.debtors (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  branch_id uuid not null,
  name text not null check (length(btrim(name)) between 2 and 100),
  phone text check (phone ~ '^[1-9][0-9]{7,14}$'),
  created_at timestamptz not null default now(),
  unique (id, org_id),
  unique (branch_id, phone),
  foreign key (branch_id, org_id) references public.branches (id, org_id)
);
create index if not exists debtors_org on public.debtors (org_id);

create table if not exists public.debt_entries (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  debtor_id uuid not null,
  kind text not null check (kind in ('debt', 'payment')), -- دين أو سداد
  amount integer not null check (amount between 1 and 10000000),
  note text not null default '' check (length(note) <= 200),
  business_day date not null,
  due_day date check (due_day >= business_day),
  request_id uuid not null,
  created_by uuid not null,
  created_by_name text not null,
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by_name text,
  void_reason text check (length(btrim(void_reason)) between 3 and 300),
  unique (org_id, request_id),
  foreign key (debtor_id, org_id) references public.debtors (id, org_id),
  check (kind = 'debt' or due_day is null),
  check (num_nonnulls(voided_at, voided_by_name, void_reason) in (0, 3))
);
create index if not exists debt_entries_debtor on public.debt_entries (debtor_id, created_at desc);

-- رابط الموقع، يكتبه الخادم نفسه
create table if not exists private.site (one boolean primary key default true check (one), url text not null check (url ~ '^https://[a-z0-9.-]+$'));

-- ---------------------------------------------------------------- الصلاحيات

create or replace function private.debts_on() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can('sell') and exists (select 1 from public.organizations where id = private.my_org() and debts_staff)
$$;
revoke all on function private.debts_on() from public, anon;
grant execute on function private.debts_on() to authenticated;

alter table public.audit_log enable row level security;
alter table public.tasks enable row level security;
alter table public.reminders enable row level security;
alter table public.debtors enable row level security;
alter table public.debt_entries enable row level security;
alter table private.site enable row level security;
revoke all on public.audit_log, public.tasks, public.reminders, public.debtors, public.debt_entries, private.site
  from public, anon, authenticated, service_role;
grant select on public.audit_log, public.tasks, public.reminders, public.debtors, public.debt_entries to authenticated;

drop policy if exists "المالك فقط" on public.audit_log;
create policy "المالك فقط" on public.audit_log for select to authenticated
  using (org_id = (select private.my_org()) and (select private.is_owner()));
drop policy if exists "المالك الكل والموظف مهامه" on public.tasks;
create policy "المالك الكل والموظف مهامه" on public.tasks for select to authenticated
  using (org_id = (select private.my_org()) and ((select private.is_owner()) or assignee = (select auth.uid())
    or (assignee is null and (branch_id is null or branch_id = (select private.my_branch())))));
drop policy if exists "تذكيراته هو" on public.reminders;
create policy "تذكيراته هو" on public.reminders for select to authenticated
  using (org_id = (select private.my_org()) and user_id = (select auth.uid()));
drop policy if exists "المالك الكل والكاشير فرعه إذا تفعّلت" on public.debtors;
create policy "المالك الكل والكاشير فرعه إذا تفعّلت" on public.debtors for select to authenticated
  using (org_id = (select private.my_org()) and ((select private.is_owner())
    or (branch_id = (select private.my_branch()) and (select private.debts_on()))));
drop policy if exists "مثل العميل" on public.debt_entries;
create policy "مثل العميل" on public.debt_entries for select to authenticated
  using (org_id = (select private.my_org()) and exists (select 1 from public.debtors d where d.id = debtor_id));

create or replace function private.audit(me public.profiles, p_action text, p_detail text) returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_log (org_id, user_id, user_name, action, detail) values (me.org_id, me.user_id, me.name, p_action, left(p_detail, 300))
$$;
create or replace function private.riyals(p integer) returns text
language sql immutable set search_path = '' as $$
  select case when p % 100 = 0 then (p / 100)::text else round(p / 100.0, 2)::text end || ' ر.س'
$$;

-- ---------------------------------------------------------------- المهام

create or replace function public.add_task(p_branch_id uuid, p_assignee uuid, p_title text, p_details text, p_due date, p_request_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.active_member(true);
  who public.profiles;
  result uuid;
begin
  if p_assignee is not null then
    select * into who from public.profiles where user_id = p_assignee and org_id = me.org_id and active;
    if not found then raise exception 'not_allowed'; end if;
    p_branch_id := who.branch_id;
  elsif p_branch_id is not null and not exists (select 1 from public.branches where id = p_branch_id and org_id = me.org_id) then
    raise exception 'not_allowed';
  end if;
  if p_due < private.business_day(me.org_id, now()) or p_due > current_date + 730 then raise exception 'invalid_day'; end if;
  insert into public.tasks (org_id, branch_id, assignee, assignee_name, title, details, due_day, request_id, created_by_name)
  values (me.org_id, p_branch_id, who.user_id, coalesce(who.name, ''), btrim(p_title), btrim(coalesce(p_details, '')), p_due, p_request_id, me.name)
  on conflict (org_id, request_id) do nothing returning id into result;
  if result is null then return (select id from public.tasks where org_id = me.org_id and request_id = p_request_id); end if;
  perform private.audit(me, 'أضاف مهمة', btrim(p_title));
  return result;
end $$;

-- الموظف يعلّم مهمته أو يتراجع، والمالك يقدر يلغيها
create or replace function public.set_task(p_id uuid, p_state text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.active_member(false);
  t public.tasks;
begin
  select * into t from public.tasks where id = p_id and org_id = me.org_id and cancelled_at is null and (me.role = 'owner' or assignee = me.user_id
    or (assignee is null and (branch_id is null or branch_id = me.branch_id))) for update;
  if not found or p_state is null or p_state not in ('done', 'open', 'cancelled') or (p_state = 'cancelled' and me.role <> 'owner') then raise exception 'not_allowed'; end if;
  if p_state = (case when t.done_at is null then 'open' else 'done' end) then return; end if;
  update public.tasks set done_at = case when p_state = 'done' then now() end, done_by_name = case when p_state = 'done' then me.name end,
    cancelled_at = case when p_state = 'cancelled' then now() end where id = p_id;
  perform private.audit(me, case p_state when 'done' then 'أنجز مهمة' when 'open' then 'رجّع مهمة' else 'ألغى مهمة' end, t.title);
end $$;

-- ---------------------------------------------------------------- التذكيرات

-- أول موعد بعد الآن. الشهر ينحسب من أول موعد، فتذكير يوم 31 يرجع 31 بعد فبراير
create or replace function private.next_reminder(p_start timestamptz, p_repeat text, p_zone text) returns timestamptz
language plpgsql stable set search_path = '' as $$
declare
  every interval := ('1 ' || p_repeat)::interval;
  n integer := greatest(0, floor(extract(epoch from now() - p_start) / extract(epoch from case p_repeat when 'month' then interval '31 days' else every end))::integer - 1);
  t timestamptz;
begin
  loop
    t := ((p_start at time zone p_zone) + every * n) at time zone p_zone;
    if t > now() then return t; end if;
    n := n + 1;
  end loop;
end $$;

-- p_at بتوقيت المنشأة
create or replace function public.add_reminder(p_text text, p_at timestamp, p_repeat text, p_request_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.active_member(true);
  at timestamptz := p_at at time zone (select timezone from public.organizations where id = me.org_id);
  result uuid;
begin
  select id into result from public.reminders where org_id = me.org_id and request_id = p_request_id;
  if found then return result; end if;
  if at is null or at <= now() or at > now() + interval '2 years' then raise exception 'invalid_time'; end if;
  if (select count(*) from public.reminders where user_id = me.user_id and closed_at is null) >= 100 then raise exception 'too_many'; end if;
  insert into public.reminders (org_id, user_id, text, repeat, starts_at, next_at, request_id)
  values (me.org_id, me.user_id, btrim(p_text), coalesce(p_repeat, ''), at, at, p_request_id) returning id into result;
  perform private.audit(me, 'أضاف تذكيراً', btrim(p_text));
  return result;
end $$;

-- تم: المتكرر ينتظر موعده الجاي، وغيره ينقفل. p_stop يوقفه نهائياً
create or replace function public.close_reminder(p_id uuid, p_stop boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.active_member(true);
  r public.reminders;
begin
  select * into r from public.reminders where id = p_id and user_id = me.user_id and org_id = me.org_id and closed_at is null for update;
  if not found then raise exception 'not_allowed'; end if;
  if p_stop or r.repeat = '' then
    update public.reminders set closed_at = now(), due_at = null, next_at = null where id = p_id;
    perform private.audit(me, case when p_stop then 'أوقف تذكيراً' else 'أنجز تذكيراً' end, r.text);
  else
    update public.reminders set due_at = null,
      next_at = case when next_at <= now() then private.next_reminder(starts_at, repeat, (select timezone from public.organizations where id = me.org_id)) else next_at end
    where id = p_id;
  end if;
end $$;

create or replace function private.devices_of(p_user_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', d.endpoint, 'keys', jsonb_build_object('p256dh', d.p256dh, 'auth', d.auth))), '[]')
  from private.push_devices d join public.profiles p on p.user_id = d.user_id and p.active where d.user_id = p_user_id
$$;
-- الخادم فقط
create or replace function public.member_devices(p_user_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$ select private.devices_of(p_user_id) $$;

-- الخادم فقط: اللي حان وقتها، وكل موعد يطلع مرة وحدة حتى لو تكرر الطلب
create or replace function public.claim_reminders() returns jsonb
language sql security definer set search_path = '' as $$
  with due as (
    select r.id, r.next_at from public.reminders r where r.closed_at is null and r.next_at <= now() order by r.next_at limit 200 for update skip locked
  ), claimed as (
    update public.reminders r set due_at = due.next_at,
      next_at = case when r.repeat <> '' then private.next_reminder(r.starts_at, r.repeat, (select timezone from public.organizations o where o.id = r.org_id)) end
    from due where r.id = due.id returning r.id, r.user_id, r.text
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'text', text, 'devices', private.devices_of(user_id))), '[]') from claimed
$$;

create or replace function public.set_site(p_url text) returns void
language sql security definer set search_path = '' as $$
  insert into private.site (url) values (p_url) on conflict (one) do update set url = excluded.url where private.site.url <> excluded.url
$$;

-- تشتغل كل دقيقة، وما تطلع من قاعدة البيانات إلا إذا فيه تذكير حان وقته
create or replace function private.fire_reminders() returns void
language plpgsql security definer set search_path = '' as $$
declare v_url text := (select url from private.site);
begin
  if v_url is null or not exists (select 1 from public.reminders where closed_at is null and next_at <= now()) then return; end if;
  execute 'select net.http_post(url := $1, body := ''{}''::jsonb, timeout_milliseconds := 20000)' using v_url || '/remind';
end $$;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_cron;
    create extension if not exists pg_net;
    execute $q$select cron.schedule('jaza-reminders', '* * * * *', 'select private.fire_reminders()')$q$;
    execute $q$select cron.schedule('jaza-cron-clean', '20 1 * * *', 'delete from cron.job_run_details where end_time < now() - interval ''2 days''')$q$;
  end if;
exception when others then
  raise notice 'التذكيرات بالوقت ما تفعّلت: %', sqlerrm; -- تبقى تظهر داخل النظام، والشاشة تقول هذا
end $$;

create or replace function public.reminders_scheduled() returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare ok boolean := false;
begin
  if to_regclass('cron.job') is not null then
    execute 'select exists (select 1 from cron.job where jobname = ''jaza-reminders'' and active)' into ok;
  end if;
  return ok;
end $$;

-- الجهاز لأي حساب مفعّل. push_targets تبقى لإدارة جازة فقط
create or replace function public.save_push_device(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.hq_can('any') and not exists (select 1 from public.profiles where user_id = auth.uid() and active) then raise exception 'not_allowed'; end if;
  insert into private.push_devices (endpoint, user_id, p256dh, auth) values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
  delete from private.push_devices where user_id = auth.uid() and endpoint <> p_endpoint and endpoint not in (
    select endpoint from private.push_devices where user_id = auth.uid() and endpoint <> p_endpoint order by created_at desc limit 9);
end $$;

-- ---------------------------------------------------------------- ديون العملاء

create or replace function private.debt_member() returns public.profiles
language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles := private.active_member(false);
begin
  if me.role <> 'owner' and not private.debts_on() then raise exception 'not_allowed'; end if;
  return me;
end $$;

create or replace function private.debt_balance(p_debtor uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case kind when 'debt' then amount else -amount end), 0)::bigint from public.debt_entries where debtor_id = p_debtor and voided_at is null
$$;

create or replace function private.debt_entry(
  me public.profiles, d public.debtors, p_kind text, p_amount integer, p_note text, p_day date, p_due date, p_request_id uuid
) returns void
language plpgsql security definer set search_path = '' as $$
declare today date := private.business_day(me.org_id, now());
begin
  if p_day is null or p_day > today or p_day < date '2020-01-01' or (me.role <> 'owner' and p_day <> today) then raise exception 'invalid_day'; end if;
  if p_kind = 'payment' and p_amount > private.debt_balance(d.id) then raise exception 'over_balance'; end if;
  insert into public.debt_entries (org_id, debtor_id, kind, amount, note, business_day, due_day, request_id, created_by, created_by_name)
  values (me.org_id, d.id, p_kind, p_amount, btrim(coalesce(p_note, '')), p_day, case when p_kind = 'debt' then p_due end, p_request_id, me.user_id, me.name);
  perform private.audit(me, case p_kind when 'debt' then 'سجّل ديناً' else 'سجّل سداد دين' end, d.name || '، ' || private.riyals(p_amount));
end $$;

-- عميل جديد مع أول دين عليه
create or replace function public.add_debtor(
  p_branch_id uuid, p_name text, p_phone text, p_amount integer, p_note text, p_day date, p_due date, p_request_id uuid
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.debt_member();
  d public.debtors;
begin
  select debtor_id into d.id from public.debt_entries where org_id = me.org_id and request_id = p_request_id;
  if found then return d.id; end if;
  if (me.role <> 'owner' and me.branch_id is distinct from p_branch_id)
    or not exists (select 1 from public.branches where id = p_branch_id and org_id = me.org_id) then raise exception 'not_allowed'; end if;
  insert into public.debtors (org_id, branch_id, name, phone) values (me.org_id, p_branch_id, btrim(p_name), nullif(p_phone, ''))
  on conflict (branch_id, phone) do nothing returning * into d;
  if d.id is null then raise exception 'debtor_exists'; end if;
  perform private.debt_entry(me, d, 'debt', p_amount, p_note, p_day, p_due, p_request_id);
  return d.id;
end $$;

create or replace function private.my_debtor(me public.profiles, p_id uuid) returns public.debtors
language plpgsql security definer set search_path = '' as $$
declare d public.debtors;
begin
  select * into d from public.debtors where id = p_id and org_id = me.org_id and (me.role = 'owner' or branch_id = me.branch_id) for update;
  if not found then raise exception 'not_allowed'; end if;
  return d;
end $$;

create or replace function public.add_debt_entry(p_debtor_id uuid, p_kind text, p_amount integer, p_note text, p_day date, p_due date, p_request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.debt_member();
  d public.debtors := private.my_debtor(me, p_debtor_id); -- يقفل العميل، فسدادان معاً ما يتجاوزان الدين
begin
  if exists (select 1 from public.debt_entries where org_id = me.org_id and request_id = p_request_id) then return; end if;
  perform private.debt_entry(me, d, p_kind, p_amount, p_note, p_day, p_due, p_request_id);
end $$;

create or replace function public.edit_debtor(p_id uuid, p_name text, p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.debt_member();
  d public.debtors := private.my_debtor(me, p_id);
begin
  if exists (select 1 from public.debtors where branch_id = d.branch_id and phone = p_phone and id <> p_id) then raise exception 'debtor_exists'; end if;
  update public.debtors set name = btrim(p_name), phone = nullif(p_phone, '') where id = p_id;
  perform private.audit(me, 'عدّل بيانات عميل عليه دين', d.name || case when btrim(p_name) <> d.name then ' إلى ' || btrim(p_name) else '' end);
end $$;

-- الكاشير يلغي اللي سجّله هو في نفس اليوم، والمالك يلغي أي سجل
create or replace function public.void_debt_entry(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.debt_member();
  d public.debtors := private.my_debtor(me, (select debtor_id from public.debt_entries where id = p_id));
  e public.debt_entries;
begin
  update public.debt_entries set voided_at = now(), voided_by_name = me.name, void_reason = private.valid_reason(p_reason)
  where id = p_id and voided_at is null and (me.role = 'owner' or (created_by = me.user_id and business_day = private.business_day(me.org_id, now())))
  returning * into e;
  if not found then raise exception 'not_allowed'; end if;
  if private.debt_balance(d.id) < 0 then raise exception 'negative_balance'; end if;
  perform private.audit(me, case e.kind when 'debt' then 'ألغى ديناً' else 'ألغى سداد دين' end, d.name || '، ' || private.riyals(e.amount) || '، السبب: ' || e.void_reason);
end $$;

-- الأرصدة. RLS تحدد المنشأة والفرع لأن الدالة تشتغل بصلاحية من يناديها.
-- المتأخر: الديون اللي فات موعدها ناقص كل اللي سدده
create or replace function public.debt_list() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.balance desc, x.name), '[]') from (
    select d.id, d.name, d.phone, b.name as branch,
      coalesce(sum(case e.kind when 'debt' then e.amount else -e.amount end), 0)::bigint as balance,
      greatest(0, coalesce(sum(case when e.kind = 'payment' then -e.amount when e.due_day < (select private.my_today()) then e.amount end), 0))::bigint as late,
      max(e.business_day) as last_day
    from public.debtors d join public.branches b on b.id = d.branch_id
    left join public.debt_entries e on e.debtor_id = d.id and e.voided_at is null
    group by d.id, b.name
  ) x
$$;

create or replace function public.set_debts_staff(p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := private.active_member(true);
begin
  update public.organizations set debts_staff = p_on where id = me.org_id and debts_staff <> p_on;
  if found then perform private.audit(me, case when p_on then 'سمح للكاشير بديون العملاء' else 'أوقف ديون العملاء عن الكاشير' end, ''); end if;
end $$;

-- ---------------------------------------------------------------- من يشغّل الدوال

revoke all on function private.audit(public.profiles, text, text), private.riyals(integer), private.next_reminder(timestamptz, text, text), private.devices_of(uuid),
  private.fire_reminders(), private.debt_member(), private.debt_balance(uuid), private.my_debtor(public.profiles, uuid),
  private.debt_entry(public.profiles, public.debtors, text, integer, text, date, date, uuid) from public, anon, authenticated, service_role;
revoke all on function public.add_task(uuid, uuid, text, text, date, uuid), public.set_task(uuid, text), public.add_reminder(text, timestamp, text, uuid),
  public.close_reminder(uuid, boolean), public.member_devices(uuid), public.claim_reminders(), public.set_site(text), public.reminders_scheduled(),
  public.save_push_device(text, text, text), public.add_debtor(uuid, text, text, integer, text, date, date, uuid),
  public.add_debt_entry(uuid, text, integer, text, date, date, uuid), public.edit_debtor(uuid, text, text), public.void_debt_entry(uuid, text),
  public.debt_list(), public.set_debts_staff(boolean) from public, anon, authenticated, service_role;
grant execute on function public.member_devices(uuid), public.claim_reminders(), public.set_site(text) to service_role;
grant execute on function public.add_task(uuid, uuid, text, text, date, uuid), public.set_task(uuid, text), public.add_reminder(text, timestamp, text, uuid),
  public.close_reminder(uuid, boolean), public.reminders_scheduled(), public.save_push_device(text, text, text),
  public.add_debtor(uuid, text, text, integer, text, date, date, uuid), public.add_debt_entry(uuid, text, integer, text, date, date, uuid),
  public.edit_debtor(uuid, text, text), public.void_debt_entry(uuid, text), public.debt_list(), public.set_debts_staff(boolean) to authenticated;

notify pgrst, 'reload schema';
