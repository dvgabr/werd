-- ورد — سياسات الوصول للسحابة (Row Level Security)
--
-- القاعدة الوحيدة: المستخدم يشوف ويكتب صفوفه هو بس. كل سياسة مربوطة بـauth.uid()
-- على السيرفر، ومفيش أي اعتماد على فحص في التطبيق: التطبيق مجرد عميل، ومفتاح
-- الـanon بيبقى معروف، فاللي بيحمي البيانات هو القاعدة نفسها.
--
-- خدمة بمفتاح service_role تتخطى RLS بالتصميم، ولذلك ممنوع وجوده في التطبيق
-- أو في أي ملف بيتشحن معاه.
--
-- الملف ده **متنفّذش** عندي. لازم يتنفّذ على مشروع حقيقي ويُختبر بمستخدمين
-- اتنين (واحد يحاول يقرأ بيانات التاني ويفشل) قبل أي ادعاء إنه شغال.

alter table public.settings enable row level security;
alter table public.activities enable row level security;
alter table public.daily_records enable row level security;
alter table public.prayer_records enable row level security;
alter table public.quran_records enable row level security;
alter table public.dhikr_sessions enable row level security;
alter table public.fasting_records enable row level security;
alter table public.reminders enable row level security;
alter table public.bookmarks enable row level security;
alter table public.memorization enable row level security;
alter table public.activity_snapshots enable row level security;
alter table public.custom_dhikr enable row level security;
alter table public.reading_sessions enable row level security;
alter table public.memorization_reviews enable row level security;
alter table public.hadith_reads enable row level security;
alter table public.tafsir_reads enable row level security;
alter table public.bookmark_collections enable row level security;
alter table public.habit_categories enable row level security;
alter table public.habit_schedule_history enable row level security;
alter table public.routines enable row level security;
alter table public.routine_steps enable row level security;
alter table public.routine_records enable row level security;
alter table public.islamic_events enable row level security;
alter table public.user_occasions enable row level security;
alter table public.sync_ops enable row level security;

-- القراءة: صفوف المستخدم فقط
create policy settings_select_own on public.settings for select using (auth.uid() = user_id);
create policy activities_select_own on public.activities for select using (auth.uid() = user_id);
create policy daily_records_select_own on public.daily_records for select using (auth.uid() = user_id);
create policy prayer_records_select_own on public.prayer_records for select using (auth.uid() = user_id);
create policy quran_records_select_own on public.quran_records for select using (auth.uid() = user_id);
create policy dhikr_sessions_select_own on public.dhikr_sessions for select using (auth.uid() = user_id);
create policy fasting_records_select_own on public.fasting_records for select using (auth.uid() = user_id);
create policy reminders_select_own on public.reminders for select using (auth.uid() = user_id);
create policy bookmarks_select_own on public.bookmarks for select using (auth.uid() = user_id);
create policy memorization_select_own on public.memorization for select using (auth.uid() = user_id);
create policy activity_snapshots_select_own on public.activity_snapshots for select using (auth.uid() = user_id);
create policy custom_dhikr_select_own on public.custom_dhikr for select using (auth.uid() = user_id);
create policy reading_sessions_select_own on public.reading_sessions for select using (auth.uid() = user_id);
create policy memorization_reviews_select_own on public.memorization_reviews for select using (auth.uid() = user_id);
create policy hadith_reads_select_own on public.hadith_reads for select using (auth.uid() = user_id);
create policy tafsir_reads_select_own on public.tafsir_reads for select using (auth.uid() = user_id);
create policy bookmark_collections_select_own on public.bookmark_collections for select using (auth.uid() = user_id);
create policy habit_categories_select_own on public.habit_categories for select using (auth.uid() = user_id);
create policy habit_schedule_history_select_own on public.habit_schedule_history for select using (auth.uid() = user_id);
create policy routines_select_own on public.routines for select using (auth.uid() = user_id);
create policy routine_steps_select_own on public.routine_steps for select using (auth.uid() = user_id);
create policy routine_records_select_own on public.routine_records for select using (auth.uid() = user_id);
create policy islamic_events_select_own on public.islamic_events for select using (auth.uid() = user_id);
create policy user_occasions_select_own on public.user_occasions for select using (auth.uid() = user_id);
create policy sync_ops_select_own on public.sync_ops for select using (auth.uid() = user_id);

-- الإضافة: المستخدم يقدر يضيف صف باسمه هو فقط
create policy settings_insert_own on public.settings for insert with check (auth.uid() = user_id);
create policy activities_insert_own on public.activities for insert with check (auth.uid() = user_id);
create policy daily_records_insert_own on public.daily_records for insert with check (auth.uid() = user_id);
create policy prayer_records_insert_own on public.prayer_records for insert with check (auth.uid() = user_id);
create policy quran_records_insert_own on public.quran_records for insert with check (auth.uid() = user_id);
create policy dhikr_sessions_insert_own on public.dhikr_sessions for insert with check (auth.uid() = user_id);
create policy fasting_records_insert_own on public.fasting_records for insert with check (auth.uid() = user_id);
create policy reminders_insert_own on public.reminders for insert with check (auth.uid() = user_id);
create policy bookmarks_insert_own on public.bookmarks for insert with check (auth.uid() = user_id);
create policy memorization_insert_own on public.memorization for insert with check (auth.uid() = user_id);
create policy activity_snapshots_insert_own on public.activity_snapshots for insert with check (auth.uid() = user_id);
create policy custom_dhikr_insert_own on public.custom_dhikr for insert with check (auth.uid() = user_id);
create policy reading_sessions_insert_own on public.reading_sessions for insert with check (auth.uid() = user_id);
create policy memorization_reviews_insert_own on public.memorization_reviews for insert with check (auth.uid() = user_id);
create policy hadith_reads_insert_own on public.hadith_reads for insert with check (auth.uid() = user_id);
create policy tafsir_reads_insert_own on public.tafsir_reads for insert with check (auth.uid() = user_id);
create policy bookmark_collections_insert_own on public.bookmark_collections for insert with check (auth.uid() = user_id);
create policy habit_categories_insert_own on public.habit_categories for insert with check (auth.uid() = user_id);
create policy habit_schedule_history_insert_own on public.habit_schedule_history for insert with check (auth.uid() = user_id);
create policy routines_insert_own on public.routines for insert with check (auth.uid() = user_id);
create policy routine_steps_insert_own on public.routine_steps for insert with check (auth.uid() = user_id);
create policy routine_records_insert_own on public.routine_records for insert with check (auth.uid() = user_id);
create policy islamic_events_insert_own on public.islamic_events for insert with check (auth.uid() = user_id);
create policy user_occasions_insert_own on public.user_occasions for insert with check (auth.uid() = user_id);
create policy sync_ops_insert_own on public.sync_ops for insert with check (auth.uid() = user_id);

-- التعديل: على صفوفه، ومن غير ما ينقل صفًا لحساب تاني
create policy settings_update_own on public.settings for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy activities_update_own on public.activities for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy daily_records_update_own on public.daily_records for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy prayer_records_update_own on public.prayer_records for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy quran_records_update_own on public.quran_records for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy dhikr_sessions_update_own on public.dhikr_sessions for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy fasting_records_update_own on public.fasting_records for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy reminders_update_own on public.reminders for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy bookmarks_update_own on public.bookmarks for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy memorization_update_own on public.memorization for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy activity_snapshots_update_own on public.activity_snapshots for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy custom_dhikr_update_own on public.custom_dhikr for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy reading_sessions_update_own on public.reading_sessions for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy memorization_reviews_update_own on public.memorization_reviews for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy hadith_reads_update_own on public.hadith_reads for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy tafsir_reads_update_own on public.tafsir_reads for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy bookmark_collections_update_own on public.bookmark_collections for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy habit_categories_update_own on public.habit_categories for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy habit_schedule_history_update_own on public.habit_schedule_history for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy routines_update_own on public.routines for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy routine_steps_update_own on public.routine_steps for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy routine_records_update_own on public.routine_records for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy islamic_events_update_own on public.islamic_events for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy user_occasions_update_own on public.user_occasions for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy sync_ops_update_own on public.sync_ops for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- الحذف الفعلي: صفوفه فقط (التطبيق عادةً بيستخدم deleted_at، والحذف النهائي بيحصل بحذف الحساب)
create policy settings_delete_own on public.settings for delete using (auth.uid() = user_id);
create policy activities_delete_own on public.activities for delete using (auth.uid() = user_id);
create policy daily_records_delete_own on public.daily_records for delete using (auth.uid() = user_id);
create policy prayer_records_delete_own on public.prayer_records for delete using (auth.uid() = user_id);
create policy quran_records_delete_own on public.quran_records for delete using (auth.uid() = user_id);
create policy dhikr_sessions_delete_own on public.dhikr_sessions for delete using (auth.uid() = user_id);
create policy fasting_records_delete_own on public.fasting_records for delete using (auth.uid() = user_id);
create policy reminders_delete_own on public.reminders for delete using (auth.uid() = user_id);
create policy bookmarks_delete_own on public.bookmarks for delete using (auth.uid() = user_id);
create policy memorization_delete_own on public.memorization for delete using (auth.uid() = user_id);
create policy activity_snapshots_delete_own on public.activity_snapshots for delete using (auth.uid() = user_id);
create policy custom_dhikr_delete_own on public.custom_dhikr for delete using (auth.uid() = user_id);
create policy reading_sessions_delete_own on public.reading_sessions for delete using (auth.uid() = user_id);
create policy memorization_reviews_delete_own on public.memorization_reviews for delete using (auth.uid() = user_id);
create policy hadith_reads_delete_own on public.hadith_reads for delete using (auth.uid() = user_id);
create policy tafsir_reads_delete_own on public.tafsir_reads for delete using (auth.uid() = user_id);
create policy bookmark_collections_delete_own on public.bookmark_collections for delete using (auth.uid() = user_id);
create policy habit_categories_delete_own on public.habit_categories for delete using (auth.uid() = user_id);
create policy habit_schedule_history_delete_own on public.habit_schedule_history for delete using (auth.uid() = user_id);
create policy routines_delete_own on public.routines for delete using (auth.uid() = user_id);
create policy routine_steps_delete_own on public.routine_steps for delete using (auth.uid() = user_id);
create policy routine_records_delete_own on public.routine_records for delete using (auth.uid() = user_id);
create policy islamic_events_delete_own on public.islamic_events for delete using (auth.uid() = user_id);
create policy user_occasions_delete_own on public.user_occasions for delete using (auth.uid() = user_id);
create policy sync_ops_delete_own on public.sync_ops for delete using (auth.uid() = user_id);

-- الملاحظات الشخصية (notes في الجداول) بتتعامل بنفس قاعدة الملكية: مفيش أي
-- سياسة قراءة عامة، ومفيش دور anon بيقرأ شيئًا. أي مشاركة مستقبلية لازم تبقى
-- عبر صف مشاركة صريح ومحدود، مش بتوسيع سياسة القراءة.
