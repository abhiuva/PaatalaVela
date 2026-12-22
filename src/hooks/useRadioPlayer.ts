"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { channels as localChannels } from "@/data/channels";
import { getChannelBySlug, getNextChannel, getScheduledChannel } from "@/lib/schedule";
import { buildChannelQueue, getAdjacentQueueIndex, getNextQueueIndex, type PlaybackMode } from "@/lib/radio/queue";
import { initialPlaybackState, playbackReducer } from "@/lib/radio/playback-state";
import { trackRadioEvent } from "@/lib/radio/analytics";
import { createShuffleState, nextShuffledSong, previousShuffledSong, readShufflePreference, writeShufflePreference, type ShuffleState } from "@/lib/radio/shuffle";
import { LEGACY_STORAGE_KEYS, STORAGE_KEYS } from "@/config/brand";
import { readMigratedStorageValue } from "@/lib/storage/migrate";
import type { Channel, ChannelSlug, Song } from "@/types/radio";
import type { PlayerVisibilitySnapshot } from "@/types/youtube";
import type { LivePosition } from "@/lib/radio/standalone-types";

const STORAGE_KEY = STORAGE_KEYS.playback;
const VOLUME_STORAGE_KEY = STORAGE_KEYS.volume;
const MANUAL_EXPIRY_MS = 12 * 60 * 60 * 1000;
const DRIFT_SECONDS = 5;

type StoredPlayback = {
  playbackMode: PlaybackMode;
  selectedManualChannelSlug: ChannelSlug | null;
  manualStartedScheduleSlug: ChannelSlug | null;
  currentManualAssignmentId: string | null;
  currentManualSongId: string | null;
  currentManualPosition: number;
  volume: number;
  muted: boolean;
  lastUpdatedAt: number;
};

function readStoredPlayback(): StoredPlayback | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = readMigratedStorageValue(
      window.localStorage,
      STORAGE_KEY,
      LEGACY_STORAGE_KEYS.playback,
      (value) => {
        try {
          const candidate = JSON.parse(value) as Partial<StoredPlayback>;
          return candidate.playbackMode === "manual" && typeof (candidate.selectedManualChannelSlug ?? (candidate as { selectedManualChannelId?: unknown }).selectedManualChannelId) === "string" && typeof candidate.lastUpdatedAt === "number";
        } catch {
          return false;
        }
      },
    );
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<StoredPlayback> & {
      selectedManualChannelId?: ChannelSlug;
      manualStartedScheduleId?: ChannelSlug;
    };
    const selectedManualChannelSlug = parsed.selectedManualChannelSlug ?? parsed.selectedManualChannelId;
    const manualStartedScheduleSlug = parsed.manualStartedScheduleSlug ?? parsed.manualStartedScheduleId;
    if (!parsed.lastUpdatedAt || Date.now() - parsed.lastUpdatedAt > MANUAL_EXPIRY_MS) {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    if (parsed.playbackMode !== "manual" || !selectedManualChannelSlug) {
      return null;
    }
    return {
      playbackMode: "manual",
      selectedManualChannelSlug,
      manualStartedScheduleSlug: typeof manualStartedScheduleSlug === "string" ? manualStartedScheduleSlug : null,
      currentManualAssignmentId: typeof parsed.currentManualAssignmentId === "string" ? parsed.currentManualAssignmentId : null,
      currentManualSongId: typeof parsed.currentManualSongId === "string" ? parsed.currentManualSongId : null,
      currentManualPosition: Number.isFinite(parsed.currentManualPosition) ? Math.max(0, Number(parsed.currentManualPosition)) : 0,
      volume: Number.isFinite(parsed.volume) ? Math.min(100, Math.max(0, Number(parsed.volume))) : 70,
      muted: Boolean(parsed.muted),
      lastUpdatedAt: parsed.lastUpdatedAt,
    };
  } catch {
    return null;
  }
}

function readVolume() {
  if (typeof window === "undefined") {
    return 70;
  }

  const raw = readMigratedStorageValue(
    window.localStorage,
    VOLUME_STORAGE_KEY,
    LEGACY_STORAGE_KEYS.volume,
    (value) => {
      const candidate = Number(value);
      return Number.isFinite(candidate) && candidate >= 0 && candidate <= 100;
    },
  );
  if (raw === null) {
    return 70;
  }
  const volume = Number(raw);
  return Number.isFinite(volume) && volume >= 0 && volume <= 100 ? volume : 70;
}

function deviceCategory() {
  if (typeof window === "undefined") {
    return "desktop";
  }
  if (window.innerWidth < 640) {
    return "mobile";
  }
  if (window.innerWidth < 1024) {
    return "tablet";
  }
  return "desktop";
}

function assistantChannel(songs: Song[]): Channel {
  return {
    id: null,
    slug: "mood-assistant",
    mode: "on_demand",
    scheduled: false,
    languageCode: songs[0]?.languageCode ?? "multi",
    name: "Mood Assistant",
    teluguName: "మీ మూడ్ ప్లేలిస్ట్",
    strapline: "A session playlist selected from the verified CassettePlay catalogue.",
    mood: "Personal mix",
    backgroundImageUrl: null,
    schedule: { startHour: 0, endHour: 0 },
    palette: { from: "#171717", via: "#164e63", to: "#3f3f46", accent: "#fbbf24" },
    songs,
  };
}

export function useRadioPlayer(now: Date, availableChannels: Channel[] = localChannels, moodBeta = false) {
  const scheduledChannel = useMemo(() => getScheduledChannel(now, availableChannels), [availableChannels, now]);
  const [playbackState, dispatch] = useReducer(playbackReducer, initialPlaybackState);
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>("live");
  const [listenerOffset, setListenerOffset] = useState(false);
  const [manualStartedScheduleSlug, setManualStartedScheduleSlug] = useState<ChannelSlug | null>(null);
  const [channelSlug, setChannelSlug] = useState<ChannelSlug>(scheduledChannel.slug);
  const [currentQueueEntryId, setCurrentQueueEntryId] = useState<string | null>(null);
  const [seekSeconds, setSeekSeconds] = useState(0);
  const [seekRevision, setSeekRevision] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasUserInteracted, setHasUserInteracted] = useState(false);
  const [volume, setVolume] = useState(70);
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const [boundaryStartedAt, setBoundaryStartedAt] = useState<number | null>(null);
  const [shuffleEnabled, setShuffleEnabled] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [playbackNotice, setPlaybackNotice] = useState<string | null>(null);
  const [resumeRequired, setResumeRequired] = useState(false);
  const [assistantSongs, setAssistantSongs] = useState<Song[]>([]);
  const [assistantGenerationId, setAssistantGenerationId] = useState<string | null>(null);
  const [assistantPlayedIds, setAssistantPlayedIds] = useState<string[]>([]);
  const [broadcastActive, setBroadcastActive] = useState(false);
  const [authoritativeLive, setAuthoritativeLive] = useState<LivePosition | null>(null);
  const [liveSyncRevision, setLiveSyncRevision] = useState(0);
  const currentPositionRef = useRef(0);
  const lastHandledEndedKeyRef = useRef<string | null>(null);
  const failedQueueEntryIdsRef = useRef<Set<string>>(new Set());
  const impressedChannelIdsRef = useRef<Set<string>>(new Set());
  const shuffleStateRef = useRef<ShuffleState | null>(null);
  const recentQueueEntriesRef = useRef<{ channelKey: string; ids: string[] }>({ channelKey: "", ids: [] });
  const confirmedPlayingKeyRef = useRef<string | null>(null);
  const didRestorePlaybackRef = useRef(false);
  const didRestoreVolumeRef = useRef(false);
  const playerReadyRef = useRef(false);
  const assistantPlayedIdsRef = useRef<Set<string>>(new Set());
  const authoritativeLiveRef = useRef<LivePosition | null>(null);

  const selectedChannel = useMemo(() => {
    if (playbackMode === "assistant") return assistantChannel(assistantSongs);
    const channel = availableChannels.find((item) => item.slug === channelSlug) ?? scheduledChannel;
    if (playbackMode === "live" && !listenerOffset && authoritativeLive?.channelSlug === channel.slug) return { ...channel, songs: [authoritativeLive.song] };
    return channel;
  }, [assistantSongs, authoritativeLive, availableChannels, channelSlug, listenerOffset, playbackMode, scheduledChannel]);
  const selectedChannelReference = selectedChannel.id;
  const scheduledChannelReference = scheduledChannel.id;
  const queueMode = playbackMode === "live" ? "live" : "manual";
  const activeQueue = useMemo(() => buildChannelQueue(selectedChannel, queueMode), [queueMode, selectedChannel]);
  const requestedTrackIndex = activeQueue.items.findIndex((item) => item.assignmentId === currentQueueEntryId);
  const trackIndex = requestedTrackIndex >= 0 ? requestedTrackIndex : 0;
  const song = activeQueue.items[trackIndex] ?? null;
  const nextChannel = useMemo(() => getNextChannel(selectedChannel.slug, availableChannels), [availableChannels, selectedChannel.slug]);
  const pendingScheduledSwitch = playbackMode === "live" && scheduledChannel.slug !== selectedChannel.slug;

  useEffect(() => {
    if (moodBeta) return;
    const controller = new AbortController();
    let timeout: number | null = null;
    const synchronise = async () => {
      timeout = null;
      const requestStarted = performance.now();
      try {
        const response = await fetch("/api/radio/live", { cache: "no-store", signal: controller.signal });
        if (!response.ok) return;
        const position = await response.json() as LivePosition | { active: false; serverTime: string };
        if (!position.active) {
          setBroadcastActive(false);
          setAuthoritativeLive(null);
          if (playbackMode === "live" && !listenerOffset) setIsPlaying(false);
          timeout = window.setTimeout(synchronise, 2000);
          return;
        }
        setBroadcastActive(true);
        if (playbackMode === "live" && !listenerOffset) {
          const transitSeconds = Math.max(0, (performance.now() - requestStarted) / 2000);
          const target = Math.min((position.song.durationSeconds ?? Infinity) - 1, position.offsetSeconds + transitSeconds);
          const previous = authoritativeLiveRef.current;
          const changedTrack = previous?.sessionId !== position.sessionId || previous.song.youtubeVideoId !== position.song.youtubeVideoId || previous.manifestVersion !== position.manifestVersion;
          authoritativeLiveRef.current = position;
          setAuthoritativeLive(position);
          setChannelSlug(position.channelSlug);
          setCurrentQueueEntryId(position.song.assignmentId ?? null);
          if (changedTrack || Math.abs(currentPositionRef.current - target) > DRIFT_SECONDS) {
            setSeekSeconds(target);
            setSeekRevision((current) => current + 1);
          }
        }
        timeout = window.setTimeout(synchronise, Math.max(100, Math.min(2000, position.resyncAfterMs)));
      } catch { /* retain the last known position during a transient poll failure */ }
      if (timeout === null && !controller.signal.aborted) timeout = window.setTimeout(synchronise, 2000);
    };
    void synchronise();
    return () => { controller.abort(); if (timeout !== null) window.clearTimeout(timeout); };
  }, [listenerOffset, liveSyncRevision, moodBeta, playbackMode]);

  useEffect(() => {
    if (!song) return;
    const channelKey = selectedChannel.id ?? selectedChannel.slug;
    const previous = recentQueueEntriesRef.current.channelKey === channelKey ? recentQueueEntriesRef.current.ids : [];
    recentQueueEntriesRef.current = { channelKey, ids: [...previous.filter((id) => id !== song.assignmentId), song.assignmentId].slice(-5) };
  }, [playbackMode, selectedChannel.id, selectedChannel.slug, song]);

  useEffect(() => {
    availableChannels.forEach((channel, index) => {
      if (!channel.id || impressedChannelIdsRef.current.has(channel.id)) return;
      impressedChannelIdsRef.current.add(channel.id);
      trackRadioEvent("channel_impression", { channel_id: channel.id, position: index + 1, language_code: channel.languageCode, channel_mode: channel.mode });
    });
  }, [availableChannels]);

  const syncToLive = useCallback(
    (reason: "initial" | "return" | "boundary" | "visibility" | "error") => {
      setPlaybackMode("live");
      setAssistantSongs([]);
      setAssistantGenerationId(null);
      assistantPlayedIdsRef.current = new Set();
      setAssistantPlayedIds([]);
      setManualStartedScheduleSlug(null);
      setListenerOffset(false);
      setFallbackReason(null);
      setAutoplayBlocked(false);
      setResumeRequired(false);
      setPlaybackNotice(null);
      setBoundaryStartedAt(null);
      failedQueueEntryIdsRef.current = new Set();
      setLiveSyncRevision((current) => current + 1);
      dispatch({ type: "RETURN_TO_LIVE", songId: authoritativeLive?.song.id ?? null });
      trackRadioEvent(reason === "return" ? "returned_to_live" : "live_position_calculated", {
        channel_id: null,
        drift_seconds: 0,
      });
    },
    [authoritativeLive?.song.id],
  );

  useEffect(() => {
    if (didRestorePlaybackRef.current) return;
    didRestorePlaybackRef.current = true;
    const timeout = window.setTimeout(() => {
      const stored = readStoredPlayback();
      const restoredVolume = stored?.volume ?? readVolume();
      didRestoreVolumeRef.current = true;
      setVolume(restoredVolume);
      if (moodBeta) return;
      if (stored?.playbackMode === "manual" && stored.selectedManualChannelSlug) {
        const channel = availableChannels.find((item) => item.slug === stored.selectedManualChannelSlug);
        if (channel) {
          const queue = buildChannelQueue(channel, "manual");
          const restoredIndex = Math.max(
            0,
            queue.items.findIndex((item) =>
              stored.currentManualAssignmentId
                ? item.assignmentId === stored.currentManualAssignmentId
                : item.id === stored.currentManualSongId,
            ),
          );
          setPlaybackMode("manual");
          setManualStartedScheduleSlug(stored.manualStartedScheduleSlug ?? scheduledChannel.slug);
          setChannelSlug(channel.slug);
          setCurrentQueueEntryId(queue.items[restoredIndex]?.assignmentId ?? null);
          setSeekSeconds(stored.currentManualPosition);
          setSeekRevision((current) => current + 1);
          return;
        }
      }
      syncToLive("initial");
    }, 0);

    return () => window.clearTimeout(timeout);
  }, [availableChannels, moodBeta, scheduledChannel.slug, syncToLive]);

  useEffect(() => {
    const timeout = window.setTimeout(() => setShuffleEnabled(readShufflePreference(window.localStorage)), 0);
    return () => window.clearTimeout(timeout);
  }, []);

  useEffect(() => {
    if (!didRestoreVolumeRef.current) return;
    window.localStorage.setItem(VOLUME_STORAGE_KEY, String(volume));
  }, [volume]);

  useEffect(() => {
    if (playbackMode !== "manual" || !song) {
      return;
    }

    const payload: StoredPlayback = {
      playbackMode: "manual",
      selectedManualChannelSlug: selectedChannel.slug,
      manualStartedScheduleSlug,
      currentManualAssignmentId: song.assignmentId,
      currentManualSongId: song.id,
      currentManualPosition: currentPositionRef.current,
      volume,
      muted: volume === 0,
      lastUpdatedAt: Date.now(),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }, [manualStartedScheduleSlug, playbackMode, selectedChannel.slug, song, volume, seekRevision]);

  useEffect(() => {
    if (playbackMode === "manual" && manualStartedScheduleSlug && scheduledChannel.slug !== manualStartedScheduleSlug) {
      const timeout = window.setTimeout(() => {
        window.localStorage.removeItem(STORAGE_KEY);
        setManualStartedScheduleSlug(null);
        syncToLive("boundary");
      }, 0);
      return () => window.clearTimeout(timeout);
    }

  }, [boundaryStartedAt, manualStartedScheduleSlug, playbackMode, scheduledChannel.slug, selectedChannel.slug, syncToLive]);

  const loadIndex = useCallback(
    (index: number, nextSeekSeconds = 0) => {
      const boundedIndex = activeQueue.items.length > 0 ? ((index % activeQueue.items.length) + activeQueue.items.length) % activeQueue.items.length : 0;
      const nextItem = activeQueue.items[boundedIndex];
      setCurrentQueueEntryId(nextItem?.assignmentId ?? null);
      if (playbackMode === "assistant" && nextItem) {
        assistantPlayedIdsRef.current.add(nextItem.id);
        setAssistantPlayedIds((current) => current.includes(nextItem.id) ? current : [...current, nextItem.id]);
      }
      setSeekSeconds(nextSeekSeconds);
      setSeekRevision((current) => current + 1);
      dispatch({ type: "NEXT", songId: nextItem?.id ?? "" });
    },
    [activeQueue.items, playbackMode],
  );

  const selectChannel = useCallback(
    (nextChannelSlug: ChannelSlug) => {
      const nextChannel = getChannelBySlug(nextChannelSlug, availableChannels);
      const nextChannelReference = nextChannel.id;
      const nextQueue = buildChannelQueue(nextChannel, "manual");
      window.localStorage.removeItem(STORAGE_KEY);
      setHasUserInteracted(true);
      setPlaybackMode("manual");
      setAssistantSongs([]);
      setAssistantGenerationId(null);
      assistantPlayedIdsRef.current = new Set();
      setAssistantPlayedIds([]);
      setManualStartedScheduleSlug(scheduledChannel.slug);
      setListenerOffset(false);
      setChannelSlug(nextChannelSlug);
      setCurrentQueueEntryId(nextQueue.items[0]?.assignmentId ?? null);
      setSeekSeconds(0);
      setSeekRevision((current) => current + 1);
      failedQueueEntryIdsRef.current = new Set();
      const nextChannelKey = nextChannel.id ?? nextChannel.slug;
      recentQueueEntriesRef.current = { channelKey: nextChannelKey, ids: [] };
      shuffleStateRef.current = createShuffleState(nextChannelKey, nextQueue.items, nextQueue.items[0]?.assignmentId ?? null);
      setAutoplayBlocked(false);
      setResumeRequired(false);
      setPlaybackNotice(null);
      setIsPlaying(nextQueue.items.length > 0);
      dispatch(nextQueue.items.length > 0
        ? { type: "CHANNEL_CHANGED", songId: nextQueue.items[0]?.id ?? null }
        : { type: "QUEUE_EMPTY" });
      trackRadioEvent("channel_changed", {
        previous_channel_id: selectedChannelReference,
        selected_channel_id: nextChannelReference,
        reason: "manual",
        playback_mode: "manual",
      });
      trackRadioEvent("channel_selected", {
        channel_id: nextChannelReference,
        previous_channel_id: selectedChannelReference,
        language_code: nextChannel.languageCode,
        channel_mode: nextChannel.mode,
      });
      trackRadioEvent("manual_mode_started", { channel_id: nextChannelReference });
    },
    [availableChannels, scheduledChannel.slug, selectedChannelReference],
  );

  const resumeSchedule = useCallback(() => {
    window.localStorage.removeItem(STORAGE_KEY);
    setManualStartedScheduleSlug(null);
    syncToLive("return");
  }, [syncToLive]);

  const activateAssistantQueue = useCallback((nextSongs: Song[], generationId: string) => {
    const uniqueSongs = nextSongs
      .filter((candidate) => candidate.active !== false && candidate.embedStatus === "available" && /^[A-Za-z0-9_-]{11}$/.test(candidate.youtubeVideoId))
      .filter((candidate, index, all) => all.findIndex((item) => item.id === candidate.id) === index);
    // In the personal-playlist beta, Play update means replace and play now.
    // Keep the existing non-beta radio refinement contract unchanged.
    const preservedCurrent = !moodBeta && playbackMode === "assistant" ? song : null;
    const played = assistantPlayedIdsRef.current;
    const queue = moodBeta ? uniqueSongs : [
      ...(preservedCurrent ? [preservedCurrent] : []),
      ...uniqueSongs.filter((candidate) => candidate.id !== preservedCurrent?.id && !played.has(candidate.id)),
    ];
    const nextEntry = preservedCurrent ?? buildChannelQueue(assistantChannel(queue), "manual").items[0] ?? null;
    const sameConfirmedEntry = playbackMode === "assistant" && isPlaying &&
      playbackState.status === "playing" && song != null && nextEntry != null &&
      song.assignmentId === nextEntry.assignmentId && song.youtubeVideoId === nextEntry.youtubeVideoId;

    window.localStorage.removeItem(STORAGE_KEY);
    setHasUserInteracted(true);
    setPlaybackMode("assistant");
    setManualStartedScheduleSlug(scheduledChannel.slug);
    setListenerOffset(false);
    setChannelSlug("mood-assistant");
    setAssistantSongs(queue);
    setAssistantGenerationId(generationId);
    if (!preservedCurrent) {
      assistantPlayedIdsRef.current = new Set(nextEntry ? [nextEntry.id] : []);
      setAssistantPlayedIds(nextEntry ? [nextEntry.id] : []);
      setCurrentQueueEntryId(nextEntry?.assignmentId ?? null);
      currentPositionRef.current = 0;
      setSeekSeconds(0);
      setSeekRevision((current) => current + 1);
    }
    failedQueueEntryIdsRef.current = new Set();
    shuffleStateRef.current = null;
    setShuffleEnabled(false);
    setAutoplayBlocked(false);
    setResumeRequired(false);
    setPlaybackNotice(null);
    setIsPlaying(queue.length > 0);
    dispatch(queue.length > 0
      ? { type: "CHANNEL_CHANGED", songId: nextEntry?.id ?? null }
      : { type: "QUEUE_EMPTY" });
    // An already playing, identical iframe entry may not emit another PLAYING event.
    if (sameConfirmedEntry) dispatch({ type: "PLAY" });
  }, [isPlaying, moodBeta, playbackMode, playbackState.status, scheduledChannel.slug, song]);

  const togglePlayback = useCallback(() => {
    setHasUserInteracted(true);
    setResumeRequired(false);
    setIsPlaying((current) => {
      dispatch({ type: current ? "PAUSE" : "PLAY" });
      if (current) {
        trackRadioEvent("radio_paused", { channel_id: selectedChannelReference, listened_seconds: Math.round(currentPositionRef.current) });
        trackRadioEvent("listening_duration_recorded", { channel_id: selectedChannelReference, ...(song ? { song_id: song.id } : {}), listening_seconds: Math.round(currentPositionRef.current), language_code: selectedChannel.languageCode, channel_mode: selectedChannel.mode });
      } else {
        setAutoplayBlocked(false);
        dispatch({ type: "START" });
        trackRadioEvent("radio_started", {
          playback_mode: playbackMode,
          channel_id: selectedChannelReference,
          scheduled_channel_id: scheduledChannelReference,
          source: "supabase",
          device_category: deviceCategory(),
          language_code: selectedChannel.languageCode,
          channel_mode: selectedChannel.mode,
        });
      }
      return !current;
    });
  }, [playbackMode, scheduledChannelReference, selectedChannel, selectedChannelReference, song]);

  const advanceQueue = useCallback(
    (direction: 1 | -1, userInitiated: boolean) => {
      if (playbackMode === "live" && !listenerOffset) return;
      if (activeQueue.items.length === 0) return;
      if (userInitiated) {
        setHasUserInteracted(true);
        if (playbackMode === "live") setListenerOffset(true);
        failedQueueEntryIdsRef.current = new Set();
        if (playbackMode === "assistant" && assistantGenerationId && song) {
          trackRadioEvent("assistant_song_skipped", { generation_id: assistantGenerationId, song_id: song.id, reason: "next" });
        }
      }
      let nextIndex = getAdjacentQueueIndex(activeQueue.items, song?.assignmentId ?? null, direction);
      if (shuffleEnabled && activeQueue.items.length > 1) {
        const channelKey = selectedChannel.id ?? selectedChannel.slug;
        const recentIds = recentQueueEntriesRef.current.channelKey === channelKey ? recentQueueEntriesRef.current.ids : [];
        const state = shuffleStateRef.current ?? createShuffleState(channelKey, activeQueue.items, song?.assignmentId ?? null, Math.random, recentIds);
        const result = direction === 1
          ? nextShuffledSong(state, channelKey, activeQueue.items, song?.assignmentId ?? null)
          : previousShuffledSong(state, activeQueue.items, song?.assignmentId ?? null);
        shuffleStateRef.current = result.state;
        const shuffledId = "nextId" in result ? result.nextId : result.previousId;
        const shuffledIndex = activeQueue.items.findIndex((item) => item.assignmentId === shuffledId);
        if (shuffledIndex >= 0) nextIndex = shuffledIndex;
      }
      loadIndex(nextIndex, 0);
    },
    [activeQueue.items, assistantGenerationId, listenerOffset, loadIndex, playbackMode, selectedChannel.id, selectedChannel.slug, shuffleEnabled, song],
  );

  const nextTrack = useCallback(() => advanceQueue(1, true), [advanceQueue]);
  const previousTrack = useCallback(() => advanceQueue(-1, true), [advanceQueue]);

  const toggleShuffle = useCallback(() => {
    if (playbackMode === "assistant" || (playbackMode === "live" && !listenerOffset)) return;
    if (activeQueue.items.length <= 1) return;
    const enabled = !shuffleEnabled;
    writeShufflePreference(window.localStorage, enabled);
    if (enabled) {
      const channelKey = selectedChannel.id ?? selectedChannel.slug;
      const recentIds = recentQueueEntriesRef.current.channelKey === channelKey ? recentQueueEntriesRef.current.ids : [];
      shuffleStateRef.current = createShuffleState(channelKey, activeQueue.items, song?.assignmentId ?? null, Math.random, recentIds);
      setPlaybackNotice("Upcoming songs shuffled");
    } else {
      shuffleStateRef.current = null;
      setPlaybackNotice(null);
    }
    setShuffleEnabled(enabled);
    trackRadioEvent("shuffle_mode_changed", {
      channel_id: selectedChannelReference,
      channel_slug: selectedChannel.slug,
      previous_mode: shuffleEnabled ? "shuffle" : "normal",
      new_mode: enabled ? "shuffle" : "normal",
    });
  }, [activeQueue.items, listenerOffset, playbackMode, selectedChannel.id, selectedChannel.slug, selectedChannelReference, shuffleEnabled, song?.assignmentId]);

  const handleEnded = useCallback(() => {
    if (!song) {
      return;
    }

    if (playbackMode === "live" && !listenerOffset) return;
    const endedKey = `${selectedChannel.id ?? selectedChannel.slug}:${song.assignmentId}:${seekRevision}`;
    if (lastHandledEndedKeyRef.current === endedKey) return;

    lastHandledEndedKeyRef.current = endedKey;
    dispatch({ type: "SONG_ENDED", songId: song.id });
    trackRadioEvent("song_completed", {
      song_id: song.id,
      channel_id: selectedChannelReference,
      listened_seconds: Math.min(currentPositionRef.current || song.durationSeconds, song.durationSeconds),
      completion_percent: Math.min(100, Math.round(((currentPositionRef.current || song.durationSeconds) / song.durationSeconds) * 100)),
    });
    trackRadioEvent("listening_duration_recorded", { channel_id: selectedChannelReference, song_id: song.id, listening_seconds: Math.round(Math.min(currentPositionRef.current || song.durationSeconds, song.durationSeconds)), language_code: selectedChannel.languageCode, channel_mode: selectedChannel.mode });

    if (pendingScheduledSwitch) {
      syncToLive("boundary");
      return;
    }

    advanceQueue(1, false);
  }, [advanceQueue, listenerOffset, pendingScheduledSwitch, playbackMode, seekRevision, selectedChannel, selectedChannelReference, song, syncToLive]);

  const handlePlayerError = useCallback((code = 0) => {
    if (!song) {
      return;
    }

    if (playbackMode === "live" && !listenerOffset) {
      setPlaybackNotice("Live source is temporarily unavailable; waiting for the server timeline.");
      return;
    }
    failedQueueEntryIdsRef.current.add(song.assignmentId);
    setPlaybackNotice("Song unavailable, trying next.");
    const exhausted = failedQueueEntryIdsRef.current.size >= activeQueue.items.length;
    dispatch({ type: "PLAYER_ERROR", songId: song.id, exhausted });
    trackRadioEvent("player_error", {
      song_id: song.id,
      channel_id: selectedChannelReference,
      youtube_error_category: code === 2 ? "invalid_parameter" : code === 5 ? "html5_error" : code === 100 ? "not_found" : code === 101 || code === 150 ? "embedding_disabled" : "unknown",
      recovery_success: !exhausted,
    });
    if (playbackMode === "assistant" && assistantGenerationId) {
      trackRadioEvent("assistant_song_skipped", { generation_id: assistantGenerationId, song_id: song.id, reason: "player_error" });
    }

    if (exhausted) {
      setIsPlaying(false);
      return;
    }

    let offset = 1;
    while (offset <= activeQueue.items.length) {
      const candidateIndex = getNextQueueIndex(activeQueue.items.length, trackIndex + offset - 1, 1);
      const candidate = activeQueue.items[candidateIndex];
      if (candidate && !failedQueueEntryIdsRef.current.has(candidate.assignmentId)) {
        trackRadioEvent("song_skipped", {
          song_id: song.id,
          channel_id: selectedChannelReference,
          reason: "player_error",
          listened_seconds: currentPositionRef.current,
        });
        if (shuffleEnabled) {
          const eligible = activeQueue.items.filter((item) => !failedQueueEntryIdsRef.current.has(item.assignmentId));
          const channelKey = selectedChannel.id ?? selectedChannel.slug;
          const recentIds = recentQueueEntriesRef.current.channelKey === channelKey ? recentQueueEntriesRef.current.ids : [];
          const state = shuffleStateRef.current ?? createShuffleState(channelKey, eligible, song.assignmentId, Math.random, recentIds);
          const result = nextShuffledSong(state, channelKey, eligible, song.assignmentId);
          shuffleStateRef.current = result.state;
          const shuffledIndex = activeQueue.items.findIndex((item) => item.assignmentId === result.nextId);
          if (shuffledIndex >= 0) loadIndex(shuffledIndex, 0);
        } else {
          loadIndex(candidateIndex, 0);
        }
        break;
      }
      offset += 1;
    }
  }, [activeQueue.items, assistantGenerationId, listenerOffset, loadIndex, playbackMode, selectedChannel.id, selectedChannel.slug, selectedChannelReference, shuffleEnabled, song, trackIndex]);

  const handlePlayerReady = useCallback(() => {
    if (playerReadyRef.current) return;
    playerReadyRef.current = true;
    dispatch({ type: "PLAYER_READY" });
  }, []);

  const handlePlaybackStarted = useCallback((videoId: string) => {
    if (!song || song.youtubeVideoId !== videoId) return;
    setAutoplayBlocked(false);
    setResumeRequired(false);
    setPlaybackNotice(null);
    setIsPlaying(true);
    dispatch({ type: "PLAY" });
    const key = `${selectedChannel.id ?? selectedChannel.slug}:${song.assignmentId}`;
    if (confirmedPlayingKeyRef.current === key) return;
    confirmedPlayingKeyRef.current = key;
    trackRadioEvent("song_started", {
      song_id: song.id,
      channel_id: selectedChannelReference,
      playback_mode: playbackMode,
      sequence: song.sequence ?? 0,
      started_from_seconds: Math.round(currentPositionRef.current),
      language_code: selectedChannel.languageCode,
      channel_mode: selectedChannel.mode,
    });
  }, [playbackMode, selectedChannel, selectedChannelReference, song]);

  const handleAutoplayBlocked = useCallback(() => {
    if (!isPlaying) return;
    setIsPlaying(false);
    setAutoplayBlocked(true);
    setResumeRequired(false);
    dispatch({ type: "PAUSE" });
  }, [isPlaying]);

  const handleResumeBlocked = useCallback(() => {
    if (!isPlaying) return;
    setIsPlaying(false);
    setAutoplayBlocked(true);
    setResumeRequired(true);
    setPlaybackNotice("Tap to resume");
    dispatch({ type: "PAUSE" });
  }, [isPlaying]);

  const handleVisibilityResume = useCallback((snapshot: PlayerVisibilitySnapshot) => {
    if (Number.isFinite(snapshot.positionSeconds)) currentPositionRef.current = Math.max(0, snapshot.positionSeconds);
    return true;
  }, []);

  const handlePositionChange = useCallback(
    (positionSeconds: number) => {
      currentPositionRef.current = positionSeconds;
      if (playbackMode !== "manual" || !song) {
        return;
      }
      const existing = readStoredPlayback();
      if (existing?.selectedManualChannelSlug === selectedChannel.slug) {
        window.localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            ...existing,
            currentManualAssignmentId: song.assignmentId,
            currentManualSongId: song.id,
            manualStartedScheduleSlug: existing.manualStartedScheduleSlug,
            currentManualPosition: positionSeconds,
            volume,
            muted: volume === 0,
            lastUpdatedAt: Date.now(),
          }),
        );
      }
    },
    [playbackMode, selectedChannel.slug, song, volume],
  );

  return {
    channels: availableChannels,
    channel: selectedChannel,
    scheduledChannel,
    nextChannel,
    song,
    queue: activeQueue,
    trackIndex,
    seekSeconds,
    seekRevision,
    isPlaying,
    hasUserInteracted,
    volume,
    playbackMode,
    playbackStatus: playbackState.status,
    playbackConfirmed: playbackState.status === "playing",
    playbackNotice,
    broadcastActive,
    autoplayBlocked,
    resumeRequired,
    assistantGenerationId,
    assistantQueueIds: playbackMode === "assistant" ? activeQueue.items.map((item) => item.id) : [],
    assistantPlayedIds,
    shuffleEnabled,
    shuffleAvailable: playbackMode !== "assistant" && activeQueue.items.length > 1,
    manualChannelSlug: playbackMode === "manual" ? selectedChannel.slug : null,
    listenerOffset,
    pendingScheduledSwitch,
    fallbackReason,
    setVolume,
    activateAssistantQueue,
    selectChannel,
    resumeSchedule,
    togglePlayback,
    nextTrack,
    previousTrack,
    toggleShuffle,
    handleEnded,
    handlePlayerError,
    handlePlayerReady,
    handlePlaybackStarted,
    handleAutoplayBlocked,
    handleResumeBlocked,
    handleVisibilityResume,
    handlePositionChange,
  };
}
