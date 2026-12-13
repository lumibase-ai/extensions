import type { HookContext } from '@lumibase/extension-sdk';
import { describe, expect, it, vi } from 'vitest';
import manifestJson from '../lumibase-extension.json';
import { isUnlocked, readEntitlement } from './entitlement';
import hook, { countWords, manifest } from './index';

function ctx(entitlement?: unknown, config: Record<string, unknown> = {}) {
  const warn = vi.fn();
  const c = {
    siteId: 'site_1',
    config,
    logger: { info: vi.fn(), warn },
    fetch: vi.fn() as unknown as HookContext['fetch'],
    errors: { ValidationError: Error },
    ...(entitlement === undefined ? {} : { entitlement }),
  } as HookContext;
  return { ctx: c, warn };
}

const text = Array.from({ length: 450 }, () => 'word').join(' ');

async function run(entitlement?: unknown, config: Record<string, unknown> = {}) {
  const payload: Record<string, unknown> = { title: 'Hello there', body: text, views: 7 };
  const { ctx: c } = ctx(entitlement, config);
  await hook.handler({ payload, ctx: c });
  return { stats: payload._readingStats as Record<string, number> };
}

describe('manifest', () => {
  it('keeps the source manifest in sync with lumibase-extension.json', () => {
    expect(manifest.name).toBe(manifestJson.name);
    expect(manifest.version).toBe(manifestJson.version);
    expect(manifest.type).toBe(manifestJson.type);
    expect(manifest.description).toBe(manifestJson.description);
    expect([...manifest.requiredCapabilities]).toEqual(manifestJson.capabilities);
  });

  it('is not in the official namespace and is pay-what-you-want with a free minimum', () => {
    expect(manifestJson.name.startsWith('lumibase-')).toBe(false);
    expect(manifestJson.pricing).toEqual({
      model: 'pay-what-you-want',
      currency: 'USD',
      minimumAmount: 0,
      suggestedAmount: 5,
    });
  });
});

/** Host-shaped entitlement data (`ctx.entitlement`), with overrides. */
function ent(over: Record<string, unknown> = {}) {
  return {
    v: 1,
    status: 'active',
    source: 'platform',
    scope: { siteId: 'site_1', extension: 'reading-stats' },
    tier: null,
    expiresAt: null,
    limits: {},
    unrestricted: false,
    reason: null,
    entitled: true,
    has: async () => true,
    limit: async () => 0,
    ...over,
  };
}

describe('entitlement adapter', () => {
  it('reports unavailable when the CMS has no ctx.entitlement', () => {
    expect(readEntitlement(ctx().ctx)).toEqual({ state: 'unavailable', reason: 'api-missing' });
    expect(readEntitlement({ entitlement: null })).toEqual({ state: 'unavailable', reason: 'api-missing' });
  });

  it('is entitled for active and grace, with or without a future expiry', () => {
    expect(readEntitlement(ctx(ent({ tier: 'pro' })).ctx)).toEqual({ state: 'entitled', status: 'active', tier: 'pro' });
    expect(readEntitlement(ctx(ent({ status: 'grace' })).ctx)).toMatchObject({ state: 'entitled', status: 'grace' });
    const future = new Date(Date.now() + 86_400_000).toISOString();
    expect(readEntitlement(ctx(ent({ expiresAt: future })).ctx).state).toBe('entitled');
  });

  it('is not entitled for none, expired, revoked and unavailable statuses', () => {
    for (const status of ['none', 'expired', 'revoked', 'unavailable']) {
      const r = readEntitlement(ctx(ent({ status, entitled: true, reason: 'X' })).ctx);
      expect(r).toEqual({ state: 'none', status, reason: 'X' });
      expect(isUnlocked(r)).toBe(false);
    }
  });

  it('treats an active entitlement past its expiry as not entitled', () => {
    const past = new Date(Date.now() - 1000).toISOString();
    expect(readEntitlement(ctx(ent({ expiresAt: past })).ctx)).toMatchObject({ state: 'none', status: 'expired' });
  });

  it('reads data only: a lying `entitled` flag or throwing methods change nothing', () => {
    const lying = ent({ status: 'none', entitled: true });
    expect(isUnlocked(readEntitlement(ctx(lying).ctx))).toBe(false);
    const throwing = ent({
      has: () => {
        throw new Error('boom');
      },
    });
    expect(isUnlocked(readEntitlement(ctx(throwing).ctx))).toBe(true);
  });

  it('fails closed on malformed data', () => {
    const bad: unknown[] = [
      'yes',
      42,
      true,
      {},
      { v: 2, status: 'active' },
      { v: 1 },
      { v: 1, status: 'platinum' },
      ent({ expiresAt: 'not a date' }),
      ent({ expiresAt: 5 }),
    ];
    for (const value of bad) {
      const r = readEntitlement({ entitlement: value });
      expect(r).toEqual({ state: 'unavailable', reason: 'malformed' });
      expect(isUnlocked(r)).toBe(false);
    }
  });
});

describe('hook', () => {
  it('runs before item updates', () => {
    expect(hook.on).toBe('items.update.before');
  });

  it('counts words', () => {
    expect(countWords('  a  b\nc ')).toBe(3);
    expect(countWords('   ')).toBe(0);
  });

  it('free feature works without an entitlement, paid feature stays locked', async () => {
    const { stats } = await run(ent({ status: 'none', entitled: false }));
    expect(stats).toEqual({ words: 452 });
  });

  it('works against a CMS without the entitlement API', async () => {
    const { stats } = await run();
    expect(stats).toEqual({ words: 452 });
  });

  it('keeps the free feature and locks the paid one on malformed entitlement data', async () => {
    const { stats } = await run('garbage');
    expect(stats).toEqual({ words: 452 });
  });

  it('keeps the free feature and locks the paid one for an expired entitlement', async () => {
    const { stats } = await run(ent({ status: 'expired', entitled: false }));
    expect(stats).toEqual({ words: 452 });
  });

  it('unlocks reading time with an active entitlement', async () => {
    const { stats } = await run(ent());
    expect(stats).toEqual({ words: 452, readingMinutes: 3 });
  });

  it('unlocks in the grace period and honours wordsPerMinute', async () => {
    const { stats } = await run(ent({ status: 'grace' }), { wordsPerMinute: 100 });
    expect(stats).toEqual({ words: 452, readingMinutes: 5 });
  });

  it('does not let a client-supplied _readingStats unlock the paid field', async () => {
    const payload: Record<string, unknown> = { body: 'one two three', _readingStats: { words: 1, readingMinutes: 99 } };
    await hook.handler({ payload, ctx: ctx(ent({ status: 'none', entitled: false })).ctx });
    expect(payload._readingStats).toEqual({ words: 3 });
  });

  it('ignores non-object payloads', async () => {
    const { ctx: c } = ctx(ent());
    await expect(hook.handler({ payload: null as never, ctx: c })).resolves.toBeUndefined();
  });
});
