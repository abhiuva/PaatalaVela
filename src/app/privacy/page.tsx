import { isBetaFeedbackEnabled } from "@/lib/beta-feedback/flag";
import { BRAND } from "@/config/brand";
import { isOriginalsBeta } from "@/lib/originals/flag";
export const dynamic="force-dynamic";

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-neutral-950 px-4 py-8 text-white">
      <article className="mx-auto max-w-3xl space-y-4 rounded-lg border border-white/15 bg-white/8 p-5">
        <h1 className="text-3xl font-black">Privacy Policy</h1>
        <p>This operational template requires professional legal review before commercial launch.</p>
        <p>{BRAND.name} playback works without analytics consent. If accepted, anonymous session analytics may measure playback starts, completions, skips, player errors, sponsor impressions and sponsor clicks.</p>
        <p>Analytics does not collect names, emails, YouTube account data, precise location, full user-agent strings or permanent cross-device identifiers.</p>
        <p>Local storage stores playback preferences and analytics consent. Supabase may process catalogue, takedown, song-request and aggregate analytics data. Raw listening events are designed for 90-day retention; aggregate metrics may be retained.</p>
        <p>Pilot feedback is submitted only when you choose to send it. It may include a rating, optional comment and category plus current channel, song, page, anonymous session and deployment context. We do not ask for your name, email or phone number, and full IP addresses are not stored with feedback.</p>
        <p>The live listener count uses strictly necessary, anonymous presence while playback is active. A random browser identifier is hashed on the server, never shown publicly, and expires from the active count after 90 seconds without a playing heartbeat. No name, contact information, Auth identity, full IP address or raw user-agent string is stored.</p>
        <p>Public listener totals are aggregates only. Individual listening identities and presence rows are never returned to public visitors.</p>
        <p>You can change analytics consent from the footer at any time.</p>
        <p>When the optional beta active-playback counter is enabled, a random tab identifier is hashed by the server and used to count confirmed active playback for Listen, Watch or Live Radio. An activity lease expires after 90 seconds without renewal; expired leases are removed on the next update. Public visitors receive only aggregate counts, not identifiers or viewing history.</p>
        <p>Optional Watch beta uses the YouTube Data API to search for video metadata using the selected language and comedy style. Meal and duration are used to assemble your session; the Watch beta does not create an account or persist a viewing history. When you choose to play a session, the embedded YouTube player communicates with Google and is subject to its own data practices. See <a className="underline" href="https://policies.google.com/privacy">Google Privacy Policy</a> and <a className="underline" href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>.</p>
        {isOriginalsBeta()&&<p>Originals uses independent media hosts. On Originals you can opt into anonymous sponsor card and offer-click measurement separately; it is off by default, and your choice is saved in browser storage. An explicit RSVP saves a count of interest events, not personal details or a booking. Random event IDs are kept for limited duplicate protection (up to 2,000 recent events), and aggregate totals may be retained. Calendar reminders are downloaded to your device; email and push reminders are not sent. Sponsor links lead to external websites with their own privacy practices. No account details or YouTube data are included in Originals sponsor metrics.</p>}
        {isBetaFeedbackEnabled()&&<p>Optional beta feedback uses explicit consent and self-reported structured answers, not viewing history. Optional notes are classified on your device into an issue category; the note text is not transmitted. No account, name, email, IP address or user-agent is stored in the feedback ledger. Aggregate counts and random submission-token digests are kept in a rolling 14-day window, and older records are removed on a later successful write. Temporary rate-limiting information is held in memory only. Preview and production feedback stay separate. Answering is voluntary and is not required to use CassettePlay.</p>}
      </article>
    </main>
  );
}
