-- ورد — مخطط السحابة (Postgres / Supabase)
--
-- مرآة لجداول المستخدم في SQLite، بزيادة: user_id لكل صف، وأعمدة المزامنة
-- (updated_at, deleted_at, rev, device_id). المحتوى الديني المضمّن (القرآن،
-- الحديث، التفسير) مش هنا بقصد: بيتشحن مع التطبيق ومش بيتزامن.
--
-- ملفات SQL دي **متنفّذتش** عندي: مفيش Postgres في بيئة الشغل. لازم تتنفّذ
-- وتتجرّب على مشروع Supabase حقيقي قبل ما نقول إن المزامنة شغالة.

create extension if not exists "pgcrypto";

create table if not exists public.settings (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null,
  value text not null,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, key)
);
create index if not exists settings_user_updated_idx on public.settings (user_id, updated_at desc);

create table if not exists public.activities (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  key text,
  category text not null,
  title_ar text not null,
  title_en text not null,
  desc_ar text,
  desc_en text,
  tracking text not null,
  target double precision not null default 1,
  unit_ar text,
  unit_en text,
  frequency text not null default 'daily',
  days text,
  icon text,
  sort_order integer not null default 0,
  enabled integer not null default 1,
  archived integer not null default 0,
  created_at text not null,
  category_id text,
  color text,
  verification text not null default 'personal',
  schedule_config text,
  checklist text,
  start_date text,
  end_date text,
  paused integer not null default 0,
  target_period text not null default 'day',
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, id)
);
create index if not exists activities_user_updated_idx on public.activities (user_id, updated_at desc);

create table if not exists public.daily_records (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  activity_id text not null,
  date text not null,
  value double precision not null default 0,
  target double precision not null default 1,
  completed integer not null default 0,
  completed_at text,
  notes text,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, id)
);
create index if not exists daily_records_user_updated_idx on public.daily_records (user_id, updated_at desc);
create unique index if not exists daily_records_activity_id_date_uniq on public.daily_records (user_id, activity_id, date) where deleted_at is null;

create table if not exists public.prayer_records (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  prayer text not null,
  date text not null,
  scheduled text,
  actual text,
  status text not null default 'none',
  congregation integer,
  notes text,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, id)
);
create index if not exists prayer_records_user_updated_idx on public.prayer_records (user_id, updated_at desc);
create unique index if not exists prayer_records_prayer_date_uniq on public.prayer_records (user_id, prayer, date) where deleted_at is null;

create table if not exists public.quran_records (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  date text not null,
  surah integer not null,
  ayah_start integer not null,
  ayah_end integer not null,
  pages double precision not null default 0,
  minutes integer not null default 0,
  kind text not null default 'reading',
  notes text,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, id)
);
create index if not exists quran_records_user_updated_idx on public.quran_records (user_id, updated_at desc);

create table if not exists public.dhikr_sessions (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  dhikr_id text not null,
  date text not null,
  count integer not null default 0,
  target integer not null default 1,
  completed_at text,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, id)
);
create index if not exists dhikr_sessions_user_updated_idx on public.dhikr_sessions (user_id, updated_at desc);
create unique index if not exists dhikr_sessions_dhikr_id_date_uniq on public.dhikr_sessions (user_id, dhikr_id, date) where deleted_at is null;

create table if not exists public.fasting_records (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  date text not null,
  type text not null,
  planned integer not null default 0,
  completed integer not null default 0,
  notes text,
  status text not null default 'planned',
  started_at text,
  ended_at text,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, id)
);
create index if not exists fasting_records_user_updated_idx on public.fasting_records (user_id, updated_at desc);

create table if not exists public.reminders (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  activity_id text not null,
  time text not null,
  days text,
  enabled integer not null default 1,
  kind text not null default 'activity',
  routine_id text,
  offset_days integer not null default 0,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, id)
);
create index if not exists reminders_user_updated_idx on public.reminders (user_id, updated_at desc);

create table if not exists public.bookmarks (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  content_type text not null,
  reference text not null,
  notes text,
  created_at text not null,
  collection_id text,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, id)
);
create index if not exists bookmarks_user_updated_idx on public.bookmarks (user_id, updated_at desc);

create table if not exists public.memorization (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  surah integer not null,
  ayah_start integer not null,
  ayah_end integer not null,
  kind text not null default 'new',
  quality integer,
  last_review text,
  next_review text,
  created_at text not null,
  notes text,
  difficulty text,
  duration_minutes integer not null default 0,
  type text not null default 'new',
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, id)
);
create index if not exists memorization_user_updated_idx on public.memorization (user_id, updated_at desc);

create table if not exists public.activity_snapshots (
  user_id uuid not null references auth.users (id) on delete cascade,
  date text not null,
  activity_id text not null,
  category text not null,
  key text,
  title_ar text not null,
  title_en text not null,
  target double precision not null,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, date, activity_id)
);
create index if not exists activity_snapshots_user_updated_idx on public.activity_snapshots (user_id, updated_at desc);

create table if not exists public.custom_dhikr (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  text text not null,
  target integer not null default 33,
  created_at text not null,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, id)
);
create index if not exists custom_dhikr_user_updated_idx on public.custom_dhikr (user_id, updated_at desc);

create table if not exists public.reading_sessions (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  content_type text not null,
  content_ref text not null,
  start_ref text not null,
  end_ref text not null,
  started_at text not null,
  completed_at text,
  duration_seconds integer not null default 0,
  target_value double precision not null default 0,
  achieved_value double precision not null default 0,
  status text not null default 'open',
  notes text,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, id)
);
create index if not exists reading_sessions_user_updated_idx on public.reading_sessions (user_id, updated_at desc);

create table if not exists public.memorization_reviews (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  memorization_id text not null,
  scheduled_at text not null,
  completed_at text,
  quality integer,
  notes text,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, id)
);
create index if not exists memorization_reviews_user_updated_idx on public.memorization_reviews (user_id, updated_at desc);

create table if not exists public.hadith_reads (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  hadith_id text not null,
  read_at text not null,
  notes text,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, id)
);
create index if not exists hadith_reads_user_updated_idx on public.hadith_reads (user_id, updated_at desc);

create table if not exists public.tafsir_reads (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  tafsir_id text not null,
  read_at text not null,
  duration_seconds integer not null default 0,
  notes text,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, id)
);
create index if not exists tafsir_reads_user_updated_idx on public.tafsir_reads (user_id, updated_at desc);

create table if not exists public.bookmark_collections (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  name text not null,
  created_at text not null,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, id)
);
create index if not exists bookmark_collections_user_updated_idx on public.bookmark_collections (user_id, updated_at desc);

create table if not exists public.habit_categories (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  name_ar text not null,
  name_en text not null,
  desc_ar text,
  desc_en text,
  icon text,
  color text,
  sort_order integer not null default 0,
  created_at text not null,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, id)
);
create index if not exists habit_categories_user_updated_idx on public.habit_categories (user_id, updated_at desc);

create table if not exists public.habit_schedule_history (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  activity_id text not null,
  schedule_config text,
  target_value double precision not null default 1,
  target_period text not null default 'day',
  effective_from text not null,
  effective_until text,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, id)
);
create index if not exists habit_schedule_history_user_updated_idx on public.habit_schedule_history (user_id, updated_at desc);

create table if not exists public.routines (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  name_ar text not null,
  name_en text not null,
  desc_ar text,
  desc_en text,
  icon text,
  preferred_time text,
  reminder_time text,
  active_days text,
  enabled integer not null default 1,
  sort_order integer not null default 0,
  created_at text not null,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, id)
);
create index if not exists routines_user_updated_idx on public.routines (user_id, updated_at desc);

create table if not exists public.routine_steps (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  routine_id text not null,
  activity_id text not null,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, id)
);
create index if not exists routine_steps_user_updated_idx on public.routine_steps (user_id, updated_at desc);
create unique index if not exists routine_steps_routine_id_activity_id_uniq on public.routine_steps (user_id, routine_id, activity_id) where deleted_at is null;

create table if not exists public.routine_records (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  routine_id text not null,
  date text not null,
  status text not null default 'open',
  notes text,
  completed_at text,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, id)
);
create index if not exists routine_records_user_updated_idx on public.routine_records (user_id, updated_at desc);
create unique index if not exists routine_records_routine_id_date_uniq on public.routine_records (user_id, routine_id, date) where deleted_at is null;

create table if not exists public.islamic_events (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  title_ar text not null,
  title_en text not null,
  hijri_month integer not null,
  hijri_day integer not null,
  event_type text not null,
  source text not null,
  confirmation text not null default 'calculated',
  created_at text not null,
  note text,
  user_created integer not null default 0,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, id)
);
create index if not exists islamic_events_user_updated_idx on public.islamic_events (user_id, updated_at desc);

create table if not exists public.user_occasions (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  title_ar text not null,
  title_en text not null,
  hijri_month integer not null,
  hijri_day integer not null,
  note text,
  confirmation text not null default 'calculated',
  created_at text not null,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, id)
);
create index if not exists user_occasions_user_updated_idx on public.user_occasions (user_id, updated_at desc);

create table if not exists public.sync_ops (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  entity_type text not null,
  entity_id text not null,
  op text not null,
  payload text,
  created_at text not null,
  retry_count integer not null default 0,
  status text not null default 'pending',
  last_error text,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  rev bigint not null default 1,
  device_id text,
  primary key (user_id, id)
);
create index if not exists sync_ops_user_updated_idx on public.sync_ops (user_id, updated_at desc);
