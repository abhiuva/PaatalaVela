import { isOriginalsBeta } from "@/lib/originals/flag";
import { publicOriginals } from "@/lib/originals/model";
import { originalMediaHosts, originalsStore } from "@/lib/originals/store";
export const dynamic="force-dynamic";
export async function GET(){
 const headers={"Cache-Control":"no-store"};
 if(!isOriginalsBeta())return Response.json({ok:false},{status:404,headers});
 try{return Response.json({ok:true,...publicOriginals(await originalsStore.read(),Date.now(),originalMediaHosts())},{headers});}
 catch{return Response.json({ok:false},{status:503,headers});}
}
