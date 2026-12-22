import { notFound } from "next/navigation";
import { WatchAssistant } from "@/components/WatchAssistant";
import { isWatchBeta } from "@/lib/watch/flag";
export const dynamic = "force-dynamic";
export default function WatchPage() {
  if (!isWatchBeta()) notFound();
  return <div className="min-h-screen bg-neutral-950"><WatchAssistant /></div>;
}
