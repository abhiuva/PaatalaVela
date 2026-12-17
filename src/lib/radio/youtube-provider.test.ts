import { beforeEach, describe, expect, it, vi } from "vitest";
import { generateManifest } from "./youtube-provider";
import { channels } from "@/data/channels";

describe("standalone YouTube provider safety", () => {
  beforeEach(() => { process.env.YOUTUBE_API_KEY = "local-test-key"; });

  it("skips metadata calls when search returns no IDs", async () => {
    const fetcher = vi.fn(async () => Response.json({ items: [] })) as unknown as typeof fetch;
    const result = await generateManifest(fetcher);
    expect(result.channels).toHaveLength(channels.length);
    expect(fetcher).toHaveBeenCalledTimes(channels.length);
    expect(vi.mocked(fetcher).mock.calls.every(([url]) => String(url).includes("/search"))).toBe(true);
  });

  it("deduplicates candidates and keeps only processed public embeddable videos allowed in India", async () => {
    const fetcher = vi.fn(async (input: URL | RequestInfo) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/search")) {
        const title = url.searchParams.get("q") ?? "official song";
        return Response.json({ items: [
          { id: { videoId: "aaaaaaaaaaa" }, snippet: { title, description: title, channelTitle: "Official" } },
          { id: { videoId: "aaaaaaaaaaa" }, snippet: { title, description: title, channelTitle: "Duplicate" } },
          { id: { videoId: "bbbbbbbbbbb" }, snippet: { title, description: title, channelTitle: "Blocked" } },
        ] });
      }
      expect(url.searchParams.get("id")).toBe("aaaaaaaaaaa,bbbbbbbbbbb");
      return Response.json({ items: [
        { id: "aaaaaaaaaaa", contentDetails: { duration: "PT3M", regionRestriction: { allowed: ["IN"] } }, status: { embeddable: true, privacyStatus: "public", uploadStatus: "processed" } },
        { id: "bbbbbbbbbbb", contentDetails: { duration: "PT3M", regionRestriction: { blocked: ["IN"] } }, status: { embeddable: true, privacyStatus: "public", uploadStatus: "processed" } },
      ] });
    }) as unknown as typeof fetch;
    const result = await generateManifest(fetcher);
    expect(result.channels.every((channel) => channel.songs.length === 1 && channel.songs[0].youtubeVideoId === "aaaaaaaaaaa")).toBe(true);
  });
});
