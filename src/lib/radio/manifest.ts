import { z } from "zod";
import type { PlaylistManifest } from "./standalone-types";

const id = /^[A-Za-z0-9_-]{11}$/;
const songSchema = z.object({
  id: z.string().min(1), title: z.string().min(1), film: z.string(), year: z.number().int().min(1900).max(2200),
  singers: z.array(z.string()), composer: z.string(), thumbnailUrl: z.string().url().nullable(), story: z.string().nullable(),
  context: z.string().nullable(), languageCode: z.string().min(2), eraCode: z.string(), moods: z.array(z.string()), occasions: z.array(z.string()),
  youtubeVideoId: z.string().regex(id), durationSeconds: z.number().int().min(30).max(7200), assignmentId: z.string().min(1),
  embedStatus: z.literal("available"), sequence: z.number().int().nonnegative(),
}).passthrough();

export const manifestSchema = z.object({
  schemaVersion: z.literal(1), version: z.string().min(1), generatedAt: z.string().datetime(), publishedAt: z.string().datetime().nullable(),
  channels: z.array(z.object({
    slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), name: z.string().trim().min(1).max(80), scheduled: z.boolean(), songs: z.array(songSchema),
    languageCode: z.string().trim().min(2).max(12).optional(), youtubeQuery: z.string().trim().max(160).nullable().optional(),
    excludedVideoIds: z.array(z.string().regex(id)).max(1000).optional(),
  })),
}).superRefine((manifest, context) => {
  const channelSlugs = new Set<string>();
  for (const channel of manifest.channels) {
    if (channelSlugs.has(channel.slug)) context.addIssue({ code: "custom", message: `Duplicate channel ${channel.slug}` });
    channelSlugs.add(channel.slug);
    const ids = new Set<string>();
    for (const song of channel.songs) {
      if (ids.has(song.youtubeVideoId)) context.addIssue({ code: "custom", message: `Duplicate video ${song.youtubeVideoId} in ${channel.slug}` });
      ids.add(song.youtubeVideoId);
    }
  }
});

export function validateManifest(input: unknown): PlaylistManifest {
  return manifestSchema.parse(input) as PlaylistManifest;
}
