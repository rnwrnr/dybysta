"use client";
import * as React from "react";
import { Check, Crown, Loader2, RefreshCw, ShieldAlert, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatTenge, usePlan } from "@/components/app/plan";
import { PageHeader } from "@/components/items/meta";
import { formatDateTime } from "@/lib/dates";
import { useT } from "@/lib/i18n/provider";
import { isSupabaseConfigured } from "@/lib/config";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

interface Stats {
  total_users: number;
  new_users_7d: number;
  active_users_7d: number;
  premium_users: number;
  pending_payments: number;
  revenue_month: number;
  revenue_total: number;
  ai_actions_month: number;
  new_messages?: number;
}
interface SupportRow {
  id: string;
  created_at: string;
  name: string | null;
  email: string | null;
  account_email: string | null;
  topic: "problem" | "idea" | "payment" | "other";
  message: string;
  page: string | null;
  user_agent: string | null;
  status: "new" | "done";
}
const TOPIC_LABEL: Record<SupportRow["topic"], string> = { problem: "Something doesn't work", idea: "Idea or suggestion", payment: "Payment / Premium", other: "Other" };

/** Short device description from the browser's user agent. */
function device(ua: string | null) {
  if (!ua) return "";
  const os = /iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : "";
  const br = /Edg\//.test(ua) ? "Edge" : /YaBrowser/.test(ua) ? "Yandex" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : /Firefox/.test(ua) ? "Firefox" : "";
  return [os, br].filter(Boolean).join(" · ");
}
interface PaymentRow {
  id: string;
  email: string;
  full_name: string | null;
  plan: "month" | "year";
  amount: number;
  payer_name: string | null;
  payer_phone: string | null;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  premium_until: string | null;
}

/** Link to message a customer privately: WhatsApp for phone numbers, Telegram for @usernames. */
function chatLink(contact: string | null, text: string): { href: string; label: string } | null {
  const c = (contact ?? "").trim();
  if (!c) return null;
  const tg = c.match(/^@?([a-zA-Z][\w]{4,31})$/) ?? c.match(/t\.me\/([\w]+)/);
  if (tg) return { href: `https://t.me/${tg[1]}`, label: "Telegram" };
  const digits = c.replace(/\D/g, "");
  if (digits.length >= 10) {
    const num = digits.length === 11 && digits.startsWith("8") ? `7${digits.slice(1)}` : digits;
    return { href: `https://wa.me/${num}?text=${encodeURIComponent(text)}`, label: "WhatsApp" };
  }
  return null;
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl border bg-card px-4 py-3">
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      <p className="text-[13.5px] text-muted-foreground">{label}</p>
    </div>
  );
}

export default function AdminPage() {
  const { plan, refresh: refreshPlan } = usePlan();
  const { t } = useT();
  // Demo mode has no Supabase (and no admins), so only connect when it's configured.
  const sb = React.useMemo(() => (isSupabaseConfigured ? getSupabaseBrowser() : null), []);
  const [stats, setStats] = React.useState<Stats | null>(null);
  const [rows, setRows] = React.useState<PaymentRow[]>([]);
  const [messages, setMessages] = React.useState<SupportRow[]>([]);
  const [showDone, setShowDone] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [grantEmail, setGrantEmail] = React.useState("");
  const [grantDays, setGrantDays] = React.useState("60");
  const [settings, setSettings] = React.useState({ kaspi_phone: "", kaspi_name: "", kaspi_link: "", price_month: "", free_ai_limit: "", support_email: "", telegram: "", whatsapp: "", instagram: "" });

  const load = React.useCallback(async () => {
    if (!sb) return;
    setLoading(true);
    const [s, r, m, c] = await Promise.all([sb.rpc("admin_stats"), sb.rpc("admin_payment_requests"), sb.rpc("admin_support_messages"), sb.rpc("public_contacts")]);
    if (s.error) toast.error(s.error.message);
    else setStats(s.data as Stats);
    if (!r.error) setRows((r.data ?? []) as PaymentRow[]);
    if (!m.error) setMessages((m.data ?? []) as SupportRow[]);
    if (!c.error && c.data) setSettings((st) => ({ ...st, ...(c.data as Record<string, string>) }));
    setLoading(false);
  }, [sb]);

  React.useEffect(() => {
    if (plan?.is_admin) load();
  }, [plan?.is_admin, load]);

  React.useEffect(() => {
    if (plan)
      setSettings((st) => ({
        ...st,
        kaspi_phone: plan.kaspi_phone,
        kaspi_name: plan.kaspi_name,
        kaspi_link: plan.kaspi_link,
        price_month: String(plan.price_month),
        free_ai_limit: String(plan.limit),
      }));
  }, [plan]);

  if (!plan)
    return (
      <div className="flex h-[50vh] items-center justify-center text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
      </div>
    );
  if (!plan.is_admin || !sb)
    return (
      <div className="mx-auto mt-20 max-w-md rounded-2xl border bg-card p-6 text-center">
        <ShieldAlert className="mx-auto size-8 text-muted-foreground" />
        <p className="mt-3 font-medium">{t("This page is for admins only.")}</p>
      </div>
    );

  const review = async (id: string, approve: boolean) => {
    setBusyId(id);
    const { error } = await sb.rpc("admin_review_payment", { p_id: id, p_approve: approve });
    setBusyId(null);
    if (error) return toast.error(error.message);
    toast.success(approve ? t("Premium activated") : t("Request rejected"));
    load();
  };

  const grant = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data, error } = await sb.rpc("admin_grant_premium", { p_email: grantEmail, p_days: Number(grantDays) });
    if (error) return toast.error(/no account/i.test(error.message) ? t("No account with this email.") : error.message);
    const until = (data as { premium_until: string | null })?.premium_until;
    toast.success(until ? t("Premium until {date}", { date: formatDateTime(until) }) : t("Premium removed"));
    setGrantEmail("");
    load();
    refreshPlan();
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await sb.rpc("admin_update_settings", { p_settings: settings });
    if (error) return toast.error(error.message);
    toast.success(t("Settings saved"));
    refreshPlan();
  };

  const pending = rows.filter((r) => r.status === "pending");
  const reviewed = rows.filter((r) => r.status !== "pending").slice(0, 30);

  return (
    <div className="mx-auto grid max-w-5xl gap-6">
      <PageHeader
        title={t("Admin")}
        description={t("Users, payments and Premium — visible only to admins.")}
        actions={
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={loading ? "animate-spin" : ""} /> {t("Refresh")}
          </Button>
        }
      />

      {stats && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label={t("Total users")} value={stats.total_users} />
          <Stat label={t("New in 7 days")} value={stats.new_users_7d} />
          <Stat label={t("Active in 7 days")} value={stats.active_users_7d} />
          <Stat label={t("Premium users")} value={stats.premium_users} />
          <Stat label={t("Revenue this month")} value={formatTenge(stats.revenue_month)} />
          <Stat label={t("Revenue total")} value={formatTenge(stats.revenue_total)} />
          <Stat label={t("AI actions this month")} value={stats.ai_actions_month} />
          <Stat label={t("Waiting for confirmation")} value={stats.pending_payments} />
          {stats.new_messages !== undefined && <Stat label={t("New messages")} value={stats.new_messages} />}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-[17px]">{t("Payments to confirm")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2">
          {pending.length === 0 && <p className="py-4 text-[15px] text-muted-foreground">{t("No payments waiting.")}</p>}
          {pending.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-background px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {formatTenge(r.amount)} · {r.plan === "year" ? t("1 year") : t("1 month")}
                </p>
                <p className="text-[14px] text-muted-foreground">
                  {t("Name")}: <span className="text-foreground">{r.payer_name || "—"}</span>
                  {r.payer_phone ? ` · ${t("Contact")}: ${r.payer_phone}` : ""} · {t("Account")}: {r.email}
                </p>
                <p className="text-[13px] text-muted-foreground">{formatDateTime(r.created_at)}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {(() => {
                  const link = chatLink(r.payer_phone, t("Hello! This is DYBYSTA. Payment for Premium ({amount}) — Kaspi details: ", { amount: formatTenge(r.amount) }));
                  return link ? (
                    <Button asChild size="sm" variant="outline">
                      <a href={link.href} target="_blank" rel="noopener noreferrer">
                        {t("Write on {app}", { app: link.label })}
                      </a>
                    </Button>
                  ) : null;
                })()}
                <Button size="sm" variant="outline" disabled={busyId === r.id} onClick={() => review(r.id, false)}>
                  <X /> {t("Reject")}
                </Button>
                <Button size="sm" disabled={busyId === r.id} onClick={() => review(r.id, true)}>
                  <Check /> {t("Approve")}
                </Button>
              </div>
            </div>
          ))}
          <p className="text-[13px] text-muted-foreground">{t("Send the person your Kaspi details privately (button «Write on WhatsApp/Telegram»). When the money appears in your Kaspi history, press «Approve» — Premium is extended by 30 days.")}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-[17px]">{t("Messages")}</CardTitle>
          <Button variant="ghost" size="xs" onClick={() => setShowDone((v) => !v)}>
            {showDone ? t("Show only new") : t("Show all")}
          </Button>
        </CardHeader>
        <CardContent className="grid gap-2">
          {messages.filter((m) => showDone || m.status === "new").length === 0 && <p className="py-4 text-[15px] text-muted-foreground">{t("No new messages.")}</p>}
          {messages
            .filter((m) => showDone || m.status === "new")
            .map((m) => (
              <div key={m.id} className={cn("grid gap-1.5 rounded-xl border px-4 py-3", m.status === "done" ? "bg-muted/40 opacity-70" : "bg-background")}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-md bg-accent px-2 py-0.5 text-[13px] font-medium text-accent-foreground">{t(TOPIC_LABEL[m.topic])}</span>
                  <span className="text-[13px] text-muted-foreground">{formatDateTime(m.created_at)}</span>
                </div>
                <p className="text-[15.5px] whitespace-pre-wrap">{m.message}</p>
                <p className="text-[13.5px] text-muted-foreground">
                  {[m.name, m.email ? `✉ ${m.email}` : null, m.account_email ? `${t("Account")}: ${m.account_email}` : !m.email ? t("Anonymous visitor") : null, m.page ? `${t("Page")}: ${m.page}` : null, device(m.user_agent)]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <div className="flex gap-2">
                  {(m.email || m.account_email) && (
                    <Button asChild size="xs" variant="outline">
                      <a href={`mailto:${m.email || m.account_email}?subject=${encodeURIComponent("DYBYSTA")}`}>{t("Reply by email")}</a>
                    </Button>
                  )}
                  <Button
                    size="xs"
                    variant={m.status === "new" ? "default" : "outline"}
                    onClick={async () => {
                      const { error } = await sb.rpc("admin_set_support_status", { p_id: m.id, p_status: m.status === "new" ? "done" : "new" });
                      if (error) return toast.error(error.message);
                      load();
                    }}
                  >
                    {m.status === "new" ? t("Mark as solved") : t("Mark as new")}
                  </Button>
                </div>
              </div>
            ))}
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-[17px]">
              <Crown className="size-4 text-sand-700" /> {t("Give Premium for free")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={grant} className="grid gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="g-email">{t("Account email")}</Label>
                <Input id="g-email" type="email" required value={grantEmail} onChange={(e) => setGrantEmail(e.target.value)} placeholder="teacher@narxoz.kz" />
              </div>
              <div className="grid gap-1.5">
                <Label>{t("For how long")}</Label>
                <Select value={grantDays} onValueChange={setGrantDays}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="30">{t("1 month")}</SelectItem>
                    <SelectItem value="60">{t("2 months")}</SelectItem>
                    <SelectItem value="90">{t("3 months")}</SelectItem>
                    <SelectItem value="0">{t("Remove Premium")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit">{t("Save")}</Button>
              <p className="text-[13px] text-muted-foreground">{t("The person must have created an account first.")}</p>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-[17px]">{t("Payment details, prices and contacts")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveSettings} className="grid gap-3">
              {(
                [
                  ["kaspi_phone", "Kaspi phone number", "+7 7__ ___ __ __"],
                  ["kaspi_name", "Recipient name (as in Kaspi)", "Sezim S."],
                  ["kaspi_link", "Kaspi payment link (optional)", "https://pay.kaspi.kz/..."],
                  ["price_month", "Premium price per month (₸)", "1990"],
                  ["free_ai_limit", "Free AI actions per month", "60"],
                  ["support_email", "Contact email (shown on the Help page)", "dybysta.app@gmail.com"],
                  ["telegram", "Telegram (optional)", "@dybysta"],
                  ["whatsapp", "WhatsApp number (optional)", "+7 7__ ___ __ __"],
                  ["instagram", "Instagram (optional)", "@dybysta"],
                ] as const
              ).map(([key, label, ph]) => (
                <div key={key} className="grid gap-1.5">
                  <Label htmlFor={`s-${key}`}>{t(label)}</Label>
                  <Input
                    id={`s-${key}`}
                    value={settings[key]}
                    inputMode={key.startsWith("price") || key === "free_ai_limit" ? "numeric" : undefined}
                    onChange={(e) => setSettings((s) => ({ ...s, [key]: e.target.value }))}
                    placeholder={ph}
                  />
                </div>
              ))}
              <Button type="submit">{t("Save")}</Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {reviewed.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-[17px]">{t("History")}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-1.5">
            {reviewed.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-[14.5px] hover:bg-muted/60">
                <span>
                  {r.email} · {formatTenge(r.amount)} · {r.payer_name || "—"}
                </span>
                <span className={cn("text-[13.5px] font-medium", r.status === "approved" ? "text-[oklch(0.45_0.12_155)]" : "text-destructive")}>
                  {r.status === "approved" ? t("Approved") : t("Rejected")}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
