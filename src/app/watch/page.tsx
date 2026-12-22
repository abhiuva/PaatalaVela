import { notFound } from "next/navigation";
import { WatchAssistant } from "@/components/WatchAssistant";
import { isTrafficBeta } from "@/lib/presence/beta-store";
import { isRadioBetaAvailable } from "@/lib/radio/beta-mode";
import { isWatchBeta } from "@/lib/watch/flag";
export const dynamic = "force-dynamic";
export default function WatchPage() {
  if (!isWatchBeta()) notFound();
  return <div className="min-h-screen bg-neutral-950"><WatchAssistant trafficBeta={isTrafficBeta()} localRadio={isRadioBetaAvailable()} /></div>;
}
