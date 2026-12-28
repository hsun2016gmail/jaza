-- كاشير جازة: المشتركون والتجربة المجانية.
--
--   * مدير النظام يضيف صالونات ويحدد مدة التجربة ويوقفها. ما يشوف مبيعاتها.
--   * إذا انتهت التجربة أو انوقف الصالون يتوقف البيع فقط، وتبقى التقارير والإيصالات متاحة لأصحابها.
--   * الملف آمن لو تشغّل أكثر من مرة.

alter table public.organizations
  add column if not exists trial_last_day date, -- آخر يوم عمل في التجربة. فاضي = بدون مدة
  add column if not exists suspended boolean not null default false;

create table if not exists private.platform_admins (user_id uuid primary key references auth.users);
alter table private.platform_admins enable row level security;
revoke all on private.platform_admins from public, anon, authenticated;

create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.platform_admins a join public.profiles p on p.user_id = a.user_id and p.active
    where a.user_id = auth.uid()
  )
$$;

-- ---------------------------------------------------------------- إيقاف البيع

create or replace function private.check_subscription() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from public.organizations
    where id = new.org_id and (suspended or new.business_day > trial_last_day)
  ) then
    raise exception 'subscription_ended';
  end if;
  return new;
end $$;

create or replace trigger check_subscription before insert on public.sales
  for each row execute function private.check_subscription();

-- ---------------------------------------------------------------- إدارة المشتركين

-- صالون مدير النظام نفسه ما يظهر، عشان ما يوقف نفسه بالغلط.
create or replace function public.list_subscribers()
returns table (
  id uuid, name text, owner_name text, owner_email text, branches integer,
  created_at timestamptz, trial_last_day date, suspended boolean, today date
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'not_allowed'; end if;
  return query
    select o.id, o.name, w.name, u.email::text,
      (select count(*)::integer from public.branches b where b.org_id = o.id and b.active),
      o.created_at, o.trial_last_day, o.suspended, private.business_day(o.id, now())
    from public.organizations o
    left join lateral (
      select p.user_id, p.name from public.profiles p
      where p.org_id = o.id and p.role = 'owner' order by p.created_at limit 1
    ) w on true
    left join auth.users u on u.id = w.user_id
    where not exists (
      select 1 from public.profiles p join private.platform_admins a on a.user_id = p.user_id where p.org_id = o.id
    )
    order by o.created_at desc;
end $$;

-- الحساب ينشأ أولاً في auth.users من خادم التطبيق، وهنا ينربط بصالونه.
create or replace function public.add_subscriber(
  p_user_id uuid, p_org text, p_owner text, p_branches text[], p_trial_days integer
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  new_org uuid;
begin
  if not public.is_platform_admin() then raise exception 'not_allowed'; end if;
  if p_trial_days is null or p_trial_days not between 1 and 365 or coalesce(cardinality(p_branches), 0) not between 1 and 20 then
    raise exception 'invalid_subscriber';
  end if;
  insert into public.organizations (name) values (btrim(p_org)) returning id into new_org;
  update public.organizations set trial_last_day = private.business_day(new_org, now()) + p_trial_days where id = new_org;
  insert into public.profiles (user_id, org_id, role, name) values (p_user_id, new_org, 'owner', btrim(p_owner));
  insert into public.branches (org_id, name) select new_org, btrim(b) from unnest(p_branches) b;
  return new_org;
end $$;

create or replace function public.set_subscriber(p_org_id uuid, p_trial_last_day date, p_suspended boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'not_allowed'; end if;
  update public.organizations o set trial_last_day = p_trial_last_day, suspended = p_suspended
  where o.id = p_org_id and not exists (
    select 1 from public.profiles p join private.platform_admins a on a.user_id = p.user_id where p.org_id = o.id
  );
  if not found then raise exception 'subscriber_not_found'; end if;
end $$;

revoke all on function private.check_subscription() from public, anon, authenticated;
revoke all on function public.is_platform_admin(), public.list_subscribers(),
  public.add_subscriber(uuid, text, text, text[], integer), public.set_subscriber(uuid, date, boolean)
  from public, anon, service_role;
grant execute on function public.is_platform_admin(), public.list_subscribers(),
  public.add_subscriber(uuid, text, text, text[], integer), public.set_subscriber(uuid, date, boolean)
  to authenticated;

-- أول مدير للنظام: مالك الصالون الوحيد الموجود وقت التشغيل. ما يتكرر بعد إضافة أي صالون.
insert into private.platform_admins
select p.user_id from public.profiles p
where p.role = 'owner' and p.active
  and (select count(*) from public.organizations) = 1
  and (select count(*) from public.profiles where role = 'owner') = 1
  and not exists (select 1 from private.platform_admins);

notify pgrst, 'reload schema';
