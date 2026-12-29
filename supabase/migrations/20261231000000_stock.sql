-- كاشير جازة: المخزون، وصور المنتجات والأصناف.
--
--   * الصنف (حليب، بن، كوب) للمنشأة، وكميته لكل فرع لحاله. الكمية بالوحدة الصغيرة: جرام أو مل أو حبة.
--   * مكونات المنتج: كم ينقص من كل صنف مع كل بيعة. النوع والإضافة يزيدون أو ينقصون فوق الأساس.
--   * البيع ينقص المخزون لحاله، والإلغاء يرجّعه. المخزون ما يوقف البيع أبداً: الكمية تنزل تحت الصفر وتظهر للجرد.
--   * كل حركة مسجلة باسم صاحبها وما تنحذف. الغلط يتصحح بجرد جديد.
--   * الملف آمن لو تشغّل أكثر من مرة. شغّله بعد ملف بيانات المحل (20261230100000).

-- المشرف في الأدوار الجاهزة صار له المخزون. مرة وحدة فقط، قبل إنشاء الجداول.
alter table public.profiles drop constraint if exists known_permissions;
do $$ begin
  if to_regclass('public.stock_items') is null then
    update public.profiles set permissions = permissions || '{stock}'
    where permissions @> array['sell', 'void', 'void_any', 'discount', 'report', 'expenses'];
  end if;
end $$;
alter table public.profiles add constraint known_permissions check (
  permissions <@ array['sell', 'void', 'void_any', 'discount', 'report', 'expenses', 'stock'] and array_position(permissions, null) is null
);

create table if not exists public.stock_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  name text not null check (length(btrim(name)) between 1 and 100),
  unit text not null check (unit in ('piece', 'g', 'ml')), -- ما تتغيّر، لأن الكميات مسجلة عليها
  low_level numeric(12, 2) not null default 0 check (low_level between 0 and 10000000), -- ينبّه عنده في كل فرع
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (org_id, name),
  unique (id, org_id)
);

create table if not exists public.stock_levels (
  org_id uuid not null,
  branch_id uuid not null,
  item_id uuid not null,
  qty numeric(14, 2) not null default 0,
  primary key (branch_id, item_id),
  foreign key (branch_id, org_id) references public.branches (id, org_id),
  foreign key (item_id, org_id) references public.stock_items (id, org_id)
);
create index if not exists stock_levels_item on public.stock_levels (item_id);

create table if not exists public.stock_moves (
  id bigint generated always as identity primary key,
  org_id uuid not null,
  branch_id uuid not null,
  item_id uuid not null,
  kind text not null check (kind in ('receive', 'waste', 'count', 'transfer', 'sale', 'void')),
  qty numeric(14, 2) not null, -- الفرق: موجب زاد وسالب نقص
  note text not null default '' check (length(note) <= 200),
  created_by_name text not null default '',
  created_at timestamptz not null default now(),
  sale_id uuid references public.sales,
  request_id uuid,
  unique (org_id, request_id, branch_id), -- يمنع التكرار لو انقطع النت
  foreign key (branch_id, org_id) references public.branches (id, org_id),
  foreign key (item_id, org_id) references public.stock_items (id, org_id)
);
create index if not exists stock_moves_item on public.stock_moves (item_id, id desc);
create index if not exists stock_moves_sale on public.stock_moves (sale_id) where sale_id is not null;

create table if not exists public.service_recipes (
  org_id uuid not null,
  service_id uuid not null,
  choice text not null default '', -- فاضي = الأساس، أو اسم النوع أو الإضافة
  item_id uuid not null,
  qty numeric(10, 2) not null check (qty <> 0 and abs(qty) <= 100000 and (choice <> '' or qty > 0)),
  primary key (service_id, choice, item_id),
  foreign key (service_id, org_id) references public.services (id, org_id),
  foreign key (item_id, org_id) references public.stock_items (id, org_id)
);

alter table public.stock_items enable row level security;
alter table public.stock_levels enable row level security;
alter table public.stock_moves enable row level security;
alter table public.service_recipes enable row level security;
revoke all on public.stock_items, public.stock_levels, public.stock_moves, public.service_recipes from public, anon, authenticated, service_role;
grant select on public.stock_items, public.stock_levels, public.stock_moves, public.service_recipes to authenticated;
grant insert (org_id, name, unit, low_level), update (name, low_level, active) on public.stock_items to authenticated;

drop policy if exists "من له المخزون يقرأ الأصناف" on public.stock_items;
create policy "من له المخزون يقرأ الأصناف" on public.stock_items for select to authenticated
  using (org_id = (select private.my_org()) and (select private.can('stock')));
drop policy if exists "المالك يضيف أصنافاً" on public.stock_items;
create policy "المالك يضيف أصنافاً" on public.stock_items for insert to authenticated
  with check (org_id = (select private.my_org()) and (select private.is_owner()));
drop policy if exists "المالك يعدّل الأصناف" on public.stock_items;
create policy "المالك يعدّل الأصناف" on public.stock_items for update to authenticated
  using (org_id = (select private.my_org()) and (select private.is_owner()));
drop policy if exists "كميات الفرع" on public.stock_levels;
create policy "كميات الفرع" on public.stock_levels for select to authenticated
  using (org_id = (select private.my_org()) and (select private.can('stock'))
    and ((select private.is_owner()) or branch_id = (select private.my_branch())));
drop policy if exists "حركات الفرع" on public.stock_moves;
create policy "حركات الفرع" on public.stock_moves for select to authenticated
  using (org_id = (select private.my_org()) and (select private.can('stock'))
    and ((select private.is_owner()) or branch_id = (select private.my_branch())));
drop policy if exists "المالك يقرأ المكونات" on public.service_recipes;
create policy "المالك يقرأ المكونات" on public.service_recipes for select to authenticated
  using (org_id = (select private.my_org()) and (select private.is_owner()));

-- ---------------------------------------------------------------- البيع والإلغاء

-- كل المكونات تنحدّث بترتيب ثابت، فما يعلق بيعان على بعض.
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
create or replace trigger stock_on_sale after insert on public.sale_items
  referencing new table as added for each statement execute function private.stock_on_sale();

create or replace function private.stock_on_void() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  with used as (
    select org_id, branch_id, item_id, qty from public.stock_moves where sale_id = new.id and kind = 'sale'
  ), logged as (
    insert into public.stock_moves (org_id, branch_id, item_id, kind, qty, created_by_name, sale_id)
    select org_id, branch_id, item_id, 'void', -qty, new.voided_by_name, new.id from used
  )
  insert into public.stock_levels as l (org_id, branch_id, item_id, qty)
  select org_id, branch_id, item_id, -qty from used order by branch_id, item_id
  on conflict (branch_id, item_id) do update set qty = l.qty + excluded.qty;
  return null;
end $$;
create or replace trigger stock_on_void after update on public.sales
  for each row when (old.voided_at is null and new.voided_at is not null) execute function private.stock_on_void();

-- ---------------------------------------------------------------- الاستلام والتالف والجرد والنقل

create or replace function public.move_stock(
  p_branch_id uuid, p_item_id uuid, p_kind text, p_qty numeric, p_note text, p_request_id uuid, p_to_branch_id uuid default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.active_member(false);
  note text := btrim(coalesce(p_note, ''));
  level numeric;
  change numeric;
begin
  if not private.can('stock') or (me.role <> 'owner' and (me.branch_id is distinct from p_branch_id or p_kind = 'transfer'))
     or not exists (select 1 from public.branches where id = p_branch_id and org_id = me.org_id)
     or not exists (select 1 from public.stock_items where id = p_item_id and org_id = me.org_id) then
    raise exception 'not_allowed';
  end if;
  if p_kind is null or p_kind not in ('receive', 'waste', 'count', 'transfer') or p_request_id is null
     or p_qty is null or p_qty <> round(p_qty, 2) or p_qty not between 0 and 10000000 or (p_qty = 0 and p_kind <> 'count') then
    raise exception 'invalid_qty';
  end if;
  if p_kind = 'waste' and length(note) < 2 then raise exception 'reason_required'; end if;
  if p_kind = 'transfer' and (p_to_branch_id is null or p_to_branch_id = p_branch_id
     or not exists (select 1 from public.branches where id = p_to_branch_id and org_id = me.org_id and active)) then
    raise exception 'invalid_branch';
  end if;

  -- نقفل كميات الصنف بترتيب الفروع، ثم نتأكد أن الطلب ما انحفظ من قبل
  insert into public.stock_levels (org_id, branch_id, item_id)
  select me.org_id, b, p_item_id from unnest(array[p_branch_id, case when p_kind = 'transfer' then p_to_branch_id end]) b
  where b is not null order by b
  on conflict do nothing;
  perform 1 from public.stock_levels
  where item_id = p_item_id and (branch_id = p_branch_id or (p_kind = 'transfer' and branch_id = p_to_branch_id))
  order by branch_id for update;
  if exists (select 1 from public.stock_moves where org_id = me.org_id and request_id = p_request_id) then return; end if;

  select qty into level from public.stock_levels where branch_id = p_branch_id and item_id = p_item_id;
  change := case p_kind when 'receive' then p_qty when 'count' then p_qty - level else -p_qty end;
  insert into public.stock_moves (org_id, branch_id, item_id, kind, qty, note, created_by_name, request_id)
  values (me.org_id, p_branch_id, p_item_id, p_kind, change, note, me.name, p_request_id);
  update public.stock_levels set qty = qty + change where branch_id = p_branch_id and item_id = p_item_id;
  if p_kind = 'transfer' then
    insert into public.stock_moves (org_id, branch_id, item_id, kind, qty, note, created_by_name, request_id)
    values (me.org_id, p_to_branch_id, p_item_id, p_kind, p_qty, note, me.name, p_request_id);
    update public.stock_levels set qty = qty + p_qty where branch_id = p_to_branch_id and item_id = p_item_id;
  end if;
end $$;

-- p_lines مثل: [{"choice": "", "item_id": "...", "qty": 18}]. يستبدل مكونات المنتج كلها.
create or replace function public.set_recipe(p_service_id uuid, p_lines jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.active_member(true);
begin
  perform 1 from public.services where id = p_service_id and org_id = me.org_id for update;
  if not found then raise exception 'not_allowed'; end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) > 200 then raise exception 'invalid_recipe'; end if;
  delete from public.service_recipes where service_id = p_service_id;
  insert into public.service_recipes (org_id, service_id, choice, item_id, qty)
  select me.org_id, p_service_id, coalesce(l ->> 'choice', ''), (l ->> 'item_id')::uuid, (l ->> 'qty')::numeric
  from jsonb_array_elements(p_lines) l;
end $$;

-- ---------------------------------------------------------------- الصور
-- الصورة في جدول لحالها، والمنتج أو الصنف يحمل رقمها العشوائي فقط. كل صورة جديدة برقم جديد.
create table if not exists public.photos (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations,
  image text not null check (length(image) <= 200000 and image ~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/]+=*$')
);
alter table public.photos enable row level security;
revoke all on public.photos from public, anon, authenticated, service_role;
alter table public.services add column if not exists photo_id uuid;
alter table public.stock_items add column if not exists photo_id uuid;

create or replace function public.set_photo(p_kind text, p_id uuid, p_image text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.active_member(true);
  old_id uuid;
  new_id uuid;
begin
  if p_kind = 'service' then
    select photo_id into old_id from public.services where id = p_id and org_id = me.org_id for update;
  elsif p_kind = 'item' then
    select photo_id into old_id from public.stock_items where id = p_id and org_id = me.org_id for update;
  else
    raise exception 'not_allowed';
  end if;
  if not found then raise exception 'not_allowed'; end if;
  if p_image is not null then
    insert into public.photos (org_id, image) values (me.org_id, p_image) returning id into new_id;
  end if;
  if p_kind = 'service' then
    update public.services set photo_id = new_id where id = p_id;
  else
    update public.stock_items set photo_id = new_id where id = p_id;
  end if;
  delete from public.photos where id = old_id;
end $$;

create or replace function public.get_photo(p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select image from public.photos where id = p_id
$$;
revoke all on function public.set_photo(text, uuid, text), public.get_photo(uuid) from public, anon, service_role;
grant execute on function public.set_photo(text, uuid, text) to authenticated;
grant execute on function public.get_photo(uuid) to anon, authenticated;

revoke all on function private.stock_on_sale(), private.stock_on_void() from public, anon, authenticated;
revoke all on function public.move_stock(uuid, uuid, text, numeric, text, uuid, uuid), public.set_recipe(uuid, jsonb) from public, anon, service_role;
grant execute on function public.move_stock(uuid, uuid, text, numeric, text, uuid, uuid), public.set_recipe(uuid, jsonb) to authenticated;

notify pgrst, 'reload schema';
