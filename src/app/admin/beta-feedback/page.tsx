import { notFound } from "next/navigation";
import { isBetaFeedbackEnabled } from "@/lib/beta-feedback/flag";
import { FeedbackAdmin } from "./feedback-admin";
export const dynamic = "force-dynamic";
export const metadata = {title:"Beta feedback admin",robots:{index:false,follow:false}};
export default function Page() {
  if(!isBetaFeedbackEnabled()) notFound();
  return <FeedbackAdmin preview={process.env.MOOD_BETA_SCOPE === "preview"}/>;
}
