"use client";
import * as React from "react";
import { Check, Clock, Copy, Crown, ExternalLink, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatTenge, PREMIUM_USD, usePlan } from "@/components/app/plan";
import { PageHeader } from "@/components/items/meta";
import { fmt } from "@/lib/dates";
import { useT } from "@/lib/i18n/provider";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

function Feature({ children, off }: { children: React.ReactNode; off?: boolean }) {
  return (
    <li className={cn("flex items-start gap-2.5 text-[15.5px]", off && "text-muted-foreground")}>
      <Check className={cn("mt-0.5 size-[18px] shrink-0", off ? "text-muted-foreground/50" : "text-sand-700")} />
      <span>{children}</span>
    </li>
  );
}

/** Premium is sold monthly only (student project, runs until the end of the course). */
function PayDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { plan, refresh } = usePlan();
  const { t } = useT();
  const [name, setName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [sent, setSent] = React.useState(false);
  if (!plan) return null;
  const amount = plan.price_month;
  const hasDetails = Boolean(plan.kaspi_phone || plan.kaspi_link);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await getSupabaseBrowser().rpc("submit_payment_request", { p_plan: "month", p_payer_name: name, p_payer_phone: phone });
    setBusy(false);
    if (error) return toast.error(/too many/i.test(error.message) ? t("You already have payment requests waiting for confirmation.") : error.message);
    setSent(true);
    refresh();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) setSent(false);
      }}
    >
      <DialogContent className="sm:max-w-md">
        {sent ? (
          <div className="grid justify-items-center gap-3 py-4 text-center">
            <span className="inline-flex size-12 items-center justify-center rounded-full bg-success/12 text-[oklch(0.45_0.12_155)]">
              <Check className="size-6" />
            </span>
            <DialogTitle>{hasDetails ? t("Thank you! Payment sent for confirmation") : t("Thank you! Request sent")}</DialogTitle>
            <DialogDescription>
              {hasDetails
                ? t("We'll check the Kaspi transfer and turn on Premium, usually within a few hours. You'll see it here and in the sidebar.")
                : t("We'll message you privately with the payment details, usually within a few hours. After the payment arrives, we turn Premium on — you'll see it here and in the sidebar.")}
            </DialogDescription>
            <Button onClick={() => onOpenChange(false)}>{t("Done")}</Button>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{t("Pay with Kaspi")}</DialogTitle>
              <DialogDescription>
                {t("Premium for {period} — {amount}", { period: t("1 month"), amount: formatTenge(amount) })}
              </DialogDescription>
            </DialogHeader>
            {!hasDetails ? (
              <form onSubmit={submit} className="grid gap-4">
                <p className="rounded-xl bg-muted/70 px-4 py-3 text-[15px]">
                  {t("For your safety we don't publish payment details. Leave your contact and we'll send the Kaspi details to you privately.")}
                </p>
                <div className="grid gap-1">
                  <Label htmlFor="req-name">{t("Your name")}</Label>
                  <Input id="req-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder={t("e.g. Sezim S.")} maxLength={120} />
                </div>
                <div className="grid gap-1">
                  <Label htmlFor="req-contact">{t("WhatsApp, Telegram or phone")}</Label>
                  <Input id="req-contact" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={t("+7 7__ ___ __ __ or @username")} maxLength={40} />
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                    {t("Cancel")}
                  </Button>
                  <Button type="submit" disabled={busy || !name.trim() || !phone.trim()}>
                    {busy && <Loader2 className="animate-spin" />}
                    {t("Request payment details")}
                  </Button>
                </DialogFooter>
              </form>
            ) : (
              <form onSubmit={submit} className="grid gap-4">
                <ol className="grid gap-3 text-[15px]">
                  <li className="rounded-xl bg-muted/70 p-3.5">
                    <p className="font-medium">1. {t("Send {amount} with Kaspi", { amount: formatTenge(amount) })}</p>
                    {plan.kaspi_phone && (
                      <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-card px-3 py-2">
                        <span>
                          <span className="block text-[13px] text-muted-foreground">{t("Kaspi transfer by phone number")}</span>
                          <span className="font-semibold tabular-nums">{plan.kaspi_phone}</span>
                          {plan.kaspi_name && <span className="block text-[13px] text-muted-foreground">{plan.kaspi_name}</span>}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={t("Copy")}
                          onClick={() => navigator.clipboard?.writeText(plan.kaspi_phone).then(() => toast(t("Copied")))}
                        >
                          <Copy />
                        </Button>
                      </div>
                    )}
                    {plan.kaspi_link && (
                      <Button asChild variant="outline" size="sm" className="mt-2 w-full">
                        <a href={plan.kaspi_link} target="_blank" rel="noopener noreferrer">
                          {t("Open Kaspi")} <ExternalLink />
                        </a>
                      </Button>
                    )}
                  </li>
                  <li className="rounded-xl bg-muted/70 p-3.5">
                    <p className="font-medium">2. {t("Tell us who paid, so we can find your transfer")}</p>
                    <div className="mt-2 grid gap-2">
                      <div className="grid gap-1">
                        <Label htmlFor="payer">{t("Name in Kaspi")}</Label>
                        <Input id="payer" required value={name} onChange={(e) => setName(e.target.value)} placeholder={t("e.g. Sezim S.")} maxLength={120} />
                      </div>
                      <div className="grid gap-1">
                        <Label htmlFor="phone">{t("Phone number")}</Label>
                        <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+7 7__ ___ __ __" inputMode="tel" maxLength={40} />
                      </div>
                    </div>
                  </li>
                </ol>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                    {t("Cancel")}
                  </Button>
                  <Button type="submit" disabled={busy || !name.trim()}>
                    {busy && <Loader2 className="animate-spin" />}
                    {t("I've paid")}
                  </Button>
                </DialogFooter>
              </form>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function PricingPage() {
  const { plan } = usePlan();
  const { t, lang } = useT();
  const [payOpen, setPayOpen] = React.useState(false);

  if (!plan)
    return (
      <div className="flex h-[50vh] items-center justify-center text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
      </div>
    );

  const premium = plan.plan === "premium";
  const pct = Math.min(100, Math.round((plan.used / Math.max(1, plan.limit)) * 100));

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={t("Plans")} description={t("Start free. Upgrade when DYBYSTA becomes your second brain.")} />

      {plan.demo && <p className="mb-5 rounded-xl border border-warning/30 bg-warning/8 px-4 py-3 text-[15px]">{t("Demo mode: plans are shown for illustration — nothing is charged or limited.")}</p>}
      {plan.unavailable && <p className="mb-5 rounded-xl border border-warning/30 bg-warning/8 px-4 py-3 text-[15px]">{t("Subscriptions aren't set up in the database yet.")}</p>}

      {premium ? (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-sand-300 bg-sand-100 px-5 py-4">
          <Crown className="size-6 text-sand-700" />
          <div>
            <p className="font-semibold">{t("You have Premium")}</p>
            {plan.premium_until && <p className="text-[14.5px] text-muted-foreground">{t("Active until {date}", { date: fmt(new Date(plan.premium_until), lang === "ru" ? "d MMMM yyyy" : "MMMM d, yyyy") })}</p>}
          </div>
        </div>
      ) : (
        !plan.demo && (
          <div className="mb-6 rounded-2xl border bg-card px-5 py-4">
            <div className="flex items-center justify-between text-[15px]">
              <span>{t("AI actions this month")}</span>
              <span className="font-semibold tabular-nums">
                {plan.used} / {plan.limit}
              </span>
            </div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-muted">
              <div className={cn("h-full rounded-full", pct >= 100 ? "bg-destructive" : "bg-primary")} style={{ width: `${pct}%` }} />
            </div>
            {plan.pending_requests > 0 && (
              <p className="mt-3 flex items-center gap-2 text-[14.5px] text-[oklch(0.45_0.12_60)]">
                <Clock className="size-4" /> {t("Your Premium request is being processed. We'll contact you or turn Premium on soon.")}
              </p>
            )}
          </div>
        )
      )}

      <div className="grid gap-5 md:grid-cols-2">
        <div className="flex flex-col rounded-3xl border bg-card p-6">
          <p className="text-[15px] font-medium text-muted-foreground">{t("Free")}</p>
          <p className="mt-1 text-4xl font-semibold tracking-tight">0 ₸</p>
          <p className="mt-1 text-[14.5px] text-muted-foreground">$0</p>
          <ul className="mt-6 grid gap-3">
            <Feature>{t("{n} AI actions a month (voice or text)", { n: plan.limit })}</Feature>
            <Feature>{t("Tasks, reminders, notes, ideas and calendar")}</Feature>
            <Feature>{t("English and Russian")}</Feature>
            <Feature off>{t("Unlimited AI and voice")}</Feature>
          </ul>
          <Button variant="outline" className="mt-auto pt-0" disabled>
            {premium ? t("Included") : t("Your current plan")}
          </Button>
        </div>

        <div className="relative flex flex-col rounded-3xl border-2 border-primary/60 bg-gradient-to-b from-sand-50 to-card p-6 shadow-lg shadow-primary/10">
          <span className="absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-[13px] font-semibold text-primary-foreground">
            <Sparkles className="size-3.5" /> {t("Recommended")}
          </span>
          <p className="flex items-center gap-1.5 text-[15px] font-medium text-sand-700">
            <Crown className="size-4" /> {t("Premium")}
          </p>
          <p className="mt-3 text-4xl font-semibold tracking-tight">
            {formatTenge(plan.price_month)}
            <span className="text-[16px] font-normal text-muted-foreground"> / {t("month")}</span>
          </p>
          <p className="mt-1 text-[14.5px] text-muted-foreground">
            {PREMIUM_USD} {t("per month · paid in tenge")}
          </p>
          <ul className="mt-6 grid gap-3">
            <Feature>{t("Unlimited AI and voice")}</Feature>
            <Feature>{t("Voice commands: create, edit, move and organize")}</Feature>
            <Feature>{t("Everything in Free")}</Feature>
            <Feature>{t("Support the team behind DYBYSTA")}</Feature>
          </ul>
          <Button className="mt-6" size="lg" disabled={plan.demo || plan.unavailable} onClick={() => setPayOpen(true)}>
            <Crown /> {premium ? t("Extend Premium") : t("Get Premium")}
          </Button>
          <p className="mt-2 text-center text-[13px] text-muted-foreground">{t("Payment by Kaspi transfer · activated after confirmation")}</p>
        </div>
      </div>
      <PayDialog open={payOpen} onOpenChange={setPayOpen} />
    </div>
  );
}
