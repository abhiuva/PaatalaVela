import "server-only";
import { isMoodBeta } from "@/lib/radio/beta-mode";
export function isMomentUi() { return isMoodBeta() && process.env.CASSETTE_MOMENT_UI==="1"; }
