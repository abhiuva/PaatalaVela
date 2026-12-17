import "server-only";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { channels } from "@/data/channels";
import { validateManifest } from "./manifest";
import { nextIstScheduleBoundary, requiredScheduledPlaylistsPresent } from "./timeline";
import type { LiveState, PlaylistManifest } from "./standalone-types";

const EMPTY: PlaylistManifest = { schemaVersion: 1, version: "empty-v1", generatedAt: "2026-01-01T00:00:00.000Z", publishedAt: null, channels: channels.map(({ slug, name, scheduled }) => ({ slug, name, scheduled, songs: [] })) };

export class RadioStore {
  private mutations: Promise<void> = Promise.resolve();
  constructor(private root = process.env.RADIO_DATA_DIR || path.join(process.cwd(), ".radio-data")) {}
  private file(name: string) { return path.join(this.root, name); }
  private async read<T>(name: string, fallback: T): Promise<T> { try { return JSON.parse(await readFile(this.file(name), "utf8")) as T; } catch { return fallback; } }
  private async atomic(name: string, value: unknown) {
    await mkdir(this.root, { recursive: true });
    const temporary = this.file(`.${name}.${randomUUID()}.tmp`);
    await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
    await rename(temporary, this.file(name));
  }
  async published() { const value = await this.read("published.json", EMPTY); try { return validateManifest(value); } catch { return EMPTY; } }
  async draft() { const value = await this.read<unknown | null>("draft.json", null); return value ? validateManifest(value) : null; }
  async saveDraft(manifest: PlaylistManifest) { return this.mutate(async () => { const valid = validateManifest(manifest); await this.atomic("draft.json", valid); return valid; }); }
  async updateDraft(expectedVersion: string | null, change: (draft: PlaylistManifest) => PlaylistManifest | Promise<PlaylistManifest>) {
    return this.mutate(async () => {
      const current = await this.draft() ?? await this.published();
      if (expectedVersion !== current.version) throw new Error("Draft changed since it was loaded. Reload and try again; no edits were lost.");
      const now = new Date().toISOString();
      const valid = validateManifest({ ...(await change(current)), version: `${now}-${randomUUID().slice(0, 8)}`, generatedAt: now, publishedAt: null });
      await this.atomic("draft.json", valid);
      return valid;
    });
  }
  private mutate<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.mutations.then(operation, operation);
    this.mutations = result.then(() => undefined, () => undefined);
    return result;
  }
  async publish(now = new Date(), expectedVersion?: string | null) {
    return this.mutate(async () => {
      const draft = await this.draft(); if (!draft) throw new Error("No reviewed draft is available.");
      if (expectedVersion !== undefined && expectedVersion !== draft.version) throw new Error("Draft changed since review. Open the latest draft before publishing.");
      const current = await this.published();
      if (requiredScheduledPlaylistsPresent(current) && !requiredScheduledPlaylistsPresent(draft)) throw new Error("An incomplete manifest cannot replace the working published set.");
      const live = await this.live();
      const newestActive = live.active ? (live.pendingManifest ?? live.manifest) : null;
      if (newestActive && Date.parse(draft.generatedAt) <= Date.parse(newestActive.generatedAt)) throw new Error("A stale manifest cannot replace the active timeline.");
      const published = validateManifest({ ...draft, publishedAt: now.toISOString() });
      await this.atomic("published.json", published);
      if (live.active) {
        const pendingEffectiveAt = nextIstScheduleBoundary(now).toISOString();
        const currentLiveManifest = live.pendingManifest && live.pendingEffectiveAt && now.getTime() >= Date.parse(live.pendingEffectiveAt) ? live.pendingManifest : live.manifest;
        await this.atomic("live.json", { ...live, manifest: currentLiveManifest, pendingManifest: published, pendingEffectiveAt });
      }
      return published;
    });
  }
  async live(): Promise<LiveState> { return this.read("live.json", { active: false, endedAt: null }); }
  async start(now = new Date()) {
    return this.mutate(async () => {
      const existing = await this.live();
      if (existing.active) return existing;
      const manifest = await this.published();
      if (!requiredScheduledPlaylistsPresent(manifest)) throw new Error("Every scheduled channel needs a published playlist before Start.");
      const state: LiveState = { active: true, sessionId: randomUUID(), startedAt: now.toISOString(), manifest, pendingManifest: null, pendingEffectiveAt: null };
      await this.atomic("live.json", state); return state;
    });
  }
  async end(now = new Date()) { return this.mutate(async () => { const existing = await this.live(); if (!existing.active) return existing; const state: LiveState = { active: false, endedAt: now.toISOString() }; await this.atomic("live.json", state); return state; }); }
}

export const radioStore = new RadioStore();
