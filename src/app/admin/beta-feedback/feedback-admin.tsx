"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { labels, type FeedbackSummary } from "@/lib/beta-feedback/model";
const button="min-h-11 rounded-lg bg-emerald-200 px-4 py-2 font-bold text-black disabled:opacity-50";
const card="rounded-2xl border border-white/15 bg-white/5 p-4 sm:p-5";

function ratio(numerator:number, denominator:number) {
  return denominator===0?"No eligible responses":`${numerator} / ${denominator} (${Math.round(numerator/denominator*100)}%)`;
}
function Metric({title,value,description}:{title:string;value:string;description:string}) {
  return <article className={card}><h2 className="text-sm font-bold text-white/70">{title}</h2><p className="mt-2 text-2xl font-black">{value}</p><p className="mt-2 text-xs text-white/65">{description}</p></article>;
}
function Breakdown({title,counts}:{title:string;counts:Record<string,number>}) {
  return <article className={card}><h2 className="mb-3 font-bold">{title}</h2><dl className="space-y-2">{Object.entries(counts).map(([key,value])=><div key={key} className="flex items-baseline justify-between gap-3 text-sm"><dt className="text-white/75">{labels[key as keyof typeof labels]??key}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>)}</dl></article>;
}
export function FeedbackAdmin({preview}:{preview:boolean}) {
  const [secret,setSecret]=useState("");
  const [summary,setSummary]=useState<FeedbackSummary|null>(null);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  async function load(event?:FormEvent<HTMLFormElement>) {
    event?.preventDefault();setBusy(true);setNotice("");
    try {
      const response=await fetch("/api/beta-feedback/admin",{cache:"no-store",headers:{Authorization:`Bearer ${secret.trim()}`}});
      if(!response.ok) {
        if(response.status===401) throw new Error("Unauthorized. Check your admin secret.");
        if(response.status===503) throw new Error("Feedback storage is unavailable. No summary is being shown.");
        if(response.status===429) throw new Error("Too many attempts. Try again later.");
        throw new Error("Feedback dashboard unavailable.");
      }
      const body=await response.json();
      if(body.ok!==true || !body.summary)throw new Error("Summary unavailable.");
      setSummary(body.summary);
    }catch(error){setSummary(null);setNotice(error instanceof Error?error.message:"Summary unavailable.");}
    finally{setBusy(false);}
  }
  const c=summary?.counts;
  const actionText=preview?"Preview responses only · Test data":"Production responses · Voluntary self-report";
  return <main className="min-h-screen bg-neutral-950 px-4 py-7 text-white">
    <section className="mx-auto max-w-5xl space-y-5">
      <header className="space-y-2">
        <Link href="/admin" className="inline-flex min-h-11 items-center text-sm text-emerald-200 underline">← Back to admin</Link>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-emerald-300">{actionText}</p>
        <h1 className="text-3xl font-black">Beta feedback dashboard</h1>
        <p className="max-w-2xl text-sm leading-6 text-white/75">Rolling 14 UTC calendar days; anonymous voluntary submissions, not unique people. No inferred YouTube metrics, raw notes, or individual viewing history. Return intent is not observed retention.</p>
      </header>
      {!summary || !c ? <form className={card+" max-w-lg space-y-3"} onSubmit={(e)=>void load(e)}>
        <label className="block text-sm font-bold">Admin secret<input type="password" autoComplete="off" value={secret} onChange={(e)=>setSecret(e.target.value)} className="mt-2 block min-h-11 w-full rounded border border-white/20 bg-black px-3 py-2"/></label>
        <button className={button} disabled={busy||!secret.trim()}>{busy?"Checking…":"Unlock dashboard"}</button>
      </form> : <>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={()=>void load()} className={button} disabled={busy}>{busy?"Refreshing…":"Refresh"}</button>
          <button type="button" className="min-h-11 rounded-lg border border-white/20 px-4 py-2" onClick={()=>{setSummary(null);setSecret("");setNotice("");}} disabled={busy}>Lock</button>
          <Link href="/beta-feedback" className="inline-flex min-h-11 items-center rounded-lg border border-white/20 px-4">View feedback form</Link>
        </div>
        <p className="text-sm font-semibold text-white/70">Window: {summary.windowStart} to {summary.windowEnd} UTC · {summary.scope==="preview"?"Test / preview":"Production"}</p>
        {c.sampleSize===0?<p role="status" className={card}>No responses yet. Zero submissions is not a playback failure or success. Invite a consenting beta cohort when ready.</p>:<p className="rounded-lg border border-amber-100/25 p-3 text-sm text-amber-100">These {c.sampleSize} submissions are self-selected, may include multiple responses from one person, and are not representative market evidence.</p>}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric title="Submissions" value={String(c.sampleSize)} description="Not a count of unique listeners"/>
          <Metric title="Playback started (reported)" value={ratio(summary.started,summary.attemptedStarts)} description="Excludes not attempted"/>
          <Metric title="Duration fit (reported)" value={ratio(summary.durationFit,summary.durationResponses)} description="Excludes not applicable"/>
          <Metric title="Would return (intent)" value={ratio(summary.positiveReturnIntent,c.sampleSize)} description="Intent only; not retention"/>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Breakdown title="Device / browser" counts={c.device}/><Breakdown title="Experience tried" counts={c.mode}/>
          <Breakdown title="Reported first play" counts={c.started}/><Breakdown title="Content relevance" counts={c.relevance}/>
          <Breakdown title="Duration fit" counts={c.duration}/><Breakdown title="Return intent" counts={c.returnIntent}/>
          <Breakdown title="Optional issue categories" counts={c.theme}/>
        </div>
      </>}
      {notice&&<p role="alert" className="text-sm text-amber-200">{notice}</p>}
    </section>
  </main>;
}
