import { describe,it,expect } from "vitest";
import { isPermanentEmbedError, radioPlaybackMessage } from "./embed-errors";
describe("YouTube radio availability errors",()=>{
  it.each([100,101,150])("treats %s as a track restriction",code=>expect(isPermanentEmbedError(code)).toBe(true));
  it.each([2,5,153])("does not quarantine a track based on client error %s",code=>expect(isPermanentEmbedError(code)).toBe(false));
  it("tells the listener what happened without redirecting",()=>expect(radioPlaybackMessage(150)).toContain("next scheduled track"));
});
