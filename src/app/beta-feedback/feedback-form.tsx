"use client";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { deviceOptions, modeOptions, startOptions, relevanceOptions, durationOptions, returnOptions, labels, classifyFeedbackNote, type FeedbackInput } from "@/lib/beta-feedback/model";

const control = "mt-2 block min-h-11 w-full rounded-lg border border-white/20 bg-neutral-900 px-3 py-2 text-white focus:ring-2 focus:ring-emerald-300";
const card = "rounded-2xl border border-white/15 bg-white/5 p-4 sm:p-6";
type Choice = FeedbackInput["device"]|FeedbackInput["mode"]|FeedbackInput["started"]|FeedbackInput["relevance"]|FeedbackInput["duration"]|FeedbackInput["returnIntent"];

function Select({label, name, choices, value, onChange, disabled}: {label:string;name:string;choices:readonly Choice[]; value?:string;onChange?:(value:string)=>void;disabled?:boolean}) {
  return <label className="block text-sm font-semibold text-white/90">{label}
    <select name={name} value={value} onChange={onChange?(e)=>onChange(e.target.value):undefined} required defaultValue={value===undefined?"":undefined} className={control} disabled={disabled}>
      <option value="" disabled>Choose one</option>
      {choices.map((item)=><option key={item} value={item}>{labels[item]}</option>)}
    </select>
  </label>;
}

export function BetaFeedbackForm({preview}:{preview:boolean}) {
  const token=useRef<string|null>(null);
  const saving=useRef(false);
  const [mode,setMode]=useState("");
  const [note,setNote]=useState("");
  const [busy,setBusy]=useState(false);
  const [sent,setSent]=useState(false);
  const [notice,setNotice]=useState("");
  const [consent,setConsent]=useState(false);

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!consent || busy || sent || saving.current) return;
    const form = new FormData(event.currentTarget);
    saving.current=true;setBusy(true);setNotice("");
    try {
      if (!token.current) token.current=crypto.randomUUID();
      const data = {consent:true, token:token.current, device:form.get("device"), mode,
        started:mode==="not_tried"?"untried":form.get("started"),
        relevance:mode==="not_tried"?"not_applicable":form.get("relevance"),
        duration:mode==="not_tried"?"not_applicable":form.get("duration"),
        returnIntent:form.get("returnIntent"),theme:classifyFeedbackNote(note)};
      const response=await fetch("/api/beta-feedback",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data),cache:"no-store"});
      if (!response.ok) {
        if(response.status===429) throw new Error("The beta feedback limit is reached. Please try later.");
        if(response.status===503) throw new Error("Feedback storage is temporarily unavailable. Your answers are still here.");
        throw new Error("Feedback could not be saved. Review your answers and try again.");
      }
      const result=await response.json();
      if(result.ok !== true) throw new Error("Unable to confirm feedback submission.");
      setNote("");setSent(true);
    } catch(error) {
      setNotice(error instanceof Error ? error.message : "Unable to save feedback.");
    } finally {saving.current=false;setBusy(false);}
  }

  return <main className="min-h-screen bg-neutral-950 px-4 py-7 text-white">
    <section className="mx-auto max-w-xl space-y-5">
      <header className="space-y-2">
        <Link href="/" className="inline-flex min-h-11 items-center text-sm text-emerald-200 underline underline-offset-4">← Back to CassettePlay</Link>
        <p className="text-xs font-bold uppercase tracking-[.18em] text-emerald-300">Listener research · {preview?"Preview only":"Beta"}</p>
        <h1 className="text-3xl font-black">How was your experience?</h1>
        <p className="text-sm leading-6 text-white/75">Help us improve your next session. These are voluntary self-reported answers, not automatic playback history or a sign-up.</p>
      </header>
      {sent ? <section role="status" className={card}>
        <h2 className="text-xl font-bold">Thank you!</h2><p className="mt-2 text-white/75">Your anonymous feedback was saved.</p>
        <Link href="/" className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-emerald-200 px-4 font-bold text-black">Back to CassettePlay</Link>
      </section> : <form onSubmit={(e)=>void submit(e)} className={card+" space-y-5"}>
        <fieldset className="space-y-4" disabled={busy}>
          <Select name="device" label="Which device / browser did you use?" choices={deviceOptions}/>
          <Select name="mode" label="Which experience did you try?" choices={modeOptions} value={mode} onChange={setMode}/>
          {mode!=="not_tried" && <>
            <Select name="started" label="Did playback start when you tapped Play?" choices={startOptions}/>
            <Select name="relevance" label="How well did the session match your request?" choices={relevanceOptions}/>
            <Select name="duration" label="Did the generated session fit your requested duration?" choices={durationOptions}/>
          </>}
          <Select name="returnIntent" label="Would you choose CassettePlay again?" choices={returnOptions}/>
          <label className="block text-sm font-semibold">Optional note about an improvement
            <textarea className={control} name="note-local" rows={3} maxLength={240} value={note} onChange={(e)=>setNote(e.target.value)} placeholder="e.g. Playback took too long. Please avoid personal information."/>
            <small className="mt-2 block font-normal text-white/65">Your typed note stays in this browser. Only a broad improvement category is submitted: <strong>{labels[classifyFeedbackNote(note)]}</strong>.</small>
          </label>
        </fieldset>
        <label className="flex min-h-11 items-start gap-3 rounded-xl border border-white/15 p-3 text-sm leading-6 text-white/85">
          <input type="checkbox" required checked={consent} disabled={busy} onChange={(e)=>setConsent(e.target.checked)} className="mt-1 h-5 w-5 accent-emerald-300"/>
          <span>I voluntarily submit these responses for product research. Only anonymous counts and a random submission token digest are retained in a rolling 14-day feedback window; aged records are removed on later writes. No account, raw notes, contact details, IP address or viewing history are saved with feedback. See the <Link href="/privacy" className="underline">privacy policy</Link>.</span>
        </label>
        <button disabled={!consent||busy} className="min-h-11 w-full rounded-lg bg-emerald-200 px-4 py-3 font-black text-neutral-950 disabled:opacity-50">{busy?"Saving…":"Submit feedback"}</button>
        {notice&&<p role="alert" className="text-sm text-amber-200">{notice}</p>}
      </form>}
    </section>
  </main>;
}
