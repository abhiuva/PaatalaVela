import { isMoodBeta, unavailableInMoodBeta } from "@/lib/radio/beta-mode";
import { NextResponse } from "next/server";
import { channels } from "@/data/channels";
import { radioStore } from "@/lib/radio/store";

export const dynamic = "force-dynamic";

export async function GET() {
  if (isMoodBeta()) return unavailableInMoodBeta("Radio channels");
  const manifest = await radioStore.published();
  const catalogue = {
    source: "manifest" as const,
    manifestVersion: manifest.version,
    channels: manifest.channels.map((item) => {
      const base = channels.find((channel) => channel.slug === item.slug);
      return base ? { ...base, name: item.name, songs: item.songs } : {
        id: null, slug: item.slug, mode: "on_demand" as const, scheduled: false, languageCode: item.languageCode ?? "multi", name: item.name,
        teluguName: item.name, strapline: "A custom CassettePlay channel.", mood: "Personal mix", backgroundImageUrl: null,
        schedule: { startHour: 0, endHour: 0 }, palette: { from: "#171717", via: "#164e63", to: "#3f3f46", accent: "#fbbf24" }, songs: item.songs,
      };
    }),
  };

  return NextResponse.json(catalogue, {
    headers: {
      "Cache-Control": "no-store, max-age=0",
      "CDN-Cache-Control": "no-store",
      "Netlify-CDN-Cache-Control": "no-store",
    },
  });
}
