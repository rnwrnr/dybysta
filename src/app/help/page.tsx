import Link from "next/link";
import { ArrowLeft, Camera, Mail, MessageCircle, Send } from "lucide-react";
import { Logo } from "@/components/app/logo";
import { ContactForm } from "@/components/help/contact-form";
import { isSupabaseConfigured } from "@/lib/config";
import { LanguageSwitch } from "@/lib/i18n/provider";
import { getServerT } from "@/lib/i18n/server";
import { getSupabaseServer } from "@/lib/supabase/server";

export async function generateMetadata() {
  const { t } = await getServerT();
  return { title: t("Help & contact") };
}

interface Contacts {
  support_email: string;
  telegram: string;
  instagram: string;
  whatsapp: string;
}

async function loadContacts(): Promise<Contacts | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const sb = await getSupabaseServer();
    const { data, error } = await sb.rpc("public_contacts");
    return error ? null : (data as Contacts);
  } catch {
    return null;
  }
}

const handle = (v: string) => v.trim().replace(/^@/, "").replace(/^https?:\/\/(www\.)?(t\.me|instagram\.com)\//i, "").replace(/\/$/, "");

const FAQ: [string, string][] = [
  ["The microphone doesn't work", "Allow microphone access when the browser asks (or tap the lock icon next to the address and allow the microphone). Voice works in Chrome, Edge and Safari. Tap the microphone once to start and once more to finish."],
  ["It says «Simplified mode»", "The AI service was briefly busy, so a simpler offline mode answered. Wait a minute and try again."],
  ["I forgot my password", "On the sign-in page, tap «Forgot password?» and follow the link in the email. Check the spam folder too."],
  ["How do I get Premium?", "Open «Premium» in the menu, transfer the amount via Kaspi and press «I've paid». We turn Premium on after checking the transfer, usually within a few hours."],
  ["I paid, but Premium isn't on yet", "Make sure you pressed «I've paid» after the transfer. If more than a day has passed, write to us below and mention the name you paid from."],
  ["Is my data private?", "Only you can see your tasks, notes and reminders. To understand voice and commands, your text is sent to an AI service. You can export or delete everything in Settings."],
  ["How do I delete my account?", "Settings → Account → «Delete account». Everything is deleted permanently."],
  ["I lost the phone with my 2FA codes", "Write to us below from the email of your account — we'll reset two-factor protection so you can sign in with your password."],
];

export default async function HelpPage() {
  const { t } = await getServerT();
  const c = await loadContacts();
  const links = [
    c?.support_email && { href: `mailto:${c.support_email.trim()}`, label: c.support_email.trim(), sub: t("Email"), icon: Mail },
    c?.telegram && { href: `https://t.me/${handle(c.telegram)}`, label: `@${handle(c.telegram)}`, sub: "Telegram", icon: Send },
    c?.whatsapp && { href: `https://wa.me/${c.whatsapp.replace(/\D/g, "")}`, label: c.whatsapp.trim(), sub: "WhatsApp", icon: MessageCircle },
    c?.instagram && { href: `https://instagram.com/${handle(c.instagram)}`, label: `@${handle(c.instagram)}`, sub: "Instagram", icon: Camera },
  ].filter(Boolean) as { href: string; label: string; sub: string; icon: React.ElementType }[];

  return (
    <div className="min-h-dvh bg-background">
      <header className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
        <Link href="/">
          <Logo />
        </Link>
        <div className="flex items-center gap-3">
          <LanguageSwitch />
          <Link href="/dashboard" className="inline-flex items-center gap-1 text-[14.5px] text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" /> {t("Back to DYBYSTA")}
          </Link>
        </div>
      </header>

      <main className="mx-auto grid max-w-3xl gap-10 px-5 pt-6 pb-20">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">{t("Help & contact")}</h1>
          <p className="mt-2 text-[16px] text-muted-foreground">{t("Questions, problems or ideas for DYBYSTA — we'd love to hear from you.")}</p>
        </div>

        {links.length > 0 && (
          <section aria-label={t("Contacts")} className="grid gap-3 sm:grid-cols-2">
            {links.map((l) => (
              <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-2xl border bg-card px-4 py-3.5 transition-colors hover:border-primary/40">
                <span className="inline-flex size-10 items-center justify-center rounded-xl bg-accent text-sand-700">
                  <l.icon className="size-5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] text-muted-foreground">{l.sub}</span>
                  <span className="block truncate font-medium">{l.label}</span>
                </span>
              </a>
            ))}
          </section>
        )}

        <section>
          <h2 className="mb-3 text-xl font-semibold tracking-tight">{t("Write to us")}</h2>
          <ContactForm />
        </section>

        <section>
          <h2 className="mb-3 text-xl font-semibold tracking-tight">{t("Frequently asked questions")}</h2>
          <div className="divide-y rounded-2xl border bg-card">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[16px] font-medium">
                  {t(q)}
                  <span className="text-muted-foreground transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{t(a)}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
