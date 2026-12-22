import "server-only";
import { isMoodBeta } from "@/lib/radio/beta-mode";
export function isWatchBeta() {
  return isMoodBeta() && process.env.CASSETTE_WATCH_BETA === "1";
}
