import { notFound } from "next/navigation";
import { isBetaFeedbackEnabled } from "@/lib/beta-feedback/flag";
import { BetaFeedbackForm } from "./feedback-form";
export const dynamic = "force-dynamic";
export const metadata = {title:"Beta feedback", robots:{index:false,follow:false}};
export default function Page() {
  if (!isBetaFeedbackEnabled()) notFound();
  return <BetaFeedbackForm preview={process.env.MOOD_BETA_SCOPE === "preview"}/>;
}
