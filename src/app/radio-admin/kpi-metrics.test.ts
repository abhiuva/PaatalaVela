import { describe, expect, it } from "vitest";
import { summarizeFeedback } from "./kpi-metrics";

describe("admin feedback KPIs", () => {
  const now = Date.parse("2026-12-10T12:00:00Z");
  it("reports empty ratings as no data", () => {
    expect(summarizeFeedback([], now)).toEqual({ count: 0, mean: null, low: 0, playback: 0, unread: 0 });
  });
  it("uses the latest 30 days for ratings, but all retained rows for unread", () => {
    expect(summarizeFeedback([
      { createdAt: "2026-11-10T12:00:00Z", rating: 5, status: "reviewed", category: null },
      { createdAt: "2026-12-10T11:00:00Z", rating: 1, status: "unread", category: "playback" },
      { createdAt: "2026-11-10T11:59:59Z", rating: 2, status: "unread", category: "playback" },
      { createdAt: "2026-12-11T11:00:00Z", rating: 4, status: "reviewed", category: null },
    ], now)).toEqual({ count: 2, mean: 3, low: 1, playback: 1, unread: 2 });
  });
});
