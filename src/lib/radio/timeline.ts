import { channels } from "@/data/channels";
import { getIndiaHour, isHourInRange } from "@/lib/schedule";
import type { LivePosition, LiveState, PlaylistManifest } from "./standalone-types";

const IST_OFFSET_MS = 330 * 60 * 1000;

export function getIstSlotBounds(now: Date, startHour: number, endHour: number) {
  const shifted = new Date(now.getTime() + IST_OFFSET_MS);
  const y = shifted.getUTCFullYear(), m = shifted.getUTCMonth(), d = shifted.getUTCDate();
  let start = Date.UTC(y, m, d, startHour) - IST_OFFSET_MS;
  if (startHour > endHour && getIndiaHour(now) < endHour) start -= 24 * 60 * 60 * 1000;
  let end = Date.UTC(y, m, d, endHour) - IST_OFFSET_MS;
  if (end <= start) end += 24 * 60 * 60 * 1000;
  return { start: new Date(start), end: new Date(end) };
}

export function requiredScheduledPlaylistsPresent(manifest: PlaylistManifest) {
  return channels.filter((channel) => channel.scheduled).every((channel) => manifest.channels.find((item) => item.slug === channel.slug)?.songs.length);
}

export function nextIstScheduleBoundary(now: Date) {
  const shifted = new Date(now.getTime() + IST_OFFSET_MS);
  const day = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate());
  const boundaries = [...new Set(channels.filter((channel) => channel.scheduled).flatMap((channel) => [channel.schedule.startHour, channel.schedule.endHour]))]
    .flatMap((hour) => [day + hour * 3600_000 - IST_OFFSET_MS, day + (hour + 24) * 3600_000 - IST_OFFSET_MS])
    .filter((value) => value > now.getTime())
    .sort((a, b) => a - b);
  return new Date(boundaries[0]);
}

export function resolveLivePosition(state: LiveState, now: Date): LivePosition | null {
  if (!state.active || now.getTime() < Date.parse(state.startedAt)) return null;
  const manifest = state.pendingManifest && state.pendingEffectiveAt && now.getTime() >= Date.parse(state.pendingEffectiveAt)
    ? state.pendingManifest
    : state.manifest;
  const hour = getIndiaHour(now);
  const configured = channels.find((channel) => channel.scheduled && isHourInRange(hour, channel.schedule));
  if (!configured) return null;
  const playlist = manifest.channels.find((channel) => channel.slug === configured.slug);
  if (!playlist?.songs.length) return null;
  const bounds = getIstSlotBounds(now, configured.schedule.startHour, configured.schedule.endHour);
  const anchor = Math.max(bounds.start.getTime(), Date.parse(state.startedAt));
  const elapsed = Math.max(0, Math.floor((now.getTime() - anchor) / 1000));
  const total = playlist.songs.reduce((sum, song) => sum + (song.durationSeconds ?? 0), 0);
  if (!total) return null;
  let cursor = elapsed % total;
  for (const song of playlist.songs) {
    const duration = song.durationSeconds ?? 0;
    if (cursor < duration) {
      const trackBoundaryMs = Math.max(0, (duration - cursor) * 1000);
      const slotBoundaryMs = Math.max(0, bounds.end.getTime() - now.getTime());
      return { active: true, sessionId: state.sessionId, manifestVersion: manifest.version, serverTime: now.toISOString(), channelSlug: configured.slug, song, offsetSeconds: cursor, resyncAfterMs: Math.max(100, Math.min(2000, trackBoundaryMs, slotBoundaryMs)) };
    }
    cursor -= duration;
  }
  return null;
}
