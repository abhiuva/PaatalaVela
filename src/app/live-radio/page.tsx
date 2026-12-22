import { notFound } from "next/navigation";
import { LiveRadioPreview } from "@/components/LiveRadioPreview";
import { isLocalRadioPreview } from "@/lib/radio/beta-mode";
import { isTrafficBeta } from "@/lib/presence/beta-store";
import { isWatchBeta } from "@/lib/watch/flag";
export const dynamic="force-dynamic";
export default function LiveRadioPage() {
  if(!isLocalRadioPreview())notFound();
  return <div className="min-h-screen bg-neutral-950"><LiveRadioPreview trafficBeta={isTrafficBeta()} watchBeta={isWatchBeta()}/></div>;
}
