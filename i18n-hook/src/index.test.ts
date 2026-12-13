import type { HookContext } from '@lumibase/extension-sdk';
import { describe, expect, it, vi } from 'vitest';
import manifestJson from '../lumibase-extension.json';
import hook, { manifest } from './index';

function ctx(config: Record<string, unknown> = {}): HookContext {
  return {
    siteId: 'site_1',
    config,
    logger: { info: vi.fn(), warn: vi.fn() },
    fetch: vi.fn() as unknown as HookContext['fetch'],
    errors: { ValidationError: Error },
  };
}

describe('i18n-hook', () => {
  it('keeps the source manifest in sync with lumibase-extension.json', () => {
    expect(manifest.version).toBe(manifestJson.version);
    expect(manifest.type).toBe(manifestJson.type);
    expect(manifest.description).toBe(manifestJson.description);
    expect([...manifest.requiredCapabilities]).toEqual(manifestJson.capabilities);
  });

  it('runs before item updates', () => {
    expect(hook.on).toBe('items.update.before');
  });

  it('tags translatable string fields and skips ids, slugs and tokens', async () => {
    const payload: Record<string, unknown> = {
      id: 'abc',
      slug: 'hello-world',
      title: 'Hello world',
      body: 'Some prose to translate.',
      status: 'published',
      kind: 'article',
      views: 3,
    };
    await hook.handler({ payload, ctx: ctx({ defaultLocale: 'vi', locales: ['vi', 'en'] }) });
    expect(payload._i18n).toMatchObject({
      defaultLocale: 'vi',
      locales: ['vi', 'en'],
      detected: ['title', 'body'],
    });
  });

  it('falls back to default config and ignores non-object payloads', async () => {
    const payload: Record<string, unknown> = { title: 'Hi there' };
    await hook.handler({ payload, ctx: ctx({ locales: 'bad' }) });
    expect(payload._i18n).toMatchObject({ defaultLocale: 'en', locales: ['en', 'vi', 'ja'] });

    await expect(
      hook.handler({ payload: null as unknown as Record<string, unknown>, ctx: ctx() }),
    ).resolves.toBeUndefined();
  });
});
