-- كاشير جازة: ورقة اليومية.
--
--   * الحلاق يصوّر ورقته أو يكتب مبالغها مرة وحدة، وكل مبلغ ينحفظ عملية مستقلة بطريقة دفعها، فالتقرير والنسبة مضبوطة.
--   * ميزة خاصة: شغالة لمنشأة مالك النظام فقط، والمشترك ما يقدر يشغّلها لنفسه (بدون grant update).
--   * الصورة ما تنحفظ هنا. الورقة تنحفظ بمبالغها ومن سجّلها.
--   * نفس الورقة ما تتسجل مرتين، وإلغاؤها يلغي عملياتها بسبب مكتوب وبنفس صلاحيات الإلغاء.
--   * الملف آمن لو تشغّل أكثر من مرة. شغّله بعد ملف الباقات (20270111000000).

alter table public.organizations add column if not exists sheet_on boolean not null default false;
update public.organizations set sheet_on = true
where id in (select p.org_id from public.profiles p join private.platform_admins a on a.user_id = p.user_id);

create table if not exists private.sheets (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  branch_id uuid not null references public.branches,
  barber_id uuid not null references public.barbers,
  day date not null,
  lines jsonb not null, -- مرتبة: [["card", 1000], ["cash", 1500]]
  user_id uuid not null references public.profiles,
  user_name text not null,
  request_id uuid not null,
  created_at timestamptz not null default now(),
  unique (org_id, request_id)
);
create index if not exists sheets_branch on private.sheets (branch_id, day);
create table if not exists private.sheet_reads (
  org_id uuid not null references public.organizations,
  day date not null,
  n integer not null default 0,
  primary key (org_id, day)
);
revoke all on private.sheets, private.sheet_reads from public, anon, authenticated, service_role;
alter table public.sales add column if not exists sheet_id uuid references private.sheets;
create index if not exists sales_sheet on public.sales (sheet_id) where sheet_id is not null;

-- من يسجّل البيع في هذا الفرع، والميزة شغالة لمنشأته
create or replace function private.sheet_member(p_branch_id uuid) returns public.profiles
language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles;
begin
  select * into me from public.profiles where user_id = auth.uid() and active;
  if not found or not private.can('sell') or (me.role = 'cashier' and me.branch_id is distinct from p_branch_id)
    or not exists (select 1 from public.branches b join public.organizations o on o.id = b.org_id where b.id = p_branch_id and o.id = me.org_id and o.sheet_on)
  then raise exception 'not_allowed'; end if;
  return me;
end $$;

-- كل قراءة صورة لها تكلفة، فلها حد يومي. false = وصل الحد
create or replace function public.begin_sheet_read(p_branch_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := private.sheet_member(p_branch_id); used integer;
begin
  insert into private.sheet_reads as r (org_id, day, n) values (me.org_id, private.business_day(me.org_id, now()), 1)
  on conflict (org_id, day) do update set n = r.n + 1 returning n into used;
  return used <= 30;
end $$;

create or replace function public.record_sheet(p_branch_id uuid, p_barber_id uuid, p_day date, p_lines jsonb, p_request_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.sheet_member(p_branch_id);
  br public.branches;
  barber public.barbers;
  today date := private.business_day(me.org_id, now());
  v_lines jsonb;
  v_sheet uuid;
  v_service uuid;
  v_sale uuid;
  v_order integer;
  line jsonb;
  v_item constant text := 'من ورقة اليومية';
begin
  -- نفس قفل البيع، فأرقام الإيصالات متسلسلة
  select * into br from public.branches where id = p_branch_id for update;
  select id into v_sheet from private.sheets where org_id = me.org_id and request_id = p_request_id;
  if found then return v_sheet; end if;
  if not br.active then raise exception 'branch_inactive'; end if;
  select * into barber from public.barbers where id = p_barber_id and branch_id = br.id and active;
  if not found then raise exception 'barber_unavailable'; end if;
  if p_day is null or p_day not between today - 1 and today then raise exception 'bad_day'; end if;
  if p_request_id is null or jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 100 then raise exception 'invalid_sheet'; end if;
  for line in select value from jsonb_array_elements(p_lines) loop
    if jsonb_typeof(line) <> 'array' or coalesce(line ->> 0, '') not in ('cash', 'card', 'transfer') or jsonb_typeof(line -> 1) is distinct from 'number'
      or (line ->> 1) !~ '^[1-9][0-9]{0,6}$' then raise exception 'invalid_sheet'; end if;
  end loop;
  select jsonb_agg(value order by value ->> 0, (value ->> 1)::integer) into v_lines from jsonb_array_elements(p_lines);
  if exists (select 1 from private.sheets s where s.branch_id = br.id and s.barber_id = barber.id and s.day = p_day and s.lines = v_lines
    and exists (select 1 from public.sales where sheet_id = s.id and voided_at is null)) then raise exception 'duplicate_sheet'; end if;

  -- بند موقوف، فما يظهر في شاشة البيع
  insert into public.services (org_id, name, price, active) values (me.org_id, v_item, 100, false) on conflict (org_id, name) do nothing;
  select id into v_service from public.services where org_id = me.org_id and name = v_item;
  insert into private.sheets (org_id, branch_id, barber_id, day, lines, user_id, user_name, request_id)
  values (me.org_id, br.id, barber.id, p_day, v_lines, me.user_id, me.name, p_request_id) returning id into v_sheet;
  select coalesce(max(order_no), 0) into v_order from public.sales where branch_id = br.id and business_day = p_day;
  for line in select value from jsonb_array_elements(p_lines) loop
    v_order := v_order + 1;
    insert into public.sales (org_id, branch_id, branch_name, receipt_no, barber_id, barber_name, cashier_id, cashier_name, payment, total, business_day, order_no, request_id, sheet_id)
    values (me.org_id, br.id, br.name, br.next_receipt_no, barber.id, barber.name, me.user_id, me.name, (line ->> 0)::public.payment_method, (line ->> 1)::integer,
      p_day, v_order, gen_random_uuid(), v_sheet) returning id into v_sale;
    insert into public.sale_items (sale_id, service_id, service_name, price, qty) values (v_sale, v_service, v_item, (line ->> 1)::integer, 1);
    br.next_receipt_no := br.next_receipt_no + 1;
  end loop;
  update public.branches set next_receipt_no = br.next_receipt_no where id = br.id;
  return v_sheet;
end $$;

-- أوراق اليوم وأمس، والعمليات المسجلة مباشرة لكل عامل عشان ما تنحسب مرتين
create or replace function public.branch_sheets(p_branch_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles := private.sheet_member(p_branch_id); today date := private.business_day(me.org_id, now()); see boolean := private.can('report');
begin
  return jsonb_build_object(
    'sheets', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'day', s.day, 'barber', b.name, 'by', s.user_name, 'count', t.n, 'total', t.total, 'card', t.card, 'cash', t.cash, 'transfer', t.transfer) order by s.created_at desc)
      from private.sheets s join public.barbers b on b.id = s.barber_id
      cross join lateral (select count(*) n, coalesce(sum(total), 0) total, coalesce(sum(total) filter (where payment = 'card'), 0) card,
        coalesce(sum(total) filter (where payment = 'cash'), 0) cash, coalesce(sum(total) filter (where payment = 'transfer'), 0) transfer
        from public.sales where sheet_id = s.id and voided_at is null) t
      where s.branch_id = p_branch_id and s.day >= today - 1 and t.n > 0 and (see or s.user_id = me.user_id)), '[]'),
    'live', coalesce((select jsonb_agg(l) from (select barber_id, business_day as day, count(*) n, sum(total) total from public.sales
      where branch_id = p_branch_id and business_day >= today - 1 and voided_at is null and sheet_id is null and barber_id is not null and (see or cashier_id = me.user_id)
      group by barber_id, business_day) l), '[]'));
end $$;

create or replace function public.void_sheet(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_sale uuid; v_branch uuid;
begin
  select branch_id into v_branch from private.sheets where id = p_id;
  if not found then raise exception 'not_allowed'; end if;
  perform private.sheet_member(v_branch);
  for v_sale in select id from public.sales where sheet_id = p_id and voided_at is null order by receipt_no loop
    perform public.void_sale(v_sale, p_reason); -- الصلاحية والسبب واليوم تنفحص هناك
  end loop;
end $$;

revoke all on function private.sheet_member(uuid), public.begin_sheet_read(uuid), public.record_sheet(uuid, uuid, date, jsonb, uuid),
  public.branch_sheets(uuid), public.void_sheet(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.begin_sheet_read(uuid), public.record_sheet(uuid, uuid, date, jsonb, uuid),
  public.branch_sheets(uuid), public.void_sheet(uuid, text) to authenticated;

notify pgrst, 'reload schema';
