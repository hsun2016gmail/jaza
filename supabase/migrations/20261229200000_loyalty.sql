-- كاشير جازة: نظام الولاء.
--
--   * كل عملية مسجلة على جوال العميل = ختم. بعد loyalty_every ختم يستحق خصماً حتى loyalty_value هللة.
--   * الرصيد ينحسب من العمليات نفسها، فإلغاء العملية يشيل ختمها، وإلغاء عملية المكافأة يرجّع أختامها.
--   * discount في العملية يشمل المكافأة، و reward هو جزء المكافأة منه. حد خصم الكاشير ما يشملها.
--   * جوالات العملاء ما تنقرأ من الجدول مباشرة: المالك عبر list_customers، والكاشير بالرقم الكامل فقط.
--   * الملف آمن لو تشغّل أكثر من مرة. شغّله بعد ملف الإضافات (20261229100000)، ولو أعدت ذاك أعد هذا بعده.

alter table public.organizations
  add column if not exists loyalty_every smallint not null default 0 check (loyalty_every between 0 and 50),
  add column if not exists loyalty_value integer not null default 0 check (loyalty_value between 0 and 1000000),
  add column if not exists loyalty_reward text not null default '' check (length(loyalty_reward) <= 60), -- مثل: قهوة مجانية
  drop constraint if exists loyalty_has_value;
alter table public.organizations add constraint loyalty_has_value check (loyalty_every = 0 or loyalty_value >= 100);
grant update (loyalty_every, loyalty_value, loyalty_reward) on public.organizations to authenticated;

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  phone text check (phone ~ '^[1-9][0-9]{7,14}$'), -- فاضي بعد حذف بيانات العميل
  name text not null default '' check (length(name) <= 100),
  created_at timestamptz not null default now(),
  unique (org_id, phone),
  unique (id, org_id)
);
-- رابط بطاقة العميل: رقم عشوائي طويل ما ينخمن، وما يحمل جواله
alter table public.customers add column if not exists token uuid not null default gen_random_uuid() unique;
alter table public.customers enable row level security;
revoke all on public.customers from public, anon, authenticated;

alter table public.sales
  add column if not exists customer_id uuid,
  add column if not exists reward integer not null default 0 check (reward >= 0),
  add column if not exists stamps_used smallint not null default 0 check (stamps_used >= 0),
  drop constraint if exists sales_customer,
  drop constraint if exists sales_reward,
  drop constraint if exists sales_total_check;
alter table public.sales
  add constraint sales_customer foreign key (customer_id, org_id) references public.customers (id, org_id),
  add constraint sales_reward check (reward <= discount and (reward > 0) = (stamps_used > 0) and (reward = 0 or customer_id is not null)),
  add constraint sales_total_check check (total > 0 or (total = 0 and reward > 0)); -- المكافأة ممكن تغطي المبلغ كله
create index if not exists sales_customer_id on public.sales (customer_id) where customer_id is not null;

create or replace function private.stamps(p_customer uuid) returns integer
language sql stable set search_path = '' as $$
  select greatest(0, count(*) filter (where stamps_used = 0) - coalesce(sum(stamps_used), 0))::integer
  from public.sales where customer_id = p_customer and voided_at is null
$$;

create or replace function private.card(p_customer uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('phone', c.phone, 'name', c.name, 'token', c.token, 'stamps', private.stamps(c.id),
    'every', o.loyalty_every, 'value', o.loyalty_value, 'reward', o.loyalty_reward)
  from public.customers c join public.organizations o on o.id = c.org_id
  where c.id = p_customer and c.phone is not null
$$;

create or replace function private.loyalty_member(p_owner boolean) returns public.profiles
language plpgsql stable set search_path = '' as $$
declare me public.profiles;
begin
  select * into me from public.profiles where user_id = auth.uid() and active;
  if not found or (p_owner and me.role <> 'owner') then raise exception 'not_allowed'; end if;
  return me;
end $$;
revoke all on function private.stamps(uuid), private.card(uuid), private.loyalty_member(boolean) from public, anon, authenticated;

-- بطاقة العميل برقمه الكامل. null إذا كان جديداً.
create or replace function public.customer_card(p_phone text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles := private.loyalty_member(false);
begin
  return (select private.card(id) from public.customers where org_id = me.org_id and phone = p_phone);
end $$;

-- عميل العملية، لمن يحق له يشوف العملية.
create or replace function public.sale_customer(p_sale_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles := private.loyalty_member(false);
begin
  return (select private.card(customer_id) from public.sales
    where id = p_sale_id and org_id = me.org_id and (me.role = 'owner' or branch_id = me.branch_id));
end $$;

-- البطاقة اللي يفتحها العميل من رابطه بدون دخول: بدون جوال ولا مشتريات.
create or replace function public.public_card(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.card(c.id) - 'phone' - 'token' || jsonb_build_object('org', o.name, 'activity', to_jsonb(o) ->> 'activity', 'logo', to_jsonb(o) ->> 'logo_id')
  from public.customers c join public.organizations o on o.id = c.org_id
  where c.token = p_token and c.phone is not null
$$;

drop function if exists public.list_customers(text);
create or replace function public.list_customers(p_search text default '') returns table (
  id uuid, token uuid, phone text, name text, stamps integer, visits integer, spent bigint, last_day date, matching bigint
)
language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles := private.loyalty_member(true);
begin
  return query
    select c.id, c.token, c.phone, c.name, private.stamps(c.id), s.visits, s.spent, s.last_day, count(*) over ()
    from public.customers c
    cross join lateral (
      select count(*)::integer visits, coalesce(sum(x.total), 0)::bigint spent, max(x.business_day) last_day
      from public.sales x where x.customer_id = c.id and x.voided_at is null
    ) s
    where c.org_id = me.org_id and c.phone is not null
      and (coalesce(p_search, '') = '' or strpos(c.phone, p_search) > 0 or strpos(c.name, p_search) > 0)
    order by s.last_day desc nulls last, s.spent desc, c.id limit 100;
end $$;

-- طلب العميل حذف بياناته: ينمسح جواله واسمه، وتبقى العمليات بأرقامها.
create or replace function public.forget_customer(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := private.loyalty_member(true);
begin
  update public.customers set phone = null, name = '' where id = p_id and org_id = me.org_id;
  if not found then raise exception 'customer_not_found'; end if;
end $$;

-- ---------------------------------------------------------------- البيع
drop function if exists public.create_sale(uuid, uuid, public.payment_method, jsonb, integer, uuid, integer);

create or replace function public.create_sale(
  p_branch_id uuid, p_barber_id uuid, p_payment public.payment_method,
  p_items jsonb, p_expected_total integer, p_request_id uuid, p_discount integer default 0,
  p_customer jsonb default null -- {"phone","name","redeem"}
) returns public.sales
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles;
  org public.organizations;
  br public.branches;
  barber public.barbers;
  sale public.sales;
  item jsonb;
  service record;
  choice jsonb;
  unit_price bigint;
  chosen text[];
  lines jsonb := '[]';
  sum_total bigint := 0;
  today date;
  customer public.customers;
  redeem boolean := false;
  v_reward integer := 0;
begin
  select * into me from public.profiles where user_id = auth.uid() and active;
  if not found or (me.role = 'cashier' and me.branch_id is distinct from p_branch_id) then
    raise exception 'not_allowed';
  end if;

  -- قفل الفرع يخلي الأرقام متسلسلة بدون تكرار أو فراغ لو باع كاشيران بنفس اللحظة.
  select * into br from public.branches where id = p_branch_id and org_id = me.org_id for update;
  if not found then raise exception 'not_allowed'; end if;

  select * into sale from public.sales where branch_id = br.id and request_id = p_request_id;
  if found then return sale; end if;

  if not br.active then raise exception 'branch_inactive'; end if;

  select * into org from public.organizations where id = me.org_id;
  if p_barber_id is null then
    if not org.sell_without_worker then raise exception 'worker_required'; end if;
  else
    select * into barber from public.barbers where id = p_barber_id and branch_id = br.id and active;
    if not found then raise exception 'barber_unavailable'; end if;
  end if;

  if p_payment is null or p_request_id is null or jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'invalid_sale';
  end if;

  for item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(item) is distinct from 'object'
       or jsonb_typeof(item -> 'service_id') is distinct from 'string'
       or coalesce(item ->> 'qty', '') !~ '^([1-9]|1[0-9]|20)$'
       or jsonb_typeof(coalesce(item -> 'size', '""')) <> 'string'
       or jsonb_typeof(coalesce(item -> 'extras', '[]')) <> 'array' then
      raise exception 'invalid_sale';
    end if;
    select s.id, s.name, s.sizes, s.extras, coalesce(b.price, s.price) as price into service
    from public.services s
    left join public.branch_service_prices b on b.service_id = s.id and b.branch_id = br.id
    where s.id::text = lower(item ->> 'service_id') and s.org_id = me.org_id and s.active;
    if not found then raise exception 'service_unavailable'; end if;
    unit_price := service.price;
    chosen := '{}';

    -- النوع لازم يتحدد إذا كان للمنتج أنواع، وما ينقبل إذا ما كان له
    if service.sizes <> '[]' or coalesce(item ->> 'size', '') <> '' then
      select value into choice from jsonb_array_elements(service.sizes) where value ->> 'name' = item ->> 'size';
      if not found then raise exception 'service_unavailable'; end if;
      unit_price := unit_price + (choice ->> 'price')::integer;
      chosen := array[choice ->> 'name'];
    end if;

    -- الإضافات بترتيب المنتج، فنفس الاختيار له نفس الوصف دائماً
    for choice in
      select value from jsonb_array_elements(service.extras) with ordinality
      where coalesce(item -> 'extras', '[]') ? (value ->> 'name') order by ordinality
    loop
      unit_price := unit_price + (choice ->> 'price')::integer;
      chosen := chosen || (choice ->> 'name');
    end loop;
    if cardinality(chosen) - (service.sizes <> '[]')::integer <> jsonb_array_length(coalesce(item -> 'extras', '[]')) then
      raise exception 'service_unavailable'; -- إضافة انحذفت أو تكررت
    end if;

    if exists (
      select 1 from jsonb_array_elements(lines) l
      where l ->> 'id' = service.id::text and l ->> 'options' = array_to_string(chosen, '، ')
    ) then
      raise exception 'invalid_sale';
    end if;
    sum_total := sum_total + unit_price * (item ->> 'qty')::integer;
    lines := lines || jsonb_build_object('id', service.id, 'name', service.name, 'price', unit_price,
      'qty', item -> 'qty', 'options', array_to_string(chosen, '، '));
  end loop;

  if p_customer is not null then
    if org.loyalty_every = 0 then raise exception 'loyalty_off'; end if;
    if jsonb_typeof(p_customer) <> 'object' or coalesce(p_customer ->> 'phone', '') !~ '^[1-9][0-9]{7,14}$'
       or length(coalesce(p_customer ->> 'name', '')) > 100
       or jsonb_typeof(coalesce(p_customer -> 'redeem', 'false')) <> 'boolean' then
      raise exception 'invalid_customer';
    end if;
    redeem := coalesce((p_customer ->> 'redeem')::boolean, false);
    -- التحديث يقفل سطر العميل، فما تنصرف نفس المكافأة من فرعين بنفس اللحظة
    insert into public.customers as c (org_id, phone, name)
    values (me.org_id, p_customer ->> 'phone', btrim(coalesce(p_customer ->> 'name', '')))
    on conflict (org_id, phone) do update set name = coalesce(nullif(excluded.name, ''), c.name)
    returning * into customer;
    if redeem then
      if private.stamps(customer.id) < org.loyalty_every then raise exception 'reward_unavailable'; end if;
      v_reward := least(sum_total - coalesce(p_discount, 0), org.loyalty_value);
    end if;
  end if;

  -- السعر أولاً، فلو تغيّر يشوف الكاشير السعر الجديد بدل رسالة الخصم
  if sum_total - coalesce(p_discount, 0) - v_reward is distinct from p_expected_total then raise exception 'price_changed'; end if;
  if p_discount is null or p_discount < 0 or p_discount >= sum_total then raise exception 'invalid_discount'; end if;
  if me.role = 'cashier' and p_discount::bigint * 100 > sum_total * org.cashier_max_discount then
    raise exception 'discount_not_allowed';
  end if;

  today := private.business_day(me.org_id, now());
  insert into public.sales (org_id, branch_id, branch_name, receipt_no, barber_id, barber_name,
    cashier_id, cashier_name, payment, discount, total, business_day, order_no, request_id,
    customer_id, reward, stamps_used)
  values (me.org_id, br.id, br.name, br.next_receipt_no, barber.id, barber.name,
    me.user_id, me.name, p_payment, p_discount + v_reward, p_expected_total, today,
    (select coalesce(max(order_no), 0) + 1 from public.sales where branch_id = br.id and business_day = today), p_request_id,
    customer.id, v_reward, case when redeem then org.loyalty_every else 0 end)
  returning * into sale;

  insert into public.sale_items (sale_id, service_id, service_name, price, qty, options, line)
  select sale.id, (value ->> 'id')::uuid, value ->> 'name', (value ->> 'price')::integer, (value ->> 'qty')::integer,
    value ->> 'options', ordinality
  from jsonb_array_elements(lines) with ordinality;

  update public.branches set next_receipt_no = next_receipt_no + 1 where id = br.id;
  return sale;
end $$;

revoke all on function public.create_sale(uuid, uuid, public.payment_method, jsonb, integer, uuid, integer, jsonb), public.customer_card(text), public.sale_customer(uuid),
  public.list_customers(text), public.forget_customer(uuid), public.public_card(uuid) from public, anon, service_role;
grant execute on function public.create_sale(uuid, uuid, public.payment_method, jsonb, integer, uuid, integer, jsonb), public.customer_card(text), public.sale_customer(uuid),
  public.list_customers(text), public.forget_customer(uuid) to authenticated;
grant execute on function public.public_card(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
