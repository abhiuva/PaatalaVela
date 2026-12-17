import type { Channel, Song } from "@/types/radio";

export type PlaylistManifest = {
  schemaVersion: 1;
  version: string;
  generatedAt: string;
  publishedAt: string | null;
  channels: Array<Pick<Channel, "slug" | "name" | "scheduled"> & {
    songs: Song[];
    languageCode?: string;
    youtubeQuery?: string | null;
    excludedVideoIds?: string[];
  }>;
};

export type LiveState =
  | { active: false; endedAt: string | null }
  | {
      active: true;
      sessionId: string;
      startedAt: string;
      manifest: PlaylistManifest;
      pendingManifest: PlaylistManifest | null;
      pendingEffectiveAt: string | null;
    };

export type LivePosition = {
  active: true;
  sessionId: string;
  manifestVersion: string;
  serverTime: string;
  channelSlug: string;
  song: Song;
  offsetSeconds: number;
  resyncAfterMs: number;
};
