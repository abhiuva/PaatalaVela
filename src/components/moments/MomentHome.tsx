"use client";
import { useEffect,useState } from "react";
import { ArrowUpRight, Headphones, Radio, Tv, Clock, Coffee, CarFront, Moon, Sparkles } from "lucide-react";
import { MomentNav } from "./MomentNav";
import { momentForHour } from "@/lib/moments/presets";
import type { LivePosition } from "@/lib/radio/standalone-types";
import { channels } from "@/data/channels";

type Props={hour:number;watch:boolean;radio:boolean;traffic:boolean;originals?:boolean;feedback?:boolean};
export function MomentHome({hour,watch,radio,traffic,originals=false,feedback=false}:Props){
 const [broadcast,setBroadcast]=useState<LivePosition|null>(null);
 const [stationStatus,setStationStatus]=useState<"checking"|"off"|"on"|"unavailable">("checking");
 const suggestion=momentForHour(hour);
 const moment=(!watch&&(suggestion.kind==="lunch"||suggestion.kind==="dinner"))?momentForHour(16):suggestion;
 useEffect(()=>{
  if(!radio)return;
  let stopped=false;let timer:number|undefined;
  async function read(){
   try{
    const response=await fetch("/api/radio/live",{cache:"no-store",signal:AbortSignal.timeout(4000)});
    if(!response.ok)throw Error("unavailable");
    const data=await response.json() as LivePosition|{active:false};
    if(stopped)return;
    setBroadcast(data.active?data:null);setStationStatus(data.active?"on":"off");
   }catch{if(!stopped){setStationStatus("unavailable");setBroadcast(null);}}
   finally{if(!stopped)timer=window.setTimeout(()=>void read(),30_000);}
  }
  void read();
  return()=>{stopped=true;if(timer)clearTimeout(timer);};
 },[radio]);
 const activeName=broadcast?channels.find(c=>c.slug===broadcast.channelSlug)?.name??broadcast.channelSlug:"";
 return <main className="moment-shell moment-home">
   <MomentNav active="today" watch={watch} radio={radio} traffic={traffic}/>
   <section className={"moment-hero "+moment.kind} aria-labelledby="moment-headline">
     <div className="moment-hero-copy">
       <div className="moment-eyebrow"><span className="moment-mini-dot" aria-hidden="true"/>{moment.label}</div>
       <h1 id="moment-headline">{moment.title}</h1>
       <p>{moment.description}</p>
       <a className="moment-cta" href={moment.href}>{moment.action}<ArrowUpRight size={18} aria-hidden="true"/></a>
       <span className="moment-caption">Your time, your choice. No endless scrolling.</span>
     </div>
     <div className="moment-art" aria-hidden="true">
       <div className="moment-orbit orbit-outer"/><div className="moment-orbit orbit-inner"/>
       <div className="moment-tape"><div className="moment-tape-top"><b>CASSETTE / 01</b><span>YOUR MOMENT</span></div><div className="moment-tape-window"><div className="moment-reel"/><div className="moment-tape-line"/><div className="moment-reel"/></div><div className="moment-tape-bottom"><span>PLAY / ENJOY / REPEAT</span><span>▰ ▰ ▰</span></div></div>
       <span className="moment-art-caption">CURATED FOR THE NOW</span>
     </div>
   </section>
   <section className="moment-section" aria-labelledby="your-moment">
    <div className="moment-section-title"><div><p className="moment-kicker">CHOOSE YOUR MOMENT</p><h2 id="your-moment">Make this time yours.</h2></div><p>One tap to customize.</p></div>
    <div className="moment-cards">
     <a href="/listen?preset=drive" className="moment-intent intent-drive"><CarFront size={28} aria-hidden="true"/><div><b>Drive mode</b><span>45 min · Telugu music</span></div><ArrowUpRight size={18}/></a>
     {watch&&<a href="/watch?meal=lunch" className="moment-intent intent-lunch"><Coffee size={28} aria-hidden="true"/><div><b>Lunch break</b><span>30 min · Comedy</span></div><ArrowUpRight size={18}/></a>}
     {watch&&<a href="/watch?meal=dinner" className="moment-intent intent-dinner"><Moon size={28} aria-hidden="true"/><div><b>Dinner break</b><span>30 min · Comedy</span></div><ArrowUpRight size={18}/></a>}
     <a href="/listen?preset=relax" className="moment-intent intent-relax"><Headphones size={28} aria-hidden="true"/><div><b>Unwind</b><span>30 min · Calm music</span></div><ArrowUpRight size={18}/></a>
    </div>
   </section>
   <section className="moment-lower">
    {radio&&<article className="moment-live-card">
      <div className="moment-section-title"><p className="moment-kicker"><Radio size={16}/> LIVE RADIO</p><span className={"moment-status "+(stationStatus==="on"?"on":"")}>{stationStatus==="on"?"ON AIR":stationStatus==="checking"?"CHECKING":stationStatus==="off"?"OFF AIR":"UNAVAILABLE"}</span></div>
      <h2>{broadcast?activeName:"The shared station"}</h2>
      <p>{broadcast?broadcast.song.title:stationStatus==="off"?"The station is waiting for the administrator.":stationStatus==="unavailable"?"Radio status is temporarily unavailable.":"Music by the India-time schedule."}</p>
      <a href="/live-radio" className="moment-secondary">{stationStatus==="on"?"Join the station":"Visit Live Radio"}<ArrowUpRight size={16}/></a>
    </article>}
    <article className="moment-future-card"><div className="moment-section-title"><p className="moment-kicker"><Tv size={16}/> LIVE CHANNEL</p><span className="moment-status">{originals?"ORIGINALS BETA":"COMING LATER"}</span></div>
      <h2>Something to tune in for.</h2><p>{originals?"Discover independent, rights-cleared creator-led programmes. Check the schedule and tune in when a show is available.":"Future original or rights-cleared programmes and host-led shows. This is a concept, not a live channel yet."}</p>{originals?<a href="/originals" className="moment-secondary">Explore Originals<ArrowUpRight size={16}/></a>:<span className="moment-caption"><Sparkles size={14}/> In development</span>}
    </article>
   </section>
   <footer className="moment-footer"><span>Playback uses the official YouTube player. Availability and ads are controlled by YouTube.</span><a href="/privacy">Privacy</a><a href="/terms">Terms</a>{feedback&&<a href="/beta-feedback">Give feedback</a>}<a href="/admin">Admin</a></footer>
 </main>
}
