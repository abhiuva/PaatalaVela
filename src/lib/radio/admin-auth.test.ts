import { afterEach, describe, expect, it } from "vitest";
import { authorized } from "./admin-auth";

afterEach(() => { delete process.env.RADIO_ADMIN_SECRET; });
describe("standalone admin auth", () => {
  it("rejects by default and rejects wrong tokens", () => {
    expect(authorized(new Request("http://localhost"))).toBe(false);
    process.env.RADIO_ADMIN_SECRET = "correct-secret";
    expect(authorized(new Request("http://localhost", { headers: { Authorization: "Bearer wrong" } }))).toBe(false);
  });
  it("accepts only the configured bearer token", () => {
    process.env.RADIO_ADMIN_SECRET = "correct-secret";
    expect(authorized(new Request("http://localhost", { headers: { Authorization: "Bearer correct-secret" } }))).toBe(true);
  });
});
