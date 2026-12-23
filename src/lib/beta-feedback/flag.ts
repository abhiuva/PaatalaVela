import "server-only";
import { isMoodBeta } from "@/lib/radio/beta-mode";

export function isBetaFeedbackEnabled() {
  return isMoodBeta() && process.env.CASSETTE_BETA_FEEDBACK === "1" &&
    (process.env.MOOD_BETA_SCOPE === "production" || process.env.MOOD_BETA_SCOPE === "preview");
}
