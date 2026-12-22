type DurationPath<T> = { candidate: T | null; previous: DurationPath<T> | null; count: number };

/** Find the closest reachable total at or above the target. Only retain partial
 * totals below the target, so memory is bounded by the maximum requested minutes.
 * At equal partial totals, fewer tracks leaves more room under the playlist cap.
 * Candidates are visited in relevance order; ties retain the earlier solution. */
export function selectDurationCandidates<T>(ranked: readonly T[], target: number, maxCount: number, seconds: (candidate: T) => number): T[] {
  if (!Number.isSafeInteger(target) || target <= 0 || target > 14_400 || maxCount <= 0) return [];
  const partial: (DurationPath<T> | undefined)[] = new Array(target);
  partial[0] = { candidate: null, previous: null, count: 0 };
  let bestAbove: { total: number; path: DurationPath<T> } | undefined;
  let bestBelow = 0;
  for (const candidate of ranked) {
    const duration = seconds(candidate);
    if (!Number.isSafeInteger(duration) || duration <= 0) continue;
    // Descending traversal means each candidate can be included only once.
    for (let subtotal = target - 1; subtotal >= 0; subtotal--) {
      const previous = partial[subtotal];
      if (!previous || previous.count >= maxCount) continue;
      const total = subtotal + duration;
      const count = previous.count + 1;
      if (total >= target) {
        if (!bestAbove || total < bestAbove.total) bestAbove = { total, path: { candidate, previous, count } };
      } else if (!partial[total] || count < partial[total]!.count) {
        partial[total] = { candidate, previous, count };
        bestBelow = Math.max(bestBelow, total);
      }
    }
    if (bestAbove?.total === target) break;
  }
  const selected: T[] = [];
  for (let path: DurationPath<T> | null | undefined = bestAbove?.path ?? partial[bestBelow]; path?.candidate; path = path.previous) {
    selected.push(path.candidate);
  }
  return selected.reverse();
}
