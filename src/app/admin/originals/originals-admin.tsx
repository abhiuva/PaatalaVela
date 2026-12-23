"use client";
import { useState, type FormEvent, type ReactNode } from "react";
import type { AdminInput, OriginalsState, OriginalShow, Sponsor, ShowInput, SponsorInput } from "@/lib/originals/model";
const input="mt-1 block min-h-11 w-full rounded-lg border border-white/20 bg-black/35 px-3 py-2 text-white";
const button="inline-flex min-h-11 rounded-lg bg-emerald-300 px-4 py-3 font-bold text-neutral-950 focus:ring-2 focus:ring-white disabled:opacity-50";
const plain="inline-flex min-h-11 rounded-lg border border-white/20 px-4 py-3 font-bold focus:ring-2 focus:ring-white disabled:opacity-50";
const section="space-y-3 rounded-2xl border border-white/15 bg-white/5 p-4";
function Field({label,children}:{label:string;children:ReactNode}){return <label className="block text-sm font-bold text-white/85">{label}{children}</label>;}
function Check({name,label,checked=false}:{name:string;label:string;checked?:boolean}){return <label className="flex min-h-11 items-center gap-2 text-sm text-white/80"><input name={name} type="checkbox" defaultChecked={checked} className="h-5 w-5"/>{label}</label>;}
function local(value?:string|null){if(!value)return "";const d=new Date(value);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
function iso(value:string){return new Date(value).toISOString();}
function FormShow({show,busy,save}:{show?:OriginalShow;busy:boolean;save:(input:AdminInput)=>Promise<boolean>}){
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();const form=event.currentTarget;const fd=new FormData(form);const val=(k:string)=>String(fd.get(k)??"").trim();
  const data:ShowInput={title:val("title"),host:val("host"),description:val("description"),
   startsAt:iso(val("startsAt")),endsAt:iso(val("endsAt")),published:fd.has("published"),rightsCleared:fd.has("rightsCleared"),rightsReference:val("rightsReference"),liveUrl:val("liveUrl")||null,replayUrl:val("replayUrl")||null,replayCleared:fd.has("replayCleared")};
  if(await save({action:"saveShow",id:show?.id,show:data})&&!show)form.reset();
 }
 return <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
  <Field label="Programme title"><input className={input} name="title" maxLength={120} required defaultValue={show?.title}/></Field>
  <Field label="Host or creator"><input className={input} name="host" maxLength={120} required defaultValue={show?.host}/></Field>
  <div className="sm:col-span-2"><Field label="Description"><textarea className={input} name="description" maxLength={1000} required defaultValue={show?.description}/></Field></div>
  <Field label="Start (your device local time)"><input className={input} type="datetime-local" name="startsAt" required defaultValue={local(show?.startsAt)}/></Field>
  <Field label="End (your device local time)"><input className={input} type="datetime-local" name="endsAt" required defaultValue={local(show?.endsAt)}/></Field>
  <div className="sm:col-span-2"><Field label="Private signed rights agreement reference (not published)"><input className={input} name="rightsReference" maxLength={500} defaultValue={show?.rightsReference}/></Field></div>
  <Check name="rightsCleared" label="Verified live / programme and sponsorship rights" checked={show?.rightsCleared}/>
  <Check name="published" label="Publish to Originals schedule" checked={show?.published}/>
  <Field label="Approved direct live media URL (optional)"><input className={input} type="url" name="liveUrl" defaultValue={show?.liveUrl??""}/></Field>
  <Field label="Approved direct replay URL (optional)"><input className={input} type="url" name="replayUrl" defaultValue={show?.replayUrl??""}/></Field>
  <Check name="replayCleared" label="Replay rights independently confirmed" checked={show?.replayCleared}/>
  <div className="sm:col-span-2"><p className="mb-3 text-xs text-white/60">No YouTube URLs. Direct media must use a server-approved host and rights agreement; an empty URL never marks the programme live.</p><button className={button} disabled={busy}>{show?"Save show changes":"Add show"}</button></div>
 </form>;
}
function FormSponsor({sponsor,shows,busy,save}:{sponsor?:Sponsor;shows:OriginalShow[];busy:boolean;save:(input:AdminInput)=>Promise<boolean>}){
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();const form=event.currentTarget;const fd=new FormData(form),val=(k:string)=>String(fd.get(k)??"").trim();
  const data:SponsorInput={name:val("name"),headline:val("headline"),copy:val("copy"),buttonLabel:val("buttonLabel"),destination:val("destination"),showId:val("showId"),status:val("status") as SponsorInput["status"],active:fd.has("active"),monthlyContractInr:val("monthlyContractInr")?Number(val("monthlyContractInr")):null,renewalAt:val("renewalAt")?iso(val("renewalAt")):null,activeFrom:val("activeFrom")?iso(val("activeFrom")):null,activeUntil:val("activeUntil")?iso(val("activeUntil")):null,verifiedEnquiries:val("verifiedEnquiries")?Number(val("verifiedEnquiries")):null,verifiedRedemptions:val("verifiedRedemptions")?Number(val("verifiedRedemptions")):null,outcomeEvidence:val("outcomeEvidence")};
  if(await save({action:"saveSponsor",id:sponsor?.id,sponsor:data})&&!sponsor)form.reset();
 }
 return <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
  <Field label="Sponsor / advertiser"><input className={input} name="name" maxLength={120} required defaultValue={sponsor?.name}/></Field>
  <Field label="Headline"><input className={input} name="headline" maxLength={120} required defaultValue={sponsor?.headline}/></Field>
  <div className="sm:col-span-2"><Field label="Advert text"><textarea className={input} name="copy" maxLength={500} required defaultValue={sponsor?.copy}/></Field></div>
  <Field label="CTA label"><input className={input} name="buttonLabel" maxLength={120} required defaultValue={sponsor?.buttonLabel}/></Field>
  <Field label="HTTPS landing page"><input className={input} type="url" name="destination" required defaultValue={sponsor?.destination}/></Field>
  <Field label="Original show"><select className={input} name="showId" defaultValue={sponsor?.showId??""} required><option value="" disabled>Select show</option>{shows.filter(s=>!sponsor||s.id===sponsor.showId).map(s=><option key={s.id} value={s.id}>{s.title}{s.published?"":" (draft)"}</option>)}</select></Field>
  <Field label="Commercial status"><select className={input} name="status" defaultValue={sponsor?.status??"prospect"}>{["prospect","pilot","active","renewal_due","renewed","ended"].map(s=><option key={s} value={s}>{s.replaceAll("_"," ")}</option>)}</select></Field>
  <Field label="Monthly contracted INR (excl. taxes; optional)"><input className={input} type="number" name="monthlyContractInr" min="0" max="100000000" step="1" defaultValue={sponsor?.monthlyContractInr??""}/></Field>
  <Field label="Renewal due (device local time; optional)"><input className={input} type="datetime-local" name="renewalAt" defaultValue={local(sponsor?.renewalAt)}/></Field>
  <Field label="Placement starts (local time)"><input className={input} type="datetime-local" name="activeFrom" defaultValue={local(sponsor?.activeFrom)}/></Field>
  <Field label="Placement ends (local time)"><input className={input} type="datetime-local" name="activeUntil" defaultValue={local(sponsor?.activeUntil)}/></Field>
  <Field label="Manually verified enquiries (optional)"><input className={input} type="number" name="verifiedEnquiries" min="0" max="100000000" step="1" defaultValue={sponsor?.verifiedEnquiries??""}/></Field>
  <Field label="Manually verified redemptions (optional)"><input className={input} type="number" name="verifiedRedemptions" min="0" max="100000000" step="1" defaultValue={sponsor?.verifiedRedemptions??""}/></Field>
  <div className="sm:col-span-2"><Field label="Private evidence reference for reported outcomes"><input className={input} name="outcomeEvidence" maxLength={500} defaultValue={sponsor?.outcomeEvidence}/></Field></div>
  <Check name="active" label="Display labelled sponsored placement on this approved original show" checked={sponsor?.active}/>
  <div className="sm:col-span-2"><button className={button} disabled={busy||shows.length===0}>{sponsor?"Save sponsor changes":"Add sponsor"}</button></div>
 </form>;
}
const formatMoney=(value:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(value);
export function OriginalsAdmin(){
 const [secret,setSecret]=useState(""),[state,setState]=useState<OriginalsState|null>(null),[scope,setScope]=useState<"preview"|"production"|null>(null),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
 async function request(payload?:AdminInput){
  setBusy(true);setNotice("");
  try{
   const response=await fetch("/api/originals/admin",{method:payload?"POST":"GET",cache:"no-store",headers:{Authorization:`Bearer ${secret.trim()}`,...(payload?{"Content-Type":"application/json"}:{})},...(payload?{body:JSON.stringify(payload)}:{})});
   if(response.status===401){setState(null);setScope(null);throw new Error("Admin secret was not accepted.");}
   const data=await response.json();
   if(!response.ok||!data.ok){if(!payload){setState(null);setScope(null);}throw new Error(data.error??"Originals unavailable.");}
   setState(data.state);setScope(data.scope);if(payload)setNotice("Saved to durable Originals storage.");return true;
  }catch(error){setNotice(error instanceof Error?error.message:"Unable to load Originals.");return false;}
  finally{setBusy(false);}
 }
 const contracted=state?.sponsors.filter(s=>["active","renewed","renewal_due","pilot"].includes(s.status)).reduce((sum,s)=>sum+(s.monthlyContractInr??0),0)??0;
 return <main className="min-h-screen bg-neutral-950 px-4 py-6 text-white">
  <div className="mx-auto max-w-6xl space-y-6">
  <header><p className="text-xs font-bold uppercase tracking-widest text-emerald-300">CassettePlay operations</p><h1 className="mt-2 text-4xl font-black">Originals & sponsor dashboard</h1><p className="mt-2 text-white/70">Separate from YouTube playback. Only confirmed independent programming and approved sponsor placements are published.</p></header>
  {!state?<form className={section} onSubmit={e=>{e.preventDefault();void request();}}><Field label="Radio admin secret"><input className={input} type="password" autoComplete="off" required value={secret} onChange={e=>setSecret(e.target.value)}/></Field><button className={button} disabled={busy}>{busy?"Checking…":"Unlock Originals operations"}</button></form>:<>
   <div className="flex flex-wrap gap-3 items-center"><span className="rounded-full border border-white/20 px-4 py-2 text-sm font-bold">{scope==="preview"?"PREVIEW · test data only":"PRODUCTION · live records"}</span><button className={plain} disabled={busy} onClick={()=>void request()}>Refresh</button><button className={plain} disabled={busy} onClick={()=>{setState(null);setScope(null);setSecret("");setNotice("");}}>Lock</button><a className={plain} href="/originals">Public Originals ↗</a></div>
   <section className="grid gap-3 sm:grid-cols-3" aria-label="Commercial overview">
   {[["Published shows",state.shows.filter(s=>s.published).length],["Sponsor records",state.sponsors.length],["Recorded monthly contracts*",formatMoney(contracted)]].map(([label,value])=><div className={section} key={label}><p className="text-sm font-bold text-white/65">{label}</p><p className="text-3xl font-black">{value}</p></div>)}
   </section>
   <p className="text-sm text-white/70">*Manually recorded pilot/active/renewal contracts, excluding taxes. Not revenue received or verified payments. Unknown contracts are excluded.</p>
   <section className={section}><h2 className="text-2xl font-black">Programme operations</h2>
    <p className="text-sm text-white/70">Dates are stored in UTC and public shows display IST. Unpublish a show to remove its media and associated ad board immediately on next refresh.</p>
    <details className="rounded-xl border border-white/15 p-4" open={state.shows.length===0}><summary className="cursor-pointer min-h-11 font-bold">Add an original show</summary><FormShow busy={busy} save={request}/></details>
    {state.shows.map(s=><details key={s.id} className="rounded-xl border border-white/15 p-4"><summary className="cursor-pointer min-h-11 font-bold break-words">{s.title} · {s.published?"Published":"Draft"} · {state.rsvps[s.id]??0} RSVP events</summary><FormShow show={s} busy={busy} save={request}/></details>)}
   </section>
   <section className={section}><h2 className="text-2xl font-black">Sponsors & ad board</h2>
    <p className="text-sm text-white/70">Counts are anonymous opt-in visible-card events (at least half visible for one second) and sponsor link clicks. They are session-limited client events, not verified unique users, video views, enquiries, purchases or redemptions. They are not suitable for guaranteed impression billing without fraud checks. No YouTube data is used.</p>
    {state.sponsors.length===0&&<p>No sponsor records. Nothing is being advertised.</p>}
    <details className="rounded-xl border border-white/15 p-4"><summary className="cursor-pointer min-h-11 font-bold">Add sponsor record</summary><FormSponsor shows={state.shows} busy={busy} save={request}/></details>
    {state.sponsors.map(s=>{const count=state.impressions[s.id]??{views:0,clicks:0};return <article key={s.id} className="space-y-3 rounded-xl border border-white/15 p-4">
      <h3 className="text-xl font-black break-words">{s.name} · {s.status.replaceAll("_"," ")}</h3>
      <p className="text-sm text-white/70">{s.active?"Placement requested active (requires current original media + date window)":"Placement off"} · {s.monthlyContractInr===null?"Contract not recorded":formatMoney(s.monthlyContractInr)+"/mo"} · {s.renewalAt?"Renewal "+new Date(s.renewalAt).toLocaleDateString("en-IN"):"Renewal not recorded"}</p>
      <div className="grid grid-cols-2 gap-3"><div className="rounded-lg bg-black/25 p-3"><p className="text-sm text-white/65">Opt-in card views</p><p className="text-2xl font-black">{count.views}</p></div><div className="rounded-lg bg-black/25 p-3"><p className="text-sm text-white/65">Offer link clicks</p><p className="text-2xl font-black">{count.clicks}</p></div></div>
      <p className="text-xs text-white/60">Enquiries: {s.verifiedEnquiries??"not recorded"} · Redemptions: {s.verifiedRedemptions??"not recorded"} (administrator-reported, evidence required; not inferred from clicks). {scope==="preview"?"Preview metrics must never be reported as real traffic.":""}</p>
      <details><summary className="cursor-pointer min-h-11 font-bold">Edit sponsor & renewal</summary><FormSponsor sponsor={s} shows={state.shows} busy={busy} save={request}/></details>
    </article>;})}
   </section>
  </>}
  {notice&&<p role="status" className="rounded border border-white/20 p-3 text-white/80">{notice}</p>}
  <a className="inline-flex min-h-11 items-center underline" href="/admin">Back to radio operations</a>
  </div>
 </main>;
}
