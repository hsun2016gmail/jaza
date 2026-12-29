-- كاشير جازة: شعار المحل وبياناته على الإيصال، ونسخة رقمية من الإيصال يفتحها العميل بالباركود.
--
--   * الإيصال يبقى إيصالاً وليس فاتورة ضريبية، والباركود رابط لنسخته فقط.
--   * رابط الإيصال هو معرّف العملية العشوائي: ما ينخمن، وما يعرض اسم العميل ولا جواله ولا الكاشير.
--   * الملف آمن لو تشغّل أكثر من مرة. شغّله بعد ملف الصلاحيات (20261230000000).

alter table public.organizations
  add column if not exists cr_number text not null default '' check (cr_number ~ '^([0-9]{10})?$'),
  add column if not exists contact_phone text not null default '' check (contact_phone ~ '^([+]?[0-9]{7,15})?$'),
  add column if not exists contact_phone2 text not null default '' check (contact_phone2 ~ '^([+]?[0-9]{7,15})?$'),
  add column if not exists address text not null default '' check (length(address) <= 200),
  add column if not exists receipt_note text not null default '' check (length(receipt_note) <= 200),
  add column if not exists logo_id uuid; -- يتغيّر مع كل شعار جديد، فما يعلق القديم في المتصفح
grant update (cr_number, contact_phone, contact_phone2, address, receipt_note) on public.organizations to authenticated;

-- الصورة في جدول لحالها عشان ما تنقرأ مع كل شاشة
create table if not exists public.org_logos (
  org_id uuid primary key references public.organizations,
  id uuid not null unique default gen_random_uuid(),
  image text not null check (length(image) <= 200000 and image ~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/]+=*$')
);
alter table public.org_logos enable row level security;
revoke all on public.org_logos from public, anon, authenticated;

create or replace function public.set_logo(p_image text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.active_member(true);
  new_id uuid;
begin
  if p_image is null then
    delete from public.org_logos where org_id = me.org_id;
  else
    insert into public.org_logos (org_id, image) values (me.org_id, p_image)
    on conflict (org_id) do update set image = excluded.image, id = gen_random_uuid() returning id into new_id;
  end if;
  update public.organizations set logo_id = new_id where id = me.org_id;
end $$;

create or replace function public.get_logo(p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select image from public.org_logos where id = p_id
$$;

create or replace function public.public_receipt(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'org', jsonb_build_object('name', o.name, 'timezone', o.timezone, 'activity', o.activity, 'cr_number', o.cr_number,
      'contact_phone', o.contact_phone, 'contact_phone2', o.contact_phone2, 'address', o.address,
      'receipt_note', o.receipt_note, 'logo_id', o.logo_id),
    'sale', jsonb_build_object('id', s.id, 'branch_name', s.branch_name, 'receipt_no', s.receipt_no, 'order_no', s.order_no,
      'barber_name', s.barber_name, 'payment', s.payment, 'total', s.total, 'discount', s.discount, 'reward', s.reward,
      'created_at', s.created_at, 'voided_at', s.voided_at,
      'items', (select jsonb_agg(jsonb_build_object('service_name', i.service_name, 'price', i.price, 'qty', i.qty,
        'options', i.options, 'line', i.line)) from public.sale_items i where i.sale_id = s.id)))
  from public.sales s join public.organizations o on o.id = s.org_id
  where s.id = p_id
$$;

revoke all on function public.set_logo(text), public.get_logo(uuid), public.public_receipt(uuid) from public, anon, service_role;
grant execute on function public.set_logo(text) to authenticated;
grant execute on function public.get_logo(uuid), public.public_receipt(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
