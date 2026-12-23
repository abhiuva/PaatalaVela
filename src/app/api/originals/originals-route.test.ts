import { afterEach,beforeEach,describe,expect,it,vi } from "vitest";
import { emptyState } from "@/lib/originals/model";
const {read,admin,event}=vi.hoisted(()=>({read:vi.fn(),admin:vi.fn(),event:vi.fn()}));
vi.mock("@/lib/originals/store",()=>({originalsStore:{read,admin,event},originalMediaHosts:()=>[],originalsScope:()=>"preview"}));
import { GET as publicGet } from "./route";
import { GET as adminGet,POST as adminPost } from "./admin/route";
import { POST as eventPost } from "./event/route";
const testSecret="synthetic-test-secret-not-live";
const req=(path:string,method="GET",body?:object,token?:string)=>new Request("https://example.invalid"+path,{method,headers:{...(token?{Authorization:"Bearer "+token}:{}),...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
beforeEach(()=>{vi.stubEnv("CASSETTE_ORIGINALS_BETA","1");vi.stubEnv("RADIO_ADMIN_SECRET",testSecret);read.mockResolvedValue(emptyState());admin.mockResolvedValue(emptyState());event.mockResolvedValue(emptyState());});
afterEach(()=>{vi.unstubAllEnvs();vi.resetAllMocks();});
describe("commercial routes",()=>{
 it("disabled flag rejects reads and writes",async()=>{
  vi.stubEnv("CASSETTE_ORIGINALS_BETA","0");
  expect((await publicGet()).status).toBe(404);expect((await adminGet(req("/api/originals/admin","GET",undefined,testSecret))).status).toBe(404);expect((await eventPost(req("/api/originals/event","POST",{}))).status).toBe(404);expect(read).not.toHaveBeenCalled();
 });
 it("rejects unauthenticated and incorrect admin secret before store access",async()=>{
  expect((await adminGet(req("/api/originals/admin"))).status).toBe(401);
  expect((await adminPost(req("/api/originals/admin","POST",{},"wrong"))).status).toBe(401);
  expect(read).not.toHaveBeenCalled();expect(admin).not.toHaveBeenCalled();
 });
 it("returns verified admin state in private scope without exposing secret",async()=>{
  const res=await adminGet(req("/api/originals/admin","GET",undefined,testSecret));expect(res.status).toBe(200);expect(res.headers.get("cache-control")).toContain("no-store");
  const body=await res.text();expect(body).toContain('"scope":"preview"');expect(body).not.toContain(testSecret);
 });
 it("fails closed on unavailable storage rather than empty numbers",async()=>{
  read.mockRejectedValue(Error("storage unavailable"));
  expect((await publicGet()).status).toBe(503);expect((await adminGet(req("/api/originals/admin","GET",undefined,testSecret))).status).toBe(503);
 });
 it("requires explicit consent and rejects cross-origin events",async()=>{
  const data={id:"11111111-1111-4111-8111-111111111111",targetId:"22222222-2222-4222-8222-222222222222",type:"sponsor_view",consent:false};
  expect((await eventPost(req("/api/originals/event","POST",data))).status).toBe(400);
  expect((await eventPost(new Request("https://example.invalid/api/originals/event",{method:"POST",headers:{Origin:"https://other.invalid"},body:JSON.stringify({...data,consent:true})}))).status).toBe(403);
  expect(event).not.toHaveBeenCalled();
  expect((await eventPost(new Request("http://localhost:3047/api/originals/event",{method:"POST",headers:{Origin:"http://127.0.0.1:3047",Host:"127.0.0.1:3047","Sec-Fetch-Site":"same-origin"},body:JSON.stringify({...data,consent:true})}))).status).toBe(200);
  expect(event).toHaveBeenCalledTimes(1);
 });
});
