import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";
vi.mock("@/lib/watch/service", () => ({ createWatchSession: vi.fn(async () => ({ ok: true, videos: [], durationSeconds: 0, targetSeconds: 1800, fulfilled: false })) }));
const request = (body: unknown) => new Request("http://localhost/api/watch", {method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify(body)});
describe("Watch feature gate", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("is unavailable when Watch is not explicitly enabled", async () => {
    vi.stubEnv("CASSETTE_MOOD_BETA","1"); vi.stubEnv("CASSETTE_WATCH_BETA","0");
    expect((await POST(request({}))).status).toBe(404);
  });
  it("is unavailable in non-beta mode even when Watch flag is on", async () => {
    vi.stubEnv("CASSETTE_MOOD_BETA","0"); vi.stubEnv("CASSETTE_WATCH_BETA","1");
    expect((await POST(request({}))).status).toBe(404);
  });
  it("rejects arbitrary query inputs and accepts controlled meal and duration", async () => {
    vi.stubEnv("CASSETTE_MOOD_BETA","1"); vi.stubEnv("CASSETTE_WATCH_BETA","1");
    expect((await POST(request({ meal:"dinner", genre:"something else", minutes:30, language:"te" }))).status).toBe(400);
    expect((await POST(request({ meal:"lunch", genre:"comedy", minutes:30, language:"te" }))).status).toBe(200);
    expect((await POST(request({ meal:"lunch", genre:"comedy", minutes:30, language:"hi" }))).status).toBe(200);
    expect((await POST(request({ meal:"lunch", genre:"comedy", minutes:30, language:"en" }))).status).toBe(200);
    expect((await POST(request({ meal:"lunch", genre:"comedy", minutes:30, language:"invalid" }))).status).toBe(400);
  });
});
