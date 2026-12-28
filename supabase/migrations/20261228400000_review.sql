-- كاشير جازة: المراجعة اليومية بوقت الكاميرا.
--
--   * النظام ما يتصل بالكاميرات ولا يحفظ أي تصوير. يحفظ اسم الكاميرا وفرق ساعتها، ويعرض الوقت اللي تنظر فيه.
--   * كل شيء هنا للمالك فقط.
--   * الملف آمن لو تشغّل أكثر من مرة.

alter table public.branches
  add column if not exists camera_name text not null default '' check (length(camera_name) <= 60),
  -- موجب = ساعة الكاميرا متقدمة عن الوقت الصحيح، سالب = متأخرة
  add column if not exists camera_offset_minutes smallint not null default 0 check (camera_offset_minutes between -720 and 720);
grant update (camera_name, camera_offset_minutes) on public.branches to authenticated;

-- علامة «راجعتها». المفتاح: void:رقم العملية، أو gap:رقم العملية اللي قبل الفترة الفاضية
create table if not exists public.review_marks (
  org_id uuid not null references public.organizations,
  item_key text not null check (item_key ~ '^(void|gap):[0-9a-f-]{36}$'),
  note text not null default '' check (length(note) <= 300),
  reviewed_at timestamptz not null default now(),
  primary key (org_id, item_key)
);
alter table public.review_marks enable row level security;
revoke all on public.review_marks from public, anon, authenticated, service_role;
grant select, delete, insert (org_id, item_key, note) on public.review_marks to authenticated;
drop policy if exists "المالك فقط" on public.review_marks;
create policy "المالك فقط" on public.review_marks for all to authenticated
  using (org_id = (select private.my_org()) and (select private.is_owner()))
  with check (org_id = (select private.my_org()) and (select private.is_owner()));

notify pgrst, 'reload schema';
