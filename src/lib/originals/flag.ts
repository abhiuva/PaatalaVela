import "server-only";
export function isOriginalsBeta() { return process.env.CASSETTE_ORIGINALS_BETA === "1"; }
