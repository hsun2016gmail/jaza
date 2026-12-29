-- كاشير جازة: أنشطة الخدمات، والخصم، والبيع بدون تحديد الموظف.
--
--   * كل منشأة لها نشاط، وتتغير به الكلمات في الشاشات فقط (حلاق، فني، خياط...).
--   * total هو المبلغ المدفوع بعد الخصم، وعليه تنحسب المبيعات والنسب. السعر قبل الخصم = total + discount.
--   * خصم الكاشير له حد يحدده المالك، وهو صفر في البداية.
--   * الملف آمن لو تشغّل أكثر من مرة.

alter table public.organizations
  add column if not exists activity text not null default 'barber'
    check (activity in ('barber', 'cafe', 'beauty', 'carwash', 'repair', 'tailor', 'laundry', 'other')),
  add column if not exists sell_without_worker boolean not null default false,
  add column if not exists cashier_max_discount smallint not null default 0 check (cashier_max_discount between 0 and 100);
grant update (activity, sell_without_worker, cashier_max_discount) on public.organizations to authenticated;

alter table public.sales
  add column if not exists discount integer not null default 0 check (discount >= 0),
  alter column barber_id drop not null,
  alter column barber_name drop not null,
  drop constraint if exists sales_worker_pair;
alter table public.sales add constraint sales_worker_pair check (num_nulls(barber_id, barber_name) in (0, 2));

-- ---------------------------------------------------------------- البيع
-- النسخة السابقة من الدالة بدون الخصم. الجديدة تقبل نفس الطلب القديم، لأن الخصم اختياري.
drop function if exists public.create_sale(uuid, uuid, public.payment_method, jsonb, integer, uuid);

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
  asked integer;
  found_count integer;
  sum_total bigint;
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
  if exists (
    select 1 from jsonb_array_elements(p_items) i
    where jsonb_typeof(i -> 'service_id') is distinct from 'string'
       or coalesce(i ->> 'qty', '') !~ '^([1-9]|1[0-9]|20)$'
  ) then
    raise exception 'invalid_sale';
  end if;

  select count(*), count(distinct i ->> 'service_id') into asked, found_count from jsonb_array_elements(p_items) i;
  if asked <> found_count then raise exception 'invalid_sale'; end if;

  select count(*), sum(coalesce(b.price, s.price)::bigint * (i ->> 'qty')::integer) into found_count, sum_total
  from jsonb_array_elements(p_items) i
  join public.services s on s.id::text = lower(i ->> 'service_id') and s.org_id = me.org_id and s.active
  left join public.branch_service_prices b on b.service_id = s.id and b.branch_id = br.id;
  if found_count <> asked then raise exception 'service_unavailable'; end if;
  -- السعر أولاً، فلو تغيّر يشوف الكاشير السعر الجديد بدل رسالة الخصم
  if sum_total - coalesce(p_discount, 0) is distinct from p_expected_total then raise exception 'price_changed'; end if;
  if p_discount is null or p_discount < 0 or p_discount >= sum_total then raise exception 'invalid_discount'; end if;
  if me.role = 'cashier' and p_discount::bigint * 100 > sum_total * org.cashier_max_discount then
    raise exception 'discount_not_allowed';
  end if;

  insert into public.sales (org_id, branch_id, branch_name, receipt_no, barber_id, barber_name,
    cashier_id, cashier_name, payment, discount, total, business_day, request_id)
  values (me.org_id, br.id, br.name, br.next_receipt_no, barber.id, barber.name,
    me.user_id, me.name, p_payment, p_discount, p_expected_total, private.business_day(me.org_id, now()), p_request_id)
  returning * into sale;

  insert into public.sale_items (sale_id, service_id, service_name, price, qty)
  select sale.id, s.id, s.name, coalesce(b.price, s.price), (i ->> 'qty')::integer
  from jsonb_array_elements(p_items) i
  join public.services s on s.id::text = lower(i ->> 'service_id')
  left join public.branch_service_prices b on b.service_id = s.id and b.branch_id = br.id;

  update public.branches set next_receipt_no = next_receipt_no + 1 where id = br.id;
  return sale;
end $$;

revoke all on function public.create_sale(uuid, uuid, public.payment_method, jsonb, integer, uuid, integer) from public, anon, service_role;
grant execute on function public.create_sale(uuid, uuid, public.payment_method, jsonb, integer, uuid, integer) to authenticated;

notify pgrst, 'reload schema';
