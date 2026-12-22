import "server-only";
import { iso8601DurationToSeconds } from "@/lib/youtube/import";
import { reserveMoodBetaSearch, MoodBetaQuotaError } from "@/lib/mood-assistant/beta-quota";
import { selectDurationCandidates } from "@/lib/timeboxed-selection";
import { watchLanguageNames, type WatchRequest, type WatchResponse, type WatchVideo } from "@/lib/watch/types";

const ROOT = "https://www.googleapis.com/youtube/v3";
const LIMIT = 50;
const CACHE_TTL_MS = 300_000;
const CACHE = new Map<string, { videos: WatchVideo[]; expires: number }>();
const PENDING = new Map<string, Promise<WatchVideo[]>>();
const genreQuery = {
  comedy: "comedy sketch official",
  "stand-up": "stand up comedy official",
  "film-comedy": "movie comedy scene official",
};
const genreTerms = {
  comedy: /comedy|funny|humou?r|హాస్య|కామెడీ|कॉमेडी|हास्य|मज़ाक|मजाक/i,
  "stand-up": /stand[ -]?up|స్టాండ్.?అప్|स्टैंड.?अप|स्टैण्ड.?अप/i,
  "film-comedy": /(?:film|movie|scene|cinema|సినిమా|फिल्म|फ़िल्म|सिनेमा).*(?:comedy|funny|హాస్య|కామెడీ|कॉमेडी|हास्य)|(?:comedy|funny|హాస్య|కామెడీ|कॉमेडी|हास्य).*(?:film|movie|scene|cinema|సినిమా|फिल्म|फ़िल्म|सिनेमा)/i,
};
const languageHints = {
  te: /\btelugu\b|[\u0C00-\u0C7F]/i,
  hi: /\bhindi\b|[\u0900-\u097F]/i,
  en: /\benglish\b/i,
};
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
type VideoItem = {
  id: string;
  snippet?: { title?: string; description?: string; channelTitle?: string; defaultAudioLanguage?: string; defaultLanguage?: string; liveBroadcastContent?: string; thumbnails?: { high?: { url?: string } } };
  contentDetails?: { duration?: string; regionRestriction?: { allowed?: string[]; blocked?: string[] } };
  status?: { embeddable?: boolean; privacyStatus?: string; uploadStatus?: string };
};

function candidate(item: VideoItem, genre: WatchRequest["genre"], language: WatchRequest["language"], region: string): WatchVideo | null {
  const snippet = item.snippet;
  const duration = iso8601DurationToSeconds(item.contentDetails?.duration);
  const restriction = item.contentDetails?.regionRestriction;
  if (!VIDEO_ID.test(item.id) || !snippet?.title?.trim() || !duration || duration < 120 || duration > 2700 ||
      item.status?.embeddable !== true || item.status?.privacyStatus !== "public" || item.status?.uploadStatus !== "processed" ||
      (snippet.liveBroadcastContent && snippet.liveBroadcastContent !== "none") ||
      restriction?.blocked?.includes(region) || (restriction?.allowed && !restriction.allowed.includes(region))) return null;
  const audio = snippet.defaultAudioLanguage?.toLowerCase().split("-")[0];
  if (audio && audio !== "und" && audio !== language) return null;
  const text = snippet.title + " " + (snippet.description ?? "");
  const languageHint = audio === language || snippet.defaultLanguage?.toLowerCase().split("-")[0] === language || languageHints[language].test(text);
  if (!languageHint || !genreTerms[genre].test(text)) return null;
  return {
    id: item.id,
    title: snippet.title,
    creator: snippet.channelTitle?.trim() || "YouTube creator",
    durationSeconds: duration,
    thumbnailUrl: snippet.thumbnails?.high?.url ?? null,
  };
}

export async function discoverWatchVideos(input: Pick<WatchRequest, "genre" | "language">, options: {
  key?: string; region?: string; fetcher?: typeof fetch; reserve?: () => Promise<void>;
} = {}): Promise<WatchVideo[]> {
  const key = options.key ?? process.env.YOUTUBE_API_KEY;
  if (!key) throw new Error("WATCH_YOUTUBE_NOT_CONFIGURED");
  const region = options.region?.toUpperCase() ?? "IN";
  const fetcher = options.fetcher ?? fetch;
  const get = async <T>(path: string, params: Record<string, string>): Promise<T> => {
    const url = new URL(ROOT + path);
    url.search = new URLSearchParams({ ...params, key }).toString();
    const response = await fetcher(url, { cache: "no-store", signal: AbortSignal.timeout(2500) });
    if (!response.ok) throw new Error("WATCH_YOUTUBE_FAILED");
    return response.json() as Promise<T>;
  };
  await (options.reserve ?? reserveMoodBetaSearch)();
  const result = await get<{ items?: { id?: { videoId?: string } }[] }>("/search", {
    part: "snippet", type: "video", q: watchLanguageNames[input.language] + " " + genreQuery[input.genre], relevanceLanguage: input.language,
    regionCode: region, videoEmbeddable: "true", videoSyndicated: "true", safeSearch: "strict",
    order: "relevance", maxResults: String(LIMIT),
  });
  const ids = [...new Set((result.items ?? []).map(item => item.id?.videoId).filter((id): id is string => Boolean(id && VIDEO_ID.test(id))))].slice(0, LIMIT);
  if (!ids.length) return [];
  const details = await get<{ items?: VideoItem[] }>("/videos", { part: "snippet,contentDetails,status", id: ids.join(","), regionCode: region });
  const lookup = new Map((details.items ?? []).map(item => [item.id, item]));
  return ids.map(id => lookup.get(id)).flatMap(item => {
    if (!item) return [];
    const video = candidate(item, input.genre, input.language, region);
    return video ? [video] : [];
  });
}

// Bounded controlled genres, no arbitrary prompt or private data. Share the
// production music quota and cache candidate metadata independently of duration.
async function cachedWatchVideos(input: WatchRequest) {
  const key = input.language + ":" + input.genre;
  const hit = CACHE.get(key);
  if (hit && hit.expires > Date.now()) return hit.videos;
  const pending = PENDING.get(key);
  if (pending) return pending;
  const work = discoverWatchVideos(input);
  PENDING.set(key, work);
  try {
    const videos = await work;
    CACHE.set(key, { videos, expires: Date.now() + CACHE_TTL_MS });
    return videos;
  } finally {
    PENDING.delete(key);
  }
}

export async function createWatchSession(input: WatchRequest, discover = cachedWatchVideos): Promise<WatchResponse> {
  const targetSeconds = input.minutes * 60;
  try {
    const excluded = new Set(input.excludeVideoIds);
    const candidates = (await discover(input)).filter(video => !excluded.has(video.id));
    const unique = candidates.filter((video, index) => candidates.findIndex(item => item.id === video.id) === index);
    const videos = selectDurationCandidates(unique, targetSeconds, 12, video => video.durationSeconds);
    const durationSeconds = videos.reduce((total, video) => total + video.durationSeconds, 0);
    return { ok: true, videos, targetSeconds, durationSeconds, fulfilled: durationSeconds >= targetSeconds, ...(!videos.length ? { reason: "no-matches" as const } : {}) };
  } catch (error) {
    return {
      ok: true, videos: [], targetSeconds, durationSeconds: 0, fulfilled: false,
      reason: error instanceof MoodBetaQuotaError ? error.reason : "youtube-unavailable",
    };
  }
}
