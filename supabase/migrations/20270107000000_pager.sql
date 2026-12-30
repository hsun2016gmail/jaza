-- كاشير جازة: بيجر جازة. العميل يتابع طلبه من جواله، ويوصله تنبيه لما يجهز.
--
--   * يشتغل مع شاشة التحضير، ويفعّله المالك. كل طلب جديد له رابط يشتغل 12 ساعة.
--   * رمز الرابط ما ينحفظ: ينحسب من مفتاح سري، والمحفوظ بصمته فقط. وما يعرض أسعاراً ولا أسماء.
--   * كل «جاهز» له تنبيه واحد، حتى لو انضغط الزر مرتين أو من جهازين.
--   * الملف آمن لو تشغّل أكثر من مرة. شغّله بعد ملف سجل الأخطاء (20270106000000).

alter table public.organizations add column if not exists pager_on boolean not null default false;
alter table public.organizations add column if not exists pager_message text not null default '' check (length(pager_message) <= 100);
grant update (pager_on, pager_message) on public.organizations to authenticated;

create table if not exists private.pager_key (one boolean primary key default true check (one), key text not null);
insert into private.pager_key (key) values (gen_random_uuid()::text || gen_random_uuid()::text) on conflict do nothing;

create table if not exists private.pager_orders (
  sale_id uuid primary key references public.sales,
  org_id uuid not null references public.organizations,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '12 hours',
  opened_at timestamptz,
  notified_at timestamptz, -- آخر مرة انحجز فيها التنبيه للإرسال
  sent integer not null default 0,
  failed integer not null default 0
);
create index if not exists pager_orders_org on private.pager_orders (org_id, created_at desc);
create table if not exists private.pager_devices (
  sale_id uuid not null references private.pager_orders on delete cascade,
  endpoint text not null check (length(endpoint) <= 1000 and endpoint like 'https://%'),
  p256dh text not null check (length(p256dh) between 80 and 100),
  auth text not null check (length(auth) between 20 and 30),
  created_at timestamptz not null default now(),
  primary key (sale_id, endpoint)
);
alter table private.pager_key enable row level security;
alter table private.pager_orders enable row level security;
alter table private.pager_devices enable row level security;
revoke all on private.pager_key, private.pager_orders, private.pager_devices from public, anon, authenticated, service_role;

create or replace function private.pager_hash(p_text text) returns text
language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(p_text, 'UTF8')), 'hex') $$;

create or replace function private.pager_token(p_sale uuid) returns text
language sql stable security definer set search_path = '' as $$
  select left(private.pager_hash(key || p_sale::text), 40) from private.pager_key
$$;

create or replace function private.pager_on_prep() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select pager_on from public.organizations where id = new.org_id) then
    insert into private.pager_orders (sale_id, org_id, token_hash) values (new.sale_id, new.org_id, private.pager_hash(private.pager_token(new.sale_id)));
    -- أجهزة العملاء ما نحتاجها بعد انتهاء الرابط
    delete from private.pager_devices d using private.pager_orders o where o.sale_id = d.sale_id and o.org_id = new.org_id and o.expires_at < now();
  end if;
  return null;
end $$;
create or replace trigger pager_on_prep after insert on public.prep_orders
  for each row execute function private.pager_on_prep();

-- ---------------------------------------------------------------- العميل، بدون دخول

create or replace function public.public_pager(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  o private.pager_orders;
  p public.prep_orders;
begin
  select * into o from private.pager_orders where token_hash = private.pager_hash(p_token) and expires_at > now();
  if not found then return null; end if;
  if o.opened_at is null then update private.pager_orders set opened_at = now() where sale_id = o.sale_id; end if;
  select * into p from public.prep_orders where sale_id = o.sale_id;
  return (select jsonb_build_object('name', org.name, 'logo_id', org.logo_id, 'branch', s.branch_name, 'order_no', s.order_no, 'message', org.pager_message,
      'status', case when s.voided_at is not null then 'voided' when p.ready_at is not null then 'ready' else 'waiting' end,
      'ahead', (select count(*) from public.prep_orders q join public.sales x on x.id = q.sale_id
        where q.branch_id = p.branch_id and q.ready_at is null and q.created_at < p.created_at and q.created_at > now() - interval '12 hours' and x.voided_at is null),
      -- وقت التجهيز المعتاد من آخر الطلبات. فاضي إذا ما فيه ما يكفي للتقدير
      'usual', (select case when count(*) >= 3 then ceil(percentile_cont(0.5) within group (order by r.took)) end
        from (select extract(epoch from ready_at - created_at) / 60 as took from public.prep_orders
          where branch_id = p.branch_id and ready_at > now() - interval '3 hours' order by ready_at desc limit 15) r))
    from public.sales s join public.organizations org on org.id = s.org_id where s.id = o.sale_id);
end $$;

-- من صفحة الإيصال الرقمية، فباركود الإيصال المطبوع يوصل للمتابعة
create or replace function public.receipt_pager(p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select private.pager_token(sale_id) from private.pager_orders where sale_id = p_id and expires_at > now()
$$;

-- الخادم فقط، بعد ما يتأكد أن العنوان لخدمة إشعارات معروفة
create or replace function public.pager_subscribe(p_token text, p_endpoint text, p_p256dh text, p_auth text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare sale uuid;
begin
  select sale_id into sale from private.pager_orders where token_hash = private.pager_hash(p_token) and expires_at > now() for update;
  if not found then return false; end if;
  insert into private.pager_devices (sale_id, endpoint, p256dh, auth) values (sale, p_endpoint, p_p256dh, p_auth)
  on conflict (sale_id, endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  delete from private.pager_devices where sale_id = sale and endpoint not in (
    select endpoint from private.pager_devices where sale_id = sale order by created_at desc, (endpoint = p_endpoint) desc limit 3);
  return true;
end $$;

-- ---------------------------------------------------------------- الموظف والخادم

-- حالة بيجر الطلب لموظف الفرع. فاضي إذا الطلب بدون بيجر
create or replace function public.order_pager(p_sale_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('token', private.pager_token(o.sale_id), 'ready', p.ready_at is not null, 'opened', o.opened_at is not null,
    'devices', (select count(*) from private.pager_devices d where d.sale_id = o.sale_id), 'sent', o.sent)
  from private.pager_orders o join public.prep_orders p on p.sale_id = o.sale_id
  where o.sale_id = p_sale_id and o.expires_at > now() and p.org_id = private.my_org() and (private.is_owner() or p.branch_id = private.my_branch())
$$;

-- يحجز التنبيه مرة وحدة لكل «جاهز». الطلب اللي رجع للتحضير وجهز من جديد ينبّه من جديد.
create or replace function public.claim_pager(p_sale_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update private.pager_orders o set notified_at = clock_timestamp()
  from public.prep_orders p join public.sales s on s.id = p.sale_id
  where o.sale_id = p_sale_id and p.sale_id = o.sale_id and p.ready_at is not null and s.voided_at is null and o.expires_at > now()
    and (o.notified_at is null or o.notified_at < p.ready_at);
  if not found then return null; end if;
  return (select jsonb_build_object('token', private.pager_token(p_sale_id), 'name', org.name, 'order_no', s.order_no, 'message', org.pager_message,
      'devices', (select coalesce(jsonb_agg(jsonb_build_object('endpoint', d.endpoint, 'keys', jsonb_build_object('p256dh', d.p256dh, 'auth', d.auth))), '[]')
        from private.pager_devices d where d.sale_id = p_sale_id))
    from public.sales s join public.organizations org on org.id = s.org_id where s.id = p_sale_id);
end $$;

create or replace function public.pager_result(p_sale_id uuid, p_sent integer, p_failed integer) returns void
language sql security definer set search_path = '' as $$
  update private.pager_orders set sent = sent + p_sent, failed = failed + p_failed where sale_id = p_sale_id
$$;

create or replace function private.pager_numbers(p_org uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('orders', count(*), 'opened', count(opened_at), 'sent', count(*) filter (where sent > 0), 'failed', count(*) filter (where failed > 0 and sent = 0))
  from private.pager_orders where org_id = p_org and created_at > now() - interval '30 days'
$$;

create or replace function public.pager_stats() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(private.is_owner(), false) then raise exception 'not_allowed'; end if;
  return private.pager_numbers(private.my_org());
end $$;

create or replace function public.hq_pager() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.hq_can('any') then raise exception 'not_allowed'; end if;
  return (select coalesce(jsonb_agg(private.pager_numbers(o.id) || jsonb_build_object('name', o.name, 'on', o.pager_on)), '[]')
    from public.organizations o where o.pager_on or exists (select 1 from private.pager_orders x where x.org_id = o.id and x.created_at > now() - interval '30 days'));
end $$;

revoke all on function private.pager_hash(text), private.pager_token(uuid), private.pager_on_prep(), private.pager_numbers(uuid) from public, anon, authenticated;
revoke all on function public.public_pager(text), public.receipt_pager(uuid), public.pager_subscribe(text, text, text, text), public.order_pager(uuid),
  public.claim_pager(uuid), public.pager_result(uuid, integer, integer), public.pager_stats(), public.hq_pager() from public, anon, authenticated, service_role;
grant execute on function public.public_pager(text), public.receipt_pager(uuid) to anon, authenticated;
grant execute on function public.order_pager(uuid), public.pager_stats(), public.hq_pager() to authenticated;
grant execute on function public.pager_subscribe(text, text, text, text), public.claim_pager(uuid), public.pager_result(uuid, integer, integer) to service_role;

notify pgrst, 'reload schema';
