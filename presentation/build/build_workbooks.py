"""Builds the DYBYSTA financial model and evidence-folder workbooks.

Run:  python3 presentation/build/build_workbooks.py
Every input is labeled Fact / Assumption / Estimate / FILL with a source, as the
Demo Day rules require. FILL cells (orange) must be replaced with real numbers.
"""
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.worksheet.datavalidation import DataValidation

OUT = Path(__file__).resolve().parents[1]
BROWN = "6B5233"
HEAD = PatternFill("solid", fgColor="E8DAC2")
FILL = PatternFill("solid", fgColor="FDE2B8")  # must be filled with real data
FACT = PatternFill("solid", fgColor="E3F1E6")
ASSUME = PatternFill("solid", fgColor="EEF0F7")
OUTCELL = PatternFill("solid", fgColor="F6F0E6")
THIN = Side(style="thin", color="D9CBB5")
BOX = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
WRAP = Alignment(wrap_text=True, vertical="top")
TYPE_FILL = {"Fact": FACT, "Fact (provisional)": FACT, "Assumption": ASSUME, "Estimate": ASSUME, "FILL": FILL}


def header(ws, row, values, widths=None):
    for i, v in enumerate(values, start=1):
        c = ws.cell(row=row, column=i, value=v)
        c.font = Font(bold=True, color=BROWN)
        c.fill = HEAD
        c.border = BOX
        c.alignment = WRAP
    if widths:
        for i, w in enumerate(widths, start=1):
            ws.column_dimensions[chr(64 + i)].width = w


def title(ws, text, sub=None):
    ws["A1"] = text
    ws["A1"].font = Font(bold=True, size=15, color=BROWN)
    if sub:
        ws["A2"] = sub
        ws["A2"].font = Font(italic=True, size=10, color="74685C")


# ---------------------------------------------------------------------------
# Financial model
# ---------------------------------------------------------------------------
wb = Workbook()
ws = wb.active
ws.title = "Inputs"
title(ws, "DYBYSTA — financial model inputs",
      "Change any value in column B and every sheet updates. Orange = replace with your real number (FILL). Green = fact. Blue = assumption/estimate.")
header(ws, 4, ["Input", "Value", "Unit", "Type", "Source / how to check"], [44, 14, 18, 18, 90])

INPUTS = [
    # key, label, value, unit, type, source, number format
    ("price", "Premium price per month", 1990, "₸ / month", "Fact", "DYBYSTA → Премиум page (/pricing). Admin → «Реквизиты, цены и контакты».", "#,##0"),
    ("tax", "Tax: self-employed regime (social payments)", 0.04, "% of revenue", "Assumption", "2026 self-employed (самозанятый) regime: 4% of income (newtimes.kz, finance.kz). Verify with the tax office (КГД).", "0%"),
    ("fee", "Payment fee (Kaspi transfer to a personal account)", 0.0, "% of revenue", "Assumption", "Personal Kaspi transfers: no merchant fee. Change if you move to Kaspi Pay / CloudPayments.", "0.0%"),
    ("fx", "Exchange rate", 470, "₸ per $1", "Assumption", "Approximate rate, late 2026. Check nationalbank.kz on the day.", "#,##0"),
    ("ai_cmd", "AI cost per voice command", 0.003, "$ / command", "Estimate", "OpenAI price list: gpt-4o-mini $0.15 in / $0.60 out per 1M tokens + gpt-4o-mini-transcribe $0.003/min. ≈5k tokens + ≈10 s audio per command, rounded up. Check OpenAI → Usage ÷ AI actions.", "0.0000"),
    ("cmds_day", "Commands per Premium user per day", 10, "commands / day", "FILL", "Assumption until replaced: real average = AI actions of Premium users ÷ days (data_queries.md, Q4).", "0"),
    ("free_actions", "AI actions per Free user per month (average)", 20, "actions / month", "FILL", "Assumption until replaced: real average from ai_usage (data_queries.md, Q4). Free limit is 60 (Fact).", "0"),
    ("free_limit", "Free plan limit", 60, "actions / month", "Fact", "Admin → «Бесплатных ИИ-действий в месяц».", "0"),
    ("conv", "Free → paid conversion", 0.05, "% of sign-ups", "FILL", "Assumption until replaced: paying customers ÷ sign-ups (data_queries.md, Q1).", "0.0%"),
    ("fixed_now", "Fixed costs today", 0, "$ / month", "Fact", "Vercel Hobby $0 + Supabase Free $0. OpenAI is prepaid usage ($10, auto-reload off) — counted per command above.", "#,##0"),
    ("fixed_scale", "Fixed costs when used commercially at scale", 45, "$ / month", "Assumption", "Vercel Pro ≈$20 (required for commercial use) + Supabase Pro ≈$25 (third-party pricing guides; verify on vercel.com / supabase.com).", "#,##0"),
    ("mkt_cash", "Marketing cash spent (period)", 0, "₸", "FILL", "Receipts: ads, printing, promo. 0 if only organic posts.", "#,##0"),
    ("new_paid", "New paying customers (same period)", 1, "customers", "FILL", "Sales log (Evidence folder) / Admin → История оплат.", "0"),
    ("team_hours", "Team hours spent on selling (same period)", 0, "hours", "FILL", "Your tracker. Used only if you value team time below.", "0"),
    ("hour_value", "Value of 1 team hour", 0, "₸ / hour", "Assumption", "0 = cash-only CAC. Set e.g. 1,500 ₸ to include time cost.", "#,##0"),
    ("months_stay", "Months a customer stays", 2, "months", "Assumption", "Student project runs until about the end of January 2027 → short horizon. Replace with real renewals.", "0"),
    ("tam_people", "Internet users in Kazakhstan (TAM)", 19_700_000, "people", "Fact (provisional)", "DataReportal Digital 2027: Kazakhstan (end of 2026, 93.4% penetration).", "#,##0"),
    ("sam_people", "University students in Kazakhstan (SAM)", 678_100, "people", "Fact", "Bureau of National Statistics (stat.gov.kz), start of 2025–2026 academic year.", "#,##0"),
    ("som_people", "Narxoz University students (SOM base)", 4500, "people", "Estimate", "Public sources range 4,300–5,200 (HSE fact sheet, UniPage). Confirm with the university.", "#,##0"),
    ("som_share", "Share of SOM paying within 12 months", 0.02, "%", "Assumption", "Target, not a fact. Compare with your real conversion.", "0.0%"),
]
REF = {}
for i, (key, label, val, unit, typ, src, fmt) in enumerate(INPUTS):
    r = 5 + i
    REF[key] = f"Inputs!$B${r}"
    ws.cell(row=r, column=1, value=label).border = BOX
    c = ws.cell(row=r, column=2, value=val)
    c.number_format = fmt
    c.fill = TYPE_FILL[typ]
    c.border = BOX
    c.font = Font(bold=True)
    ws.cell(row=r, column=3, value=unit).border = BOX
    t = ws.cell(row=r, column=4, value=typ)
    t.fill = TYPE_FILL[typ]
    t.border = BOX
    s = ws.cell(row=r, column=5, value=src)
    s.alignment = WRAP
    s.border = BOX
    ws.row_dimensions[r].height = 30
ws.freeze_panes = "A5"

# --- Unit economics -----------------------------------------------------------
ue = wb.create_sheet("Unit economics")
title(ue, "Unit economics per customer per month (₸)", "All cells are formulas from the Inputs sheet — do not type here.")
header(ue, 4, ["Line", "Value", "Formula (plain words)"], [52, 16, 80])
P, TAX, FEE, FX, AIC, CMD, FREEA, CONV = (REF[k] for k in ["price", "tax", "fee", "fx", "ai_cmd", "cmds_day", "free_actions", "conv"])
UE_ROWS = [
    ("net", "Net revenue per Premium customer", f"={P}*(1-{TAX}-{FEE})", "price × (1 − tax − payment fee)", "#,##0"),
    ("ai_prem", "AI cost per Premium customer", f"={CMD}*30*{AIC}*{FX}", "commands/day × 30 × $ per command × exchange rate", "#,##0"),
    ("contrib", "Contribution per Premium customer", "=B5-B6", "net revenue − AI cost", "#,##0"),
    ("margin", "Contribution margin", "=IFERROR(B7/" + P + ",0)", "contribution ÷ price", "0%"),
    ("ai_free", "AI cost per Free user", f"={FREEA}*{AIC}*{FX}", "AI actions/month × $ per command × exchange rate", "#,##0"),
    ("free_per_paid", "Free users carried per paying customer", f"=IFERROR((1-{CONV})/{CONV},0)", "(1 − conversion) ÷ conversion", "0.0"),
    ("contrib_all", "Contribution per paying customer incl. free users' AI cost", "=B7-B9*B10", "contribution − free users carried × their AI cost", "#,##0"),
    ("cac", "CAC (customer acquisition cost)", f"=IFERROR(({REF['mkt_cash']}+{REF['team_hours']}*{REF['hour_value']})/{REF['new_paid']},0)", "(marketing cash + team hours × hour value) ÷ new paying customers", "#,##0"),
    ("payback", "CAC payback", "=IF(B11<=0,\"never\",B12/B11)", "CAC ÷ monthly contribution (months)", "0.0"),
    ("ltv", "LTV (contribution over customer lifetime)", f"=B11*{REF['months_stay']}", "contribution incl. free users × months a customer stays", "#,##0"),
    ("ltv_cac", "LTV ÷ CAC", "=IF(B12=0,\"no cash spent (organic)\",B14/B12)", "> 3 is healthy", "0.0"),
]
UE = {}
for i, (key, label, formula, words, fmt) in enumerate(UE_ROWS):
    r = 5 + i
    UE[key] = f"'Unit economics'!$B${r}"
    ue.cell(row=r, column=1, value=label).border = BOX
    c = ue.cell(row=r, column=2, value=formula)
    c.number_format = fmt
    c.fill = OUTCELL
    c.font = Font(bold=True)
    c.border = BOX
    w = ue.cell(row=r, column=3, value=words)
    w.border = BOX
    w.alignment = WRAP

# --- Break-even & sensitivity --------------------------------------------------
be = wb.create_sheet("Break-even")
title(be, "Break-even and sensitivity", "Live item: change price, conversion or commands/day on the Inputs sheet and watch these numbers.")
header(be, 4, ["Scenario", "Fixed costs (₸/month)", "Paying customers needed", "Revenue needed (₸/month)"], [46, 22, 24, 26])
for r, (label, fixed) in enumerate([("Today (free hosting tiers)", f"={REF['fixed_now']}*{FX}"),
                                    ("Commercial scale (Vercel Pro + Supabase Pro)", f"={REF['fixed_scale']}*{FX}")], start=5):
    be.cell(row=r, column=1, value=label).border = BOX
    f = be.cell(row=r, column=2, value=fixed)
    f.number_format = "#,##0"
    f.border = BOX
    n = be.cell(row=r, column=3, value=f"=IF({UE['contrib_all']}<=0,\"never\",IF(B{r}=0,0,ROUNDUP(B{r}/{UE['contrib_all']},0)))")
    n.number_format = "0"
    n.fill = OUTCELL
    n.font = Font(bold=True)
    n.border = BOX
    m = be.cell(row=r, column=4, value=f"=IF(ISNUMBER(C{r}),C{r}*{P},\"—\")")
    m.number_format = "#,##0"
    m.border = BOX
be["A8"] = "Today break-even = 0 means: with free hosting there are no fixed costs, so every paying customer is profitable from the first one."
be["A8"].font = Font(italic=True, color="74685C")


def be_formula(price, conv, cmds):
    contrib = (f"({price}*(1-{TAX}-{FEE})-{cmds}*30*{AIC}*{FX})"
               f"-((1-{conv})/{conv})*{FREEA}*{AIC}*{FX}")
    return f"=IF({contrib}<=0,\"never\",ROUNDUP($B$6/({contrib}),0))"


be["A10"] = "Sensitivity 1 — paying customers needed at commercial scale, by price (rows) and free→paid conversion (columns)"
be["A10"].font = Font(bold=True, color=BROWN)
convs = [0.02, 0.05, 0.10, 0.20]
prices = [990, 1490, 1990, 2490]
be.cell(row=11, column=1, value="Price ₸ \\ conversion").fill = HEAD
for j, cv in enumerate(convs):
    c = be.cell(row=11, column=2 + j, value=cv)
    c.number_format = "0%"
    c.fill = HEAD
    c.font = Font(bold=True)
for i, pr in enumerate(prices):
    r = 12 + i
    c = be.cell(row=r, column=1, value=pr)
    c.number_format = "#,##0"
    c.fill = HEAD
    c.font = Font(bold=True)
    for j in range(len(convs)):
        col = chr(66 + j)
        cell = be.cell(row=r, column=2 + j, value=be_formula(f"$A{r}", f"{col}$11", CMD))
        cell.border = BOX
        cell.alignment = Alignment(horizontal="center")

be["A17"] = "Sensitivity 2 — paying customers needed at commercial scale, by price (rows) and commands per Premium user per day (columns)"
be["A17"].font = Font(bold=True, color=BROWN)
cmds_list = [5, 10, 20, 30]
be.cell(row=18, column=1, value="Price ₸ \\ commands/day").fill = HEAD
for j, cm in enumerate(cmds_list):
    c = be.cell(row=18, column=2 + j, value=cm)
    c.fill = HEAD
    c.font = Font(bold=True)
for i, pr in enumerate(prices):
    r = 19 + i
    c = be.cell(row=r, column=1, value=pr)
    c.number_format = "#,##0"
    c.fill = HEAD
    c.font = Font(bold=True)
    for j in range(len(cmds_list)):
        col = chr(66 + j)
        cell = be.cell(row=r, column=2 + j, value=be_formula(f"$A{r}", CONV, f"{col}$18"))
        cell.border = BOX
        cell.alignment = Alignment(horizontal="center")
be.column_dimensions["E"].width = 14

# --- Market -------------------------------------------------------------------
mk = wb.create_sheet("Market")
title(mk, "Market size (TAM / SAM / SOM)", "People counts are sourced on the Inputs sheet; money = people × Premium price × 12.")
header(mk, 4, ["Level", "People", "Paying share", "Annual revenue potential (₸)", "Meaning"], [34, 16, 14, 28, 70])
MK = [
    ("TAM — internet users in Kazakhstan", REF["tam_people"], 1, "Theoretical ceiling: everyone online could use a Russian-language voice organizer."),
    ("SAM — university students in Kazakhstan", REF["sam_people"], 1, "Our first segment: students juggling deadlines, classes and part-time work."),
    ("SOM — Narxoz students, 12-month target", REF["som_people"], REF["som_share"], "Where we can realistically sell first (our own university)."),
]
for i, (label, people, share, meaning) in enumerate(MK):
    r = 5 + i
    mk.cell(row=r, column=1, value=label).border = BOX
    c = mk.cell(row=r, column=2, value=f"={people}")
    c.number_format = "#,##0"
    c.border = BOX
    s = mk.cell(row=r, column=3, value=f"={share}" if isinstance(share, str) else share)
    s.number_format = "0%"
    s.border = BOX
    v = mk.cell(row=r, column=4, value=f"=B{r}*C{r}*{P}*12")
    v.number_format = "#,##0"
    v.fill = OUTCELL
    v.font = Font(bold=True)
    v.border = BOX
    m = mk.cell(row=r, column=5, value=meaning)
    m.alignment = WRAP
    m.border = BOX
mk["A9"] = "SOM paying customers"
mk["B9"] = "=B7*C7"
mk["B9"].number_format = "#,##0"
mk["A10"] = "SOM monthly revenue (₸)"
mk["B10"] = f"=B9*{P}"
mk["B10"].number_format = "#,##0"

# --- Sources --------------------------------------------------------------------
src = wb.create_sheet("Sources")
title(src, "Sources")
header(src, 3, ["What", "Where"], [50, 100])
for i, (a, b) in enumerate([
    ("University students in Kazakhstan, 2025–2026", "https://stat.gov.kz/en/industries/social-statistics/stat-edu-science-inno/publications/470854/"),
    ("Internet users in Kazakhstan (DataReportal)", "https://datareportal.com/reports/digital-2027-kazakhstan"),
    ("Narxoz student count (estimates)", "https://www.unipage.net/en/31325/narxoz_university ; https://en.wikipedia.org/wiki/Narxoz_University"),
    ("OpenAI API prices", "https://developers.openai.com/api/docs/pricing"),
    ("Self-employed regime 2026 (4%)", "https://newtimes.kz/obshchestvo/224479-kak-stat-samozaniatym-v-kazakhstane-v-2026-godu-i-rabotat-po-uproshchenke"),
    ("Vercel Hobby = non-commercial only", "https://vercel.com/docs/platform/fair-use-policy"),
    ("Supabase pricing", "https://supabase.com/pricing"),
    ("DYBYSTA real usage data", "Supabase SQL Editor — queries in presentation/data_queries.md; Vercel → Analytics"),
], start=4):
    src.cell(row=i, column=1, value=a)
    src.cell(row=i, column=2, value=b)

wb.save(OUT / "DYBYSTA_Financial_Model.xlsx")

# ---------------------------------------------------------------------------
# Evidence folder workbook
# ---------------------------------------------------------------------------
ev = Workbook()
rd = ev.active
rd.title = "README"
title(rd, "DYBYSTA — evidence folder", "Share with the instructor at least 2 working days before Demo Day.")
rows = [
    "What goes where:",
    "• Sales log — every payment (one row per sale). Attach the Kaspi screenshot file name. Data: Admin → оплаты, or data_queries.md Q3.",
    "• Lost deals — people who asked for Premium / tried the app but did not pay, and why (their words).",
    "• Interviews — every customer conversation. Separate their exact words from your interpretation.",
    "• Weekly tracker — one row per week: visitors (Vercel Analytics), sign-ups, AI users, Premium requests, paid, revenue.",
    "• Pivots — what we changed and the evidence behind it (pre-filled with the real product changes; add the evidence).",
    "• Financial model — separate file DYBYSTA_Financial_Model.xlsx.",
    "",
    "Rules from the brief: every number must come from these sheets; label facts vs assumptions; be ready to open any row during Q&A.",
    "Orange cells = still to fill with real data. Never invent rows — an empty honest log beats a full fake one.",
    "Privacy: in screenshots for slides, show only first names/initials; keep emails and phone numbers out of the deck.",
]
for i, t in enumerate(rows, start=4):
    rd.cell(row=i, column=1, value=t).alignment = Alignment(wrap_text=False)
rd.column_dimensions["A"].width = 140


def sheet(name, cols, widths, n_rows=40, note=None):
    s = ev.create_sheet(name)
    if note:
        s["A1"] = note
        s["A1"].font = Font(italic=True, color="74685C")
    header(s, 2, cols, widths)
    for r in range(3, 3 + n_rows):
        for c in range(1, len(cols) + 1):
            cell = s.cell(row=r, column=c)
            cell.border = BOX
            cell.alignment = WRAP
    s.freeze_panes = "A3"
    return s


sl = sheet("Sales log",
           ["#", "Date paid", "Customer (first name / initials)", "Segment (e.g. Narxoz 2nd year)", "How they found us (channel)", "Plan", "Amount ₸",
            "Proof (Kaspi screenshot file / Admin approved)", "Their own words — why they paid (exact quote)", "Our interpretation", "Would a stranger buy without us present? Why?"],
           [5, 12, 24, 22, 22, 12, 11, 30, 44, 36, 36],
           note="One row per real payment. Customer words in quotes; interpretation in its own column.")
dv = DataValidation(type="list", formula1='"Premium 1 month,Free Premium (gift)"', allow_blank=True)
sl.add_data_validation(dv)
dv.add("F3:F42")
sl["A44"] = "Total revenue (₸)"
sl["G44"] = "=SUM(G3:G42)"
sl["A45"] = "Paying customers"
sl["G45"] = "=COUNTIF(G3:G42,\">0\")"
for c in ("A44", "A45"):
    sl[c].font = Font(bold=True)

sheet("Lost deals",
      ["#", "Date", "Person (initials)", "Stage where we lost them (visited / signed up / used AI / asked for Premium)", "Their own words (exact quote)",
       "Our interpretation", "What we changed because of it"],
      [5, 12, 18, 34, 44, 36, 36])

sheet("Interviews",
      ["#", "Date", "Interviewee (initials, segment)", "How they manage tasks today", "Problem — their exact words", "Would they pay? Their exact words",
       "Our insight (interpretation)", "Notes / recording link"],
      [5, 12, 26, 32, 40, 34, 34, 26])

wt = sheet("Weekly tracker",
           ["Week starting (Mon)", "Visitors (Vercel Analytics)", "Sign-ups", "Users who used AI", "Premium requests", "Paid customers (new)", "Revenue ₸ (new)",
            "Sign-up rate", "Paid ÷ sign-ups", "What we did this week"],
           [16, 16, 11, 14, 14, 14, 14, 12, 12, 44], n_rows=12,
           note="Visitors: Vercel → Analytics (set dates per week). Others: data_queries.md Q2. Rates are formulas.")
import datetime as _dt

monday = _dt.date(2026, 11, 16)
for i in range(12):
    r = 3 + i
    c = wt.cell(row=r, column=1, value=monday + _dt.timedelta(weeks=i))
    c.number_format = "dd.mm.yyyy"
    for col in range(2, 8):
        wt.cell(row=r, column=col).fill = FILL
    wt.cell(row=r, column=8, value=f"=IFERROR(C{r}/B{r},\"\")").number_format = "0%"
    wt.cell(row=r, column=9, value=f"=IFERROR(F{r}/C{r},\"\")").number_format = "0%"
wt["A16"] = "Total"
wt["A16"].font = Font(bold=True)
for col in "BCDEFG":
    wt[f"{col}16"] = f"=SUM({col}3:{col}14)"
    wt[f"{col}16"].font = Font(bold=True)

pv = sheet("Pivots",
           ["Date", "Before", "After (what we changed)", "Evidence — what we saw or heard (quote / data / screenshot)", "Type of evidence", "Result after the change"],
           [12, 34, 40, 52, 18, 36], n_rows=12,
           note="Pre-filled with real product changes from the build history (GitHub commits). Add the evidence column — the jury asks 'what evidence made you change?'.")
PIVOTS = [
    ("18.11.2026", "English-only interface", "Full Russian interface (EN / RU switch)", "[FILL — who asked for Russian? quote]", "FILL", "[FILL]"),
    ("26.11.2026", "AI suggested items; user had to approve each one before saving", "Everything saves and organizes automatically; one-tap Undo",
     "[FILL — feedback that approving every item was slow]", "FILL", "[FILL]"),
    ("26.11.2026", "Purple, dense interface, small text", "Beige design, larger text, one big microphone on the home page",
     "[FILL — 'visually uncomfortable, too many elements' — who said it?]", "FILL", "[FILL]"),
    ("26.11.2026", "Free AI model (Groq llama-3.3-70b)", "Automatic fallback to working models",
     "Fact: Groq retired llama-3.3-70b-versatile on 16 Aug 2026; live app showed 'AI unavailable' (screenshot)", "Data / screenshot", "AI worked again on the live site"),
    ("07.12.2026", "Yearly plan 17,990 ₸", "Monthly only, 1,990 ₸ (≈$3.99)", "Venture runs until about end of January — a yearly plan can't be honoured", "Team decision", "[FILL]"),
    ("07.12.2026", "Free plan 30 AI actions/month", "Free plan 60 AI actions/month", "[FILL — why? e.g. users hit the limit too fast]", "FILL", "[FILL]"),
    ("07.12.2026", "Kaspi number shown publicly on the payment page", "Payment details sent privately after a request (WhatsApp/Telegram)",
     "Safety advice: don't post personal Kaspi number publicly", "Advice", "[FILL — requests received]"),
    ("07.12.2026", "No way to send feedback without an account", "Public Help & contact page with an ideas/problems form", "[FILL — why?]", "FILL",
     "[FILL — number of messages received]"),
    ("14.12.2026", "Free AI (Groq) with strict rate limits", "OpenAI gpt-4o-mini, $10 prepaid, hard limit $10/month",
     "Free tier ≈8k tokens/min — a whole class trying voice would hit it within minutes", "Data (provider limits)", "[FILL — reliability since switch]"),
]
for i, row in enumerate(PIVOTS):
    for j, v in enumerate(row):
        c = pv.cell(row=3 + i, column=1 + j, value=v)
        if isinstance(v, str) and v.startswith("[FILL") or v == "FILL":
            c.fill = FILL

ev.save(OUT / "DYBYSTA_Evidence_Folder.xlsx")
print("saved", OUT / "DYBYSTA_Financial_Model.xlsx", OUT / "DYBYSTA_Evidence_Folder.xlsx")
