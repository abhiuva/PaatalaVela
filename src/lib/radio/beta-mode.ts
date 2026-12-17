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
