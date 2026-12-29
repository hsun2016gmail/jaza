-- كاشير جازة: الولاء بالنقاط.
--
--   * المالك يختار: أختام (كل عملية ختم) أو نقاط (كل مبلغ نقطة)، ومع النقاط أكثر من مكافأة ومدة صلاحية.
--   * النقاط تنحفظ مع العملية نفسها، والرصيد ينحسب من العمليات وتعديلات المالك. فإلغاء العملية يعكس كسبها واستبدالها لحاله.
--   * الاستبدال يصرف النقاط الأقرب انتهاءً. لو انلغت عملية بعد ما انصرفت نقاطها، تنخصم من الكسب الجاي.
--   * تعديل الرصيد يدوياً للمالك فقط، بسبب مكتوب، وما ينحذف.
--   * الأختام القديمة تبقى محفوظة، وترجع لو رجع المالك لنظام الأختام.
--   * الملف آمن لو تشغّل أكثر من مرة. شغّله بعد ملف الولاء (20261229200000)، ولو أعدت ذاك أعد هذا بعده.

alter table public.organizations
  add column if not exists loyalty_points_per integer not null default 0 check (loyalty_points_per = 0 or loyalty_points_per between 100 and 100000), -- هللات النقطة الوحدة
  add column if not exists loyalty_months smallint not null default 0 check (loyalty_months between 0 and 60), -- صفر = ما تنتهي
  drop constraint if exists loyalty_one_kind;
alter table public.organizations add constraint loyalty_one_kind check (loyalty_every = 0 or loyalty_points_per = 0);
-- ألوان بطاقة العميل. فاضي = ألوان جازة
alter table public.organizations
  add column if not exists card_color text not null default '' check (card_color ~ '^(#[0-9a-f]{6})?$'),
  add column if not exists card_accent text not null default '' check (card_accent ~ '^(#[0-9a-f]{6})?$');
grant update (loyalty_points_per, loyalty_months, card_color, card_accent) on public.organizations to authenticated;

create table if not exists public.loyalty_rewards (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  name text not null check (length(btrim(name)) between 1 and 60),
  points integer not null check (points between 1 and 1000000),
  value integer not null check (value between 100 and 1000000), -- ينخصم من الفاتورة حتى هذا المبلغ
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists loyalty_rewards_org on public.loyalty_rewards (org_id);
alter table public.loyalty_rewards enable row level security;
revoke all on public.loyalty_rewards from public, anon, authenticated;
grant select, insert (org_id, name, points, value), update (name, points, value, active) on public.loyalty_rewards to authenticated;
drop policy if exists "أعضاء المنشأة يقرأون المكافآت" on public.loyalty_rewards;
create policy "أعضاء المنشأة يقرأون المكافآت" on public.loyalty_rewards for select to authenticated using (org_id = (select private.my_org()));
drop policy if exists "المالك يضيف مكافآت" on public.loyalty_rewards;
create policy "المالك يضيف مكافآت" on public.loyalty_rewards for insert to authenticated
  with check (org_id = (select private.my_org()) and (select private.is_owner()));
drop policy if exists "المالك يعدّل المكافآت" on public.loyalty_rewards;
create policy "المالك يعدّل المكافآت" on public.loyalty_rewards for update to authenticated
  using (org_id = (select private.my_org()) and (select private.is_owner())) with check (org_id = (select private.my_org()));

create table if not exists public.point_changes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  customer_id uuid not null,
  points integer not null check (points <> 0 and abs(points) <= 100000),
  reason text not null check (length(btrim(reason)) between 3 and 200),
  points_expire date,
  day date not null,
  user_id uuid not null,
  user_name text not null,
  request_id uuid not null,
  created_at timestamptz not null default now(),
  unique (org_id, request_id),
  foreign key (customer_id, org_id) references public.customers (id, org_id)
);
create index if not exists point_changes_customer on public.point_changes (customer_id);
alter table public.point_changes enable row level security;
revoke all on public.point_changes from public, anon, authenticated;

alter table public.sales
  add column if not exists points integer check (points >= 0), -- فاضي = العملية ما كانت بنظام النقاط
  add column if not exists points_expire date,
  add column if not exists points_used integer not null default 0 check (points_used >= 0),
  add column if not exists reward_name text not null default '',
  drop constraint if exists sales_reward;
alter table public.sales add constraint sales_reward check (
  reward <= discount and (reward > 0) = (stamps_used > 0 or points_used > 0) and (reward = 0 or customer_id is not null));

create or replace function private.points_expire(p_months integer, p_day date) returns date
language sql immutable set search_path = '' as $$
  select case when p_months > 0 then (p_day + make_interval(months => p_months))::date end
$$;

create or replace function private.stamps(p_customer uuid) returns integer
language sql stable set search_path = '' as $$
  select greatest(0, count(*) filter (where stamps_used = 0 and points is null) - coalesce(sum(stamps_used), 0))::integer
  from public.sales where customer_id = p_customer and voided_at is null
$$;

-- رصيد العميل: نمشي على حركاته بالترتيب، والاستبدال يصرف الأقرب انتهاءً.
create or replace function private.points(p_customer uuid, out balance integer, out expired integer, out next_points integer, out next_day date)
language plpgsql stable set search_path = '' as $$
declare
  today date := (select private.business_day(org_id, now()) from public.customers where id = p_customer);
  e record;
  days date[] := '{}';
  amounts integer[] := '{}';
  debt integer := 0;
  need integer;
  take integer;
  i integer;
begin
  for e in
    select created_at, id, business_day as day, points as earned, points_used as used, points_expire as until
    from public.sales where customer_id = p_customer and voided_at is null and points is not null
    union all
    select created_at, id, day, greatest(points, 0), greatest(-points, 0), points_expire from public.point_changes where customer_id = p_customer
    order by created_at, id
  loop
    need := e.used;
    while need > 0 loop
      select n into i from generate_subscripts(days, 1) n
      where amounts[n] > 0 and coalesce(days[n], 'infinity') >= e.day order by coalesce(days[n], 'infinity'), n limit 1;
      exit when i is null;
      take := least(need, amounts[i]);
      amounts[i] := amounts[i] - take;
      need := need - take;
    end loop;
    debt := debt + need;
    take := least(debt, e.earned);
    debt := debt - take;
    if e.earned > take then
      days := days || e.until;
      amounts := amounts || (e.earned - take);
    end if;
  end loop;
  select coalesce(sum(a) filter (where coalesce(d, 'infinity') >= today), 0), coalesce(sum(a) filter (where d < today), 0),
    min(d) filter (where d >= today and a > 0)
  into balance, expired, next_day from unnest(days, amounts) as x (d, a);
  next_points := (select sum(a) from unnest(days, amounts) as x (d, a) where d = next_day);
end $$;

create or replace function private.card(p_customer uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('phone', c.phone, 'name', c.name, 'token', c.token, 'stamps', private.stamps(c.id),
    'every', o.loyalty_every, 'value', o.loyalty_value, 'reward', o.loyalty_reward)
    || case when o.loyalty_points_per = 0 then '{}' else (
      select jsonb_build_object('points', p.balance, 'per', o.loyalty_points_per, 'expiring', p.next_points, 'expires', p.next_day,
        'rewards', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'points', r.points, 'value', r.value) order by r.points, r.name)
          from public.loyalty_rewards r where r.org_id = o.id and r.active), '[]'))
      from private.points(c.id) p) end
  from public.customers c join public.organizations o on o.id = c.org_id
  where c.id = p_customer and c.phone is not null
$$;
revoke all on function private.points_expire(integer, date), private.stamps(uuid), private.points(uuid), private.card(uuid) from public, anon, authenticated;

-- البطاقة اللي يفتحها العميل من رابطه بدون دخول، بألوان المحل
create or replace function public.public_card(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.card(c.id) - 'phone' - 'token' || jsonb_build_object('org', o.name, 'activity', o.activity, 'logo', to_jsonb(o) ->> 'logo_id',
    'color', o.card_color, 'accent', o.card_accent)
  from public.customers c join public.organizations o on o.id = c.org_id
  where c.token = p_token and c.phone is not null
$$;

-- نفس الدالة السابقة، و stamps فيها رصيد النقاط إذا كان النظام نقاطاً
create or replace function public.list_customers(p_search text default '') returns table (
  id uuid, token uuid, phone text, name text, stamps integer, visits integer, spent bigint, last_day date, matching bigint
)
language plpgsql stable security definer set search_path = '' as $$
declare
  me public.profiles := private.loyalty_member(true);
  by_points boolean := (select o.loyalty_points_per > 0 from public.organizations o where o.id = me.org_id);
begin
  return query
    select x.id, x.token, x.phone, x.name, case when by_points then (private.points(x.id)).balance else private.stamps(x.id) end,
      x.visits, x.spent, x.last_day, x.matching
    from (
      select c.id, c.token, c.phone, c.name, s.visits, s.spent, s.last_day, count(*) over () matching
      from public.customers c
      cross join lateral (
        select count(*)::integer visits, coalesce(sum(y.total), 0)::bigint spent, max(y.business_day) last_day
        from public.sales y where y.customer_id = c.id and y.voided_at is null
      ) s
      where c.org_id = me.org_id and c.phone is not null
        and (coalesce(p_search, '') = '' or strpos(c.phone, p_search) > 0 or strpos(c.name, p_search) > 0)
      order by s.last_day desc nulls last, s.spent desc, c.id limit 100
    ) x
    order by x.last_day desc nulls last, x.spent desc, x.id;
end $$;

-- سجل عميل: عملياته وتعديلات رصيده، مع الموظف والفرع. آخر 200 حركة.
create or replace function public.customer_history(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles := private.loyalty_member(true);
begin
  return (select private.card(c.id) || jsonb_build_object('expired', (private.points(c.id)).expired, 'history', coalesce((
    select jsonb_agg(to_jsonb(h) order by h.at desc) from (
      select * from (
        select s.created_at at, s.business_day as day, s.id sale_id, s.receipt_no, s.branch_name branch, s.cashier_name who, s.total,
          s.points earned, s.points_used used, s.stamps_used, s.reward_name reward, s.voided_at is not null voided, '' reason
        from public.sales s where s.customer_id = c.id
        union all
        select p.created_at, p.day, null, null, null, p.user_name, null, greatest(p.points, 0), greatest(-p.points, 0), 0, '', false, p.reason
        from public.point_changes p where p.customer_id = c.id
      ) y order by y.at desc limit 200
    ) h), '[]'))
    from public.customers c where c.id = p_id and c.org_id = me.org_id and c.phone is not null);
end $$;

create or replace function public.adjust_points(p_id uuid, p_points integer, p_reason text, p_request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.loyalty_member(true);
  org public.organizations;
  today date := private.business_day(me.org_id, now());
begin
  perform 1 from public.customers where id = p_id and org_id = me.org_id and phone is not null for update; -- مع قفل البيع، فما ينصرف الرصيد مرتين
  if not found then raise exception 'customer_not_found'; end if;
  if exists (select 1 from public.point_changes where org_id = me.org_id and request_id = p_request_id) then return; end if;
  select * into org from public.organizations where id = me.org_id;
  if org.loyalty_points_per = 0 then raise exception 'loyalty_off'; end if;
  if p_points < 0 and (private.points(p_id)).balance + p_points < 0 then raise exception 'points_short'; end if;
  insert into public.point_changes (org_id, customer_id, points, reason, points_expire, day, user_id, user_name, request_id)
  values (me.org_id, p_id, p_points, btrim(p_reason), case when p_points > 0 then private.points_expire(org.loyalty_months, today) end,
    today, me.user_id, me.name, p_request_id);
end $$;

-- ---------------------------------------------------------------- البيع
create or replace function public.create_sale(
  p_branch_id uuid, p_barber_id uuid, p_payment public.payment_method,
  p_items jsonb, p_expected_total integer, p_request_id uuid, p_discount integer default 0,
  p_customer jsonb default null -- {"phone","name","redeem"} للأختام، و {"phone","name","reward"} للنقاط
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
  gift public.loyalty_rewards;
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
    if org.loyalty_every = 0 and org.loyalty_points_per = 0 then raise exception 'loyalty_off'; end if;
    if jsonb_typeof(p_customer) <> 'object' or coalesce(p_customer ->> 'phone', '') !~ '^[1-9][0-9]{7,14}$'
       or length(coalesce(p_customer ->> 'name', '')) > 100
       or jsonb_typeof(coalesce(p_customer -> 'redeem', 'false')) <> 'boolean'
       or jsonb_typeof(coalesce(p_customer -> 'reward', '""')) not in ('string', 'null') then
      raise exception 'invalid_customer';
    end if;
    redeem := coalesce((p_customer ->> 'redeem')::boolean, false);
    -- التحديث يقفل سطر العميل، فما تنصرف نفس المكافأة من فرعين بنفس اللحظة
    insert into public.customers as c (org_id, phone, name)
    values (me.org_id, p_customer ->> 'phone', btrim(coalesce(p_customer ->> 'name', '')))
    on conflict (org_id, phone) do update set name = coalesce(nullif(excluded.name, ''), c.name)
    returning * into customer;
    if coalesce(p_customer ->> 'reward', '') <> '' then
      select * into gift from public.loyalty_rewards
      where id::text = lower(p_customer ->> 'reward') and org_id = me.org_id and active and org.loyalty_points_per > 0;
      if not found or (private.points(customer.id)).balance < gift.points then raise exception 'reward_unavailable'; end if;
      v_reward := least(sum_total - coalesce(p_discount, 0), gift.value);
    end if;
    if redeem then
      if org.loyalty_every = 0 or private.stamps(customer.id) < org.loyalty_every then raise exception 'reward_unavailable'; end if;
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
    customer_id, reward, stamps_used, points, points_expire, points_used, reward_name)
  values (me.org_id, br.id, br.name, br.next_receipt_no, barber.id, barber.name,
    me.user_id, me.name, p_payment, p_discount + v_reward, p_expected_total, today,
    (select coalesce(max(order_no), 0) + 1 from public.sales where branch_id = br.id and business_day = today), p_request_id,
    customer.id, v_reward, case when redeem then org.loyalty_every else 0 end,
    case when customer.id is not null and org.loyalty_points_per > 0 then p_expected_total / org.loyalty_points_per end,
    case when customer.id is not null and org.loyalty_points_per > 0 then private.points_expire(org.loyalty_months, today) end,
    coalesce(gift.points, 0), coalesce(gift.name, case when redeem then org.loyalty_reward end, ''))
  returning * into sale;

  insert into public.sale_items (sale_id, service_id, service_name, price, qty, options, line)
  select sale.id, (value ->> 'id')::uuid, value ->> 'name', (value ->> 'price')::integer, (value ->> 'qty')::integer,
    value ->> 'options', ordinality
  from jsonb_array_elements(lines) with ordinality;

  update public.branches set next_receipt_no = next_receipt_no + 1 where id = br.id;
  return sale;
end $$;

revoke all on function public.customer_history(uuid), public.adjust_points(uuid, integer, text, uuid) from public, anon, authenticated, service_role;
grant execute on function public.customer_history(uuid), public.adjust_points(uuid, integer, text, uuid) to authenticated;

notify pgrst, 'reload schema';
