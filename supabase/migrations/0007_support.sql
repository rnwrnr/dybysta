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
