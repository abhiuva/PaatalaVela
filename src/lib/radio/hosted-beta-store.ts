import "server-only";
import { randomUUID } from "node:crypto";
import { getStore } from "@netlify/blobs";
import { z } from "zod";
import rawSeed from "@/data/live-radio-beta-seed.json";
import { manifestSchema, validateManifest } from "./manifest";
import { requiredScheduledPlaylistsPresent } from "./timeline";
import type { LiveState } from "./standalone-types";

const seed = validateManifest(rawSeed);
const stateSchema = z.discriminatedUnion("active", [
  z.object({active:z.literal(false),endedAt:z.string().datetime().nullable()}).strict(),
  z.object({active:z.literal(true),sessionId:z.string().uuid(),startedAt:z.string().datetime(),manifest:manifestSchema,pendingManifest:manifestSchema.nullable(),pendingEffectiveAt:z.string().datetime().nullable()}).strict(),
]);
type RecordRead = { value: LiveState; etag: string } | null;
type Adapter = { read: () => Promise<RecordRead>; write: (state:LiveState,etag:string|null)=>Promise<boolean> };
const OFF: LiveState={active:false,endedAt:null};

function adapter(): Adapter {
  const scope=process.env.MOOD_BETA_SCOPE;
  if(scope!=="production" && scope!=="preview")throw new Error("RADIO_SCOPE_INVALID");
  const blob=getStore({name:`cassette-live-radio-beta-${scope}`,consistency:"strong",fetch:(input,init)=>fetch(input,{...init,signal:init?.signal?AbortSignal.any([init.signal,AbortSignal.timeout(2500)]):AbortSignal.timeout(2500)})});
  const key="broadcast-v1";
  return {
    async read(){
      const record=await blob.getWithMetadata(key,{type:"json",consistency:"strong"});
      if(!record)return null;
      if(!record.etag)throw new Error("RADIO_STATE_INVALID");
      return {value:stateSchema.parse(record.data) as LiveState,etag:record.etag};
    },
    async write(state,etag){
      return (await blob.setJSON(key,state,etag?{onlyIfMatch:etag}:{onlyIfNew:true})).modified===true;
    },
  };
}
export class HostedBetaRadioStore {
  constructor(private readonly getAdapter:()=>Adapter=adapter){}
  async published(){return seed;}
  async live(){return (await this.getAdapter().read())?.value??OFF;}
  private async change(action:"start"|"end",now:Date):Promise<LiveState>{
    const backend=this.getAdapter();
    for(let attempt=0;attempt<6;attempt++){
      const record=await backend.read();
      const previous=record?.value??OFF;
      if((action==="start"&&previous.active)||(action==="end"&&!previous.active))return previous;
      if(action==="start"&&!requiredScheduledPlaylistsPresent(seed))throw new Error("Every scheduled slot must have a reviewed playlist.");
      const next:LiveState=action==="start"?{active:true,sessionId:randomUUID(),startedAt:now.toISOString(),manifest:seed,pendingManifest:null,pendingEffectiveAt:null}:{active:false,endedAt:now.toISOString()};
      if(await backend.write(next,record?.etag??null))return next;
      await new Promise(resolve=>setTimeout(resolve,20+Math.random()*30));
    }
    throw new Error("RADIO_STATE_BUSY");
  }
  async start(now=new Date()){return this.change("start",now);}
  async end(now=new Date()){return this.change("end",now);}
}
export const hostedBetaRadioStore=new HostedBetaRadioStore();
