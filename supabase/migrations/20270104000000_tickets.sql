-- كاشير جازة: تذاكر الدعم الكاملة. رقم وأولوية وموظف مسؤول، ومحادثة فيها صور، وتقييم.
--
--   * أي موظف في المنشأة يفتح تذكرة ويتابع تذاكره فقط، والمالك يتابع تذاكر منشأته كلها.
--   * اسم موظف جازة اللي رد يظهر لإدارة جازة فقط. المشترك يشوف «دعم جازة».
--   * الصور ما تنقرأ إلا من صاحب التذكرة أو مالك منشأته أو موظف الدعم.
--   * الرسائل السابقة وردودها تنتقل للمحادثة لحالها.
--   * الملف آمن لو تشغّل أكثر من مرة. شغّله بعد ملف التسويق (20270102000000). وإذا أعدت تشغيل ملف JAZA HQ، أعد هذا بعده.

alter table public.support_tickets
  add column if not exists no bigint generated always as identity (start with 1001),
  add column if not exists user_id uuid references auth.users,
  add column if not exists priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'critical')),
  add column if not exists assignee uuid references auth.users,
  add column if not exists answered boolean not null default false, -- آخر رسالة من الدعم
  add column if not exists closed_at timestamptz,
  add column if not exists rating smallint check (rating between 1 and 5),
  add column if not exists rating_note text not null default '' check (length(rating_note) <= 300),
  add column if not exists updated_at timestamptz not null default now();
create unique index if not exists support_tickets_no on public.support_tickets (no);

create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets,
  from_support boolean not null,
  user_id uuid references auth.users, -- ما ينقرأ من التطبيق
  user_name text not null,
  body text not null check (length(body) <= 1000),
  has_image boolean not null default false,
  request_id uuid not null,
  created_at timestamptz not null default now(),
  unique (ticket_id, request_id),
  check (has_image or length(btrim(body)) > 0)
);
create table if not exists public.support_images (
  message_id uuid primary key references public.support_messages,
  image text not null check (length(image) <= 400000 and image ~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/]+=*$')
);
alter table public.support_messages enable row level security;
alter table public.support_images enable row level security;
revoke all on public.support_messages, public.support_images from public, anon, authenticated, service_role;
grant select (id, ticket_id, from_support, user_name, body, has_image, created_at) on public.support_messages to authenticated;

drop policy if exists "المالك يشوف رسائل منشأته" on public.support_tickets;
drop policy if exists "تذاكري أو المالك تذاكر منشأته" on public.support_tickets;
create policy "تذاكري أو المالك تذاكر منشأته" on public.support_tickets for select to authenticated
  using (org_id = (select private.my_org()) and ((select private.is_owner()) or user_id = (select auth.uid())));
drop policy if exists "رسائل التذاكر اللي أشوفها" on public.support_messages;
create policy "رسائل التذاكر اللي أشوفها" on public.support_messages for select to authenticated
  using (exists (select 1 from public.support_tickets t where t.id = ticket_id)); -- صلاحيات التذكرة تنطبق هنا

-- الرسائل السابقة وردودها
update public.support_tickets t set answered = reply <> '', updated_at = coalesce(replied_at, created_at), closed_at = case when closed then coalesce(replied_at, created_at) end
where not exists (select 1 from public.support_messages where ticket_id = t.id);
with fresh as (select * from public.support_tickets t where not exists (select 1 from public.support_messages where ticket_id = t.id))
insert into public.support_messages (ticket_id, from_support, user_id, user_name, body, request_id, created_at)
select id, false, user_id, user_name, message, request_id, created_at from fresh
union all
select id, true, null, 'دعم جازة', reply, gen_random_uuid(), coalesce(replied_at, created_at + interval '1 second') from fresh where reply <> '';

-- ---------------------------------------------------------------- المشترك

drop function if exists public.open_ticket(text, text, uuid);
drop function if exists public.answer_ticket(uuid, text, boolean);

-- يرجع false إذا نفس الرسالة وصلت مرتين
create or replace function private.add_support_message(
  p_ticket uuid, p_from_support boolean, p_name text, p_body text, p_image text, p_request_id uuid
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  insert into public.support_messages (ticket_id, from_support, user_id, user_name, body, has_image, request_id)
  values (p_ticket, p_from_support, auth.uid(), p_name, btrim(p_body), p_image is not null, p_request_id)
  on conflict (ticket_id, request_id) do nothing returning id into new_id;
  if new_id is null then return false; end if;
  if p_image is not null then insert into public.support_images (message_id, image) values (new_id, p_image); end if;
  return true;
end $$;

-- حد يومي لكل منشأة، عشان ما تمتلئ القاعدة
create or replace function private.support_limit(p_org uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.organizations where id = p_org for update; -- رسالتان معاً ما تتجاوزان الحد
  if (select count(*) >= 100 or count(*) filter (where m.has_image) >= 30
      from public.support_messages m join public.support_tickets t on t.id = m.ticket_id
      where t.org_id = p_org and not m.from_support and m.created_at > now() - interval '1 day') then
    raise exception 'too_many_messages';
  end if;
end $$;

-- التذكرة إذا كانت لي أو لمنشأتي وأنا المالك
create or replace function private.my_ticket(p_id uuid) returns public.support_tickets
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.active_member(false);
  t public.support_tickets;
begin
  select * into t from public.support_tickets where id = p_id and org_id = me.org_id and (me.role = 'owner' or user_id = me.user_id) for update;
  if not found then raise exception 'ticket_not_found'; end if;
  return t;
end $$;

create or replace function public.open_support(p_kind text, p_message text, p_stopped boolean, p_image text, p_request_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.active_member(false);
  ticket uuid;
begin
  perform private.support_limit(me.org_id);
  select id into ticket from public.support_tickets where org_id = me.org_id and user_id = me.user_id and request_id = p_request_id;
  if found then return ticket; end if;
  if (select count(*) from public.support_tickets where org_id = me.org_id and user_id = me.user_id and not closed) >= 10 then
    raise exception 'too_many_tickets';
  end if;
  insert into public.support_tickets (org_id, user_id, user_name, kind, message, priority, request_id)
  values (me.org_id, me.user_id, me.name, p_kind, btrim(p_message), case when p_stopped and p_kind = 'problem' then 'critical' else 'normal' end, p_request_id)
  returning id into ticket;
  perform private.add_support_message(ticket, false, me.name, p_message, p_image, p_request_id);
  return ticket;
end $$;

-- الرد على تذكرة مغلقة يفتحها من جديد
create or replace function public.reply_support(p_id uuid, p_body text, p_image text, p_request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.active_member(false);
  t public.support_tickets;
begin
  perform private.support_limit(me.org_id);
  t := private.my_ticket(p_id);
  if private.add_support_message(t.id, false, me.name, p_body, p_image, p_request_id) then
    update public.support_tickets set answered = false, closed = false, closed_at = null, rating = null, rating_note = '', updated_at = now() where id = t.id;
  end if;
end $$;

-- المشترك يقول انحلّت ويقيّم
create or replace function public.rate_support(p_id uuid, p_rating integer, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.support_tickets := private.my_ticket(p_id);
begin
  if p_rating is null then raise exception 'invalid_rating'; end if;
  update public.support_tickets set closed = true, closed_at = coalesce(closed_at, now()), rating = p_rating, rating_note = btrim(p_note), updated_at = now()
  where id = t.id;
end $$;

create or replace function public.support_image(p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select i.image from public.support_images i join public.support_messages m on m.id = i.message_id join public.support_tickets t on t.id = m.ticket_id
  where i.message_id = p_id and (private.hq_can('support') or exists (
    select 1 from public.profiles p where p.user_id = auth.uid() and p.active and p.org_id = t.org_id and (p.role = 'owner' or t.user_id = p.user_id)))
$$;

-- ---------------------------------------------------------------- JAZA HQ

-- فريق الدعم: مالك النظام، ومن عنده صلاحية الدعم
create or replace function private.support_team() returns table (id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select a.user_id, coalesce(p.name, 'المالك') from private.platform_admins a left join public.profiles p on p.user_id = a.user_id
  union
  select m.user_id, m.name from private.hq_members m where m.active and 'support' = any (m.permissions)
$$;

create or replace function private.ticket_json(t public.support_tickets) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'no', t.no, 'org_id', t.org_id, 'org_name', (select name from public.organizations where id = t.org_id),
    'user_name', t.user_name, 'kind', t.kind, 'message', t.message, 'priority', t.priority, 'closed', t.closed, 'answered', t.answered,
    'assignee', t.assignee, 'assignee_name', coalesce((select name from private.hq_members where user_id = t.assignee), (select name from public.profiles where user_id = t.assignee)),
    'rating', t.rating, 'rating_note', t.rating_note, 'created_at', t.created_at, 'updated_at', t.updated_at)
$$;

-- قائمة فاضية لمن ما عنده صلاحية الدعم
create or replace function public.hq_tickets() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when private.hq_can('support') then coalesce((
    select jsonb_agg(private.ticket_json(t) order by t.closed, t.updated_at desc)
    from (select * from public.support_tickets order by closed, updated_at desc limit 300) t), '[]') else '[]' end
$$;

create or replace function public.hq_ticket(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t public.support_tickets;
begin
  if not private.hq_can('support') then raise exception 'not_allowed'; end if;
  select * into t from public.support_tickets where id = p_id;
  if not found then return null; end if;
  return jsonb_build_object(
    'me', auth.uid(),
    'ticket', private.ticket_json(t),
    'team', (select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by s.name) from private.support_team() s),
    'messages', (select jsonb_agg(jsonb_build_object('id', m.id, 'from_support', m.from_support, 'body', m.body, 'has_image', m.has_image, 'created_at', m.created_at,
        'user_name', case when m.from_support then coalesce((select name from private.hq_members where user_id = m.user_id), (select name from public.profiles where user_id = m.user_id), m.user_name)
          else m.user_name end) order by m.created_at, m.from_support)
      from public.support_messages m where m.ticket_id = t.id));
end $$;

-- الرد اختياري. اللي يرد على تذكرة بدون مسؤول يصير هو المسؤول.
create or replace function public.hq_save_ticket(
  p_id uuid, p_body text, p_image text, p_priority text, p_assignee uuid, p_closed boolean, p_request_id uuid
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  old public.support_tickets;
  org_name text;
  person uuid := p_assignee;
  replied boolean := false;
begin
  if not private.hq_can('support') then raise exception 'not_allowed'; end if;
  select * into old from public.support_tickets where id = p_id for update;
  if not found then raise exception 'ticket_not_found'; end if;
  select name into org_name from public.organizations where id = old.org_id;
  if btrim(p_body) <> '' or p_image is not null then
    replied := private.add_support_message(p_id, true, 'دعم جازة', p_body, p_image, p_request_id);
    if not replied then return; end if; -- نفس الرد وصل مرتين
    if old.assignee is null then person := coalesce(person, auth.uid()); end if;
  end if;
  if person is not null and person is distinct from old.assignee and not exists (select 1 from private.support_team() s where s.id = person) then
    raise exception 'invalid_assignee';
  end if;
  update public.support_tickets set answered = answered or replied, priority = p_priority, assignee = person, closed = p_closed,
    closed_at = case when p_closed then coalesce(closed_at, now()) end,
    updated_at = case when replied or closed <> p_closed then now() else updated_at end
  where id = p_id;
  if replied then perform private.hq_write(org_name, format('رد على التذكرة %s', old.no)); end if;
  if old.priority <> p_priority then
    perform private.hq_write(org_name, format('غيّر أولوية التذكرة %s إلى %s', old.no,
      case p_priority when 'low' then 'منخفضة' when 'normal' then 'متوسطة' when 'high' then 'عالية' else 'حرجة' end));
  end if;
  if old.assignee is distinct from person then
    perform private.hq_write(org_name, format('حوّل التذكرة %s إلى %s', old.no, coalesce((select s.name from private.support_team() s where s.id = person), 'بدون مسؤول')));
  end if;
  if old.closed <> p_closed then
    perform private.hq_write(org_name, format(case when p_closed then 'أغلق التذكرة %s' else 'أعاد فتح التذكرة %s' end, old.no));
  end if;
end $$;

revoke all on function private.add_support_message(uuid, boolean, text, text, text, uuid), private.support_limit(uuid), private.my_ticket(uuid),
  private.support_team(), private.ticket_json(public.support_tickets) from public, anon, authenticated;
revoke all on function public.open_support(text, text, boolean, text, uuid), public.reply_support(uuid, text, text, uuid), public.rate_support(uuid, integer, text),
  public.support_image(uuid), public.hq_tickets(), public.hq_ticket(uuid), public.hq_save_ticket(uuid, text, text, text, uuid, boolean, uuid) from public, anon, service_role;
grant execute on function public.open_support(text, text, boolean, text, uuid), public.reply_support(uuid, text, text, uuid), public.rate_support(uuid, integer, text),
  public.support_image(uuid), public.hq_tickets(), public.hq_ticket(uuid), public.hq_save_ticket(uuid, text, text, text, uuid, boolean, uuid) to authenticated;

notify pgrst, 'reload schema';
