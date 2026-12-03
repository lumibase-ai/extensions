// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Panel from './component';
import { isoDaysAgo } from './series';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ok = (data: unknown) => ({ ok: true, json: async () => ({ data }) });

describe('PageviewCounterPanel fetch behaviour', () => {
  it('requests the stats endpoint for the range and renders totals', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      ok({ totalViews: 1234, totalUniques: 56, rows: [{ day: isoDaysAgo(0), path: '/', views: 1234, uniques: 56 }] }),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<Panel options={{ title: 'Visits', rangeDays: 3 }} />);

    expect(screen.getByText('Loading…')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('1,234')).toBeTruthy());
    expect(screen.getByText('56')).toBeTruthy();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`/api/v1/pageviews/stats?from=${isoDaysAgo(2)}&to=${isoDaysAgo(0)}`);
    expect(init).toEqual({ credentials: 'include' });
  });

  it('shows an error for a non-OK response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => ({ errors: [] }) }));
    render(<Panel />);
    await waitFor(() => expect(screen.getByText('Could not load pageview stats.')).toBeTruthy());
  });

  it('shows an error when the request rejects', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network')));
    render(<Panel />);
    await waitFor(() => expect(screen.getByText('Could not load pageview stats.')).toBeTruthy());
  });
});
