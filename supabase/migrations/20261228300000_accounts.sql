-- كاشير جازة: المصاريف والإيجار ورواتب العمال ونسبهم وصافي الشهر.
--
--   * الكاشير يسجّل مصاريف فرعه في نفس اليوم فقط. الرواتب والإيجار والصافي للمالك وحده.
--   * المصروف والسلفة والخصم وصرف الراتب ما تنحذف ولا تتعدل. الغلط ينلغي بسبب مكتوب.
--   * عند صرف راتب شهر تنحفظ أرقامه كما هي، فما تتغير لو تغيّر الراتب أو انلغت عملية بعدها.
--   * الشهر حسب يوم العمل (من 5 الفجر)، والمبالغ بالهللة، والنسبة بجزء من عشرة آلاف (4000 = 40%).
--   * الملف آمن لو تشغّل أكثر من مرة.

-- عامل ما يحلق، مثل النظافة: له راتب وما يظهر في شاشة البيع
alter table public.barbers add column if not exists sells boolean not null default true;
grant insert (sells), update (sells) on public.barbers to authenticated;

-- ---------------------------------------------------------------- الجداول

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  branch_id uuid not null,
  category text not null check (category in ('supplies', 'hospitality', 'bills', 'maintenance', 'other')),
  amount integer not null check (amount between 1 and 10000000),
  note text not null default '' check (length(note) <= 200),
  business_day date not null,
  request_id uuid not null, -- يمنع التكرار لو انقطع النت وانضغط الحفظ مرة ثانية
  created_by uuid not null,
  created_by_name text not null,
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by_name text,
  void_reason text check (length(btrim(void_reason)) between 3 and 300),
  unique (org_id, request_id),
  foreign key (branch_id, org_id) references public.branches (id, org_id),
  foreign key (created_by, org_id) references public.profiles (user_id, org_id),
  check (category <> 'other' or length(btrim(note)) >= 2),
  check (num_nonnulls(voided_at, voided_by_name, void_reason) in (0, 3))
);
create index if not exists expenses_org_day on public.expenses (org_id, business_day);
create index if not exists expenses_branch_day on public.expenses (branch_id, business_day);

-- الإيجار وأي مبلغ ثابت. يتوزع بالتساوي على شهور فترته: إيجار 60,000 كل سنة = 5,000 في الشهر.
create table if not exists public.fixed_costs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  branch_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 100),
  amount integer not null check (amount between 1 and 1000000000),
  months smallint not null check (months in (1, 3, 6, 12)),
  start_month date not null check (extract(day from start_month) = 1),
  end_month date check (extract(day from end_month) = 1), -- آخر شهر ينحسب. قبل البداية = تسجّل بالغلط
  created_at timestamptz not null default now(),
  foreign key (branch_id, org_id) references public.branches (id, org_id)
);
create index if not exists fixed_costs_org on public.fixed_costs (org_id);
create index if not exists fixed_costs_branch on public.fixed_costs (branch_id);

-- راتب العامل ونسبته، بداية من شهر معيّن. التغيير ما يمس الشهور اللي قبله.
create table if not exists public.barber_pay (
  barber_id uuid not null,
  from_month date not null check (extract(day from from_month) = 1),
  org_id uuid not null references public.organizations,
  salary integer not null check (salary between 0 and 10000000),
  percent_bp integer not null check (percent_bp between 0 and 10000),
  primary key (barber_id, from_month),
  foreign key (barber_id, org_id) references public.barbers (id, org_id)
);
create index if not exists barber_pay_org on public.barber_pay (org_id);

create table if not exists public.pay_adjustments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  barber_id uuid not null,
  kind text not null check (kind in ('advance', 'deduction')), -- سلفة أو خصم
  amount integer not null check (amount between 1 and 10000000),
  note text not null default '' check (length(note) <= 200),
  business_day date not null,
  request_id uuid not null,
  created_by_name text not null,
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by_name text,
  void_reason text check (length(btrim(void_reason)) between 3 and 300),
  unique (org_id, request_id),
  foreign key (barber_id, org_id) references public.barbers (id, org_id),
  check (kind <> 'deduction' or length(btrim(note)) >= 2),
  check (num_nonnulls(voided_at, voided_by_name, void_reason) in (0, 3))
);
create index if not exists pay_adjustments_org on public.pay_adjustments (org_id);
create index if not exists pay_adjustments_barber_day on public.pay_adjustments (barber_id, business_day);

create table if not exists public.payroll (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  barber_id uuid not null,
  branch_id uuid not null,
  month date not null check (extract(day from month) = 1),
  salary integer not null,
  percent_bp integer not null,
  sales bigint not null,
  commission bigint not null,
  advances bigint not null,
  deductions bigint not null,
  net bigint not null check (net >= 0 and net = salary + commission - advances - deductions),
  paid_at timestamptz not null default now(),
  paid_by_name text not null,
  voided_at timestamptz,
  voided_by_name text,
  void_reason text check (length(btrim(void_reason)) between 3 and 300),
  foreign key (barber_id, org_id) references public.barbers (id, org_id),
  foreign key (branch_id, org_id) references public.branches (id, org_id),
  check (num_nonnulls(voided_at, voided_by_name, void_reason) in (0, 3))
);
create unique index if not exists payroll_once on public.payroll (barber_id, month) where voided_at is null;
create index if not exists payroll_org on public.payroll (org_id);
create index if not exists payroll_branch on public.payroll (branch_id);

-- ---------------------------------------------------------------- الصلاحيات

alter table public.expenses enable row level security;
alter table public.fixed_costs enable row level security;
alter table public.barber_pay enable row level security;
alter table public.pay_adjustments enable row level security;
alter table public.payroll enable row level security;

revoke all on public.expenses, public.fixed_costs, public.barber_pay, public.pay_adjustments, public.payroll
  from public, anon, authenticated, service_role;
grant select on public.expenses, public.fixed_costs, public.barber_pay, public.pay_adjustments, public.payroll to authenticated;
grant insert (org_id, branch_id, name, amount, months, start_month), update (end_month) on public.fixed_costs to authenticated;

drop policy if exists "المالك كل المصاريف والكاشير فرعه" on public.expenses;
create policy "المالك كل المصاريف والكاشير فرعه" on public.expenses for select to authenticated
  using (org_id = (select private.my_org()) and ((select private.is_owner()) or branch_id = (select private.my_branch())));

drop policy if exists "المالك فقط" on public.fixed_costs;
create policy "المالك فقط" on public.fixed_costs for all to authenticated
  using (org_id = (select private.my_org()) and (select private.is_owner()))
  with check (org_id = (select private.my_org()) and (select private.is_owner()));
drop policy if exists "المالك فقط" on public.barber_pay;
create policy "المالك فقط" on public.barber_pay for select to authenticated
  using (org_id = (select private.my_org()) and (select private.is_owner()));
drop policy if exists "المالك فقط" on public.pay_adjustments;
create policy "المالك فقط" on public.pay_adjustments for select to authenticated
  using (org_id = (select private.my_org()) and (select private.is_owner()));
drop policy if exists "المالك فقط" on public.payroll;
create policy "المالك فقط" on public.payroll for select to authenticated
  using (org_id = (select private.my_org()) and (select private.is_owner()));

-- ---------------------------------------------------------------- أدوات داخلية

create or replace function private.active_member(p_owner_only boolean) returns public.profiles
language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles;
begin
  select * into me from public.profiles where user_id = auth.uid() and active;
  if not found or (p_owner_only and me.role <> 'owner') then raise exception 'not_allowed'; end if;
  return me;
end $$;

create or replace function private.month_of(p_day date) returns date
language sql immutable set search_path = '' as $$ select date_trunc('month', p_day::timestamp)::date $$;

create or replace function private.valid_reason(p_reason text) returns text
language plpgsql immutable set search_path = '' as $$
begin
  if coalesce(length(btrim(p_reason)), 0) not between 3 and 300 then raise exception 'reason_required'; end if;
  return btrim(p_reason);
end $$;

-- مستحقات كل عامل في شهر. الشهر المصروف يرجع بأرقامه المحفوظة.
create or replace function private.wages(p_org uuid, p_month date)
returns table (
  barber_id uuid, name text, branch_id uuid, has_terms boolean, salary integer, percent_bp integer,
  sales bigint, commission bigint, advances bigint, deductions bigint, net bigint,
  payroll_id uuid, paid_at timestamptz, paid_by_name text
)
language sql stable security definer set search_path = '' as $$
  select b.id, b.name, coalesce(p.branch_id, b.branch_id), p.id is not null or t.salary is not null,
    v.salary, v.percent_bp, v.sales, v.commission, v.advances, v.deductions,
    v.salary + v.commission - v.advances - v.deductions, p.id, p.paid_at, p.paid_by_name
  from public.barbers b
  left join lateral (
    select x.salary, x.percent_bp from public.barber_pay x
    where x.barber_id = b.id and x.from_month <= p_month order by x.from_month desc limit 1
  ) t on true
  cross join lateral (
    select coalesce(sum(x.total), 0)::bigint total from public.sales x
    where x.barber_id = b.id and x.voided_at is null
      and x.business_day >= p_month and x.business_day < (p_month + interval '1 month')::date
  ) s
  cross join lateral (
    select count(*) n, coalesce(sum(x.amount) filter (where x.kind = 'advance'), 0)::bigint advances,
      coalesce(sum(x.amount) filter (where x.kind = 'deduction'), 0)::bigint deductions
    from public.pay_adjustments x
    where x.barber_id = b.id and x.voided_at is null
      and x.business_day >= p_month and x.business_day < (p_month + interval '1 month')::date
  ) a
  left join public.payroll p on p.barber_id = b.id and p.month = p_month and p.voided_at is null
  cross join lateral (
    select coalesce(p.salary, t.salary, 0) salary, coalesce(p.percent_bp, t.percent_bp, 0) percent_bp,
      coalesce(p.sales, s.total) sales,
      coalesce(p.commission, round(s.total * coalesce(t.percent_bp, 0) / 10000.0)::bigint) commission,
      coalesce(p.advances, a.advances) advances, coalesce(p.deductions, a.deductions) deductions
  ) v
  where b.org_id = p_org and (
    p.id is not null or s.total > 0 or a.n > 0
    or (b.active and (t.salary is not null or b.created_at < p_month + interval '1 month'))
  )
$$;

-- ---------------------------------------------------------------- المصاريف

create or replace function public.add_expense(
  p_branch_id uuid, p_category text, p_amount integer, p_note text, p_day date, p_request_id uuid
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.active_member(false);
  today date := private.business_day(me.org_id, now());
  result uuid;
begin
  if (me.role = 'cashier' and me.branch_id is distinct from p_branch_id)
     or not exists (select 1 from public.branches where id = p_branch_id and org_id = me.org_id) then
    raise exception 'not_allowed';
  end if;
  if p_day is null or p_day > today or p_day < date '2020-01-01' or (me.role = 'cashier' and p_day <> today) then
    raise exception 'invalid_day';
  end if;
  insert into public.expenses (org_id, branch_id, category, amount, note, business_day, request_id, created_by, created_by_name)
  values (me.org_id, p_branch_id, p_category, p_amount, btrim(coalesce(p_note, '')), p_day, p_request_id, me.user_id, me.name)
  on conflict (org_id, request_id) do nothing returning id into result;
  if result is null then
    select id into result from public.expenses
    where org_id = me.org_id and request_id = p_request_id and created_by = me.user_id and branch_id = p_branch_id
      and category = p_category and amount = p_amount and note = btrim(coalesce(p_note, '')) and business_day = p_day;
    if result is null then raise exception 'already_saved'; end if;
  end if;
  return result;
end $$;

-- الكاشير يلغي اللي سجّله هو في نفس اليوم. المالك يلغي أي مصروف.
create or replace function public.void_expense(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.active_member(false);
begin
  update public.expenses
  set voided_at = now(), voided_by_name = me.name, void_reason = private.valid_reason(p_reason)
  where id = p_id and org_id = me.org_id and voided_at is null
    and (me.role = 'owner' or (created_by = me.user_id and branch_id = me.branch_id
      and business_day = private.business_day(me.org_id, now())));
  if not found then raise exception 'not_allowed'; end if;
end $$;

-- ---------------------------------------------------------------- الرواتب (المالك فقط)

create or replace function public.set_pay(p_barber_id uuid, p_salary integer, p_percent_bp integer, p_from_month date)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.active_member(true);
begin
  perform 1 from public.barbers where id = p_barber_id and org_id = me.org_id for update;
  if not found then raise exception 'not_allowed'; end if;
  -- الجديد يسري من شهره وما بعده، فيلغي أي تغيير مجدول بعده
  delete from public.barber_pay where barber_id = p_barber_id and from_month >= p_from_month;
  insert into public.barber_pay (barber_id, from_month, org_id, salary, percent_bp)
  values (p_barber_id, p_from_month, me.org_id, p_salary, p_percent_bp);
end $$;

create or replace function public.add_adjustment(
  p_barber_id uuid, p_kind text, p_amount integer, p_note text, p_day date, p_request_id uuid
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.active_member(true);
  result uuid;
begin
  -- القفل يمنع إضافة سلفة في نفس لحظة صرف الراتب
  perform 1 from public.barbers where id = p_barber_id and org_id = me.org_id for update;
  if not found then raise exception 'not_allowed'; end if;
  select id into result from public.pay_adjustments
  where org_id = me.org_id and request_id = p_request_id and barber_id = p_barber_id and kind = p_kind
    and amount = p_amount and note = btrim(coalesce(p_note, '')) and business_day = p_day;
  if found then return result; end if;
  if exists (select 1 from public.pay_adjustments where org_id = me.org_id and request_id = p_request_id) then
    raise exception 'already_saved';
  end if;
  if p_day is null or p_day > private.business_day(me.org_id, now()) or p_day < date '2020-01-01' then
    raise exception 'invalid_day';
  end if;
  if exists (select 1 from public.payroll where barber_id = p_barber_id and month = private.month_of(p_day) and voided_at is null) then
    raise exception 'month_paid';
  end if;
  insert into public.pay_adjustments (org_id, barber_id, kind, amount, note, business_day, request_id, created_by_name)
  values (me.org_id, p_barber_id, p_kind, p_amount, btrim(coalesce(p_note, '')), p_day, p_request_id, me.name)
  returning id into result;
  return result;
end $$;

create or replace function public.void_adjustment(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.active_member(true);
  adj public.pay_adjustments;
begin
  select * into adj from public.pay_adjustments where id = p_id and org_id = me.org_id;
  if not found then raise exception 'not_allowed'; end if;
  perform 1 from public.barbers where id = adj.barber_id for update;
  if exists (select 1 from public.payroll where barber_id = adj.barber_id and month = private.month_of(adj.business_day) and voided_at is null) then
    raise exception 'month_paid';
  end if;
  update public.pay_adjustments
  set voided_at = now(), voided_by_name = me.name, void_reason = private.valid_reason(p_reason)
  where id = p_id and voided_at is null;
  if not found then raise exception 'not_allowed'; end if;
end $$;

-- p_expected_net هو المبلغ اللي شافه المالك. لو تغيّر بعد ما فتح الشاشة نرفض، بدل ما يصرف مبلغاً غلط.
create or replace function public.pay_worker(p_barber_id uuid, p_month date, p_expected_net bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.active_member(true);
  w record;
  result uuid;
begin
  perform 1 from public.barbers where id = p_barber_id and org_id = me.org_id for update;
  if not found then raise exception 'not_allowed'; end if;
  -- بعد نهاية الشهر فقط، عشان ما تضيع نسبة المبيعات الباقية
  if p_month >= private.month_of(private.business_day(me.org_id, now())) then raise exception 'month_not_finished'; end if;
  select * into w from private.wages(me.org_id, p_month) x where x.barber_id = p_barber_id;
  if not found or not w.has_terms then raise exception 'no_terms'; end if;
  if w.payroll_id is not null then raise exception 'month_paid'; end if;
  if w.net < 0 then raise exception 'net_negative'; end if;
  if w.net is distinct from p_expected_net then raise exception 'amount_changed'; end if;
  insert into public.payroll (org_id, barber_id, branch_id, month, salary, percent_bp, sales, commission, advances, deductions, net, paid_by_name)
  values (me.org_id, p_barber_id, w.branch_id, p_month, w.salary, w.percent_bp, w.sales, w.commission, w.advances, w.deductions, w.net, me.name)
  returning id into result;
  return result;
end $$;

create or replace function public.void_payroll(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.active_member(true);
begin
  update public.payroll
  set voided_at = now(), voided_by_name = me.name, void_reason = private.valid_reason(p_reason)
  where id = p_id and org_id = me.org_id and voided_at is null;
  if not found then raise exception 'not_allowed'; end if;
end $$;

-- ---------------------------------------------------------------- حساب الشهر
-- السلفة ما تنحسب مصروفاً، لأنها جزء من الراتب انصرف بدري.

create or replace function public.month_report(p_month date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me public.profiles := private.active_member(true);
  m date := private.month_of(p_month);
  next_m date := (private.month_of(p_month) + interval '1 month')::date;
  workers jsonb;
  branches jsonb;
begin
  select coalesce(jsonb_agg(to_jsonb(w) order by w.name, w.barber_id), '[]') into workers from private.wages(me.org_id, m) w;

  select coalesce(jsonb_agg(to_jsonb(r) - 'active' order by r.name), '[]') into branches from (
    select b.id, b.name, b.active,
      (select coalesce(sum(s.total), 0)::bigint from public.sales s
        where s.branch_id = b.id and s.voided_at is null and s.business_day >= m and s.business_day < next_m) sales,
      (select coalesce(jsonb_object_agg(e.category, e.total), '{}') from (
        select x.category, sum(x.amount)::bigint total from public.expenses x
        where x.branch_id = b.id and x.voided_at is null and x.business_day >= m and x.business_day < next_m
        group by x.category) e) expenses,
      -- القسمة بهذا الشكل تخلي مجموع الشهور يساوي المبلغ بالضبط بدون هللة ناقصة
      (select coalesce(sum(f.amount::bigint * (k.k + 1) / f.months - f.amount::bigint * k.k / f.months), 0)::bigint
        from public.fixed_costs f
        cross join lateral (select ((extract(year from m) - extract(year from f.start_month)) * 12
          + extract(month from m) - extract(month from f.start_month))::integer % f.months k) k
        where f.branch_id = b.id and f.start_month <= m and (f.end_month is null or f.end_month >= m)) fixed,
      (select coalesce(sum((w ->> 'salary')::bigint + (w ->> 'commission')::bigint - (w ->> 'deductions')::bigint), 0)::bigint
        from jsonb_array_elements(workers) w where (w ->> 'branch_id')::uuid = b.id) wages
    from public.branches b where b.org_id = me.org_id
  ) r where r.active or r.sales <> 0 or r.fixed <> 0 or r.wages <> 0 or r.expenses <> '{}';

  return jsonb_build_object('month', m,
    'current_month', private.month_of(private.business_day(me.org_id, now())),
    'branches', branches, 'workers', workers);
end $$;

-- ---------------------------------------------------------------- من يشغّل الدوال

revoke all on function private.active_member(boolean), private.month_of(date), private.valid_reason(text),
  private.wages(uuid, date) from public, anon, authenticated;
revoke all on function public.add_expense(uuid, text, integer, text, date, uuid), public.void_expense(uuid, text),
  public.set_pay(uuid, integer, integer, date), public.add_adjustment(uuid, text, integer, text, date, uuid),
  public.void_adjustment(uuid, text), public.pay_worker(uuid, date, bigint), public.void_payroll(uuid, text),
  public.month_report(date) from public, anon, service_role;
grant execute on function public.add_expense(uuid, text, integer, text, date, uuid), public.void_expense(uuid, text),
  public.set_pay(uuid, integer, integer, date), public.add_adjustment(uuid, text, integer, text, date, uuid),
  public.void_adjustment(uuid, text), public.pay_worker(uuid, date, bigint), public.void_payroll(uuid, text),
  public.month_report(date) to authenticated;

notify pgrst, 'reload schema';
