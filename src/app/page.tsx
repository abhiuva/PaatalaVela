import { RadioPlayer } from "@/components/RadioPlayer";
import { isWatchBeta } from "@/lib/watch/flag";
import { BRAND } from "@/config/brand";
import { isTrafficBeta } from "@/lib/presence/beta-store";
import { isMoodBeta, isRadioBetaAvailable } from "@/lib/radio/beta-mode";

export const dynamic = "force-dynamic";

export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        suppressHydrationWarning
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: BRAND.name,
            url: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
            publisher: {
              "@type": "Organization",
              name: BRAND.name,
            },
          }),
        }}
      />
      <RadioPlayer moodBeta={isMoodBeta()} watchBeta={isWatchBeta()} trafficBeta={isTrafficBeta()} localRadio={isRadioBetaAvailable()} />
    </>
  );
}
