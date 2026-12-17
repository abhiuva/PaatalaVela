import "server-only";
import { randomUUID } from "node:crypto";
import { channels } from "@/data/channels";
import { channelProfiles, scoreMetadata } from "./profiles";
import { validateManifest } from "./manifest";
import type { PlaylistManifest } from "./standalone-types";
import type { Song } from "@/types/radio";

type Snippet = { title?: string; description?: string; channelTitle?: string; thumbnails?: { high?: { url?: string } } };
type SearchItem = { id?: { videoId?: string }; snippet?: Snippet };
type VideoItem = { id?: string; snippet?: Snippet; contentDetails?: { duration?: string; regionRestriction?: { allowed?: string[]; blocked?: string[] } }; status?: { embeddable?: boolean; privacyStatus?: string; uploadStatus?: string } };
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const isoDuration = (value = "") => { const match = value.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/); return match ? Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0) : 0; };

async function providerFetch(fetcher: typeof fetch, url: URL) {
  const controller = new AbortController(); const deadline = setTimeout(() => controller.abort(), 8_000);
  try { return await fetcher(url, { signal: controller.signal }); } finally { clearTimeout(deadline); }
}

export function parseYouTubeVideoId(input: string) {
  const trimmed = input.trim(); if (VIDEO_ID.test(trimmed)) return trimmed;
  try { const url = new URL(trimmed); if (!["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"].includes(url.hostname)) return null; const id = url.hostname === "youtu.be" ? url.pathname.split("/")[1] : url.searchParams.get("v") ?? (url.pathname.startsWith("/shorts/") ? url.pathname.split("/")[2] : null); return id && VIDEO_ID.test(id) ? id : null; } catch { return null; }
}

function usable(item: VideoItem, min = 30, max = 7200) {
  const duration = isoDuration(item.contentDetails?.duration); const restriction = item.contentDetails?.regionRestriction;
  return Boolean(item.id && item.status?.embeddable && item.status.privacyStatus === "public" && item.status.uploadStatus === "processed" && (!restriction?.allowed || restriction.allowed.includes("IN")) && !restriction?.blocked?.includes("IN") && duration >= min && duration <= max);
}

async function videos(ids: string[], fetcher: typeof fetch, part = "snippet,contentDetails,status") {
  const key = process.env.YOUTUBE_API_KEY; if (!key) throw new Error("YOUTUBE_API_KEY is not configured; existing data was preserved.");
  const url = new URL("https://www.googleapis.com/youtube/v3/videos"); url.search = new URLSearchParams({ part, id: ids.join(","), key }).toString();
  const response = await providerFetch(fetcher, url); if (!response.ok) throw new Error("YouTube metadata validation failed."); return ((await response.json()) as { items?: VideoItem[] }).items ?? [];
}

export async function validateManualSong(input: string, channelSlug: string, languageCode: string, displayTitle?: string, fetcher: typeof fetch = fetch): Promise<Song> {
  const id = parseYouTubeVideoId(input); if (!id) throw new Error("Use a supported YouTube URL or 11-character video ID.");
  const item = (await videos([id], fetcher))[0]; if (!item || !usable(item)) throw new Error("Video must be public, processed, embeddable in India, and between 30 seconds and 2 hours.");
  const sourceTitle = item.snippet?.title?.trim() || "Untitled"; const title = displayTitle?.trim() || sourceTitle; if (title.length > 160) throw new Error("Display title must be 160 characters or fewer.");
  return { id: `yt-${id}`, title, film: "YouTube", year: new Date().getUTCFullYear(), singers: [item.snippet?.channelTitle ?? "Unknown"], composer: "", thumbnailUrl: item.snippet?.thumbnails?.high?.url ?? null, story: null, context: title === sourceTitle ? null : `Source title: ${sourceTitle}`, languageCode, eraCode: "unknown", moods: [], occasions: [], youtubeVideoId: id, durationSeconds: isoDuration(item.contentDetails?.duration), assignmentId: `${channelSlug}-${id}`, embedStatus: "available", sequence: 0 };
}

export async function generateManifest(baseOrFetcher?: PlaylistManifest | typeof fetch, suppliedFetcher: typeof fetch = fetch): Promise<PlaylistManifest> {
  const base = typeof baseOrFetcher === "function" ? undefined : baseOrFetcher;
  const fetcher = typeof baseOrFetcher === "function" ? baseOrFetcher : suppliedFetcher;
  if (!process.env.YOUTUBE_API_KEY) throw new Error("YOUTUBE_API_KEY is not configured; the current draft was preserved.");
  const source: PlaylistManifest["channels"] = base?.channels ?? channels.map((channel) => ({ slug: channel.slug, name: channel.name, scheduled: channel.scheduled, languageCode: channel.languageCode, songs: [] })); const generatedAt = new Date().toISOString();
  const result: PlaylistManifest = { schemaVersion: 1, version: `${generatedAt}-${randomUUID().slice(0, 8)}`, generatedAt, publishedAt: null, channels: [] };
  for (const channel of source) {
    const profile = channelProfiles.find((item) => item.channelSlug === channel.slug); const query = channel.youtubeQuery || profile?.query; if (!query) { result.channels.push(channel); continue; }
    const searchUrl = new URL("https://www.googleapis.com/youtube/v3/search"); searchUrl.search = new URLSearchParams({ part: "snippet", type: "video", maxResults: "25", q: query, key: process.env.YOUTUBE_API_KEY! }).toString();
    const response = await providerFetch(fetcher, searchUrl); if (!response.ok) throw new Error(`YouTube search failed for ${channel.slug}.`); const candidates = ((await response.json()) as { items?: SearchItem[] }).items ?? [];
    const ids = [...new Set(candidates.map((item) => item.id?.videoId).filter((id): id is string => Boolean(id && VIDEO_ID.test(id))))]; const details = new Map((ids.length ? await videos(ids, fetcher, "contentDetails,status") : []).map((item) => [item.id, item]));
    const excluded = new Set(channel.excludedVideoIds ?? []); const existing = new Set(channel.songs.map((song) => song.youtubeVideoId)); const additions: Song[] = [];
    for (const candidate of candidates) { const id = candidate.id?.videoId, detail = id ? details.get(id) : undefined; if (!id || existing.has(id) || excluded.has(id) || !detail || !usable(detail, profile?.minDurationSeconds ?? 90, profile?.maxDurationSeconds ?? 900)) continue; if (profile && scoreMetadata(profile, candidate.snippet?.title ?? "", candidate.snippet?.description ?? "") <= 0) continue; existing.add(id); additions.push({ id: `yt-${id}`, title: candidate.snippet?.title ?? "Untitled", film: "YouTube", year: new Date().getUTCFullYear(), singers: [candidate.snippet?.channelTitle ?? "Unknown"], composer: "", thumbnailUrl: candidate.snippet?.thumbnails?.high?.url ?? null, story: null, context: null, languageCode: channel.languageCode ?? "multi", eraCode: "unknown", moods: [], occasions: [], youtubeVideoId: id, durationSeconds: isoDuration(detail.contentDetails?.duration), assignmentId: `${channel.slug}-${id}`, embedStatus: "available", sequence: channel.songs.length + additions.length }); }
    result.channels.push({ ...channel, songs: [...channel.songs, ...additions].map((song, sequence) => ({ ...song, sequence })) });
  }
  return validateManifest(result);
}
