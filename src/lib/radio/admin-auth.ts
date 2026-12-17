import "server-only";
import { timingSafeEqual } from "node:crypto";

export function authorized(request: Request) {
  const configured = process.env.RADIO_ADMIN_SECRET;
  const supplied = request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!configured || !supplied) return false;
  const a = Buffer.from(configured), b = Buffer.from(supplied);
  return a.length === b.length && timingSafeEqual(a, b);
}
