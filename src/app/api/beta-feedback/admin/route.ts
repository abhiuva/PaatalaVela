import { isBetaFeedbackEnabled } from "@/lib/beta-feedback/flag";
import { readFeedbackSummary } from "@/lib/beta-feedback/store";
import { authorized } from "@/lib/radio/admin-auth";
import { crossOrigin, throttled } from "@/lib/beta-feedback/request";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
const fail = (status:number, code:string) => Response.json({ok:false, code}, {status, headers});
export async function GET(request: Request) {
  if (!isBetaFeedbackEnabled()) return fail(404,"disabled");
  if (crossOrigin(request)) return fail(403,"origin");
  if (throttled(request,"admin")) return fail(429,"rate_limited");
  if (!authorized(request)) return fail(401,"unauthorized");
  try {
    const summary = await readFeedbackSummary();
    return Response.json({ok:true, summary}, {headers});
  } catch {
    return fail(503,"storage_unavailable");
  }
}
