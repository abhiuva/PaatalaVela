"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PlayerVisibilitySnapshot, YTPlayer, YouTubePlayerStateChangeEvent } from "@/types/youtube";

type YouTubePlayerProps = {
  queueEntryId: string | null;
  videoId: string | null;
  isPlaying: boolean;
  hasUserInteracted: boolean;
  volume: number;
  seekSeconds: number;
  seekRevision: number;
  onReady: () => void;
  onPlaybackStarted: (videoId: string) => void;
  onPlaybackInactive?: () => void;
  onAutoplayBlocked: () => void;
  onResumeBlocked: () => void;
  onVisibilityResume: (snapshot: PlayerVisibilitySnapshot) => boolean;
  onEnded: () => void;
  onError: (code: number) => void;
  onPositionChange: (positionSeconds: number) => void;
};

const PLAYER_ELEMENT_ID = "telugu-radio-youtube-player";
const PLAY_CONFIRMATION_MS = 3000;
const SEEK_TOLERANCE_SECONDS = 1;
const RESUME_EVENT_DEDUP_MS = 750;

const PLAYER_LOAD_TIMEOUT_MS = 12_000;
let pendingApi: Promise<void> | null = null;

function loadYouTubeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (pendingApi) return pendingApi;

  pendingApi = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://www.youtube.com/iframe_api"]');
    const script = existing ?? document.createElement("script");
    const previous = window.onYouTubeIframeAPIReady;
    const complete = () => {
      if (window.YT?.Player) finish();
      else finish(new Error("YouTube player API unavailable"));
    };
    function finish(error?: Error) {
      window.clearTimeout(timer);
      script.removeEventListener("error", failed);
      if (window.onYouTubeIframeAPIReady === ready) window.onYouTubeIframeAPIReady = previous;
      if (error) {
        script.remove();
        reject(error);
      } else resolve();
    }
    function failed() { finish(new Error("YouTube player API failed to load")); }
    function ready() { try { previous?.(); } finally { complete(); } }
    const timer = window.setTimeout(failed, PLAYER_LOAD_TIMEOUT_MS);
    window.onYouTubeIframeAPIReady = ready;
    script.addEventListener("error", failed, { once: true });
    if (!existing) {
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      document.body.appendChild(script);
    }
  }).finally(() => { pendingApi = null; });
  return pendingApi;
}

export function YouTubePlayer(props: YouTubePlayerProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const latestRef = useRef(props);
  const loadedRequestKeyRef = useRef<string | null>(null);
  const appliedSeekRevisionRef = useRef<number | null>(null);
  const confirmationTimerRef = useRef<number | null>(null);
  const loadStartedPlaybackRef = useRef(false);
  const resumeAttemptPendingRef = useRef(false);
  const lastResumeCheckRef = useRef(Number.NEGATIVE_INFINITY);
  const [isReady, setIsReady] = useState(false);
  const [initializationFailed, setInitializationFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    latestRef.current = props;
  }, [props]);

  const clearConfirmationTimer = useCallback(() => {
    if (confirmationTimerRef.current !== null) {
      window.clearTimeout(confirmationTimerRef.current);
      confirmationTimerRef.current = null;
    }
  }, []);

  const expectPlayback = useCallback((reason: "start" | "resume" = "start") => {
    clearConfirmationTimer();
    confirmationTimerRef.current = window.setTimeout(() => {
      confirmationTimerRef.current = null;
      resumeAttemptPendingRef.current = false;
      if (reason === "resume") latestRef.current.onResumeBlocked();
      else latestRef.current.onAutoplayBlocked();
    }, PLAY_CONFIRMATION_MS);
  }, [clearConfirmationTimer]);

  useEffect(() => {
    let cancelled = false;
    let failed = false;
    let readyTimer: number | undefined;
    const host = hostRef.current;
    if (!host) return;
    loadedRequestKeyRef.current = null;
    appliedSeekRevisionRef.current = null;
    loadStartedPlaybackRef.current = false;
    resumeAttemptPendingRef.current = false;
    const failInitialization = () => {
      if (cancelled || failed) return;
      failed = true;
      window.clearTimeout(readyTimer);
      clearConfirmationTimer();
      playerRef.current?.destroy();
      playerRef.current = null;
      host.replaceChildren();
      setIsReady(false);
      setInitializationFailed(true);
      latestRef.current.onPlaybackInactive?.();
      if (latestRef.current.isPlaying) latestRef.current.onAutoplayBlocked();
    };
    void loadYouTubeApi().then(() => {
      if (cancelled || failed || playerRef.current || !window.YT?.Player) return;
      // Only the YouTube API owns this child. React owns the stable outer host,
      // so an iframe replacement, failure or retry cannot break reconciliation.
      const element = document.createElement("div");
      element.id = PLAYER_ELEMENT_ID;
      element.title = "YouTube player";
      host.replaceChildren(element);
      readyTimer = window.setTimeout(failInitialization, PLAYER_LOAD_TIMEOUT_MS);
      const initialVideoId = latestRef.current.videoId;
      playerRef.current = new window.YT.Player(PLAYER_ELEMENT_ID, {
        ...(initialVideoId ? { videoId: initialVideoId } : {}),
        playerVars: { controls: 1, modestbranding: 1, rel: 0, playsinline: 1, origin: window.location.origin },
        events: {
          onReady: (event) => {
            if (cancelled || failed) return;
            window.clearTimeout(readyTimer);
            const latest = latestRef.current;
            event.target.setVolume(latest.volume);
            setIsReady(true);
            latest.onReady();
          },
          onStateChange: (event: YouTubePlayerStateChangeEvent) => {
            if (cancelled || failed) return;
            const playerState = window.YT?.PlayerState;
            if (event.data === playerState?.PLAYING) {
              const currentVideoId = latestRef.current.videoId;
              const reportedId = event.target.getVideoData?.().video_id;
              if (reportedId && reportedId !== currentVideoId) return;
              clearConfirmationTimer();
              resumeAttemptPendingRef.current = false;
              if (currentVideoId) latestRef.current.onPlaybackStarted(currentVideoId);
            } else if (event.data === playerState?.ENDED) {
              latestRef.current.onPlaybackInactive?.();
              clearConfirmationTimer();
              const endedVideoId = event.target.getVideoData?.().video_id;
              if (endedVideoId && endedVideoId !== latestRef.current.videoId) return;
              latestRef.current.onEnded();
            } else {
              latestRef.current.onPlaybackInactive?.();
            }
          },
          onAutoplayBlocked: () => {
            if (cancelled || failed) return;
            clearConfirmationTimer();
            latestRef.current.onPlaybackInactive?.();
            const wasResuming = resumeAttemptPendingRef.current;
            resumeAttemptPendingRef.current = false;
            if (wasResuming) latestRef.current.onResumeBlocked();
            else if (latestRef.current.isPlaying) latestRef.current.onAutoplayBlocked();
          },
          onError: (event) => {
            if (cancelled || failed) return;
            latestRef.current.onPlaybackInactive?.();
            clearConfirmationTimer();
            latestRef.current.onError(event.data);
          },
        },
      });
    }).catch(failInitialization);
    return () => {
      cancelled = true;
      window.clearTimeout(readyTimer);
      clearConfirmationTimer();
      playerRef.current?.destroy();
      playerRef.current = null;
      host.replaceChildren();
    };
  }, [attempt, clearConfirmationTimer]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player || !isReady) return;
    if (!props.videoId) {
      clearConfirmationTimer();
      if (loadedRequestKeyRef.current !== null) player.stopVideo();
      loadedRequestKeyRef.current = null;
      appliedSeekRevisionRef.current = null;
      return;
    }
    const requestKey = `${props.queueEntryId ?? "unassigned"}:${props.videoId}`;
    const isDifferentEntry = loadedRequestKeyRef.current !== requestKey;
    const isNewSeekRequest = appliedSeekRevisionRef.current !== props.seekRevision;

    if (isDifferentEntry) {
      loadedRequestKeyRef.current = requestKey;
      appliedSeekRevisionRef.current = props.seekRevision;
      if (props.hasUserInteracted && props.isPlaying) {
        loadStartedPlaybackRef.current = true;
        player.loadVideoById(props.videoId);
        expectPlayback();
      } else {
        player.cueVideoById(props.videoId);
      }
      player.seekTo(props.seekSeconds, true);
      return;
    }

    if (isNewSeekRequest) {
      appliedSeekRevisionRef.current = props.seekRevision;
      const currentPosition = player.getCurrentTime();
      if (Math.abs(currentPosition - props.seekSeconds) >= SEEK_TOLERANCE_SECONDS) {
        player.seekTo(props.seekSeconds, true);
      }
      if (props.hasUserInteracted && props.isPlaying && player.getPlayerState?.() === window.YT?.PlayerState.ENDED) {
        loadStartedPlaybackRef.current = true;
        player.playVideo();
        expectPlayback();
      }
    }
  }, [clearConfirmationTimer, expectPlayback, isReady, props.hasUserInteracted, props.isPlaying, props.queueEntryId, props.seekRevision, props.seekSeconds, props.videoId]);

  useEffect(() => {
    playerRef.current?.setVolume(props.volume);
  }, [props.volume]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player || !isReady || !props.hasUserInteracted || !props.videoId) return;
    if (props.isPlaying) {
      if (loadStartedPlaybackRef.current) {
        loadStartedPlaybackRef.current = false;
        return;
      }
      if (player.getPlayerState?.() !== window.YT?.PlayerState.PLAYING) {
        player.playVideo();
        expectPlayback();
      }
    } else {
      clearConfirmationTimer();
      if (player.getPlayerState?.() !== window.YT?.PlayerState.PAUSED) player.pauseVideo();
    }
  }, [clearConfirmationTimer, expectPlayback, isReady, props.hasUserInteracted, props.isPlaying, props.seekRevision, props.videoId]);

  useEffect(() => {
    const reconcileAfterResume = () => {
      if (document.visibilityState !== "visible") return;
      const timestamp = performance.now();
      if (timestamp - lastResumeCheckRef.current < RESUME_EVENT_DEDUP_MS) return;
      lastResumeCheckRef.current = timestamp;
      const player = playerRef.current;
      const latest = latestRef.current;
      if (!player || !latest.videoId) return;
      const playerState = player.getPlayerState?.() ?? null;
      const currentEntryIsAuthoritative = latest.onVisibilityResume({
        queueEntryId: latest.queueEntryId,
        videoId: player.getVideoData?.().video_id ?? latest.videoId,
        positionSeconds: player.getCurrentTime(),
        playerState,
      });
      if (!currentEntryIsAuthoritative || !latest.hasUserInteracted || !latest.isPlaying || playerState === window.YT?.PlayerState.PLAYING || resumeAttemptPendingRef.current) return;
      resumeAttemptPendingRef.current = true;
      player.playVideo();
      expectPlayback("resume");
    };

    document.addEventListener("visibilitychange", reconcileAfterResume);
    window.addEventListener("pageshow", reconcileAfterResume);
    document.addEventListener("resume", reconcileAfterResume);
    return () => {
      document.removeEventListener("visibilitychange", reconcileAfterResume);
      window.removeEventListener("pageshow", reconcileAfterResume);
      document.removeEventListener("resume", reconcileAfterResume);
    };
  }, [expectPlayback]);

  useEffect(() => {
    if (!isReady || !props.isPlaying) return;
    const interval = window.setInterval(() => {
      const player = playerRef.current;
      if (player) latestRef.current.onPositionChange(player.getCurrentTime());
    }, 5000);
    return () => window.clearInterval(interval);
  }, [isReady, props.isPlaying]);

  return (
    <div className="overflow-hidden rounded-lg border border-white/20 bg-black shadow-2xl shadow-black/30">
      <div className="youtube-viewport" ref={hostRef} hidden={initializationFailed} aria-label="YouTube video player" />
      {initializationFailed && <div className="space-y-3 p-4" role="status">
        <p>The YouTube player could not load. Check your connection and try again.</p>
        <button type="button" className="min-h-11 rounded-md border border-white/40 px-4 font-bold" onClick={() => {
          setInitializationFailed(false);
          setIsReady(false);
          setAttempt(value => value + 1);
        }}>Retry player</button>
        {props.videoId && <a className="inline-flex min-h-11 items-center px-3 underline" href={`https://www.youtube.com/watch?v=${encodeURIComponent(props.videoId)}`} target="_blank" rel="noopener noreferrer">Open on YouTube</a>}
      </div>}
    </div>
  );
}
