import "server-only";
import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/config";
import { getSupabaseServer } from "@/lib/supabase/server";
import { LANG_COOKIE, normalizeLang, translate } from "@/lib/i18n/core";

function reqLang(req: Request) {
  const m = req.headers.get("cookie")?.match(new RegExp(`${LANG_COOKIE}=(\\w+)`));
  return normalizeLang(m?.[1]);
}

const hits = new Map<string, { count: number; reset: number }>();

/** Requires a signed-in user when Supabase is configured, plus a simple per-user rate limit. */
export async function guardAiRequest(req: Request): Promise<NextResponse | null> {
  let key = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (isSupabaseConfigured) {
    const sb = await getSupabaseServer();
    const { data } = await sb.auth.getUser();
    if (!data.user) return NextResponse.json({ error: translate(reqLang(req), "Please sign in to use AI features.") }, { status: 401 });
    const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2")
      return NextResponse.json({ error: translate(reqLang(req), "Please enter your two-factor code first.") }, { status: 401 });
    key = data.user.id;
  }
  const now = Date.now();
  const entry = hits.get(key);
  if (!entry || entry.reset < now) hits.set(key, { count: 1, reset: now + 60_000 });
  else if (++entry.count > 30) return NextResponse.json({ error: translate(reqLang(req), "Too many AI requests — please wait a minute.") }, { status: 429 });
  return null;
}

/**
 * Free-plan limit. "consume" counts one AI action (agent requests); "check" only
 * verifies there is quota left (voice transcription, which is followed by an agent request).
 * Demo mode (no Supabase) has no limits. If the subscription tables are missing
 * (migration not run yet), AI keeps working rather than breaking the app.
 */
export async function checkAiQuota(req: Request, mode: "consume" | "check"): Promise<NextResponse | null> {
  if (!isSupabaseConfigured) return null;
  const sb = await getSupabaseServer();
  const { data, error } = mode === "consume" ? await sb.rpc("consume_ai_action") : await sb.rpc("ai_quota_ok");
  if (error) {
    console.error("[quota] check failed (is migration 0005 applied?)", error.message);
    return null;
  }
  const allowed = mode === "consume" ? Boolean((data as { allowed?: boolean })?.allowed) : Boolean(data);
  if (allowed) return null;
  const lang = reqLang(req);
  return NextResponse.json(
    { error: translate(lang, "You've used all free AI actions for this month. Upgrade to Premium for unlimited use."), code: "limit_reached" },
    { status: 402 }
  );
}
