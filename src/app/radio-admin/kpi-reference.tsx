import { summarizeFeedback, type FeedbackForKpis } from "./kpi-metrics";

const reference = [
  { title: "Business · subscription", source: "Planned · billing provider", items: [
    ["Monthly recurring revenue (MRR)", "Sum of active recurring plans at month-end, normalized to monthly amounts. Exclude taxes, one-time fees and trials."],
    ["Free-to-paid conversion", "New free signups that start a paid plan within 30 days ÷ all new free signups whose 30-day window has closed."],
    ["Monthly subscriber churn", "Starting paid subscribers whose subscription access ends in the month ÷ paid subscribers at the start of the month."],
  ] },
  { title: "Product · listening", source: "Planned · opt-in playback instrumentation", items: [
    ["Weekly engaged listeners", "Unique measured listeners with at least one 60-second listening session in the last 7 days."],
    ["First-play success", "Play attempts reaching 1 second of actual playback within 10 seconds ÷ all eligible Play attempts. Compare Mood Assistant, personal and live."],
    ["Week-one return", "First-time engaged listeners who listen again on days 7–13 ÷ first-time engaged listeners with a full observation window."],
  ] },
  { title: "Maintenance · service health", source: "Planned · health checks and operations log", items: [
    ["Live sync drift (p95)", "95th percentile of the absolute difference between the player position and server timeline, in seconds, for joined listeners."],
    ["Playlist freshness", "Scheduled channels with verified metadata refreshed in the last 30 days ÷ all scheduled channels. Review weekly."],
    ["Recovery readiness", "Date and outcome of the last successful restore of playlists, live state and feedback. An export alone doesn’t count."],
  ] },
] as const;

export function KpiReference({ feedback }: { feedback: FeedbackForKpis[] }) {
  const current = summarizeFeedback(feedback);
  const cards = [
    ["Feedback received (30 days)", String(current.count)],
    ["Average rating (30 days)", current.mean === null ? "No ratings yet" : current.mean.toFixed(1) + " / 5"],
    ["Low ratings (1–2, 30 days)", String(current.low)],
    ["Playback reports (30 days)", String(current.playback)],
    ["Unread feedback (all retained)", String(current.unread)],
  ];
  return <section aria-labelledby="kpi-heading" className="space-y-5">
    <div><h2 id="kpi-heading" className="text-2xl font-black">KPI reference</h2>
    <p className="mt-2 text-sm text-white/70">Review weekly. Start with engaged listeners and reliable first playback; add revenue and churn once billing is live.</p></div>
    <section className="rounded-lg border border-emerald-300/30 p-4">
      <h3 className="font-bold text-emerald-200">Feedback · measured from local submissions</h3>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{cards.map(([label,value]) => <div key={label} className="rounded border border-white/10 p-3"><dt className="text-xs text-white/70">{label}</dt><dd className="mt-1 text-lg font-semibold">{value}</dd></div>)}</dl>
      <p className="mt-3 text-xs text-white/60">Ratings describe people who chose to respond, not the whole listener base. Review the Feedback tab for context.</p>
    </section>
    <div className="grid gap-4 lg:grid-cols-3">{reference.map((group) => <section key={group.title} className="rounded-lg border border-white/15 p-4"><h3 className="font-bold">{group.title}</h3><p className="mt-1 text-xs text-amber-200">{group.source}</p><dl className="mt-4 space-y-3">{group.items.map(([label,detail]) => <div key={label}><dt className="text-sm font-semibold">{label}</dt><dd className="mt-1 text-sm text-white/70">{detail}</dd></div>)}</dl></section>)}</div>
    <p className="text-xs text-white/60">Planned measures are definitions, not live numbers or forecasts. Treat “not measured” differently from zero.</p>
  </section>;
}
