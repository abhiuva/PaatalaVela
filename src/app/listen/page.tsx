import { isBetaFeedbackEnabled } from "@/lib/beta-feedback/flag";
import { notFound } from "next/navigation";
import { isMomentUi } from "@/lib/moments/flag";
import { isWatchBeta } from "@/lib/watch/flag";
import { isRadioBetaAvailable } from "@/lib/radio/beta-mode";
import { isTrafficBeta } from "@/lib/presence/beta-store";
import { resolveListenPreset } from "@/lib/moments/presets";
import { RadioPlayer } from "@/components/RadioPlayer";
export const dynamic="force-dynamic";
export default async function ListenPage({searchParams}:{searchParams:Promise<{preset?:string|string[]}>}){
 if(!isMomentUi())notFound();
 return <><RadioPlayer moodBeta watchBeta={isWatchBeta()} trafficBeta={isTrafficBeta()} localRadio={isRadioBetaAvailable()} momentUi initialPreset={resolveListenPreset((await searchParams).preset)}/>{isBetaFeedbackEnabled()&&<footer className="bg-neutral-950 px-4 pb-6 text-center text-white"><a className="inline-flex min-h-11 items-center rounded-xl border border-white/20 px-4 font-bold text-emerald-200" href="/beta-feedback">Help improve CassettePlay · Give feedback</a></footer>}</>;
}
