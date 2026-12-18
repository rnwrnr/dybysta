# DYBYSTA — get your real numbers (for slides and the evidence folder)

Run each query in **Supabase → SQL Editor → New query → Run**. Copy the result into
`DYBYSTA_Evidence_Folder.xlsx`. Take a screenshot of each result for the evidence folder,
so you can show the source during Q&A.

**Exclude your own team / test accounts.** Put your team's emails in the list at the top of
each query (`team(email)`), otherwise your own testing inflates the numbers.

---

## Q1 — Funnel (slide 4 "Traction")

```sql
with team(email) as (values ('your-email@example.com'), ('partner@example.com')),
users as (select id, created_at from auth.users where lower(email) not in (select lower(email) from team))
select
  (select count(*) from users)                                                        as signed_up,
  (select count(distinct a.user_id) from public.ai_usage a join users u on u.id = a.user_id where a.count > 0) as used_ai,
  (select count(distinct r.user_id) from public.payment_requests r join users u on u.id = r.user_id)          as asked_for_premium,
  (select count(distinct r.user_id) from public.payment_requests r join users u on u.id = r.user_id where r.status = 'approved') as paid,
  (select coalesce(sum(r.amount), 0) from public.payment_requests r join users u on u.id = r.user_id where r.status = 'approved') as revenue_kzt;
```

**Visitors** (top of the funnel) are not in Supabase: take them from **Vercel → Analytics**,
same date range, "Visitors".

## Q2 — Weekly tracker (trend chart)

```sql
with team(email) as (values ('your-email@example.com'), ('partner@example.com')),
users as (select id, created_at from auth.users where lower(email) not in (select lower(email) from team)),
weeks as (select generate_series(date_trunc('week', timestamp '2026-11-16'), date_trunc('week', now()), interval '1 week') as week)
select
  w.week::date as week_starting,
  (select count(*) from users u where date_trunc('week', u.created_at) = w.week) as sign_ups,
  (select count(*) from public.payment_requests r join users u on u.id = r.user_id
     where date_trunc('week', r.created_at) = w.week) as premium_requests,
  (select count(*) from public.payment_requests r join users u on u.id = r.user_id
     where r.status = 'approved' and date_trunc('week', r.reviewed_at) = w.week) as paid,
  (select coalesce(sum(r.amount), 0) from public.payment_requests r join users u on u.id = r.user_id
     where r.status = 'approved' and date_trunc('week', r.reviewed_at) = w.week) as revenue_kzt
from weeks w order by 1;
```

## Q3 — Sales log (every payment request, paid and not paid)

```sql
select r.created_at::date as requested, r.reviewed_at::date as decided, r.status,
       r.amount as amount_kzt, r.payer_name, u.email
from public.payment_requests r join auth.users u on u.id = r.user_id
order by r.created_at;
```

`approved` rows → **Sales log** sheet. `rejected` / still `pending` rows → **Lost deals** sheet
(ask those people why they didn't pay — their words are great evidence).
Do not put emails or phone numbers on slides.

## Q4 — AI usage (replaces assumptions in the financial model)

```sql
with team(email) as (values ('your-email@example.com'), ('partner@example.com')),
users as (select id from auth.users where lower(email) not in (select lower(email) from team)),
prem as (select user_id from public.subscriptions where premium_until > now())
select
  a.month,
  round(avg(a.count) filter (where a.user_id not in (select user_id from prem)), 1) as avg_actions_free_user,
  round(avg(a.count) filter (where a.user_id in (select user_id from prem)), 1)     as avg_actions_premium_user,
  count(*) filter (where a.count >= (select value::int from public.app_settings where key = 'free_ai_limit')) as users_hit_free_limit,
  sum(a.count) as total_ai_actions
from public.ai_usage a join users u on u.id = a.user_id
group by a.month order by a.month;
```

- `avg_actions_premium_user ÷ days so far this month` → **Commands per Premium user per day** (model input).
- `avg_actions_free_user` → **AI actions per Free user per month**.
- `users_hit_free_limit` → evidence for the free-limit decision (30 → 60).

Cross-check the AI cost: **OpenAI → Usage** ($ spent) ÷ `total_ai_actions` = real **$ per command**.

## Q5 — What users asked for (ideas and problems from the Help page)

```sql
select created_at::date, topic, message, status
from public.support_messages
order by created_at desc;
```

These are customers' own words: use them as quotes (with first name or initials only).
