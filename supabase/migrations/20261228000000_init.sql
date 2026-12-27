-- كاشير جازة: الجداول والصلاحيات.
--
-- القواعد الأساسية:
--   * كل منشأة معزولة عن غيرها، والكاشير ما يشوف إلا فرعه.
--   * البيع والإلغاء عبر الدالتين create_sale و void_sale فقط. ما فيه كتابة مباشرة على العمليات.
--   * العملية ما تنحذف ولا تتعدل. التغيير الوحيد المسموح هو الإلغاء مرة واحدة بسبب.
--   * كل المبالغ أعداد صحيحة بالهللة (100 هللة = 1 ريال).

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create type public.user_role as enum ('owner', 'cashier');
create type public.payment_method as enum ('cash', 'card', 'transfer');

-- ---------------------------------------------------------------- الجداول

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 100),
  timezone text not null default 'Asia/Riyadh',
  -- الصالون يسهر بعد 12، فاليوم يبدأ 5 الفجر: حلاقة الساعة 1 ليلاً تنحسب على اليوم اللي قبله.
  day_start_hour smallint not null default 5 check (day_start_hour between 0 and 12),
  created_at timestamptz not null default now()
);

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  name text not null check (length(btrim(name)) between 1 and 100),
  active boolean not null default true,
  next_receipt_no integer not null default 1,
  created_at timestamptz not null default now(),
  unique (org_id, name),
  unique (id, org_id) -- عشان الجداول الثانية تتأكد أن الفرع من نفس المنشأة
);

-- الحساب نفسه (البريد وكلمة المرور) في auth.users، وهنا دوره ومنشأته وفرعه.
create table public.profiles (
  user_id uuid primary key references auth.users,
  org_id uuid not null references public.organizations,
  role public.user_role not null,
  branch_id uuid,
  name text not null check (length(btrim(name)) between 1 and 100),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id, org_id),
  foreign key (branch_id, org_id) references public.branches (id, org_id),
  check ((role = 'cashier') = (branch_id is not null)) -- الكاشير له فرع، والمالك ما له فرع محدد
);
create index on public.profiles (org_id);
create index on public.profiles (branch_id);

create table public.barbers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  branch_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 100),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, org_id),
  foreign key (branch_id, org_id) references public.branches (id, org_id)
);
create index on public.barbers (org_id);
create index on public.barbers (branch_id);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  name text not null check (length(btrim(name)) between 1 and 100),
  price integer not null check (price between 1 and 10000000),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (org_id, name),
  unique (id, org_id)
);

-- سعر خاص بفرع. إذا ما فيه سطر هنا، ينطبق السعر الأساسي من services.
create table public.branch_service_prices (
  branch_id uuid not null,
  service_id uuid not null,
  org_id uuid not null references public.organizations,
  price integer not null check (price between 1 and 10000000),
  primary key (branch_id, service_id),
  foreign key (branch_id, org_id) references public.branches (id, org_id),
  foreign key (service_id, org_id) references public.services (id, org_id)
);
create index on public.branch_service_prices (service_id);
create index on public.branch_service_prices (org_id);

-- الأسماء والأسعار تنحفظ مع العملية، فتغييرها لاحقاً ما يغيّر الإيصالات القديمة.
create table public.sales (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  branch_id uuid not null,
  branch_name text not null,
  receipt_no integer not null,
  barber_id uuid not null,
  barber_name text not null,
  cashier_id uuid not null,
  cashier_name text not null,
  payment public.payment_method not null,
  total integer not null check (total > 0),
  business_day date not null, -- يوم العمل (من 5 الفجر)، وعليه تعتمد التقارير
  request_id uuid not null,   -- يمنع تكرار العملية لو انضغط الزر مرتين أو انقطع النت
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid,
  voided_by_name text,
  void_reason text,
  unique (branch_id, receipt_no),
  unique (branch_id, request_id),
  foreign key (branch_id, org_id) references public.branches (id, org_id),
  foreign key (barber_id, org_id) references public.barbers (id, org_id),
  foreign key (cashier_id, org_id) references public.profiles (user_id, org_id),
  foreign key (voided_by, org_id) references public.profiles (user_id, org_id),
  check (num_nonnulls(voided_at, voided_by, voided_by_name, void_reason) in (0, 4)),
  check (length(btrim(void_reason)) between 3 and 300)
);
create index on public.sales (org_id, business_day);
create index on public.sales (branch_id, business_day);
create index on public.sales (barber_id);
create index on public.sales (cashier_id);
create index on public.sales (voided_by);

create table public.sale_items (
  sale_id uuid not null references public.sales,
  service_id uuid not null references public.services,
  service_name text not null,
  price integer not null check (price > 0),
  qty integer not null check (qty between 1 and 20),
  primary key (sale_id, service_id)
);
create index on public.sale_items (service_id);

-- ---------------------------------------------------------------- منع الحذف والتعديل
-- يشتغل حتى مع مفتاح الخادم (service_role)، مو بس مع مستخدمي التطبيق.

create function private.protect_sales() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and tg_table_name = 'sales' then
    if old.voided_at is null and new.voided_at is not null
       and to_jsonb(new) - array['voided_at', 'voided_by', 'voided_by_name', 'void_reason']
         = to_jsonb(old) - array['voided_at', 'voided_by', 'voided_by_name', 'void_reason'] then
      return new;
    end if;
  end if;
  raise exception 'sale_is_immutable';
end $$;

create trigger protect before update or delete on public.sales
  for each row execute function private.protect_sales();
create trigger protect before update or delete on public.sale_items
  for each row execute function private.protect_sales();
create trigger protect_truncate before truncate on public.sales
  for each statement execute function private.protect_sales();
create trigger protect_truncate before truncate on public.sale_items
  for each statement execute function private.protect_sales();

-- ---------------------------------------------------------------- مين المستخدم الحالي
-- ترجع null للحساب الموقوف، فيفقد كل صلاحياته فوراً.

create function private.my_org() returns uuid
language sql stable security definer set search_path = '' as $$
  select org_id from public.profiles where user_id = auth.uid() and active
$$;

create function private.my_branch() returns uuid
language sql stable security definer set search_path = '' as $$
  select branch_id from public.profiles where user_id = auth.uid() and active
$$;

create function private.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where user_id = auth.uid() and active and role = 'owner')
$$;

-- يوم العمل لوقت معيّن حسب توقيت المنشأة وساعة بداية يومها.
create function private.business_day(p_org uuid, p_at timestamptz) returns date
language sql stable security definer set search_path = '' as $$
  select ((p_at at time zone timezone) - make_interval(hours => day_start_hour))::date
  from public.organizations where id = p_org
$$;

-- ---------------------------------------------------------------- الصلاحيات (RLS)

alter table public.organizations enable row level security;
alter table public.branches enable row level security;
alter table public.profiles enable row level security;
alter table public.barbers enable row level security;
alter table public.services enable row level security;
alter table public.branch_service_prices enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;

-- Supabase يعطي صلاحيات واسعة تلقائياً، فنشيلها ونعطي المطلوب بالضبط.
revoke all on public.organizations, public.branches, public.profiles, public.barbers, public.services,
  public.branch_service_prices, public.sales, public.sale_items from public, anon, authenticated;

grant select on public.organizations, public.branches, public.profiles, public.barbers, public.services,
  public.branch_service_prices, public.sales, public.sale_items to authenticated;
grant update (name) on public.organizations to authenticated;
grant insert (org_id, name), update (name, active) on public.branches to authenticated;
grant update (name, active, branch_id) on public.profiles to authenticated;
grant insert (org_id, branch_id, name), update (branch_id, name, active) on public.barbers to authenticated;
grant insert (org_id, name, price), update (name, price, active) on public.services to authenticated;
grant insert, update (price), delete on public.branch_service_prices to authenticated;
grant all on public.organizations, public.branches, public.profiles, public.barbers, public.services,
  public.branch_service_prices, public.sales, public.sale_items to service_role;

create policy "أعضاء المنشأة يقرأونها" on public.organizations for select to authenticated
  using (id = (select private.my_org()));
create policy "المالك يعدّل منشأته" on public.organizations for update to authenticated
  using (id = (select private.my_org()) and (select private.is_owner()));

create policy "المالك كل الفروع والكاشير فرعه" on public.branches for select to authenticated
  using (org_id = (select private.my_org()) and ((select private.is_owner()) or id = (select private.my_branch())));
create policy "المالك يضيف فروع" on public.branches for insert to authenticated
  with check (org_id = (select private.my_org()) and (select private.is_owner()));
create policy "المالك يعدّل الفروع" on public.branches for update to authenticated
  using (org_id = (select private.my_org()) and (select private.is_owner()));

-- المستخدم يقرأ ملفه حتى لو موقوف، عشان التطبيق يقول له إن حسابه موقوف.
create policy "ملفي أو المالك يقرأ الكل" on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or (org_id = (select private.my_org()) and (select private.is_owner())));
create policy "المالك يعدّل الكاشيرات" on public.profiles for update to authenticated
  using (org_id = (select private.my_org()) and (select private.is_owner()) and role = 'cashier');

create policy "المالك كل الحلاقين والكاشير فرعه" on public.barbers for select to authenticated
  using (org_id = (select private.my_org()) and ((select private.is_owner()) or branch_id = (select private.my_branch())));
create policy "المالك يضيف حلاقين" on public.barbers for insert to authenticated
  with check (org_id = (select private.my_org()) and (select private.is_owner()));
create policy "المالك يعدّل الحلاقين" on public.barbers for update to authenticated
  using (org_id = (select private.my_org()) and (select private.is_owner()));

create policy "أعضاء المنشأة يقرأون الخدمات" on public.services for select to authenticated
  using (org_id = (select private.my_org()));
create policy "المالك يضيف خدمات" on public.services for insert to authenticated
  with check (org_id = (select private.my_org()) and (select private.is_owner()));
create policy "المالك يعدّل الخدمات" on public.services for update to authenticated
  using (org_id = (select private.my_org()) and (select private.is_owner()));

create policy "المالك كل الأسعار والكاشير فرعه" on public.branch_service_prices for select to authenticated
  using (org_id = (select private.my_org()) and ((select private.is_owner()) or branch_id = (select private.my_branch())));
create policy "المالك يضيف سعر فرع" on public.branch_service_prices for insert to authenticated
  with check (org_id = (select private.my_org()) and (select private.is_owner()));
create policy "المالك يعدّل سعر فرع" on public.branch_service_prices for update to authenticated
  using (org_id = (select private.my_org()) and (select private.is_owner()));
create policy "المالك يرجع للسعر الأساسي" on public.branch_service_prices for delete to authenticated
  using (org_id = (select private.my_org()) and (select private.is_owner()));

-- قراءة فقط. الكتابة عبر الدوال تحت.
create policy "المالك كل العمليات والكاشير فرعه" on public.sales for select to authenticated
  using (org_id = (select private.my_org()) and ((select private.is_owner()) or branch_id = (select private.my_branch())));
create policy "بنود العمليات المسموحة" on public.sale_items for select to authenticated
  using (exists (select 1 from public.sales s where s.id = sale_id)); -- تنطبق صلاحيات sales

-- ---------------------------------------------------------------- البيع

-- p_items مثل: [{"service_id": "...", "qty": 1}]
-- p_expected_total هو الإجمالي اللي شافه الكاشير. لو تغيّر السعر بعد ما فتح الشاشة، نرفض بدل ما يستلم مبلغاً غلط.
create function public.create_sale(
  p_branch_id uuid, p_barber_id uuid, p_payment public.payment_method,
  p_items jsonb, p_expected_total integer, p_request_id uuid
) returns public.sales
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles;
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

  select * into barber from public.barbers where id = p_barber_id and branch_id = br.id and active;
  if not found then raise exception 'barber_unavailable'; end if;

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
  if sum_total is distinct from p_expected_total then raise exception 'price_changed'; end if;

  insert into public.sales (org_id, branch_id, branch_name, receipt_no, barber_id, barber_name,
    cashier_id, cashier_name, payment, total, business_day, request_id)
  values (me.org_id, br.id, br.name, br.next_receipt_no, barber.id, barber.name,
    me.user_id, me.name, p_payment, sum_total, private.business_day(me.org_id, now()), p_request_id)
  returning * into sale;

  insert into public.sale_items (sale_id, service_id, service_name, price, qty)
  select sale.id, s.id, s.name, coalesce(b.price, s.price), (i ->> 'qty')::integer
  from jsonb_array_elements(p_items) i
  join public.services s on s.id::text = lower(i ->> 'service_id')
  left join public.branch_service_prices b on b.service_id = s.id and b.branch_id = br.id;

  update public.branches set next_receipt_no = next_receipt_no + 1 where id = br.id;
  return sale;
end $$;

-- ---------------------------------------------------------------- الإلغاء
-- الكاشير: عمليات فرعه في نفس اليوم. المالك: أي عملية في منشأته.

create function public.void_sale(p_sale_id uuid, p_reason text) returns public.sales
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles;
  sale public.sales;
begin
  select * into me from public.profiles where user_id = auth.uid() and active;
  if not found then raise exception 'not_allowed'; end if;

  select * into sale from public.sales where id = p_sale_id and org_id = me.org_id for update;
  if not found or (me.role = 'cashier' and sale.branch_id is distinct from me.branch_id) then
    raise exception 'sale_not_found';
  end if;

  if me.role = 'cashier' and sale.business_day <> private.business_day(me.org_id, now()) then raise exception 'void_day_passed'; end if;
  if sale.voided_at is not null then raise exception 'already_voided'; end if;
  if coalesce(length(btrim(p_reason)), 0) not between 3 and 300 then raise exception 'reason_required'; end if;

  update public.sales
  set voided_at = now(), voided_by = me.user_id, voided_by_name = me.name, void_reason = btrim(p_reason)
  where id = sale.id returning * into sale;
  return sale;
end $$;

-- ---------------------------------------------------------------- تجهيز منشأة جديدة
-- تشتغل من SQL Editor في Supabase فقط، بعد إنشاء حساب المالك في Authentication:
--   select private.setup_organization('البريد', 'اسم الصالون', 'اسم المالك', array['الفرع الأول', 'الفرع الثاني']);

create function private.setup_organization(p_email text, p_org text, p_owner text, p_branches text[]) returns uuid
language plpgsql set search_path = '' as $$
declare
  owner_id uuid;
  new_org uuid;
begin
  select id into owner_id from auth.users where lower(email) = lower(btrim(p_email));
  if not found then raise exception 'ما فيه حساب بهذا البريد. أنشئه أولاً من Authentication ثم Users'; end if;
  insert into public.organizations (name) values (p_org) returning id into new_org;
  insert into public.profiles (user_id, org_id, role, name) values (owner_id, new_org, 'owner', p_owner);
  insert into public.branches (org_id, name) select new_org, b from unnest(p_branches) b;
  return new_org;
end $$;

-- ---------------------------------------------------------------- من يشغّل الدوال

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_org(), private.my_branch(), private.is_owner() to authenticated;

revoke all on function public.create_sale(uuid, uuid, public.payment_method, jsonb, integer, uuid),
  public.void_sale(uuid, text) from public, anon, service_role;
grant execute on function public.create_sale(uuid, uuid, public.payment_method, jsonb, integer, uuid),
  public.void_sale(uuid, text) to authenticated;
