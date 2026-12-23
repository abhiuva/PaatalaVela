import { describe,it,expect } from "vitest";
import { applyAdmin, applyEvent, emptyState, eventInput, mediaAllowed, publicOriginals, showSchema, sponsorSchema, type ShowInput, type SponsorInput } from "./model";
const showId="11111111-1111-4111-8111-111111111111",sponsorId="22222222-2222-4222-8222-222222222222",eventId="33333333-3333-4333-8333-333333333333";
const hosts=["media.example.invalid"];
const show:ShowInput={title:"Synthetic creator show",host:"Test creator",description:"Independent fixture; test only.",startsAt:"2027-01-01T10:00:00Z",endsAt:"2027-01-01T10:30:00Z",published:true,rightsCleared:true,rightsReference:"private fixture rights",liveUrl:"https://media.example.invalid/live.mp4",replayUrl:"https://media.example.invalid/replay.mp4",replayCleared:true};
const sponsor:SponsorInput={name:"Test sponsor",headline:"Test creative",copy:"Fixture.",buttonLabel:"Visit",destination:"https://example.invalid/offer",showId,active:true,status:"pilot",monthlyContractInr:5000,renewalAt:null,activeFrom:"2027-01-01T09:00:00Z",activeUntil:"2027-01-01T11:00:00Z",verifiedEnquiries:null,verifiedRedemptions:null,outcomeEvidence:""};
const before=Date.parse("2027-01-01T09:50:00Z"),during=Date.parse("2027-01-01T10:10:00Z"),after=Date.parse("2027-01-01T10:45:00Z"),expired=Date.parse("2027-01-01T11:00:00Z");
const populated=()=>applyAdmin(applyAdmin(emptyState(),{action:"saveShow",show},showId,hosts),{action:"saveSponsor",sponsor},sponsorId,hosts);
describe("rights and sponsor placement gates",()=>{
 it("starts empty without invented shows or sponsors",()=>expect(publicOriginals(emptyState(),during,hosts)).toMatchObject({shows:[],sponsors:[]}));
 it("requires documented rights for publishing and separate replay rights",()=>{
  expect(showSchema.safeParse({...show,rightsCleared:false}).success).toBe(false);
  expect(showSchema.safeParse({...show,rightsReference:""}).success).toBe(false);
  expect(showSchema.safeParse({...show,replayCleared:false}).success).toBe(false);
 });
 it("rejects YouTube even if allowlisted, and other nonallowlisted media",()=>{
  expect(mediaAllowed("https://www.youtube.com/watch?v=abc",["www.youtube.com"])).toBe(false);
  expect(mediaAllowed("https://rr.googlevideo.com/live",["rr.googlevideo.com"])).toBe(false);
  expect(()=>applyAdmin(emptyState(),{action:"saveShow",show},showId,[])).toThrow();
 });
 it("never displays ads on schedule-only upcoming shows and only exposes approved live/replay media",()=>{
  const state=populated();
  expect(publicOriginals(state,before,hosts)).toMatchObject({shows:[{phase:"upcoming",mediaUrl:null}],sponsors:[]});
  expect(publicOriginals(state,during,hosts)).toMatchObject({shows:[{phase:"live",mediaUrl:show.liveUrl}],sponsors:[{id:sponsorId}]});
  expect(publicOriginals(state,after,hosts)).toMatchObject({shows:[{phase:"replay",mediaUrl:show.replayUrl}],sponsors:[{id:sponsorId}]});
  expect(publicOriginals(state,expired,hosts).sponsors).toEqual([]);
  expect(publicOriginals(state,during,[])).toMatchObject({shows:[{phase:"scheduled",mediaUrl:null}],sponsors:[]});
  const scheduleOnly=applyAdmin(emptyState(),{action:"saveShow",show:{...show,liveUrl:null,replayUrl:null,replayCleared:false}},showId,hosts);
  expect(()=>applyAdmin(scheduleOnly,{action:"saveSponsor",sponsor},sponsorId,hosts)).toThrow();
 });
 it("removes placements when show unpublished or contract ended",()=>{
  const state=populated();
  expect(publicOriginals(applyAdmin(state,{action:"saveShow",id:showId,show:{...show,published:false}},showId,hosts),during,hosts).sponsors).toEqual([]);
  expect(publicOriginals(applyAdmin(state,{action:"saveSponsor",id:sponsorId,sponsor:{...sponsor,active:false,status:"ended"}},sponsorId,hosts),during,hosts).sponsors).toEqual([]);
 });
 it("limits the pilot board to four active cards",()=>{
  let state=populated();
  for(let n=3;n<=5;n++)state=applyAdmin(state,{action:"saveSponsor",sponsor},`0000000${n}-0000-4000-8000-000000000000`,hosts);
  expect(publicOriginals(state,during,hosts).sponsors).toHaveLength(4);
  expect(()=>applyAdmin(state,{action:"saveSponsor",sponsor},"00000006-0000-4000-8000-000000000000",hosts)).toThrow("Only four active sponsor cards");
 });
 it("never leaks commercial terms or private rights evidence in listener payload",()=>{
  const result=JSON.stringify(publicOriginals(populated(),during,hosts));
  expect(result).not.toContain("private fixture rights");expect(result).not.toContain("monthlyContractInr");expect(result).not.toContain("outcomeEvidence");
 });
 it("requires outcome evidence and valid placement dates",()=>{
  expect(sponsorSchema.safeParse({...sponsor,verifiedEnquiries:0}).success).toBe(false);
  expect(sponsorSchema.safeParse({...sponsor,verifiedEnquiries:4,outcomeEvidence:"reviewed fixture report"}).success).toBe(true);
  expect(sponsorSchema.safeParse({...sponsor,activeFrom:null}).success).toBe(false);
  expect(sponsorSchema.safeParse({...sponsor,activeUntil:sponsor.activeFrom}).success).toBe(false);
 });
 it("requires explicit event consent, visible eligible target, idempotent event IDs and valid RSVP times",()=>{
  expect(eventInput.safeParse({id:eventId,targetId:sponsorId,type:"sponsor_view",consent:false}).success).toBe(false);
  const state=populated(),evt={id:eventId,targetId:sponsorId,type:"sponsor_view" as const,consent:true as const};
  expect(()=>applyEvent(state,evt,before,hosts)).toThrow();
  const counted=applyEvent(state,evt,during,hosts);
  expect(counted.impressions[sponsorId]).toEqual({views:1,clicks:0});
  expect(applyEvent(counted,evt,during,hosts)).toBe(counted);
  expect(()=>applyEvent(state,{...evt,type:"rsvp",targetId:showId},during,hosts)).toThrow();
  expect(applyEvent(state,{...evt,type:"rsvp",targetId:showId},before,hosts).rsvps[showId]).toBe(1);
 });
});
