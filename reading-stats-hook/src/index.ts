import { defineHook } from '@lumibase/extension-sdk';
import { isUnlocked, readEntitlement } from './entitlement';

/**
 * Reading Stats — a sample third-party-style extension (not in the `lumibase-*`
 * namespace) that exercises manifest pricing metadata and entitlement checks.
 *
 * Free:  every save records a word count in `_readingStats.words`.
 * Paid:  with an entitlement it also records `readingMinutes`.
 *
 * The price is pay-what-you-want with a minimum of 0, so the host grants an
 * active entitlement for amount 0 as well as for amount > 0 (see
 * `lumibase-extension.json`). Access is read from `ctx.entitlement` through
 * `src/entitlement.ts`, which fails closed on hosts without the API.
 */

export const manifest = {
  name: 'reading-stats',
  version: '0.1.0',
  type: 'hook',
  description:
    'Adds word counts to items on save; reading time unlocks with a pay-what-you-want entitlement (sample).',
  requiredCapabilities: ['items:read'],
  compatibleWith: '^0.6.0',
} as const;

const DEFAULT_WPM = 200;

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed === '' ? 0 : trimmed.split(/\s+/).length;
}

function wordsPerMinute(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : DEFAULT_WPM;
}

export default defineHook<Record<string, unknown>>({
  on: 'items.update.before',
  handler: async ({ payload, ctx }) => {
    if (payload == null || typeof payload !== 'object') return;

    let words = 0;
    for (const value of Object.values(payload)) {
      if (typeof value === 'string') words += countWords(value);
    }

    const stats: { words: number; readingMinutes?: number } = { words };

    const status = readEntitlement(ctx);
    if (isUnlocked(status)) {
      stats.readingMinutes = Math.max(1, Math.ceil(words / wordsPerMinute(ctx.config.wordsPerMinute)));
    }

    (payload as Record<string, unknown>)._readingStats = stats;
  },
});
