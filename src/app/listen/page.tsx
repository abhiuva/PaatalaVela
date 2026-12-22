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
 return <RadioPlayer moodBeta watchBeta={isWatchBeta()} trafficBeta={isTrafficBeta()} localRadio={isRadioBetaAvailable()} momentUi initialPreset={resolveListenPreset((await searchParams).preset)}/>;
}
