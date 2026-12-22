import { isMoodBeta, isRadioBetaAvailable, isHostedRadioBeta, betaNoStore } from "@/lib/radio/beta-mode";
import { hostedBetaRadioStore } from "@/lib/radio/hosted-beta-store";
import { radioStore } from "@/lib/radio/store";
import { resolveLivePosition } from "@/lib/radio/timeline";
export const dynamic = "force-dynamic";
export async function GET() {
  const now=new Date();
  if(isMoodBeta()&&!isRadioBetaAvailable()) return Response.json({active:false,serverTime:now.toISOString()},{headers:betaNoStore});
  try {
    const store=isHostedRadioBeta()?hostedBetaRadioStore:radioStore;
    const position=resolveLivePosition(await store.live(),now);
    return Response.json(position??{active:false,serverTime:now.toISOString()},{headers:betaNoStore});
  } catch { return Response.json({active:false,unavailable:true},{status:503,headers:betaNoStore}); }
}
