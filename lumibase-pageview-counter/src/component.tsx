import { useEffect, useMemo, useState, type CSSProperties } from 'react';

interface PanelProps {
  options?: Record<string, any>;
}

interface StatsRow {
  day: string;
  path: string;
  views: number;
  uniques: number;
}
interface StatsResponse {
  data?: { totalViews: number; totalUniques: number; rows: StatsRow[] };
  errors?: unknown;
}

const fontStack =
  "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

const styles: Record<string, CSSProperties> = {
  card: {
    fontFamily: fontStack,
    boxSizing: 'border-box',
    width: '100%',
    maxWidth: 520,
    background: '#ffffff',
    border: '1px solid #ecedf1',
    borderRadius: 16,
    boxShadow: '0 1px 2px rgba(16,24,40,0.04), 0 8px 24px rgba(16,24,40,0.06)',
    padding: 24,
    color: '#0f172a',
  },
  header: { marginBottom: 20 },
  title: { margin: 0, fontSize: 17, fontWeight: 600, letterSpacing: '-0.01em' },
  statRow: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, 1fr)',
    gap: 12,
    marginBottom: 22,
  },
  tile: {
    background: '#f8fafc',
    border: '1px solid #eef1f5',
    borderRadius: 12,
    padding: 14,
  },
  tileLabel: { margin: 0, fontSize: 12, fontWeight: 500, color: '#64748b' },
  tileValue: {
    margin: '6px 0 2px',
    fontSize: 22,
    fontWeight: 700,
    letterSpacing: '-0.02em',
    lineHeight: 1.1,
  },
  chart: {
    display: 'flex',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 8,
    height: 120,
    padding: '4px 2px 0',
    borderBottom: '1px solid #eef1f5',
  },
  barColumn: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'flex-end',
    height: '100%',
  },
  labelRow: { display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 8 },
  dayLabel: { flex: 1, textAlign: 'center', fontSize: 11, color: '#94a3b8', fontWeight: 500 },
  muted: { color: '#94a3b8', fontSize: 13, margin: 0 },
};

function bar(height: number): CSSProperties {
  return {
    width: '100%',
    maxWidth: 28,
    height: `${height}%`,
    minHeight: 4,
    borderRadius: '6px 6px 2px 2px',
    background: 'linear-gradient(180deg, #6366f1 0%, #818cf8 100%)',
    transition: 'height 240ms ease',
  };
}

/** YYYY-MM-DD `n` days ago (UTC). */
function isoDaysAgo(n: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

export default function PageviewCounterPanel({ options }: PanelProps) {
  const title = (options?.title as string) || 'Pageviews';
  const rangeDays = Math.max(1, Number(options?.rangeDays) || 7);

  const [stats, setStats] = useState<StatsResponse['data'] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const range = useMemo(
    () => ({ from: isoDaysAgo(rangeDays - 1), to: isoDaysAgo(0) }),
    [rangeDays],
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const url = `/api/v1/pageviews/stats?from=${range.from}&to=${range.to}`;
    fetch(url, { credentials: 'include' })
      .then(async (res) => {
        const body = (await res.json()) as StatsResponse;
        if (cancelled) return;
        if (!res.ok || !body.data) {
          setError('Could not load pageview stats.');
        } else {
          setStats(body.data);
        }
      })
      .catch(() => !cancelled && setError('Could not load pageview stats.'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [range.from, range.to]);

  // Aggregate rows into a per-day view total for the trend chart.
  const perDay = useMemo(() => {
    const byDay = new Map<string, number>();
    for (const r of stats?.rows ?? []) {
      byDay.set(r.day, (byDay.get(r.day) ?? 0) + r.views);
    }
    const days: { day: string; views: number }[] = [];
    for (let i = rangeDays - 1; i >= 0; i -= 1) {
      const day = isoDaysAgo(i);
      days.push({ day, views: byDay.get(day) ?? 0 });
    }
    const max = Math.max(1, ...days.map((d) => d.views));
    return days.map((d) => ({ ...d, height: Math.round((d.views / max) * 100) }));
  }, [stats, rangeDays]);

  return (
    <div style={styles.card}>
      <div style={styles.header}>
        <h3 style={styles.title}>{title}</h3>
      </div>

      {loading && <p style={styles.muted}>Loading…</p>}
      {error && !loading && <p style={styles.muted}>{error}</p>}

      {!loading && !error && stats && (
        <>
          <div style={styles.statRow}>
            <div style={styles.tile}>
              <p style={styles.tileLabel}>Pageviews</p>
              <p style={styles.tileValue}>{stats.totalViews.toLocaleString()}</p>
            </div>
            <div style={styles.tile}>
              <p style={styles.tileLabel}>Unique visitors</p>
              <p style={styles.tileValue}>{stats.totalUniques.toLocaleString()}</p>
            </div>
          </div>

          <div style={styles.chart}>
            {perDay.map((point) => (
              <div
                key={point.day}
                style={styles.barColumn}
                title={`${point.day}: ${point.views.toLocaleString()} views`}
              >
                <div style={bar(point.height)} />
              </div>
            ))}
          </div>
          <div style={styles.labelRow}>
            {perDay.map((point) => (
              <span key={point.day} style={styles.dayLabel}>
                {point.day.slice(5)}
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
