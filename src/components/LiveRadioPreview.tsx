"use client";
import { useEffect, useRef, useState } from "react";
import { YouTubePlayer } from "@/components/YouTubePlayer";
import { BetaTraffic, useBetaTraffic } from "@/components/presence/BetaTraffic";
import { channels } from "@/data/channels";
import type { LivePosition } from "@/lib/radio/standalone-types";

export function LiveRadioPreview({trafficBeta, watchBeta}:{trafficBeta:boolean;watchBeta:boolean}) {
  const [position,setPosition]=useState<LivePosition|null>(null);
  const [status,setStatus]=useState("Checking broadcast…");
  const [playing,setPlaying]=useState(false);
  const [joined,setJoined]=useState(false);
  const [confirmed,setConfirmed]=useState<string|null>(null);
  const [seek,setSeek]=useState(0);
  const [revision,setRevision]=useState(0);
  const currentKey=useRef("");
  useBetaTraffic(trafficBeta,"radio",playing && confirmed!==null && confirmed===position?.song.youtubeVideoId);
  useEffect(()=>{
    let cancelled=false;
    let timer:number|undefined;
    async function poll() {
      try {
        const response=await fetch("/api/radio/live",{cache:"no-store",signal:AbortSignal.timeout(4000)});
        if(!response.ok)throw new Error("Unavailable");
        const data=await response.json() as LivePosition|{active:false;serverTime:string};
        if(cancelled)return;
        if(data.active) {
          const key=data.sessionId+":"+data.song.youtubeVideoId;
          if(currentKey.current!==key) {
            currentKey.current=key;setConfirmed(null);setSeek(data.offsetSeconds);setRevision(value=>value+1);
          }
          setPosition(data);setStatus("On air · local preview");
        }else{
          currentKey.current="";setPosition(null);setPlaying(false);setConfirmed(null);setStatus("Off air · waiting for administrator");
        }
      }catch{if(!cancelled){setStatus("Broadcast status unavailable");setPlaying(false);}}
      finally{if(!cancelled)timer=window.setTimeout(()=>void poll(),2000);}
    }
    void poll();
    const hidden=()=>{if(document.visibilityState==="hidden")setPlaying(false);};
    document.addEventListener("visibilitychange",hidden);
    return()=>{cancelled=true;if(timer)clearTimeout(timer);document.removeEventListener("visibilitychange",hidden);};
  },[]);
  function join() {
    if(!position)return;
    setSeek(position.offsetSeconds);setRevision(value=>value+1);setJoined(true);setPlaying(true);
  }
  return <main className="mx-auto min-h-screen max-w-4xl px-4 py-6 text-white sm:px-8">
    <nav className="mb-6 flex flex-wrap gap-4 text-sm font-bold"><a href="/">Listen</a>{watchBeta&&<a href="/watch">Watch</a>}<span className="text-amber-200">Live Radio</span></nav>
    <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-200">CassettePlay · local preview</p>
    <h1 className="mt-2 text-4xl font-black">Live Radio</h1>
    <p className="mt-3 text-white/75">One scheduled station. Everyone joins the same server timeline; availability, ads and browser playback may add individual delay.</p>
    {trafficBeta&&<div className="mt-4"><BetaTraffic enabled/></div>}
    <section className="mt-6 rounded-xl border border-white/15 bg-white/5 p-4">
      <p role="status" className="font-bold text-amber-100">{status}</p>
      {position ? <>
        <p className="mt-3 text-sm text-white/60">{channels.find(c=>c.slug===position.channelSlug)?.name??position.channelSlug}</p>
        <h2 className="mt-1 text-2xl font-black">{position.song.title}</h2>
        <p className="mt-2 text-sm text-white/65">Schedule target: {Math.floor(position.offsetSeconds/60)}:{String(position.offsetSeconds%60).padStart(2,"0")} · YouTube</p>
        <div className="mt-4"><YouTubePlayer
          queueEntryId={position.song.assignmentId??position.song.id} videoId={position.song.youtubeVideoId}
          isPlaying={playing} hasUserInteracted={joined} volume={75} seekSeconds={seek} seekRevision={revision}
          onReady={()=>{}} onPlaybackStarted={id=>setConfirmed(id)} onPlaybackInactive={()=>setConfirmed(null)}
          onAutoplayBlocked={()=>setPlaying(false)} onResumeBlocked={()=>setPlaying(false)}
          onVisibilityResume={()=>false} onEnded={()=>setConfirmed(null)} onError={()=>{setPlaying(false);setStatus("Current video unavailable; try joining again after the next scheduled track.");}} onPositionChange={()=>{}}
        /></div>
        <div className="mt-4 flex gap-3"><button className="rounded-lg bg-amber-200 px-4 py-3 font-bold text-black" onClick={()=>playing?setPlaying(false):join()}>{playing?"Pause":"Join live"}</button><button className="rounded-lg border border-white/25 px-4 py-3 font-bold" onClick={join}>Resync to live</button></div>
      </>:<p className="mt-3 text-white/75">The administrator controls when the station starts and ends.</p>}
    </section>
    <p className="mt-6 text-sm text-white/60">Mood channels remain locked. <a className="underline" href="/admin">Local admin</a></p>
  </main>;
}
