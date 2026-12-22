import { describe, expect, it, vi } from "vitest";
import { createWatchSession, discoverWatchVideos } from "@/lib/watch/service";
import { MoodBetaQuotaError } from "@/lib/mood-assistant/beta-quota";
import type { WatchRequest, WatchVideo } from "@/lib/watch/types";

const request: WatchRequest = { meal: "dinner", genre: "comedy", minutes: 30, language: "te", excludeVideoIds: [] };
const video = (id: string, minutes: number): WatchVideo => ({ id, title: id, creator: "Creator", thumbnailUrl: null, durationSeconds: minutes * 60 });
const item = (id: string, overrides = {}) => ({
  id, snippet: { title: "Telugu Comedy Sketch", channelTitle: "Creator", defaultAudioLanguage: "te", liveBroadcastContent: "none" },
  contentDetails: { duration: "PT12M" }, status: { privacyStatus: "public", uploadStatus: "processed", embeddable: true }, ...overrides,
});

describe("Watch meal break service", () => {
  it("prefers the smallest over-target duration, not a closer undershoot", async () => {
    const result = await createWatchSession(request, async () => [video("a", 29), video("b", 31), video("c", 33)]);
    expect(result.fulfilled).toBe(true);
    expect(result.durationSeconds).toBe(31 * 60);
    expect(result.videos.map(video => video.id)).toEqual(["b"]);
  });
  it("finds a combined exact session from unique videos excluding previous picks", async () => {
    const result = await createWatchSession({...request, excludeVideoIds: ["old"]}, async () => [video("old", 30), video("a", 12), video("a", 12), video("b", 9), video("c", 9)]);
    expect(result.durationSeconds).toBe(30 * 60);
    expect(result.videos.map(video => video.id)).toEqual(["a", "b", "c"]);
  });
  it("marks a shorter session as unfulfilled", async () => {
    const result = await createWatchSession(request, async () => [video("a", 12)]);
    expect(result.fulfilled).toBe(false);
    expect(result.durationSeconds).toBe(720);
  });
  it("fails closed when the shared quota is exhausted", async () => {
    const result = await createWatchSession(request, async () => { throw new MoodBetaQuotaError("daily-cap"); });
    expect(result).toMatchObject({ videos: [], fulfilled: false, reason: "daily-cap" });
  });
  it("reserves once and only uses safe, embeddable matching regional video metadata", async () => {
    const ids = ["validvideo1", "privatevid1", "nonembedd01", "otherlng001", "regionblock", "livestream1", "shortvideo1", "wronggenre1"];
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ items: ids.map(videoId => ({ id: { videoId } })) })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ items: [
        item(ids[0]), item(ids[1], { status: { privacyStatus: "private", uploadStatus: "processed", embeddable: true } }),
        item(ids[2], { status: { privacyStatus: "public", uploadStatus: "processed", embeddable: false } }),
        item(ids[3], { snippet: { title: "Tamil comedy", defaultAudioLanguage: "ta" } }),
        item(ids[4], { contentDetails: { duration: "PT12M", regionRestriction: { blocked: ["IN"] } } }),
        item(ids[5], { snippet: { title: "Telugu Comedy Live", liveBroadcastContent: "live" } }),
        item(ids[6], { contentDetails: { duration: "PT30S" } }),
        item(ids[7], { snippet: { title: "Telugu devotional music", defaultAudioLanguage: "te" } }),
      ] })));
    const reserve = vi.fn().mockResolvedValue(undefined);
    const videos = await discoverWatchVideos(request, { key: "fake-key", fetcher, reserve });
    expect(reserve).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledTimes(2);
    const params = new URL(String(fetcher.mock.calls[0][0])).searchParams;
    expect(params.get("safeSearch")).toBe("strict");
    expect(params.get("videoEmbeddable")).toBe("true");
    expect(params.get("q")).toEqual("Telugu comedy sketch official");
    expect(videos.map(video => video.id)).toEqual([ids[0]]);
  });
  it.each([["hi", "Hindi", "hi-IN"], ["en", "English", "en-US"]] as const)("uses the selected %s language and excludes conflicting audio", async (language, label, audio) => {
    const ids = ["validvideo1", "otherlng001", "metadatano1"];
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ items: ids.map(videoId => ({ id: { videoId } })) })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ items: [
        item(ids[0], { snippet: { title: label + " Comedy", defaultAudioLanguage: audio } }),
        item(ids[1], { snippet: { title: label + " Comedy", defaultAudioLanguage: "te" } }),
        item(ids[2], { snippet: { title: label + " comedy sketch" } }),
      ] })));
    const reserve = vi.fn().mockResolvedValue(undefined);
    const result = await discoverWatchVideos({ ...request, language }, { key: "fake", reserve, fetcher });
    const params = new URL(String(fetcher.mock.calls[0][0])).searchParams;
    expect(params.get("relevanceLanguage")).toBe(language);
    expect(params.get("q")).toBe(label + " comedy sketch official");
    expect(result.map(video => video.id)).toEqual([ids[0], ids[2]]);
    expect(reserve).toHaveBeenCalledTimes(1);
  });
  it("does not call YouTube when quota protection rejects", async () => {
    const fetcher = vi.fn();
    const reserve = vi.fn().mockRejectedValue(new MoodBetaQuotaError("daily-cap"));
    await expect(discoverWatchVideos(request, { key: "fake", fetcher, reserve })).rejects.toMatchObject({ reason: "daily-cap" });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
