import { channels } from "@/data/channels";

export type ChannelProfile = {
  channelSlug: string;
  query: string;
  include: string[];
  exclude: string[];
  minDurationSeconds: number;
  maxDurationSeconds: number;
};

const terms: Record<string, Pick<ChannelProfile, "query" | "include" | "exclude">> = {
  "suprabhata-melodies": { query: "Telugu devotional song SP Balasubrahmanyam KJ Yesudas official", include: ["devotional", "bhakti", "suprabhatham", "suprabhatam", "telugu", "తెలుగు", "భక్తి", "సుప్రభాతం", "balasubrahmanyam", "బాలసుబ్రహ్మణ్యం", "yesudas", "యేసుదాస్"], exclude: ["remix", "shorts", "jukebox", "playlist", "collection", "nonstop", "non stop"] },
  "tea-shop-classics": { query: "Telugu old song Ghantasala P Susheela official video", include: ["telugu", "తెలుగు", "classic", "evergreen", "old song", "ghantasala", "ఘంటసాల", "susheela", "సుశీల", "balasubrahmanyam", "బాలసుబ్రహ్మణ్యం"], exclude: ["remix", "cover", "jukebox", "playlist", "collection", "nonstop", "non stop"] },
  "ilaiyaraaja-era": { query: "Ilaiyaraaja Telugu official song", include: ["ilaiyaraaja", "telugu"], exclude: ["cover", "remix"] },
  "prema-viraham": { query: "Telugu romantic melody official song", include: ["telugu", "love", "melody"], exclude: ["remix", "shorts"] },
  "mass-beat-centre": { query: "Telugu mass dance official video", include: ["telugu", "mass", "dance"], exclude: ["cover", "shorts"] },
  "highway-ratri": { query: "Telugu night drive official song", include: ["telugu", "melody", "official"], exclude: ["cover", "shorts"] },
  "english-hits": { query: "English pop official music video", include: ["official", "music"], exclude: ["cover", "reaction"] },
  "hindi-hits": { query: "Hindi song Arijit Singh Shreya Ghoshal official video", include: ["hindi", "hindustani", "हिंदी", "हिन्दी", "bollywood", "arijit", "अरिजीत", "shreya", "श्रेया", "sonu nigam", "सोनू निगम"], exclude: ["cover", "reaction", "remix", "jukebox", "playlist", "collection", "nonstop", "non stop"] },
};

export const channelProfiles: ChannelProfile[] = channels.map((channel) => ({
  channelSlug: channel.slug,
  ...(terms[channel.slug] ?? { query: `${channel.name} official song`, include: ["official"], exclude: ["cover"] }),
  minDurationSeconds: 90,
  maxDurationSeconds: 900,
}));

export function scoreMetadata(profile: ChannelProfile, title: string, description: string) {
  const text = `${title} ${description}`.toLowerCase();
  const normalizedTitle = title.toLowerCase();
  if (profile.exclude.some((term) => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, "u").test(normalizedTitle);
  })) return -100;
  return profile.include.reduce((score, term) => score + (text.includes(term) ? 2 : 0), 0);
}
