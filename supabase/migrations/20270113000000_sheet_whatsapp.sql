-- كاشير جازة: مبيعات اليوم من الواتساب.
--
--   * الموظف يرسل صورة الورقة لرقم جازة في الواتساب، فتنضاف مبيعاته لحالها، والمالك يراجعها بعدين.
--   * رقم الموظف لازم يكون مربوطاً باسمه من المالك. غيره ما ينضاف له شيء.
--   * لو أرسل نفس الورقة بعد ما زادت، الجديدة تحل محل القديمة. ولو اختلفت عنها تنتظر المالك، فما تنحسب مرتين.
--   * الصورة تنحفظ 30 يوماً عشان المراجعة، ويشوفها المالك فقط.
--   * الملف آمن لو تشغّل أكثر من مرة. شغّله بعد ملف ورقة اليومية (20270112000000).

create table if not exists private.sheet_phones (
  phone text primary key check (phone ~ '^[1-9][0-9]{7,14}$'),
  org_id uuid not null references public.organizations,
  barber_id uuid not null unique references public.barbers,
  linked_by uuid not null references public.profiles,
  wa_user text -- معرّف واتساب، لو أخفى الموظف رقمه لاحقاً
);
create table if not exists private.sheet_inbox (
  id uuid primary key default gen_random_uuid(),
  message_id text not null unique,
  org_id uuid references public.organizations, -- فاضي: رقم غير مربوط
  barber_id uuid references public.barbers,
  phone text,
  day date,
  state text not null default 'reading' check (state in ('reading', 'added', 'review', 'failed', 'duplicate', 'dismissed', 'unknown')),
  read jsonb,
  photo bytea,
  mime text,
  sheet_id uuid references private.sheets,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists sheet_inbox_org on private.sheet_inbox (org_id, created_at desc);
revoke all on private.sheet_phones, private.sheet_inbox from public, anon, authenticated, service_role;

-- مجموع ما هو مسجّل من الأوراق لشخص في يوم، حسب طريقة الدفع والمبلغ
create or replace function private.sheet_live(p_barber uuid, p_day date) returns table (payment text, total integer, n bigint)
language sql stable security definer set search_path = '' as $$
  select payment::text, total, count(*) from public.sales
  where barber_id = p_barber and business_day = p_day and sheet_id is not null and voided_at is null group by 1, 2
$$;

create or replace function private.drop_sheets(p_ids uuid[], p_user uuid, p_name text, p_reason text) returns void
language sql security definer set search_path = '' as $$
  update public.sales set voided_at = now(), voided_by = p_user, voided_by_name = p_name, void_reason = p_reason
  where sheet_id = any (p_ids) and voided_at is null
$$;

-- الحفظ نفسه، بعد ما يتأكد من ينادي من الصلاحية
create or replace function private.save_sheet(p_org uuid, p_branch_id uuid, p_barber_id uuid, p_day date, p_back integer, p_lines jsonb, p_user uuid, p_name text, p_request_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  br public.branches;
  barber public.barbers;
  today date := private.business_day(p_org, now());
  v_lines jsonb;
  v_sheet uuid;
  v_service uuid;
  v_sale uuid;
  v_order integer;
  line jsonb;
  v_item constant text := 'من ورقة اليومية';
begin
  -- نفس قفل البيع، فأرقام الإيصالات متسلسلة
  select * into br from public.branches where id = p_branch_id and org_id = p_org for update;
  if not found then raise exception 'not_allowed'; end if;
  select id into v_sheet from private.sheets where org_id = p_org and request_id = p_request_id;
  if found then return v_sheet; end if;
  if not br.active then raise exception 'branch_inactive'; end if;
  select * into barber from public.barbers where id = p_barber_id and branch_id = br.id and active;
  if not found then raise exception 'barber_unavailable'; end if;
  if p_day is null or p_day not between today - p_back and today then raise exception 'bad_day'; end if;
  if p_request_id is null or jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 100 then raise exception 'invalid_sheet'; end if;
  for line in select value from jsonb_array_elements(p_lines) loop
    if jsonb_typeof(line) <> 'array' or coalesce(line ->> 0, '') not in ('cash', 'card', 'transfer') or jsonb_typeof(line -> 1) is distinct from 'number'
      or (line ->> 1) !~ '^[1-9][0-9]{0,6}$' then raise exception 'invalid_sheet'; end if;
  end loop;
  select jsonb_agg(value order by value ->> 0, (value ->> 1)::integer) into v_lines from jsonb_array_elements(p_lines);
  if exists (select 1 from private.sheets s where s.branch_id = br.id and s.barber_id = barber.id and s.day = p_day and s.lines = v_lines
    and exists (select 1 from public.sales where sheet_id = s.id and voided_at is null)) then raise exception 'duplicate_sheet'; end if;

  -- بند موقوف، فما يظهر في شاشة البيع
  insert into public.services (org_id, name, price, active) values (p_org, v_item, 100, false) on conflict (org_id, name) do nothing;
  select id into v_service from public.services where org_id = p_org and name = v_item;
  insert into private.sheets (org_id, branch_id, barber_id, day, lines, user_id, user_name, request_id)
  values (p_org, br.id, barber.id, p_day, v_lines, p_user, p_name, p_request_id) returning id into v_sheet;
  select coalesce(max(order_no), 0) into v_order from public.sales where branch_id = br.id and business_day = p_day;
  for line in select value from jsonb_array_elements(p_lines) loop
    v_order := v_order + 1;
    insert into public.sales (org_id, branch_id, branch_name, receipt_no, barber_id, barber_name, cashier_id, cashier_name, payment, total, business_day, order_no, request_id, sheet_id)
    values (p_org, br.id, br.name, br.next_receipt_no, barber.id, barber.name, p_user, p_name, (line ->> 0)::public.payment_method, (line ->> 1)::integer,
      p_day, v_order, gen_random_uuid(), v_sheet) returning id into v_sale;
    insert into public.sale_items (sale_id, service_id, service_name, price, qty) values (v_sale, v_service, v_item, (line ->> 1)::integer, 1);
    br.next_receipt_no := br.next_receipt_no + 1;
  end loop;
  update public.branches set next_receipt_no = br.next_receipt_no where id = br.id;
  return v_sheet;
end $$;

create or replace function public.record_sheet(p_branch_id uuid, p_barber_id uuid, p_day date, p_lines jsonb, p_request_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := private.sheet_member(p_branch_id);
begin
  return private.save_sheet(me.org_id, p_branch_id, p_barber_id, p_day, 1, p_lines, me.user_id, me.name, p_request_id);
end $$;

-- ===== خادم الموقع فقط (service_role)، بعد التأكد من توقيع واتساب =====

-- يستلم الرسالة مرة وحدة. null = مكررة أو ما لها رد
create or replace function public.open_sheet_photo(p_message_id text, p_phone text, p_wa_user text, p_yesterday boolean, p_sent_at timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare ph private.sheet_phones; b public.barbers; v_id uuid; used integer;
begin
  delete from private.sheet_inbox where org_id is null and created_at < now() - interval '1 day';
  update private.sheet_inbox set photo = null where photo is not null and created_at < now() - interval '30 days';
  select x.* into ph from private.sheet_phones x join public.organizations o on o.id = x.org_id and o.sheet_on
  where x.phone = p_phone or (p_phone is null and x.wa_user = p_wa_user);
  if found then select * into b from public.barbers where id = ph.barber_id and active; end if;
  if b.id is null then
    -- رد واحد في اليوم لكل رقم غير مربوط
    if p_phone is null or exists (select 1 from private.sheet_inbox where org_id is null and phone = p_phone) then return null; end if;
    insert into private.sheet_inbox (message_id, phone, state) values (p_message_id, p_phone, 'unknown') on conflict (message_id) do nothing returning id into v_id;
    return case when v_id is not null then '{"unknown": true}'::jsonb end;
  end if;
  if p_wa_user is not null and ph.wa_user is distinct from p_wa_user then update private.sheet_phones set wa_user = p_wa_user where phone = ph.phone; end if;
  insert into private.sheet_inbox (message_id, org_id, barber_id, phone, day)
  values (p_message_id, ph.org_id, b.id, ph.phone, private.business_day(ph.org_id, least(p_sent_at, now())) - case when p_yesterday then 1 else 0 end)
  on conflict (message_id) do nothing returning id into v_id;
  if v_id is null then return null; end if;
  insert into private.sheet_reads as r (org_id, day, n) values (ph.org_id, private.business_day(ph.org_id, now()), 1)
  on conflict (org_id, day) do update set n = r.n + 1 returning n into used;
  return jsonb_build_object('id', v_id, 'barber', b.name, 'owner', ph.linked_by, 'allowed', used <= 30);
end $$;

-- يحفظ الصورة وقراءتها، ويضيف المبيعات. p_lines فاضي = ما انقرت
create or replace function public.finish_sheet_photo(p_id uuid, p_photo text, p_mime text, p_read jsonb, p_lines jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i private.sheet_inbox; ph private.sheet_phones; v_branch uuid; v_state text; v_sheet uuid; more integer; missing integer; old uuid[];
begin
  select * into i from private.sheet_inbox where id = p_id for update;
  if not found or i.state <> 'reading' then raise exception 'not_allowed'; end if;
  select * into ph from private.sheet_phones where barber_id = i.barber_id;
  select branch_id into v_branch from public.barbers where id = i.barber_id;
  if ph.phone is null or coalesce(jsonb_array_length(p_lines), 0) = 0 then v_state := 'failed';
  else
    perform 1 from public.branches where id = v_branch for update; -- صورتان في نفس اللحظة تدخلان بالدور
    select count(*) filter (where coalesce(n.n, 0) > coalesce(l.n, 0)), count(*) filter (where coalesce(n.n, 0) < coalesce(l.n, 0)) into more, missing
    from (select value ->> 0 as payment, (value ->> 1)::integer as total, count(*) n from jsonb_array_elements(p_lines) group by 1, 2) n
    full join private.sheet_live(i.barber_id, i.day) l using (payment, total);
    v_state := case when missing > 0 then 'review' when more = 0 then 'duplicate' else 'added' end;
    if v_state = 'added' then
      begin
        select array_agg(distinct sheet_id) into old from public.sales where barber_id = i.barber_id and business_day = i.day and sheet_id is not null and voided_at is null;
        perform private.drop_sheets(old, ph.linked_by, 'واتساب', 'وصلت ورقة أحدث لنفس اليوم');
        v_sheet := private.save_sheet(i.org_id, v_branch, i.barber_id, i.day, 7, p_lines, ph.linked_by, 'واتساب', i.id);
      exception when raise_exception then v_state := 'review'; v_sheet := null; -- اشتراك منتهي أو فرع موقوف: ينتظر المالك
      end;
    end if;
  end if;
  update private.sheet_inbox set state = v_state, read = p_read, photo = decode(p_photo, 'base64'), mime = p_mime, sheet_id = v_sheet where id = i.id;
  return jsonb_build_object('state', v_state, 'day', i.day, 'replaced', old is not null and v_sheet is not null);
end $$;

-- ===== المالك =====
create or replace function private.sheet_owner() returns public.profiles
language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles;
begin
  select p.* into me from public.profiles p join public.organizations o on o.id = p.org_id and o.sheet_on where p.user_id = auth.uid() and p.active and p.role = 'owner';
  if not found then raise exception 'not_allowed'; end if;
  return me;
end $$;

create or replace function public.link_sheet_phone(p_barber_id uuid, p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := private.sheet_owner();
begin
  if not exists (select 1 from public.barbers where id = p_barber_id and org_id = me.org_id) then raise exception 'not_allowed'; end if;
  delete from private.sheet_phones where barber_id = p_barber_id;
  if p_phone is null then return; end if;
  if p_phone !~ '^[1-9][0-9]{7,14}$' then raise exception 'bad_phone'; end if;
  begin
    insert into private.sheet_phones (phone, org_id, barber_id, linked_by) values (p_phone, me.org_id, p_barber_id, me.user_id);
  exception when unique_violation then raise exception 'phone_used';
  end;
end $$;

create or replace function public.sheet_photos() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles := private.sheet_owner();
begin
  return jsonb_build_object(
    'phones', coalesce((select jsonb_agg(jsonb_build_object('barber_id', barber_id, 'phone', phone)) from private.sheet_phones where org_id = me.org_id), '[]'),
    'photos', coalesce((select jsonb_agg(x order by x.at desc) from (
      select i.id, b.name as barber, r.name as branch, i.day, i.read, i.created_at as at, i.reviewed_at is not null as reviewed,
        case when i.state = 'reading' and i.created_at < now() - interval '3 minutes' then 'failed' else i.state end as state,
        coalesce((select sum(total) from public.sales where sheet_id = i.sheet_id and voided_at is null), 0) as total
      from private.sheet_inbox i join public.barbers b on b.id = i.barber_id join public.branches r on r.id = b.branch_id
      where i.org_id = me.org_id and i.created_at > now() - interval '30 days' order by i.created_at desc limit 100) x), '[]'));
end $$;

create or replace function public.sheet_photo(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles := private.sheet_owner(); i private.sheet_inbox;
begin
  select * into i from private.sheet_inbox where id = p_id and org_id = me.org_id;
  if not found then return null; end if;
  return jsonb_build_object('photo', translate(encode(i.photo, 'base64'), E'\n', ''), 'mime', i.mime,
    'lines', (select jsonb_agg(jsonb_build_array(payment, total) order by receipt_no) from public.sales where sheet_id = i.sheet_id and voided_at is null),
    'others', (select coalesce(sum(total), 0) from public.sales where barber_id = i.barber_id and business_day = i.day and voided_at is null and sheet_id is not null and sheet_id is distinct from i.sheet_id),
    'live', (select coalesce(sum(total), 0) from public.sales where barber_id = i.barber_id and business_day = i.day and voided_at is null and sheet_id is null));
end $$;

-- المالك يعتمدها كما هي، أو يصحّح مبالغها ويومها، أو يشيلها (p_lines فاضي)
create or replace function public.review_sheet_photo(p_id uuid, p_day date, p_lines jsonb, p_replace boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := private.sheet_owner(); i private.sheet_inbox; v_branch uuid; same boolean; v_sheet uuid; others uuid[];
begin
  select * into i from private.sheet_inbox where id = p_id and org_id = me.org_id for update;
  if not found or (i.state = 'reading' and i.created_at > now() - interval '3 minutes') then raise exception 'not_allowed'; end if;
  if jsonb_typeof(p_lines) is distinct from 'array' then raise exception 'invalid_sheet'; end if;
  if jsonb_array_length(p_lines) = 0 then
    perform private.drop_sheets(array[i.sheet_id], me.user_id, me.name, 'شالها المالك بعد المراجعة');
    update private.sheet_inbox set state = 'dismissed', reviewed_at = now() where id = i.id;
    return;
  end if;
  same := p_day = i.day and not p_replace and (select jsonb_agg(value order by value::text) from jsonb_array_elements(p_lines))
    = (select jsonb_agg(jsonb_build_array(payment, total) order by jsonb_build_array(payment, total)::text) from public.sales where sheet_id = i.sheet_id and voided_at is null);
  if same is not true then
    select branch_id into v_branch from public.barbers where id = i.barber_id;
    perform 1 from public.branches where id = v_branch for update;
    if p_replace then
      select array_agg(distinct sheet_id) into others from public.sales where barber_id = i.barber_id and business_day = p_day and sheet_id is not null and voided_at is null;
      perform private.drop_sheets(others, me.user_id, me.name, 'بدّلها المالك بعد المراجعة');
    end if;
    perform private.drop_sheets(array[i.sheet_id], me.user_id, me.name, 'صحّحها المالك بعد المراجعة');
    v_sheet := private.save_sheet(me.org_id, v_branch, i.barber_id, p_day, 31, p_lines, me.user_id, me.name, gen_random_uuid());
    update private.sheet_inbox set state = 'added', day = p_day, sheet_id = v_sheet where id = i.id;
  end if;
  update private.sheet_inbox set reviewed_at = now() where id = i.id;
end $$;

revoke all on function private.sheet_live(uuid, date), private.drop_sheets(uuid[], uuid, text, text), private.sheet_owner(),
  private.save_sheet(uuid, uuid, uuid, date, integer, jsonb, uuid, text, uuid), public.open_sheet_photo(text, text, text, boolean, timestamptz),
  public.finish_sheet_photo(uuid, text, text, jsonb, jsonb), public.link_sheet_phone(uuid, text), public.sheet_photos(), public.sheet_photo(uuid),
  public.review_sheet_photo(uuid, date, jsonb, boolean) from public, anon, authenticated, service_role;
grant execute on function public.open_sheet_photo(text, text, text, boolean, timestamptz), public.finish_sheet_photo(uuid, text, text, jsonb, jsonb) to service_role;
grant execute on function public.link_sheet_phone(uuid, text), public.sheet_photos(), public.sheet_photo(uuid), public.review_sheet_photo(uuid, date, jsonb, boolean) to authenticated;

notify pgrst, 'reload schema';
