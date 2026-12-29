-- كاشير جازة: التصنيفات، والأنواع (الأحجام) والإضافات لكل منتج، ورقم الطلب اليومي.
--
--   * sizes و extras قوائم {"name","price"}، والسعر زيادة بالهللة فوق سعر المنتج في الفرع.
--   * اللي اختاره العميل ينكتب نصاً في بند العملية، فما يتغير الإيصال لو تغيّر المنتج بعدها.
--   * رقم الطلب يبدأ من 1 كل يوم في كل فرع. رقم الإيصال متسلسل مثل ما كان.
--   * الملف آمن لو تشغّل أكثر من مرة. شغّله بعد ملف الأنشطة (20261229000000).

create or replace function private.valid_choices(p jsonb, p_max integer) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p) <> 'array' then false else
    jsonb_array_length(p) <= p_max
    and not exists (
      select 1 from jsonb_array_elements(p) c
      where jsonb_typeof(c) <> 'object' or jsonb_typeof(c -> 'name') is distinct from 'string'
         or jsonb_typeof(c -> 'price') is distinct from 'number'
         or length(btrim(c ->> 'name')) not between 1 and 40 or c ->> 'name' <> btrim(c ->> 'name')
         or c ->> 'price' !~ '^[0-9]{1,7}$'
    )
    and (select count(*) = count(distinct c ->> 'name') from jsonb_array_elements(p) c)
  end
$$;
revoke all on function private.valid_choices(jsonb, integer) from public, anon;
grant execute on function private.valid_choices(jsonb, integer) to authenticated, service_role;

alter table public.services
  add column if not exists category text not null default ''
    check (length(category) <= 40 and category = btrim(category)),
  add column if not exists sizes jsonb not null default '[]' check (private.valid_choices(sizes, 10)),
  add column if not exists extras jsonb not null default '[]' check (private.valid_choices(extras, 20));
grant insert (category, sizes, extras), update (category, sizes, extras) on public.services to authenticated;

-- نفس المنتج ينباع في العملية باختيارات مختلفة
alter table public.sale_items
  add column if not exists options text not null default '',
  add column if not exists line smallint not null default 0,
  drop constraint if exists sale_items_pkey;
alter table public.sale_items add constraint sale_items_pkey primary key (sale_id, service_id, options);

alter table public.sales add column if not exists order_no integer check (order_no > 0);
create unique index if not exists sales_order_no on public.sales (branch_id, business_day, order_no);

-- ---------------------------------------------------------------- البيع
create or replace function public.create_sale(
  p_branch_id uuid, p_barber_id uuid, p_payment public.payment_method,
  p_items jsonb, p_expected_total integer, p_request_id uuid, p_discount integer default 0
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

  -- السعر أولاً، فلو تغيّر يشوف الكاشير السعر الجديد بدل رسالة الخصم
  if sum_total - coalesce(p_discount, 0) is distinct from p_expected_total then raise exception 'price_changed'; end if;
  if p_discount is null or p_discount < 0 or p_discount >= sum_total then raise exception 'invalid_discount'; end if;
  if me.role = 'cashier' and p_discount::bigint * 100 > sum_total * org.cashier_max_discount then
    raise exception 'discount_not_allowed';
  end if;

  today := private.business_day(me.org_id, now());
  insert into public.sales (org_id, branch_id, branch_name, receipt_no, barber_id, barber_name,
    cashier_id, cashier_name, payment, discount, total, business_day, order_no, request_id)
  values (me.org_id, br.id, br.name, br.next_receipt_no, barber.id, barber.name,
    me.user_id, me.name, p_payment, p_discount, p_expected_total, today,
    (select coalesce(max(order_no), 0) + 1 from public.sales where branch_id = br.id and business_day = today), p_request_id)
  returning * into sale;

  insert into public.sale_items (sale_id, service_id, service_name, price, qty, options, line)
  select sale.id, (value ->> 'id')::uuid, value ->> 'name', (value ->> 'price')::integer, (value ->> 'qty')::integer,
    value ->> 'options', ordinality
  from jsonb_array_elements(lines) with ordinality;

  update public.branches set next_receipt_no = next_receipt_no + 1 where id = br.id;
  return sale;
end $$;

notify pgrst, 'reload schema';
