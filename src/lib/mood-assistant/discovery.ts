import "server-only";

import { fetchMoodCandidates } from "@/lib/mood-assistant/repository";
import { fetchBetaYouTubeMoodCandidates, fetchYouTubeMoodCandidates } from "@/lib/mood-assistant/youtube";
import { isMoodBetaEnabled, MoodBetaQuotaError, reserveMoodBetaSearch } from "@/lib/mood-assistant/beta-quota";
import type { MoodBetaDiscoveryReason, MoodCandidate, MoodCandidateSourceMode, MoodCandidateSourceReport, MoodIntent } from "@/lib/mood-assistant/types";

export type MoodCandidateDiscovery = {
  candidates: MoodCandidate[];
  source: MoodCandidateSourceReport;
};

export function configuredCandidateSourceMode(): MoodCandidateSourceMode {
  if (isMoodBetaEnabled()) return "youtube";
  const configured = process.env.MOOD_CANDIDATE_SOURCE?.trim().toLowerCase();
  return configured === "youtube" || configured === "hybrid" ? configured : "catalogue";
}

function uniqueCandidates(candidates: readonly MoodCandidate[]) {
  return candidates.filter((candidate, index, all) => all.findIndex((item) => item.youtubeVideoId === candidate.youtubeVideoId) === index);
}

export async function discoverMoodCandidates(
  intent: MoodIntent,
  dependencies: {
    mode?: MoodCandidateSourceMode;
    catalogue?: (intent: MoodIntent) => Promise<MoodCandidate[]>;
    youtube?: (intent: MoodIntent) => Promise<MoodCandidate[]>;
  } = {},
): Promise<MoodCandidateDiscovery> {
  if (isMoodBetaEnabled()) return discoverMoodBetaCandidates(intent, { catalogue: dependencies.catalogue });
  const mode = dependencies.mode ?? configuredCandidateSourceMode();
  const catalogue = dependencies.catalogue ?? fetchMoodCandidates;
  const youtube = dependencies.youtube ?? fetchYouTubeMoodCandidates;
  if (mode === "catalogue") {
    return { candidates: await catalogue(intent), source: { requested: mode, used: "catalogue", fallback: false } };
  }

  if (mode === "youtube") {
    try {
      const candidates = await youtube(intent);
      if (candidates.length > 0) return { candidates, source: { requested: mode, used: "youtube", fallback: false } };
    } catch {
      // The catalogue is the safe fallback for missing keys, quota errors, timeouts, and upstream failures.
    }
    return { candidates: await catalogue(intent), source: { requested: mode, used: "catalogue", fallback: true } };
  }

  const [catalogueResult, youtubeResult] = await Promise.allSettled([catalogue(intent), youtube(intent)]);
  const catalogueCandidates = catalogueResult.status === "fulfilled" ? catalogueResult.value : [];
  const youtubeCandidates = youtubeResult.status === "fulfilled" ? youtubeResult.value : [];
  if (catalogueCandidates.length > 0 && youtubeCandidates.length > 0) {
    return { candidates: uniqueCandidates([...catalogueCandidates, ...youtubeCandidates]), source: { requested: mode, used: "hybrid", fallback: false } };
  }
  if (youtubeCandidates.length > 0) {
    return { candidates: youtubeCandidates, source: { requested: mode, used: "youtube", fallback: catalogueResult.status === "rejected" } };
  }
  if (catalogueResult.status === "fulfilled") {
    return { candidates: catalogueCandidates, source: { requested: mode, used: "catalogue", fallback: true } };
  }
  throw catalogueResult.reason;
}

export async function discoverMoodBetaCandidates(
  intent: MoodIntent,
  dependencies: {
    catalogue?: (intent: MoodIntent) => Promise<MoodCandidate[]>;
    youtube?: (intent: MoodIntent) => Promise<{ candidates: MoodCandidate[]; cached: boolean }>;
  } = {},
): Promise<MoodCandidateDiscovery> {
  const youtube = dependencies.youtube ?? ((value) => fetchBetaYouTubeMoodCandidates(value, { beforeSearch: reserveMoodBetaSearch }));
  const catalogue = dependencies.catalogue ?? fetchMoodCandidates;
  let reason: MoodBetaDiscoveryReason = "no-matches";
  try {
    const direct = await youtube(intent);
    if (direct.candidates.length > 0) {
      return { candidates: direct.candidates, source: { requested: "youtube", used: "youtube", fallback: false, cached: direct.cached } };
    }
  } catch (error) {
    reason = error instanceof MoodBetaQuotaError ? error.reason : "youtube-unavailable";
  }
  // In the beta there may be no Supabase at all. Return a useful empty result rather than a server failure.
  const candidates = await catalogue(intent).catch(() => []);
  return {
    candidates,
    source: { requested: "youtube", used: candidates.length ? "catalogue" : "none", fallback: true, reason },
  };
}
