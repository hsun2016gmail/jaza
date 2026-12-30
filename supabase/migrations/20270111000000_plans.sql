-- كاشير جازة: باقات الاشتراك.
--
--   * basic الأساسية: البيع والتقارير والمصاريف والرواتب والمنيو. advanced تزيد التحضير والبيجر والولاء والمخزون.
--     business تزيد الحضور والصلاحيات الخاصة لكل موظف. الأسعار في التطبيق: lib/plans.ts
--   * كل منشأة موجودة الآن وكل تجربة جديدة على business، فما يتقفل شي على أحد لين يسجّل المدير باقته.
--   * النزول لباقة أقل يوقف الميزة ويبقي بياناتها محفوظة، وترجع مع الترقية.
--   * الفرض هنا في قاعدة البيانات، والتطبيق يعرض صفحة الترقية فقط.
--   * الملف آمن لو تشغّل أكثر من مرة. شغّله بعد ملف «طالع مؤقتاً» (20270110000000).

-- بدون grant update، فالمشترك ما يقدر يغيّر باقته بنفسه
alter table public.organizations add column if not exists plan text not null default 'business' check (plan in ('basic', 'advanced', 'business'));

create or replace function private.plan_has(p_org uuid, p_need text) returns boolean
language sql stable security definer set search_path = '' as $$
  select plan = 'business' or plan = p_need from public.organizations where id = p_org
$$;

-- التحضير والبيجر والولاء لها مفاتيح في المنشأة نفسها
create or replace function private.plan_switches() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.plan <> 'basic' then return new; end if;
  if tg_op = 'UPDATE' and old.plan <> 'basic' then
    new.prep_on := false;
    new.pager_on := false;
    new.loyalty_every := 0;
    new.loyalty_points_per := 0;
  elsif new.prep_on or new.pager_on or new.loyalty_every > 0 or new.loyalty_points_per > 0 then
    raise exception 'plan_required';
  end if;
  return new;
end $$;
create or replace trigger plan_switches before insert or update on public.organizations
  for each row execute function private.plan_switches();

-- أي كتابة جديدة في ميزة خارج الباقة تنرفض. tg_argv[0] = أقل باقة فيها الميزة
create or replace function private.plan_needs() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not private.plan_has((to_jsonb(new) ->> 'org_id')::uuid, tg_argv[0]) then raise exception 'plan_required'; end if;
  return new;
end $$;
create or replace trigger plan_needs before insert on public.stock_items
  for each row execute function private.plan_needs('advanced');
create or replace trigger plan_needs before insert on public.service_recipes
  for each row execute function private.plan_needs('advanced');
create or replace trigger plan_needs before insert on public.stock_moves
  for each row when (new.kind not in ('sale', 'void')) execute function private.plan_needs('advanced');
create or replace trigger plan_needs before insert on private.attendance
  for each row execute function private.plan_needs('business');

create or replace function private.plan_shift() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not private.plan_has((select org_id from public.profiles where user_id = new.user_id), 'business') then raise exception 'plan_required'; end if;
  return new;
end $$;
create or replace trigger plan_needs before insert or update on private.shifts
  for each row execute function private.plan_shift();

-- بدون باقة الأعمال: الأدوار الجاهزة فقط (نفس JOBS في lib/permissions.ts). الصلاحيات الخاصة السابقة تبقى لين تتعدل.
create or replace function private.plan_permissions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.role = 'owner' or private.plan_has(new.org_id, 'business') then return new; end if;
  if tg_op = 'UPDATE' then
    if new.permissions <@ old.permissions and new.permissions @> old.permissions then return new; end if;
  end if;
  if not exists (
    select 1 from (values
      ('sell,discount,void,report,expenses'), ('sell'), ('sell,discount,void,void_any,report,expenses,stock,prep'),
      ('prep'), ('report,expenses'), ('')
    ) j (list)
    where new.permissions <@ string_to_array(j.list, ',') and new.permissions @> string_to_array(j.list, ',')
  ) then raise exception 'plan_required'; end if;
  return new;
end $$;
create or replace trigger plan_permissions before insert or update of permissions on public.profiles
  for each row execute function private.plan_permissions();

-- نفس دالة ملف المخزون، وما تنقص شيئاً في الباقة الأساسية
create or replace function private.stock_on_sale() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  with used as (
    select l.org_id, l.branch_id, l.item_id, l.sale_id, l.cashier_name, sum(l.qty) as qty
    from (
      -- الإضافة اللي تستبدل مكوناً تنقصه، وما ينزل مكون السطر الواحد تحت الصفر
      select s.org_id, s.branch_id, r.item_id, s.id as sale_id, s.cashier_name, greatest(0, sum(r.qty)) * a.qty as qty
      from added a
      join public.sales s on s.id = a.sale_id
      join public.organizations o on o.id = s.org_id and o.plan <> 'basic'
      join public.service_recipes r on r.service_id = a.service_id
        and (r.choice = '' or strpos('، ' || a.options || '، ', '، ' || r.choice || '، ') > 0)
      join public.stock_items i on i.id = r.item_id and i.active
      group by s.org_id, s.branch_id, r.item_id, s.id, s.cashier_name, a.service_id, a.options, a.qty
    ) l
    group by l.org_id, l.branch_id, l.item_id, l.sale_id, l.cashier_name
    having sum(l.qty) > 0
  ), logged as (
    insert into public.stock_moves (org_id, branch_id, item_id, kind, qty, created_by_name, sale_id)
    select org_id, branch_id, item_id, 'sale', -qty, cashier_name, sale_id from used
  )
  insert into public.stock_levels as l (org_id, branch_id, item_id, qty)
  select org_id, branch_id, item_id, -sum(qty) from used group by org_id, branch_id, item_id order by branch_id, item_id
  on conflict (branch_id, item_id) do update set qty = l.qty + excluded.qty;
  return null;
end $$;

-- ---------------------------------------------------------------- JAZA HQ

create or replace function private.plan_name(p text) returns text
language sql immutable set search_path = '' as $$
  select case p when 'basic' then 'الأساسية' when 'advanced' then 'المتقدمة' else 'الأعمال' end
$$;

create or replace function public.hq_plans() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.hq_can('any') then raise exception 'not_allowed'; end if;
  return (select coalesce(jsonb_object_agg(id, plan), '{}') from public.organizations);
end $$;

create or replace function public.set_plan(p_org_id uuid, p_plan text) returns void
language plpgsql security definer set search_path = '' as $$
declare org_name text := private.hq_subscriber(p_org_id, 'billing'); was text;
begin
  if p_plan is null or p_plan not in ('basic', 'advanced', 'business') then raise exception 'invalid_plan'; end if;
  select plan into was from public.organizations where id = p_org_id for update;
  if was = p_plan then return; end if;
  update public.organizations set plan = p_plan where id = p_org_id;
  perform private.hq_write(org_name, format('غيّر الباقة من %s إلى %s', private.plan_name(was), private.plan_name(p_plan)));
end $$;

-- الدفعة والباقة معاً: ينحفظون كلهم أو ولا واحد
create or replace function public.pay_plan(
  p_org_id uuid, p_amount integer, p_paid_on date, p_months integer, p_until date, p_note text, p_request_id uuid, p_plan text
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.record_payment(p_org_id, p_amount, p_paid_on, p_months, p_until, p_note, p_request_id);
  perform public.set_plan(p_org_id, p_plan);
end $$;

revoke all on function private.plan_has(uuid, text), private.plan_switches(), private.plan_needs(), private.plan_shift(), private.plan_permissions(),
  private.plan_name(text), public.hq_plans(), public.set_plan(uuid, text),
  public.pay_plan(uuid, integer, date, integer, date, text, uuid, text) from public, anon, authenticated;
grant execute on function public.hq_plans(), public.set_plan(uuid, text),
  public.pay_plan(uuid, integer, date, integer, date, text, uuid, text) to authenticated;

notify pgrst, 'reload schema';
