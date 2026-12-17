import { mkdtemp, readFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { StandaloneFeedbackStore } from "./standalone-store";

describe("standalone feedback store", () => {
  it("stores minimal feedback, hashes tokens, rejects duplicates, and marks reviewed", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "cassette-feedback-")); const store = new StandaloneFeedbackStore(root);
    const input = { rating: 4, comment: "Good music", category: "music_selection", channelSlug: "hindi-hits", submissionToken: "b4d625f7-4104-4f00-949f-429e4e9c4d12" };
    const row = await store.append(input); await expect(store.append(input)).rejects.toThrow("DUPLICATE"); await store.review(row.id);
    const saved = JSON.parse(await readFile(path.join(root, "feedback.json"), "utf8"));
    expect(saved[0]).toMatchObject({ rating: 4, channelSlug: "hindi-hits", status: "reviewed" });
    expect(saved[0].submissionTokenHash).not.toContain(input.submissionToken); expect(saved[0]).not.toHaveProperty("ip"); expect(saved[0]).not.toHaveProperty("anonymousSessionId");
    expect((await stat(path.join(root, "feedback.json"))).mode & 0o777).toBe(0o600);
  });
});
