# DYBYSTA — Demo Day Q&A prep

Answers use only facts we can prove. Replace every **[FILL]** with real numbers from `data_queries.md` (Supabase) and Vercel Analytics **before** rehearsing.
Rule: if you don't know, say "we don't know yet; here's how we'd find out". Never guess a number on stage.

---

## 1. The LIVE item (required). Rehearse it 3 times

**Option A — change an assumption in the financial model (recommended, no internet needed)**

1. Open `DYBYSTA_Financial_Model.xlsx` → sheet **Inputs**.
2. Say: "Our break-even at scale is about 23 paying customers. Let's see what happens if we cut the price in half."
3. Change **Price (B5) 1990 → 990**.
4. Open the **Break-even** sheet. At 5% conversion it now shows **never**.
5. Explain: "At 990 ₸ we keep about 950 after tax. The AI costs about 423 per Premium user, plus the AI used by the ~19 free users each paying customer brings, about 536. That's more than we earn, so every new customer *loses* money. That's why we don't compete on price: we compete on voice + auto-organizing."
6. Change it back to 1990. Optionally show **commands/day 10 → 20**: break-even rises from 23 to 41 customers, so heavy users are our main cost risk. That is why the Free plan has a 60-action limit.

**Option B — open a sale from the Evidence folder**
Open **Sales log**, pick row #[FILL], and walk through it: who they are, how they found us, what they said, date, amount, and the matching row on `/admin` (payment request approved).

---

## 2. Sample questions and our answers

**Who exactly is your customer, and how do you know?**
University students in Almaty, starting with Narxoz. We know from [FILL] interviews: [FILL — most common pain, in their words]. [FILL] of our [FILL] sign-ups are students (if you know).

**How many paying customers? Would strangers pay without knowing you?**
[FILL] paying, [FILL] ₸ total. [FILL] of them are not friends or classmates, e.g. [FILL source]. If all are friends, say so honestly: "All our sales so far are from our network; our next test is strangers via [channel]."

**Where did you lose the most people?**
Between [FILL stage] and [FILL stage] (Q1 funnel). Reason: [FILL — their words]. What we changed: [FILL].

**What was your biggest pivot?**
Pick one with evidence. Candidates with real dates:
- 26 Nov: users had to approve every AI item → everything now saves automatically, with Undo.
- 26 Nov: the interface looked cluttered → simple beige design with one big microphone.
- Free AI model retired → switched to OpenAI (14 Dec) with a hard $10/month limit.
- 7 Dec: yearly plan removed, free limit 30 → 60, Kaspi details sent privately.

**Why 1 990 ₸?**
Below one coffee + snack a week, and below Notion/ChatGPT subscriptions. At this price each customer leaves ~1 487 ₸ (75%). At 990 ₸ we never break even (live item). [FILL: did anyone say it's too expensive?]

**What does it cost you to serve one customer?**
AI ≈ $0.003 per voice command (OpenAI gpt-4o-mini + mini-transcribe, official prices). At 10 commands/day that is ≈ 423 ₸/month. Hosting today: 0 ₸ (Vercel and Supabase free tiers). Tax 4% as self-employed.

**What's your CAC?**
Marketing cash spent ÷ new paying customers = [FILL] ÷ [FILL] = [FILL] ₸. So far it is organic (≈0 cash), but our time is the real cost. Honest line: "Paid CAC is not tested yet."

**When do you break even?**
Today we have no fixed costs, so we are profitable from customer #1. At scale (paid hosting ≈ $45 ≈ 21 150 ₸/month) we need 15 customers, or 23 if we also pay for free users' AI at 5% conversion.

**What if OpenAI gets more expensive or your credit runs out?**
There is a hard $10/month limit, so a surprise bill is impossible. When the credit runs out, the app automatically switches to "Simplified mode" (offline parser + browser voice) and keeps working. We can also switch back to the free Groq provider in 2 minutes (settings only).

**Isn't this just ChatGPT / Google Keep / Notion?**
Those need you to type, choose a place, and organize. DYBYSTA: one tap, speak Russian + English mixed, and it's saved as a task/reminder/note in the right folder with no extra steps. [FILL: a user quote comparing us.]

**How do you accept payment without a company?**
Kaspi transfer. The customer submits a request in the app, we send the Kaspi details privately, and we approve it on our Admin page after we see it in Kaspi history. Next: register as self-employed, then card payments (CloudPayments/Kaspi Pay) once allowed.

**Is user data safe?**
Accounts on Supabase with row-level security (each user sees only their data), optional two-factor login, and we never sell data. We don't use OpenAI's data-sharing program.

**What's your market?**
TAM 19.7 M internet users in Kazakhstan (DataReportal 2027, provisional). SAM 678 100 university students (stat.gov.kz). SOM ≈ 4 500 Narxoz students; target 2% = 90 customers ≈ 179 000 ₸/month (assumption).

**What will you do in the next 3 months?**
Telegram bot (reminders when the browser is closed), promo/referral + 7-day trial, self-employed registration. Goal: [FILL] paying by [FILL].

**How did you use AI, and how did you check it?**
Claude (Anthropic) wrote and debugged the code and drafted the deck/model structure; GPT-4o-mini runs inside the product. Checks: automated tests (type check, lint, build, browser tests), testing on the live site, every number traced to Supabase/Vercel/Sales log. All business decisions and interviews are ours.

---

## 3. Facts vs assumptions (cheat sheet)

| Number | Type | Source |
|---|---|---|
| 1 990 ₸/month, 60 free actions | Fact | live product /pricing |
| 678 100 students | Fact | stat.gov.kz, 2025–26 |
| 19.7 M internet users | Fact (provisional) | DataReportal Digital 2027 |
| OpenAI prices | Fact | developers.openai.com pricing |
| 10 commands/day, 20 free actions/user | Assumption → replace with Q4 data | Supabase `ai_usage` |
| 5% conversion | Assumption → replace with real paid ÷ sign-ups | Q1 |
| 4% tax | Assumption (self-employed regime) | not yet registered |
| $45/month hosting at scale | Assumption | Vercel Pro $20 + Supabase Pro $25 |
| Narxoz ≈ 4 500 students | Estimate | UniPage / Wikipedia / THE |
