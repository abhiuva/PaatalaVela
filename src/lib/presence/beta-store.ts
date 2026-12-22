import "server-only";
import { getStore } from "@netlify/blobs";
import { createHash } from "node:crypto";
import { z } from "zod";
import { isMoodBeta } from "@/lib/radio/beta-mode";

const mode = z.enum(["listen", "watch", "radio"]);
export const betaPresenceInput = z.object({ session: z.string().uuid(), mode, active: z.boolean() }).strict();
type Entry = { mode: z.infer<typeof mode>; until: number };
type Ledger = Record<string, Entry>;
export type BetaPresenceCounts = { total: number; listen: number; watch: number; radio: number };
const lease = 90_000;
const maxEntries = 500;
const ledgerSchema = z.record(z.string().regex(/^[a-f0-9]{64}$/), z.object({ mode, until: z.number().int().nonnegative() }).strict());

export function isTrafficBeta() {
  return isMoodBeta() && process.env.CASSETTE_TRAFFIC_BETA === "1";
}

export function activeCounts(ledger: Ledger, now: number): BetaPresenceCounts {
  const counts = { total: 0, listen: 0, watch: 0, radio: 0 };
  for (const entry of Object.values(ledger)) if (entry.until > now) { counts.total++; counts[entry.mode]++; }
  return counts;
}
export function updateLedger(ledger: Ledger, input: z.infer<typeof betaPresenceInput>, now: number) {
  const rows = Object.fromEntries(Object.entries(ledger).filter(([, value]) => value.until > now));
  const key = createHash("sha256").update(input.session).digest("hex");
  if (!input.active) delete rows[key];
  else {
    if (!rows[key] && Object.keys(rows).length >= maxEntries) throw new Error("PRESENCE_CAPACITY");
    rows[key] = { mode: input.mode, until: now + lease };
  }
  return rows;
}
function store() {
  const scope = process.env.MOOD_BETA_SCOPE;
  if (scope !== "production" && scope !== "preview") throw new Error("PRESENCE_SCOPE_INVALID");
  return getStore({ name: `cassette-beta-presence-${scope}`, consistency: "strong", fetch: (input, init) => fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(2000)]) : AbortSignal.timeout(2000) }) });
}
const KEY = "active-v1";
export async function getBetaPresenceCounts() {
  const data = await store().get(KEY, { type: "json", consistency: "strong" });
  return activeCounts(data === null ? {} : ledgerSchema.parse(data), Date.now());
}
export async function updateBetaPresence(input: z.infer<typeof betaPresenceInput>) {
  const blobs = store();
  for (let attempt = 0; attempt < 5; attempt++) {
    const record = await blobs.getWithMetadata(KEY, { type: "json", consistency: "strong" });
    const ledger = record === null ? {} : ledgerSchema.parse(record.data);
    const next = updateLedger(ledger, input, Date.now());
    const written = await blobs.setJSON(KEY, next, record ? { onlyIfMatch: record.etag } : { onlyIfNew: true });
    if (written.modified) return activeCounts(next, Date.now());
    await new Promise(resolve => setTimeout(resolve, 20 + Math.random() * 30));
  }
  throw new Error("PRESENCE_BUSY");
}
