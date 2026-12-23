import "server-only";
import { getStore } from "@netlify/blobs";
import { randomUUID } from "node:crypto";
import { applyAdmin, applyEvent, emptyState, stateSchema, type OriginalsState, type AdminInput, type EventInput } from "./model";
export function originalMediaHosts(){return (process.env.CASSETTE_ORIGINAL_MEDIA_HOSTS??"").split(",").map(v=>v.trim().toLowerCase()).filter(Boolean);}
export function originalsScope(){
  const scope=process.env.CASSETTE_ORIGINALS_SCOPE;
  if(scope!=="preview"&&scope!=="production")throw new Error("Originals scope invalid.");
  return scope;
}
type RecordRead={value:OriginalsState;etag:string}|null;
export type Adapter={read:()=>Promise<RecordRead>;write:(state:OriginalsState,etag:string|null)=>Promise<boolean>};
function adapter():Adapter {
 const blobs=getStore({name:`cassette-originals-v1-${originalsScope()}`,consistency:"strong",fetch:(input,init)=>fetch(input,{...init,signal:init?.signal?AbortSignal.any([init.signal,AbortSignal.timeout(2500)]):AbortSignal.timeout(2500)})});
 const key="state-v1";
 return {
   async read(){const result=await blobs.getWithMetadata(key,{type:"json",consistency:"strong"});if(!result)return null;if(!result.etag)throw new Error("Originals invalid state.");return {value:stateSchema.parse(result.data),etag:result.etag};},
   async write(state,etag){return (await blobs.setJSON(key,state,etag?{onlyIfMatch:etag}:{onlyIfNew:true})).modified===true;}
 };
}
export class OriginalsStore {
 constructor(private readonly getAdapter:()=>Adapter=adapter,private readonly hosts:()=>string[]=originalMediaHosts){}
 async read(){return (await this.getAdapter().read())?.value??emptyState();}
 private async change(update:(old:OriginalsState)=>OriginalsState){
  const backend=this.getAdapter();
  for(let attempt=0;attempt<6;attempt++){
   const record=await backend.read();
   const old=record?.value??emptyState();
   const next=update(old);
   if(next===old)return old;
   if(await backend.write(stateSchema.parse(next),record?.etag??null))return next;
   await new Promise(resolve=>setTimeout(resolve,20+Math.random()*30));
  }
  throw new Error("Originals storage busy.");
 }
 admin(input:AdminInput){const id=randomUUID();return this.change(s=>applyAdmin(s,input,id,this.hosts()));}
 event(input:EventInput,now=Date.now()){return this.change(s=>applyEvent(s,input,now,this.hosts()));}
}
export const originalsStore=new OriginalsStore();
