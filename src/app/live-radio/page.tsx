import { isBetaFeedbackEnabled } from "@/lib/beta-feedback/flag";
import { notFound } from "next/navigation";
import { isMomentUi } from "@/lib/moments/flag";
import { LiveRadioPreview } from "@/components/LiveRadioPreview";
import { isLocalRadioPreview, isRadioBetaAvailable } from "@/lib/radio/beta-mode";
import { isTrafficBeta } from "@/lib/presence/beta-store";
import { isWatchBeta } from "@/lib/watch/flag";
export const dynamic="force-dynamic";
export default function LiveRadioPage() {
  if(!isRadioBetaAvailable())notFound();
  return <><div className="min-h-screen bg-neutral-950"><LiveRadioPreview momentUi={isMomentUi()} trafficBeta={isTrafficBeta()} watchBeta={isWatchBeta()} localPreview={isLocalRadioPreview()}/></div>{isBetaFeedbackEnabled()&&<footer className="bg-neutral-950 px-4 pb-6 text-center text-white"><a className="inline-flex min-h-11 items-center rounded-xl border border-white/20 px-4 font-bold text-emerald-200" href="/beta-feedback">Help improve CassettePlay · Give feedback</a></footer>}</>;
}
