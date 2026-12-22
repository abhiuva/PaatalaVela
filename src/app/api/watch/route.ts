import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { consumeRateLimit } from "@/lib/feedback/rate-limit";
import { isWatchBeta } from "@/lib/watch/flag";
import { watchRequestSchema } from "@/lib/watch/types";
import { createWatchSession } from "@/lib/watch/service";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, max-age=0" };
const rate = new Map<string, { count: number; resetAt: number }>();

export async function POST(request: Request) {
  if (!isWatchBeta()) return NextResponse.json({ ok: false, message: "Watch beta is not available." }, { status: 404, headers });
  const fingerprint = createHash("sha256").update((request.headers.get("x-forwarded-for")?.split(",")[0] ?? "local") + ":" + (request.headers.get("user-agent") ?? "unknown")).digest("hex");
  const now = Date.now();
  for (const [key, bucket] of rate) if (bucket.resetAt <= now) rate.delete(key);
  if (rate.size >= 1000 && !rate.has(fingerprint)) return NextResponse.json({ ok: false, message: "Try again in a few minutes." }, { status: 429, headers });
  if (consumeRateLimit(rate, fingerprint, now, 10, 300_000)) return NextResponse.json({ ok: false, message: "Too many requests. Try again in a few minutes." }, { status: 429, headers });
  try {
    const input = watchRequestSchema.safeParse(await request.json());
    if (!input.success) return NextResponse.json({ ok: false, message: "Select a meal, genre and duration." }, { status: 400, headers });
    return NextResponse.json(await createWatchSession(input.data), { headers });
  } catch {
    return NextResponse.json({ ok: false, message: "Review the request and try again." }, { status: 400, headers });
  }
}
