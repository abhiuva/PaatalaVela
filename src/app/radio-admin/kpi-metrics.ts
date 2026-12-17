export type FeedbackForKpis = { createdAt: string; rating: number; status: string; category: string | null };

export function summarizeFeedback(rows: FeedbackForKpis[], now = Date.now()) {
  const cutoff = now - 30 * 24 * 60 * 60 * 1000;
  const recent = rows.filter(({ createdAt, rating }) => {
    const time = Date.parse(createdAt);
    return Number.isFinite(time) && time >= cutoff && time <= now && Number.isInteger(rating) && rating >= 1 && rating <= 5;
  });
  const mean = recent.length ? recent.reduce((total, row) => total + row.rating, 0) / recent.length : null;
  return {
    count: recent.length,
    mean,
    low: recent.filter((row) => row.rating <= 2).length,
    playback: recent.filter((row) => row.category === "playback").length,
    unread: rows.filter((row) => row.status === "unread").length,
  };
}
