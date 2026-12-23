/* Only the static offline fallback is cached. No app HTML or streamed content,
   YouTube requests, dynamic API data, credentials, analytics or admin pages. */
const CACHE = "cassetteplay-shell-v1";
const OFFLINE = "/pwa/offline.html";
const PUBLIC_ROUTES = new Set(["/", "/listen", "/watch", "/live-radio"]);

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.add(new Request(OFFLINE, { cache: "reload" }))));
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith("cassetteplay-shell-") && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  // Do not intercept requests outside this narrow public navigation allowlist.
  if (request.method !== "GET" || request.mode !== "navigate" ||
      url.origin !== self.location.origin || !PUBLIC_ROUTES.has(url.pathname)) return;
  event.respondWith(fetch(request).catch(async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(OFFLINE)) || Response.error();
  }));
});
