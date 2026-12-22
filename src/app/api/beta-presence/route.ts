import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { betaPresenceInput, getBetaPresenceCounts, isTrafficBeta, updateBetaPresence } from "@/lib/presence/beta-store";
import { consumeRateLimit } from "@/lib/feedback/rate-limit";
const headers = { "Cache-Control": "no-store" };
const rates = new Map<string, { count: number; resetAt: number }>();
export const dynamic = "force-dynamic";
const fail = (status: number) => NextResponse.json({ ok: false }, {status, headers});
export async function GET(request:Request) {
  if (!isTrafficBeta()) return fail(404);
  const now=Date.now();
  for (const [key,bucket] of rates) if(bucket.resetAt<=now)rates.delete(key);
  const key="read:"+createHash("sha256").update(request.headers.get("x-forwarded-for")?.split(",")[0]??"local").digest("hex");
  if((rates.size>=1000&&!rates.has(key))||consumeRateLimit(rates,key,now,120,60_000))return fail(429);
  try { return NextResponse.json({ ok: true, ...await getBetaPresenceCounts() }, {headers}); }
  catch { return fail(503); }
}
export async function POST(request: Request) {
  if (!isTrafficBeta()) return fail(404);
  const agent = request.headers.get("user-agent") ?? "";
  if (/bot|crawler|spider|headless|preview|slurp/i.test(agent)) return NextResponse.json({ok:true,ignored:true},{headers});
  const now = Date.now();
  for (const [key,bucket] of rates) if (bucket.resetAt <= now) rates.delete(key);
  const key = createHash("sha256").update((request.headers.get("x-forwarded-for")?.split(",")[0] ?? "local") + ":" + agent).digest("hex");
  if ((rates.size >= 1000 && !rates.has(key)) || consumeRateLimit(rates,key,now,30,60_000)) return fail(429);
  try {
    const body=await request.text();
    if (body.length > 512) return fail(400);
    const input=betaPresenceInput.safeParse(JSON.parse(body));
    if (!input.success) return fail(400);
    return NextResponse.json({ok:true,...await updateBetaPresence(input.data)}, {headers});
  } catch { return fail(503); }
}
