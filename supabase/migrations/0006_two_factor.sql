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
