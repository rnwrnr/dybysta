import { NextResponse } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/config";
import { getSupabaseServer } from "@/lib/supabase/server";

const Body = z.object({
  name: z.string().max(120).optional().default(""),
  email: z.string().max(200).optional().default(""),
  topic: z.enum(["problem", "idea", "payment", "other"]).default("other"),
  message: z.string().trim().min(1).max(4000),
  page: z.string().max(300).optional().default(""),
  lang: z.string().max(10).optional().default(""),
  /** Honeypot: hidden field that real people leave empty. */
  website: z.string().optional().default(""),
});

// Per-IP limit: 5 messages per 10 minutes.
const hits = new Map<string, number[]>();

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
  if (recent.length >= 5) return NextResponse.json({ error: "too_many" }, { status: 429 });

  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  if (body.website) return NextResponse.json({ ok: true }); // bot: pretend success
  recent.push(now);
  hits.set(ip, recent);

  if (!isSupabaseConfigured) return NextResponse.json({ ok: true, demo: true });

  const sb = await getSupabaseServer();
  const { error } = await sb.rpc("submit_support_message", {
    p_name: body.name,
    p_email: body.email,
    p_topic: body.topic,
    p_message: body.message,
    p_page: body.page,
    p_user_agent: (req.headers.get("user-agent") ?? "").slice(0, 400),
    p_lang: body.lang,
  });
  if (error) {
    console.error("[support] could not save message", error.message);
    return NextResponse.json({ error: /too many/i.test(error.message) ? "too_many" : "failed" }, { status: /too many/i.test(error.message) ? 429 : 500 });
  }
  return NextResponse.json({ ok: true });
}
