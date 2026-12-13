import { describe, expect, it } from 'vitest';
import { buildDailySeries, isoDaysAgo } from './series';

const now = new Date('2026-03-10T12:00:00Z');
const row = (day: string, path: string, views: number) => ({ day, path, views, uniques: 1 });

describe('buildDailySeries', () => {
  it('returns rangeDays points, oldest first, ending today', () => {
    const s = buildDailySeries([], 7, now);
    expect(s).toHaveLength(7);
    expect(s[0].day).toBe('2026-03-04');
    expect(s[6].day).toBe('2026-03-10');
  });

  it('sums views across paths for the same day', () => {
    const s = buildDailySeries([row('2026-03-10', '/a', 3), row('2026-03-10', '/b', 7)], 3, now);
    expect(s.find((p) => p.day === '2026-03-10')?.views).toBe(10);
  });

  it('fills gap days with zero and scales heights to the busiest day', () => {
    const s = buildDailySeries([row('2026-03-08', '/a', 10), row('2026-03-10', '/a', 5)], 3, now);
    expect(s.map((p) => p.views)).toEqual([10, 0, 5]);
    expect(s.map((p) => p.height)).toEqual([100, 0, 50]);
  });

  it('ignores rows outside the range', () => {
    const s = buildDailySeries([row('2026-01-01', '/a', 99)], 2, now);
    expect(s.map((p) => p.views)).toEqual([0, 0]);
  });

  it('honours rangeDays of 1 and 30', () => {
    expect(buildDailySeries([], 1, now).map((p) => p.day)).toEqual(['2026-03-10']);
    expect(buildDailySeries([], 30, now)).toHaveLength(30);
  });

  it('crosses month boundaries', () => {
    expect(isoDaysAgo(10, now)).toBe('2026-02-28');
  });
});
