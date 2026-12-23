import "server-only";
import { createHash } from "node:crypto";
import { getStore } from "@netlify/blobs";
import { type FeedbackInput, type FeedbackLedger, type FeedbackSummary, DAILY_CAP, WINDOW_DAYS, emptyCounts, countResponse, mergeCounts, ledgerSchema } from "./model";

export type FeedbackAdapter = {
  read: () => Promise<{ etag: string; value: FeedbackLedger } | null>;
  write: (value: FeedbackLedger, expected: string | null) => Promise<boolean>;
};
export class FeedbackStoreError extends Error {
  constructor(readonly code: "daily_cap" | "unavailable") {
    super(code);
  }
}

function scopeFromEnv() {
  const scope = process.env.MOOD_BETA_SCOPE;
  if (scope !== "production" && scope !== "preview") throw new Error("scope invalid");
  return scope;
}

function adapterForScope(scope: "production" | "preview"): FeedbackAdapter {
  const blob = getStore({
    name: `cassette-beta-feedback-${scope}`, consistency: "strong",
    fetch: (input, init) => fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(2500)]) : AbortSignal.timeout(2500) }),
  });
  const key = "responses-aggregate-v1";
  return {
    async read() {
      const record = await blob.getWithMetadata(key, { type: "json", consistency: "strong" });
      if (!record) return null;
      if (!record.etag) throw new Error("etag missing");
      return { etag: record.etag, value: ledgerSchema.parse(record.data) };
    },
    async write(value, expected) {
      return (await blob.setJSON(key, value, expected ? { onlyIfMatch: expected } : { onlyIfNew: true })).modified === true;
    },
  };
}

const dateKey = (date: Date) => date.toISOString().slice(0,10);
function windowFor(date: Date) {
  const start = new Date(date);
  start.setUTCDate(start.getUTCDate() - WINDOW_DAYS + 1);
  return { windowStart: dateKey(start), windowEnd: dateKey(date) };
}

function withinWindow(days: FeedbackLedger["days"], now: Date) {
  const range = windowFor(now);
  if (days.some((d) => d.date > range.windowEnd)) throw new Error("clock skew");
  return days.filter((d) => d.date >= range.windowStart);
}

export async function submitFeedback(input: FeedbackInput, options?: { store: FeedbackAdapter; now?: () => Date; dailyCap?: number }) {
  try {
    const store = options?.store ?? adapterForScope(scopeFromEnv());
    const now = options?.now ?? (() => new Date());
    const dailyCap = options?.dailyCap ?? DAILY_CAP;
    const digest = createHash("sha256").update(input.token).digest("hex");
    // UTC calendar window, bounded to 14 daily aggregates, at most 200 accepted per day.
    const deadline = performance.now() + 4_500;
    for (let i=0; i<8 && performance.now() < deadline; i++) {
      const record = await store.read();
      const time = now();
      const today = dateKey(time);
      const days = structuredClone(withinWindow(record?.value.days ?? [], time));
      if (days.some((day) => day.tokenDigests.includes(digest))) return { duplicate: true };
      let day = days.find((d) => d.date === today);
      if (!day) {
        day = { date: today, counts: emptyCounts(), tokenDigests: [] };
        days.push(day);
      }
      if (day.counts.sampleSize >= dailyCap) throw new FeedbackStoreError("daily_cap");
      day.tokenDigests.push(digest);
      countResponse(day.counts, input);
      const next: FeedbackLedger = { version: 1, days };
      if (await store.write(next, record?.etag ?? null)) return { duplicate: false };
      await new Promise((r) => setTimeout(r, 10 + Math.floor(Math.random()*20)));
    }
  } catch (error) {
    if (error instanceof FeedbackStoreError) throw error;
  }
  throw new FeedbackStoreError("unavailable");
}

export async function readFeedbackSummary(options?: { store: FeedbackAdapter; scope: "production" | "preview"; now?: () => Date }): Promise<FeedbackSummary> {
  try {
    const scope = options?.scope ?? scopeFromEnv();
    const store = options?.store ?? adapterForScope(scope);
    const date = options?.now?.() ?? new Date();
    const record = await store.read();
    const days = withinWindow(record?.value.days ?? [], date);
    const counts = emptyCounts();
    for (const day of days) mergeCounts(counts, day.counts);
    return { scope, ...windowFor(date), counts,
      attemptedStarts: counts.started.yes + counts.started.no,
      started: counts.started.yes,
      durationResponses: counts.duration.fit + counts.duration.too_short + counts.duration.too_long,
      durationFit: counts.duration.fit, positiveReturnIntent: counts.returnIntent.yes,
    };
  } catch {
    throw new FeedbackStoreError("unavailable");
  }
}
