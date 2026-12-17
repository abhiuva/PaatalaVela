import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MoodAssistant } from "@/components/MoodAssistant";

const response = {
  ok: true,
  generationId: "40000000-0000-4000-8000-000000000001",
  intent: { moods: ["peaceful"], occasions: ["rain"], languages: ["te"], regions: [], durationMinutes: 45, songCount: null, eras: [], singers: [], composers: [], energy: "low", valence: "positive", exclusions: [], clarificationRequired: false, clarificationQuestion: null },
  assistantResponse: "I found 1 verified Telugu match.",
  playlist: [{ song: { id: "youtube-song-0123456789abcdef01234567", title: "Verified song", film: "Film", year: 2020, singers: ["Singer"], composer: "Composer", thumbnailUrl: null, story: null, context: null, languageCode: "te", eraCode: "2020s", moods: ["peaceful"], occasions: ["rain"], youtubeVideoId: "abcdefghijk", durationSeconds: 180, assignmentId: "youtube-assignment-0123456789abcdef01234567", channelId: null, active: true, embedStatus: "available" }, reason: "Matched Telugu + rain + peaceful." }],
  playlistDurationSeconds: 180,
  clarificationRequired: false,
  clarificationQuestion: null,
  providerMode: "fallback",
  candidateSource: { requested: "youtube", used: "youtube", fallback: false },
  timings: { interpretationMs: 1, catalogueMs: 1, rankingMs: 1, totalMs: 3 },
};

describe("MoodAssistant", () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(response), { status: 200, headers: { "content-type": "application/json" } })));
  });

  it("renders controls, preserves input while loading and activates a verified preview", async () => {
    const onActivate = vi.fn();
    render(<MoodAssistant active={false} currentQueueIds={[]} playedSongIds={[]} onActivate={onActivate} />);
    fireEvent.click(screen.getByRole("button", { name: /Mood Assistant/i }));
    const input = screen.getByLabelText("What fits this moment?");
    fireEvent.change(input, { target: { value: "Telugu rain melodies" } });
    fireEvent.click(screen.getByRole("button", { name: "Create playlist" }));
    expect((input as HTMLTextAreaElement).value).toBe("Telugu rain melodies");
    await screen.findByText("Verified song");
    expect(screen.getByText(/deterministic matching/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(onActivate).toHaveBeenCalledWith([response.playlist[0].song], response.generationId);
    fireEvent.click(screen.getByRole("button", { name: "Regenerate" }));
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    const repeatBody = JSON.parse(String(vi.mocked(fetch).mock.calls[1][1]?.body));
    expect(repeatBody.currentQueueIds).toEqual([]);
    expect(repeatBody.currentQueueVideoIds).toEqual([response.playlist[0].song.youtubeVideoId]);
  });
  it("opens the beta by default and preserves the query and live queue at the daily cap", async () => {
    const onActivate = vi.fn();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      ...response, playlist: [], playlistDurationSeconds: 0,
      assistantResponse: "New playlist searches have reached today’s beta limit.",
      candidateSource: { requested: "youtube", used: "none", fallback: true, reason: "daily-cap" },
    }), { status: 200 })));
    render(<MoodAssistant beta active currentQueueIds={[]} playedSongIds={[]} onActivate={onActivate} />);
    const input = screen.getByLabelText("What fits this moment?");
    fireEvent.change(input, { target: { value: "Telugu driving" } });
    fireEvent.click(screen.getByRole("button", { name: "Refine playlist" }));
    await screen.findByText(/reached today’s beta limit/);
    expect(screen.getByText(/current playlist hasn’t changed/)).toBeTruthy();
    expect((input as HTMLTextAreaElement).value).toBe("Telugu driving");
    expect(screen.queryByRole("button", { name: "Play update" })).toBeNull();
    expect(onActivate).not.toHaveBeenCalled();
  });

});
