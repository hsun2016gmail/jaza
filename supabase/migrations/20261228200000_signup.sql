-- كاشير جازة: التسجيل الذاتي للصالونات.
--
--   * الدوال هنا يستدعيها خادم التطبيق بالمفتاح السري فقط. المتصفح ما يقدر.
--   * حدود يومية تمنع التسجيل الآلي بكميات كبيرة.
--   * الملف آمن لو تشغّل أكثر من مرة.

-- صالونات سجّلت بنفسها، مع جوال المالك.
create table if not exists private.signups (
  org_id uuid primary key references public.organizations,
  phone text not null check (phone ~ '^[1-9][0-9]{7,14}$'),
  created_at timestamptz not null default now()
);
create index if not exists signups_created_at on private.signups (created_at);

-- محاولات التسجيل حسب بصمة عنوان الجهاز (مو العنوان نفسه). تنحذف بعد يوم.
create table if not exists private.signup_attempts (
  ip_hash text not null,
  created_at timestamptz not null default now()
);
create index if not exists signup_attempts_created_at on private.signup_attempts (created_at);

alter table private.signups enable row level security;
alter table private.signup_attempts enable row level security;
revoke all on private.signups, private.signup_attempts from public, anon, authenticated, service_role;

-- قبل إنشاء الحساب: false يعني تجاوز الحد.
create or replace function public.begin_signup(p_ip_hash text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('jaza_signup'));
  delete from private.signup_attempts where created_at < now() - interval '1 day';
  if (select count(*) from private.signups where created_at > now() - interval '1 day') >= 30
     or (select count(*) from private.signup_attempts) >= 300
     or (select count(*) from private.signup_attempts
         where ip_hash = p_ip_hash and created_at > now() - interval '1 hour') >= 10 then
    return false;
  end if;
  insert into private.signup_attempts (ip_hash) values (p_ip_hash);
  return true;
end $$;

create or replace function public.finish_signup(p_user_id uuid, p_org text, p_owner text, p_phone text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  new_org uuid;
begin
  insert into public.organizations (name) values (btrim(p_org)) returning id into new_org;
  update public.organizations set trial_last_day = private.business_day(new_org, now()) + 14 where id = new_org;
  insert into public.profiles (user_id, org_id, role, name) values (p_user_id, new_org, 'owner', btrim(p_owner));
  insert into private.signups (org_id, phone) values (new_org, p_phone);
  return new_org;
end $$;

-- القائمة صار فيها جوال المالك ورقم حسابه (لتغيير كلمة المرور).
drop function if exists public.list_subscribers();
create function public.list_subscribers()
returns table (
  id uuid, name text, owner_id uuid, owner_name text, owner_email text, phone text, branches integer,
  created_at timestamptz, trial_last_day date, suspended boolean, today date
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'not_allowed'; end if;
  return query
    select o.id, o.name, w.user_id, w.name, u.email::text, g.phone,
      (select count(*)::integer from public.branches b where b.org_id = o.id and b.active),
      o.created_at, o.trial_last_day, o.suspended, private.business_day(o.id, now())
    from public.organizations o
    left join lateral (
      select p.user_id, p.name from public.profiles p
      where p.org_id = o.id and p.role = 'owner' order by p.created_at limit 1
    ) w on true
    left join auth.users u on u.id = w.user_id
    left join private.signups g on g.org_id = o.id
    where not exists (
      select 1 from public.profiles p join private.platform_admins a on a.user_id = p.user_id where p.org_id = o.id
    )
    order by o.created_at desc;
end $$;

revoke all on function public.begin_signup(text), public.finish_signup(uuid, text, text, text), public.list_subscribers()
  from public, anon, authenticated, service_role;
grant execute on function public.begin_signup(text), public.finish_signup(uuid, text, text, text) to service_role;
grant execute on function public.list_subscribers() to authenticated;

notify pgrst, 'reload schema';
