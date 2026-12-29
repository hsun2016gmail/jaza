-- كاشير جازة: التسويق بالعمولة لاشتراكات جازة.
--
--   * المسوّق له كود. من يسجّل برابطه ينربط به، ومع كل دفعة اشتراك تنحسب العمولة وتنحفظ بنسبتها وقتها.
--   * تغيير النسبة لاحقاً ما يغيّر عمولات سابقة. إلغاء الدفعة يلغي عمولتها.
--   * المسوّق يشوف أرقامه فقط من رابطه الخاص، بدون أسماء المشتركين.
--   * الملف آمن لو تشغّل أكثر من مرة. شغّله بعد ملف HQ (20270101100000).

alter table private.hq_members drop constraint if exists hq_members_permissions_check;
alter table private.hq_members add constraint hq_members_permissions_check check (
  permissions <@ array['subscribers', 'billing', 'support', 'marketing'] and array_position(permissions, null) is null);

create table if not exists private.marketers (
  id uuid primary key default gen_random_uuid(),
  token uuid not null unique default gen_random_uuid(), -- رابط صفحته
  name text not null check (length(btrim(name)) between 1 and 100),
  phone text check (phone ~ '^[1-9][0-9]{7,14}$'),
  code text not null unique check (code ~ '^[a-z0-9]{3,20}$'),
  percent integer not null check (percent between 1 and 100),
  every_payment boolean not null default false, -- false = أول دفعة من كل مشترك فقط
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists private.referrals (
  org_id uuid primary key references public.organizations,
  marketer_id uuid not null references private.marketers,
  created_at timestamptz not null default now()
);
create index if not exists referrals_marketer on private.referrals (marketer_id);
create table if not exists private.commissions (
  payment_id uuid primary key references private.subscriber_payments,
  marketer_id uuid not null references private.marketers,
  percent integer not null,
  amount integer not null check (amount >= 0)
);
create index if not exists commissions_marketer on private.commissions (marketer_id);
create table if not exists private.marketer_payouts (
  id uuid primary key default gen_random_uuid(),
  marketer_id uuid not null references private.marketers,
  amount integer not null check (amount > 0),
  paid_on date not null,
  note text not null default '' check (length(note) <= 200),
  request_id uuid not null unique,
  created_at timestamptz not null default now(),
  voided_at timestamptz
);
create index if not exists marketer_payouts_marketer on private.marketer_payouts (marketer_id);
alter table private.marketers enable row level security;
alter table private.referrals enable row level security;
alter table private.commissions enable row level security;
alter table private.marketer_payouts enable row level security;
revoke all on private.marketers, private.referrals, private.commissions, private.marketer_payouts from public, anon, authenticated, service_role;

create or replace function public.hq_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case
    when public.is_platform_admin() then jsonb_build_object('owner', true, 'permissions', array['subscribers', 'billing', 'support', 'marketing'],
      'name', (select name from public.profiles where user_id = auth.uid()))
    else (select jsonb_build_object('owner', false, 'permissions', permissions, 'name', name)
      from private.hq_members where user_id = auth.uid() and active)
  end
$$;

create or replace function private.add_commission() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.commissions (payment_id, marketer_id, percent, amount)
  select new.id, m.id, m.percent, round(new.amount * m.percent / 100.0)
  from private.referrals r join private.marketers m on m.id = r.marketer_id
  where r.org_id = new.org_id and (m.every_payment or not exists (
    select 1 from private.subscriber_payments p where p.org_id = new.org_id and p.id <> new.id and p.voided_at is null));
  return null;
end $$;
create or replace trigger add_commission after insert on private.subscriber_payments
  for each row execute function private.add_commission();

-- أرقام مسوّق واحد: العمولة من دفعات غير ملغاة، والمدفوع له فعلاً.
create or replace function private.marketer_numbers(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'joined', (select count(*) from private.referrals where marketer_id = p_id),
    'paying', (select count(distinct r.org_id) from private.referrals r
      join private.subscriber_payments p on p.org_id = r.org_id and p.voided_at is null where r.marketer_id = p_id),
    'earned', (select coalesce(sum(c.amount), 0) from private.commissions c
      join private.subscriber_payments p on p.id = c.payment_id and p.voided_at is null where c.marketer_id = p_id),
    'paid', (select coalesce(sum(amount), 0) from private.marketer_payouts where marketer_id = p_id and voided_at is null))
$$;

create or replace function public.hq_marketing() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.hq_can('marketing') then raise exception 'not_allowed'; end if;
  return jsonb_build_object(
    'marketers', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'token', m.token, 'name', m.name, 'phone', m.phone, 'code', m.code,
      'percent', m.percent, 'every_payment', m.every_payment, 'active', m.active) || private.marketer_numbers(m.id) order by m.active desc, m.name)
      from private.marketers m), '[]'),
    'referrals', coalesce((select jsonb_agg(jsonb_build_object('org_id', r.org_id, 'marketer_id', r.marketer_id)) from private.referrals r), '[]'),
    'payouts', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'marketer_id', p.marketer_id, 'amount', p.amount, 'paid_on', p.paid_on,
      'note', p.note, 'voided', p.voided_at is not null) order by p.paid_on desc, p.created_at desc) from private.marketer_payouts p), '[]'));
end $$;

create or replace function public.save_marketer(
  p_id uuid, p_name text, p_phone text, p_code text, p_percent integer, p_every_payment boolean, p_active boolean
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare saved uuid;
begin
  if not private.hq_can('marketing') then raise exception 'not_allowed'; end if;
  if p_id is null then
    insert into private.marketers (name, phone, code, percent, every_payment, active)
    values (btrim(p_name), p_phone, p_code, p_percent, p_every_payment, p_active) returning id into saved;
  else
    update private.marketers set name = btrim(p_name), phone = p_phone, code = p_code, percent = p_percent,
      every_payment = p_every_payment, active = p_active where id = p_id returning id into saved;
    if not found then raise exception 'marketer_not_found'; end if;
  end if;
  perform private.hq_write(btrim(p_name), format('حفظ المسوّق: الكود %s، %s%% من %s، %s', p_code, p_percent,
    case when p_every_payment then 'كل دفعة' else 'أول دفعة' end, case when p_active then 'مفعّل' else 'موقوف' end));
  return saved;
end $$;

-- ربط يدوي لمشترك جاء عن طريق مسوّق بدون رابطه. يسري على الدفعات الجاية فقط.
create or replace function public.set_referral(p_org_id uuid, p_marketer_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  org_name text := private.hq_subscriber(p_org_id, 'marketing');
  old uuid := (select marketer_id from private.referrals where org_id = p_org_id);
begin
  if old is not distinct from p_marketer_id then return; end if;
  if p_marketer_id is null then
    delete from private.referrals where org_id = p_org_id;
  else
    insert into private.referrals (org_id, marketer_id) values (p_org_id, p_marketer_id)
    on conflict (org_id) do update set marketer_id = excluded.marketer_id;
  end if;
  perform private.hq_write(org_name, format('غيّر المسوّق إلى %s', coalesce((select name from private.marketers where id = p_marketer_id), 'بدون')));
end $$;

create or replace function public.pay_marketer(p_id uuid, p_amount integer, p_paid_on date, p_note text, p_request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  who text;
  n jsonb;
begin
  if not private.hq_can('billing') then raise exception 'not_allowed'; end if;
  select name into who from private.marketers where id = p_id for update; -- دفعتان معاً ما تتجاوزان المستحق
  if not found then raise exception 'marketer_not_found'; end if;
  if exists (select 1 from private.marketer_payouts where request_id = p_request_id) then return; end if;
  n := private.marketer_numbers(p_id);
  if p_amount > (n ->> 'earned')::bigint - (n ->> 'paid')::bigint then raise exception 'more_than_due'; end if;
  insert into private.marketer_payouts (marketer_id, amount, paid_on, note, request_id) values (p_id, p_amount, p_paid_on, btrim(p_note), p_request_id);
  perform private.hq_write(who, format('دفع عمولة %s ريال', round(p_amount / 100.0, 2)));
end $$;

create or replace function public.void_payout(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p private.marketer_payouts;
begin
  if not private.hq_can('billing') then raise exception 'not_allowed'; end if;
  update private.marketer_payouts set voided_at = now() where id = p_id and voided_at is null returning * into p;
  if not found then return; end if;
  perform private.hq_write((select name from private.marketers where id = p.marketer_id), format('ألغى دفع عمولة %s ريال', round(p.amount / 100.0, 2)));
end $$;

-- من خادم التطبيق بعد التسجيل. كود غلط أو موقوف ما يوقف التسجيل.
create or replace function public.attach_referral(p_org_id uuid, p_code text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.referrals (org_id, marketer_id)
  select p_org_id, id from private.marketers where code = lower(btrim(p_code)) and active
  on conflict do nothing;
  return found;
end $$;

create or replace function public.public_marketer(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', name, 'code', code, 'percent', percent, 'every_payment', every_payment, 'active', active) || private.marketer_numbers(id)
  from private.marketers where token = p_token
$$;

revoke all on function private.add_commission(), private.marketer_numbers(uuid) from public, anon, authenticated;
revoke all on function public.hq_marketing(), public.save_marketer(uuid, text, text, text, integer, boolean, boolean), public.set_referral(uuid, uuid),
  public.pay_marketer(uuid, integer, date, text, uuid), public.void_payout(uuid), public.attach_referral(uuid, text), public.public_marketer(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.hq_marketing(), public.save_marketer(uuid, text, text, text, integer, boolean, boolean), public.set_referral(uuid, uuid),
  public.pay_marketer(uuid, integer, date, text, uuid), public.void_payout(uuid) to authenticated;
grant execute on function public.attach_referral(uuid, text) to service_role;
grant execute on function public.public_marketer(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
