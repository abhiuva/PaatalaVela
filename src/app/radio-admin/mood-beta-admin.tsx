"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

type BetaStatus = {
  mode: "mood-beta";
  youtubeKeyConfigured: boolean;
  localRadioAvailable?: boolean;
  radioAvailable?: boolean;
  radioStorageAvailable?: boolean;
  radioReady?: boolean;
  liveRadio?: "on" | "off";
  quota: {
    available: boolean;
    used: number | null;
    limit: number | null;
    quotaDate: string;
    timeZone: string;
  };
};

const deferredFeatures = [
  { title: "Channels & songs · paused", detail: "Manual changes and publishing are disabled here until the hosted radio catalogue has durable storage." },
  { title: "Live radio · off", detail: "Start and End controls are disabled. Listeners can still play their personal Mood Assistant playlists." },
  { title: "Listener feedback · off", detail: "Feedback collection and review will be enabled after submissions can survive a restart or deploy." },
] as const;

export function MoodBetaAdmin({originals=false,betaFeedback=false}:{originals?:boolean;betaFeedback?:boolean}={}) {
  const [secret, setSecret] = useState("");
  const [status, setStatus] = useState<BetaStatus | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function check(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/radio/admin", {
        cache: "no-store",
        headers: { Authorization: `Bearer ${secret.trim()}` },
      });
      if (response.status === 401) throw new Error("Couldn't unlock. Check your admin secret.");
      if (!response.ok) throw new Error("Couldn't load beta status. Try again.");
      const data = await response.json() as BetaStatus;
      if (data.mode !== "mood-beta") throw new Error("Beta status is unavailable on this deployment.");
      setStatus(data);
    } catch (error) {
      setStatus(null);
      setNotice(error instanceof Error ? error.message : "Couldn't load beta status.");
    } finally {
      setBusy(false);
    }
  }

  async function radioAction(action: "start" | "end") {
    setBusy(true);setNotice("");
    try {
      const res=await fetch("/api/radio/admin",{method:"POST",headers:{Authorization:`Bearer ${secret.trim()}`,"Content-Type":"application/json"},body:JSON.stringify({action})});
      if(!res.ok) throw new Error((await res.json()).error ?? "Radio action blocked.");
      await check();
    } catch(error) {setNotice(error instanceof Error ? error.message : "Radio action failed.");}
    finally {setBusy(false);}
  }

  return <main className="min-h-screen bg-neutral-950 px-4 py-8 text-white">
    <section className="mx-auto max-w-5xl space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-[.2em] text-emerald-300">CassettePlay operations</p>
        <h1 className="mt-2 text-4xl font-black">Mood Assistant beta admin</h1>
        <p className="mt-2 text-white/70">Review launch status and search budget. This dashboard does not change any production settings.</p>
      </header>
      {status ? <>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={busy} onClick={() => void check()} className="rounded bg-white px-4 py-2 font-bold text-black focus:outline-none focus:ring-2 focus:ring-emerald-300 disabled:opacity-50">{busy ? "Refreshing…" : "Refresh status"}</button>
          <button type="button" disabled={busy} onClick={() => { setSecret(""); setStatus(null); }} className="rounded border border-white/25 px-4 py-2 font-bold focus:outline-none focus:ring-2 focus:ring-emerald-300">Lock</button>
          <Link href="/" className="font-semibold underline underline-offset-4">Open listener view</Link>
          {originals&&<Link href="/admin/originals" className="inline-flex min-h-11 items-center rounded border border-white/25 px-3 font-semibold">Originals & sponsored campaigns</Link>}
          {betaFeedback&&<Link href="/admin/beta-feedback" className="inline-flex min-h-11 items-center rounded border border-white/25 px-3 font-semibold">Beta feedback dashboard</Link>}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <section aria-labelledby="beta-provider" className="rounded border border-white/15 p-4">
            <h2 id="beta-provider" className="font-black">YouTube configuration</h2>
            <p className="mt-2 text-white/75">{status.youtubeKeyConfigured ? "API key configured. Playback and upstream access still need a smoke test." : "API key missing. New playlist discovery is unavailable."}</p>
          </section>
          <section aria-labelledby="beta-budget" className="rounded border border-white/15 p-4">
            <h2 id="beta-budget" className="font-black">Shared daily YouTube search budget</h2>
            <p className="mt-2 text-white/75">
              {status.quota.available && status.quota.used !== null && status.quota.limit !== null
                ? `${status.quota.used} of ${status.quota.limit} search reservations used on ${status.quota.quotaDate} (Pacific time). Cache hits do not require a reservation.`
                : "Budget status unavailable. Check the shared storage and beta configuration. New YouTube searches stay blocked when the budget can't be verified."}
            </p>
          </section>
        </div>
        {status.radioAvailable && <section className="rounded border border-white/15 p-4">
          <h2 className="font-black text-xl">{status.localRadioAvailable?"Local Live Radio":"Live Radio"}: {status.liveRadio === "on" ? "on air" : "off air"}</h2>
          <p className="mt-2 text-sm text-white/75">{status.localRadioAvailable?"Preview only. No public broadcast or mood-channel changes.":"Shared broadcast. Start and End affect all listeners. Mood channels remain locked."}</p>
          <div className="mt-3 flex gap-3">
            <button type="button" disabled={busy || !status.radioStorageAvailable || !status.radioReady || status.liveRadio==="on"} onClick={()=>void radioAction("start")} className="rounded bg-emerald-200 px-4 py-2 font-bold text-black disabled:opacity-50">Start radio</button>
            <button type="button" disabled={busy || !status.radioStorageAvailable || status.liveRadio!=="on"} onClick={()=>void radioAction("end")} className="rounded border border-white/20 px-4 py-2 font-bold disabled:opacity-50">End radio</button>
          </div>
        </section>}
        <section aria-labelledby="beta-release" className="rounded border border-white/15 p-4">
          <h2 id="beta-release" className="text-xl font-black">Release scope</h2>
          <dl className="mt-3 grid gap-4 sm:grid-cols-3">{deferredFeatures.filter(({ title }) => !status.radioAvailable || !title.startsWith("Live radio")).filter(({title})=>!betaFeedback||!title.startsWith("Listener feedback")).map(({ title, detail }) => <div key={title}><dt className="font-bold">{title}</dt><dd className="mt-1 text-sm text-white/70">{detail}</dd></div>)}</dl>
        </section>
        <section aria-labelledby="beta-kpis" className="rounded border border-white/15 p-4">
          <h2 id="beta-kpis" className="text-xl font-black">KPI reference</h2>
          <ul className="mt-3 space-y-2 text-sm text-white/75">
            <li><strong>Product:</strong> playlist starts, successful first plays and repeat listening. No beta listener metrics are shown here yet.</li>
            <li><strong>Business:</strong> sign-ups, paid conversion and recurring revenue. This public beta has no paid plan.</li>
            <li><strong>Maintenance:</strong> search budget above; also verify Safari playback and monitor provider errors in staging.</li>
          </ul>
        </section>
      </> : <form onSubmit={(event) => void check(event)} className="max-w-xl rounded border border-white/15 bg-white/5 p-4">
        <label className="block text-sm font-bold">Admin secret<input type="password" autoComplete="off" value={secret} onChange={(event) => setSecret(event.target.value)} className="mt-2 block w-full rounded bg-black px-3 py-2" /></label>
        <button disabled={!secret.trim() || busy} className="mt-3 min-h-11 rounded bg-white px-4 py-2 font-bold text-black focus:outline-none focus:ring-2 focus:ring-emerald-300 disabled:opacity-50">{busy ? "Checking…" : "Unlock"}</button>
      </form>}
      {notice ? <p role="alert" className="text-sm text-amber-100">{notice}</p> : null}
    </section>
  </main>;
}
