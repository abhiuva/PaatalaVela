/** Permanent availability errors reported by the official YouTube iframe.
 * Error 153 is a client identification issue, not a track restriction. */
export function isPermanentEmbedError(code: number) {
  return code === 100 || code === 101 || code === 150;
}
export function radioPlaybackMessage(code: number) {
  if (code === 101 || code === 150) return "The video's owner does not permit embedded playback. CassettePlay will wait for the next scheduled track.";
  if (code === 100) return "This video was removed or made private. CassettePlay will wait for the next scheduled track.";
  if (code === 153) return "YouTube could not identify this embedded player. Try joining again in your browser.";
  return "The video could not start in this browser. Try joining again.";
}
