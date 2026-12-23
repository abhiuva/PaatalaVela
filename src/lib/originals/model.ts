import { z } from "zod";

const shortText = z.string().trim().min(1).max(120);
const uuid = z.string().uuid();
const isoDate = z.iso.datetime();
const secureUrl = z.string().max(2048).url().refine(v => {
  let url:URL;try{url=new URL(v);}catch{return false;}
  return url.protocol === "https:" && !url.username && !url.password && !url.port && !isYoutubeHost(url.hostname);
}, "A non-YouTube HTTPS URL without credentials is required.");
export function isYoutubeHost(host: string) {
  return /(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be|googlevideo\.com|ytimg\.com)$/i.test(host);
}
const media = secureUrl.nullable();
const showInput = z.object({
  title: shortText, host: shortText, description: z.string().trim().min(1).max(1000),
  startsAt: isoDate, endsAt: isoDate,
  published: z.boolean(), rightsCleared: z.boolean(), rightsReference: z.string().trim().max(500),
  liveUrl: media, replayUrl: media, replayCleared: z.boolean(),
}).strict();
export const showSchema = showInput.superRefine((v,ctx) => {
  if(Date.parse(v.endsAt)<=Date.parse(v.startsAt)) ctx.addIssue({code:"custom",path:["endsAt"],message:"End must follow start."});
  if(v.published && (!v.rightsCleared || !v.rightsReference)) ctx.addIssue({code:"custom",path:["rightsReference"],message:"Publishing requires documented rights covering the show."});
  if(v.replayUrl && !v.replayCleared) ctx.addIssue({code:"custom",path:["replayCleared"],message:"Replay media requires separate replay rights confirmation."});
  if((v.liveUrl || v.replayUrl) && (!v.rightsCleared || !v.rightsReference)) ctx.addIssue({code:"custom",path:["rightsReference"],message:"Media requires documented rights."});
});
const sponsorStatuses = ["prospect","pilot","active","renewal_due","renewed","ended"] as const;
const sponsorBase = z.object({
  name: shortText, headline: shortText, copy: z.string().trim().min(1).max(500),
  buttonLabel: shortText, destination: secureUrl,
  showId: uuid, active: z.boolean(), status: z.enum(sponsorStatuses),
  monthlyContractInr: z.number().int().min(0).max(100000000).nullable(),
  renewalAt: isoDate.nullable(), activeFrom:isoDate.nullable(), activeUntil:isoDate.nullable(),
  verifiedEnquiries:z.number().int().min(0).max(100000000).nullable(), verifiedRedemptions:z.number().int().min(0).max(100000000).nullable(),
  outcomeEvidence:z.string().trim().max(500),
}).strict();
export const sponsorSchema=sponsorBase.superRefine((s,ctx) => {
  if(s.active && (!s.activeFrom||!s.activeUntil)) ctx.addIssue({code:"custom",path:["activeFrom"],message:"Active placements require start and end dates."});
  if(s.activeFrom&&s.activeUntil&&Date.parse(s.activeUntil)<=Date.parse(s.activeFrom))ctx.addIssue({code:"custom",path:["activeUntil"],message:"Placement end must follow start."});
  if((s.verifiedEnquiries!==null||s.verifiedRedemptions!==null)&&!s.outcomeEvidence)ctx.addIssue({code:"custom",path:["outcomeEvidence"],message:"Record evidence for verified outcomes."});
  if(s.active && !["pilot","active","renewal_due","renewed"].includes(s.status)) ctx.addIssue({code:"custom",path:["active"],message:"Only approved pilot, active or renewal sponsorships may be shown."});
});
export type ShowInput = z.infer<typeof showSchema>;
export type SponsorInput = z.infer<typeof sponsorSchema>;
export type OriginalShow = ShowInput & {id:string};
export type Sponsor = SponsorInput & {id:string};
const showRecord = showInput.extend({id:uuid}).strict();
const sponsorRecord=sponsorBase.extend({id:uuid}).strict();
const countMap = z.record(uuid,z.number().int().nonnegative());
const sponsorCounts = z.object({views:z.number().int().nonnegative(),clicks:z.number().int().nonnegative()}).strict();
export const stateSchema = z.object({
  version:z.literal(1), shows:z.array(showRecord).max(50), sponsors:z.array(sponsorRecord).max(50),
  impressions:z.record(uuid,sponsorCounts), rsvps:countMap,
  recentEvents:z.array(uuid).max(2000),
}).strict();
export type OriginalsState=z.infer<typeof stateSchema>;
export const emptyState=():OriginalsState=>({version:1,shows:[],sponsors:[],impressions:{},rsvps:{},recentEvents:[]});
export const adminInput = z.discriminatedUnion("action",[
  z.object({action:z.literal("saveShow"),id:uuid.optional(),show:showInput}).strict(),
  z.object({action:z.literal("saveSponsor"),id:uuid.optional(),sponsor:sponsorBase}).strict(),
]);
export type AdminInput=z.infer<typeof adminInput>;
export const eventInput=z.object({id:uuid,targetId:uuid,type:z.enum(["rsvp","sponsor_view","sponsor_click"]),consent:z.literal(true)}).strict();
export type EventInput=z.infer<typeof eventInput>;
export type ShowPhase="upcoming"|"live"|"scheduled"|"ended"|"replay";
export function mediaAllowed(value:string|null,allowedHosts:readonly string[]) {
  if(!value || !secureUrl.safeParse(value).success)return false;
  const host=new URL(value).hostname.toLowerCase();
  return allowedHosts.some(h=>h.trim().toLowerCase()===host);
}
export function phase(show:OriginalShow,now:number,hosts:readonly string[]):ShowPhase {
  if(now<Date.parse(show.startsAt))return "upcoming";
  if(now<Date.parse(show.endsAt))return mediaAllowed(show.liveUrl,hosts)?"live":"scheduled";
  return show.replayCleared&&mediaAllowed(show.replayUrl,hosts)?"replay":"ended";
}
function validShow(s:OriginalShow) {
  const {id:_,...input}=s;
  return s.published&&showSchema.safeParse(input).success;
}
export function publicOriginals(state:OriginalsState,now:number,hosts:readonly string[]) {
  const shows=state.shows.filter(validShow).sort((a,b)=>Date.parse(a.startsAt)-Date.parse(b.startsAt)).map(s=>{
    const current=phase(s,now,hosts);
    return {id:s.id,title:s.title,host:s.host,description:s.description,startsAt:s.startsAt,endsAt:s.endsAt,phase:current,
      mediaUrl:current==="live"?s.liveUrl:current==="replay"?s.replayUrl:null};
  });
  const publishedIds=new Set(shows.filter(s=>s.mediaUrl&&(s.phase==="live"||s.phase==="replay")).map(s=>s.id));
  const sponsors=state.sponsors.filter(s=>{
    const {id:_,...input}=s;
    return s.active&&publishedIds.has(s.showId)&&sponsorSchema.safeParse(input).success&&!!s.activeFrom&&!!s.activeUntil&&Date.parse(s.activeFrom)<=now&&now<Date.parse(s.activeUntil);
  }).slice(0,4).map(s=>({id:s.id,showId:s.showId,name:s.name,headline:s.headline,copy:s.copy,buttonLabel:s.buttonLabel,destination:s.destination}));
  return {shows,sponsors,asOf:new Date(now).toISOString()};
}
export type PublicOriginals=ReturnType<typeof publicOriginals>;
export function applyAdmin(state:OriginalsState,input:AdminInput,newId:string,hosts:readonly string[]):OriginalsState {
  if(input.action==="saveShow") {
    const show=showSchema.parse(input.show);
    for(const url of [show.liveUrl,show.replayUrl])if(url&&!mediaAllowed(url,hosts))throw new Error("Media host is not on the approved Originals allowlist.");
    const id=input.id??newId;
    if(input.id&&!state.shows.some(s=>s.id===id))throw new Error("Show not found.");
    if(!input.id&&state.shows.length>=50)throw new Error("Show capacity reached.");
    return {...state,shows:[...state.shows.filter(s=>s.id!==id),{...show,id}]};
  }
  const sponsor=sponsorSchema.parse(input.sponsor);
  const show=state.shows.find(s=>s.id===sponsor.showId);
  if(!show)throw new Error("Select an existing original show.");
  if(sponsor.active&&(!validShow(show)||!([show.liveUrl,show.replayCleared?show.replayUrl:null].some(u=>mediaAllowed(u,hosts)))))throw new Error("Publish a rights-cleared original show before activating sponsorship.");
  const id=input.id??newId;
  if(sponsor.active&&state.sponsors.filter(s=>s.id!==id&&s.active).length>=4)throw new Error("Only four active sponsor cards are allowed.");
  if(input.id&&!state.sponsors.some(s=>s.id===id))throw new Error("Sponsor not found.");
  if(input.id){const existing=state.sponsors.find(s=>s.id===id);if(existing&&existing.showId!==sponsor.showId)throw new Error("Create a new sponsor placement for a different show to keep metrics separate.");}
  if(!input.id&&state.sponsors.length>=50)throw new Error("Sponsor capacity reached.");
  return {...state,sponsors:[...state.sponsors.filter(s=>s.id!==id),{...sponsor,id}]};
}
export function applyEvent(state:OriginalsState,input:EventInput,now:number,hosts:readonly string[]):OriginalsState {
  if(state.recentEvents.includes(input.id))return state;
  const visible=publicOriginals(state,now,hosts);
  if(input.type==="rsvp") {
    if(!visible.shows.some(s=>s.id===input.targetId&&s.phase==="upcoming"))throw new Error("RSVP not available.");
    return {...state,rsvps:{...state.rsvps,[input.targetId]:(state.rsvps[input.targetId]??0)+1},recentEvents:[...state.recentEvents,input.id].slice(-2000)};
  }
  if(!visible.sponsors.some(s=>s.id===input.targetId))throw new Error("Sponsor placement not available.");
  const old=state.impressions[input.targetId]??{views:0,clicks:0};
  return {...state,impressions:{...state.impressions,[input.targetId]:{views:old.views+(input.type==="sponsor_view"?1:0),clicks:old.clicks+(input.type==="sponsor_click"?1:0)}},recentEvents:[...state.recentEvents,input.id].slice(-2000)};
}
