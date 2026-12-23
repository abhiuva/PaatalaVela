import { BRAND } from "@/config/brand";
import { isOriginalsBeta } from "@/lib/originals/flag";
export const dynamic="force-dynamic";

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-neutral-950 px-4 py-8 text-white">
      <article className="mx-auto max-w-3xl space-y-4 rounded-lg border border-white/15 bg-white/8 p-5">
        <h1 className="text-3xl font-black">Terms</h1>
        <p>This operational template requires professional legal review before commercial launch.</p>
        <p>Do not attempt to download embedded content, abuse public forms, scrape or attack admin systems, submit false takedown claims, or interfere with the YouTube player.</p>
        <p>{BRAND.name} uses embedded YouTube playback subject to YouTube’s controls, availability and terms.</p>
        {isOriginalsBeta()&&<p>Originals programming is independently hosted and must have documented rights. Show schedules and media access may change. An RSVP expresses interest only and does not reserve a seat or promise a reminder. Sponsored placements are labelled and separate from YouTube playback; clicking a sponsor link leaves CassettePlay. Sponsor products, availability, purchase terms and redemptions are governed by that sponsor, not guaranteed by CassettePlay.</p>}
      </article>
    </main>
  );
}
