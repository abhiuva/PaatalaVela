import { isBetaFeedbackEnabled } from "@/lib/beta-feedback/flag";
import { notFound } from "next/navigation";
import { isMomentUi } from "@/lib/moments/flag";
import { WatchAssistant } from "@/components/WatchAssistant";
import { isTrafficBeta } from "@/lib/presence/beta-store";
import { isRadioBetaAvailable } from "@/lib/radio/beta-mode";
import { isWatchBeta } from "@/lib/watch/flag";
export const dynamic = "force-dynamic";
export default async function WatchPage({searchParams}:{searchParams:Promise<{meal?:string|string[]}>}) {
  if (!isWatchBeta()) notFound();
  const modern=isMomentUi();
  const meal=(await searchParams).meal;
  return <><div className="min-h-screen bg-neutral-950"><WatchAssistant momentUi={modern} initialMeal={modern&&meal==="lunch"?"lunch":"dinner"} trafficBeta={isTrafficBeta()} localRadio={isRadioBetaAvailable()} /></div>{isBetaFeedbackEnabled()&&<footer className="bg-neutral-950 px-4 pb-6 text-center text-white"><a className="inline-flex min-h-11 items-center rounded-xl border border-white/20 px-4 font-bold text-emerald-200" href="/beta-feedback">Help improve CassettePlay · Give feedback</a></footer>}</>;
}
