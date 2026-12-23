import { z } from "zod";

export const deviceOptions = ["iphone_safari", "android_chrome", "other_mobile", "desktop", "unknown"] as const;
export const modeOptions = ["listen", "watch", "radio", "originals", "not_tried"] as const;
export const startOptions = ["yes", "no", "untried"] as const;
export const relevanceOptions = ["good", "mixed", "poor", "not_applicable"] as const;
export const durationOptions = ["fit", "too_short", "too_long", "not_applicable"] as const;
export const returnOptions = ["yes", "maybe", "no"] as const;
export const themeOptions = ["none", "playback", "duration", "relevance", "navigation", "language", "accessibility", "other"] as const;

export const labels = {
  iphone_safari: "iPhone Safari", android_chrome: "Android Chrome", other_mobile: "Other mobile browser", desktop: "Desktop / laptop browser", unknown: "Not sure",
  listen: "Listen", watch: "Watch", radio: "Live Radio", originals: "Originals", not_tried: "Not tried yet",
  yes: "Yes", no: "No", untried: "Not attempted", good: "Good match", mixed: "Mixed match", poor: "Poor match",
  not_applicable: "Not applicable / not generated", fit: "Met or slightly exceeded my target", too_short: "Too short", too_long: "Too long for my needs",
  maybe: "Maybe", none: "No extra issue", playback: "Playback or buffering", duration: "Session duration", relevance: "Content relevance",
  navigation: "Navigation or controls", language: "Language choice", accessibility: "Accessibility or layout", other: "Other issue",
} as const;

export const feedbackInput = z.object({
  consent: z.literal(true),
  token: z.string().uuid(),
  device: z.enum(deviceOptions),
  mode: z.enum(modeOptions),
  started: z.enum(startOptions),
  relevance: z.enum(relevanceOptions),
  duration: z.enum(durationOptions),
  returnIntent: z.enum(returnOptions),
  theme: z.enum(themeOptions),
}).strict().refine((v) => v.mode !== "not_tried" || (v.started === "untried" && v.relevance === "not_applicable" && v.duration === "not_applicable"),
  { message: "No attempted experience reported." });

export type FeedbackInput = z.infer<typeof feedbackInput>;

export type FeedbackCounts = {
  sampleSize: number;
  device: Record<(typeof deviceOptions)[number], number>;
  mode: Record<(typeof modeOptions)[number], number>;
  started: Record<(typeof startOptions)[number], number>;
  relevance: Record<(typeof relevanceOptions)[number], number>;
  duration: Record<(typeof durationOptions)[number], number>;
  returnIntent: Record<(typeof returnOptions)[number], number>;
  theme: Record<(typeof themeOptions)[number], number>;
};
export const countFields = ["device", "mode", "started", "relevance", "duration", "returnIntent", "theme"] as const;

function zeros<T extends readonly string[]>(values: T): Record<T[number], number> {
  return Object.fromEntries(values.map((key) => [key, 0])) as Record<T[number], number>;
}
export function emptyCounts(): FeedbackCounts {
  return { sampleSize: 0, device: zeros(deviceOptions), mode: zeros(modeOptions), started: zeros(startOptions),
    relevance: zeros(relevanceOptions), duration: zeros(durationOptions), returnIntent: zeros(returnOptions), theme: zeros(themeOptions) };
}
export function countResponse(counts: FeedbackCounts, input: FeedbackInput) {
  counts.sampleSize += 1;
  for (const field of countFields) {
    const metric = counts[field] as Record<string, number>;
    metric[input[field]] += 1;
  }
}
export function mergeCounts(counts: FeedbackCounts, item: FeedbackCounts) {
  counts.sampleSize += item.sampleSize;
  for (const field of countFields) {
    const metric = counts[field] as Record<string, number>;
    for (const [key, value] of Object.entries(item[field])) metric[key] += value;
  }
}
export const DAILY_CAP = 200;
export const WINDOW_DAYS = 14;
const count = z.number().int().min(0).max(DAILY_CAP);
const countsSchema = z.object({
  sampleSize: count, device: z.record(z.enum(deviceOptions), count), mode: z.record(z.enum(modeOptions), count),
  started: z.record(z.enum(startOptions), count), relevance: z.record(z.enum(relevanceOptions), count),
  duration: z.record(z.enum(durationOptions), count), returnIntent: z.record(z.enum(returnOptions), count),
  theme: z.record(z.enum(themeOptions), count),
}).strict().refine((v) => countFields.every((field) => Object.values(v[field]).reduce((a,b) => a+b,0) === v.sampleSize));
export const ledgerSchema = z.object({
  version: z.literal(1),
  days: z.array(z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    // Random per-submission token digests only, not browser/session identifiers.
    tokenDigests: z.array(z.string().regex(/^[a-f0-9]{64}$/)).max(DAILY_CAP),
    counts: countsSchema,
  }).strict().refine((v) => v.tokenDigests.length === v.counts.sampleSize && new Set(v.tokenDigests).size === v.tokenDigests.length)).max(WINDOW_DAYS),
}).strict().refine((v) => new Set(v.days.map((d) => d.date)).size === v.days.length);
export type FeedbackLedger = z.infer<typeof ledgerSchema>;

export type FeedbackSummary = {
  scope: "production" | "preview";
  windowStart: string;
  windowEnd: string;
  counts: FeedbackCounts;
  attemptedStarts: number;
  started: number;
  durationResponses: number;
  durationFit: number;
  positiveReturnIntent: number;
};

// Client only uses this simple rule to translate an optional note into a coarse theme.
// The actual typed text is never transmitted or stored.
export function classifyFeedbackNote(note: string): FeedbackInput["theme"] {
  if (!note.trim()) return "none";
  if (/buffer|stuck|load|fail|playback|not play|won['’]t play|error|audio/i.test(note)) return "playback";
  if (/duration|minutes?|too long|too short|time fit/i.test(note)) return "duration";
  if (/language|telugu|hindi|english/i.test(note)) return "language";
  if (/accessib|font|size|contrast|overflow|screen|read/i.test(note)) return "accessibility";
  if (/navigation|button|search|control|click|tap|find/i.test(note)) return "navigation";
  if (/match|relevan|song|genre|video|content/i.test(note)) return "relevance";
  return "other";
}
