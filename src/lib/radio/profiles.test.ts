import { describe, expect, it } from "vitest";
import { channelProfiles, scoreMetadata } from "./profiles";

const profile = (slug: string) => channelProfiles.find((item) => item.channelSlug === slug)!;

describe("radio query profiles", () => {
  it.each([
    ["suprabhata-melodies", "యేసుదాస్ తెలుగు భక్తి గీతం"],
    ["tea-shop-classics", "Ghantasala - సుశీల Telugu Old Song"],
    ["hindi-hits", "अरिजीत सिंह हिंदी Song"],
  ])("matches transliterated and local-script metadata for %s", (slug, title) => {
    expect(scoreMetadata(profile(slug), title, "")).toBeGreaterThan(0);
  });

  it("only rejects whole exclusion words in titles", () => {
    const teaShop = profile("tea-shop-classics");
    expect(scoreMetadata(teaShop, "Discover a Telugu evergreen song", "New remix and cover releases here")).toBeGreaterThan(0);
    expect(scoreMetadata(teaShop, "Telugu evergreen cover song", "")).toBe(-100);
  });

  it.each(["Telugu devotional jukebox", "Ghantasala nonstop songs", "Hindi song collection"])(
    "rejects compilation title: %s",
    (title) => {
      const slug = title.startsWith("Hindi") ? "hindi-hits" : title.startsWith("Ghantasala") ? "tea-shop-classics" : "suprabhata-melodies";
      expect(scoreMetadata(profile(slug), title, "")).toBe(-100);
    },
  );
});
