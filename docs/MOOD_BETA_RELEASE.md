# CasettePlay Mood Assistant beta release gate

The beta home starts at Mood Assistant. Listeners can create a playlist, press
Play, and skip tracks. It is a playlist beta, not a live station. Public
channels, Live Radio, and feedback submissions stay off in this mode.
The protected admin view reports what is available and why the radio
operations are held. Keep normal-mode drafts, live schedule and feedback
separate; do not switch them on for Netlify production until durable storage
and a restart/redeploy check are complete.

## Configuration

- Set `CASSETTE_MOOD_BETA=1` and `MOOD_BETA_SCOPE=preview` in the approved
  test deploy's server environment. For an approved production beta use
  `MOOD_BETA_SCOPE=production`. Leave the flag unset to retain the previous
  mode. Do not routinely enable it on all deploy previews.
- Server only: configure `YOUTUBE_API_KEY` (YouTube Data API, restricted to
  the intended use) and the intended beta admin secret. Do not use
  NEXT_PUBLIC or commit credentials. Use a separate YouTube quota project
  for preview and production, or do no live searches in previews. The cap
  needs to account for every other workload using that provider quota.
- Search caps default to 10 in preview and 60 in production, per Pacific
  calendar day. Override using `MOOD_BETA_DAILY_CAP` only after checking
  quota in the actual GCP project. The shared Netlify Blobs cap is the source
  of truth; a short-lived cache in a warm process is an optimization, not a
  reason to increase the cap. Local mode without Blobs intentionally cannot
  make uncapped live requests.
- Confirm the Netlify runtime provides Blobs. If quota protection is down,
  new provider searches must stop rather than go around the cap. Do not
  assume a successful build proves the hosted context is correct.

## Before any main push or traffic

1. Review the exact candidate diff against the confirmed GitHub main. Check
   lockfile integrity, keep secrets/data out of the diff, and run the full
   test suite and normal production build on it.
2. Confirm the preview URL is not auto-promoted to production. In a private
   preview, check local-safe and hosted behavior: same eligible search twice
   on a warm worker (at most one provider search); concurrent requests at
   the last quota slot (at most one gets it); another request after the cap
   shows a clear message while an existing playlist continues. Confirm no
   provider searches if quota storage is unavailable. Use a low preview cap.
3. On real Safari and Chromium, generate a playlist, manually start sound,
   verify real playback advances, hit Next, and verify the next track plays.
   On a second viewport, check narrow-screen controls and visible fallback
   messages. Use new browser sessions so existing saved queues do not hide
   failures. Stubbed playback does not count as real playback.
4. Confirm beta admin info is restricted to the authorized admin. Verify
   radio catalogue/live and feedback controls are disabled in public UI and
   their routes cannot write in beta. Verify normal-mode operations are
   unchanged when the flag is off.
5. Verify YouTube policy compliance (player use, storage/retention, privacy,
   and a reachable takedown pathway) and the actual provider quota before
   inviting listeners. Monitor generation success, quota held responses and
   first-play confirmation during a small rollout, not a broad campaign.
6. Do not enable Live Radio before checking shared schedule and published
   lineup persistence across restart/redeploy with two independent listeners.
   Feedback writes require durable storage and a verified retention policy.

References: [Netlify Blobs](https://docs.netlify.com/build/data-and-storage/netlify-blobs/);
[YouTube quotas](https://developers.google.com/youtube/data/getting-started);
[YouTube policies](https://developers.google.com/youtube/terms/developer-policies).
