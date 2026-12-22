# CassettePlay: four user jobs and meal-break Watch beta

## Release order
1. Listen: stabilize changing a playlist and duration matching. Release and verify separately.
2. Watch: test comedy in Telugu, Hindi or English during lunch and dinner (beta-user feedback).
3. Live Radio: separately restore operator-controlled shared broadcast after persisted schedule/state and multi-browser sync QA.
4. Live Channel: planned revenue job; validate rights, distribution model and sponsorship separately. Never sell access to embedded YouTube content, hide attribution or interfere with ads.

Individual mood channels remain locked. Do not disable CASSETTE_MOOD_BETA to launch Watch or modify production flags from this branch.

## Watch scope
- Separate Watch mode from Listen, mobile-first, lunch/dinner, 15/30/45 minutes, Telugu, Hindi or English comedy sketches, stand-up or film comedy.
- Search public embeddable YouTube videos. Strict safe-search and region checks; reject blocked, unavailable, live, durationless, explicit audio-language mismatches and genre-inconsistent metadata. Metadata is an imperfect relevance signal, not a guarantee of suitability or an assertion of rights.
- Exact duration first; otherwise smallest achievable overshoot. A partial collection is explicitly labeled. Actual ads may extend time. Each session ends, never auto-loops. Playback starts only after explicit user choice, with a visible YouTube player; hidden-tab playback is paused and the next launch needs a user action.
- No new database or accounts, no raw free text, no user watch history persisted. Shared existing daily YouTube search cap and fail-closed blob reservation; each cache miss uses one search and one batched metadata lookup, cache keyed by controlled genre and language for five minutes.
- Feature gated: CASSETTE_WATCH_BETA=1 and CASSETTE_MOOD_BETA=1, correct MOOD_BETA_SCOPE, existing YOUTUBE_API_KEY configured server-side. Off by default. Do not increase the global cap just for Watch.
- No new analytics tracking in this review build. Pilot metrics to establish: sessions created, duration fulfillment, confirmed starts, returns, completion and skips; implement consent-aware aggregate telemetry before claiming adoption.

## Acceptance gates
- Music regression tests and independent preview-to-production playback QA.
- Watch unit/API tests, local mobile viewport browser fixture, and actual YouTube query metadata check.
- Netlify preview with the feature flag only in the intended context; verify actual embeds, iPhone Safari playback, quota exhaustion, no live radio/channel changes. Do not expose Watch publicly until these gates and final release decision.
- Validate YouTube branding and policies; no background, ads modification, paywall or unauthorized downloads. Official references: https://developers.google.com/youtube/terms/developer-policies and https://developers.google.com/youtube/terms/branding-guidelines.

Local mocked browser verification: start the built app on loopback port 3037 with CASSETTE_MOOD_BETA=1 and CASSETTE_WATCH_BETA=1, then run node scripts/verify-watch-browser.mjs. The fixture blocks external network requests.

## Local radio and traffic preview
CASSETTE_TRAFFIC_BETA=1 optionally displays a real aggregate of confirmed visible playback sessions, using hashed tab IDs and 90-second leases in a separate strong-consistency Blob store. No invented listener counts. This is approximate active playback, not unique users or page visits. It defaults off; test contention, rate limiting and abuse resistance before public rollout.

CASSETTE_LOCAL_RADIO_PREVIEW=1 requires Mood beta, preview scope, a local radio data directory and a non-Netlify runtime. It exposes only the scheduled station and authenticated Start/End. Existing independent channel, publish, editing and feedback endpoints remain locked. The local manifest is separate from the original. Do not use this flag to launch live radio publicly: the existing radio store needs a durable shared atomic record for published manifests and broadcast transitions, and preview-grade real playback/sync QA. The player requires the listener to choose Join; individual ads, buffering and client restrictions mean exact playback synchronization is not guaranteed.

## Hosted radio release
CASSETTE_HOSTED_RADIO_BETA=1 enables the separate strongly consistent Netlify Blob broadcast record in the selected MOOD_BETA_SCOPE. The bundled seed contains only 23 cue-reviewed public video IDs and metadata from six time slots; 33 explicit embedding-restricted IDs were excluded after official player cue checks. It is not a guarantee of future playability or rights. Review/revalidate metadata and refill the seed weekly or monthly; playlist changes are not exposed in beta admin. Start/End are authenticated compare-and-set operations. The record defaults to off until an operator starts it. A storage outage returns unavailable rather than starting a local fallback. Production and preview scopes remain distinct.
