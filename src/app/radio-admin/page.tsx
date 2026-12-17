import { isMoodBeta } from "@/lib/radio/beta-mode";
import { MoodBetaAdmin } from "./mood-beta-admin";
import { RadioAdmin } from "./radio-admin";

export const dynamic = "force-dynamic";
export default function RadioAdminPage() { return isMoodBeta() ? <MoodBetaAdmin /> : <RadioAdmin />; }
