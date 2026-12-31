-- كاشير جازة: نسيت كلمة المرور.
--
--   * الطلب ينحفظ هنا، والرابط نفسه يصدره Supabase Auth: مرة وحدة وينتهي لحاله. الرابط ما ينحفظ في أي جدول.
--   * إذا انرسل بالبريد ما يحتاج أحداً. وإذا لا، يظهر الطلب لمالك النظام ويرسل الرابط لجوال صاحب المنشأة المسجّل.
--   * ما نقول للزائر هل البريد مسجّل أو لا.
--   * الملف آمن لو تشغّل أكثر من مرة. شغّله بعد ملف مبيعات الواتساب (20270113000000).

create table if not exists private.password_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade, -- فاضي: بريد غير مسجّل، ينحسب في الحد فقط
  ip_hash text not null,
  waiting boolean not null default false, -- ينتظر مالك النظام
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists password_requests_created_at on private.password_requests (created_at);
alter table private.password_requests enable row level security;
revoke all on private.password_requests from public, anon, authenticated, service_role;

-- الخادم فقط. limited = محاولات كثيرة من نفس الجهاز
create or replace function public.open_password_request(p_email text, p_ip_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_user uuid; v_id uuid; me public.profiles;
begin
  perform pg_advisory_xact_lock(hashtext('jaza_password'));
  delete from private.password_requests where created_at < now() - interval '3 days';
  if (select count(*) from private.password_requests where ip_hash = p_ip_hash and created_at > now() - interval '1 hour') >= 10
    or (select count(*) from private.password_requests where created_at > now() - interval '1 hour') >= 200 then
    return '{"limited": true}';
  end if;
  select id into v_user from auth.users where email = lower(btrim(p_email));
  insert into private.password_requests (user_id, ip_hash) values (v_user, p_ip_hash) returning id into v_id;
  -- 5 طلبات في اليوم للحساب، عشان ما ينزعج صاحبه
  if v_user is null or (select count(*) from private.password_requests where user_id = v_user and created_at > now() - interval '1 day') > 5 then return '{}'; end if;
  select * into me from public.profiles where user_id = v_user;
  return jsonb_build_object('id', v_id, 'name', me.name, 'org', (select name from public.organizations where id = me.org_id));
end $$;

-- ما انرسل بالبريد: ينتظر مالك النظام، لأصحاب المنشآت فقط. الموظف يغيّرها له صاحب المحل
create or replace function public.wait_password_request(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_user uuid; again boolean;
begin
  select r.user_id into v_user from private.password_requests r join public.profiles p on p.user_id = r.user_id and p.role = 'owner' where r.id = p_id;
  if not found then return false; end if;
  again := exists (select 1 from private.password_requests where user_id = v_user and waiting and sent_at is null);
  update private.password_requests set waiting = false where user_id = v_user and waiting;
  update private.password_requests set waiting = true where id = p_id;
  return not again; -- إشعار واحد، مو مع كل ضغطة
end $$;

create or replace function public.close_password_requests(p_user_id uuid) returns void
language sql security definer set search_path = '' as $$
  update private.password_requests set waiting = false where user_id = p_user_id and waiting
$$;

-- مالك النظام فقط: من معه الرابط يقدر يدخل الحساب
create or replace function public.password_requests() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'not_allowed'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'name', p.name, 'org', o.name, 'org_id', o.id, 'email', u.email, 'phone', g.phone, 'at', r.created_at, 'sent', r.sent_at is not null) order by r.created_at desc)
    from private.password_requests r join auth.users u on u.id = r.user_id join public.profiles p on p.user_id = r.user_id
    join public.organizations o on o.id = p.org_id left join private.signups g on g.org_id = o.id
    where r.waiting and r.created_at > now() - interval '3 days'), '[]');
end $$;

create or replace function public.mark_password_sent(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'not_allowed'; end if;
  update private.password_requests set sent_at = now() where id = p_id;
end $$;

revoke all on function public.open_password_request(text, text), public.wait_password_request(uuid), public.close_password_requests(uuid),
  public.password_requests(), public.mark_password_sent(uuid) from public, anon, authenticated, service_role;
grant execute on function public.open_password_request(text, text), public.wait_password_request(uuid), public.close_password_requests(uuid) to service_role;
grant execute on function public.password_requests(), public.mark_password_sent(uuid) to authenticated;

notify pgrst, 'reload schema';
