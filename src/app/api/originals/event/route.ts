import { createHash, randomBytes } from "node:crypto";
import { isOriginalsBeta } from "@/lib/originals/flag";
import { eventInput } from "@/lib/originals/model";
import { originalsStore } from "@/lib/originals/store";
import { consumeRateLimit } from "@/lib/feedback/rate-limit";
export const dynamic="force-dynamic";
const rateSalt=randomBytes(32);
const rates=new Map<string,{count:number;resetAt:number}>();
const respond=(body:object,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
export async function POST(request:Request){
 if(!isOriginalsBeta())return respond({ok:false},404);
 const origin=request.headers.get("origin");
 if(origin && origin!==new URL(request.url).origin)return respond({ok:false},403);
 const agent=request.headers.get("user-agent")??"";
 if(/bot|crawler|spider|headless|preview|slurp/i.test(agent))return respond({ok:false},403);
 const now=Date.now();
 for(const [key,value] of rates)if(value.resetAt<=now)rates.delete(key);
 const key=createHash("sha256").update(rateSalt).update(request.headers.get("x-forwarded-for")?.split(",")[0]??"local").digest("hex");
 if((rates.size>=1000&&!rates.has(key))||consumeRateLimit(rates,key,now,20,60_000))return respond({ok:false},429);
 let input;
 try{const body=await request.text();if(body.length>512)return respond({ok:false},413);input=eventInput.parse(JSON.parse(body));}
 catch{return respond({ok:false},400);}
 try{await originalsStore.event(input,now);return respond({ok:true});}
 catch{return respond({ok:false},503);}
}
