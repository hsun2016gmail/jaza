-- كاشير جازة: الأدوار والصلاحيات.
--
--   * المالك له كل شيء. كل موظف له فرع وقائمة صلاحيات يحددها المالك، والأدوار الجاهزة في التطبيق مجرد قوائم معبأة.
--   * القيمة التلقائية هي نفس اللي كان الكاشير يقدر عليه، فما يتغيّر شي على الحسابات الحالية.
--   * الفرض هنا في قاعدة البيانات، والتطبيق يخفي الشاشات فقط.
--   * الملف آمن لو تشغّل أكثر من مرة. شغّله بعد ملف الولاء (20261229200000).

alter table public.profiles
  add column if not exists permissions text[] not null default '{sell,void,discount,report,expenses}',
  drop constraint if exists known_permissions;
alter table public.profiles add constraint known_permissions check (
  permissions <@ array['sell', 'void', 'void_any', 'discount', 'report', 'expenses'] and array_position(permissions, null) is null
);
grant update (permissions) on public.profiles to authenticated; -- سياسة RLS تحصرها في المالك وعلى الموظفين فقط

create or replace function private.can(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where user_id = auth.uid() and active and (role = 'owner' or p = any (permissions)))
$$;

create or replace function private.my_today() returns date
language sql stable security definer set search_path = '' as $$
  select private.business_day(org_id, now()) from public.profiles where user_id = auth.uid() and active
$$;

revoke all on function private.can(text), private.my_today() from public, anon;
grant execute on function private.can(text), private.my_today() to authenticated;

-- بدون صلاحية التقرير يشوف الموظف عملياته هو في يومه فقط
drop policy if exists "المالك كل العمليات والكاشير فرعه" on public.sales;
create policy "المالك كل العمليات والكاشير فرعه" on public.sales for select to authenticated
  using (org_id = (select private.my_org()) and ((select private.is_owner()) or (branch_id = (select private.my_branch())
    and ((select private.can('report')) or (cashier_id = (select auth.uid()) and business_day = (select private.my_today()))))));

drop policy if exists "المالك كل المصاريف والكاشير فرعه" on public.expenses;
create policy "المالك كل المصاريف والكاشير فرعه" on public.expenses for select to authenticated
  using (org_id = (select private.my_org()) and ((select private.is_owner())
    or (branch_id = (select private.my_branch()) and (select private.can('expenses')))));

-- البيع والمصاريف يمرون بهذا الفحص مهما كانت الدالة اللي تكتبهم. auth.uid() فاضي يعني صيانة من لوحة قاعدة البيانات.
create or replace function private.check_permission() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    if not private.can(case tg_table_name when 'sales' then 'sell' else 'expenses' end) then raise exception 'not_allowed'; end if;
    if tg_table_name = 'sales' then
      if new.discount > new.reward and not private.can('discount') then raise exception 'discount_permission'; end if;
    end if;
  end if;
  return new;
end $$;
revoke all on function private.check_permission() from public, anon, authenticated;
create or replace trigger check_permission before insert on public.sales
  for each row execute function private.check_permission();
create or replace trigger check_permission before insert or update on public.expenses
  for each row execute function private.check_permission();

create or replace function public.void_sale(p_sale_id uuid, p_reason text) returns public.sales
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles;
  sale public.sales;
begin
  select * into me from public.profiles where user_id = auth.uid() and active;
  if not found then raise exception 'not_allowed'; end if;

  if not (private.can('void') or private.can('void_any')) then raise exception 'not_allowed'; end if;

  select * into sale from public.sales where id = p_sale_id and org_id = me.org_id for update;
  if not found or (me.role = 'cashier' and (sale.branch_id is distinct from me.branch_id
     or not (private.can('report') or sale.cashier_id = me.user_id))) then
    raise exception 'sale_not_found';
  end if;

  if not private.can('void_any') and sale.business_day <> private.business_day(me.org_id, now()) then raise exception 'void_day_passed'; end if;
  if sale.voided_at is not null then raise exception 'already_voided'; end if;
  if coalesce(length(btrim(p_reason)), 0) not between 3 and 300 then raise exception 'reason_required'; end if;

  update public.sales
  set voided_at = now(), voided_by = me.user_id, voided_by_name = me.name, void_reason = btrim(p_reason)
  where id = sale.id returning * into sale;
  return sale;
end $$;

-- بطاقة العميل لمن يبيع فقط
create or replace function public.customer_card(p_phone text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles := private.loyalty_member(false);
begin
  if not private.can('sell') then raise exception 'not_allowed'; end if;
  return (select private.card(id) from public.customers where org_id = me.org_id and phone = p_phone);
end $$;

-- نفس البطاقة برابطها، لما يصوّر الكاشير رمز العميل. ملف العميل بغير منشأته يرجع null.
create or replace function public.customer_by_card(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles := private.loyalty_member(false);
begin
  if not private.can('sell') then raise exception 'not_allowed'; end if;
  return (select private.card(id) from public.customers where org_id = me.org_id and token = p_token);
end $$;
revoke all on function public.customer_by_card(uuid) from public, anon, service_role;
grant execute on function public.customer_by_card(uuid) to authenticated;

notify pgrst, 'reload schema';
