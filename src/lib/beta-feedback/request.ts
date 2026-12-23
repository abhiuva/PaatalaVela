import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { consumeRateLimit } from "@/lib/feedback/rate-limit";

const memorySalt = randomBytes(32);
const rateBuckets = new Map<string, {count: number; resetAt: number}>();
const BODY_LIMIT = 2_048;

// Best-effort per-instance rate throttling. Durable total cap is enforced by Blob CAS.
export function throttled(request: Request, kind: "submit" | "admin", now = Date.now()) {
  for (const [key, value] of rateBuckets) if (value.resetAt <= now) rateBuckets.delete(key);
  const network = request.headers.get("x-nf-client-connection-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0] ?? "unknown";
  const key = createHmac("sha256", memorySalt).update(kind+":"+network.slice(0,128)).digest("hex");
  if (rateBuckets.size >= 1_000 && !rateBuckets.has(key)) return true;
  return consumeRateLimit(rateBuckets, key, now, kind === "submit" ? 5 : 20, 10*60_000);
}

export function crossOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (request.headers.get("sec-fetch-site")==="cross-site") return true;
  if (!origin || origin === new URL(request.url).origin) return false;
  let parsed:URL;try{parsed=new URL(origin);}catch{return true;}
  return request.headers.get("sec-fetch-site")!=="same-origin" ||
    ![request.headers.get("host"),request.headers.get("x-forwarded-host")?.split(",")[0]?.trim()].includes(parsed.host);
}

export async function parseSmallJSON(request: Request): Promise<unknown> {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") throw new Error("content type");
  const expected = Number(request.headers.get("content-length") ?? 0);
  if (!Number.isFinite(expected) || expected < 0 || expected > BODY_LIMIT) throw new Error("too large");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("no body");
  let size = 0;
  const decoder = new TextDecoder("utf-8", {fatal:true});
  let body = "";
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.length;
      if (size > BODY_LIMIT) { await reader.cancel(); throw new Error("too large"); }
      body += decoder.decode(value, {stream:true});
    }
    body += decoder.decode();
    return JSON.parse(body);
  } finally {
    reader.releaseLock();
  }
}
