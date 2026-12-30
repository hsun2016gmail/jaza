-- كاشير جازة: سجل أخطاء النظام لكل منشأة، يظهر لموظف الدعم جنب تذكرتها.
--
--   * ينحفظ: مين، وأي شاشة، ووش الخطأ، ونوع الجهاز. بدون مبيعات ولا أرقام عملاء.
--   * الخطأ نفسه خلال يوم سطر واحد معه عدد المرات. ويبقى 30 يوماً، وآخر 200 لكل منشأة.
--   * الملف آمن لو تشغّل أكثر من مرة. شغّله بعد ملف الإشعارات (20270105000000).

create table if not exists private.app_errors (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations,
  user_id uuid not null references auth.users on delete cascade,
  user_name text not null,
  place text not null,
  message text not null,
  code text not null,
  device text not null,
  times integer not null default 1,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now()
);
create index if not exists app_errors_org on private.app_errors (org_id, last_at desc);
alter table private.app_errors enable row level security;
revoke all on private.app_errors from public, anon, authenticated, service_role;

-- المنشأة والاسم من حساب الداخل، فما أحد يكتب في سجل غيره. ومن ما له منشأة ما ينسجل له شي.
create or replace function public.log_error(p_place text, p_message text, p_code text, p_device text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles;
  v_place text := left(coalesce(p_place, ''), 200);
  v_message text := left(coalesce(p_message, ''), 300);
begin
  select * into me from public.profiles where user_id = auth.uid() and active;
  if me.org_id is null or btrim(v_message) = '' then return; end if;
  update private.app_errors set times = times + 1, last_at = now()
  where id = (select id from private.app_errors where org_id = me.org_id and user_id = me.user_id and place = v_place and message = v_message
    and last_at > now() - interval '1 day' order by last_at desc limit 1);
  if found then return; end if;
  insert into private.app_errors (org_id, user_id, user_name, place, message, code, device)
  values (me.org_id, me.user_id, me.name, v_place, v_message, left(coalesce(p_code, ''), 40), left(coalesce(p_device, ''), 40));
  delete from private.app_errors where org_id = me.org_id and (last_at < now() - interval '30 days'
    or id not in (select id from private.app_errors where org_id = me.org_id order by last_at desc, id desc limit 200));
end $$;

-- آخر أخطاء منشأة التذكرة، لفريق الدعم فقط. same = نفس اللي فتح التذكرة.
create or replace function public.hq_ticket_errors(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t public.support_tickets;
begin
  if not private.hq_can('support') then raise exception 'not_allowed'; end if;
  select * into t from public.support_tickets where id = p_id;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'user_name', e.user_name, 'same', e.user_id is not distinct from t.user_id, 'place', e.place,
      'message', e.message, 'code', e.code, 'device', e.device, 'times', e.times, 'last_at', e.last_at) order by e.last_at desc, e.id desc), '[]')
    from (select * from private.app_errors where org_id = t.org_id and last_at > now() - interval '30 days' order by last_at desc, id desc limit 20) e);
end $$;

revoke all on function public.log_error(text, text, text, text), public.hq_ticket_errors(uuid) from public, anon, authenticated, service_role;
grant execute on function public.log_error(text, text, text, text), public.hq_ticket_errors(uuid) to authenticated;

notify pgrst, 'reload schema';
