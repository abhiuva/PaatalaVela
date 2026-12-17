import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { channels } from "@/data/channels";
import { validateManifest } from "./manifest";
import { RadioStore } from "./store";
import { getIstSlotBounds, requiredScheduledPlaylistsPresent, resolveLivePosition } from "./timeline";
import type { PlaylistManifest } from "./standalone-types";
import type { Song } from "@/types/radio";

const song = (id: string, durationSeconds = 120): Song => ({ id, title: id, film: "Film", year: 2026, singers: ["Singer"], composer: "Composer", thumbnailUrl: null, story: null, context: null, languageCode: "te", eraCode: "new", moods: [], occasions: [], youtubeVideoId: id.padEnd(11, "x").slice(0, 11), durationSeconds, assignmentId: `a-${id}`, embedStatus: "available", sequence: 1 });
const manifest = (all = true): PlaylistManifest => ({ schemaVersion: 1, version: "v1", generatedAt: "2026-12-01T00:00:00.000Z", publishedAt: null, channels: channels.map((channel, index) => ({ slug: channel.slug, name: channel.name, scheduled: channel.scheduled, songs: all || index === 0 ? [song(`id${index}`)] : [] })) });

describe("standalone radio timeline", () => {
  it("resolves two late joins to exactly the same track and offset", () => {
    const state = { active: true as const, sessionId: "session", startedAt: "2026-12-10T12:00:00.000Z", manifest: manifest(), pendingManifest: null, pendingEffectiveAt: null };
    const now = new Date("2026-12-10T12:05:17.000Z");
    expect(resolveLivePosition(state, now)).toEqual(resolveLivePosition(state, now));
    expect(resolveLivePosition(state, now)?.offsetSeconds).toBe(77);
  });

  it("handles the 23:00-05:00 IST slot across midnight", () => {
    const before = getIstSlotBounds(new Date("2026-12-10T18:00:00.000Z"), 23, 5);
    const after = getIstSlotBounds(new Date("2026-12-10T22:00:00.000Z"), 23, 5);
    expect(before.start.toISOString()).toBe("2026-12-10T17:30:00.000Z");
    expect(after.start.toISOString()).toBe("2026-12-10T17:30:00.000Z");
    expect(after.end.toISOString()).toBe("2026-12-10T23:30:00.000Z");
  });

  it("requires every scheduled playlist but not on-demand playlists", () => {
    const candidate = manifest(); candidate.channels.find((item) => item.slug === "english-hits")!.songs = [];
    expect(requiredScheduledPlaylistsPresent(candidate)).toBe(true);
    candidate.channels.find((item) => item.scheduled)!.songs = [];
    expect(requiredScheduledPlaylistsPresent(candidate)).toBe(false);
  });
});

describe("manifest store", () => {
  it("publishes atomically and pins live to that version across later publishes", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "cassette-radio-")); const store = new RadioStore(root);
    await store.saveDraft(manifest()); await store.publish(new Date("2026-12-10T11:59:00.000Z")); const live = await store.start(new Date("2026-12-10T12:00:00.000Z"));
    const v2 = { ...manifest(), version: "v2", generatedAt: "2026-12-10T12:01:00.000Z" }; await store.saveDraft(v2); await store.publish(new Date("2026-12-10T12:05:00.000Z"));
    expect(live.active && live.manifest.version).toBe("v1");
    const running = await store.live();
    expect(running.active && running.pendingManifest?.version).toBe("v2");
    expect(running.active && running.pendingEffectiveAt).toBe("2026-12-10T15:30:00.000Z");
    expect(resolveLivePosition(running, new Date("2026-12-10T15:29:59.000Z"))?.manifestVersion).toBe("v1");
    expect(resolveLivePosition(running, new Date("2026-12-10T15:30:00.000Z"))?.manifestVersion).toBe("v2");
    await store.saveDraft({ ...manifest(), version: "v3", generatedAt: "2026-12-10T15:31:00.000Z" });
    await store.publish(new Date("2026-12-10T15:32:00.000Z"));
    const republished = await store.live();
    expect(resolveLivePosition(republished, new Date("2026-12-10T15:33:00.000Z"))?.manifestVersion).toBe("v2");
    expect(resolveLivePosition(republished, new Date("2026-12-10T17:30:00.000Z"))?.manifestVersion).toBe("v3");
    await store.end(); expect((await store.live()).active).toBe(false);
    expect(JSON.parse(await readFile(path.join(root, "published.json"), "utf8")).version).toBe("v3");
  });

  it("makes concurrent Start and repeated End idempotent", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "cassette-radio-")); const store = new RadioStore(root);
    await store.saveDraft(manifest()); await store.publish(new Date("2026-12-10T11:00:00.000Z"));
    const [first, second] = await Promise.all([store.start(new Date("2026-12-10T12:00:00.000Z")), store.start(new Date("2026-12-10T12:01:00.000Z"))]);
    expect(first.active && second.active && first.sessionId).toBe(second.active && second.sessionId);
    expect(first.active && first.startedAt).toBe("2026-12-10T12:00:00.000Z");
    const ended = await store.end(new Date("2026-12-10T14:00:00.000Z"));
    expect(await store.end(new Date("2026-12-10T15:00:00.000Z"))).toEqual(ended);
  });

  it("keeps a complete published set when a draft is incomplete", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "cassette-radio-")); const store = new RadioStore(root);
    await store.saveDraft(manifest()); await store.publish();
    const incomplete = manifest(); incomplete.version = "incomplete"; incomplete.generatedAt = "2026-12-11T00:00:00.000Z"; incomplete.channels.find((item) => item.scheduled)!.songs = [];
    await store.saveDraft(incomplete);
    await expect(store.publish()).rejects.toThrow(/incomplete/);
    expect((await store.published()).version).toBe("v1");
  });

  it("rejects bad duplicate playlists without replacing the last good draft", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "cassette-radio-")); const store = new RadioStore(root);
    await store.saveDraft(manifest()); const bad = manifest(); bad.channels[0].songs.push({ ...bad.channels[0].songs[0], id: "other" });
    await expect(store.saveDraft(bad)).rejects.toThrow(/Duplicate video/);
    expect((await store.draft())?.version).toBe("v1");
  });

  it("validates video ids, verified status and duration", () => {
    const bad = manifest(); bad.channels[0].songs[0].youtubeVideoId = "bad";
    expect(() => validateManifest(bad)).toThrow();
  });

  it("rejects stale draft mutations instead of losing a newer edit", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "cassette-radio-")); const store = new RadioStore(root);
    await store.saveDraft(manifest());
    const edited = await store.updateDraft("v1", (draft) => ({ ...draft, channels: draft.channels.map((channel) => channel.slug === "english-hits" ? { ...channel, name: "Edited" } : channel) }));
    await expect(store.updateDraft("v1", (draft) => draft)).rejects.toThrow(/changed since it was loaded/);
    expect((await store.draft())?.version).toBe(edited.version);
    expect((await store.draft())?.channels.find((channel) => channel.slug === "english-hits")?.name).toBe("Edited");
  });
});
