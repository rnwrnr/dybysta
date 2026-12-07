# Going live with DYBYSTA (about 30–60 minutes)

## 1. Get an OpenAI API key (needed for voice commands + mixed-language voice) — 5 min
1. Go to https://platform.openai.com → sign up → **Billing** → add a card and $10–20 of credit.
2. **API keys** → **Create new secret key** → copy it (starts with `sk-`). Keep it secret.
   Without a key the app still works, but uses the simple offline parser ("Simulated AI").

## 2. (Recommended) Create a Supabase project for real accounts — 10 min
Skip this for a pure demo: without Supabase every visitor gets a private demo stored in their own browser.
1. https://supabase.com → **New project** (region: Frankfurt is closest to Kazakhstan).
2. **SQL Editor** → **New query** → paste the whole contents of `supabase/setup.sql` → **Run**. (It is the three migrations combined.)
3. **Project Settings → API**: copy the **Project URL** and the **anon public** key.
4. **Authentication → URL Configuration**: set **Site URL** to your live URL (from step 3) and add `https://YOUR-DOMAIN/auth/callback` to **Redirect URLs**.
   Also add `https://YOUR-DOMAIN/**` to **Redirect URLs** so password-reset links work.
   For a quick launch you can turn off "Confirm email" in **Authentication → Providers → Email** so people can sign in immediately.

## 3. Deploy on Vercel — 10 min
1. https://vercel.com → sign in with GitHub → **Add New → Project** → import `rnwrnr/dybysta`.
2. Before clicking Deploy, open **Environment Variables** and add:
   | Name | Value |
   | --- | --- |
   | `OPENAI_API_KEY` | your `sk-...` key |
   | `NEXT_PUBLIC_SUPABASE_URL` | from Supabase (optional) |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | from Supabase (optional) |
3. Click **Deploy**. In ~2 minutes you get a URL like `https://dybysta.vercel.app`.
4. (Optional) **Settings → Domains** → add your own domain (e.g. `dybysta.kz`) and follow the DNS instructions.
5. Every `git push` to `main` redeploys automatically.

## 4. Check before the presentation
- Open the site on a phone and a laptop. The microphone only works on **HTTPS** (Vercel gives you that) and in Chrome, Edge or Safari.
- Allow the microphone, say: "Завтра в 3 позвонить профессору, и создай категорию Entertainment".
- Open a note → **Change by voice** → "add: …".
- Switch EN / RU in the sidebar.

## 5. Turn on Premium subscriptions
1. Supabase → **SQL Editor** → **New query** → paste `supabase/migrations/0005_subscriptions.sql` → **Run** ("Success").
2. Make yourself an admin (replace the email with your account's email) → **Run**:
   `insert into public.app_admins (email) values ('you@example.com');`
3. Reload the site: **Admin** appears in the sidebar. Fill in **Kaspi phone number** and **Recipient name**, then **Save**.
4. Customers: **Premium** → **Get Premium** → transfer via Kaspi → **I've paid**. You: **Admin** → check Kaspi → **Approve**.
5. Free Premium (teacher, testers): **Admin** → **Give Premium for free** → their email → 2 months (covers the course until the end of January).

## 6. Two-factor protection (optional for users, recommended for admins)
1. Run `supabase/migrations/0006_two_factor.sql` in **SQL Editor** (once).
2. Check **Supabase → Authentication → Multi-Factor** (or **Sign In / Providers → Multi-Factor**): "TOTP / Authenticator app" must be enabled (it is by default).
3. Users turn it on in **Settings → Security**.
4. **Someone lost their phone?** Run this (with their email) to remove their 2FA so they can sign in with just the password:
   `delete from auth.mfa_factors where user_id = (select id from auth.users where email = 'their@email.com');`

## 7. Help & contact page
1. Run `supabase/migrations/0007_support.sql` in **SQL Editor** (once).
2. **Admin** → «Реквизиты, цены и контакты»: add your contact email (and Telegram/WhatsApp/Instagram if you like) → Save.
3. Messages from the page appear on **Admin** → «Обращения».

## 8. Accepting customers today
- **Sign-ups**: with Supabase configured, anyone can create an account on the live site.
- **Payments**: the app has no built-in payments yet. For launch day, the simplest option in Kazakhstan is a Kaspi QR / Kaspi Pay link or a Google Form for preorders, then giving access manually. Proper subscriptions (Kaspi Pay / CloudPayments / Stripe) can be added next.
- **Costs**: OpenAI usage for a typical user is a few cents per day. Set a monthly spending limit in OpenAI → Billing → Limits.

## Known limits
- Reminder notifications appear while the site is open in a tab (it can be in the background). Notifications when the browser is closed would need push notifications — a next step.
- The offline mode (no OpenAI key) understands only simple commands and one language at a time.
