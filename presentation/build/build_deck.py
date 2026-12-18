"""Builds DYBYSTA_DemoDay.pptx (9 slides, fixed Demo Day order, speaker notes).

Run:  python3 presentation/build/build_deck.py
Orange boxes marked [FILL] need real numbers / quotes from the evidence folder.
Labels: (F) = fact with a source, (A) = assumption.
"""
from math import ceil
from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Emu, Pt

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"

BG = RGBColor(0xFB, 0xF8, 0xF3)
INK = RGBColor(0x2A, 0x24, 0x20)
MUTED = RGBColor(0x74, 0x68, 0x5C)
ACCENT = RGBColor(0xA0, 0x80, 0x4F)
ACCENT_DARK = RGBColor(0x6B, 0x52, 0x33)
SAND = RGBColor(0xF3, 0xEB, 0xDD)
CARD = RGBColor(0xFF, 0xFF, 0xFF)
FILLBG = RGBColor(0xFD, 0xE2, 0xB8)
FILLBORDER = RGBColor(0xD9, 0x8E, 0x2B)
GREEN = RGBColor(0x2F, 0x7D, 0x4F)
FONT = "Arial"

# ---- numbers from the financial model (same formulas as DYBYSTA_Financial_Model.xlsx) ----
PRICE, TAX, FX, AI_CMD, CMDS_DAY, FREE_ACT, CONV = 1990, 0.04, 470, 0.003, 10, 20, 0.05
FIXED_SCALE_USD = 45
NET = PRICE * (1 - TAX)
AI_PREM = CMDS_DAY * 30 * AI_CMD * FX
CONTRIB = NET - AI_PREM
MARGIN = CONTRIB / PRICE
FREE_COST = FREE_ACT * AI_CMD * FX
CONTRIB_ALL = CONTRIB - (1 - CONV) / CONV * FREE_COST
FIXED_SCALE = FIXED_SCALE_USD * FX
BE_PREM_ONLY = ceil(FIXED_SCALE / CONTRIB)
BE_ALL = ceil(FIXED_SCALE / CONTRIB_ALL)


def fmt(n):
    return f"{round(n):,}".replace(",", " ")


prs = Presentation()
prs.slide_width = Emu(12192000)
prs.slide_height = Emu(6858000)
W, H = prs.slide_width, prs.slide_height
BLANK = prs.slide_layouts[6]
IN = 914400


def inch(x):
    return int(x * IN)


def new_slide(notes):
    s = prs.slides.add_slide(BLANK)
    s.background.fill.solid()
    s.background.fill.fore_color.rgb = BG
    s.notes_slide.notes_text_frame.text = notes
    return s


def text(slide, x, y, w, h, content, size=20, bold=False, color=INK, align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP, italic=False):
    """content: str or list of (str, {overrides}) paragraphs."""
    tb = slide.shapes.add_textbox(inch(x), inch(y), inch(w), inch(h))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = anchor
    tf.margin_left = tf.margin_right = inch(0.05)
    paras = content if isinstance(content, list) else [(content, {})]
    for i, (t, o) in enumerate(paras):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = o.get("align", align)
        p.space_after = Pt(o.get("space", 6))
        r = p.add_run()
        r.text = t
        f = r.font
        f.name = FONT
        f.size = Pt(o.get("size", size))
        f.bold = o.get("bold", bold)
        f.italic = o.get("italic", italic)
        f.color.rgb = o.get("color", color)
    return tb


def box(slide, x, y, w, h, fill=CARD, line=RGBColor(0xEB, 0xE3, 0xD6), radius=True):
    shp = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE if radius else MSO_SHAPE.RECTANGLE, inch(x), inch(y), inch(w), inch(h))
    shp.adjustments[0] = 0.08 if radius else 0
    shp.fill.solid()
    shp.fill.fore_color.rgb = fill
    shp.line.color.rgb = line
    shp.line.width = Pt(1)
    shp.shadow.inherit = False
    shp.text_frame.text = ""
    return shp


def fill_box(slide, x, y, w, h, label, size=16):
    """Orange placeholder for real data the team must add."""
    shp = box(slide, x, y, w, h, fill=FILLBG, line=FILLBORDER)
    shp.line.dash_style = 4
    tf = shp.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    r = p.add_run()
    r.text = label
    r.font.name = FONT
    r.font.size = Pt(size)
    r.font.bold = True
    r.font.color.rgb = ACCENT_DARK
    return shp


def title(slide, t, kicker=None):
    if kicker:
        text(slide, 0.6, 0.35, 12, 0.4, kicker.upper(), size=13, bold=True, color=ACCENT)
    text(slide, 0.6, 0.65 if kicker else 0.45, 12.2, 1.0, t, size=32, bold=True)


def footer(slide, src):
    text(slide, 0.6, 7.0, 12.2, 0.4, src, size=11, color=MUTED)


def picture(slide, path, x, y, w=None, h=None):
    kw = {}
    if w:
        kw["width"] = inch(w)
    if h:
        kw["height"] = inch(h)
    return slide.shapes.add_picture(str(path), inch(x), inch(y), **kw)


# ---------------------------------------------------------------------------
# 1 — Result first
# ---------------------------------------------------------------------------
s = new_slide(
    "SPEAKER: [Member 1]. ~40 s.\n"
    "Start with the result, not the backstory:\n"
    "“In [N] weeks, [X] people signed up for DYBYSTA and [Y] paid for Premium — [Z] tenge of real revenue. "
    "DYBYSTA is a voice-first second brain: you say something once, and it is saved and organized for you.”\n"
    "Point at the live link: the product is live at dybysta.vercel.app.\n"
    "SOURCE if asked: Evidence folder → Weekly tracker (totals) and Sales log; Supabase query Q1."
)
text(s, 0.6, 0.9, 7.4, 1.2, "DYBYSTA", size=60, bold=True, color=ACCENT_DARK)
text(s, 0.6, 2.05, 7.4, 1.0, "Say it once. Your second brain remembers.", size=26, color=INK)
text(s, 0.6, 3.15, 7.2, 0.5, "RESULT SO FAR", size=13, bold=True, color=ACCENT)
fill_box(s, 0.6, 3.6, 7.2, 1.25, "[FILL] sign-ups  ·  [FILL] paying customers  ·  [FILL] ₸ revenue  ·  in [FILL] weeks", size=19)
text(s, 0.6, 5.2, 7.4, 1.4, [
    ("Live product: dybysta.vercel.app", {"size": 18, "bold": True}),
    ("Technology Entrepreneurship · Demo Day · Narxoz University", {"size": 15, "color": MUTED}),
])
picture(s, ASSETS / "app-mobile.png", 9.0, 0.45, h=6.55)

# ---------------------------------------------------------------------------
# 2 — Customer and problem
# ---------------------------------------------------------------------------
s = new_slide(
    "SPEAKER: [Member 2]. ~50 s.\n"
    "Who exactly is the first customer: [confirm segment, e.g. Narxoz students who juggle classes, deadlines and part-time work].\n"
    "Read the two quotes WORD FOR WORD from interviews — these are the customers' words, not ours.\n"
    "Then one sentence of interpretation: ideas and tasks are spread across WhatsApp, Telegram, notes and memory, so things get forgotten.\n"
    "SOURCE if asked: Evidence folder → Interviews sheet (rows #…). Market fact: stat.gov.kz."
)
title(s, "Students lose tasks between chats, notes and memory", "Customer and problem")
box(s, 0.6, 1.85, 4.3, 4.7, fill=SAND, line=SAND)
text(s, 0.85, 2.05, 3.9, 0.5, "FIRST CUSTOMER", size=13, bold=True, color=ACCENT)
text(s, 0.85, 2.5, 3.9, 1.6, "University students in Almaty — starting with Narxoz", size=24, bold=True)
fill_box(s, 0.85, 4.1, 3.8, 0.9, "[FILL] confirm / refine segment", size=15)
text(s, 0.85, 5.25, 3.9, 1.2, [("678 100", {"size": 30, "bold": True, "color": ACCENT_DARK}),
                                 ("university students in Kazakhstan (F)", {"size": 14, "color": MUTED})])
text(s, 5.3, 1.95, 7.4, 0.4, "IN THEIR OWN WORDS", size=13, bold=True, color=ACCENT)
fill_box(s, 5.3, 2.4, 7.4, 1.7, "“[FILL — exact quote from interview #…]”\n— [first name / initials, date]", size=18)
fill_box(s, 5.3, 4.3, 7.4, 1.7, "“[FILL — second exact quote]”\n— [first name / initials, date]", size=18)
text(s, 5.3, 6.15, 7.4, 0.5, "Our interpretation: important things get forgotten because they live in too many places.", size=15, italic=True, color=MUTED)
footer(s, "(F) Bureau of National Statistics, stat.gov.kz, 2025–2026 academic year.  Quotes = customers' words; grey italic = our interpretation.")

# ---------------------------------------------------------------------------
# 3 — Solution and price
# ---------------------------------------------------------------------------
s = new_slide(
    "SPEAKER: [Member 3]. ~50 s.\n"
    "Show, don't tell: “You press one button and talk — Russian and English mixed is fine. DYBYSTA turns it into a task, reminder or note, "
    "puts it in the right folder, and you can undo anything.”\n"
    "Optional 15-second live demo on a phone if Wi-Fi is good (say: “Напомни позвонить профессору завтра в 15:00”).\n"
    "Price: Free — 60 AI actions a month; Premium — 1 990 tenge a month, unlimited. Payment: Kaspi transfer, confirmed by us.\n"
    "SOURCE if asked: the live site /pricing; Admin page."
)
title(s, "Speak once — DYBYSTA saves and organizes it", "Solution and price")
picture(s, ASSETS / "app-dashboard.png", 0.6, 1.75, w=6.6)
picture(s, ASSETS / "app-result.png", 1.2, 5.55, w=5.4)
steps = [("1", "Tap the microphone and speak naturally — Russian and English, even mixed"),
         ("2", "AI saves it as a task, reminder or note and files it in the right folder"),
         ("3", "Undo anything; edit any item by voice")]
for i, (n, t) in enumerate(steps):
    y = 1.8 + i * 0.95
    circ = s.shapes.add_shape(MSO_SHAPE.OVAL, inch(7.6), inch(y), inch(0.55), inch(0.55))
    circ.fill.solid()
    circ.fill.fore_color.rgb = ACCENT
    circ.line.fill.background()
    circ.text_frame.text = n
    circ.text_frame.paragraphs[0].alignment = PP_ALIGN.CENTER
    for r in circ.text_frame.paragraphs[0].runs:
        r.font.size, r.font.bold, r.font.color.rgb, r.font.name = Pt(18), True, CARD, FONT
    text(s, 8.3, y - 0.05, 4.4, 0.9, t, size=17)
box(s, 7.6, 4.75, 2.45, 1.75)
text(s, 7.75, 4.85, 2.2, 1.6, [("Free", {"size": 15, "bold": True, "color": MUTED}), ("0 ₸", {"size": 30, "bold": True}),
                               ("60 AI actions / month", {"size": 13, "color": MUTED})])
box(s, 10.25, 4.75, 2.45, 1.75, fill=SAND, line=ACCENT)
text(s, 10.4, 4.85, 2.2, 1.6, [("Premium", {"size": 15, "bold": True, "color": ACCENT_DARK}), ("1 990 ₸", {"size": 30, "bold": True}),
                               ("≈ $3.99 / month · unlimited", {"size": 13, "color": MUTED})])
footer(s, "(F) Prices from the live product (dybysta.vercel.app → Премиум). Payment: Kaspi transfer, confirmed by the team on the Admin page.")

# ---------------------------------------------------------------------------
# 4 — Traction
# ---------------------------------------------------------------------------
s = new_slide(
    "SPEAKER: [Member 1]. ~60 s. Most important slide — be precise.\n"
    "Walk the funnel left to right with the REAL numbers: visitors → sign-ups → used AI → asked for Premium → paid → revenue.\n"
    "Explain the biggest drop: “We lost most people between ___ and ___ because ___ (their words). We changed ___.”\n"
    "Explain every sale: who, why they paid (their words), would a stranger buy without us?\n"
    "Trend: show that the weekly numbers grow (chart from Weekly tracker).\n"
    "SOURCE if asked: open Evidence folder → Weekly tracker + Sales log; Supabase Q1/Q2 screenshots; Vercel Analytics."
)
title(s, "[FILL] paying customers in [FILL] weeks", "Traction")
stages = ["Visitors", "Signed up", "Used AI", "Asked for Premium", "Paid"]
x = 0.6
for i, st in enumerate(stages):
    w = 2.3
    fill_box(s, x, 2.0, w, 1.2, "[FILL]", size=26)
    text(s, x, 3.3, w, 0.5, st, size=15, bold=True, align=PP_ALIGN.CENTER)
    if i < len(stages) - 1:
        arrow = s.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, inch(x + w + 0.03), inch(2.45), inch(0.15), inch(0.3))
        arrow.fill.solid()
        arrow.fill.fore_color.rgb = ACCENT
        arrow.line.fill.background()
    x += w + 0.21
text(s, 0.6, 3.85, 6, 0.5, "Sources: Vercel Analytics (visitors) · Supabase (all others, query Q1)", size=13, color=MUTED)
fill_box(s, 0.6, 4.4, 7.4, 2.3, "[FILL] weekly trend chart — sign-ups and paid per week\n(Evidence folder → Weekly tracker → Insert → Chart)", size=16)
box(s, 8.3, 4.4, 4.4, 2.3, fill=SAND, line=SAND)
text(s, 8.5, 4.5, 4.0, 2.2, [("Revenue", {"size": 15, "bold": True, "color": ACCENT}),
                             ("[FILL] ₸", {"size": 34, "bold": True, "color": ACCENT_DARK}),
                             ("Biggest drop: [FILL] → [FILL]", {"size": 15, "bold": True}),
                             ("because “[FILL — their words]”", {"size": 14, "italic": True, "color": MUTED})])
footer(s, "Every number here must match the Evidence folder (Weekly tracker, Sales log). Our team's own test accounts are excluded.")

# ---------------------------------------------------------------------------
# 5 — What we learned and changed
# ---------------------------------------------------------------------------
s = new_slide(
    "SPEAKER: [Member 2]. ~60 s.\n"
    "Pick the MOST important pivot and explain the evidence that made you change (quote or data). Then the others in one line each.\n"
    "Real changes from our build history: auto-save instead of approving every item (26 Nov); simpler beige design with one big microphone (26 Nov); "
    "free AI provider retired its model → switched to reliable paid AI with a hard $10 limit (Aug notice, switched 14 Dec); "
    "payment details sent privately instead of a public Kaspi number (7 Dec).\n"
    "SOURCE if asked: Evidence folder → Pivots sheet (dates match GitHub commits)."
)
title(s, "What we learned → what we changed", "Learning and pivots")
header_y = 1.85
text(s, 0.6, header_y, 5.6, 0.4, "WHAT WE SAW OR HEARD (evidence)", size=13, bold=True, color=ACCENT)
text(s, 6.9, header_y, 5.8, 0.4, "WHAT WE CHANGED", size=13, bold=True, color=ACCENT)
rows = [
    ("“[FILL — e.g. approving every item is too slow]”", "Everything saves and organizes automatically; one-tap Undo", True),
    ("“[FILL — e.g. too many elements, hard to read]”", "Simple beige design, bigger text, one big microphone", True),
    ("Free AI model was retired (16 Aug 2026) → app fell back to simple mode (F)", "Switched to OpenAI with a hard $10 / month limit", False),
    ("Posting a personal Kaspi number publicly is unsafe (advice)", "Payment details sent privately after a request", False),
]
for i, (ev_, ch, is_fill) in enumerate(rows):
    y = 2.35 + i * 1.12
    if is_fill:
        fill_box(s, 0.6, y, 5.9, 0.95, ev_, size=15)
    else:
        b = box(s, 0.6, y, 5.9, 0.95)
        text(s, 0.75, y + 0.1, 5.6, 0.8, ev_, size=15, anchor=MSO_ANCHOR.MIDDLE)
    arrow = s.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, inch(6.55), inch(y + 0.32), inch(0.3), inch(0.32))
    arrow.fill.solid()
    arrow.fill.fore_color.rgb = ACCENT
    arrow.line.fill.background()
    box(s, 6.9, y, 5.8, 0.95, fill=SAND, line=SAND)
    text(s, 7.05, y + 0.1, 5.5, 0.8, ch, size=16, bold=True, anchor=MSO_ANCHOR.MIDDLE)
footer(s, "Most important pivot: [FILL — which one and which evidence]. Dates and details: Evidence folder → Pivots.")

# ---------------------------------------------------------------------------
# 6 — Unit economics
# ---------------------------------------------------------------------------
s = new_slide(
    "SPEAKER: [Member 3]. ~60 s.\n"
    f"“Each Premium customer pays 1 990 tenge. After the 4% self-employed tax and about {fmt(AI_PREM)} tenge of AI cost, "
    f"we keep about {fmt(CONTRIB)} tenge — {MARGIN:.0%} margin.”\n"
    "“Today our hosting is on free tiers, so there are no fixed costs: we are profitable from the first customer.”\n"
    f"“When we grow and pay for hosting (about 21 000 tenge a month), we break even at {BE_PREM_ONLY} paying customers — "
    f"{BE_ALL} if we also cover free users' AI costs at 5% conversion.”\n"
    "CAC: marketing cash ÷ new paying customers — so far organic (Instagram, class), so cash CAC ≈ 0; time is the real cost.\n"
    "LIVE ITEM: open DYBYSTA_Financial_Model.xlsx → Inputs → change price to 990 → Break-even sheet shows ‘never’ at 5% conversion: "
    "AI + free-user costs eat the margin. Explain why that means we should not compete on price.\n"
    "Label clearly: (F) fact, (A) assumption."
)
title(s, f"Each customer leaves ≈{fmt(CONTRIB)} ₸ a month after costs", "Business model and unit economics")
rows = [
    ("Price per month", f"{fmt(PRICE)} ₸", "F", INK),
    ("− Tax, self-employed regime 4%", f"− {fmt(PRICE * TAX)} ₸", "A", MUTED),
    (f"− AI cost ({CMDS_DAY} voice commands/day)", f"− {fmt(AI_PREM)} ₸", "A", MUTED),
    ("= Contribution per customer", f"{fmt(CONTRIB)} ₸  ({MARGIN:.0%})", "", ACCENT_DARK),
]
box(s, 0.6, 1.85, 6.4, 3.4)
for i, (label, val, tag, color) in enumerate(rows):
    y = 2.0 + i * 0.78
    bold = i in (0, 3)
    text(s, 0.85, y, 3.9, 0.6, label + (f"  ({tag})" if tag else ""), size=18, bold=bold, color=color)
    text(s, 4.6, y, 2.2, 0.6, val, size=20, bold=True, color=color, align=PP_ALIGN.RIGHT)
cards = [
    ("CAC", "[FILL] ₸", "marketing cash ÷ new paying customers\n(organic so far → cash ≈ 0)", True),
    ("Break-even today", "1st customer", "hosting on free tiers → 0 ₸ fixed costs (F)", False),
    ("Break-even at scale", f"{BE_PREM_ONLY}–{BE_ALL} customers", f"≈{fmt(FIXED_SCALE)} ₸/month hosting (A); {BE_ALL} incl. free users' AI at 5% conversion (A)", False),
]
for i, (h, v, sub, is_fill) in enumerate(cards):
    y = 1.85 + i * 1.2
    if is_fill:
        fill_box(s, 7.3, y, 5.4, 1.05, f"{h}:  {v}", size=18)
        text(s, 7.3, y + 1.03, 5.4, 0.3, "", size=6)
    else:
        box(s, 7.3, y, 5.4, 1.05, fill=SAND, line=SAND)
        text(s, 7.45, y + 0.05, 5.1, 1.0, [(h.upper(), {"size": 12, "bold": True, "color": ACCENT}), (v, {"size": 22, "bold": True}),
                                           (sub, {"size": 11, "color": MUTED})], size=12)
box(s, 0.6, 5.45, 12.1, 1.25, fill=CARD)
text(s, 0.8, 5.5, 11.8, 1.2, [
    ("Sensitivity (live in the model)", {"size": 14, "bold": True, "color": ACCENT}),
    ("Price 990 ₸ → never breaks even at 5% conversion  ·  2 490 ₸ → 15 customers  ·  20 commands/day → 41 customers  ·  "
     "2% conversion → 201 customers", {"size": 15}),
])
footer(s, "(F) fact · (A) assumption — sources and formulas: DYBYSTA_Financial_Model.xlsx (Inputs, Unit economics, Break-even).")

# ---------------------------------------------------------------------------
# 7 — Market and go-to-market
# ---------------------------------------------------------------------------
s = new_slide(
    "SPEAKER: [Member 1]. ~40 s.\n"
    "TAM is a theoretical ceiling (everyone online in Kazakhstan). SAM = university students — 678 100 (official statistics). "
    "SOM = our own university first: about 4 500 Narxoz students; target 2% paying = 90 customers ≈ 179 000 tenge a month (assumption).\n"
    "Why start with students: same problem (deadlines, many chats), easy to reach (class, Instagram, Telegram channels), price fits a student budget.\n"
    "Go-to-market: [fill the channels that REALLY brought users — check Vercel Analytics → Referrers / UTM].\n"
    "SOURCE if asked: Financial model → Market + Sources sheets."
)
title(s, "Start with students we can reach — then grow", "Market and go-to-market")
levels = [
    ("TAM", "19.7 M", "internet users in Kazakhstan (F, provisional)", 0.6, 4.0, SAND),
    ("SAM", "678 100", "university students in Kazakhstan (F)", 4.75, 4.0, SAND),
    ("SOM", "≈ 4 500", "Narxoz students (estimate); target 2% paying = 90 customers ≈ 179 000 ₸ / month (A)", 8.9, 3.8, FILLBG),
]
for name, num, sub, x, w, color in levels:
    box(s, x, 1.85, w, 2.3, fill=color, line=ACCENT if name == "SOM" else color)
    text(s, x + 0.2, 1.95, w - 0.4, 2.2, [(name, {"size": 14, "bold": True, "color": ACCENT}), (num, {"size": 34, "bold": True}),
                                          (sub, {"size": 13, "color": MUTED})])
text(s, 0.6, 4.4, 12, 0.4, "HOW WE REACH THEM", size=13, bold=True, color=ACCENT)
fill_box(s, 0.6, 4.85, 12.1, 1.75, "[FILL] the channels that really brought users (Vercel Analytics → Referrers / UTM): e.g. Instagram stories, class demo, "
                                   "Telegram student chats — with numbers per channel", size=16)
footer(s, "(F) DataReportal Digital 2027: Kazakhstan; stat.gov.kz 2025–2026. (A) Narxoz size from public estimates (4 300–5 200); 2% share is a target.")

# ---------------------------------------------------------------------------
# 8 — Next 3 months and what we need
# ---------------------------------------------------------------------------
s = new_slide(
    "SPEAKER: [Member 2]. ~40 s.\n"
    "Three priorities, each tied to evidence: (1) reminders currently only appear while the site is open — users need them in Telegram; "
    "(2) growth: promo codes and invite-a-friend; (3) legal, automatic payments: register as self-employed, then card payments.\n"
    "Goal for the period: [FILL — e.g. 30 paying customers by March], and the ask: what we need from the jury / Technopark mentors."
)
title(s, "Next 3 months", "Plan and what we need")
plan = [
    ("January", "Telegram bot: reminders even when the browser is closed; send a voice message to save a task"),
    ("February", "Growth: promo codes, “invite a friend”, 7-day Premium trial — measure conversion"),
    ("March", "Register as self-employed → legal income; prepare automatic card payments"),
]
for i, (m, t) in enumerate(plan):
    y = 1.85 + i * 1.2
    box(s, 0.6, y, 7.3, 1.05)
    text(s, 0.8, y + 0.08, 1.8, 0.9, m, size=17, bold=True, color=ACCENT_DARK, anchor=MSO_ANCHOR.MIDDLE)
    text(s, 2.6, y + 0.08, 5.2, 0.9, t, size=16, anchor=MSO_ANCHOR.MIDDLE)
fill_box(s, 0.6, 5.55, 7.3, 1.05, "Goal: [FILL] paying customers by [FILL date]", size=18)
box(s, 8.2, 1.85, 4.5, 4.75, fill=SAND, line=SAND)
text(s, 8.4, 1.95, 4.1, 4.6, [
    ("WHAT WE NEED", {"size": 13, "bold": True, "color": ACCENT}),
    ("• 50 student testers from the Technopark / Narxoz network", {"size": 16}),
    ("• An intro to Kaspi Pay or CloudPayments", {"size": 16}),
    ("• Mentor feedback on pricing", {"size": 16}),
    ("• [FILL — your own ask]", {"size": 16, "bold": True, "color": ACCENT_DARK}),
])

# ---------------------------------------------------------------------------
# 9 — Team + AI disclosure
# ---------------------------------------------------------------------------
s = new_slide(
    "SPEAKER: everyone, ~10 s each — introduce yourself and what YOU did (sales, interviews, product, finance).\n"
    "Then read the AI disclosure line honestly. Be ready to say how you checked AI output: automated tests, testing on the live site, "
    "every number traced to the evidence folder.\n"
    "Close: “DYBYSTA — say it once, it remembers. Thank you — we're happy to open any part of our evidence.”"
)
title(s, "Team", "Who we are")
for i in range(3):
    x = 0.6 + i * 4.1
    box(s, x, 1.85, 3.8, 3.2)
    circ = s.shapes.add_shape(MSO_SHAPE.OVAL, inch(x + 1.4), inch(2.05), inch(1.0), inch(1.0))
    circ.fill.solid()
    circ.fill.fore_color.rgb = SAND
    circ.line.fill.background()
    fill_box(s, x + 0.25, 3.25, 3.3, 0.6, "[FILL] Name", size=17)
    fill_box(s, x + 0.25, 4.0, 3.3, 0.85, "[FILL] Role — what they did\n(sales / interviews / product / finance)", size=12)
text(s, 0.6, 5.15, 12, 0.4, "Delete a card if your team has fewer members.", size=11, italic=True, color=MUTED)
box(s, 0.6, 5.6, 12.1, 1.15, fill=SAND, line=SAND)
text(s, 0.8, 5.65, 11.7, 1.1, [
    ("AI disclosure", {"size": 13, "bold": True, "color": ACCENT}),
    ("We used Claude (Anthropic) to write and debug the app's code and to draft this deck and financial model structure; OpenAI GPT-4o-mini "
     "runs inside DYBYSTA. We checked AI output with automated tests, testing on the live site, and by tracing every number to our evidence folder. "
     "[FILL — any other AI use]", {"size": 13}),
])

prs.save(ROOT / "DYBYSTA_DemoDay.pptx")
print("saved", ROOT / "DYBYSTA_DemoDay.pptx",
      f"contrib={CONTRIB:.1f} margin={MARGIN:.3f} be_prem={BE_PREM_ONLY} be_all={BE_ALL}")
