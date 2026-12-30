-- كاشير جازة: إشعارات الجوال لإدارة جازة عند تسجيل مشترك أو دفعة أو تذكرة.
--
--   * كل جهاز يفعّل الإشعارات بنفسه. ومن ينوقف حسابه أو تنشال صلاحيته ما يوصله شي.
--   * مفاتيح الإرسال ينشئها خادم التطبيق أول مرة، وما يقرأها إلا هو بالمفتاح السري.
--   * الملف آمن لو تشغّل أكثر من مرة. شغّله بعد ملف التذاكر (20270104000000).

create table if not exists private.push_keys (
  one boolean primary key default true check (one),
  public_key text not null,
  private_key text not null
);
create table if not exists private.push_devices (
  endpoint text primary key check (length(endpoint) <= 1000 and endpoint like 'https://%'),
  user_id uuid not null references auth.users on delete cascade,
  p256dh text not null check (length(p256dh) between 80 and 100),
  auth text not null check (length(auth) between 20 and 30),
  created_at timestamptz not null default now()
);
create index if not exists push_devices_user on private.push_devices (user_id);
alter table private.push_keys enable row level security;
alter table private.push_devices enable row level security;
revoke all on private.push_keys, private.push_devices from public, anon, authenticated, service_role;

-- يحفظ المفاتيح أول مرة فقط، ويرجع المحفوظ دائماً. لو طلبها اثنان معاً يبقى الأول.
create or replace function public.push_keys(p_public text default null, p_private text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_public is not null and p_private is not null then
    insert into private.push_keys (public_key, private_key) values (p_public, p_private) on conflict do nothing;
  end if;
  return (select jsonb_build_object('publicKey', public_key, 'privateKey', private_key) from private.push_keys);
end $$;

create or replace function public.save_push_device(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.hq_can('any') then raise exception 'not_allowed'; end if;
  insert into private.push_devices (endpoint, user_id, p256dh, auth) values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
  delete from private.push_devices where user_id = auth.uid() and endpoint <> p_endpoint and endpoint not in (
    select endpoint from private.push_devices where user_id = auth.uid() and endpoint <> p_endpoint order by created_at desc limit 9);
end $$;

create or replace function public.remove_push_device(p_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from private.push_devices where endpoint = p_endpoint and user_id = auth.uid()
$$;

-- أجهزة مالك النظام ومن عنده الصلاحية، ما عدا اللي سوّى العملية بنفسه. p_only لتجربة جهاز شخص واحد.
create or replace function public.push_targets(p_permission text, p_except uuid default null, p_only uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', d.endpoint, 'keys', jsonb_build_object('p256dh', d.p256dh, 'auth', d.auth))), '[]')
  from private.push_devices d
  where d.user_id is distinct from p_except and (p_only is null or d.user_id = p_only) and (
    exists (select 1 from private.platform_admins a join public.profiles p on p.user_id = a.user_id and p.active where a.user_id = d.user_id)
    or exists (select 1 from private.hq_members m where m.user_id = d.user_id and m.active and (p_permission = 'any' or p_permission = any (m.permissions))))
$$;

-- الجهاز ألغى الإشعارات من إعداداته
create or replace function public.drop_push_devices(p_endpoints text[]) returns void
language sql security definer set search_path = '' as $$
  delete from private.push_devices where endpoint = any (p_endpoints)
$$;

revoke all on function public.push_keys(text, text), public.push_targets(text, uuid, uuid), public.drop_push_devices(text[]),
  public.save_push_device(text, text, text), public.remove_push_device(text) from public, anon, authenticated, service_role;
grant execute on function public.push_keys(text, text), public.push_targets(text, uuid, uuid), public.drop_push_devices(text[]) to service_role;
grant execute on function public.save_push_device(text, text, text), public.remove_push_device(text) to authenticated;

notify pgrst, 'reload schema';
