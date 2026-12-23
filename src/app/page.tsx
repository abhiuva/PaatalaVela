import { isOriginalsBeta } from "@/lib/originals/flag";
import { isBetaFeedbackEnabled } from "@/lib/beta-feedback/flag";
import { MomentHome } from "@/components/moments/MomentHome";
import { isMomentUi } from "@/lib/moments/flag";
import { RadioPlayer } from "@/components/RadioPlayer";
import { isWatchBeta } from "@/lib/watch/flag";
import { BRAND } from "@/config/brand";
import { isTrafficBeta } from "@/lib/presence/beta-store";
import { isMoodBeta, isRadioBetaAvailable } from "@/lib/radio/beta-mode";

export const dynamic = "force-dynamic";

export default function Home() {
  if(isMomentUi()){
    const hour=Number(new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",hour:"2-digit",hourCycle:"h23"}).format(new Date()));
    return <MomentHome hour={hour} watch={isWatchBeta()} radio={isRadioBetaAvailable()} traffic={isTrafficBeta()} originals={isOriginalsBeta()} feedback={isBetaFeedbackEnabled()}/>;
  }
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
