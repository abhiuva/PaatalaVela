import { describe,it,expect } from "vitest";
import { HostedBetaRadioStore } from "./hosted-beta-store";
import type { LiveState } from "./standalone-types";
import { requiredScheduledPlaylistsPresent, resolveLivePosition } from "./timeline";

function shared(){
 let current:{value:LiveState,etag:string}|null=null;
 let writes=0;
 return {adapter:()=>({
   async read(){return current?structuredClone(current):null;},
   async write(value:LiveState,etag:string|null){
    if((current?.etag??null)!==etag)return false;
    current={value:structuredClone(value),etag:String(++writes)};return true;
   }
 }),writes:()=>writes};
}
describe("Hosted beta radio shared storage",()=>{
 it("has a reviewed seed of 23 tracks across all six scheduled slots",async()=>{
  const store=new HostedBetaRadioStore(shared().adapter);
  const manifest=await store.published();
  expect(requiredScheduledPlaylistsPresent(manifest)).toBe(true);
  expect(manifest.channels).toHaveLength(6);
  expect(manifest.channels.reduce((n,c)=>n+c.songs.length,0)).toBe(23);
 });
 it("stays off before operator Start; two instances share one timed session; End survives restart",async()=>{
  const backend=shared();
  const one=new HostedBetaRadioStore(backend.adapter),two=new HostedBetaRadioStore(backend.adapter);
  expect((await one.live()).active).toBe(false);
  const now=new Date("2026-12-23T00:00:00Z");
  const results=await Promise.all([one.start(now),two.start(now)]);
  expect(results[0]).toEqual(results[1]);
  expect(backend.writes()).toBe(1);
  const state=await two.live(),position=resolveLivePosition(state,new Date(now.getTime()+2000));
  expect(position?.active).toBe(true);
  expect(position?.offsetSeconds).toBe(2);
  await two.end(new Date(now.getTime()+3000));
  expect((await new HostedBetaRadioStore(backend.adapter).live()).active).toBe(false);
  expect(backend.writes()).toBe(2);
 });
 it("does not silently replace unavailable durable state with a local fallback",async()=>{
  const unavailable=()=>({read:async()=>{throw new Error("unavailable");},write:async()=>false});
  const store=new HostedBetaRadioStore(unavailable);
  await expect(store.live()).rejects.toThrow("unavailable");
  await expect(store.start()).rejects.toThrow("unavailable");
 });
});
