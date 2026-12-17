import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

export type StandaloneFeedback = { id: string; rating: number; comment: string | null; category: string | null; channelSlug: string | null; createdAt: string; status: "unread" | "reviewed"; submissionTokenHash: string };

export class StandaloneFeedbackStore {
  private writes: Promise<void> = Promise.resolve();
  constructor(private root = process.env.RADIO_DATA_DIR || path.join(process.cwd(), ".radio-data")) {}
  private file() { return path.join(this.root, "feedback.json"); }
  async list() { try { return JSON.parse(await readFile(this.file(), "utf8")) as StandaloneFeedback[]; } catch { return []; } }
  private mutate<T>(operation: () => Promise<T>) { const result = this.writes.then(operation, operation); this.writes = result.then(() => undefined, () => undefined); return result; }
  private async save(rows: StandaloneFeedback[]) { await mkdir(this.root, { recursive: true }); const temporary = path.join(this.root, `.feedback.${randomUUID()}.tmp`); await writeFile(temporary, `${JSON.stringify(rows.slice(-5000), null, 2)}\n`, { mode: 0o600 }); await rename(temporary, this.file()); }
  async append(input: { rating: number; comment: string | null; category: string | null; channelSlug: string | null; submissionToken: string }) { return this.mutate(async () => { const rows = await this.list(); const submissionTokenHash = createHash("sha256").update(input.submissionToken).digest("hex"); if (rows.some((row) => row.submissionTokenHash === submissionTokenHash)) throw new Error("DUPLICATE"); const row: StandaloneFeedback = { id: randomUUID(), rating: input.rating, comment: input.comment, category: input.category, channelSlug: input.channelSlug, createdAt: new Date().toISOString(), status: "unread", submissionTokenHash }; await this.save([...rows, row]); return row; }); }
  async review(id: string) { return this.mutate(async () => { const rows = await this.list(); if (!rows.some((row) => row.id === id)) throw new Error("Feedback not found."); await this.save(rows.map((row) => row.id === id ? { ...row, status: "reviewed" } : row)); }); }
}
export const feedbackStore = new StandaloneFeedbackStore();
