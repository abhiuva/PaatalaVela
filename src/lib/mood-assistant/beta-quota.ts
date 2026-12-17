import "server-only";

import { getStore } from "@netlify/blobs";

const TIME_ZONE = "America/Los_Angeles";
const KEY = "daily-youtube-searches-v1";
const STORE_TIMEOUT_MS = 2_500;
const MAX_ATTEMPTS = 8;
const formatter = new Intl.DateTimeFormat("sv-SE", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });

type LedgerRecord = { quotaDate: string; used: number };
type QuotaRead = { etag: string; value: LedgerRecord } | null;
export type MoodBetaQuotaStore = {
  read: () => Promise<QuotaRead>;
  compareAndSet: (value: LedgerRecord, etag: string | null) => Promise<boolean>;
};
type QuotaConfig = { scope: "production" | "preview"; limit: number };
export type MoodBetaQuotaStatus = {
  enabled: boolean;
  available: boolean;
  used: number | null;
  limit: number | null;
  quotaDate: string;
  timeZone: typeof TIME_ZONE;
};

export class MoodBetaQuotaError extends Error {
  constructor(readonly reason: "daily-cap" | "protection-unavailable") {
    super(reason);
    this.name = "MoodBetaQuotaError";
  }
}

export function isMoodBetaEnabled() {
  return process.env.CASSETTE_MOOD_BETA === "1";
}

export function moodBetaQuotaDate(at: Date) {
  return formatter.format(at);
}

function quotaConfig(): QuotaConfig {
  const scope = process.env.MOOD_BETA_SCOPE;
  if (scope !== "production" && scope !== "preview") throw new Error("MOOD_BETA_SCOPE_INVALID");
  const cap = process.env.MOOD_BETA_DAILY_CAP ?? (scope === "production" ? "60" : "10");
  if (!/^([1-9][0-9]?)$/.test(cap) || Number(cap) > (scope === "production" ? 90 : 20)) {
    throw new Error("MOOD_BETA_DAILY_CAP_INVALID");
  }
  return { scope, limit: Number(cap) };
}

function isRecord(value: unknown): value is LedgerRecord {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Partial<LedgerRecord>;
  return typeof v.quotaDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.quotaDate)
    && typeof v.used === "number" && Number.isSafeInteger(v.used) && v.used >= 0;
}

function netlifyStore(scope: QuotaConfig["scope"]): MoodBetaQuotaStore {
  // Missing runtime Blobs context throws. Never replace it with a local counter.
  const store = getStore({
    name: `cassette-mood-beta-${scope}`,
    consistency: "strong",
    fetch: (input, init) => fetch(input, {
      ...init,
      signal: init?.signal
        ? AbortSignal.any([init.signal, AbortSignal.timeout(STORE_TIMEOUT_MS)])
        : AbortSignal.timeout(STORE_TIMEOUT_MS),
    }),
  });
  return {
    async read() {
      const record = await store.getWithMetadata(KEY, { type: "json", consistency: "strong" });
      if (!record) return null;
      if (!record.etag || !isRecord(record.data)) throw new Error("MOOD_BETA_LEDGER_INVALID");
      return { etag: record.etag, value: record.data };
    },
    async compareAndSet(value, expected) {
      const result = await store.setJSON(KEY, value, expected ? { onlyIfMatch: expected } : { onlyIfNew: true });
      return result.modified === true;
    },
  };
}

function usageOn(record: QuotaRead, quotaDate: string) {
  if (!record) return 0;
  if (record.value.quotaDate > quotaDate) throw new Error("MOOD_BETA_CLOCK_SKEW");
  return record.value.quotaDate === quotaDate ? record.value.used : 0;
}

/** Reserve before every actual search. No refund on failures because upstream may have counted it. */
export async function reserveMoodBetaSearch(
  options?: { store: MoodBetaQuotaStore; limit: number; now?: () => Date },
) {
  try {
    const config = options ? null : quotaConfig();
    const store = options?.store ?? netlifyStore(config!.scope);
    const limit = options?.limit ?? config!.limit;
    const now = options?.now ?? (() => new Date());
    const deadline = performance.now() + 3_500;
    for (let attempt = 0; attempt < MAX_ATTEMPTS && performance.now() < deadline; attempt += 1) {
      const record = await store.read();
      const quotaDate = moodBetaQuotaDate(now());
      const used = usageOn(record, quotaDate);
      if (used >= limit) throw new MoodBetaQuotaError("daily-cap");
      if (await store.compareAndSet({ quotaDate, used: used + 1 }, record?.etag ?? null)) {
        // If the conditional write straddled midnight, reserve against the new day.
        if (moodBetaQuotaDate(now()) === quotaDate) return;
      } else {
        await new Promise((resolve) => setTimeout(resolve, 10 + Math.floor(Math.random() * 20)));
      }
    }
  } catch (error) {
    if (error instanceof MoodBetaQuotaError) throw error;
  }
  throw new MoodBetaQuotaError("protection-unavailable");
}

export async function getMoodBetaQuotaStatus(): Promise<MoodBetaQuotaStatus> {
  const quotaDate = moodBetaQuotaDate(new Date());
  const enabled = isMoodBetaEnabled();
  const unavailable = { enabled, available: false, used: null, limit: null, quotaDate, timeZone: TIME_ZONE } as const;
  if (!enabled) return unavailable;
  let limit: number | null = null;
  try {
    const config = quotaConfig();
    limit = config.limit;
    const used = usageOn(await netlifyStore(config.scope).read(), quotaDate);
    return { enabled, available: true, used, limit, quotaDate, timeZone: TIME_ZONE };
  } catch {
    return { ...unavailable, limit };
  }
}
