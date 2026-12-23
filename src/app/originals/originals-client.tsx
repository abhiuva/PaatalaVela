"use client";
import {useEffect,useRef,useState} from "react";
import type { PublicOriginals, EventInput } from "@/lib/originals/model";

type PublicShow=PublicOriginals["shows"][number];
type PublicSponsor=PublicOriginals["sponsors"][number];
const button="inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald-300 px-4 py-3 text-sm font-bold text-neutral-950 focus:outline-none focus:ring-2 focus:ring-white disabled:opacity-50";
const outline="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/25 px-4 py-3 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-white disabled:opacity-50";
const date=(value:string,timeZone:string)=>new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone}).format(new Date(value));

async function reportOnce(type:EventInput["type"],targetId:string){
 const key=`cassette-originals:${type}:${targetId}`;
 let id=crypto.randomUUID();
 try{
   const existing=sessionStorage.getItem(key);
   if(existing==="recorded")return true;
   if(existing)id=existing;
   else sessionStorage.setItem(key,id);
 }catch{}
 try{
  const response=await fetch("/api/originals/event",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,targetId,type,consent:true}),keepalive:true});
  if(!response.ok)return false;
  try{sessionStorage.setItem(key,"recorded");}catch{}
  return true;
 }catch{return false;}
}
function calendarEntry(show:PublicShow){
 const escape=(value:string)=>value.replaceAll("\\","\\\\").replaceAll("\n","\\n").replaceAll(",","\\,").replaceAll(";","\\;");
 const stamp=(value:string)=>new Date(value).toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");
 const text=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//CassettePlay//Originals//EN","BEGIN:VEVENT",`UID:${show.id}@cassetteplay`,`DTSTAMP:${stamp(new Date().toISOString())}`,`DTSTART:${stamp(show.startsAt)}`,`DTEND:${stamp(show.endsAt)}`,`SUMMARY:${escape(show.title)}`,`DESCRIPTION:${escape(show.description)}`,"BEGIN:VALARM","TRIGGER:-PT15M","ACTION:DISPLAY","DESCRIPTION:Originals show reminder","END:VALARM","END:VEVENT","END:VCALENDAR"].join("\r\n");
 const blob=new Blob([text],{type:"text/calendar"});
 const url=URL.createObjectURL(blob);
 const a=document.createElement("a");a.href=url;a.download="cassetteplay-originals.ics";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function SponsorCard({sponsor,analytics}:{sponsor:PublicSponsor;analytics:boolean}){
 const ref=useRef<HTMLElement|null>(null);
 useEffect(()=>{
  if(!analytics||!ref.current||typeof IntersectionObserver==="undefined")return;
  let timer:number|undefined;
  const observer=new IntersectionObserver(([entry])=>{
    if(timer!==undefined){clearTimeout(timer);timer=undefined;}
    if(entry.isIntersecting&&entry.intersectionRatio>=0.5&&document.visibilityState==="visible")timer=window.setTimeout(()=>{
      if(document.visibilityState==="visible")void reportOnce("sponsor_view",sponsor.id);
    },1000);
  },{threshold:0.5});
  observer.observe(ref.current);
  return()=>{observer.disconnect();if(timer!==undefined)clearTimeout(timer);};
 },[analytics,sponsor.id]);
 return <aside ref={ref} className="min-w-0 rounded-2xl border border-amber-200/25 bg-amber-200/5 p-4">
   <p className="text-xs font-bold uppercase tracking-widest text-amber-200">Sponsored · {sponsor.name}</p>
   <h3 className="mt-2 break-words text-xl font-black">{sponsor.headline}</h3>
   <p className="my-3 break-words text-sm text-white/75">{sponsor.copy}</p>
   <a className={outline} href={sponsor.destination} target="_blank" rel="noopener noreferrer sponsored" onClick={()=>{if(analytics)void reportOnce("sponsor_click",sponsor.id);}}>{sponsor.buttonLabel} ↗</a>
   <p className="mt-2 text-xs text-white/60">Opens sponsor website. CassettePlay does not verify purchases or redemptions.</p>
 </aside>;
}
function ShowCard({show,sponsors,analytics}:{show:PublicShow;sponsors:PublicSponsor[];analytics:boolean}){
 const [rsvp,setRsvp]=useState<"ready"|"busy"|"done"|"error">("ready");
 const [mediaError,setMediaError]=useState(false);
 const label=show.phase==="upcoming"?"Upcoming":show.phase==="live"?"Live window · player available":show.phase==="scheduled"?"Scheduled · stream not supplied":show.phase==="replay"?"Replay available":"Show ended";
 async function reserve(){setRsvp("busy");setRsvp(await reportOnce("rsvp",show.id)?"done":"error");}
 return <article className="overflow-hidden rounded-[1.6rem] border border-white/12 bg-white/5 p-5 sm:p-7">
  <p className="font-bold uppercase tracking-widest text-emerald-300 text-xs">{label}</p>
  <h2 className="mt-2 break-words text-3xl font-black">{show.title}</h2>
  <p className="mt-1 text-white/75">Hosted by {show.host}</p>
  <p className="mt-4 break-words text-white/80">{show.description}</p>
  <p className="mt-3 text-sm text-white/70"><strong>{date(show.startsAt,"Asia/Kolkata")} IST</strong> · ends {date(show.endsAt,"Asia/Kolkata")} IST</p>
  {show.phase==="upcoming"&&<div className="mt-5 space-y-3">
    <div className="flex flex-wrap gap-3"><button type="button" className={button} disabled={rsvp==="busy"||rsvp==="done"} onClick={()=>void reserve()}>{rsvp==="done"?"Interest recorded":rsvp==="busy"?"Saving…":"RSVP anonymously"}</button><button type="button" className={outline} onClick={()=>calendarEntry(show)}>Add calendar reminder</button></div>
    <p className="text-xs text-white/70">RSVP stores only an anonymous interest event, not a reservation or email address. The calendar file requests a local 15-minute reminder; no email or push reminders are sent.</p>
    {rsvp==="error"&&<p role="status" className="text-amber-200">RSVP could not be saved. You can still add the calendar reminder.</p>}
  </div>}
  {show.mediaUrl&&<div className="mt-5">
    <video className="block w-full max-w-full rounded-xl bg-black" src={show.mediaUrl} controls playsInline preload="none" onError={()=>setMediaError(true)} aria-label={show.phase==="live"?"Original live stream":"Original show replay"}/>
    {mediaError&&<p role="status" className="mt-2 text-amber-200">Media could not load on this browser. Try again later. No alternative unlicensed playback is offered.</p>}
    <p className="mt-2 text-xs text-white/60">Independently hosted media. Please use the player controls to start or stop playback.</p>
  </div>}
  {show.phase==="scheduled"&&<p className="mt-4 text-sm text-amber-200">The scheduled time has started, but no approved stream is currently available.</p>}
  {!mediaError&&sponsors.length>0&&<div className="mt-6 grid gap-3 md:grid-cols-2" aria-label="Original show sponsor board">{sponsors.map(s=><SponsorCard key={s.id} sponsor={s} analytics={analytics}/>)}</div>}
 </article>;
}
export function OriginalsPage(){
 const [data,setData]=useState<PublicOriginals|null>(null);
 const [status,setStatus]=useState<"loading"|"ok"|"unavailable">("loading");
 const [analytics,setAnalytics]=useState(false);
 useEffect(()=>{
   try{setAnalytics(localStorage.getItem("cassette-originals-consent")==="yes");}catch{}
   let stopped=false,timer:number|undefined;
   const read=async()=>{try{
    const response=await fetch("/api/originals",{cache:"no-store",signal:AbortSignal.timeout(6000)});
    if(!response.ok)throw new Error("Unavailable");
    const value=await response.json() as PublicOriginals;
    if(!stopped){setData(value);setStatus("ok");}
   }catch{if(!stopped){setData(null);setStatus("unavailable");}}finally{if(!stopped)timer=window.setTimeout(()=>void read(),30000);}};
   void read();return()=>{stopped=true;if(timer!==undefined)clearTimeout(timer);};
 },[]);
 function consent(value:boolean){setAnalytics(value);try{localStorage.setItem("cassette-originals-consent",value?"yes":"no");}catch{}}
 return <main className="min-h-screen bg-neutral-950 text-white">
   <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-8">
   <header className="flex items-center justify-between gap-2"><a className="flex min-h-11 items-center font-black text-emerald-300" href="/">← CassettePlay</a><span className="text-xs font-bold uppercase tracking-widest text-white/60">Originals beta</span></header>
   <section className="rounded-[2rem] border border-emerald-200/15 bg-gradient-to-br from-emerald-900/70 to-neutral-900 p-6 sm:p-10">
    <p className="text-xs font-bold uppercase tracking-widest text-emerald-200">Live Channel · Independent programming</p>
    <h1 className="mt-3 text-4xl font-black sm:text-6xl">Something to tune in for.</h1>
    <p className="mt-4 max-w-2xl text-lg text-white/80">Original creator-led shows, published with confirmed permissions. Discover the schedule and tune in when an independently hosted show is available.</p>
   </section>
   {status==="loading"&&<p role="status">Checking the Originals schedule…</p>}
   {status==="unavailable"&&<p role="status" className="rounded-xl border border-amber-200/20 p-4 text-amber-200">The schedule is temporarily unavailable. No active show or sponsor information has been confirmed.</p>}
   {status==="ok"&&data&&data.shows.length===0&&<section className="rounded-2xl border border-white/15 p-6"><h2 className="text-2xl font-black">No shows published yet</h2><p className="mt-2 text-white/70">We're preparing the first rights-cleared programme. No show is on air and there are no sponsored placements.</p></section>}
   {data&&data.shows.map(show=><ShowCard key={show.id} show={show} sponsors={data.sponsors.filter(s=>s.showId===show.id)} analytics={analytics}/>)}
   <section className="rounded-xl border border-white/15 p-4">
    <h2 className="font-bold">Optional sponsor measurement</h2>
    <p className="my-2 text-sm text-white/70">If you opt in, we count visible sponsor placements and clicked sponsor links without your name or email. Counts are event totals, not unique people. You can turn this off anytime.</p>
    <button type="button" className={outline} aria-pressed={analytics} onClick={()=>consent(!analytics)}>{analytics?"Disable optional measurement":"Enable optional measurement"}</button>
   </section>
   <footer className="flex flex-wrap gap-4 text-sm text-white/65"><a className="min-h-11 py-3 underline" href="/privacy">Privacy</a><a className="min-h-11 py-3 underline" href="/terms">Terms</a><a className="min-h-11 py-3 underline" href="/takedown">Rights / takedown</a></footer>
   </div>
 </main>;
}
