// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
const mocks=vi.hoisted(()=>({submit:vi.fn(),read:vi.fn()}));
vi.mock("@/lib/beta-feedback/store",async(importOriginal)=>({...(await importOriginal<typeof import("@/lib/beta-feedback/store")>()),submitFeedback:mocks.submit,readFeedbackSummary:mocks.read}));
import { POST } from "./route";
import { GET } from "./admin/route";
import { FeedbackStoreError } from "@/lib/beta-feedback/store";
let index=0;
const payload=()=>({consent:true,token:randomUUID(),device:"iphone_safari",mode:"listen",started:"yes",relevance:"good",duration:"fit",returnIntent:"maybe",theme:"none"});
function request(body:unknown, headers:Record<string,string>={}){
  return new Request("http://localhost/api/beta-feedback",{method:"POST",headers:{"Content-Type":"application/json","x-nf-client-connection-ip":`test-${++index}`,...headers},body:JSON.stringify(body)});
}
function admin(token?:string) {
  return new Request("http://localhost/api/beta-feedback/admin",{headers:{"x-nf-client-connection-ip":`test-${++index}`,...(token?{Authorization:`Bearer ${token}`}:{})}});
}
beforeEach(()=>{
  vi.stubEnv("CASSETTE_BETA_FEEDBACK","1");vi.stubEnv("CASSETTE_MOOD_BETA","1");vi.stubEnv("MOOD_BETA_SCOPE","preview");vi.stubEnv("RADIO_ADMIN_SECRET","unit-test-secret");
  mocks.submit.mockReset().mockResolvedValue({duplicate:false});mocks.read.mockReset().mockResolvedValue({scope:"preview",counts:{sampleSize:0}});
});
afterEach(()=>vi.unstubAllEnvs());

describe("beta feedback routes",()=>{
  it("feature off returns 404 before reads or writes",async()=>{
    vi.stubEnv("CASSETTE_BETA_FEEDBACK","0");
    expect((await POST(request(payload()))).status).toBe(404);
    expect((await GET(admin("unit-test-secret"))).status).toBe(404);
    expect(mocks.submit).not.toHaveBeenCalled();expect(mocks.read).not.toHaveBeenCalled();
  });
  it("requires valid consent and bounded JSON; blocks cross-origin writes",async()=>{
    expect((await POST(request({...payload(),consent:false}))).status).toBe(400);
    expect((await POST(request({...payload(),rawNote:"forbidden"}))).status).toBe(400);
    expect((await POST(request({payload:"a".repeat(2049)}))).status).toBe(400);
    expect((await POST(request(payload(),{Origin:"https://other.example"}))).status).toBe(403);
    expect(mocks.submit).not.toHaveBeenCalled();
  });
  it("returns an explicit result without caching and does not expose inputs",async()=>{
    const result=await POST(request(payload()));
    expect(result.status).toBe(200);expect(result.headers.get("cache-control")).toContain("no-store");
    expect(await result.json()).toEqual({ok:true,duplicate:false});
  });
  it("accepts a canonicalized local same-origin browser request but blocks cross-site",async()=>{
    expect((await POST(request(payload(),{Origin:"http://127.0.0.1:3049",Host:"127.0.0.1:3049","sec-fetch-site":"same-origin"}))).status).toBe(200);
    expect((await POST(request(payload(),{Origin:"http://127.0.0.1:3049",Host:"127.0.0.1:3049","sec-fetch-site":"cross-site"}))).status).toBe(403);
  });
  it("never reads aggregate data without a verified server-side bearer secret",async()=>{
    expect((await GET(admin())).status).toBe(401);
    expect((await GET(admin("wrong"))).status).toBe(401);
    expect(mocks.read).not.toHaveBeenCalled();
    const result=await GET(admin("unit-test-secret"));
    expect(result.status).toBe(200);expect(await result.json()).toEqual({ok:true,summary:{scope:"preview",counts:{sampleSize:0}}});
  });
  it("reports daily cap and storage failure rather than fictitious success",async()=>{
    mocks.submit.mockRejectedValueOnce(new FeedbackStoreError("daily_cap"));
    expect((await POST(request(payload()))).status).toBe(429);
    mocks.submit.mockRejectedValueOnce(new Error("private failure details"));
    const result=await POST(request(payload()));expect(result.status).toBe(503);expect(await result.json()).toEqual({ok:false,code:"storage_unavailable"});
  });
});
