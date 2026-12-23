"use client";

import { useEffect, useState } from "react";
import { MomentNav } from "@/components/moments/MomentNav";
import { BetaTraffic, useBetaTraffic } from "@/components/presence/BetaTraffic";
import { YouTubePlayer } from "@/components/YouTubePlayer";
import { watchLanguageNames, type WatchRequest, type WatchResponse, type WatchVideo } from "@/lib/watch/types";

const button = "min-h-11 rounded-lg border border-white/20 bg-white/10 px-4 py-2 font-bold text-white hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-amber-200 disabled:opacity-50";
const control = "mt-1 min-h-11 w-full rounded-lg border border-white/20 bg-neutral-900 p-2 text-white";

function duration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return seconds % 60 ? `${minutes} min ${seconds % 60} sec` : `${minutes} min`;
}
function availability(result: WatchResponse) {
  if (result.reason === "daily-cap") return "Today's shared beta search limit is reached. Try again later.";
  if (result.reason === "protection-unavailable" || result.reason === "youtube-unavailable") return "New video sessions are temporarily unavailable.";
  if (result.videos.length === 0) return "No suitable videos found. Try another comedy style.";
  if (!result.fulfilled) return `Only ${duration(result.durationSeconds)} found for your ${duration(result.targetSeconds)} break. This is a shorter session.`;
  return `Your ${duration(result.targetSeconds)} break has a ${duration(result.durationSeconds)} session ready.`;
}

export function WatchAssistant({trafficBeta=false, localRadio=false,momentUi=false,initialMeal="dinner"}: {trafficBeta?:boolean;localRadio?:boolean;momentUi?:boolean;initialMeal?:"lunch"|"dinner"}) {
  const [ready, setReady] = useState(false);
  const [meal, setMeal] = useState<WatchRequest["meal"]>(initialMeal);
  const [language, setLanguage] = useState<WatchRequest["language"]>("te");
  const [resultLanguage, setResultLanguage] = useState<WatchRequest["language"]>("te");
  const [genre, setGenre] = useState<WatchRequest["genre"]>("comedy");
  const [minutes, setMinutes] = useState<WatchRequest["minutes"]>(30);
  const [result, setResult] = useState<WatchResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [queue, setQueue] = useState<WatchVideo[]>([]);
  const [index, setIndex] = useState(0);
  const [session, setSession] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [notice, setNotice] = useState("");
  const [finished, setFinished] = useState(false);
  const current = queue[index];
  const [confirmedVideo, setConfirmedVideo] = useState<string | null>(null);
  useBetaTraffic(trafficBeta,"watch",playing && confirmedVideo!==null && current?.id===confirmedVideo);

  useEffect(() => {
    setReady(true);
    const pauseWhenHidden = () => {
      if (document.visibilityState === "hidden") setPlaying(false);
    };
    document.addEventListener("visibilitychange", pauseWhenHidden);
    return () => document.removeEventListener("visibilitychange", pauseWhenHidden);
  }, []);

  async function generate(regenerate: boolean) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/watch", {
        method: "POST",
        signal: AbortSignal.timeout(20_000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ meal, genre, minutes, language, excludeVideoIds: regenerate ? result?.videos.map(video => video.id) ?? [] : [] }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.message ?? "Unable to build a session.");
      setResult(payload);
      setResultLanguage(language);
    } catch (caught) {
      setError(caught instanceof Error && ["TimeoutError", "AbortError"].includes(caught.name) ? "Video search took too long. Check your connection and try again." : caught instanceof Error ? caught.message : "Unable to build a session.");
    } finally {
      setBusy(false);
    }
  }

  function start() {
    if (!result?.videos.length) return;
    setQueue(result.videos);
    setIndex(0);
    setSession(value => value + 1);
    setFinished(false);
    setNotice("Starting video…");
    setPlaying(true);
  }

  function next() {
    if (!current) return;
    if (index + 1 >= queue.length) {
      setIndex(queue.length);
      setPlaying(false);
      setFinished(true);
      setNotice("");
      return;
    }
    setIndex(index + 1);
    setNotice("Starting video…");
    setPlaying(document.visibilityState === "visible");
  }

  function toggle() {
    setPlaying(value => !value);
    setNotice("");
  }

  return <main className={momentUi?"moment-shell moment-mode moment-watch":"mx-auto min-h-screen max-w-5xl px-4 py-6 text-white sm:px-8"}>
    {momentUi&&<MomentNav active="watch" watch radio={localRadio} traffic={trafficBeta}/>}
    <header className="mb-6">
      {!momentUi&&<nav aria-label="Mood Assistant modes" className="mb-5 flex flex-wrap gap-2">
        <a className={button} href="/">Listen</a>
        <span aria-current="page" className="rounded-lg bg-amber-200 px-4 py-3 font-black text-neutral-950">Watch</span>
        {localRadio && <a href="/live-radio" className={button}>Live Radio</a>}
      </nav>}
      {!momentUi&&trafficBeta && <div className="mb-4"><BetaTraffic enabled={trafficBeta}/></div>}
      <p className="text-xs font-bold uppercase tracking-[0.24em] text-amber-200">{momentUi?"02 / WATCH":"CassettePlay · Watch beta"}</p>
      <h1 className="mt-2 text-4xl font-black sm:text-6xl">Enjoy your break.</h1>
      <p className="mt-3 max-w-2xl text-white/75">Tell us how much time you have. We'll find a time-boxed collection of comedy videos in your chosen language from YouTube, so you can eat without scrolling.</p>
    </header>
    <section className="rounded-2xl border border-white/15 bg-white/5 p-5">
      <h2 className="text-xl font-bold">Plan your meal break</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm font-semibold">Meal<select disabled={!ready || busy} aria-label="Meal" className={control} value={meal} onChange={e => setMeal(e.target.value as WatchRequest["meal"])}><option value="lunch">Lunch break</option><option value="dinner">Dinner break</option></select></label>
        <label className="text-sm font-semibold">Language<select disabled={!ready || busy} aria-label="Language" className={control} value={language} onChange={e => setLanguage(e.target.value as WatchRequest["language"])}>{Object.entries(watchLanguageNames).map(([code,name]) => <option key={code} value={code}>{name}</option>)}</select></label>
        <label className="text-sm font-semibold">Comedy style<select disabled={!ready || busy} aria-label="Comedy style" className={control} value={genre} onChange={e => setGenre(e.target.value as WatchRequest["genre"])}><option value="comedy">Comedy sketches</option><option value="stand-up">Stand-up</option><option value="film-comedy">Movie comedy scenes</option></select></label>
        <label className="text-sm font-semibold">Time available<select disabled={!ready || busy} aria-label="Time available" className={control} value={minutes} onChange={e => setMinutes(Number(e.target.value) as WatchRequest["minutes"])}><option value={15}>15 minutes</option><option value={30}>30 minutes</option><option value={45}>45 minutes</option></select></label>
      </div>
      <p className="mt-3 text-xs text-white/65">Source: YouTube · Matches based on video metadata, not a review of full video content.</p>
      <button type="button" className="mt-4 min-h-12 w-full rounded-lg bg-amber-200 px-4 font-black text-neutral-950 disabled:opacity-50" disabled={!ready || busy} onClick={() => void generate(false)}>{busy ? "Finding videos…" : "Create my session"}</button>
      {error && <p role="alert" className="mt-3 text-red-200">{error}</p>}
      {result && <div aria-live="polite" className="mt-5 border-t border-white/15 pt-4">
        <p className={result.fulfilled ? "font-bold text-amber-100" : "font-bold text-white/80"}>{availability(result)}</p>
        {result.videos.length > 0 && <>
          <p className="mt-1 text-sm text-white/65">{watchLanguageNames[resultLanguage]} · {result.videos.length} videos · {duration(result.durationSeconds)} · YouTube advertisements may add time.</p>
          <ol className="mt-3 divide-y divide-white/10">
            {result.videos.map((video, i) => <li key={video.id} className="flex gap-3 py-3">
              <span className="text-white/50">{i + 1}</span>
              <div className="min-w-0 flex-1"><a href={`https://www.youtube.com/watch?v=${video.id}`} target="_blank" rel="noreferrer" className="font-bold hover:underline">{video.title}</a><p className="text-xs text-white/60">{video.creator} · {duration(video.durationSeconds)} · YouTube</p></div>
            </li>)}
          </ol>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="min-h-11 rounded-lg bg-amber-200 px-4 py-2 font-black text-neutral-950 focus:outline-none focus:ring-2 focus:ring-white" type="button" onClick={start}>{current ? "Play new session" : result.fulfilled ? "Play session" : "Play shorter session"}</button>
            <button className={button} type="button" disabled={busy} onClick={() => void generate(true)}>Try different videos</button>
          </div>
        </>}
      </div>}
    </section>

    {current && <section aria-label="Watch playback" className="mt-5 rounded-2xl border border-white/15 bg-black/30 p-4">
      <p className="text-xs uppercase tracking-widest text-white/60">Video {index + 1} of {queue.length} · YouTube</p>
      <h2 className="mb-3 mt-1 text-xl font-black">{current.title}</h2>
      <YouTubePlayer
        key={session}
        queueEntryId={session + ":" + index + ":" + current.id}
        videoId={current.id} isPlaying={playing} hasUserInteracted volume={80}
        seekSeconds={0} seekRevision={index} onReady={() => {}}
        onPlaybackStarted={id => { if (id === current.id) {setConfirmedVideo(id);setPlaying(true);setNotice("");} }}
        onPlaybackInactive={() => setConfirmedVideo(null)}
        onAutoplayBlocked={() => { setPlaying(false); setNotice("Tap Play to continue, or use the Play button inside the YouTube player."); }}
        onResumeBlocked={() => { setPlaying(false); setNotice("Tap Play to resume, or use the Play button inside the YouTube player."); }}
        onVisibilityResume={() => false}
        onEnded={next}
        onError={() => { setPlaying(false); setNotice("This video is unavailable. Try the next video or open it on YouTube."); }}
        onPositionChange={() => {}}
      />
      {notice && <p role="status" className="mt-3 text-amber-100">{notice}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={button} onClick={toggle}>{playing ? "Pause" : "Play"}</button>
        <button type="button" className={button} onClick={next}>{index + 1 === queue.length ? "Finish session" : "Next video"}</button>
        <a href={`https://www.youtube.com/watch?v=${current.id}`} target="_blank" rel="noreferrer" className={button}>Open on YouTube</a>
      </div>
    </section>}
    {finished && <p role="status" className="mt-5 rounded-xl border border-amber-200/30 p-4 font-bold text-amber-100">Session finished. Enjoy the rest of your day!</p>}
    <footer className="mt-8 flex flex-wrap gap-4 text-xs text-white/60"><a className="underline" href="/privacy">Privacy</a><a className="underline" href="/terms">Terms</a><a className="underline" href="https://www.youtube.com/t/terms">YouTube Terms</a></footer>
  </main>;
}
