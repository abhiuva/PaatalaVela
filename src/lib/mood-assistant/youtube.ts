import "server-only";

import { createHash } from "node:crypto";
import type { LanguageCode } from "@/lib/catalogue/taxonomy";
import { iso8601DurationToSeconds, suggestSongMetadata, type YouTubeVideoApiItem } from "@/lib/youtube/import";
import type { MoodCandidate, MoodIntent } from "@/lib/mood-assistant/types";

const YOUTUBE_API_ROOT = "https://www.googleapis.com/youtube/v3";
const MAX_SEARCH_RESULTS = 50;
const REQUEST_TIMEOUT_MS = 2_500;

type SearchResponse = {
  items?: Array<{ id?: { videoId?: string } }>;
};

type VideoDetailsItem = YouTubeVideoApiItem & {
  contentDetails?: YouTubeVideoApiItem["contentDetails"] & {
    regionRestriction?: { allowed?: string[]; blocked?: string[] };
  };
};

type VideoDetailsResponse = { items?: VideoDetailsItem[] };

const languageNames: Record<LanguageCode, string> = {
  te: "Telugu",
  hi: "Hindi",
  en: "English",
  ta: "Tamil",
  ml: "Malayalam",
};

function stablePlaybackIdentity(scope: "song" | "assignment", videoId: string) {
  const digest = createHash("sha256").update(`cassetteplay:mood-youtube:${scope}:${videoId}`).digest("hex").slice(0, 24);
  return `youtube-${scope}-${digest}`;
}

function normalizedRegion(region: string | undefined) {
  return region?.trim().toUpperCase().match(/^[A-Z]{2}$/)?.[0] ?? "IN";
}

function queryForIntent(intent: MoodIntent) {
  const terms = [
    ...intent.languages.map((code) => languageNames[code]),
    ...intent.moods.map((value) => value.replaceAll("-", " ")),
    ...intent.occasions.map((value) => value.replaceAll("-", " ")),
    ...intent.eras,
    ...intent.singers,
    ...intent.composers,
    "official song",
  ];
  return [...new Set(terms)].join(" ").slice(0, 240);
}

function eraForYear(year: number) {
  if (year < 1990) return "1980s";
  if (year < 2000) return "1990s";
  if (year < 2010) return "2000s";
  if (year < 2020) return "2010s";
  return "2020s";
}

function isPlayable(item: VideoDetailsItem, region: string) {
  const durationSeconds = iso8601DurationToSeconds(item.contentDetails?.duration);
  const restriction = item.contentDetails?.regionRestriction;
  const regionAllowed = !restriction?.allowed || restriction.allowed.includes(region);
  const regionBlocked = restriction?.blocked?.includes(region) ?? false;
  return /^[A-Za-z0-9_-]{11}$/.test(item.id)
    && Boolean(item.snippet?.title?.trim())
    && item.status?.embeddable === true
    && item.status?.privacyStatus === "public"
    && item.status?.uploadStatus === "processed"
    && Boolean(durationSeconds && durationSeconds > 0)
    && regionAllowed
    && !regionBlocked;
}

function thumbnail(item: VideoDetailsItem) {
  const thumbnails = item.snippet?.thumbnails;
  return thumbnails?.maxres?.url ?? thumbnails?.standard?.url ?? thumbnails?.high?.url ?? thumbnails?.medium?.url ?? thumbnails?.default?.url ?? null;
}

function mapCandidate(item: VideoDetailsItem, intent: MoodIntent, searchIndex: number): MoodCandidate {
  const title = item.snippet!.title!.trim();
  const description = item.snippet?.description ?? "";
  const suggestions = suggestSongMetadata(title, description);
  const uploader = item.snippet?.channelTitle?.trim() || "YouTube";
  const suggestedYear = Number(suggestions.releaseYear);
  const publishedYear = Number(item.snippet?.publishedAt?.slice(0, 4));
  const year = Number.isInteger(suggestedYear) && suggestedYear > 0 ? suggestedYear : Number.isInteger(publishedYear) ? publishedYear : 2020;
  const languageCode = intent.languages[0] ?? "und";
  return {
    id: stablePlaybackIdentity("song", item.id),
    assignmentId: stablePlaybackIdentity("assignment", item.id),
    channelId: null,
    title: suggestions.title || title,
    film: suggestions.film || uploader,
    year,
    singers: suggestions.singers ? suggestions.singers.split(/,|&/).map((value) => value.trim()).filter(Boolean) : [uploader],
    composer: suggestions.composer || uploader,
    thumbnailUrl: thumbnail(item),
    story: null,
    context: "Discovered from YouTube for this Mood Assistant request.",
    languageCode,
    eraCode: intent.eras[0] ?? eraForYear(year),
    moods: intent.moods,
    occasions: intent.occasions,
    energy: intent.energy,
    valence: intent.valence,
    regions: intent.regions,
    youtubeVideoId: item.id,
    durationSeconds: iso8601DurationToSeconds(item.contentDetails?.duration),
    active: true,
    embedStatus: "available",
    classificationConfidence: Math.max(0.5, 0.99 - searchIndex * 0.01),
    classificationSource: null,
  };
}

async function youtubeJson<T>(url: URL, fetcher: typeof fetch) {
  const response = await fetcher(url, { cache: "no-store", signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (!response.ok) throw new Error("MOOD_YOUTUBE_REQUEST_FAILED");
  return response.json() as Promise<T>;
}

export async function fetchYouTubeMoodCandidates(
  intent: MoodIntent,
  options: { apiKey?: string; region?: string; fetcher?: typeof fetch; beforeSearch?: () => Promise<void> } = {},
): Promise<MoodCandidate[]> {
  const apiKey = options.apiKey ?? process.env.YOUTUBE_API_KEY;
  if (!apiKey) throw new Error("MOOD_YOUTUBE_NOT_CONFIGURED");
  const fetcher = options.fetcher ?? fetch;
  const region = normalizedRegion(options.region ?? process.env.MOOD_YOUTUBE_REGION);
  const language = intent.languages[0];
  const searchUrl = new URL(`${YOUTUBE_API_ROOT}/search`);
  searchUrl.search = new URLSearchParams({
    part: "snippet",
    type: "video",
    videoCategoryId: "10",
    videoEmbeddable: "true",
    videoSyndicated: "true",
    safeSearch: "moderate",
    order: "relevance",
    maxResults: String(MAX_SEARCH_RESULTS),
    regionCode: region,
    ...(language ? { relevanceLanguage: language } : {}),
    q: queryForIntent(intent),
    key: apiKey,
  }).toString();
  if (options.beforeSearch) await options.beforeSearch();
  const search = await youtubeJson<SearchResponse>(searchUrl, fetcher);
  const ids = [...new Set((search.items ?? []).map((item) => item.id?.videoId).filter((id): id is string => Boolean(id && /^[A-Za-z0-9_-]{11}$/.test(id))))].slice(0, MAX_SEARCH_RESULTS);
  if (ids.length === 0) return [];

  const detailsUrl = new URL(`${YOUTUBE_API_ROOT}/videos`);
  detailsUrl.search = new URLSearchParams({
    part: "snippet,contentDetails,status",
    id: ids.join(","),
    regionCode: region,
    key: apiKey,
  }).toString();
  const details = await youtubeJson<VideoDetailsResponse>(detailsUrl, fetcher);
  const byId = new Map((details.items ?? []).map((item) => [item.id, item]));
  return ids
    .map((id) => byId.get(id))
    .filter((item): item is VideoDetailsItem => Boolean(item && isPlayable(item, region)))
    .map((item, index) => mapCandidate(item, intent, index));
}

export const youtubeMoodDiscoveryLimits = {
  maxSearchResults: MAX_SEARCH_RESULTS,
  maxApiCalls: 2,
  requestTimeoutMs: REQUEST_TIMEOUT_MS,
} as const;

type BetaYouTubeOptions = { apiKey?: string; region?: string; fetcher?: typeof fetch; beforeSearch: () => Promise<void> };
type CacheEntry = { candidates: MoodCandidate[]; expiresAt: number };
const BETA_CACHE_TTL_MS = 5 * 60_000;
const BETA_CACHE_MAX_KEYS = 64;
const betaCache = new Map<string, CacheEntry>();
const betaInFlight = new Map<string, Promise<MoodCandidate[]>>();

function betaCacheKey(intent: MoodIntent, region: string) {
  // A person constraint can be arbitrary input. Don't cache that query at all.
  if (intent.singers.length || intent.composers.length) return null;
  return createHash("sha256").update(JSON.stringify([region, intent.languages[0] ?? "", queryForIntent(intent)])).digest("hex");
}

function rebindCachedCandidates(candidates: readonly MoodCandidate[], intent: MoodIntent): MoodCandidate[] {
  // The same search parameters can be shared, but user-specific ranking fields cannot.
  return candidates.map((candidate) => ({
    ...candidate,
    singers: [...candidate.singers],
    languageCode: intent.languages[0] ?? "und",
    moods: [...intent.moods],
    occasions: [...intent.occasions],
    energy: intent.energy,
    valence: intent.valence,
    regions: [...intent.regions],
  }));
}

/** Per-instance cache. It holds only mapped results and short-lived taxonomy/hash keys, never raw prompts or credentials. */
export async function fetchBetaYouTubeMoodCandidates(intent: MoodIntent, options: BetaYouTubeOptions) {
  const region = normalizedRegion(options.region ?? process.env.MOOD_YOUTUBE_REGION);
  const key = betaCacheKey(intent, region);
  const load = () => fetchYouTubeMoodCandidates(intent, { ...options, region });
  const now = Date.now();
  for (const [expiredKey, item] of betaCache) if (item.expiresAt <= now) betaCache.delete(expiredKey);
  if (!key) return { candidates: await load(), cached: false };

  const hit = betaCache.get(key);
  if (hit) {
    betaCache.delete(key);
    betaCache.set(key, hit);
    return { candidates: rebindCachedCandidates(hit.candidates, intent), cached: true };
  }
  const pending = betaInFlight.get(key);
  if (pending) return { candidates: rebindCachedCandidates(await pending, intent), cached: true };
  if (betaInFlight.size >= BETA_CACHE_MAX_KEYS) return { candidates: await load(), cached: false };

  const work = load();
  betaInFlight.set(key, work);
  try {
    const candidates = await work;
    if (betaCache.size >= BETA_CACHE_MAX_KEYS) {
      const oldest = betaCache.keys().next().value;
      if (oldest !== undefined) betaCache.delete(oldest);
    }
    // Store only YouTube metadata; omit inferred context not needed to cache the search.
    betaCache.set(key, {
      candidates: candidates.map((candidate) => ({ ...candidate, energy: null, valence: null, regions: [] })),
      expiresAt: Date.now() + BETA_CACHE_TTL_MS,
    });
    return { candidates: rebindCachedCandidates(candidates, intent), cached: false };
  } finally {
    betaInFlight.delete(key);
  }
}

export function resetMoodBetaCacheForTests() {
  betaCache.clear();
  betaInFlight.clear();
}
