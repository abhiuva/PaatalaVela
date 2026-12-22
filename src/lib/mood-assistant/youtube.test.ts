import { afterEach, describe, expect, it, vi } from "vitest";
import { configuredCandidateSourceMode, discoverMoodBetaCandidates, discoverMoodCandidates } from "@/lib/mood-assistant/discovery";
import { moodIntentSchema, type MoodCandidate } from "@/lib/mood-assistant/types";
import { MoodBetaQuotaError } from "@/lib/mood-assistant/beta-quota";
import { fetchBetaYouTubeMoodCandidates, fetchYouTubeMoodCandidates, resetMoodBetaCacheForTests, youtubeMoodDiscoveryLimits } from "@/lib/mood-assistant/youtube";

const VIDEO_ID = "M7lc1UVf-VE";

function intent() {
  return moodIntentSchema.parse({
    moods: ["peaceful"], occasions: ["rain"], languages: ["te"], regions: ["south-india"],
    songCount: 3, confidence: 0.9, clarificationRequired: false, clarificationQuestion: null,
  });
}

function detailsItem(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    snippet: {
      title: "Verified Telugu Song | Official Audio",
      description: "Film: Test Film\nSinger: Test Singer\nMusic: Test Composer",
      channelTitle: "Official Artist",
      publishedAt: "2024-01-01T00:00:00Z",
      thumbnails: { high: { url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` } },
    },
    contentDetails: { duration: "PT3M30S" },
    status: { embeddable: true, privacyStatus: "public", uploadStatus: "processed" },
    ...overrides,
  };
}

function catalogueCandidate(): MoodCandidate {
  return {
    id: "10000000-0000-4000-8000-000000000001", assignmentId: "20000000-0000-4000-8000-000000000001", channelId: "30000000-0000-4000-8000-000000000001",
    title: "Catalogue fallback", film: "Film", year: 2020, singers: ["Singer"], composer: "Composer", thumbnailUrl: null, story: null, context: null,
    languageCode: "te", eraCode: "2020s", moods: ["peaceful"], occasions: ["rain"], energy: "low", valence: "positive", regions: ["south-india"],
    youtubeVideoId: "abcdefghijk", durationSeconds: 180, active: true, embedStatus: "available", classificationConfidence: 1, classificationSource: "editorial",
  };
}

describe("direct YouTube Mood Assistant discovery", () => {
  it("keeps catalogue as the default for missing or invalid source configuration", () => {
    vi.stubEnv("MOOD_CANDIDATE_SOURCE", "");
    expect(configuredCandidateSourceMode()).toBe("catalogue");
    vi.stubEnv("MOOD_CANDIDATE_SOURCE", "unexpected");
    expect(configuredCandidateSourceMode()).toBe("catalogue");
    vi.unstubAllEnvs();
  });

  it("uses one search plus one batched details call with regional and language hints", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ items: [{ id: { videoId: VIDEO_ID } }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ items: [detailsItem(VIDEO_ID)] }), { status: 200 }));

    const candidates = await fetchYouTubeMoodCandidates(intent(), { apiKey: "test-secret", region: "IN", fetcher });

    expect(fetcher).toHaveBeenCalledTimes(youtubeMoodDiscoveryLimits.maxApiCalls);
    const searchUrl = new URL(String(fetcher.mock.calls[0][0]));
    expect(searchUrl.pathname).toBe("/youtube/v3/search");
    expect(searchUrl.searchParams.get("q")).toContain("Telugu peaceful rain");
    expect(searchUrl.searchParams.get("regionCode")).toBe("IN");
    expect(searchUrl.searchParams.get("relevanceLanguage")).toBe("te");
    expect(searchUrl.searchParams.get("videoEmbeddable")).toBe("true");
    expect(searchUrl.searchParams.get("maxResults")).toBe("50");
    const detailsUrl = new URL(String(fetcher.mock.calls[1][0]));
    expect(detailsUrl.pathname).toBe("/youtube/v3/videos");
    expect(detailsUrl.searchParams.get("id")).toBe(VIDEO_ID);
    expect(candidates).toHaveLength(1);
    expect(candidates[0]).toMatchObject({ youtubeVideoId: VIDEO_ID, durationSeconds: 210, embedStatus: "available", channelId: null });
    expect(candidates[0].id).toMatch(/^youtube-song-[0-9a-f]{24}$/);
    expect(candidates[0].assignmentId).not.toBe(VIDEO_ID);
    expect(JSON.stringify(candidates)).not.toContain("test-secret");
  });

  it("rejects invalid, private, unprocessed, region-blocked, durationless and non-embeddable details", async () => {
    const ids = ["validvideo1", "invalid-id!", "privatevid1", "pendingvid1", "blockedvid1", "noduration1", "noembedvid1"];
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ items: ids.map((videoId) => ({ id: { videoId } })) }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ items: [
        detailsItem("validvideo1"),
        detailsItem("privatevid1", { status: { embeddable: true, privacyStatus: "private", uploadStatus: "processed" } }),
        detailsItem("pendingvid1", { status: { embeddable: true, privacyStatus: "public", uploadStatus: "uploaded" } }),
        detailsItem("blockedvid1", { contentDetails: { duration: "PT2M", regionRestriction: { blocked: ["IN"] } } }),
        detailsItem("noduration1", { contentDetails: {} }),
        detailsItem("noembedvid1", { status: { embeddable: false, privacyStatus: "public", uploadStatus: "processed" } }),
      ] }), { status: 200 }));

    const candidates = await fetchYouTubeMoodCandidates(intent(), { apiKey: "key", region: "IN", fetcher });
    expect(candidates.map((candidate) => candidate.youtubeVideoId)).toEqual(["validvideo1"]);
  });

  it.each([
    ["quota response", vi.fn().mockResolvedValue(new Response("quota", { status: 403 }))],
    ["timeout", vi.fn().mockRejectedValue(new DOMException("Timed out", "TimeoutError"))],
  ])("falls back to the catalogue after a %s", async (_label, fetcher) => {
    const result = await discoverMoodCandidates(intent(), {
      mode: "youtube",
      youtube: (value) => fetchYouTubeMoodCandidates(value, { apiKey: "key", fetcher }),
      catalogue: async () => [catalogueCandidate()],
    });
    expect(result.candidates[0].title).toBe("Catalogue fallback");
    expect(result.source).toEqual({ requested: "youtube", used: "catalogue", fallback: true });
  });

  it("falls back to the catalogue when search has no validated results", async () => {
    const result = await discoverMoodCandidates(intent(), {
      mode: "youtube",
      youtube: async () => [],
      catalogue: async () => [catalogueCandidate()],
    });
    expect(result.source).toEqual({ requested: "youtube", used: "catalogue", fallback: true });
  });

  it("combines catalogue and YouTube candidates in hybrid mode without duplicate videos", async () => {
    const catalogue = catalogueCandidate();
    const direct = { ...catalogueCandidate(), id: "40000000-0000-4000-8000-000000000001", youtubeVideoId: VIDEO_ID, title: "Direct" };
    const result = await discoverMoodCandidates(intent(), {
      mode: "hybrid",
      catalogue: async () => [catalogue],
      youtube: async () => [direct, { ...direct, id: "50000000-0000-4000-8000-000000000001" }],
    });
    expect(result.candidates.map((candidate) => candidate.title)).toEqual(["Catalogue fallback", "Direct"]);
    expect(result.source).toEqual({ requested: "hybrid", used: "hybrid", fallback: false });
  });
});

describe("capped Mood Assistant beta discovery", () => {
  afterEach(() => {
    resetMoodBetaCacheForTests();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  function betaOptions() {
    const beforeSearch = vi.fn().mockResolvedValue(undefined);
    const fetcher = vi.fn(async (input: Parameters<typeof fetch>[0]) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      return new Response(JSON.stringify({
        items: url.pathname.endsWith("/search") ? [{ id: { videoId: VIDEO_ID } }] : [detailsItem(VIDEO_ID)],
      }), { status: 200 });
    });
    return { apiKey: "test-key", region: "IN", beforeSearch, fetcher };
  }

  it("coalesces a cache miss and shares only safe candidates without using more quota", async () => {
    const options = betaOptions();
    const [fresh, shared] = await Promise.all([
      fetchBetaYouTubeMoodCandidates(intent(), options),
      fetchBetaYouTubeMoodCandidates({ ...intent(), valence: "positive", regions: [] }, options),
    ]);
    const next = await fetchBetaYouTubeMoodCandidates({ ...intent(), songCount: 8 }, options);
    expect([fresh.cached, shared.cached, next.cached]).toEqual([false, true, true]);
    expect(fresh.candidates[0].youtubeVideoId).toBe(VIDEO_ID);
    expect(shared.candidates[0]).toMatchObject({ valence: "positive", regions: [] });
    expect(options.fetcher).toHaveBeenCalledTimes(2);
    expect(options.beforeSearch).toHaveBeenCalledTimes(1);
  });

  it("expires candidate cache in five minutes and never caches arbitrary artist constraints", async () => {
    const time = vi.spyOn(Date, "now");
    const options = betaOptions();
    time.mockReturnValue(1_000);
    await fetchBetaYouTubeMoodCandidates(intent(), options);
    time.mockReturnValue(301_000);
    expect((await fetchBetaYouTubeMoodCandidates(intent(), options)).cached).toBe(false);
    const personalized = { ...intent(), singers: ["Uncached Artist"] };
    await fetchBetaYouTubeMoodCandidates(personalized, options);
    await fetchBetaYouTubeMoodCandidates(personalized, options);
    expect(options.beforeSearch).toHaveBeenCalledTimes(4);
  });

  it("reserves quota immediately before the search and never calls YouTube without it", async () => {
    const options = betaOptions();
    options.beforeSearch.mockRejectedValue(new MoodBetaQuotaError("daily-cap"));
    await expect(fetchBetaYouTubeMoodCandidates(intent(), options)).rejects.toMatchObject({ reason: "daily-cap" });
    expect(options.fetcher).not.toHaveBeenCalled();
    options.beforeSearch.mockResolvedValue(undefined);
    expect((await fetchBetaYouTubeMoodCandidates(intent(), options)).cached).toBe(false);
    expect(options.beforeSearch.mock.invocationCallOrder[1]).toBeLessThan(options.fetcher.mock.invocationCallOrder[0]);
  });

  it.each([
    ["daily-cap", new MoodBetaQuotaError("daily-cap")],
    ["protection-unavailable", new MoodBetaQuotaError("protection-unavailable")],
    ["youtube-unavailable", new Error("upstream")],
  ])("returns a safe empty fallback without Supabase for %s", async (reason, error) => {
    const result = await discoverMoodBetaCandidates(intent(), {
      youtube: vi.fn().mockRejectedValue(error), catalogue: vi.fn().mockRejectedValue(new Error("Supabase absent")),
    });
    expect(result).toEqual({ candidates: [], source: { requested: "youtube", used: "none", fallback: true, reason } });
  });

  it("uses the configured catalogue when it is available, and otherwise distinguishes an empty search", async () => {
    const youtube = vi.fn().mockResolvedValue({ candidates: [], cached: false });
    const result = await discoverMoodBetaCandidates(intent(), { youtube, catalogue: async () => [catalogueCandidate()] });
    expect(result.source).toEqual({ requested: "youtube", used: "catalogue", fallback: true, reason: "no-matches" });
    expect(result.candidates).toHaveLength(1);
  });
});
