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
