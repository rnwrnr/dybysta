"use client";
import * as React from "react";
import { Bug, Check, CreditCard, Lightbulb, Loader2, MessageCircle, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/lib/i18n/provider";
import { cn } from "@/lib/utils";

type Topic = "problem" | "idea" | "payment" | "other";
const TOPICS: { v: Topic; label: string; icon: React.ElementType }[] = [
  { v: "idea", label: "Idea or suggestion", icon: Lightbulb },
  { v: "problem", label: "Something doesn't work", icon: Bug },
  { v: "payment", label: "Payment / Premium", icon: CreditCard },
  { v: "other", label: "Other", icon: MessageCircle },
];

/** Message form for everyone — no account needed. */
export function ContactForm() {
  const { t, lang } = useT();
  const [topic, setTopic] = React.useState<Topic>("idea");
  const [message, setMessage] = React.useState("");
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [website, setWebsite] = React.useState(""); // honeypot
  const [busy, setBusy] = React.useState(false);
  const [sent, setSent] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("topic");
    if (t === "problem" || t === "idea" || t === "payment" || t === "other") setTopic(t);
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const from = new URLSearchParams(window.location.search).get("from") ?? (document.referrer ? new URL(document.referrer).pathname : "");
      const res = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, message, name, email, website, page: from, lang }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 429) throw new Error(t("Too many messages. Please wait a few minutes and try again."));
      if (!res.ok) throw new Error(json.error ? t("The message couldn't be sent. Please try again or write to us by email.") : t("Something went wrong. Please try again."));
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Something went wrong. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  if (sent)
    return (
      <div className="grid justify-items-center gap-3 rounded-2xl border bg-card px-6 py-10 text-center">
        <span className="inline-flex size-12 items-center justify-center rounded-full bg-success/12 text-[oklch(0.45_0.12_155)]">
          <Check className="size-6" />
        </span>
        <p className="text-lg font-semibold">{t("Thank you! Your message has been sent.")}</p>
        <p className="max-w-sm text-[15px] text-muted-foreground">{email ? t("We read every message and will reply to {email}.", { email }) : t("We read every message. Leave your email next time if you'd like a reply.")}</p>
        <Button
          variant="outline"
          onClick={() => {
            setSent(false);
            setMessage("");
          }}
        >
          {t("Send another message")}
        </Button>
      </div>
    );

  return (
    <form onSubmit={submit} className="grid gap-4 rounded-2xl border bg-card p-5 sm:p-6">
      <div className="grid gap-2">
        <Label>{t("What is it about?")}</Label>
        <div className="grid grid-cols-2 gap-2">
          {TOPICS.map((tp) => (
            <button
              key={tp.v}
              type="button"
              onClick={() => setTopic(tp.v)}
              aria-pressed={topic === tp.v}
              className={cn(
                "flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-[14.5px] transition-colors",
                topic === tp.v ? "border-primary/60 bg-accent font-medium text-accent-foreground" : "bg-background hover:bg-muted"
              )}
            >
              <tp.icon className="size-4 shrink-0" /> {t(tp.label)}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="msg">{t("Your message")}</Label>
        <Textarea
          id="msg"
          required
          rows={5}
          maxLength={4000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={topic === "idea" ? t("What would make DYBYSTA better for you?") : topic === "problem" ? t("What happened? On which page and device?") : t("Write your message…")}
          className="text-[15.5px]"
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="name">{t("Name (optional)")}</Label>
          <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="name" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="email">{t("Email for a reply (optional)")}</Label>
          <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} autoComplete="email" placeholder="you@example.com" />
        </div>
      </div>
      {/* Honeypot for spam bots — hidden from people. */}
      <input type="text" name="website" value={website} onChange={(e) => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      {error && (
        <p role="alert" className="rounded-md bg-destructive/8 px-3 py-2 text-[14px] text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={busy || !message.trim()}>
        {busy ? <Loader2 className="animate-spin" /> : <Send />} {t("Send message")}
      </Button>
      <p className="text-center text-[13px] text-muted-foreground">{t("No account needed. We only use your email to reply.")}</p>
    </form>
  );
}
