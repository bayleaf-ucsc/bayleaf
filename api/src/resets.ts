/**
 * Allowance resets (issue #194, part 4): the `quota_resets` ledger.
 *
 * An operator, or their agent, grants a person expiring resets with
 * `scripts/grant-resets.mjs`; a person may hold any number, including before
 * their first sign-in. Only the person redeems one, from the API dashboard
 * (`routes/resets.ts`), which empties both of their dollar meters. Redemption
 * always uses the soonest-expiring active reset, and is refused while both
 * meters are at $0 so a reset is never wasted.
 *
 * Two stores, no shared transaction: the D1 row is claimed first, in one
 * conditional UPDATE (two clicks cannot claim the same row), then the
 * account's AccountAllowance object empties its meters. If the object is
 * unavailable, or both meters were already $0, the claim is undone. A lost
 * reply from an object that did apply the reset therefore undoes the claim
 * too: the person keeps a reset they used, never loses one they did not.
 *
 * The daily cron marks unredeemed resets past their expiry; every read also
 * checks `expires_at`, so a reset stops counting the moment it expires. Rows
 * are kept as the audit log (granted, redeemed, expired) while the account
 * exists, and deleted with it (`userRetention.ts`). Resets of an email with no
 * account (never signed in) are deleted 30 days after they expire unredeemed. `reason` and `granted_by`
 * are operator-only: nothing here returns them.
 *
 * Timestamps are UTC epoch seconds, like the rest of D1.
 */
import type { Bindings } from './types';
import { resetMeters, type MeterView } from './allowances';

const ACTIVE = 'redeemed_at IS NULL AND expired_at IS NULL AND expires_at > ?';
/** The dashboard lists at most this many expiry dates; the count is exact. */
const LISTED = 20;
/** A claim blocks another redemption by the same person for this long. */
const CLAIM_GAP_S = 30;
/** Expired resets of an email with no account are deleted this long after expiry. */
const ORPHAN_RETENTION_S = 30 * 86400;

const iso = (seconds: number) => new Date(seconds * 1000).toISOString();
const seconds = (ms: number) => Math.floor(ms / 1000);

/** `/usage` summary: how many active resets, and when the soonest expires. Null when unreadable. */
export async function resetSummary(env: Bindings, email: string, now = Date.now()) {
  try {
    const row = await env.DB.prepare(`SELECT COUNT(*) AS available, MIN(expires_at) AS next
      FROM quota_resets WHERE email = ? AND ${ACTIVE}`).bind(email, seconds(now))
      .first<{ available: number; next: number | null }>();
    const available = row?.available ?? 0;
    return { available, next_expiry: available > 0 && row?.next != null ? iso(row.next) : null };
  } catch { return null; }
}

/** Active resets' expiry dates, soonest first (dashboard). Null when unreadable. */
export async function activeResetExpiries(env: Bindings, email: string, now = Date.now()) {
  try {
    const { results } = await env.DB.prepare(`SELECT expires_at FROM quota_resets WHERE email = ? AND ${ACTIVE}
      ORDER BY expires_at, granted_at, id LIMIT ?`).bind(email, seconds(now), LISTED).all<{ expires_at: number }>();
    return results.map(r => iso(r.expires_at));
  } catch { return null; }
}

export type Redemption =
  | { status: 'redeemed'; expires_at: string; meters: MeterView }
  | { status: 'none' }      // no active reset
  | { status: 'busy' }      // another redemption was claimed moments ago
  | { status: 'empty' }     // both meters already at $0; the reset is kept
  | { status: 'unavailable' } // the meters could not be emptied; the reset is kept
  | { status: 'unknown' };  // as either, but the claim could not be confirmed undone

/**
 * Undo this person's claim made at `at`, retried once. Matching on the claim
 * time is exact: CLAIM_GAP_S lets only one claim per person exist in that
 * second. Undoing a claim that never committed changes nothing and succeeds.
 * False when D1 could not confirm the undo, so the reset may be spent.
 */
async function releaseClaim(env: Bindings, email: string, at: number): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await env.DB.prepare('UPDATE quota_resets SET redeemed_at = NULL WHERE email = ? AND redeemed_at = ?').bind(email, at).run();
      return true;
    } catch { /* retry once */ }
  }
  return false;
}

/** Redeem the soonest-expiring active reset for `email`: claim it, then empty both meters. */
export async function redeemReset(env: Bindings, email: string, now = Date.now()): Promise<Redemption> {
  const at = seconds(now);
  let claimed: { id: string; expires_at: number } | null;
  try {
    // One redemption at a time per person: a claim made in the last
    // CLAIM_GAP_S seconds (in flight, or just applied) blocks another, so two
    // tabs cannot spend two resets, nor the later one before the sooner.
    claimed = await env.DB.prepare(`UPDATE quota_resets SET redeemed_at = ?
      WHERE id = (SELECT id FROM quota_resets WHERE email = ? AND ${ACTIVE} ORDER BY expires_at, granted_at, id LIMIT 1)
        AND ${ACTIVE}
        AND NOT EXISTS (SELECT 1 FROM quota_resets WHERE email = ? AND redeemed_at > ?)
      RETURNING id, expires_at`).bind(at, email, at, at, email, at - CLAIM_GAP_S).first<{ id: string; expires_at: number }>();
    if (!claimed) {
      const recent = await env.DB.prepare('SELECT 1 FROM quota_resets WHERE email = ? AND redeemed_at > ? LIMIT 1')
        .bind(email, at - CLAIM_GAP_S).first();
      return { status: recent ? 'busy' : 'none' };
    }
  } catch {
    // D1 may have committed the claim before the error reached us; undo it.
    return { status: await releaseClaim(env, email, at) ? 'unavailable' : 'unknown' };
  }
  const result = await resetMeters(env, email);
  if (result && !result.empty) return { status: 'redeemed', expires_at: iso(claimed.expires_at), meters: result.meters };
  // Undo only this claim; the daily sweep handles it if it expired meanwhile.
  // If the undo cannot be confirmed the reset may stay spent, and the
  // response says so rather than claiming it was kept.
  if (!await releaseClaim(env, email, at)) return { status: 'unknown' };
  return { status: result ? 'empty' : 'unavailable' };
}

/**
 * Daily: mark unredeemed resets past their expiry, then delete expired,
 * unredeemed resets of emails with no account (granted but never signed in)
 * once they expired more than ORPHAN_RETENTION_S ago. An account's rows stay
 * as its audit log until account retirement deletes them. Returns counts only.
 */
export async function expireQuotaResets(env: Bindings, now = Date.now()) {
  const at = seconds(now);
  const [marked, removed] = await env.DB.batch([
    env.DB.prepare(`UPDATE quota_resets SET expired_at = ?
      WHERE redeemed_at IS NULL AND expired_at IS NULL AND expires_at <= ?`).bind(at, at),
    env.DB.prepare(`DELETE FROM quota_resets
      WHERE redeemed_at IS NULL AND expired_at IS NOT NULL AND expires_at <= ?
        AND NOT EXISTS (SELECT 1 FROM users u WHERE u.email = quota_resets.email)`).bind(at - ORPHAN_RETENTION_S),
  ]);
  return { expired: marked.meta.changes ?? 0, deletedWithoutAccount: removed.meta.changes ?? 0 };
}
