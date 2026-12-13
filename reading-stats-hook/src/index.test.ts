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
  const { ctx: c, warn } = ctx(entitlement, config);
  await hook.handler({ payload, ctx: c });
  return { stats: payload._readingStats as Record<string, number>, warn };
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

describe('entitlement adapter', () => {
  it('reports unavailable when the CMS has no entitlement API', async () => {
    const { ctx: c } = ctx();
    expect(await readEntitlement(c)).toEqual({ state: 'unavailable', reason: 'api-missing' });
  });

  it('treats amount 0 and amount > 0 as entitled, and null as none', async () => {
    expect(await readEntitlement(ctx({ get: () => ({ amount: 0 }) }).ctx)).toEqual({ state: 'entitled', amount: 0 });
    expect(await readEntitlement(ctx({ get: async () => ({ amount: 12.5 }) }).ctx)).toEqual({
      state: 'entitled',
      amount: 12.5,
    });
    expect(await readEntitlement(ctx({ get: () => null }).ctx)).toEqual({ state: 'none' });
  });

  it('rejects malformed records and survives a throwing API', async () => {
    expect(await readEntitlement(ctx({ get: () => ({ amount: -1 }) }).ctx)).toEqual({ state: 'none' });
    expect(await readEntitlement(ctx({ get: () => ({ amount: 'a lot' }) }).ctx)).toEqual({ state: 'none' });
    expect(await readEntitlement(ctx({ get: () => ({ amount: Number.NaN }) }).ctx)).toEqual({ state: 'none' });
    expect(await readEntitlement(ctx({ get: () => ({ amount: Number.POSITIVE_INFINITY }) }).ctx)).toEqual({
      state: 'none',
    });
    expect(await readEntitlement(ctx({ get: () => ({}) }).ctx)).toEqual({ state: 'none' });
    expect(await readEntitlement(ctx({ get: 'not a function' }).ctx)).toEqual({
      state: 'unavailable',
      reason: 'api-missing',
    });
    expect(await readEntitlement(ctx({ get: () => Promise.reject(new Error('rejected')) }).ctx)).toEqual({
      state: 'unavailable',
      reason: 'api-error',
    });
    const { ctx: c, warn } = ctx({
      get: () => {
        throw new Error('boom');
      },
    });
    const status = await readEntitlement(c);
    expect(status).toEqual({ state: 'unavailable', reason: 'api-error' });
    expect(isUnlocked(status)).toBe(false);
    expect(warn).toHaveBeenCalledOnce();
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
    const { stats } = await run({ get: () => null });
    expect(stats).toEqual({ words: 452 });
  });

  it('works against a CMS without the entitlement API', async () => {
    const { stats, warn } = await run();
    expect(stats).toEqual({ words: 452 });
    expect(warn).not.toHaveBeenCalled();
  });

  it('keeps the free feature and locks the paid one when the API throws', async () => {
    const { stats } = await run({
      get: () => {
        throw new Error('down');
      },
    });
    expect(stats).toEqual({ words: 452 });
  });

  it('unlocks reading time with an entitlement of amount 0', async () => {
    const { stats } = await run({ get: () => ({ amount: 0 }) });
    expect(stats).toEqual({ words: 452, readingMinutes: 3 });
  });

  it('unlocks reading time with an entitlement of amount > 0 and honours wordsPerMinute', async () => {
    const { stats } = await run({ get: async () => ({ amount: 5 }) }, { wordsPerMinute: 100 });
    expect(stats).toEqual({ words: 452, readingMinutes: 5 });
  });

  it('does not let a client-supplied _readingStats unlock the paid field', async () => {
    const payload: Record<string, unknown> = { body: 'one two three', _readingStats: { words: 1, readingMinutes: 99 } };
    await hook.handler({ payload, ctx: ctx({ get: () => null }).ctx });
    expect(payload._readingStats).toEqual({ words: 3 });
  });

  it('ignores non-object payloads', async () => {
    const { ctx: c } = ctx({ get: () => ({ amount: 1 }) });
    await expect(hook.handler({ payload: null as never, ctx: c })).resolves.toBeUndefined();
  });
});
