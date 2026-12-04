/**
 * Entitlement adapter.
 *
 * This module is the only place that knows how to ask "does this site hold an
 * entitlement for me?". It feature-detects the host's `ctx.entitlement`
 * (LumiBase core #664) and fails closed everywhere else.
 *
 * Why not import `entitlementOf` from `@lumibase/extension-sdk`? The helper is
 * not in the released SDK (2.3.1) yet, and this package deliberately stays on
 * the released SDK. So the adapter validates the data structurally, mirroring
 * the host's documented shape, and reads only the data fields, never calling
 * the host's methods (a method that throws cannot unlock or break anything).
 * Once a release exports `entitlementOf`, `readEntitlement` can delegate to it.
 *
 * Fail closed: an absent `ctx.entitlement` (older CMS), malformed data, a
 * non-active status, or a past `expiresAt` all leave the paid feature locked.
 * The free feature never depends on this module.
 */

/** Statuses the host can report. Only `active` and `grace` grant access. */
const STATUSES: ReadonlySet<string> = new Set(['active', 'grace', 'none', 'expired', 'revoked', 'unavailable']);

export type EntitlementStatus =
  | { state: 'entitled'; status: 'active' | 'grace'; tier: string | null }
  | { state: 'none'; status: string; reason: string | null }
  | { state: 'unavailable'; reason: 'api-missing' | 'malformed' };

/**
 * Resolve the entitlement for the current hook context. Never throws.
 * `now` is a clock override (epoch ms) for tests.
 */
export function readEntitlement(
  ctx: object,
  now: number = Date.now(),
): EntitlementStatus {
  const raw = (ctx as { entitlement?: unknown }).entitlement;
  if (raw === undefined || raw === null) return { state: 'unavailable', reason: 'api-missing' };
  if (typeof raw !== 'object') return { state: 'unavailable', reason: 'malformed' };

  const e = raw as Record<string, unknown>;
  if (e.v !== 1 || typeof e.status !== 'string' || !STATUSES.has(e.status)) {
    return { state: 'unavailable', reason: 'malformed' };
  }
  const reason = typeof e.reason === 'string' ? e.reason : null;

  if (e.status !== 'active' && e.status !== 'grace') {
    return { state: 'none', status: e.status, reason };
  }
  if (e.expiresAt !== null && e.expiresAt !== undefined) {
    const expires = typeof e.expiresAt === 'string' ? Date.parse(e.expiresAt) : Number.NaN;
    if (Number.isNaN(expires)) return { state: 'unavailable', reason: 'malformed' };
    if (expires <= now) return { state: 'none', status: 'expired', reason: 'EXPIRED' };
  }
  return { state: 'entitled', status: e.status, tier: typeof e.tier === 'string' ? e.tier : null };
}

export function isUnlocked(status: EntitlementStatus): boolean {
  return status.state === 'entitled';
}
