-- كاشير جازة: المنيو الرقمي. لكل فرع رابط وباركود يفتحه العميل بدون دخول، بأسعار الفرع نفسه.
--
--   * يعرض المفعّل من المنتجات فقط: الاسم والوصف والصورة والسعر والأنواع والإضافات. ما فيه مبيعات ولا مخزون.
--   * موقوف حتى يفعّله المالك. الرابط رقم عشوائي غير رقم الفرع.
--   * الملف آمن لو تشغّل أكثر من مرة. شغّله بعد ملف المخزون والصور (20261231000000).

alter table public.organizations add column if not exists menu_on boolean not null default false;
grant update (menu_on) on public.organizations to authenticated;
alter table public.branches add column if not exists menu_id uuid not null default gen_random_uuid() unique;
alter table public.services add column if not exists description text not null default '' check (length(description) <= 200);
grant insert (description), update (description) on public.services to authenticated;

create or replace function public.public_menu(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'name', o.name, 'branch', b.name, 'activity', o.activity, 'logo_id', o.logo_id,
    'contact_phone', o.contact_phone, 'contact_phone2', o.contact_phone2, 'address', o.address,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'description', s.description, 'category', s.category,
        'price', coalesce(p.price, s.price), 'sizes', s.sizes, 'extras', s.extras, 'photo', s.photo_id) order by s.name)
      from public.services s
      left join public.branch_service_prices p on p.service_id = s.id and p.branch_id = b.id
      where s.org_id = o.id and s.active), '[]'))
  from public.branches b join public.organizations o on o.id = b.org_id
  where b.menu_id = p_id and b.active and o.menu_on
$$;
revoke all on function public.public_menu(uuid) from public, service_role;
grant execute on function public.public_menu(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
