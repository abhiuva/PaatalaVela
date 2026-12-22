import "server-only";

import { performance } from "node:perf_hooks";
import { configuredMoodInterpreter } from "@/lib/mood-assistant/provider";
import { RulesMoodInterpreter } from "@/lib/mood-assistant/rules";
import { configuredCandidateSourceMode, discoverMoodCandidates, type MoodCandidateDiscovery } from "@/lib/mood-assistant/discovery";
import { rankMoodPlaylist } from "@/lib/mood-assistant/recommendation";
import { moodIntentSchema, type MoodAssistantRequest, type MoodAssistantResponse, type MoodCandidate, type MoodInterpreter } from "@/lib/mood-assistant/types";

type GenerationDependencies = {
  provider?: MoodInterpreter | null;
  fallback?: MoodInterpreter;
  candidates?: (intent: ReturnType<typeof moodIntentSchema.parse>) => Promise<MoodCandidate[]>;
  discovery?: (intent: ReturnType<typeof moodIntentSchema.parse>) => Promise<MoodCandidateDiscovery>;
  now?: () => number;
  generationId?: () => string;
};

function assistantSummary(intent: ReturnType<typeof moodIntentSchema.parse>, count: number, durationSeconds: number, source: MoodCandidateDiscovery["source"]) {
  const details = [
    intent.languages.length > 0 ? intent.languages.map((code) => code === "te" ? "Telugu" : code === "hi" ? "Hindi" : code === "en" ? "English" : code.toUpperCase()).join("/") : null,
    intent.moods[0]?.replaceAll("-", " ") ?? null,
    intent.occasions[0]?.replaceAll("-", " ") ?? null,
  ].filter(Boolean);
  if (count === 0 && source.reason === "daily-cap") return "New Mood Assistant searches reached today’s beta limit. Try another mood that may already be cached, or come back after midnight Pacific time.";
  if (count === 0 && (source.reason === "protection-unavailable" || source.reason === "youtube-unavailable")) return "New YouTube mixes are temporarily unavailable. Try again in a few minutes.";
  if (intent.durationMinutes && durationSeconds < intent.durationMinutes * 60 && count > 0) {
    const minutes = Math.floor(durationSeconds / 60);
    const seconds = durationSeconds % 60;
    const actual = seconds ? `${minutes} min ${seconds} sec` : `${minutes} minutes`;
    return `I found ${count} verified matches, totaling ${actual}. That is short of your requested ${intent.durationMinutes} minutes. Try regenerating or a broader mood.`;
  }
  return count > 0
    ? `I found ${count} verified ${details.join(" + ")} ${source.used === "youtube" ? "YouTube" : source.used === "hybrid" ? "catalogue and YouTube" : "catalogue"} matches.`
    : "I could not find enough verified matches. Try a broader mood, language or era.";
}

async function interpretWithFallback(request: MoodAssistantRequest, dependencies: GenerationDependencies) {
  const fallback = dependencies.fallback ?? new RulesMoodInterpreter();
  const provider = dependencies.provider === undefined ? configuredMoodInterpreter() : dependencies.provider;
  if (!provider) return { intent: await fallback.interpret({ message: request.message, selections: request.selections }, request.conversationContext), providerMode: "fallback" as const };
  try {
    const intent = moodIntentSchema.parse(await provider.interpret({ message: request.message, selections: request.selections }, request.conversationContext));
    return { intent, providerMode: "provider" as const };
  } catch {
    return { intent: await fallback.interpret({ message: request.message, selections: request.selections }, request.conversationContext), providerMode: "fallback" as const };
  }
}

export async function generateMoodPlaylist(request: MoodAssistantRequest, dependencies: GenerationDependencies = {}): Promise<MoodAssistantResponse> {
  const now = dependencies.now ?? performance.now.bind(performance);
  const startedAt = now();
  const interpreted = await interpretWithFallback(request, dependencies);
  // The selected UI mode is authoritative, regardless of older conversation
  // constraints or a contradictory interpreter response.
  if (request.selections?.durationMinutes !== undefined) {
    interpreted.intent = { ...interpreted.intent, durationMinutes: request.selections.durationMinutes, songCount: null };
  } else if (request.selections?.songCount !== undefined) {
    interpreted.intent = { ...interpreted.intent, songCount: request.selections.songCount, durationMinutes: null };
  }
  const interpretationFinishedAt = now();
  const generationId = dependencies.generationId?.() ?? crypto.randomUUID();

  if (interpreted.intent.clarificationRequired) {
    const totalMs = Math.max(0, now() - startedAt);
    const { confidence: _confidence, ...publicIntent } = interpreted.intent;
    void _confidence;
    return {
      ok: true,
      generationId,
      intent: publicIntent,
      assistantResponse: interpreted.intent.clarificationQuestion ?? "What would you like to hear?",
      playlist: [],
      playlistDurationSeconds: 0,
      clarificationRequired: true,
      clarificationQuestion: interpreted.intent.clarificationQuestion,
      providerMode: interpreted.providerMode,
      candidateSource: { requested: configuredCandidateSourceMode(), used: "none", fallback: false },
      timings: { interpretationMs: interpretationFinishedAt - startedAt, catalogueMs: 0, rankingMs: 0, totalMs },
    };
  }

  const candidateStartedAt = interpretationFinishedAt;
  const discovery = dependencies.discovery
    ? await dependencies.discovery(interpreted.intent)
    : dependencies.candidates
      ? { candidates: await dependencies.candidates(interpreted.intent), source: { requested: "catalogue" as const, used: "catalogue" as const, fallback: false } }
      : await discoverMoodCandidates(interpreted.intent);
  const candidateFinishedAt = now();
  const ranked = rankMoodPlaylist(discovery.candidates, interpreted.intent, request.currentQueueIds, request.currentQueueVideoIds);
  const rankingFinishedAt = now();
  const { confidence: _confidence, ...publicIntent } = interpreted.intent;
  void _confidence;
  return {
    ok: true,
    generationId,
    intent: publicIntent,
    assistantResponse: assistantSummary(interpreted.intent, ranked.playlist.length, ranked.durationSeconds, discovery.source),
    playlist: ranked.playlist,
    playlistDurationSeconds: ranked.durationSeconds,
    clarificationRequired: false,
    clarificationQuestion: null,
    providerMode: interpreted.providerMode,
    candidateSource: discovery.source,
    timings: {
      interpretationMs: interpretationFinishedAt - startedAt,
      catalogueMs: candidateFinishedAt - candidateStartedAt,
      rankingMs: rankingFinishedAt - candidateFinishedAt,
      totalMs: rankingFinishedAt - startedAt,
    },
  };
}
