import { isMoodBeta, isLocalRadioPreview, betaNoStore } from "@/lib/radio/beta-mode";
import { radioStore } from "@/lib/radio/store";
import { resolveLivePosition } from "@/lib/radio/timeline";
export const dynamic = "force-dynamic";
export async function GET() { const now = new Date(); if (isMoodBeta() && !isLocalRadioPreview()) return Response.json({ active: false, serverTime: now.toISOString() }, { headers: betaNoStore }); const position = resolveLivePosition(await radioStore.live(), now); return Response.json(position ?? { active: false, serverTime: now.toISOString() }, { headers: { "Cache-Control": "no-store" } }); }
