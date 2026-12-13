export interface StatsRow {
  day: string;
  path: string;
  views: number;
  uniques: number;
}

export interface DayPoint {
  day: string;
  views: number;
  /** Bar height as a percentage (0-100) of the busiest day in the range. */
  height: number;
}

/** YYYY-MM-DD `n` days before `now` (UTC). */
export function isoDaysAgo(n: number, now: Date = new Date()): string {
  const d = new Date(now);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

/**
 * Collapse per-path rows into one point per day for the last `rangeDays`
 * days (oldest first, ending today). Days with no rows are filled with 0.
 */
export function buildDailySeries(rows: StatsRow[], rangeDays: number, now: Date = new Date()): DayPoint[] {
  const byDay = new Map<string, number>();
  for (const r of rows) byDay.set(r.day, (byDay.get(r.day) ?? 0) + r.views);
  const days: { day: string; views: number }[] = [];
  for (let i = rangeDays - 1; i >= 0; i -= 1) {
    const day = isoDaysAgo(i, now);
    days.push({ day, views: byDay.get(day) ?? 0 });
  }
  const max = Math.max(1, ...days.map((d) => d.views));
  return days.map((d) => ({ ...d, height: Math.round((d.views / max) * 100) }));
}
