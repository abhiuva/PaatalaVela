"use client";

import { ExternalLink, Pause, Play, RefreshCw, Share2, Shuffle, SkipBack, SkipForward, Volume2 } from "lucide-react";
import { ChannelSelector } from "@/components/ChannelSelector";
import { Footer } from "@/components/Footer";
import { MoodBackground } from "@/components/MoodBackground";
import { NowPlaying } from "@/components/NowPlaying";
import { ScheduleTimeline } from "@/components/ScheduleTimeline";
import { YouTubePlayer } from "@/components/YouTubePlayer";
import { ConsentBanner } from "@/components/privacy/ConsentBanner";
import { SponsorPlacement } from "@/components/sponsor/SponsorPlacement";
import { useIndiaTime } from "@/hooks/useIndiaTime";
import { useCatalogue } from "@/hooks/useCatalogue";
import { useRadioPlayer } from "@/hooks/useRadioPlayer";
import { formatScheduleRange } from "@/lib/schedule";
import { getOrCreateSessionId, trackEvent } from "@/lib/analytics/client";
import { useSponsors } from "@/hooks/useSponsors";
import { useEffect, useState } from "react";
import { MomentNav } from "@/components/moments/MomentNav";
import type { ListenPreset } from "@/lib/moments/presets";
import { BetaTraffic, useBetaTraffic } from "@/components/presence/BetaTraffic";
import { FeedbackButton } from "@/components/feedback/FeedbackButton";
import { LiveListenerCount } from "@/components/presence/LiveListenerCount";
import { useListenerPresence } from "@/hooks/useListenerPresence";
import { BRAND } from "@/config/brand";
import { MoodAssistant } from "@/components/MoodAssistant";

export function RadioPlayer({ moodBeta = false, watchBeta = false, trafficBeta = false, localRadio = false, momentUi=false, initialPreset }: { moodBeta?: boolean; watchBeta?: boolean; trafficBeta?: boolean; localRadio?: boolean;momentUi?:boolean;initialPreset?:ListenPreset }) {
  const { now, formattedTime, formattedDate } = useIndiaTime();
  const catalogue = useCatalogue(!moodBeta);
  const sponsors = useSponsors(!moodBeta);
  const radio = useRadioPlayer(now, catalogue.channels, moodBeta);
  const [confirmedVideo, setConfirmedVideo] = useState<string | null>(null);
  useBetaTraffic(trafficBeta, "listen", radio.isPlaying && confirmedVideo !== null && confirmedVideo === radio.song?.youtubeVideoId);
  // Generated queues are already checked for playable YouTube IDs. The radio catalogue is independent.
  const canPlayCurrentSong = (!moodBeta || radio.playbackMode === "assistant") && Boolean(radio.song) && (radio.playbackMode !== "live" || radio.listenerOffset || radio.broadcastActive);
  const personalControlsEnabled = canPlayCurrentSong && (radio.playbackMode !== "live" || radio.listenerOffset);
  const youtubeUrl = radio.song ? `https://www.youtube.com/watch?v=${radio.song.youtubeVideoId}` : "#";
  const shareText = encodeURIComponent(
    `Listening to ${radio.channel.name} on ${BRAND.name}${radio.song ? `: ${radio.song.title} (${radio.song.film}) ${youtubeUrl}` : "."}`,
  );
  useListenerPresence({ isPlaying: radio.playbackConfirmed, hasUserInteracted: !moodBeta && radio.hasUserInteracted, channelSlug: radio.channel.slug, songId: radio.song?.id });

  useEffect(() => {
    getOrCreateSessionId();
  }, []);

  const selectChannel = (channelSlug: string) => {
    const channel = catalogue.channels.find((item) => item.slug === channelSlug);
    radio.selectChannel(channelSlug);
    if (channel?.id) void catalogue.refreshChannel(channel.id);
  };

  const selectedChannelLoading = catalogue.channelLoadState.channelId === radio.channel.id
    ? catalogue.channelLoadState.status
    : "idle";

  const moodAssistant = <MoodAssistant
    beta={moodBeta}
    initialPreset={initialPreset}
    active={radio.playbackMode === "assistant"}
    currentQueueIds={radio.assistantQueueIds}
    playedSongIds={radio.assistantPlayedIds}
    onActivate={radio.activateAssistantQueue}
  />;

  return (
    <>
      {!momentUi&&<MoodBackground channel={radio.channel} />}
      <main className={momentUi?"moment-shell moment-mode moment-listen":"mx-auto flex min-h-screen w-full max-w-7xl flex-col px-4 py-5 text-white sm:px-6 lg:px-8"}>
        {momentUi&&<MomentNav active="listen" watch={watchBeta} radio={localRadio} traffic={trafficBeta}/>}
        <header className="flex flex-col gap-4 pb-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-white/68">{momentUi ? "01 / LISTEN" : moodBeta ? "Mood Assistant beta" : "Music by mood and time"}</p>
            <h1 className="mt-2 break-words text-5xl font-black leading-none sm:text-7xl">{momentUi?"Music for right now.":BRAND.name}</h1>
            <p className="mt-3 max-w-2xl text-base leading-7 text-white/78">{momentUi ? "Choose a mood, language and time. Make the soundtrack yours." : moodBeta ? "Describe what you’re in the mood for and start a personal YouTube playlist." : radio.channel.strapline}</p>
            {!momentUi && trafficBeta && <div className="mt-3"><BetaTraffic enabled={trafficBeta}/></div>}
            {!momentUi && moodBeta && (watchBeta || localRadio) && <nav aria-label="Mood Assistant modes" className="mt-5 flex flex-wrap gap-2">
              <span aria-current="page" className="rounded-lg bg-amber-200 px-4 py-3 font-black text-neutral-950">Listen</span>
              {watchBeta && <a href="/watch" className="rounded-lg border border-white/20 bg-white/10 px-4 py-3 font-bold hover:bg-white/20">Watch · Meal breaks</a>}
              {localRadio && <a href="/live-radio" className="rounded-lg border border-white/20 bg-white/10 px-4 py-3 font-bold hover:bg-white/20">Live Radio</a>}
            </nav>}
            {moodBeta ? null : catalogue.isLoading ? (
              <p className="mt-3 inline-flex rounded-full border border-white/18 bg-black/22 px-3 py-1 text-xs font-semibold text-white/72">
                Loading songs
              </p>
            ) : selectedChannelLoading === "loading" ? (
              <p className="mt-3 inline-flex rounded-full border border-white/18 bg-black/22 px-3 py-1 text-xs font-semibold text-white/72">Loading songs</p>
            ) : selectedChannelLoading === "error" ? (
              <div className="mt-3 flex max-w-2xl items-center gap-3 rounded-md border border-red-200/30 bg-red-300/12 px-3 py-2 text-sm font-medium text-red-50">
                <span>Unable to load channel.</span>
                <button type="button" onClick={() => radio.channel.id && void catalogue.refreshChannel(radio.channel.id)} className="inline-flex items-center gap-1 rounded-sm px-2 py-1 font-bold focus:outline-none focus:ring-2 focus:ring-white">
                  <RefreshCw className="h-4 w-4" aria-hidden="true" /> Retry
                </button>
              </div>
            ) : catalogue.source === "local" ? (
              <p className="mt-3 max-w-2xl rounded-md border border-amber-200/30 bg-amber-300/12 px-3 py-2 text-sm font-medium text-amber-50">
                {catalogue.fallbackReason} {catalogue.diagnosticCode ? `(${catalogue.diagnosticCode})` : ""}
              </p>
            ) : radio.playbackMode === "live" && !radio.broadcastActive ? (
              <p className="mt-3 max-w-2xl rounded-md border border-amber-200/30 bg-amber-300/12 px-3 py-2 text-sm font-medium text-amber-50">
                Live radio is off. An administrator must Start the broadcast; playback never starts from listener polling.
              </p>
            ) : !radio.song ? (
              <p className="mt-3 max-w-2xl rounded-md border border-amber-200/30 bg-amber-300/12 px-3 py-2 text-sm font-medium text-amber-50">
                Songs are being added to this channel.
              </p>
            ) : radio.fallbackReason ? (
              <p className="mt-3 max-w-2xl rounded-md border border-amber-200/30 bg-amber-300/12 px-3 py-2 text-sm font-medium text-amber-50">
                {radio.fallbackReason}
              </p>
            ) : null}
          </div>
          {!moodBeta && <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
            <LiveListenerCount channelSlug={radio.channel.slug} channelName={radio.channel.name} />
            <div className="w-full rounded-lg border border-white/15 bg-black/28 p-4 text-left shadow-xl shadow-black/20 backdrop-blur sm:min-w-64 sm:text-right">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/58">India Time</p>
              <time dateTime={now.toISOString()} className="mt-1 block text-3xl font-black tabular-nums">
                {formattedTime}
              </time>
              <p className="text-sm text-white/70">{formattedDate} IST</p>
            </div>
          </div>}
        </header>

        <div className={moodBeta ? "w-full max-w-4xl flex-1" : "grid flex-1 grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(340px,0.75fr)]"}>
          <section className="min-w-0 space-y-5">
            {moodBeta && moodAssistant}
            {radio.song && (!moodBeta || radio.playbackMode === "assistant") ? (
              <NowPlaying channel={radio.channel} song={radio.song} pendingScheduledSwitch={radio.pendingScheduledSwitch} />
            ) : moodBeta ? null : (
              <section className="rounded-lg border border-white/15 bg-black/30 p-5 shadow-2xl shadow-black/20 backdrop-blur-md" aria-label="No song assigned">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/58">Now Playing</p>
                <h2 className="mt-3 text-3xl font-black">Songs are being added to this channel.</h2>
                <p className="mt-2 text-white/70">Verified songs will appear here after an administrator imports and assigns them.</p>
              </section>
            )}

            {(!moodBeta || canPlayCurrentSong) && <section className="rounded-lg border border-white/15 bg-black/30 p-4 shadow-2xl shadow-black/20 backdrop-blur-md sm:p-5" aria-label="Playback controls">
              <div className="grid grid-cols-4 gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={radio.previousTrack}
                  disabled={!personalControlsEnabled}
                  className="flex min-h-12 items-center justify-center gap-2 rounded-md border border-white/20 bg-white/10 px-3 font-bold text-white transition hover:bg-white/18 focus:outline-none focus:ring-2 focus:ring-white"
                  aria-label="Previous song"
                >
                  <SkipBack className="h-5 w-5" aria-hidden="true" />
                  <span className="hidden sm:inline">Previous</span>
                </button>
                <button
                  type="button"
                  onClick={radio.toggleShuffle}
                  disabled={!personalControlsEnabled || !radio.shuffleAvailable}
                  aria-label={radio.shuffleEnabled ? "Disable shuffle" : "Enable shuffle"}
                  aria-pressed={radio.shuffleEnabled}
                  title={radio.shuffleAvailable ? "Shuffle this channel" : "Shuffle requires at least two songs"}
                  className={`flex min-h-12 items-center justify-center gap-2 rounded-md border px-3 font-bold text-white transition focus:outline-none focus:ring-2 focus:ring-white disabled:cursor-not-allowed disabled:opacity-45 ${radio.shuffleEnabled ? "border-amber-200 bg-amber-300/25 shadow-[0_0_0_1px_rgba(253,230,138,0.35)] hover:bg-amber-300/30" : "border-white/20 bg-white/10 hover:bg-white/18"}`}
                >
                  <Shuffle className="h-5 w-5" aria-hidden="true" />
                  <span className="sr-only sm:not-sr-only">{radio.shuffleEnabled ? "Shuffle On" : "Shuffle"}</span>
                </button>
                <button
                  type="button"
                  onClick={radio.togglePlayback}
                  disabled={!canPlayCurrentSong}
                  className="flex min-h-12 items-center justify-center gap-2 rounded-md px-3 font-black text-black transition hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-white"
                  style={{ backgroundColor: radio.channel.palette.accent }}
                  aria-label={moodBeta ? radio.isPlaying ? "Pause playlist" : "Play playlist" : radio.isPlaying ? "Pause radio" : "Start radio"}
                >
                  {radio.isPlaying && !radio.playbackConfirmed ? <RefreshCw className="h-5 w-5 animate-spin" aria-hidden="true" /> : radio.isPlaying ? <Pause className="h-5 w-5" aria-hidden="true" /> : <Play className="h-5 w-5" aria-hidden="true" />}
                  <span className="hidden sm:inline">{radio.isPlaying && !radio.playbackConfirmed ? "Starting playback" : radio.isPlaying ? "Pause" : radio.resumeRequired ? "Tap to resume" : radio.autoplayBlocked ? "Tap to play" : "Start"}</span>
                </button>
                <button
                  type="button"
                  onClick={radio.nextTrack}
                  disabled={!personalControlsEnabled}
                  className="flex min-h-12 items-center justify-center gap-2 rounded-md border border-white/20 bg-white/10 px-3 font-bold text-white transition hover:bg-white/18 focus:outline-none focus:ring-2 focus:ring-white"
                  aria-label="Next song"
                >
                  <span className="hidden sm:inline">Next</span>
                  <SkipForward className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              {radio.playbackNotice ? <p className="mt-3 text-sm font-semibold text-amber-100" role="status">{radio.playbackNotice}</p> : null}
              {radio.isPlaying && !radio.playbackConfirmed && !radio.playbackNotice ? <p className="mt-3 text-sm font-semibold text-white/78" role="status">Starting playback</p> : null}
              {radio.autoplayBlocked && !radio.playbackNotice ? <p className="mt-3 text-sm font-semibold text-white/78" role="status">{radio.resumeRequired ? "Tap to resume" : "Tap to play"}</p> : null}
              {radio.playbackStatus === "exhausted" ? <p className="mt-3 text-sm font-semibold text-amber-100" role="status">No verified songs available.</p> : null}

              <label className="mt-5 flex items-center gap-3 text-sm font-semibold text-white/82">
                <Volume2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="sr-only">Volume</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={radio.volume}
                  onChange={(event) => radio.setVolume(Number(event.target.value))}
                  className="w-full accent-white focus:outline-none focus:ring-2 focus:ring-white"
                  aria-label="Volume"
                />
                <span className="w-10 text-right tabular-nums">{radio.volume}%</span>
              </label>

              {!moodBeta && (radio.manualChannelSlug || radio.listenerOffset || radio.playbackMode === "assistant") ? (
                <button
                  type="button"
                  onClick={radio.resumeSchedule}
                  className="mt-4 w-full rounded-md border border-white/30 bg-white/12 px-3 py-2 text-sm font-black text-white transition hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white"
                >
                  Return to Live Radio
                </button>
              ) : null}

              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <a
                  href={youtubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-disabled={!canPlayCurrentSong}
                  className="flex min-h-11 items-center justify-center gap-2 rounded-md border border-white/20 bg-white/10 px-3 text-sm font-bold text-white transition hover:bg-white/18 focus:outline-none focus:ring-2 focus:ring-white"
                  onClick={(event) => {
                    if (!canPlayCurrentSong || !radio.song) {
                      event.preventDefault();
                      return;
                    }
                    trackEvent("youtube_source_clicked", {
                      session_id: getOrCreateSessionId(),
                      song_id: radio.song.id,
                      channel_id: radio.channel.id ?? radio.channel.slug,
                    });
                  }}
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  Open on YouTube
                </a>
                <a
                  href={`https://wa.me/?text=${shareText}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-disabled={!canPlayCurrentSong}
                  className="flex min-h-11 items-center justify-center gap-2 rounded-md border border-white/20 bg-white/10 px-3 text-sm font-bold text-white transition hover:bg-white/18 focus:outline-none focus:ring-2 focus:ring-white"
                  onClick={(event) => {
                    if (!canPlayCurrentSong || !radio.song) {
                      event.preventDefault();
                      return;
                    }
                    trackEvent("whatsapp_share_clicked", {
                      session_id: getOrCreateSessionId(),
                      song_id: radio.song.id,
                      channel_id: radio.channel.id ?? radio.channel.slug,
                    });
                  }}
                >
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                  WhatsApp Share
                </a>
              </div>
            </section>}

            {(!momentUi || canPlayCurrentSong) && <YouTubePlayer
                queueEntryId={canPlayCurrentSong && radio.song ? radio.song.assignmentId : null}
                videoId={canPlayCurrentSong && radio.song ? radio.song.youtubeVideoId : null}
                isPlaying={radio.isPlaying}
                hasUserInteracted={radio.hasUserInteracted}
                volume={radio.volume}
                seekSeconds={radio.seekSeconds}
                seekRevision={radio.seekRevision}
                onReady={radio.handlePlayerReady}
                onPlaybackStarted={id => { setConfirmedVideo(id); radio.handlePlaybackStarted(id); }}
                onPlaybackInactive={() => setConfirmedVideo(null)}
                onAutoplayBlocked={radio.handleAutoplayBlocked}
                onResumeBlocked={radio.handleResumeBlocked}
                onVisibilityResume={radio.handleVisibilityResume}
                onEnded={radio.handleEnded}
                onError={radio.handlePlayerError}
                onPositionChange={radio.handlePositionChange}
              />}
            <SponsorPlacement campaigns={sponsors} channelId={radio.channel.id ?? ""} placementType="now_playing" />
          </section>

          {!moodBeta && <aside className="min-w-0 space-y-5">
            <section className="rounded-lg border border-white/15 bg-black/28 p-4 shadow-xl shadow-black/20 backdrop-blur-md" aria-label="Current channel">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/58">Current Channel</p>
              <h2 className="mt-2 text-2xl font-black">{radio.channel.name}</h2>
              <p className="font-[var(--font-noto-telugu)] text-xl text-white/82">{radio.channel.teluguName}</p>
              <dl className="mt-4 grid grid-cols-1 gap-3 text-sm text-white/78">
                <div>
                  <dt className="text-white/48">Slot</dt>
                  <dd className="font-semibold">{radio.channel.scheduled ? `${formatScheduleRange(radio.channel.schedule)} IST` : "On demand"}</dd>
                </div>
                <div>
                  <dt className="text-white/48">Next channel</dt>
                  <dd className="font-semibold">{radio.nextChannel.name}</dd>
                </div>
                <div>
                  <dt className="text-white/48">Playback mode</dt>
                  <dd className="font-semibold">{radio.playbackMode === "live" && !radio.listenerOffset ? "Shared scheduled live" : radio.playbackMode === "assistant" ? "Mood Assistant" : "Personal channel"}</dd>
                </div>
              </dl>
            </section>

            {moodAssistant}

            <ChannelSelector
              channels={radio.channels}
              activeChannelSlug={radio.channel.slug}
              scheduledChannelSlug={radio.scheduledChannel.slug}
              manualChannelSlug={radio.manualChannelSlug}
              onSelect={selectChannel}
              onResumeSchedule={radio.resumeSchedule}
            />

            <ScheduleTimeline channels={radio.channels} activeChannelSlug={radio.channel.slug} nextChannelSlug={radio.nextChannel.slug} />

            <SponsorPlacement campaigns={sponsors} channelId={radio.channel.id ?? ""} placementType="channel" />
          </aside>}
        </div>

        <Footer moodBeta={moodBeta} watchBeta={watchBeta} radioBeta={localRadio} />
      </main>
      {!moodBeta && <FeedbackButton channelId={radio.channel.id} channelSlug={radio.channel.slug} songId={radio.song?.id} appVersion={process.env.NEXT_PUBLIC_APP_VERSION} />}
      <ConsentBanner />
    </>
  );
}
