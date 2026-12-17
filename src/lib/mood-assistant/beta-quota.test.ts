import { afterEach, describe, expect, it, vi } from "vitest";
import { getMoodBetaQuotaStatus, moodBetaQuotaDate, reserveMoodBetaSearch, type MoodBetaQuotaStore } from "./beta-quota";

const day = () => new Date("2026-12-17T12:00:00Z");
function concurrentStore() {
  let entry: Awaited<ReturnType<MoodBetaQuotaStore["read"]>> = null;
  let sequence = 0;
  const store: MoodBetaQuotaStore = {
    read: async () => entry,
    compareAndSet: async (value, etag) => {
      if (etag !== (entry?.etag ?? null)) return false;
      entry = { etag: String(++sequence), value };
      return true;
    },
  };
  return store;
}

afterEach(() => vi.unstubAllEnvs());

describe("Mood Assistant beta global search budget", () => {
  it("uses Pacific midnight in both winter and summer", () => {
    expect(moodBetaQuotaDate(new Date("2026-12-17T07:59:00Z"))).toBe("2026-12-16");
    expect(moodBetaQuotaDate(new Date("2026-12-17T08:00:00Z"))).toBe("2026-12-17");
    expect(moodBetaQuotaDate(new Date("2026-07-17T06:59:00Z"))).toBe("2026-07-16");
    expect(moodBetaQuotaDate(new Date("2026-07-17T07:00:00Z"))).toBe("2026-07-17");
  });

  it("does not exceed the cap across concurrent workers", async () => {
    const store = concurrentStore();
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, () => reserveMoodBetaSearch({ store, limit: 3, now: day })),
    );
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(3);
    expect(results.filter((result) => result.status === "rejected").map((result) => result.reason.reason)).toEqual(Array(7).fill("daily-cap"));
    expect((await store.read())?.value).toEqual({ quotaDate: "2026-12-17", used: 3 });
  });

  it("restarts the accounting period without changing the shared key", async () => {
    const store = concurrentStore();
    const now = () => new Date("2026-12-18T08:00:00Z");
    await reserveMoodBetaSearch({ store, limit: 1, now: day });
    await expect(reserveMoodBetaSearch({ store, limit: 1, now: day })).rejects.toMatchObject({ reason: "daily-cap" });
    await reserveMoodBetaSearch({ store, limit: 1, now });
    expect((await store.read())?.value).toEqual({ quotaDate: "2026-12-18", used: 1 });
    await expect(reserveMoodBetaSearch({ store, limit: 1, now: day })).rejects.toMatchObject({ reason: "protection-unavailable" });
  });

  it("reserves the new day if an earlier reservation crosses midnight", async () => {
    const store = concurrentStore();
    const write = vi.spyOn(store, "compareAndSet");
    const now = vi.fn().mockReturnValue(new Date("2026-12-18T08:00:00Z"))
      .mockReturnValueOnce(new Date("2026-12-18T07:59:59Z"));
    await reserveMoodBetaSearch({ store, limit: 1, now });
    expect(write).toHaveBeenCalledTimes(2);
    expect((await store.read())?.value).toEqual({ quotaDate: "2026-12-18", used: 1 });
  });

  it("fails closed on read/connect and conditional-write failure", async () => {
    const store = { read: vi.fn().mockRejectedValue(new Error("unavailable")), compareAndSet: vi.fn() };
    await expect(reserveMoodBetaSearch({ store, limit: 1, now: day })).rejects.toMatchObject({ reason: "protection-unavailable" });
    expect(store.compareAndSet).not.toHaveBeenCalled();

    const writeError = { read: vi.fn().mockResolvedValue(null), compareAndSet: vi.fn().mockRejectedValue(new Error("unavailable")) };
    await expect(reserveMoodBetaSearch({ store: writeError, limit: 1, now: day })).rejects.toMatchObject({ reason: "protection-unavailable" });
  });

  it("fails closed with invalid scope or cap", async () => {
    vi.stubEnv("CASSETTE_MOOD_BETA", "1");
    vi.stubEnv("MOOD_BETA_SCOPE", "");
    await expect(reserveMoodBetaSearch()).rejects.toMatchObject({ reason: "protection-unavailable" });
    expect(await getMoodBetaQuotaStatus()).toMatchObject({ enabled: true, available: false, used: null, limit: null });
    vi.stubEnv("MOOD_BETA_SCOPE", "preview");
    vi.stubEnv("MOOD_BETA_DAILY_CAP", "60");
    await expect(reserveMoodBetaSearch()).rejects.toMatchObject({ reason: "protection-unavailable" });
  });
});
