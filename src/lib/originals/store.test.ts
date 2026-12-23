import { describe,it,expect } from "vitest";
import { OriginalsStore } from "./store";
import { emptyState, type OriginalsState } from "./model";
describe("durable Originals store",()=>{
 it("retries CAS instead of dropping a concurrent write",async()=>{
  let value:OriginalsState=emptyState(),etag="1",calls=0;
  const store=new OriginalsStore(()=>({
   read:async()=>({value,etag}),
   write:async(state,previous)=>{calls++;if(calls===1){etag="2";return false;}expect(previous).toBe("2");value=state;return true;}
  }),()=>[]);
  const result=await store.admin({action:"saveShow",show:{title:"test",host:"test",description:"fixture",startsAt:"2027-01-01T10:00:00Z",endsAt:"2027-01-01T10:30:00Z",published:false,rightsCleared:false,rightsReference:"",liveUrl:null,replayUrl:null,replayCleared:false}});
  expect(calls).toBe(2);expect(result.shows).toHaveLength(1);expect((await store.read()).shows).toHaveLength(1);
 });
 it("propagates storage failure instead of fabricating zero metrics",async()=>{
  const store=new OriginalsStore(()=>({read:async()=>{throw Error("unavailable")},write:async()=>false}),()=>[]);
  await expect(store.read()).rejects.toThrow("unavailable");
 });
});
