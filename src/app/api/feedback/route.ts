import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { BRAND } from "@/config/brand";
import { createServiceSupabaseClient } from "@/lib/supabase/server";
import { analyseStoredFeedback } from "@/lib/feedback/service";
import { consumeRateLimit } from "@/lib/feedback/rate-limit";
import { feedbackInputSchema, formatFeedbackValidationError } from "@/lib/feedback/validation";
import { isMoodBeta, unavailableInMoodBeta } from "@/lib/radio/beta-mode";
import { isStandaloneRadio } from "@/lib/radio/mode";
import { feedbackStore } from "@/lib/feedback/standalone-store";

const rateLimit = new Map<string, { count: number; resetAt: number }>();

function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function requestFingerprint(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const agent = request.headers.get("user-agent") ?? "unknown";
  return digest(`${forwarded}:${agent}`);
}

export async function POST(request: Request) {
  if (isMoodBeta()) return unavailableInMoodBeta("Feedback");
  if (consumeRateLimit(rateLimit, requestFingerprint(request))) {
    return NextResponse.json({ ok: false, code: "FEEDBACK_RATE_LIMITED", message: "Too many attempts. Please try again in a few minutes." }, { status: 429 });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ ok: false, code: "FEEDBACK_INVALID_JSON", message: "Review the feedback and try again." }, { status: 400 });
  }

  const parsed = feedbackInputSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, ...formatFeedbackValidationError(parsed.error) }, { status: 400 });
  }
  if (parsed.data.website) {
    return NextResponse.json({ ok: false, code: "FEEDBACK_REJECTED", message: "Unable to submit feedback." }, { status: 400 });
  }

  if (isStandaloneRadio()) {
    try { await feedbackStore.append({ rating: parsed.data.rating, comment: parsed.data.comment, category: parsed.data.category, channelSlug: parsed.data.channelSlug, submissionToken: parsed.data.submissionToken }); }
    catch (error) { if (error instanceof Error && error.message === "DUPLICATE") return NextResponse.json({ ok: false, code: "FEEDBACK_DUPLICATE", message: "This feedback was already submitted." }, { status: 409 }); return NextResponse.json({ ok: false, code: "FEEDBACK_SAVE_FAILED", message: "Feedback could not be saved. Your answers are still here; please retry." }, { status: 500 }); }
    return NextResponse.json({ ok: true, message: `Thank you for helping improve ${BRAND.name}.` });
  }

  const supabase = createServiceSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, code: "FEEDBACK_NOT_CONFIGURED", message: "Feedback is temporarily unavailable. Please try again later." }, { status: 503 });
  }

  if (parsed.data.channelId) {
    const { data: channel, error: channelError } = await supabase
      .from("channels")
      .select("id")
      .eq("id", parsed.data.channelId)
      .maybeSingle();

    if (channelError) {
      console.error("Feedback channel verification failed", { code: channelError.code });
      return NextResponse.json({ ok: false, code: "FEEDBACK_CHANNEL_CHECK_FAILED", message: "Feedback is temporarily unavailable. Please try again later." }, { status: 503 });
    }
    if (!channel) {
      return NextResponse.json({ ok: false, code: "FEEDBACK_CHANNEL_NOT_FOUND", field: "channelId", message: "The selected channel is no longer available. Submit general feedback or choose another channel." }, { status: 400 });
    }
  }

  const hasComment = Boolean(parsed.data.comment);
  const { data, error } = await supabase.from("feedback_submissions").insert({
    rating: parsed.data.rating,
    comment: parsed.data.comment,
    category: parsed.data.category,
    channel_id: parsed.data.channelId,
    song_id: parsed.data.songId,
    page_path: parsed.data.pagePath,
    anonymous_session_id: parsed.data.anonymousSessionId,
    app_version: parsed.data.appVersion,
    submission_token_hash: digest(parsed.data.submissionToken),
    sentiment_status: hasComment ? "pending" : "completed",
    sentiment_analyzed_at: hasComment ? null : new Date().toISOString(),
  }).select("id").single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json({ ok: false, code: "FEEDBACK_DUPLICATE", message: "This feedback was already submitted." }, { status: 409 });
    }
    console.error("Feedback insert failed", { code: error.code });
    return NextResponse.json({ ok: false, code: "FEEDBACK_SAVE_FAILED", message: "Feedback could not be saved. Your answers are still here; please retry." }, { status: 500 });
  }

  if (hasComment && data) {
    await analyseStoredFeedback(supabase, data.id, parsed.data.comment!);
  }

  return NextResponse.json({ ok: true, message: `Thank you for helping improve ${BRAND.name}.` });
}
