-- كاشير جازة: JAZA HQ، إدارة شركة جازة. مفصولة عن المنشآت المشتركة بصلاحياتها وبياناتها.
--
--   * مالك النظام له كل شيء. موظف الإدارة حسابه مستقل بدون منشأة، وله الصلاحيات اللي يحددها المالك فقط:
--     subscribers بيانات المشتركين، billing الدفعات والتمديد والإيقاف، support المشاكل.
--   * كل عملية حساسة تنكتب في السجل باسم صاحبها، والسجل ما ينعدّل من التطبيق.
--   * دفعات الاشتراك يسجلها المدير يدوياً. الدفعة تمدد آخر يوم وتحوّل المنشأة من تجربة إلى مشترك.
--   * المدير يشوف نشاط المنشأة: آخر عملية وعدد العمليات. ما يشوف مبالغ المبيعات، حسب صفحة الخصوصية.
--   * المالك يرسل مشكلته من التطبيق ويشوف الرد. كل منشأة تشوف رسائلها فقط.
--   * الملف آمن لو تشغّل أكثر من مرة. شغّله بعد ملف التحضير (20270101000000).

alter table public.organizations add column if not exists subscribed boolean not null default false; -- دفع اشتراكاً، مو تجربة

-- جوال وملاحظات يكتبها المدير لنفسه
create table if not exists private.subscriber_info (
  org_id uuid primary key references public.organizations,
  phone text check (phone ~ '^[1-9][0-9]{7,14}$'),
  note text not null default '' check (length(note) <= 1000)
);
create table if not exists private.subscriber_payments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  amount integer not null check (amount between 1 and 100000000), -- هللات
  paid_on date not null,
  months integer not null check (months between 1 and 36),
  until date not null,
  note text not null default '' check (length(note) <= 200),
  request_id uuid not null unique,
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  check (until >= paid_on)
);
create index if not exists subscriber_payments_org on private.subscriber_payments (org_id);
create table if not exists private.hq_members (
  user_id uuid primary key references auth.users,
  name text not null check (length(btrim(name)) between 1 and 100),
  email text not null,
  permissions text[] not null default '{}' check (permissions <@ array['subscribers', 'billing', 'support'] and array_position(permissions, null) is null),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists private.hq_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid,
  user_name text not null,
  subject text not null, -- المنشأة أو الموظف
  action text not null
);
alter table private.hq_members enable row level security;
alter table private.hq_log enable row level security;
revoke all on private.hq_members, private.hq_log from public, anon, authenticated, service_role;
alter table private.subscriber_info enable row level security;
alter table private.subscriber_payments enable row level security;
revoke all on private.subscriber_info, private.subscriber_payments from public, anon, authenticated, service_role;

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  user_name text not null,
  kind text not null check (kind in ('problem', 'question', 'idea')),
  message text not null check (length(btrim(message)) between 5 and 1000),
  reply text not null default '' check (length(reply) <= 1000),
  closed boolean not null default false,
  request_id uuid not null,
  created_at timestamptz not null default now(),
  replied_at timestamptz,
  unique (org_id, request_id)
);
create index if not exists support_tickets_open on public.support_tickets (closed, created_at desc);
alter table public.support_tickets enable row level security;
revoke all on public.support_tickets from public, anon, authenticated, service_role;
grant select on public.support_tickets to authenticated;
drop policy if exists "المالك يشوف رسائل منشأته" on public.support_tickets;
create policy "المالك يشوف رسائل منشأته" on public.support_tickets for select to authenticated
  using (org_id = (select private.my_org()) and (select private.is_owner()));

create or replace function public.open_ticket(p_kind text, p_message text, p_request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := private.active_member(true);
begin
  perform 1 from public.organizations where id = me.org_id for update; -- رسالتان معاً ما تتجاوزان الحد
  if exists (select 1 from public.support_tickets where org_id = me.org_id and request_id = p_request_id) then return; end if;
  if (select count(*) from public.support_tickets where org_id = me.org_id and not closed) >= 10 then raise exception 'too_many_tickets'; end if;
  insert into public.support_tickets (org_id, user_name, kind, message, request_id)
  values (me.org_id, me.name, p_kind, btrim(p_message), p_request_id);
end $$;

-- ---------------------------------------------------------------- الصلاحيات والسجل

create or replace function private.hq_can(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_platform_admin() or exists (
    select 1 from private.hq_members where user_id = auth.uid() and active and (p = any (permissions) or p = 'any'))
$$;

-- null لأي حساب من خارج الإدارة
create or replace function public.hq_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case
    when public.is_platform_admin() then jsonb_build_object('owner', true, 'permissions', array['subscribers', 'billing', 'support'],
      'name', (select name from public.profiles where user_id = auth.uid()))
    else (select jsonb_build_object('owner', false, 'permissions', permissions, 'name', name)
      from private.hq_members where user_id = auth.uid() and active)
  end
$$;

create or replace function private.hq_write(p_subject text, p_action text) returns void
language sql security definer set search_path = '' as $$
  insert into private.hq_log (user_id, user_name, subject, action)
  values (auth.uid(), coalesce(public.hq_me() ->> 'name', ''), p_subject, p_action)
$$;

-- يتأكد من الصلاحية وأن المنشأة مشترك، مو منشأة مالك النظام نفسه. يرجع اسمها للسجل.
create or replace function private.hq_subscriber(p_org_id uuid, p_permission text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare found_name text;
begin
  if not private.hq_can(p_permission) then raise exception 'not_allowed'; end if;
  select o.name into found_name from public.organizations o where o.id = p_org_id and not exists (
    select 1 from public.profiles p join private.platform_admins a on a.user_id = p.user_id where p.org_id = o.id);
  if not found then raise exception 'subscriber_not_found'; end if;
  return found_name;
end $$;

-- كل صاحب صلاحية يوصله اللي يخصه: الدفعات للمالية، والمشاكل للدعم، والفريق والسجل للمالك.
create or replace function public.hq_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.hq_can('any') then raise exception 'not_allowed'; end if;
  return jsonb_build_object(
    'subscribers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id, 'name', o.name, 'owner_id', w.user_id, 'owner_name', w.name, 'owner_email', u.email,
        'phone', coalesce(i.phone, g.phone), 'signed_up', g.phone is not null, 'note', coalesce(i.note, ''),
        'created_at', o.created_at, 'trial_last_day', o.trial_last_day, 'suspended', o.suspended, 'subscribed', o.subscribed,
        'today', d.today, 'activity', o.activity,
        'branches', (select count(*) from public.branches b where b.org_id = o.id and b.active),
        'staff', (select count(*) from public.profiles p where p.org_id = o.id and p.active and p.role = 'cashier'),
        'items', (select count(*) from public.services s where s.org_id = o.id and s.active),
        'last_sale', (select max(business_day) from public.sales s where s.org_id = o.id),
        'sales_7', (select count(*) from public.sales s where s.org_id = o.id and s.voided_at is null and s.business_day > d.today - 7),
        'sales_30', (select count(*) from public.sales s where s.org_id = o.id and s.voided_at is null and s.business_day > d.today - 30)
      ) order by o.created_at desc)
      from public.organizations o
      cross join lateral (select private.business_day(o.id, now()) as today) d
      left join lateral (
        select p.user_id, p.name from public.profiles p where p.org_id = o.id and p.role = 'owner' order by p.created_at limit 1
      ) w on true
      left join auth.users u on u.id = w.user_id
      left join private.signups g on g.org_id = o.id
      left join private.subscriber_info i on i.org_id = o.id
      where not exists (
        select 1 from public.profiles p join private.platform_admins a on a.user_id = p.user_id where p.org_id = o.id)), '[]'),
    'payments', case when private.hq_can('billing') then coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'org_id', p.org_id, 'amount', p.amount, 'months', p.months, 'paid_on', p.paid_on,
        'until', p.until, 'note', p.note, 'voided', p.voided_at is not null) order by p.paid_on desc, p.created_at desc)
      from private.subscriber_payments p), '[]') else '[]' end,
    'tickets', case when private.hq_can('support') then coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'org_id', t.org_id, 'org_name', o.name, 'user_name', t.user_name, 'kind', t.kind,
        'message', t.message, 'reply', t.reply, 'closed', t.closed, 'created_at', t.created_at) order by t.closed, t.created_at desc)
      from (select * from public.support_tickets order by closed, created_at desc limit 300) t
      join public.organizations o on o.id = t.org_id), '[]') else '[]' end,
    'members', case when public.is_platform_admin() then coalesce((
      select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', m.name, 'email', m.email, 'permissions', m.permissions, 'active', m.active)
        order by m.active desc, m.name) from private.hq_members m), '[]') else '[]' end,
    'log', case when public.is_platform_admin() then coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'at', l.at, 'user_name', l.user_name, 'subject', l.subject, 'action', l.action) order by l.id desc)
      from (select * from private.hq_log order by id desc limit 200) l), '[]') else '[]' end);
end $$;

-- ---------------------------------------------------------------- العمليات

create or replace function public.add_subscriber(
  p_user_id uuid, p_org text, p_owner text, p_trial_days integer
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  new_org uuid;
begin
  if not private.hq_can('subscribers') then raise exception 'not_allowed'; end if;
  if p_trial_days is null or p_trial_days not between 1 and 365 then
    raise exception 'invalid_subscriber';
  end if;
  insert into public.organizations (name) values (btrim(p_org)) returning id into new_org;
  update public.organizations set trial_last_day = private.business_day(new_org, now()) + p_trial_days where id = new_org;
  insert into public.profiles (user_id, org_id, role, name) values (p_user_id, new_org, 'owner', btrim(p_owner));
  perform private.hq_write(btrim(p_org), format('أضاف مشتركاً بتجربة %s يوم', p_trial_days));
  return new_org;
end $$;

create or replace function public.set_subscriber(p_org_id uuid, p_trial_last_day date, p_suspended boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  org_name text := private.hq_subscriber(p_org_id, 'billing');
  old public.organizations;
begin
  select * into old from public.organizations where id = p_org_id for update;
  update public.organizations set trial_last_day = p_trial_last_day, suspended = p_suspended where id = p_org_id;
  if old.trial_last_day is distinct from p_trial_last_day then
    perform private.hq_write(org_name, format('غيّر آخر يوم من %s إلى %s',
      coalesce(old.trial_last_day::text, 'بدون مدة'), coalesce(p_trial_last_day::text, 'بدون مدة')));
  end if;
  if old.suspended <> p_suspended then
    perform private.hq_write(org_name, case when p_suspended then 'أوقف المنشأة' else 'فعّل المنشأة' end);
  end if;
end $$;

create or replace function public.record_payment(
  p_org_id uuid, p_amount integer, p_paid_on date, p_months integer, p_until date, p_note text, p_request_id uuid
) returns void
language plpgsql security definer set search_path = '' as $$
declare org_name text := private.hq_subscriber(p_org_id, 'billing');
begin
  insert into private.subscriber_payments (org_id, amount, paid_on, months, until, note, request_id)
  values (p_org_id, p_amount, p_paid_on, p_months, p_until, btrim(p_note), p_request_id)
  on conflict (request_id) do nothing;
  if not found then return; end if; -- نفس الدفعة وصلت مرتين
  update public.organizations set trial_last_day = p_until, subscribed = true, suspended = false where id = p_org_id;
  perform private.hq_write(org_name, format('سجّل دفعة %s ريال، والاشتراك حتى %s', round(p_amount / 100.0, 2), p_until));
end $$;

-- دفعة مسجلة بالغلط: تبقى محفوظة كملغاة وتطلع من الدخل. آخر يوم يعدله الموظف بنفسه.
create or replace function public.void_payment(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare paid private.subscriber_payments;
begin
  if not private.hq_can('billing') then raise exception 'not_allowed'; end if;
  update private.subscriber_payments set voided_at = now() where id = p_id and voided_at is null returning * into paid;
  if not found then return; end if;
  update public.organizations set subscribed = false
  where id = paid.org_id and not exists (select 1 from private.subscriber_payments where org_id = paid.org_id and voided_at is null);
  perform private.hq_write((select name from public.organizations where id = paid.org_id), format('ألغى دفعة %s ريال', round(paid.amount / 100.0, 2)));
end $$;

create or replace function public.save_subscriber_info(p_org_id uuid, p_phone text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  org_name text := private.hq_subscriber(p_org_id, 'subscribers');
  old private.subscriber_info;
begin
  select * into old from private.subscriber_info where org_id = p_org_id;
  insert into private.subscriber_info (org_id, phone, note) values (p_org_id, p_phone, btrim(p_note))
  on conflict (org_id) do update set phone = excluded.phone, note = excluded.note;
  if (old.phone, coalesce(old.note, '')) is distinct from (p_phone, btrim(p_note)) then
    perform private.hq_write(org_name, 'عدّل جوال التواصل أو الملاحظات');
  end if;
end $$;

create or replace function public.answer_ticket(p_id uuid, p_reply text, p_closed boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare old public.support_tickets;
begin
  if not private.hq_can('support') then raise exception 'not_allowed'; end if;
  select * into old from public.support_tickets where id = p_id for update;
  if not found then raise exception 'ticket_not_found'; end if;
  update public.support_tickets
  set replied_at = case when reply is distinct from btrim(p_reply) then now() else replied_at end, reply = btrim(p_reply), closed = p_closed
  where id = p_id;
  perform private.hq_write((select name from public.organizations where id = old.org_id),
    case when p_closed and not old.closed then 'أغلق مشكلة' when old.closed and not p_closed then 'أعاد فتح مشكلة' else 'رد على مشكلة' end);
end $$;

-- الفريق: للمالك فقط. الحساب ينشأ أولاً من خادم التطبيق.
create or replace function public.save_hq_member(p_user_id uuid, p_name text, p_permissions text[], p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'not_allowed'; end if;
  if exists (select 1 from public.profiles where user_id = p_user_id) then raise exception 'not_allowed'; end if; -- حساب منشأة
  insert into private.hq_members (user_id, name, email, permissions, active)
  values (p_user_id, btrim(p_name), (select email from auth.users where id = p_user_id), p_permissions, p_active)
  on conflict (user_id) do update set name = excluded.name, permissions = excluded.permissions, active = excluded.active;
  perform private.hq_write(btrim(p_name), format('حفظ موظف الإدارة، %s، الصلاحيات: %s', case when p_active then 'مفعّل' else 'موقوف' end,
    coalesce(nullif(array_to_string(p_permissions, '، '), ''), 'لا يوجد')));
end $$;

-- كلمات المرور يغيّرها خادم التطبيق، وهنا يتسجل من غيّرها قبل التغيير.
create or replace function public.log_password_change(p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare who text;
begin
  if not public.is_platform_admin() then raise exception 'not_allowed'; end if;
  select coalesce((select name from private.hq_members where user_id = p_user_id),
    (select o.name from public.profiles p join public.organizations o on o.id = p.org_id where p.user_id = p_user_id and p.role = 'owner')) into who;
  if who is null then raise exception 'not_allowed'; end if;
  perform private.hq_write(who, 'غيّر كلمة المرور');
end $$;

revoke all on function private.hq_can(text), private.hq_write(text, text), private.hq_subscriber(uuid, text) from public, anon, authenticated;
revoke all on function public.open_ticket(text, text, uuid), public.hq_me(), public.hq_data(), public.void_payment(uuid),
  public.record_payment(uuid, integer, date, integer, date, text, uuid), public.save_subscriber_info(uuid, text, text),
  public.answer_ticket(uuid, text, boolean), public.save_hq_member(uuid, text, text[], boolean), public.log_password_change(uuid)
  from public, anon, service_role;
grant execute on function public.open_ticket(text, text, uuid), public.hq_me(), public.hq_data(), public.void_payment(uuid),
  public.record_payment(uuid, integer, date, integer, date, text, uuid), public.save_subscriber_info(uuid, text, text),
  public.answer_ticket(uuid, text, boolean), public.save_hq_member(uuid, text, text[], boolean), public.log_password_change(uuid)
  to authenticated;

notify pgrst, 'reload schema';
