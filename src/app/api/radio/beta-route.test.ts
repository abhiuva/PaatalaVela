import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  draft: vi.fn(),
  published: vi.fn(),
  live: vi.fn(),
  start: vi.fn(),
  end: vi.fn(),
  feedbackList: vi.fn(),
  append: vi.fn(),
  quota: vi.fn(),
  hostedLive: vi.fn(),
  hostedStart: vi.fn(),
  hostedEnd: vi.fn(),
  hostedPublished: vi.fn(),
}));

vi.mock("@/lib/radio/store", () => ({ radioStore: mock }));
vi.mock("@/lib/radio/hosted-beta-store",()=>({hostedBetaRadioStore:{live:mock.hostedLive,start:mock.hostedStart,end:mock.hostedEnd,published:mock.hostedPublished}}));
vi.mock("@/lib/feedback/standalone-store", () => ({ feedbackStore: { list: mock.feedbackList, append: mock.append } }));
vi.mock("@/lib/mood-assistant/beta-quota", () => ({ getMoodBetaQuotaStatus: mock.quota }));

import { GET as adminGET, POST as adminPOST } from "./admin/route";
import { GET as liveGET } from "./live/route";
import { POST as feedbackPOST } from "../feedback/route";
import { GET as catalogueGET } from "../catalogue/route";
import { GET as channelGET } from "../catalogue/channels/[channelId]/route";

const request = (action?: string, secret?: string) => new Request("http://localhost/api/radio/admin", {
  method: action ? "POST" : "GET",
  ...(secret ? { headers: { Authorization: `Bearer ${secret}` } } : {}),
  ...(action ? { body: JSON.stringify({ action }) } : {}),
});

describe("Mood Assistant beta disables non-durable release features", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("CASSETTE_MOOD_BETA", "1");
    vi.stubEnv("RADIO_ADMIN_SECRET", "local-test-secret");
    vi.stubEnv("YOUTUBE_API_KEY", "never-echo-me");
    mock.quota.mockResolvedValue({ available: true, enabled: true, used: 3, limit: 10, quotaDate: "2026-12-17", timeZone: "America/Los_Angeles" });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("does not disclose quota or draft data without the server-side admin secret", async () => {
    const response = await adminGET(request());
    expect(response.status).toBe(401);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(mock.quota).not.toHaveBeenCalled();
    expect(mock.draft).not.toHaveBeenCalled();
  });

  it("shows only read-only beta configuration and quota to an admin", async () => {
    const response = await adminGET(request(undefined, "local-test-secret"));
    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload).toMatchObject({ mode: "mood-beta", youtubeKeyConfigured: true, quota: { used: 3, limit: 10 }, channels: "off", feedback: "off", liveRadio: "off" });
    expect(JSON.stringify(payload)).not.toContain("never-echo-me");
    expect(mock.published).not.toHaveBeenCalled();
    expect(mock.feedbackList).not.toHaveBeenCalled();
  });

  it.each(["start", "end", "publish", "refresh", "addSong", "removeSong", "addChannel", "deleteChannel", "reviewFeedback"])("refuses %s via direct authenticated POST", async action => {
    const response = await adminPOST(request(action, "local-test-secret"));
    expect(response.status).toBe(503);
    expect((await response.json()).code).toBe("UNAVAILABLE_IN_MOOD_BETA");
    expect(mock.start).not.toHaveBeenCalled();
  });

  it("does not touch local data from public radio or feedback routes", async () => {
    const response = await liveGET();
    expect((await response.json()).active).toBe(false);
    expect(mock.live).not.toHaveBeenCalled();
    expect((await catalogueGET()).status).toBe(503);
    expect((await channelGET(request(), { params: Promise.resolve({ channelId: "not-read" }) })).status).toBe(503);
    expect(mock.published).not.toHaveBeenCalled();
    expect((await feedbackPOST(request("feedback"))).status).toBe(503);
    expect(mock.append).not.toHaveBeenCalled();
  });

  it("allows only local preview Start/End when explicitly flagged, but keeps channels locked", async () => {
    vi.stubEnv("CASSETTE_LOCAL_RADIO_PREVIEW","1");
    vi.stubEnv("MOOD_BETA_SCOPE","preview");
    vi.stubEnv("RADIO_DATA_DIR","/private/tmp/local-test");
    vi.stubEnv("NETLIFY","");
    mock.start.mockResolvedValue({active:true});
    mock.end.mockResolvedValue({active:false});
    expect((await adminPOST(request("start"))).status).toBe(401);
    expect((await adminPOST(request("start","local-test-secret"))).status).toBe(200);
    expect((await adminPOST(request("end","local-test-secret"))).status).toBe(200);
    expect((await adminPOST(request("publish","local-test-secret"))).status).toBe(503);
    expect((await adminPOST(request("addChannel","local-test-secret"))).status).toBe(503);
    expect((await catalogueGET()).status).toBe(503);
  });
  it("never reopens file-backed radio in Netlify even with flag set", async () => {
    vi.stubEnv("CASSETTE_LOCAL_RADIO_PREVIEW","1");
    vi.stubEnv("MOOD_BETA_SCOPE","preview");
    vi.stubEnv("RADIO_DATA_DIR","/tmp/data");
    vi.stubEnv("NETLIFY","true");
    expect((await adminPOST(request("start","local-test-secret"))).status).toBe(503);
    expect(mock.start).not.toHaveBeenCalled();
  });

  it("uses shared hosted storage and never opens local catalogue in production",async()=>{
    vi.stubEnv("CASSETTE_HOSTED_RADIO_BETA","1");
    vi.stubEnv("MOOD_BETA_SCOPE","production");
    mock.hostedStart.mockResolvedValue({active:true});
    mock.hostedEnd.mockResolvedValue({active:false});
    expect((await adminPOST(request("start","local-test-secret"))).status).toBe(200);
    expect((await adminPOST(request("end","local-test-secret"))).status).toBe(200);
    expect((await adminPOST(request("addSong","local-test-secret"))).status).toBe(503);
    expect(mock.hostedStart).toHaveBeenCalledOnce();
    expect(mock.start).not.toHaveBeenCalled();
    expect((await catalogueGET()).status).toBe(503);
    mock.hostedLive.mockRejectedValue(new Error("blob unavailable"));
    expect((await liveGET()).status).toBe(503);
  });

  it("preserves normal mode's authenticated admin read and start", async () => {
    vi.stubEnv("CASSETTE_MOOD_BETA", "");
    mock.draft.mockResolvedValue(null);
    mock.published.mockResolvedValue({ channels: [] });
    mock.live.mockResolvedValue({ active: false });
    mock.feedbackList.mockResolvedValue([]);
    mock.start.mockResolvedValue({ active: true });
    expect((await adminGET(request(undefined, "local-test-secret"))).status).toBe(200);
    expect(mock.quota).not.toHaveBeenCalled();
    expect(mock.published).toHaveBeenCalledOnce();
    expect((await adminPOST(request("start", "local-test-secret"))).status).toBe(200);
    expect(mock.start).toHaveBeenCalledOnce();
  });
});
