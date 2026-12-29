-- كاشير جازة: شاشة التحضير (الباريستا).
--
--   * إذا فعّلها المالك، كل بيعة جديدة تدخل قائمة التحضير لفرعها لحالها، والموظف يضغط «جاهز».
--   * صلاحية مستقلة: الباريستا يشوف رقم الطلب وأصنافه فقط، بدون أسعار ولا مبيعات ولا بيانات عميل.
--   * العملية نفسها ما تتغير. حالة التحضير في جدول لحاله.
--   * الملف آمن لو تشغّل أكثر من مرة. شغّله بعد ملف المنيو (20261231100000).

-- المشرف في الأدوار الجاهزة صار له التحضير. مرة وحدة فقط، قبل إنشاء الجدول.
alter table public.profiles drop constraint if exists known_permissions;
do $$ begin
  if to_regclass('public.prep_orders') is null then
    update public.profiles set permissions = permissions || '{prep}'
    where permissions @> array['sell', 'void', 'void_any', 'discount', 'report', 'expenses', 'stock'];
  end if;
end $$;
alter table public.profiles add constraint known_permissions check (
  permissions <@ array['sell', 'void', 'void_any', 'discount', 'report', 'expenses', 'stock', 'prep'] and array_position(permissions, null) is null
);

alter table public.organizations add column if not exists prep_on boolean not null default false;
grant update (prep_on) on public.organizations to authenticated;

create table if not exists public.prep_orders (
  sale_id uuid primary key references public.sales,
  org_id uuid not null,
  branch_id uuid not null,
  created_at timestamptz not null default now(),
  ready_at timestamptz,
  ready_by_name text,
  foreign key (branch_id, org_id) references public.branches (id, org_id)
);
create index if not exists prep_orders_branch on public.prep_orders (branch_id, created_at desc);
alter table public.prep_orders enable row level security;
revoke all on public.prep_orders from public, anon, authenticated, service_role;

create or replace function private.prep_on_sale() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select prep_on from public.organizations where id = new.org_id) then
    insert into public.prep_orders (sale_id, org_id, branch_id) values (new.id, new.org_id, new.branch_id);
  end if;
  return null;
end $$;
create or replace trigger prep_on_sale after insert on public.sales
  for each row execute function private.prep_on_sale();

-- هل يقدر المستخدم يفتح تحضير هذا الفرع؟
create or replace function private.can_prep(p_org uuid, p_branch uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can('prep') and p_org = private.my_org() and (private.is_owner() or p_branch = private.my_branch())
$$;

-- الطلبات المنتظرة بالأقدم، وآخر الجاهز. الملغاة قبل تجهيزها تبقى ظاهرة عشان ما تتحضّر بالغلط.
create or replace function public.prep_queue(p_branch_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(private.can_prep((select org_id from public.branches where id = p_branch_id), p_branch_id), false) then
    raise exception 'not_allowed';
  end if;
  return jsonb_build_object(
    'waiting', coalesce((
      select jsonb_agg(jsonb_build_object('id', w.sale_id, 'order_no', w.order_no, 'voided', w.voided_at is not null,
        'minutes', floor(extract(epoch from now() - w.created_at) / 60),
        'items', (select jsonb_agg(jsonb_build_object('name', i.service_name, 'options', i.options, 'qty', i.qty) order by i.line, i.service_name)
          from public.sale_items i where i.sale_id = w.sale_id)) order by w.created_at, w.order_no)
      from (select p.sale_id, p.created_at, s.order_no, s.voided_at
        from public.prep_orders p join public.sales s on s.id = p.sale_id
        where p.branch_id = p_branch_id and p.ready_at is null and p.created_at > now() - interval '12 hours'
        order by p.created_at limit 60) w), '[]'),
    'ready', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.sale_id, 'order_no', r.order_no) order by r.ready_at desc)
      from (select p.sale_id, p.ready_at, s.order_no
        from public.prep_orders p join public.sales s on s.id = p.sale_id
        where p.branch_id = p_branch_id and p.ready_at is not null and s.voided_at is null and p.created_at > now() - interval '12 hours'
        order by p.ready_at desc limit 8) r), '[]'));
end $$;

create or replace function public.set_prep(p_sale_id uuid, p_ready boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.prep_orders;
begin
  select * into o from public.prep_orders where sale_id = p_sale_id for update;
  if not found or p_ready is null or not coalesce(private.can_prep(o.org_id, o.branch_id), false) then raise exception 'not_allowed'; end if;
  if p_ready = (o.ready_at is not null) then return; end if; -- جهازان ضغطوا معاً
  update public.prep_orders
  set ready_at = case when p_ready then now() end,
      ready_by_name = case when p_ready then (select name from public.profiles where user_id = auth.uid()) end
  where sale_id = p_sale_id;
end $$;

revoke all on function private.prep_on_sale(), private.can_prep(uuid, uuid) from public, anon, authenticated;
revoke all on function public.prep_queue(uuid), public.set_prep(uuid, boolean) from public, anon, service_role;
grant execute on function public.prep_queue(uuid), public.set_prep(uuid, boolean) to authenticated;

notify pgrst, 'reload schema';
