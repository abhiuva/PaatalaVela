import { isBetaFeedbackEnabled } from "@/lib/beta-feedback/flag";
import { feedbackInput } from "@/lib/beta-feedback/model";
import { submitFeedback, FeedbackStoreError } from "@/lib/beta-feedback/store";
import { crossOrigin, parseSmallJSON, throttled } from "@/lib/beta-feedback/request";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
const fail = (status:number, code:string) => Response.json({ok:false, code}, {status, headers});
export async function POST(request: Request) {
  if (!isBetaFeedbackEnabled()) return fail(404,"disabled");
  if (crossOrigin(request)) return fail(403,"origin");
  if (throttled(request, "submit")) return fail(429,"rate_limited");
  let raw: unknown;
  try { raw = await parseSmallJSON(request); } catch { return fail(400, "invalid_input"); }
  const parsed = feedbackInput.safeParse(raw);
  if (!parsed.success) return fail(400,"invalid_input");
  try {
    const result = await submitFeedback(parsed.data);
    return Response.json({ok:true, ...result}, {headers});
  } catch (error) {
    if (error instanceof FeedbackStoreError && error.code === "daily_cap") return fail(429,"daily_cap");
    return fail(503,"storage_unavailable");
  }
}
