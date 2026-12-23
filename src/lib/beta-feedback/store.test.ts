import { afterEach, describe, expect, it, vi } from "vitest";
import { feedbackInput, classifyFeedbackNote, type FeedbackInput, ledgerSchema } from "./model";
import { submitFeedback, readFeedbackSummary, type FeedbackAdapter } from "./store";
import { randomUUID } from "node:crypto";

const now = () => new Date("2026-12-23T09:00:00Z");
function fixture(overrides: Partial<FeedbackInput> = {}) : FeedbackInput {
  return { consent:true, token:randomUUID(), device:"iphone_safari", mode:"listen", started:"yes", relevance:"good", duration:"fit", returnIntent:"maybe", theme:"none", ...overrides };
}
function memoryStore() {
  let record: Awaited<ReturnType<FeedbackAdapter["read"]>> = null;
  let version=0;
  return {
    read: vi.fn(async ()=>record ? structuredClone(record):null),
    write: vi.fn(async (value,etag)=>{
      if(etag!==(record?.etag??null))return false;
      record={value:ledgerSchema.parse(structuredClone(value)),etag:String(++version)};
      return true;
    }) as FeedbackAdapter["write"],
  } satisfies FeedbackAdapter;
}
afterEach(()=>vi.unstubAllEnvs());
describe("voluntary beta feedback",()=>{
  it("requires explicit consent, rejects text, invalid choices, other fields and impossible answers",()=>{
    const input=fixture();
    expect(feedbackInput.safeParse(input).success).toBe(true);
    expect(feedbackInput.safeParse({...input,consent:false}).success).toBe(false);
    expect(feedbackInput.safeParse({...input,rawNote:"personal details"}).success).toBe(false);
    expect(feedbackInput.safeParse({...input,mode:"not_tried"}).success).toBe(false);
    expect(feedbackInput.safeParse({...input,device:"user supplied string"}).success).toBe(false);
    expect(feedbackInput.safeParse({...input,mode:"not_tried",started:"untried",relevance:"not_applicable",duration:"not_applicable"}).success).toBe(true);
    expect(classifyFeedbackNote("Video won't play")).toBe("playback"); // simple deterministic broad theme; no text leaves browser
    expect(classifyFeedbackNote("Playback stuck")).toBe("playback");
  });
  it("reports valid denominators and excludes token digests or raw inputs",async()=>{
    const store=memoryStore();
    const one=fixture();
    await submitFeedback(one,{store,now});
    await submitFeedback(fixture({started:"no",duration:"not_applicable",returnIntent:"no"}),{store,now});
    await submitFeedback(fixture({started:"untried",duration:"too_short",returnIntent:"yes"}),{store,now});
    expect(await submitFeedback(one,{store,now})).toEqual({duplicate:true});
    const summary=await readFeedbackSummary({store,scope:"preview",now});
    expect(summary).toMatchObject({scope:"preview",counts:{sampleSize:3},started:1,attemptedStarts:2,durationFit:1,durationResponses:2,positiveReturnIntent:1});
    expect(JSON.stringify(summary)).not.toContain("tokenDigest");
    expect(JSON.stringify(await store.read())).not.toContain(one.token);
  });
  it("retries conditional writes without exceeding the global daily cap",async()=>{
    const store=memoryStore();
    const results=await Promise.allSettled(Array.from({length:8},()=>submitFeedback(fixture(),{store,now,dailyCap:3})));
    expect(results.filter((x)=>x.status==="fulfilled")).toHaveLength(3);
    expect(results.filter((x)=>x.status==="rejected")).toHaveLength(5);
    expect(results.filter((x)=>x.status==="rejected").map((x)=>x.reason.code)).toEqual(Array(5).fill("daily_cap"));
    expect((await readFeedbackSummary({store,scope:"preview",now})).counts.sampleSize).toBe(3);
  });
  it("excludes aged records and removes them on the next write",async()=>{
    const store=memoryStore();
    await submitFeedback(fixture(),{store,now:()=>new Date("2026-12-01T12:00:00Z")});
    expect((await readFeedbackSummary({store,scope:"production",now})).counts.sampleSize).toBe(0);
    await submitFeedback(fixture(),{store,now});
    expect((await store.read())?.value.days.map((d)=>d.date)).toEqual(["2026-12-23"]);
  });
  it("fails closed on unavailable storage",async()=>{
    const store={read:vi.fn().mockRejectedValue(new Error("down")),write:vi.fn()};
    await expect(submitFeedback(fixture(),{store,now})).rejects.toMatchObject({code:"unavailable"});
    await expect(readFeedbackSummary({store,scope:"preview",now})).rejects.toMatchObject({code:"unavailable"});
    expect(store.write).not.toHaveBeenCalled();
  });
});
