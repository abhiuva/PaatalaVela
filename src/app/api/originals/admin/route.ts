import { isOriginalsBeta } from "@/lib/originals/flag";
import { adminInput } from "@/lib/originals/model";
import { originalsScope, originalsStore } from "@/lib/originals/store";
import { authorized } from "@/lib/radio/admin-auth";
export const dynamic="force-dynamic";
const respond=(body:object,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
function guard(request:Request){return !isOriginalsBeta()?respond({ok:false},404):!authorized(request)?respond({ok:false},401):null;}
export async function GET(request:Request){
 const denied=guard(request);if(denied)return denied;
 try{return respond({ok:true,scope:originalsScope(),state:await originalsStore.read()});}
 catch{return respond({ok:false,error:"Originals storage unavailable."},503);}
}
export async function POST(request:Request){
 const denied=guard(request);if(denied)return denied;
 let input;
 try{const body=await request.text();if(body.length>10000)return respond({ok:false,error:"Request too large."},413);input=adminInput.parse(JSON.parse(body));}
 catch{return respond({ok:false,error:"Invalid input."},400);}
 try{return respond({ok:true,scope:originalsScope(),state:await originalsStore.admin(input)});}
 catch(error){
  // Do not expose underlying storage errors, credentials or provider response details.
  const message=error instanceof Error?error.message:"";
  const safe=["Media host is not on the approved Originals allowlist.","Show not found.","Show capacity reached.","Select an existing original show.","Publish a rights-cleared original show before activating sponsorship.","Sponsor not found.","Sponsor capacity reached.","Only four active sponsor cards are allowed.","Create a new sponsor placement for a different show to keep metrics separate."].includes(message)?message:null;
  if(safe)return respond({ok:false,error:safe},400);
  if(error instanceof Error&&error.name==="ZodError")return respond({ok:false,error:"Check publishing rights, schedule, sponsorship status and URL fields."},400);
  return respond({ok:false,error:"Could not save to durable Originals storage."},503);
 }
}
