/**
 * Entitlement adapter.
 *
 * The published `@lumibase/extension-sdk` (2.3.1) has no runtime entitlement API
 * yet (tracked in lumibase-ai/extensions#5, depends on a CMS release). This
 * module is the only place that knows how to ask "does this site hold an
 * entitlement for me?", so the rest of the extension does not change once the
 * real API lands.
 *
 * ASSUMED SHAPE (not yet in the SDK): `ctx.entitlement.get()` resolves to the
 * site's entitlement record, or `null` when none exists. Update `EntitlementApi`
 * and `readEntitlement` when the final shape is published.
 *
 * Fail-closed fallback: when the API is absent (older CMS) or throws, the paid
 * feature stays locked; the free feature keeps working.
 */

/** What the CMS records when a buyer completes the pay-what-you-want flow. */
export interface Entitlement {
  /** Amount paid in the manifest's currency. `0` is a valid pay-what-you-want choice. */
  amount: number;
}

export interface EntitlementApi {
  get(): Promise<Entitlement | null> | Entitlement | null;
}

export type EntitlementStatus =
  | { state: 'entitled'; amount: number }
  | { state: 'none' }
  | { state: 'unavailable'; reason: 'api-missing' | 'api-error' };

interface LoggerLike {
  warn(msg: string, meta?: unknown): void;
}

/** Resolve the entitlement for the current hook context. Never throws. */
export async function readEntitlement(ctx: {
  logger: LoggerLike;
  entitlement?: unknown;
}): Promise<EntitlementStatus> {
  const api = ctx.entitlement as Partial<EntitlementApi> | undefined;
  if (!api || typeof api.get !== 'function') return { state: 'unavailable', reason: 'api-missing' };
  try {
    const record = await api.get();
    // A record with amount 0 is an entitlement (pay-what-you-want, chose zero).
    if (record && typeof record.amount === 'number' && Number.isFinite(record.amount) && record.amount >= 0) {
      return { state: 'entitled', amount: record.amount };
    }
    return { state: 'none' };
  } catch (err) {
    ctx.logger.warn('reading-stats: entitlement lookup failed; paid feature stays locked', {
      error: err instanceof Error ? err.message : String(err),
    });
    return { state: 'unavailable', reason: 'api-error' };
  }
}

export function isUnlocked(status: EntitlementStatus): boolean {
  return status.state === 'entitled';
}
