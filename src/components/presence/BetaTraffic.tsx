"use client";
import { useEffect, useState } from "react";
const event = "cassette-beta-traffic-update";
type Mode = "listen" | "watch" | "radio";
export function useBetaTraffic(enabled: boolean, mode: Mode, active: boolean) {
  useEffect(() => {
    if (!enabled || !active) return;
    let id: string;
    try {
      id = sessionStorage.getItem("cassette-beta-presence-id") || crypto.randomUUID();
      sessionStorage.setItem("cassette-beta-presence-id",id);
    } catch { return; }
    const post = (on: boolean) => {
      const body = JSON.stringify({session:id,mode,active:on});
      void fetch("/api/beta-presence",{method:"POST",headers:{"content-type":"application/json"},body,keepalive:true})
        .then(response=>{if(response.ok) window.dispatchEvent(new Event(event));}).catch(()=>{});
    };
    const refresh = () => post(document.visibilityState === "visible");
    refresh();
    const timer=window.setInterval(refresh,30_000);
    document.addEventListener("visibilitychange",refresh);
    const hide=()=>post(false);
    window.addEventListener("pagehide",hide);
    return ()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",refresh);window.removeEventListener("pagehide",hide);hide();};
  },[enabled,mode,active]);
}
export function BetaTraffic({ enabled }: { enabled: boolean }) {
  const [count,setCount]=useState<number | null>(null);
  useEffect(()=>{
    if(!enabled)return;
    let cancelled=false;
    const refresh=async()=>{
      try{
        const res=await fetch("/api/beta-presence",{cache:"no-store",signal:AbortSignal.timeout(5000)});
        const body=await res.json();
        if(!cancelled)setCount(res.ok && body.ok && typeof body.total==="number" ? body.total : null);
      }catch{if(!cancelled)setCount(null);}
    };
    void refresh();
    const timer=window.setInterval(()=>void refresh(),15_000);
    const trigger=()=>void refresh();
    window.addEventListener(event,trigger);
    return()=>{cancelled=true;window.clearInterval(timer);window.removeEventListener(event,trigger);};
  },[enabled]);
  if(!enabled)return null;
  return <p className="inline-flex items-center gap-2 rounded-full border border-white/20 px-3 py-2 text-sm font-semibold" aria-live="polite">
    <span aria-hidden="true" className={count!==null && count>0 ? "h-2 w-2 rounded-full bg-emerald-300" : "h-2 w-2 rounded-full bg-white/40"}/>
    {count===null ? "Live activity unavailable" : `${count} ${count===1?"person":"people"} playing now`}
  </p>;
}
