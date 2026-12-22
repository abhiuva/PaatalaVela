import { isMoodBeta, isLocalRadioPreview, isHostedRadioBeta, isRadioBetaAvailable, betaNoStore, unavailableInMoodBeta } from "@/lib/radio/beta-mode";
import { getMoodBetaQuotaStatus } from "@/lib/mood-assistant/beta-quota";
import { authorized } from "@/lib/radio/admin-auth";
import { hostedBetaRadioStore } from "@/lib/radio/hosted-beta-store";
import { requiredScheduledPlaylistsPresent } from "@/lib/radio/timeline";
import { radioStore } from "@/lib/radio/store";
import { generateManifest, validateManualSong } from "@/lib/radio/youtube-provider";
import { feedbackStore } from "@/lib/feedback/standalone-store";
export const dynamic = "force-dynamic";
const denied = () => Response.json({ error: "Unauthorized" }, { status: 401, headers: betaNoStore });
const safeFeedback = async () => (await feedbackStore.list()).map((stored) => { const row = { ...stored } as Partial<typeof stored>; delete row.submissionTokenHash; return row; });
export async function GET(request: Request) {
  if (!authorized(request)) return denied();
  if (isMoodBeta()) {
    const available=isRadioBetaAvailable();
    const store=isHostedRadioBeta()?hostedBetaRadioStore:radioStore;
    let liveRadio="off",radioReady=false,radioStorageAvailable=false;
    if(available) try {liveRadio=(await store.live()).active?"on":"off";radioReady=requiredScheduledPlaylistsPresent(await store.published());radioStorageAvailable=true;} catch {/* fail closed */}
    return Response.json({
      mode: "mood-beta",
      youtubeKeyConfigured: Boolean(process.env.YOUTUBE_API_KEY?.trim()),
      quota: await getMoodBetaQuotaStatus(),
      liveRadio,
      localRadioAvailable: isLocalRadioPreview(),
      radioAvailable: available,
      radioReady,
      radioStorageAvailable,
      channels: "off",
      feedback: "off",
    }, { headers: betaNoStore });
  }
  return Response.json({ draft: await radioStore.draft(), published: await radioStore.published(), live: await radioStore.live(), feedback: await safeFeedback() }, { headers: betaNoStore });
}
export async function POST(request: Request) {
  if (!authorized(request)) return denied();
  if (isMoodBeta()) {
    if (!isRadioBetaAvailable()) return unavailableInMoodBeta("Radio admin changes");
    const store=isHostedRadioBeta()?hostedBetaRadioStore:radioStore;
    let action: unknown;
    try { action = (await request.json()).action; } catch { return Response.json({error:"Invalid JSON"},{status:400}); }
    try {
      if (action === "start") return Response.json({live:await store.start()},{headers:betaNoStore});
      if (action === "end") return Response.json({live:await store.end()},{headers:betaNoStore});
      return unavailableInMoodBeta("Mood channel changes");
    } catch (error) { return Response.json({error:error instanceof Error ? error.message : "Operation failed"},{status:422,headers:betaNoStore}); }
  }
  let body: { action?: string; expectedVersion?: string | null; channelSlug?: string; youtubeInput?: string; displayTitle?: string; name?: string; languageCode?: string; youtubeQuery?: string; feedbackId?: string }; try { body = await request.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
  try {
    if (body.action === "refresh") return Response.json({ draft: await radioStore.updateDraft(body.expectedVersion ?? null, (draft) => generateManifest(draft)) });
    if (body.action === "addSong") return Response.json({ draft: await radioStore.updateDraft(body.expectedVersion ?? null, async (draft) => {
      const channel = draft.channels.find((item) => item.slug === body.channelSlug); if (!channel) throw new Error("Channel not found.");
      const song = await validateManualSong(body.youtubeInput ?? "", channel.slug, channel.languageCode ?? "multi", body.displayTitle);
      if (channel.songs.some((item) => item.youtubeVideoId === song.youtubeVideoId)) throw new Error("That video is already in this channel.");
      return { ...draft, channels: draft.channels.map((item) => item.slug === channel.slug ? { ...item, excludedVideoIds: (item.excludedVideoIds ?? []).filter((id) => id !== song.youtubeVideoId), songs: [...item.songs, { ...song, sequence: item.songs.length }] } : item) };
    }) });
    if (body.action === "removeSong") return Response.json({ draft: await radioStore.updateDraft(body.expectedVersion ?? null, (draft) => ({ ...draft, channels: draft.channels.map((channel) => channel.slug === body.channelSlug ? { ...channel, excludedVideoIds: [...new Set([...(channel.excludedVideoIds ?? []), body.youtubeInput ?? ""])], songs: channel.songs.filter((song) => song.youtubeVideoId !== body.youtubeInput).map((song, sequence) => ({ ...song, sequence })) } : channel) })) });
    if (body.action === "addChannel") return Response.json({ draft: await radioStore.updateDraft(body.expectedVersion ?? null, (draft) => {
      const slug = (body.channelSlug ?? "").trim(); if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error("Slug must use lowercase letters, numbers, and single hyphens.");
      if (draft.channels.some((channel) => channel.slug === slug)) throw new Error("Channel slug already exists.");
      return { ...draft, channels: [...draft.channels, { slug, name: (body.name ?? "").trim(), scheduled: false, languageCode: (body.languageCode ?? "multi").trim(), youtubeQuery: body.youtubeQuery?.trim() || null, songs: [] }] };
    }) });
    if (body.action === "deleteChannel") return Response.json({ draft: await radioStore.updateDraft(body.expectedVersion ?? null, (draft) => { const channel = draft.channels.find((item) => item.slug === body.channelSlug); if (!channel) throw new Error("Channel not found."); if (channel.scheduled) throw new Error("The six scheduled slots are protected in V1 so the 24-hour schedule remains complete."); return { ...draft, channels: draft.channels.filter((item) => item.slug !== channel.slug) }; }) });
    if (body.action === "reviewFeedback") { await feedbackStore.review(body.feedbackId ?? ""); return Response.json({ feedback: await safeFeedback() }); }
    if (body.action === "publish") return Response.json({ published: await radioStore.publish(new Date(), body.expectedVersion ?? null) });
    if (body.action === "start") return Response.json({ live: await radioStore.start() });
    if (body.action === "end") return Response.json({ live: await radioStore.end() });
    return Response.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Operation failed" }, { status: 422 }); }
}
