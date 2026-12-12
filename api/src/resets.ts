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
 * Two stores, no shared transaction, so each redemption has a durable
 * identity: a claim id. The D1 row is claimed first, in one conditional UPDATE
 * that stamps the claim id (two clicks cannot claim the same row), then the
 * account's AccountAllowance object empties its meters under a receipt with
 * the same id, which applies at most once. The row is marked applied once the
 * object confirms. If the object refuses (both meters were already $0) or
 * could not have been reached, the claim is released by its id, never by
 * time, so one request's undo cannot release another's claim. If the outcome
 * is unknown (a lost reply, a Worker stopped mid-way), the object is asked to
 * void the receipt: it answers whether the reset applied, and a void is
 * final, so a reset still on its way can never apply after its claim was
 * released. Claims left unsettled are reconciled the same way, for the person
 * at their next redemption and for everyone daily (`reconcileResetClaims`).
 * The person keeps a reset they did not use, and never keeps one they did.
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
import { resetMeters, voidReset, type MeterView } from './allowances';

const ACTIVE = 'redeemed_at IS NULL AND expired_at IS NULL AND expires_at > ?';
/** The dashboard lists at most this many expiry dates; the count is exact. */
const LISTED = 20;
/** A claim blocks another redemption by the same person for this long. */
const CLAIM_GAP_S = 30;
/** A person's claims that block another redemption: recent, or not yet confirmed applied (until reconciled). */
const BLOCKING = '(redeemed_at > ? OR (redeemed_at IS NOT NULL AND applied_at IS NULL))';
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
  | { status: 'unknown' };  // not yet known whether it applied; reconciliation settles it either way

/** An unsettled claim older than this is reconciled; younger ones may still be in flight. */
const RECONCILE_AFTER_S = 60;
const RECONCILE_BATCH = 50;
/** At most this many batches per pass, so the daily cron stays bounded. */
const RECONCILE_BATCHES = 10;
/**
 * Meter objects keep a reset receipt 35 days (`RECEIPT_KEEP_MS`). An older
 * unsettled claim is treated as applied rather than voided: once its receipt
 * may be gone, a void could not tell, and a reset its meters applied must stay spent.
 */
const RECEIPT_TRUSTED_S = 30 * 86400;

/**
 * Release one claim by its id, retried once. Only an unapplied claim is
 * released. False when D1 could not confirm it, which leaves the claim for
 * reconciliation.
 */
async function releaseClaim(env: Bindings, claimId: string): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await env.DB.prepare('UPDATE quota_resets SET redeemed_at = NULL, claim_id = NULL WHERE claim_id = ? AND applied_at IS NULL')
        .bind(claimId).run();
      return true;
    } catch { /* retry once */ }
  }
  return false;
}

/** Record that a claim's reset reached the meters. Best effort: reconciliation repeats it. */
async function markApplied(env: Bindings, claimId: string, at: number) {
  try { await env.DB.prepare('UPDATE quota_resets SET applied_at = ? WHERE claim_id = ? AND applied_at IS NULL').bind(at, claimId).run(); }
  catch { /* reconciled later */ }
}

/** The account generation the meters belong to (absent before sign-up created a row). */
async function generationOf(env: Bindings, email: string): Promise<string | undefined> {
  const row = await env.DB.prepare('SELECT account_generation FROM user_keys WHERE email = ?').bind(email)
    .first<{ account_generation: string | null }>();
  return row?.account_generation || undefined;
}

/**
 * Settle an interrupted claim from the meters' answer: applied stays spent,
 * voided is released. Null when the meters could not answer (left for the next pass).
 */
async function settleClaim(env: Bindings, email: string, claimId: string, at: number, generation: string | undefined, now: number) {
  if (seconds(now) - at > RECEIPT_TRUSTED_S) { await markApplied(env, claimId, at); return { status: 'applied' as const }; }
  const outcome = await voidReset(env, email, generation, claimId);
  if (outcome?.status === 'applied') { await markApplied(env, claimId, at); return outcome; }
  if (outcome?.status === 'voided' || outcome?.status === 'empty') return await releaseClaim(env, claimId) ? outcome : null;
  return null;
}

/** Redeem the soonest-expiring active reset for `email`: claim it, then empty both meters. */
export async function redeemReset(env: Bindings, email: string, now = Date.now()): Promise<Redemption> {
  const at = seconds(now), claimId = crypto.randomUUID();
  let claimed: { id: string; expires_at: number } | null, generation: string | undefined;
  try {
    generation = await generationOf(env, email);
    // Settle this person's own interrupted claims first, so a reset left
    // unsettled by an earlier failure is back before choosing one.
    await reconcileResetClaims(env, now, email);
    // One redemption at a time per person: a claim made in the last
    // CLAIM_GAP_S seconds (in flight, or just applied), or any claim not yet
    // confirmed applied, blocks another, so two tabs cannot spend two resets,
    // nor the later one before the sooner.
    claimed = await env.DB.prepare(`UPDATE quota_resets SET redeemed_at = ?, claim_id = ?
      WHERE id = (SELECT id FROM quota_resets WHERE email = ? AND ${ACTIVE} ORDER BY expires_at, granted_at, id LIMIT 1)
        AND ${ACTIVE}
        AND NOT EXISTS (SELECT 1 FROM quota_resets WHERE email = ? AND ${BLOCKING})
      RETURNING id, expires_at`).bind(at, claimId, email, at, at, email, at - CLAIM_GAP_S).first<{ id: string; expires_at: number }>();
    if (!claimed) {
      const recent = await env.DB.prepare(`SELECT 1 FROM quota_resets WHERE email = ? AND ${BLOCKING} LIMIT 1`)
        .bind(email, at - CLAIM_GAP_S).first();
      return { status: recent ? 'busy' : 'none' };
    }
  } catch {
    // D1 may have committed the claim before the error reached us; release
    // it by its id. Nothing was sent to the meters, so nothing applied.
    return { status: await releaseClaim(env, claimId) ? 'unavailable' : 'unknown' };
  }
  const result = await resetMeters(env, email, generation, claimId);
  if (result?.status === 'applied') {
    await markApplied(env, claimId, at);
    return { status: 'redeemed', expires_at: iso(claimed.expires_at), meters: result.meters };
  }
  if (result) {
    // Refused or never sent: the receipt can no longer apply, so release
    // this claim. If D1 cannot confirm, reconciliation releases it later.
    if (!await releaseClaim(env, claimId)) return { status: 'unknown' };
    return { status: result.status === 'empty' ? 'empty' : 'unavailable' };
  }
  // A lost reply: ask the meters to settle the receipt either way.
  const settled = await settleClaim(env, email, claimId, at, generation, now);
  if (settled && 'meters' in settled) return { status: 'redeemed', expires_at: iso(claimed.expires_at), meters: settled.meters };
  return { status: settled ? 'unavailable' : 'unknown' };
}

/**
 * Settle claims older than RECONCILE_AFTER_S that were never marked applied
 * (a Worker stopped between the claim and the meters, or a lost reply):
 * applied ones are marked, the rest are voided at the meters and released.
 * Daily for everyone, and for one person (`email`) before they redeem.
 * Returns counts only.
 */
export async function reconcileResetClaims(env: Bindings, now = Date.now(), email?: string) {
  const report = { applied: 0, released: 0, pending: 0 };
  // Settled claims leave the query, so each batch starts past the ones that stayed pending.
  for (let batch = 0; batch < RECONCILE_BATCHES; batch++) {
    const { results } = await env.DB.prepare(`SELECT email, claim_id, redeemed_at FROM quota_resets
      WHERE redeemed_at IS NOT NULL AND applied_at IS NULL AND redeemed_at <= ? ${email ? 'AND email = ?' : ''}
      ORDER BY redeemed_at, id LIMIT ? OFFSET ?`).bind(...[seconds(now) - RECONCILE_AFTER_S, ...(email ? [email] : []), RECONCILE_BATCH, report.pending])
      .all<{ email: string; claim_id: string | null; redeemed_at: number }>();
    for (const row of results) {
      // A claim without an id was made by a Worker from before claim ids, which
      // finished or undid every redemption within its request.
      if (!row.claim_id) {
        await env.DB.prepare('UPDATE quota_resets SET applied_at = redeemed_at WHERE email = ? AND redeemed_at = ? AND claim_id IS NULL AND applied_at IS NULL')
          .bind(row.email, row.redeemed_at).run();
        report.applied++;
        continue;
      }
      const settled = await settleClaim(env, row.email, row.claim_id, row.redeemed_at, await generationOf(env, row.email), now);
      if (!settled) report.pending++;
      else if (settled.status === 'applied') report.applied++;
      else report.released++;
    }
    if (results.length < RECONCILE_BATCH) break;
  }
  return report;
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
