"use client";
import * as React from "react";
import { Loader2, ShieldCheck, ShieldOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useT } from "@/lib/i18n/provider";
import { getSupabaseBrowser } from "@/lib/supabase/client";

/** 6-digit code input used for enrolling and for sign-in verification. */
export function CodeInput({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  const { t } = useT();
  return (
    <Input
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
      inputMode="numeric"
      autoComplete="one-time-code"
      autoFocus={autoFocus}
      placeholder="123456"
      aria-label={t("6-digit code")}
      className="h-12 text-center text-2xl tracking-[0.5em] tabular-nums"
    />
  );
}

function friendlyError(msg: string, t: (k: string) => string) {
  if (/invalid|expired|totp/i.test(msg)) return t("Wrong or expired code. Check the time on your phone and try the newest code.");
  if (/aal2|assurance/i.test(msg)) return t("Please sign out and sign in again with your code, then try again.");
  return msg;
}

/** Settings → Security: turn the authenticator-app 2FA on or off. */
export function TwoFactorSettings() {
  const { t } = useT();
  const sb = React.useMemo(() => getSupabaseBrowser(), []);
  const [factorId, setFactorId] = React.useState<string | null | undefined>(undefined);
  const [enroll, setEnroll] = React.useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [confirmOff, setConfirmOff] = React.useState(false);

  const load = React.useCallback(async () => {
    const { data } = await sb.auth.mfa.listFactors();
    setFactorId(data?.totp?.[0]?.id ?? null);
  }, [sb]);
  React.useEffect(() => {
    load();
  }, [load]);

  const start = async () => {
    setBusy(true);
    // Remove unfinished earlier attempts so a new QR code can be created.
    const { data: list } = await sb.auth.mfa.listFactors();
    for (const f of list?.all ?? []) if (f.factor_type === "totp" && f.status === "unverified") await sb.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: `DYBYSTA ${new Date().toISOString().slice(0, 16)}` });
    setBusy(false);
    if (error || !data) return toast.error(error?.message ?? t("Something went wrong. Please try again."));
    setCode("");
    setEnroll({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  };

  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enroll || code.length !== 6) return;
    setBusy(true);
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: enroll.id, code });
    setBusy(false);
    if (error) return toast.error(friendlyError(error.message, t));
    setEnroll(null);
    toast.success(t("Two-factor protection is on"));
    load();
  };

  const turnOff = async () => {
    if (!factorId) return;
    setBusy(true);
    const { error } = await sb.auth.mfa.unenroll({ factorId });
    setBusy(false);
    setConfirmOff(false);
    if (error) return toast.error(friendlyError(error.message, t));
    await sb.auth.refreshSession();
    toast.success(t("Two-factor protection is off"));
    load();
  };

  return (
    <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-[15px] font-medium">
          {t("Two-factor protection")}
          {factorId && (
            <span className="inline-flex items-center gap-1 rounded-md bg-success/12 px-1.5 py-0.5 text-[12.5px] font-semibold text-[oklch(0.45_0.12_155)]">
              <ShieldCheck className="size-3.5" /> {t("On")}
            </span>
          )}
        </p>
        <p className="mt-0.5 text-[14px] text-muted-foreground">{t("After your password, sign-in also asks for a 6-digit code from an authenticator app (Google Authenticator, Microsoft Authenticator).")}</p>
      </div>
      <div className="shrink-0">
        {factorId === undefined ? (
          <Loader2 className="size-4 animate-spin text-muted-foreground" />
        ) : factorId ? (
          <Button size="sm" variant="outline" onClick={() => setConfirmOff(true)} disabled={busy}>
            <ShieldOff /> {t("Turn off")}
          </Button>
        ) : (
          <Button size="sm" onClick={start} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <ShieldCheck />} {t("Turn on")}
          </Button>
        )}
      </div>

      <Dialog open={!!enroll} onOpenChange={(o) => !o && setEnroll(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("Turn on two-factor protection")}</DialogTitle>
            <DialogDescription>{t("1. Open Google Authenticator or Microsoft Authenticator and add an account by scanning this QR code.")}</DialogDescription>
          </DialogHeader>
          {enroll && (
            <form onSubmit={confirm} className="grid gap-4">
              <div className="mx-auto rounded-xl border bg-white p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={enroll.qr} alt={t("QR code for the authenticator app")} width={180} height={180} />
              </div>
              <details className="text-[13.5px] text-muted-foreground">
                <summary className="cursor-pointer">{t("Can't scan? Enter this key in the app instead")}</summary>
                <code className="mt-1 block break-all rounded-md bg-muted px-2 py-1.5 font-mono text-[13px] text-foreground select-all">{enroll.secret}</code>
              </details>
              <div className="grid gap-1.5">
                <p className="text-[15px]">{t("2. Enter the 6-digit code the app shows:")}</p>
                <CodeInput value={code} onChange={setCode} autoFocus />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEnroll(null)}>
                  {t("Cancel")}
                </Button>
                <Button type="submit" disabled={busy || code.length !== 6}>
                  {busy && <Loader2 className="animate-spin" />}
                  {t("Confirm and turn on")}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={confirmOff} onOpenChange={setConfirmOff}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("Turn off two-factor protection?")}</DialogTitle>
            <DialogDescription>{t("Signing in will only need your email and password again.")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOff(false)}>
              {t("Cancel")}
            </Button>
            <Button variant="destructive" onClick={turnOff} disabled={busy}>
              {t("Turn off")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Sign-in step 2: ask for the code when the account has 2FA on. */
export function VerifyTwoFactor() {
  const { t } = useT();
  const sb = React.useMemo(() => getSupabaseBrowser(), []);
  const [code, setCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.length !== 6) return;
    setBusy(true);
    setError(null);
    const { data } = await sb.auth.mfa.listFactors();
    const factor = data?.totp?.[0];
    if (!factor) {
      window.location.replace("/dashboard");
      return;
    }
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    setBusy(false);
    if (error) return setError(friendlyError(error.message, t));
    const next = new URLSearchParams(window.location.search).get("next");
    // Full reload so the server sees the upgraded session.
    window.location.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
  };

  return (
    <div className="rounded-xl border bg-card p-6 shadow-sm">
      <div className="mb-5">
        <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
          <ShieldCheck className="size-5 text-primary" /> {t("Two-factor verification")}
        </h1>
        <p className="mt-1 text-[15px] text-muted-foreground">{t("Open your authenticator app and enter the 6-digit code for DYBYSTA.")}</p>
      </div>
      <form onSubmit={submit} className="grid gap-3">
        <CodeInput value={code} onChange={setCode} autoFocus />
        {error && (
          <p role="alert" className="rounded-md bg-destructive/8 px-3 py-2 text-[14px] text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy || code.length !== 6}>
          {busy && <Loader2 className="animate-spin" />}
          {t("Verify")}
        </Button>
      </form>
      <div className="mt-5 grid gap-1 text-center text-[14px] text-muted-foreground">
        <p>{t("Lost your phone? Contact the DYBYSTA team to reset two-factor protection.")}</p>
        <button
          type="button"
          className="font-medium text-primary hover:underline"
          onClick={async () => {
            await sb.auth.signOut();
            window.location.replace("/login");
          }}
        >
          {t("Sign out")}
        </button>
      </div>
    </div>
  );
}
