import { describe,it,expect,vi,afterEach } from "vitest";
import { activeCounts,updateLedger,isTrafficBeta,betaPresenceInput } from "./beta-store";
const id1="01234567-89ab-4cde-8123-123456789abc";
const id2="11234567-89ab-4cde-8123-123456789abc";
describe("Beta traffic leases",()=>{
  afterEach(()=>vi.unstubAllEnvs());
  it("counts actual active sessions once, switches modes, and removes stopped sessions",()=>{
    const now=1000;
    let rows=updateLedger({}, {session:id1,mode:"listen",active:true},now);
    expect(activeCounts(rows,now)).toEqual({total:1,listen:1,watch:0,radio:0});
    expect(JSON.stringify(rows)).not.toContain(id1);
    rows=updateLedger(rows,{session:id1,mode:"watch",active:true},now+100);
    rows=updateLedger(rows,{session:id2,mode:"radio",active:true},now+100);
    expect(activeCounts(rows,now+200)).toEqual({total:2,listen:0,watch:1,radio:1});
    rows=updateLedger(rows,{session:id1,mode:"watch",active:false},now+300);
    expect(activeCounts(rows,now+300).total).toBe(1);
    expect(activeCounts(rows,now+100_000).total).toBe(0);
  });
  it("does not show fake traffic or accept song titles and raw identity fields",()=>{
    expect(activeCounts({},Date.now()).total).toBe(0);
    expect(betaPresenceInput.safeParse({session:id1,mode:"watch",active:true,title:"private"}).success).toBe(false);
    vi.stubEnv("CASSETTE_MOOD_BETA","1");
    vi.stubEnv("CASSETTE_TRAFFIC_BETA","0");
    expect(isTrafficBeta()).toBe(false);
    vi.stubEnv("CASSETTE_TRAFFIC_BETA","1");
    expect(isTrafficBeta()).toBe(true);
  });
});
