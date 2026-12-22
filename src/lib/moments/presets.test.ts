import {describe,expect,it} from "vitest";
import {momentForHour,resolveListenPreset} from "./presets";
describe("Moment-first discovery",()=>{
 it("routes repeating daily contexts to prefilled flows",()=>{
  expect(momentForHour(7).href).toBe("/listen?preset=devotional");
  expect(momentForHour(12).href).toBe("/watch?meal=lunch");
  expect(momentForHour(20).href).toBe("/watch?meal=dinner");
  expect(momentForHour(16).href).toBe("/listen?preset=relax");
 });
 it("accepts only controlled preset keys",()=>{
  expect(resolveListenPreset("drive")).toEqual({message:"Telugu driving songs",language:"te",minutes:45});
  expect(resolveListenPreset("unknown")).toBeUndefined();
  expect(resolveListenPreset(["rain","drive"])).toBeUndefined();
  expect(resolveListenPreset("__proto__")).toBeUndefined();
 });
});
