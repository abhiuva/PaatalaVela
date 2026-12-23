# CassettePlay Originals commercial pilot

This is a separately gated, **empty-by-default** product slice. It does not put
advertising, sponsorship or a paywall on YouTube content, search results, playback
or Live Radio. Only independently owned / properly licensed and separately hosted
programming is eligible. This does not itself confer rights or establish market demand.

## Local review and deployment configuration

- `CASSETTE_ORIGINALS_BETA=1` enables `/originals`, `/admin/originals` and the related API routes.
- `CASSETTE_ORIGINALS_SCOPE=preview` for local/site preview; `production` only after explicit production approval.
  Separate Netlify Blob stores: `cassette-originals-v1-preview` and `cassette-originals-v1-production`.
  Missing/invalid scope or unavailable storage fails closed. No filesystem or Supabase fallback.
- `CASSETTE_ORIGINAL_MEDIA_HOSTS` is a comma-separated list of exact HTTPS hostnames
  serving rights-cleared **direct media URLs**. No YouTube or Google video hosts.
  Without it, schedule-only shows can be published, but no media or sponsorship is presented.
  Do not approve third-party hosts without verifying the rights and media delivery.
- Existing `RADIO_ADMIN_SECRET` is verified server-side for every admin read/write.
  It stays only in the unlocked page memory until lock/reload. Do not expose it in
  public environment variables, source, logs or screenshots.

## Owner workflow

1. Confirm creator contract and rights for live show and commercial sponsorship;
   separately confirm replay rights where applicable. Log only a private evidence
   reference, not the agreement or private personal data.
2. Open `/admin/originals`, unlock with existing radio secret and create a draft.
   Supply title, host, description, start/end date and time (device-local; stored UTC).
   Public schedule displays IST.
3. Mark rights checked and publish only when signed rights are verified. Supply approved
   direct HTTPS live/replay media URLs, from the approved host list. Replay appears
   only after the show ends and separately documented replay rights are checked.
   Published schedule-only shows support anonymous RSVP and a local calendar reminder.
4. Add a sponsor record in prospect status; move to pilot/active only with real
   commercial approval. Record monthly contracted INR and renewal date, placement
   dates, sponsor name/ad copy and HTTPS landing URL (no scripts or tracking pixels).
   The labelled text ad board only becomes visible when the associated published,
   rights-cleared show actually has approved media in its live or replay window,
   the contract status is eligible and its placement date window is open. Unpublishing,
   ending sponsorship or expiry hides it. If the player errors, cards hide.
5. Opt-in card views (half the card visible for one second), CTA clicks and explicit
   RSVP interest events are first-party event counters, not people, verified reach,
   payments, purchases or a promise of bookings. Unconsented sponsor views/clicks
   are not posted. The admin may record verified enquiry/redemption totals manually
   with a private supporting evidence reference. Preview scope is labelled test data;
   never use it in commercial reporting. The dashboard displays unknown outcomes as
   not recorded, not zero. Aggregate counters persist in a scoped Blob with CAS
   writes and a bounded recent-ID dedup window. Rate limits are best-effort per
   runtime; fraud-resistant attribution/billing is a later release gate.
6. A calendar file requests a local 15-minute notification; no email/push, no actual
   reservation, no personal data. Neither automatic streams nor real sponsorships
   are seeded. No payment collection, invoices, creator payout, sponsor-specific
   login, third-party ad network or licensed catalogue is implemented.

## Review gates

- Actual platform/copyright clearances, creator contracts and sponsor agreements.
- Independently hosted livestream pipeline (browser support, including Safari HLS,
  and stream health must be tested with real authorised media).
- Browser/mobile accessibility and playback certification, privacy/legal review,
  durable production configuration, consent/fraud controls and advertiser evidence
  reconciliation before claiming reach or running impression-based billing.
- No production release until the owner approves the tested combined candidate.
