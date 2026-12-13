-- Apply after schema.sql. The RPC is the only normal authenticated write path.
-- A per-table transaction lock is taken BEFORE allocating an order number so
-- a later commit cannot overtake an earlier uncommitted number in that table.
begin;
create sequence if not exists public.werd_change_order as bigint;
revoke all on sequence public.werd_change_order from public, anon, authenticated;

create or replace function public.werd_sync_tables() returns text[]
language sql immutable set search_path = '' as $$
  select array['settings','activities','activity_snapshots','habit_categories',
    'habit_schedule_history','routines','routine_steps','routine_records','daily_records',
    'prayer_records','quran_records','dhikr_sessions','custom_dhikr','fasting_records',
    'reminders','bookmark_collections','bookmarks','memorization','memorization_reviews',
    'reading_sessions','hadith_reads','tafsir_reads','islamic_events','user_occasions']::text[];
$$;

do $$
declare t text;
begin
  foreach t in array public.werd_sync_tables() loop
    execute format('alter table public.%I add column if not exists version bigint not null default 1', t);
    execute format('alter table public.%I add column if not exists change_order bigint', t);
    execute format('update public.%I set change_order = nextval(''public.werd_change_order'') where change_order is null', t);
    execute format('alter table public.%I alter column change_order set not null', t);
    execute format('create index if not exists %I on public.%I (user_id, change_order)', t || '_user_change_order_idx', t);
    execute format('revoke insert, update on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

create or replace function public.werd_sync_write(target text, base_version text, data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner uuid := auth.uid();
  keys text[];
  cond text;
  current_row jsonb;
  current_version bigint;
  cols text;
  vals text;
  assignments text;
  written jsonb;
begin
  if owner is null or target is null or not (target = any(public.werd_sync_tables())) then
    raise exception 'Sync table or session invalid' using errcode = '42501';
  end if;
  if base_version is null or base_version !~ '^[0-9]+$' or jsonb_typeof(data) is distinct from 'object' then
    raise exception 'Invalid sync request' using errcode = '22023';
  end if;
  keys := case target when 'settings' then array['key'] when 'activity_snapshots' then array['date','activity_id'] else array['id'] end;
  if exists (select 1 from unnest(keys) k where nullif(data->>k, '') is null) then
    raise exception 'Sync key missing' using errcode = '22023';
  end if;
  select string_agg(format('%1$I = $2 ->> %1$L', k), ' and ') into cond from unnest(keys) k;
  perform pg_advisory_xact_lock(17891, array_position(public.werd_sync_tables(), target));
  execute format('select to_jsonb(t) || jsonb_build_object(''version'', t.version::text, ''change_order'', t.change_order::text), t.version from public.%I t where user_id = $1 and %s for update', target, cond)
    into current_row, current_version using owner, data;
  if coalesce(current_version, 0) <> base_version::bigint then
    return jsonb_build_object('accepted', false, 'row', current_row);
  end if;
  if current_version is null and data->>'deleted_at' is not null then
    return jsonb_build_object('accepted', true, 'row', data || jsonb_build_object('version', '0'));
  end if;
  -- Input names are intersected with the schema. Ownership and server counters
  -- are supplied below, never accepted from the caller.
  data := (data - array['user_id','version','change_order','device_id']) || jsonb_build_object(
    'user_id', owner, 'version', coalesce(current_version, 0) + 1,
    'change_order', nextval('public.werd_change_order'));
  select string_agg(format('%I', a.attname), ', '),
         string_agg(format('v.%I', a.attname), ', '),
         string_agg(format('%1$I = v.%1$I', a.attname), ', ') filter (where a.attname <> 'user_id' and not (a.attname = any(keys)))
    into cols, vals, assignments
    from pg_attribute a where a.attrelid = to_regclass(format('public.%I', target)) and a.attnum > 0 and not a.attisdropped and data ? a.attname;
  if current_version is null then
    execute format('insert into public.%1$I as t (%2$s) select %3$s from jsonb_populate_record(null::public.%1$I, $2) v returning to_jsonb(t) || jsonb_build_object(''version'', t.version::text, ''change_order'', t.change_order::text)', target, cols, vals)
      into written using owner, data;
  else
    execute format('update public.%1$I t set %2$s from jsonb_populate_record(null::public.%1$I, $2) v where t.user_id = $1 and %3$s returning to_jsonb(t) || jsonb_build_object(''version'', t.version::text, ''change_order'', t.change_order::text)', target, assignments,
      (select string_agg(format('t.%1$I = $2 ->> %1$L', k), ' and ') from unnest(keys) k)) into written using owner, data;
  end if;
  return jsonb_build_object('accepted', true, 'row', written);
end;
$$;
revoke all on function public.werd_sync_write(text,text,jsonb) from public, anon;
grant execute on function public.werd_sync_write(text,text,jsonb) to authenticated;
commit;
