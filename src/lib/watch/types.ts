import { z } from "zod";

export const watchRequestSchema = z.object({
  meal: z.enum(["lunch", "dinner"]),
  genre: z.enum(["comedy", "stand-up", "film-comedy"]),
  minutes: z.union([z.literal(15), z.literal(30), z.literal(45)]),
  language: z.enum(["te", "hi", "en"]),
  excludeVideoIds: z.array(z.string().regex(/^[A-Za-z0-9_-]{11}$/)).max(50).default([]),
}).strict();
export type WatchRequest = z.infer<typeof watchRequestSchema>;
export const watchLanguageNames: Record<WatchRequest["language"], string> = { te: "Telugu", hi: "Hindi", en: "English" };
export type WatchVideo = {
  id: string;
  title: string;
  creator: string;
  durationSeconds: number;
  thumbnailUrl: string | null;
};
export type WatchResponse = {
  ok: true;
  videos: WatchVideo[];
  durationSeconds: number;
  targetSeconds: number;
  fulfilled: boolean;
  reason?: "daily-cap" | "protection-unavailable" | "youtube-unavailable" | "no-matches";
};
