import "server-only";

export function isMoodBeta() {
  return process.env.CASSETTE_MOOD_BETA === "1";
}

export const betaNoStore = { "Cache-Control": "private, no-store" };

export function unavailableInMoodBeta(feature: string) {
  const message = feature + " is unavailable during the Mood Assistant beta.";
  return Response.json({ ok: false, code: "UNAVAILABLE_IN_MOOD_BETA", error: message, message }, {
    status: 503,
    headers: betaNoStore,
  });
}

// The existing manifest store writes files. Never enable it on Netlify.
export function isLocalRadioPreview() {
  return isMoodBeta() && process.env.CASSETTE_LOCAL_RADIO_PREVIEW === "1" &&
    process.env.MOOD_BETA_SCOPE === "preview" && process.env.NETLIFY !== "true" &&
    Boolean(process.env.RADIO_DATA_DIR);
}

export function isHostedRadioBeta() {
  return isMoodBeta() && process.env.CASSETTE_HOSTED_RADIO_BETA === "1" &&
    (process.env.MOOD_BETA_SCOPE === "production" || process.env.MOOD_BETA_SCOPE === "preview");
}
export function isRadioBetaAvailable() { return isHostedRadioBeta() || isLocalRadioPreview(); }
