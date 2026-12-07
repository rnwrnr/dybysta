-- DYBYSTA: complete database setup. Paste this whole file into Supabase → SQL Editor → Run.
-- (Same as running migrations 0001–0007 in order. Safe to run more than once.)

-- ===== supabase/migrations/0001_init.sql =====
-- DYBYSTA initial schema
-- Every user-owned table carries user_id and is protected by Row Level Security
-- so a user can only ever read or write their own rows.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
do $$ begin
  create type public.priority_level as enum ('low', 'medium', 'high', 'urgent');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.task_status as enum ('todo', 'in_progress', 'done');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.reminder_status as enum ('pending', 'snoozed', 'dismissed', 'done');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.reminder_repeat as enum ('none', 'daily', 'weekdays', 'weekly', 'monthly');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.idea_status as enum ('new', 'exploring', 'converted', 'archived');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.item_source as enum ('manual', 'ai');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Users: profile mirror of auth.users
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  voice_language text not null default 'en-US' check (voice_language in ('en-US', 'ru-RU')),
  ai_language text not null default 'auto' check (ai_language in ('auto', 'en', 'ru')),
  timezone text not null default 'UTC',
  week_starts_on smallint not null default 1 check (week_starts_on in (0, 1)),
  notifications_enabled boolean not null default true,
  browser_notifications boolean not null default false,
  notification_sound boolean not null default false,
  default_snooze_minutes integer not null default 10 check (default_snooze_minutes between 1 and 1440),
  quiet_hours_enabled boolean not null default false,
  quiet_hours_start time not null default '22:00',
  quiet_hours_end time not null default '07:00',
  daily_overview_enabled boolean not null default true,
  ai_suggestions_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  color text not null default 'violet',
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  description text,
  due_date date,
  due_time time,
  priority public.priority_level not null default 'medium',
  status public.task_status not null default 'todo',
  category_id uuid references public.categories (id) on delete set null,
  completed_at timestamptz,
  source public.item_source not null default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  description text,
  remind_at timestamptz not null,
  repeat public.reminder_repeat not null default 'none',
  status public.reminder_status not null default 'pending',
  last_notified_at timestamptz,
  task_id uuid references public.tasks (id) on delete set null,
  category_id uuid references public.categories (id) on delete set null,
  source public.item_source not null default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default 'Untitled',
  content text not null default '',
  folder text,
  tags text[] not null default '{}',
  pinned boolean not null default false,
  category_id uuid references public.categories (id) on delete set null,
  source public.item_source not null default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ideas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  description text,
  tags text[] not null default '{}',
  status public.idea_status not null default 'new',
  converted_task_id uuid references public.tasks (id) on delete set null,
  category_id uuid references public.categories (id) on delete set null,
  source public.item_source not null default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  description text,
  start_date date not null,
  start_time time,
  end_time time,
  location text,
  category_id uuid references public.categories (id) on delete set null,
  source public.item_source not null default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
create index if not exists tasks_user_due_idx on public.tasks (user_id, due_date);
create index if not exists tasks_user_status_idx on public.tasks (user_id, status);
create index if not exists reminders_user_at_idx on public.reminders (user_id, remind_at);
create index if not exists notes_user_updated_idx on public.notes (user_id, updated_at desc);
create index if not exists ideas_user_created_idx on public.ideas (user_id, created_at desc);
create index if not exists events_user_date_idx on public.events (user_id, start_date);
create index if not exists categories_user_idx on public.categories (user_id);

-- ---------------------------------------------------------------------------
-- updated_at trigger
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles','user_preferences','tasks','reminders','notes','ideas','events'] loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.categories enable row level security;
alter table public.tasks enable row level security;
alter table public.reminders enable row level security;
alter table public.notes enable row level security;
alter table public.ideas enable row level security;
alter table public.events enable row level security;

drop policy if exists "own profile select" on public.profiles;
drop policy if exists "own profile update" on public.profiles;
drop policy if exists "own profile insert" on public.profiles;
create policy "own profile select" on public.profiles for select using (auth.uid() = id);
create policy "own profile insert" on public.profiles for insert with check (auth.uid() = id);
create policy "own profile update" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

do $$
declare t text;
begin
  foreach t in array array['user_preferences','categories','tasks','reminders','notes','ideas','events'] loop
    execute format('drop policy if exists "own rows select" on public.%I', t);
    execute format('drop policy if exists "own rows insert" on public.%I', t);
    execute format('drop policy if exists "own rows update" on public.%I', t);
    execute format('drop policy if exists "own rows delete" on public.%I', t);
    execute format('create policy "own rows select" on public.%I for select using (auth.uid() = user_id)', t);
    execute format('create policy "own rows insert" on public.%I for insert with check (auth.uid() = user_id)', t);
    execute format('create policy "own rows update" on public.%I for update using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
    execute format('create policy "own rows delete" on public.%I for delete using (auth.uid() = user_id)', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- New user bootstrap: profile, preferences, default categories
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;

  insert into public.user_preferences (user_id) values (new.id) on conflict (user_id) do nothing;

  insert into public.categories (user_id, name, color) values
    (new.id, 'Work', 'blue'),
    (new.id, 'Personal', 'violet'),
    (new.id, 'Study', 'amber'),
    (new.id, 'Health', 'green'),
    (new.id, 'Finance', 'rose')
  on conflict (user_id, name) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Account deletion: a user can delete their own account (cascades all data)
-- ---------------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;

-- ===== supabase/migrations/0002_russian_ui.sql =====
-- Interface language preference + language-aware default categories for new users.

alter table public.user_preferences
  add column if not exists ui_language text not null default 'en' check (ui_language in ('en', 'ru'));

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  lang text := coalesce(new.raw_user_meta_data ->> 'lang', 'en');
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;

  insert into public.user_preferences (user_id, ui_language, voice_language, ai_language)
  values (
    new.id,
    case when lang = 'ru' then 'ru' else 'en' end,
    case when lang = 'ru' then 'ru-RU' else 'en-US' end,
    case when lang = 'ru' then 'ru' else 'auto' end
  )
  on conflict (user_id) do nothing;

  if lang = 'ru' then
    insert into public.categories (user_id, name, color) values
      (new.id, 'Работа', 'blue'),
      (new.id, 'Личное', 'violet'),
      (new.id, 'Учёба', 'amber'),
      (new.id, 'Здоровье', 'green'),
      (new.id, 'Финансы', 'rose')
    on conflict (user_id, name) do nothing;
  else
    insert into public.categories (user_id, name, color) values
      (new.id, 'Work', 'blue'),
      (new.id, 'Personal', 'violet'),
      (new.id, 'Study', 'amber'),
      (new.id, 'Health', 'green'),
      (new.id, 'Finance', 'rose')
    on conflict (user_id, name) do nothing;
  end if;
  return new;
end $$;

-- ===== supabase/migrations/0003_voice_language.sql =====

-- Voice language values allowed in user preferences (older values kept valid).
alter table public.user_preferences drop constraint if exists user_preferences_voice_language_check;
alter table public.user_preferences add constraint user_preferences_voice_language_check check (voice_language in ('en-US', 'ru-RU', 'kk-KZ'));

-- ===== supabase/migrations/0004_grants.sql =====
-- Newer Supabase projects don't automatically grant table access to the API roles.
-- Signed-in users get access to the app tables; Row Level Security still limits
-- every user to their own rows.

grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on table
  public.profiles,
  public.user_preferences,
  public.categories,
  public.tasks,
  public.reminders,
  public.notes,
  public.ideas,
  public.events
to authenticated;

grant execute on function public.delete_my_account() to authenticated;

-- Tables added later get the same access.
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;

-- ===== supabase/migrations/0005_subscriptions.sql =====
-- Subscriptions: Free vs Premium, monthly AI usage limit, Kaspi payment requests
-- confirmed by an admin, and editable payment settings.
-- All access goes through SECURITY DEFINER functions below; the tables themselves
-- have RLS enabled with no policies, so users cannot change their own plan.

create table if not exists public.app_admins (
  email text primary key
);

create table if not exists public.app_settings (
  key text primary key,
  value text not null
);

insert into public.app_settings (key, value) values
  ('price_month', '1990'),
  ('price_year', '17990'),
  ('free_ai_limit', '60'),
  ('kaspi_phone', ''),
  ('kaspi_name', ''),
  ('kaspi_link', '')
on conflict (key) do nothing;

create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  premium_until timestamptz,
  note text,
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  month text not null,
  count integer not null default 0,
  primary key (user_id, month)
);

create table if not exists public.payment_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plan text not null check (plan in ('month', 'year')),
  amount integer not null,
  payer_name text,
  payer_phone text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists payment_requests_status_idx on public.payment_requests (status, created_at desc);

alter table public.app_admins enable row level security;
alter table public.app_settings enable row level security;
alter table public.subscriptions enable row level security;
alter table public.ai_usage enable row level security;
alter table public.payment_requests enable row level security;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.dyb_month() returns text language sql stable as $$
  select to_char(now() at time zone 'Asia/Almaty', 'YYYY-MM');
$$;

create or replace function public.dyb_setting(k text) returns text language sql stable security definer set search_path = public as $$
  select value from public.app_settings where key = k;
$$;

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_admins where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

-- ---------------------------------------------------------------------------
-- For every signed-in user
-- ---------------------------------------------------------------------------
create or replace function public.my_plan() returns json language plpgsql stable security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  until timestamptz;
  used int;
  pending int;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  select premium_until into until from public.subscriptions where user_id = uid;
  select count into used from public.ai_usage where user_id = uid and month = public.dyb_month();
  select count(*) into pending from public.payment_requests where user_id = uid and status = 'pending';
  return json_build_object(
    'plan', case when until is not null and until > now() then 'premium' else 'free' end,
    'premium_until', until,
    'used', coalesce(used, 0),
    'limit', coalesce(public.dyb_setting('free_ai_limit'), '60')::int,
    'pending_requests', pending,
    'is_admin', public.is_admin(),
    'price_month', coalesce(public.dyb_setting('price_month'), '1990')::int,
    'price_year', coalesce(public.dyb_setting('price_year'), '17990')::int,
    'kaspi_phone', coalesce(public.dyb_setting('kaspi_phone'), ''),
    'kaspi_name', coalesce(public.dyb_setting('kaspi_name'), ''),
    'kaspi_link', coalesce(public.dyb_setting('kaspi_link'), '')
  );
end $$;

-- Counts one AI action. Free users are stopped at the monthly limit; Premium is unlimited.
create or replace function public.consume_ai_action() returns json language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  m text := public.dyb_month();
  lim int := coalesce(public.dyb_setting('free_ai_limit'), '60')::int;
  premium boolean;
  used int;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  select coalesce(premium_until > now(), false) into premium from public.subscriptions where user_id = uid;
  premium := coalesce(premium, false);
  insert into public.ai_usage (user_id, month, count) values (uid, m, 0) on conflict do nothing;
  select count into used from public.ai_usage where user_id = uid and month = m for update;
  if not premium and used >= lim then
    return json_build_object('allowed', false, 'used', used, 'limit', lim, 'plan', 'free');
  end if;
  update public.ai_usage set count = count + 1 where user_id = uid and month = m;
  return json_build_object('allowed', true, 'used', used + 1, 'limit', lim, 'plan', case when premium then 'premium' else 'free' end);
end $$;

-- Read-only check (used before voice transcription, which doesn't count by itself).
create or replace function public.ai_quota_ok() returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  premium boolean;
  used int;
begin
  if uid is null then return false; end if;
  select coalesce(premium_until > now(), false) into premium from public.subscriptions where user_id = uid;
  if coalesce(premium, false) then return true; end if;
  select count into used from public.ai_usage where user_id = uid and month = public.dyb_month();
  return coalesce(used, 0) < coalesce(public.dyb_setting('free_ai_limit'), '60')::int;
end $$;

-- The user says "I paid via Kaspi"; an admin confirms it.
create or replace function public.submit_payment_request(p_plan text, p_payer_name text, p_payer_phone text) returns json language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  amt int;
  rid uuid;
begin
  if uid is null then raise exception 'not authenticated'; end if;
  if p_plan not in ('month', 'year') then raise exception 'invalid plan'; end if;
  if (select count(*) from public.payment_requests where user_id = uid and status = 'pending') >= 3 then
    raise exception 'too many pending requests';
  end if;
  amt := coalesce(public.dyb_setting(case when p_plan = 'year' then 'price_year' else 'price_month' end), '0')::int;
  insert into public.payment_requests (user_id, plan, amount, payer_name, payer_phone)
  values (uid, p_plan, amt, left(nullif(trim(p_payer_name), ''), 120), left(nullif(trim(p_payer_phone), ''), 40))
  returning id into rid;
  return json_build_object('id', rid, 'amount', amt);
end $$;

-- ---------------------------------------------------------------------------
-- Admin only
-- ---------------------------------------------------------------------------
create or replace function public.admin_payment_requests() returns table (
  id uuid, email text, full_name text, plan text, amount int, payer_name text, payer_phone text, status text, created_at timestamptz, premium_until timestamptz
) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return query
    select r.id, u.email::text, p.full_name, r.plan, r.amount, r.payer_name, r.payer_phone, r.status, r.created_at, s.premium_until
    from public.payment_requests r
    join auth.users u on u.id = r.user_id
    left join public.profiles p on p.id = r.user_id
    left join public.subscriptions s on s.user_id = r.user_id
    order by (r.status = 'pending') desc, r.created_at desc
    limit 200;
end $$;

create or replace function public.dyb_extend_premium(target uuid, days int, why text) returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  until timestamptz;
begin
  insert into public.subscriptions (user_id, premium_until, note, updated_at)
  values (target, now() + make_interval(days => days), why, now())
  on conflict (user_id) do update
    set premium_until = greatest(coalesce(public.subscriptions.premium_until, now()), now()) + make_interval(days => days),
        note = why,
        updated_at = now()
  returning premium_until into until;
  return until;
end $$;

create or replace function public.admin_review_payment(p_id uuid, p_approve boolean) returns json language plpgsql security definer set search_path = public as $$
declare
  r public.payment_requests;
  until timestamptz;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select * into r from public.payment_requests where id = p_id for update;
  if r.id is null then raise exception 'request not found'; end if;
  if r.status <> 'pending' then raise exception 'already reviewed'; end if;
  update public.payment_requests set status = case when p_approve then 'approved' else 'rejected' end, reviewed_at = now() where id = p_id;
  if p_approve then
    until := public.dyb_extend_premium(r.user_id, case when r.plan = 'year' then 365 else 30 end, 'Kaspi payment ' || r.amount || ' KZT');
  end if;
  return json_build_object('status', case when p_approve then 'approved' else 'rejected' end, 'premium_until', until);
end $$;

-- Give Premium for free (e.g. to a teacher or tester). days = 0 removes Premium.
create or replace function public.admin_grant_premium(p_email text, p_days int) returns json language plpgsql security definer set search_path = public as $$
declare
  target uuid;
  until timestamptz;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select id into target from auth.users where lower(email) = lower(trim(p_email));
  if target is null then raise exception 'no account with this email'; end if;
  if p_days <= 0 then
    update public.subscriptions set premium_until = now(), note = 'removed by admin', updated_at = now() where user_id = target;
    return json_build_object('premium_until', null);
  end if;
  until := public.dyb_extend_premium(target, p_days, 'granted by admin');
  return json_build_object('premium_until', until);
end $$;

create or replace function public.admin_update_settings(p_settings json) returns void language plpgsql security definer set search_path = public as $$
declare
  k text;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  for k in select json_object_keys(p_settings) loop
    if k in ('price_month', 'price_year', 'free_ai_limit', 'kaspi_phone', 'kaspi_name', 'kaspi_link') then
      insert into public.app_settings (key, value) values (k, left(coalesce(p_settings ->> k, ''), 300))
      on conflict (key) do update set value = excluded.value;
    end if;
  end loop;
end $$;

create or replace function public.admin_stats() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return json_build_object(
    'total_users', (select count(*) from auth.users),
    'new_users_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'active_users_7d', (select count(*) from auth.users where last_sign_in_at > now() - interval '7 days'),
    'premium_users', (select count(*) from public.subscriptions where premium_until > now()),
    'pending_payments', (select count(*) from public.payment_requests where status = 'pending'),
    'revenue_month', (select coalesce(sum(amount), 0) from public.payment_requests where status = 'approved' and reviewed_at >= date_trunc('month', now())),
    'revenue_total', (select coalesce(sum(amount), 0) from public.payment_requests where status = 'approved'),
    'ai_actions_month', (select coalesce(sum(count), 0) from public.ai_usage where month = public.dyb_month())
  );
end $$;

-- ---------------------------------------------------------------------------
-- Permissions: only the functions are callable, and only by signed-in users.
-- ---------------------------------------------------------------------------
revoke all on public.app_admins, public.app_settings, public.subscriptions, public.ai_usage, public.payment_requests from anon, authenticated;

do $$
declare f text;
begin
  foreach f in array array[
    'my_plan()', 'consume_ai_action()', 'ai_quota_ok()', 'submit_payment_request(text, text, text)', 'is_admin()',
    'admin_payment_requests()', 'admin_review_payment(uuid, boolean)', 'admin_grant_premium(text, integer)',
    'admin_update_settings(json)', 'admin_stats()'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['dyb_extend_premium(uuid, integer, text)', 'dyb_setting(text)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;

-- ===== supabase/migrations/0006_two_factor.sql =====
-- Two-factor authentication (authenticator app / TOTP).
-- Users who turned on 2FA must have a session verified with their 6-digit code
-- (assurance level "aal2") before they can read or change any of their data.
-- Users without 2FA are not affected.

create or replace function public.dyb_aal_ok() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (
        select 1 from auth.mfa_factors f
        where f.user_id = auth.uid() and f.status::text = 'verified'
      );
$$;

revoke all on function public.dyb_aal_ok() from public, anon;
grant execute on function public.dyb_aal_ok() to authenticated;

-- Restrictive policies are combined with AND, so the existing "own rows" policies still apply.
do $$
declare t text;
begin
  foreach t in array array['profiles','user_preferences','categories','tasks','reminders','notes','ideas','events'] loop
    execute format('drop policy if exists "require 2fa when enabled" on public.%I', t);
    execute format('create policy "require 2fa when enabled" on public.%I as restrictive for all to authenticated using (public.dyb_aal_ok()) with check (public.dyb_aal_ok())', t);
  end loop;
end $$;

-- Admin rights also require the 2FA code when the admin has 2FA on.
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select public.dyb_aal_ok()
     and exists (select 1 from public.app_admins where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

-- Deleting the account also requires the 2FA code when it is on.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  if not public.dyb_aal_ok() then
    raise exception 'two-factor verification required';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ===== supabase/migrations/0007_support.sql =====
-- Help & Contact: messages from anyone (signed in or not) and public contact details.

create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid references auth.users (id) on delete set null,
  name text,
  email text,
  topic text not null default 'other' check (topic in ('problem', 'idea', 'payment', 'other')),
  message text not null check (char_length(message) between 1 and 4000),
  page text,
  user_agent text,
  lang text,
  status text not null default 'new' check (status in ('new', 'done'))
);
create index if not exists support_messages_status_idx on public.support_messages (status, created_at desc);

alter table public.support_messages enable row level security;
revoke all on public.support_messages from anon, authenticated;

insert into public.app_settings (key, value) values
  ('support_email', ''),
  ('telegram', ''),
  ('instagram', ''),
  ('whatsapp', '')
on conflict (key) do nothing;

-- Anyone can send a message (the website's server calls this; it also rate-limits).
create or replace function public.submit_support_message(
  p_name text, p_email text, p_topic text, p_message text, p_page text, p_user_agent text, p_lang text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  rid uuid;
begin
  if coalesce(trim(p_message), '') = '' then raise exception 'empty message'; end if;
  -- Simple flood protection for the whole site.
  if (select count(*) from public.support_messages where created_at > now() - interval '10 minutes') >= 60 then
    raise exception 'too many messages, try later';
  end if;
  insert into public.support_messages (user_id, name, email, topic, message, page, user_agent, lang)
  values (
    auth.uid(),
    left(nullif(trim(p_name), ''), 120),
    left(nullif(trim(p_email), ''), 200),
    case when p_topic in ('problem', 'idea', 'payment', 'other') then p_topic else 'other' end,
    left(trim(p_message), 4000),
    left(p_page, 300),
    left(p_user_agent, 400),
    left(p_lang, 10)
  )
  returning id into rid;
  return rid;
end $$;

-- Contact details shown on the public Help page.
create or replace function public.public_contacts() returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'support_email', coalesce(public.dyb_setting('support_email'), ''),
    'telegram', coalesce(public.dyb_setting('telegram'), ''),
    'instagram', coalesce(public.dyb_setting('instagram'), ''),
    'whatsapp', coalesce(public.dyb_setting('whatsapp'), '')
  );
$$;

create or replace function public.admin_support_messages() returns table (
  id uuid, created_at timestamptz, name text, email text, account_email text, topic text, message text, page text, user_agent text, lang text, status text
) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return query
    select m.id, m.created_at, m.name, m.email, u.email::text, m.topic, m.message, m.page, m.user_agent, m.lang, m.status
    from public.support_messages m
    left join auth.users u on u.id = m.user_id
    order by (m.status = 'new') desc, m.created_at desc
    limit 300;
end $$;

create or replace function public.admin_set_support_status(p_id uuid, p_status text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if p_status not in ('new', 'done') then raise exception 'invalid status'; end if;
  update public.support_messages set status = p_status where id = p_id;
end $$;

-- Allow admins to edit the contact details too.
create or replace function public.admin_update_settings(p_settings json) returns void language plpgsql security definer set search_path = public as $$
declare
  k text;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  for k in select json_object_keys(p_settings) loop
    if k in ('price_month', 'price_year', 'free_ai_limit', 'kaspi_phone', 'kaspi_name', 'kaspi_link', 'support_email', 'telegram', 'instagram', 'whatsapp') then
      insert into public.app_settings (key, value) values (k, left(coalesce(p_settings ->> k, ''), 300))
      on conflict (key) do update set value = excluded.value;
    end if;
  end loop;
end $$;

-- Admin stats now also count new messages.
create or replace function public.admin_stats() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return json_build_object(
    'total_users', (select count(*) from auth.users),
    'new_users_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'active_users_7d', (select count(*) from auth.users where last_sign_in_at > now() - interval '7 days'),
    'premium_users', (select count(*) from public.subscriptions where premium_until > now()),
    'pending_payments', (select count(*) from public.payment_requests where status = 'pending'),
    'revenue_month', (select coalesce(sum(amount), 0) from public.payment_requests where status = 'approved' and reviewed_at >= date_trunc('month', now())),
    'revenue_total', (select coalesce(sum(amount), 0) from public.payment_requests where status = 'approved'),
    'ai_actions_month', (select coalesce(sum(count), 0) from public.ai_usage where month = public.dyb_month()),
    'new_messages', (select count(*) from public.support_messages where status = 'new')
  );
end $$;

revoke all on function public.submit_support_message(text, text, text, text, text, text, text) from public;
grant execute on function public.submit_support_message(text, text, text, text, text, text, text) to anon, authenticated;
revoke all on function public.public_contacts() from public;
grant execute on function public.public_contacts() to anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array['admin_support_messages()', 'admin_set_support_status(uuid, text)', 'admin_update_settings(json)', 'admin_stats()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
