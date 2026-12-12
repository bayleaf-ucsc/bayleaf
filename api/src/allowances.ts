/**
 * Dollar allowances for keyed standard and Sealed inference (issue #194,
 * parts 1 and 2).
 *
 * Two meters per account, shaped like Claude's limits:
 *
 * - a **session** of SESSION_MS that opens at the first admitted request, and
 * - a **week** from Monday 00:00 to Monday 00:00 America/Los_Angeles, the same
 *   boundary for all of campus (DST-aware, so a week lasts 167 or 169 hours
 *   twice a year).
 *
 * Admit-then-settle: a request is admitted while neither meter is used up, and
 * nothing is estimated in advance. After its response body finishes or is
 * cancelled, the Worker reads the provider key's lifetime spend counter and the
 * account debits the change since its stored reading (the key's settlement
 * cursor) to the week and session that request was admitted in, and only
 * while each is still open. The change is a lifetime delta, not a per-request
 * receipt, so it can mix in other requests' costs; near a window boundary the
 * whole delta lands in one window or the other, or is dropped (see `settleDue`). Both backends draw on the same meters:
 *
 * - OpenRouter: `GET /auth/key`, `data.usage`, in USD. The counter lags a
 *   completion by about 60 to 75 s (measured 2026-12-12), longer than a
 *   Worker's `waitUntil` can wait, so the read is deferred: when the body
 *   ends the account's object records a pending settlement and reads the
 *   counter once, OPENROUTER_READ_MS later, from a Durable Object alarm
 *   (`defer` op, `alarm()`).
 * - Tinfoil (Sealed): `POST /api/billing/usage/key?time=all`, read with the
 *   admin key for this one key, converted to integer nanodollars. The Sealed
 *   body is ciphertext and is never read; the counter is the only cost source.
 *   Tinfoil shows a cost 0.3 to 3 s after a response ends (measured
 *   2026-12-11), so its read waits 4 s within a `waitUntil`.
 *
 * The cursor makes
 * settlement self-correcting: a missed or late cost (one that posts after its
 * own request's read) is picked up by the next settlement for that key. A key with no cursor (existing keys at rollout, a
 * freshly minted or healed key) is baselined before forwarding, so historical
 * spend is never debited. If that baseline cannot be read and stored, the
 * request is refused (503) rather than relayed unmetered; a key the provider
 * reports missing is healed first, then its replacement baselined.
 *
 * Deleting a Tinfoil key erases its spend from every billing view, so BayLeaf
 * settles a Tinfoil key immediately before any delete it performs itself
 * (`settleBeforeDelete`, called from `provision.ts` when a heal supersedes a
 * key). Spend that posts after that read, or on a key Tinfoil invalidated
 * first, is lost. This is not bounded in dollars: the concurrency limit caps
 * requests in flight, but a lease is freed when a body ends, before its charge
 * posts, so several finished requests can still be unposted at the delete.
 *
 * Data posture: the Durable Object stores dollars, window timestamps, lease ids
 * and a SHA-256 of each provider key with its last counter reading, plus, for
 * about OPENROUTER_READ_MS after an OpenRouter request ends, a pending
 * settlement: the account email (to look up its current key in D1 at alarm
 * time), the key's SHA-256, when to read, and the admitting windows (kept up
 * to READ_DEADLINE_MS longer while a failing read is retried). It also records
 * the account generation the meters belong to, the flag-off epoch they
 * acknowledged, and reset receipts (random claim ids). Never request or
 * response content, never a provider secret. Bodies are piped
 * through unread. App tokens and sandbox credentials draw from their owner's
 * account because every keyed caller resolves to the owner's `user_keys` row.
 *
 * Campus Pass (part 3) gets the same meters per network address, under a name
 * that cannot be traced to the address or linked across weeks (see "Campus
 * Pass" below). Its callers share one provider key per backend, so a counter
 * change cannot be attributed and each request is charged its own cost:
 * `usage.cost` as an OpenRouter response passes through, or `cost_usd` from
 * Tinfoil's plaintext usage header. When neither is available (a Sealed
 * stream, whose trailer never reaches the Worker; an OpenRouter stream cut
 * off whose generation lookup fails), a cautious estimate by size or duration
 * is charged and marked as one.
 *
 * Disabled unless ALLOWANCES_ENABLED is exactly "true"; then every helper here
 * is a no-op and the request path is unchanged.
 */

import type { Context } from 'hono';
import type { AppEnv, Bindings, UserKeyRow } from './types';
import type { AuthResult } from './utils/auth';
import { OPENROUTER_API } from './constants';
import { getTinfoilLifetimeNanos } from './tinfoil';
import { bucketKey } from './utils/ip';
import { healBackendKey } from './provision';

export const SESSION_MS = 5 * 60 * 60 * 1000;
/** A lost settlement cannot hold a concurrency slot longer than this. */
const LEASE_MS = 15 * 60 * 1000;
/**
 * Wait before reading the counter after a response ends. OpenRouter's `usage`
 * lagged completion by 56 to 75 s at rollout (2026-12-12), so its one read is
 * a Durable Object alarm 90 s out. Tinfoil billing lagged 0.3–3 s in 8 of 8
 * measured requests, within a `waitUntil`. A reading that is still behind is
 * harmless, because the next settlement for the key picks up the rest.
 */
const OPENROUTER_READ_MS = 90_000;
const TINFOIL_SETTLE_MS = 4000;
/**
 * Deferred OpenRouter reads for one key and admission that end within this
 * span of the first share one read, at the latest one's due time: a burst
 * costs a few reads, not one per request, and no read slips by more than this.
 */
const DEFER_MERGE_MS = 10_000;
/** Beyond this many pending reads a new one is skipped; the cursor still catches its cost. */
const PENDING_MAX = 64;
/**
 * A deferred read that fails is tried again READ_RETRY_MS later, doubling each
 * time, until READ_DEADLINE_MS after it first came due; then it is dropped and
 * counted as failed (the key's next settlement still catches the cost).
 */
const READ_RETRY_MS = 30_000;
const READ_DEADLINE_MS = 30 * 60 * 1000;
/** A deferred read that runs this long after it was due counts as overdue. */
const OVERDUE_MS = 60_000;
/** Reset receipts outlive the daily reconciliation of interrupted claims. */
const RECEIPT_KEEP_MS = 35 * 24 * 60 * 60 * 1000;
const RECEIPTS_KEPT = 64;
/** Keys minted to replace a key found missing at baseline, remembered so such a key is never healed that way again. */
const HEALED_KEPT = 4;
/** How long an isolate trusts its copy of the flag-off epoch. */
const EPOCH_CACHE_MS = 10_000;
/** How often an isolate with the flag off refreshes the flag-off epoch. */
const OFF_MARK_MS = 10_000;
/** Campus Pass: wait before asking `GET /generation` for a cut stream's cost. */
const GENERATION_LOOKUP_MS = 2000;
/** Settle-before-delete must not hold up a heal for long. */
const PRE_DELETE_READ_MS = 3000;
/** Per backend, so churn on one backend's keys cannot evict the other's live cursor. */
const CURSORS_KEPT = 8;
/** Prefix of Tinfoil cursor keys; OpenRouter keeps part 1's bare hashes. */
const TINFOIL_CURSOR = 'tinfoil:';
const WEEK_ZONE = 'America/Los_Angeles';

export function allowancesEnabled(env: Bindings): boolean {
  return env.ALLOWANCES_ENABLED === 'true';
}

// ── Week boundary ──────────────────────────────────────────────────

const zoneParts = new Intl.DateTimeFormat('en-US', {
  timeZone: WEEK_ZONE, hourCycle: 'h23', weekday: 'short',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
});
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Wall-clock fields in the week's time zone. */
function wallClock(t: number) {
  const p = Object.fromEntries(zoneParts.formatToParts(t).map(x => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, min: +p.minute, s: +p.second, weekday: WEEKDAYS.indexOf(p.weekday) };
}

/** The instant of local midnight on a calendar date (month 1-based; day may overflow). */
function zonedMidnight(y: number, m: number, d: number): number {
  const target = Date.UTC(y, m - 1, d);
  let t = target;
  // Converges in two steps: midnight is never inside a DST gap in this zone.
  for (let i = 0; i < 3; i++) {
    const w = wallClock(t);
    const offset = Date.UTC(w.y, w.m - 1, w.d, w.h, w.min, w.s) - t;
    const next = target - offset;
    if (next === t) break;
    t = next;
  }
  return t;
}

/** The campus week containing `now`: id is the Monday's local date. */
export function weekWindow(now: number): { id: string; start: number; end: number } {
  const w = wallClock(now);
  const monday = new Date(Date.UTC(w.y, w.m - 1, w.d - w.weekday));
  const [y, m, d] = [monday.getUTCFullYear(), monday.getUTCMonth() + 1, monday.getUTCDate()];
  return { id: monday.toISOString().slice(0, 10), start: zonedMidnight(y, m, d), end: zonedMidnight(y, m, d + 7) };
}

// ── Account Durable Object ─────────────────────────────────────────

interface MeterState {
  session: { start: number | null; usd: number };
  /** `estimated_usd`: the part of `usd` charged as a cautious estimate (Campus Pass responses of unknown cost). */
  week: { id: string; usd: number; estimated_usd?: number };
  /** Lease id -> expiry (ms). */
  leases: Record<string, number>;
  /**
   * SHA-256 of a provider key -> its last lifetime spend reading, in the
   * backend's own unit (USD for OpenRouter, integer nanodollars for Tinfoil).
   */
  cursors: Record<string, number>;
  /**
   * Deferred OpenRouter reads (accounts only). Once present it is kept, even
   * empty: it marks an account object, whose alarm settles and never erases.
   */
  pending?: Record<string, PendingRead>;
  /**
   * The account generation (`user_keys.account_generation`) these meters
   * belong to, absent on meters stored before it was recorded (adopted by the
   * next admission). An account retired and created again at the same email is
   * a new generation: it neither inherits these meters nor loses its own to
   * the old account's erasure.
   */
  generation?: string;
  /** The flag-off epoch (`allowance_epoch`) these cursors postdate; 0 when absent. */
  epoch?: number;
  /** Reset receipts by redemption claim id: applied, or voided (refused, or reconciled as never applied). */
  receipts?: Record<string, { at: number; applied: boolean }>;
  /** Keys minted to replace a key found missing at baseline (`admit`); never healed that way again. */
  healed?: string[];
}

/** One deferred counter read: no content, no secret. */
interface PendingRead {
  /** When to read (ms); `first`: when the first merged request ended plus the delay. */
  at: number; first: number;
  /** Whose `user_keys` row holds the key, looked up at alarm time. */
  email: string;
  keyHash: string;
  admitted: Admitted;
  /** The admitting account generation; a re-created account at the same email is never charged. */
  generation?: string;
  /** Failed reads so far, and when to stop retrying (absent on reads recorded before retries). */
  tries?: number; deadline?: number;
}

interface Limits { session: number; weekly: number; concurrency: number }

/**
 * `generation`, on every account operation: the caller's account generation.
 * One that differs from the stored meters' never reads or changes them; only
 * an admission replaces them with fresh ones.
 */
type Op =
  /**
   * `keyHash` null: no counter to baseline (Campus Pass, charged per request).
   * `expiresAt`: delete the whole object then (a Campus Pass week's meter).
   * `epoch`: the flag-off epoch the Worker read (`allowanceEpoch`).
   */
  | { op: 'admit'; now: number; keyHash: string | null; limits: Limits; expiresAt?: number; generation?: string; epoch?: number }
  | { op: 'baseline'; keyHash: string; reading: number; generation?: string }
  /** Remember a key minted to replace one found missing at baseline. */
  | { op: 'healed'; keyHash: string; generation?: string }
  | { op: 'release'; lease: string; generation?: string }
  /**
   * Free the slot and schedule one OpenRouter counter read `delayMs` from
   * `now`, settled into the `admitted` windows by `alarm()`.
   */
  | { op: 'defer'; now: number; lease: string; email: string; keyHash: string; admitted: Admitted; delayMs: number; generation?: string }
  /**
   * `perUsd`: reading units per dollar (1 for OpenRouter, 1e9 for Tinfoil).
   * `admitted`: the windows the settling request was admitted in; absent for
   * a heal's settle-before-delete, which charges the current windows.
   */
  | { op: 'settle'; now: number; keyHash: string; reading: number | null; perUsd: number; admitted?: Admitted; generation?: string }
  /**
   * Charge a known per-request cost (Campus Pass) to the windows the request
   * was admitted in (`week`, `sessionStart`); `estimated` marks a cautious estimate.
   */
  | { op: 'debit'; now: number; usd: number; estimated: boolean; week: string; sessionStart: number | null }
  | { op: 'inspect'; now: number; generation?: string }
  /**
   * Empty both meters (a redeemed allowance reset); refused when both are
   * already $0. `receipt`, the redemption's claim id, makes it idempotent: a
   * receipt applies at most once, and never after it was voided.
   */
  | { op: 'reset'; now: number; receipt?: string; generation?: string }
  /** Settle an interrupted redemption: report its receipt applied, or void it so it can never apply. */
  | { op: 'void'; now: number; receipt: string; generation?: string }
  /** Erase the whole object (account retirement), unless it now belongs to a later generation. */
  | { op: 'wipe'; generation?: string | null };

/** The week and session (start, or null) a request was admitted in. */
interface Admitted { week: string; sessionStart: number | null }

/**
 * Add a debit to the windows a request was admitted in, each on its own: the
 * admission week if it is still the stored week, and the admitting session
 * while it is still the open one (a session can outlive Monday 00:00). A later
 * week or session is never charged. Returns what the week was charged.
 */
function charge(s: MeterState, now: number, usd: number, admitted: Admitted) {
  const { sessionStart } = admitted;
  if (sessionStart !== null && s.session.start === sessionStart && now < sessionStart + SESSION_MS)
    s.session.usd = round(s.session.usd + usd);
  if (s.week.id !== admitted.week) return 0;
  s.week.usd = round(s.week.usd + usd);
  return usd;
}

export type Rejection = { meter: 'session' | 'weekly'; resets_at: number } | { meter: 'concurrency' };

function emptyState(now: number): MeterState {
  return { session: { start: null, usd: 0 }, week: { id: weekWindow(now).id, usd: 0 }, leases: {}, cursors: {} };
}

/**
 * Close an expired session and start a new week. Never opens a session. Weeks
 * only move forward: a request whose Worker clock lags across Monday must not
 * roll the account back and erase the new week's spend. Returns whether
 * anything changed.
 */
function roll(s: MeterState, now: number): boolean {
  let changed = false;
  const week = weekWindow(now).id;
  if (week > s.week.id) { s.week = { id: week, usd: 0 }; changed = true; }
  if (s.session.start !== null && now >= s.session.start + SESSION_MS) { s.session = { start: null, usd: 0 }; changed = true; }
  for (const [id, expires] of Object.entries(s.leases)) if (expires <= now) { delete s.leases[id]; changed = true; }
  return changed;
}

/** End of the stored week, which may be later than the caller's clock suggests. */
function weekEnd(id: string): number {
  const [y, m, d] = id.split('-').map(Number);
  return zonedMidnight(y, m, d + 7);
}

const round = (usd: number) => Math.round(usd * 1e8) / 1e8;

/**
 * One instance per account email. Every `fetch` operation is storage-only (no
 * outside fetch) until its state is committed, so the input gate makes each
 * one atomic, and takes its time from the Worker, which lets harnesses advance
 * it; a few then add to the anonymous settlement counts in D1. `alarm()` is
 * different: it reads D1 and OpenRouter, so other operations can run
 * meanwhile, and it reloads state before writing; its time is the object's own
 * clock.
 */
export class AccountAllowance {
  constructor(private state: DurableObjectState, private env: Bindings) {}

  async fetch(req: Request): Promise<Response> {
    let body: Op;
    try { body = await req.json() as Op; } catch { return Response.json({ error: 'bad request' }, { status: 400 }); }
    const stored = await this.state.storage.get<MeterState>('state');
    const generation = 'generation' in body ? body.generation || undefined : undefined;
    // Meters of another account generation (retired, then created again at
    // the same email) are never read or changed for this one; only its
    // admission replaces them.
    const stale = !!(stored?.generation && generation && stored.generation !== generation);
    if (body.op === 'inspect') {
      // Read-only: the rolled view is computed, never written back.
      const s = stored && !stale ? structuredClone(stored) : emptyState(body.now);
      roll(s, body.now);
      return Response.json({ session: s.session, week: s.week, in_flight: Object.keys(s.leases).length });
    }
    if (body.op === 'wipe') {
      // Only the retired generation's meters, or meters stored before
      // generations were recorded: a later account at the same email keeps its own.
      if (stored?.generation && stored.generation !== body.generation) return Response.json({ ok: true, fenced: true });
      await this.state.storage.deleteAlarm();
      await this.state.storage.deleteAll();
      return Response.json({ ok: true });
    }
    if (body.op === 'admit') return this.admit(body, stale ? undefined : stored, generation,
      stale ? Object.keys(stored!.pending ?? {}).length : 0);
    if (stale) return Response.json(body.op === 'reset' ? { empty: true } : body.op === 'void' ? { voided: true }
      : body.op === 'settle' || body.op === 'debit' ? { debit: 0 } : { ok: true });
    const s = stored ?? emptyState('now' in body ? body.now : 0);
    if (body.op === 'reset' || body.op === 'void') {
      const { now, receipt } = body;
      const known = receipt ? s.receipts?.[receipt] : undefined;
      if (known?.applied) {
        const view = structuredClone(s);
        roll(view, now);
        return Response.json({ session: view.session, week: view.week });
      }
      if (known || body.op === 'void') {
        // A voided receipt never applies; voiding an unknown one fences off
        // a reset still on its way, so the reconciler's answer is final.
        if (!known) { this.recordReceipt(s, receipt!, now, false); await this.commit(s); }
        return Response.json({ voided: true });
      }
      // Roll first, so a session or week that already ended cannot make a
      // reset look useful. Both meters at $0: nothing to empty, nothing
      // written; the redemption releases its claim (or, if it cannot, the
      // reconciler voids the receipt).
      roll(s, now);
      if (s.session.usd === 0 && s.week.usd === 0) return Response.json({ empty: true });
      // Leases and cursors stay: requests in flight keep their slots, and each
      // key's settlement still debits only spend after its last reading. Such
      // a request is charged to this week (its admitting session is gone).
      s.session = { start: null, usd: 0 };
      s.week = { id: s.week.id, usd: 0 };
      if (receipt) this.recordReceipt(s, receipt, now, true);
      await this.commit(s);
      return Response.json({ session: s.session, week: s.week });
    }
    if (body.op === 'debit') {
      // Only the windows the request was admitted in are charged. The object
      // is never rolled here: a request ending after Monday 00:00 must not
      // turn its admission week's meter into the next week's. Nothing to
      // charge once the object is gone (its week is over and erased).
      const { now, usd, estimated, week, sessionStart } = body;
      if (!stored || s.week.id !== week) return Response.json({ debit: 0 });
      const debit = charge(s, now, Number.isFinite(usd) && usd > 0 ? usd : 0, { week, sessionStart });
      if (estimated) s.week.estimated_usd = round((s.week.estimated_usd ?? 0) + debit);
      await this.commit(s);
      return Response.json({ debit });
    }
    if (body.op === 'baseline') {
      // First reading wins; a concurrent request's later baseline must not move it.
      if (!(body.keyHash in s.cursors)) {
        this.setCursor(s, body.keyHash, body.reading);
        // The provider knows this key now: a later loss of it may be healed again.
        if (s.healed?.includes(body.keyHash)) s.healed = s.healed.filter(h => h !== body.keyHash);
        await this.commit(s);
      }
      return Response.json({ ok: true });
    }
    if (body.op === 'healed') {
      s.healed = [...(s.healed ?? []).filter(h => h !== body.keyHash), body.keyHash].slice(-HEALED_KEPT);
      await this.commit(s);
      return Response.json({ ok: true });
    }
    if (body.op === 'release') {
      // The concurrency slot frees when the body ends, not after the counter read.
      if (body.lease in s.leases) {
        delete s.leases[body.lease];
        await this.commit(s);
      }
      return Response.json({ ok: true });
    }
    if (body.op === 'settle') {
      const { now, keyHash, reading, perUsd } = body;
      // With an admission, never roll, as for `debit`: a request ending after
      // Monday 00:00 or after its session closed must not be charged to the
      // windows that replaced them. A settle-before-delete has no admission
      // and charges the current windows (a settlement never opens a session).
      //
      // The counter is per key, not per request: a settlement also picks up
      // spend of other requests on the key that posted before its read, and
      // charges it to its own windows. The concurrency limit bounds that.
      // Nothing to charge once the object is gone (account retirement).
      if (!stored && body.admitted) return Response.json({ debit: 0 });
      const changed = !body.admitted && roll(s, now);
      const admitted = body.admitted ?? { week: s.week.id, sessionStart: s.session.start };
      const { debit, moved } = this.applyReading(s, now, keyHash, reading, perUsd, admitted);
      if (changed || moved || !stored) await this.commit(s);
      return Response.json({ debit });
    }
    if (body.op === 'defer') {
      // As `release`, then remember the read. Nothing to defer once the
      // object is gone (account retirement).
      if (!stored) { await this.count(body.now, { skipped: 1 }); return Response.json({ ok: true }); }
      delete s.leases[body.lease];
      const pending = s.pending ??= {};
      const at = body.now + Math.max(0, body.delayMs), { keyHash, admitted, email } = body;
      const same = Object.entries(pending).find(([, p]) => p.keyHash === keyHash && p.email === email && !p.tries
        && p.admitted.week === admitted.week && p.admitted.sessionStart === admitted.sessionStart && at >= p.first && at - p.first <= DEFER_MERGE_MS);
      let skipped = 0;
      if (same) same[1].at = Math.max(same[1].at, at);
      else if (Object.keys(pending).length < PENDING_MAX)
        pending[crypto.randomUUID()] = { at, first: at, email, keyHash, admitted, generation, tries: 0, deadline: at + READ_DEADLINE_MS };
      else skipped = 1;
      await this.commit(s);
      await this.count(body.now, { skipped });
      return Response.json({ ok: true });
    }
    return Response.json({ error: 'unknown op' }, { status: 400 });
  }

  private async admit(body: Extract<Op, { op: 'admit' }>, stored: MeterState | undefined, generation: string | undefined, dropped: number) {
    const { now, limits } = body;
    const s = stored ?? emptyState(now);
    let changed = roll(s, now) || !stored, skipped = dropped;
    if (generation && s.generation !== generation) { s.generation = generation; changed = true; }
    // Reset receipts expire RECEIPT_KEEP_MS after they were recorded.
    for (const [id, r] of Object.entries(s.receipts ?? {})) if (r.at <= now - RECEIPT_KEEP_MS) { delete s.receipts![id]; changed = true; }
    // An account object carries `pending` from its first admission, so its
    // alarm settles and never erases it (Campus Pass objects have no key).
    if (body.keyHash !== null && !s.pending) { s.pending = {}; changed = true; }
    // Metering was off at some point since these cursors were read: what the
    // keys spent meanwhile was never admitted, so every key takes a fresh
    // starting point (a baseline) instead of charging it, and reads still
    // pending would charge it too.
    if (body.epoch !== undefined && body.epoch > (s.epoch ?? 0)) {
      skipped += Object.keys(s.pending ?? {}).length;
      s.cursors = {};
      if (s.pending) s.pending = {};
      s.epoch = body.epoch;
      changed = true;
    }
    let rejection: Rejection | null = null;
    if (s.week.usd >= limits.weekly) rejection = { meter: 'weekly', resets_at: weekEnd(s.week.id) };
    else if (s.session.start !== null && s.session.usd >= limits.session)
      rejection = { meter: 'session', resets_at: s.session.start + SESSION_MS };
    else if (Object.keys(s.leases).length >= limits.concurrency) rejection = { meter: 'concurrency' };
    // Set once, before the object's first write, so no stored state can
    // outlive its expiry; `alarm()` erases it.
    if (!stored && body.expiresAt !== undefined) await this.state.storage.setAlarm(body.expiresAt);
    if (rejection) {
      // An exhausted client retrying in a loop should not cost a write per 429.
      if (changed) await this.commit(s);
      await this.count(now, { skipped });
      return Response.json({ rejection });
    }
    s.session.start ??= now;
    const lease = crypto.randomUUID();
    s.leases[lease] = now + LEASE_MS;
    await this.commit(s);
    await this.count(now, { skipped });
    const keyHash = body.keyHash;
    return Response.json({ lease, needsBaseline: keyHash !== null && !(keyHash in s.cursors),
      healed: keyHash !== null && !!s.healed?.includes(keyHash), week: s.week.id, sessionStart: s.session.start });
  }

  /**
   * Store the state and, for an account object, point the alarm at its
   * earliest pending read, in one atomic write: with no `await` between them
   * the runtime commits both together, so a pending read is never stored
   * without the alarm that settles it. Every write rearms it, so any later
   * operation also repairs an alarm that went missing.
   */
  private commit(s: MeterState): Promise<unknown> {
    const storage = this.state.storage;
    const writes: Promise<unknown>[] = [storage.put('state', s)];
    if (s.pending) {
      const next = Math.min(...Object.values(s.pending).map(p => p.at));
      writes.push(Number.isFinite(next) ? storage.setAlarm(next) : storage.deleteAlarm());
    }
    return Promise.all(writes);
  }

  /** Add to the anonymous daily settlement counts (no account, key or request named). */
  private count(now: number, counts: SettlementCounts) {
    return countSettlements(this.env, now, counts);
  }

  private recordReceipt(s: MeterState, receipt: string, now: number, applied: boolean) {
    const receipts = s.receipts ??= {};
    receipts[receipt] = { at: now, applied };
    // Past the count limit, voided receipts go first: an applied one is the
    // evidence that keeps its reset spent (`resets.ts` trusts it for 30 days).
    const kept = Object.entries(receipts).filter(([, r]) => r.at > now - RECEIPT_KEEP_MS)
      .sort(([, a], [, b]) => Number(a.applied) - Number(b.applied) || a.at - b.at);
    s.receipts = Object.fromEntries(kept.slice(-RECEIPTS_KEPT));
  }

  /**
   * An account's alarm reads its due OpenRouter counters (`defer`); a Campus
   * Pass week's alarm erases the meter after the week ends. Only account
   * objects ever hold `pending`, and they keep it once set, so an account's
   * meters are never erased here.
   */
  async alarm(): Promise<void> {
    const s = await this.state.storage.get<MeterState>('state');
    if (s?.pending) return this.settleDue(s, Date.now());
    await this.state.storage.deleteAlarm();
    await this.state.storage.deleteAll();
  }

  /**
   * One read per key for every due pending settlement, then each is settled
   * into the windows it was admitted in, as a `settle` op with an admission
   * would be. The object is never rolled here, so the windows behave as for a
   * late `settle`:
   *
   * - The admitting session is charged only while it is still the open one
   *   and has not ended (a session that ended needs no further charge).
   * - The admitting week is charged while it is still the stored week. If no
   *   request has rolled the account into a new week yet, the cost lands in
   *   the old week, which the next admission then replaces. If a request has
   *   already rolled it, the week's share is dropped, never charged to the new
   *   week. Either way a cost read after Monday 00:00 for a request admitted
   *   before it does not count against the new week: up to about a read delay
   *   of spend at the boundary escapes the weekly meter, or, while reads keep
   *   failing and are retried, up to READ_DEADLINE_MS of it (never overcharged).
   *
   * Attribution is per counter read, not per request: a read charges the
   * key's whole change since its cursor to the windows of the first due entry
   * applied to it. So a request admitted after Monday 00:00 whose cost posts
   * before an earlier request's read is charged to that earlier request's
   * windows, and can miss the new week's meter as well.
   *
   * The cursor moves whatever is charged, so nothing is debited twice; spend
   * posting after this read is picked up by the key's next settlement, in
   * that request's windows. A read that fails is retried with backoff until
   * READ_DEADLINE_MS after it first came due, then dropped (the key's next
   * settlement catches up). A read with nothing to read (the key was replaced,
   * the account retired or re-created) is dropped at once. With metering off,
   * or off since the reads were recorded, they are dropped unread (see `admit`).
   * Each outcome other than a plain read is counted (`countSettlements`).
   */
  private async settleDue(snapshot: MeterState, now: number): Promise<void> {
    const due = Object.entries(snapshot.pending ?? {}).filter(([, p]) => p.at <= now).sort(([, a], [, b]) => a.at - b.at);
    if (!due.length) { await this.schedule(snapshot); return; }
    const enabled = allowancesEnabled(this.env);
    const epoch = enabled ? await allowanceEpoch(this.env) : null;
    const readings = new Map<string, number | 'gone' | 'failed'>();
    // Reads made only to be dropped (metering was off since) are skipped.
    if (epoch !== null && epoch <= (snapshot.epoch ?? 0)) for (const [, p] of due) if (!readings.has(p.keyHash)) readings.set(p.keyHash, await this.readDeferred(p));
    // Outside fetches let other operations in, so apply to a fresh copy.
    const s = await this.state.storage.get<MeterState>('state');
    if (!s?.pending) return;
    const counts = { overdue: 0, retried: 0, skipped: 0, failed: 0 };
    if (!enabled || (epoch !== null && epoch > (s.epoch ?? 0))) {
      counts.skipped = Object.keys(s.pending).length;
      s.pending = {};
      s.cursors = {};
      if (enabled) s.epoch = epoch!;
      await this.commit(s);
      if (!enabled) await noteAllowancesOff(this.env, now);
      await this.count(now, counts);
      return;
    }
    for (const [id] of due) {
      const p = s.pending[id];
      if (!p || p.at > now) continue; // extended by a later merge: read it then
      if (!p.tries && now - p.at > OVERDUE_MS) counts.overdue++;
      const reading = readings.get(p.keyHash) ?? 'failed'; // no epoch: as a failed read
      if (typeof reading === 'number') {
        delete s.pending[id];
        this.applyReading(s, now, p.keyHash, reading, PER_USD.openrouter, p.admitted);
      } else if (reading === 'gone') {
        delete s.pending[id];
        counts.skipped++;
      } else {
        const tries = (p.tries ?? 0) + 1, next = now + READ_RETRY_MS * 2 ** (tries - 1);
        if (next <= (p.deadline ?? p.first + READ_DEADLINE_MS)) { p.tries = tries; p.at = next; counts.retried++; }
        else { delete s.pending[id]; counts.failed++; }
      }
    }
    await this.commit(s);
    await this.count(now, counts);
  }

  /**
   * The OpenRouter key an account uses now, read if it is still the one
   * hashed for the same account generation. `gone`: nothing to read (a heal
   * replaced the key, OpenRouter rejects it, or the account is retired or
   * re-created); `failed`: try again later.
   */
  private async readDeferred(p: PendingRead): Promise<number | 'gone' | 'failed'> {
    try {
      const row = await this.env.DB.prepare('SELECT or_key_secret, account_generation FROM user_keys WHERE email = ?')
        .bind(p.email).first<{ or_key_secret: string | null; account_generation: string | null }>();
      if (!row?.or_key_secret || (p.generation && row.account_generation !== p.generation)) return 'gone';
      if (await keyHash(row.or_key_secret, 'openrouter') !== p.keyHash) return 'gone';
      const reading = await readCounterResult(this.env, 'openrouter', row.or_key_secret);
      return typeof reading === 'number' ? reading : reading === 'absent' ? 'gone' : 'failed';
    } catch { return 'failed'; }
  }

  /** Point the alarm at the earliest pending read, or clear it. Account objects only. */
  private async schedule(s: MeterState) {
    const next = Math.min(...Object.values(s.pending ?? {}).map(p => p.at));
    if (!Number.isFinite(next)) { await this.state.storage.deleteAlarm(); return; }
    // Exactly the earliest read: a merge can move it later, and an alarm left
    // by a `defer` during `settleDue` can point at a read already done.
    if (await this.state.storage.getAlarm() !== next) await this.state.storage.setAlarm(next);
  }

  /**
   * Debit a counter reading's change since the key's cursor to `admitted`'s
   * windows (`charge`). The cursor moves whatever is charged: spend is never
   * debited twice. A key without a cursor is baselined.
   */
  private applyReading(s: MeterState, now: number, keyHash: string, reading: number | null, perUsd: number, admitted: Admitted) {
    let debit = 0, moved = false;
    if (reading === null) return { debit, moved };
    const cursor = s.cursors[keyHash];
    if (cursor === undefined) { this.setCursor(s, keyHash, reading); moved = true; }
    else if (reading > cursor) {
      this.setCursor(s, keyHash, reading); moved = true;
      debit = charge(s, now, (reading - cursor) / (perUsd > 0 ? perUsd : 1), admitted);
    }
    return { debit, moved };
  }

  /**
   * Insertion order is recency; old keys (healed away) age out, counted per
   * backend. Each backend has one live key per account, refreshed on every
   * settlement, so only superseded keys are evicted.
   */
  private setCursor(s: MeterState, keyHash: string, reading: number) {
    delete s.cursors[keyHash];
    s.cursors[keyHash] = reading;
    const tinfoil = keyHash.startsWith(TINFOIL_CURSOR);
    const peers = Object.keys(s.cursors).filter(h => h.startsWith(TINFOIL_CURSOR) === tinfoil);
    for (const old of peers.slice(0, Math.max(0, peers.length - CURSORS_KEPT))) delete s.cursors[old];
  }
}

// ── Settlement counts and the flag-off epoch ───────────────────────

type SettlementCounts = Partial<Record<'overdue' | 'retried' | 'skipped' | 'failed', number>>;

/**
 * Add to the anonymous daily counts operators read in `allowance_settlements`
 * (UTC day, outcome, count; no email, key hash or request). Best effort: a
 * failed write loses a count, never a charge.
 */
async function countSettlements(env: Bindings, now: number, counts: SettlementCounts) {
  const rows = Object.entries(counts).filter(([, n]) => n && n > 0);
  if (!rows.length) return;
  const day = new Date(now).toISOString().slice(0, 10);
  try {
    await env.DB.batch(rows.map(([outcome, n]) => env.DB.prepare(`INSERT INTO allowance_settlements (day, outcome, n)
      VALUES (?, ?, ?) ON CONFLICT (day, outcome) DO UPDATE SET n = n + excluded.n`).bind(day, outcome, n)));
  } catch { /* counts are diagnostics */ }
}

/** Daily: the counts' last 90 days, and nothing older. */
export async function pruneSettlementCounts(env: Bindings, now = Date.now()) {
  const oldest = new Date(now - 90 * 86400_000).toISOString().slice(0, 10);
  const result = await env.DB.prepare('DELETE FROM allowance_settlements WHERE day < ?').bind(oldest).run();
  return result.meta.changes ?? 0;
}

// The flag-off epoch: the latest time a Worker saw ALLOWANCES_ENABLED off,
// kept in D1 (`allowance_epoch`, one row). With the flag off, keyed requests
// still spend on their provider keys, unadmitted. When the flag is back on,
// an account whose meters acknowledged an older epoch drops its cursors and
// pending reads and baselines afresh (`admit`), so it is never charged for
// the flag-off interval. Each isolate refreshes the value at most every
// OFF_MARK_MS while off (and the hourly cron does too), and trusts its copy
// for EPOCH_CACHE_MS while on. The rule needs this Worker version or later
// running with the flag off; an older version writes no epoch.

let epochCache: { value: number; at: number } | null = null;
let offMarkedAt: number | null = null;

/** The flag-off epoch (0 when metering was never seen off), or null when D1 cannot say. */
export async function allowanceEpoch(env: Bindings): Promise<number | null> {
  const now = Date.now();
  if (epochCache && now >= epochCache.at && now - epochCache.at < EPOCH_CACHE_MS) return epochCache.value;
  try {
    const row = await env.DB.prepare('SELECT disabled_seen_at FROM allowance_epoch WHERE id = 1').first<{ disabled_seen_at: number }>();
    epochCache = { value: row?.disabled_seen_at ?? 0, at: now };
    return epochCache.value;
  } catch { return null; }
}

/** Record that metering is off now; a no-op with the flag on. Never throws. */
export async function noteAllowancesOff(env: Bindings, now = Date.now()): Promise<void> {
  if (allowancesEnabled(env)) return;
  if (offMarkedAt !== null && now >= offMarkedAt && now - offMarkedAt < OFF_MARK_MS) return;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await env.DB.prepare(`INSERT INTO allowance_epoch (id, disabled_seen_at) VALUES (1, ?)
        ON CONFLICT (id) DO UPDATE SET disabled_seen_at = max(disabled_seen_at, excluded.disabled_seen_at)`).bind(now).run();
      offMarkedAt = now;
      if (epochCache) epochCache = { value: Math.max(epochCache.value, now), at: epochCache.at };
      return;
    } catch { /* retried once, then by the next request or the hourly cron */ }
  }
}

// ── Worker side ────────────────────────────────────────────────────

function parseLimits(env: Bindings): Limits | null {
  return limitsFrom(env.ACCOUNT_SESSION_USD, env.ACCOUNT_WEEKLY_USD, env.INFERENCE_CONCURRENCY);
}

function limitsFrom(sessionUsd: string | undefined, weeklyUsd: string | undefined, inFlight: string | undefined): Limits | null {
  const session = Number(sessionUsd), weekly = Number(weeklyUsd);
  const concurrency = Number(inFlight);
  if (!Number.isFinite(session) || !Number.isFinite(weekly) || !(session > 0) || !(weekly > 0)
    || !Number.isInteger(concurrency) || concurrency < 1) return null;
  return { session, weekly, concurrency };
}

/** `meter`: an account email, or a Campus Pass meter name (`campusMeterName`). */
async function call<T>(env: Bindings, meter: string, op: Op): Promise<T | null> {
  try {
    const ns = env.ACCOUNT_ALLOWANCES!;
    const res = await ns.get(ns.idFromName(meter)).fetch('https://allowance/', { method: 'POST', body: JSON.stringify(op) });
    return res.ok ? await res.json() as T : null;
  } catch { return null; }
}

/** Which provider key a reading comes from; each has its own counter and unit. */
export type MeteredBackend = 'openrouter' | 'tinfoil';

/** The cursor's name for a provider key: its SHA-256, never the secret. */
async function keyHash(secret: string, backend: MeteredBackend): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  const hex = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
  return backend === 'tinfoil' ? TINFOIL_CURSOR + hex : hex;
}

/** Reading units per dollar: OpenRouter reports USD, Tinfoil is read as nanodollars. */
const PER_USD: Record<MeteredBackend, number> = { openrouter: 1, tinfoil: 1e9 };

/**
 * The key's lifetime spend; `'absent'` when the provider says the key does not
 * exist (OpenRouter's `/auth/key` answers 401, Tinfoil billing 404), which is
 * evidence for a heal, not proof; null when unreadable. Metadata only.
 */
async function readCounterResult(env: Bindings, backend: MeteredBackend, secret: string, timeoutMs = 8000): Promise<number | 'absent' | null> {
  if (backend === 'tinfoil') return getTinfoilLifetimeNanos(secret, env, timeoutMs);
  try {
    const res = await fetch(`${OPENROUTER_API}/auth/key`, {
      headers: { Authorization: `Bearer ${secret}` }, redirect: 'manual', signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) { await res.body?.cancel(); return res.status === 401 ? 'absent' : null; }
    const usage = (await res.json() as { data?: { usage?: unknown } }).data?.usage;
    return typeof usage === 'number' && Number.isFinite(usage) && usage >= 0 ? usage : null;
  } catch { return null; }
}

/** The key's lifetime spend, or null when unreadable for any reason. */
async function readCounter(env: Bindings, backend: MeteredBackend, secret: string, timeoutMs = 8000): Promise<number | null> {
  const reading = await readCounterResult(env, backend, secret, timeoutMs);
  return typeof reading === 'number' ? reading : null;
}

const usd = (value: number) => `$${value.toFixed(2)}`;

function rejectionResponse(
  c: Context<AppEnv>, auth: AuthResult, rejection: Rejection, limits: Limits, now: number, lane: object,
): Response {
  const owner = auth.credential === 'grant' ? 'The app token creator’s' : 'Your API account’s';
  const headers = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };
  if (rejection.meter === 'concurrency') return c.json({ error: { code: 429,
    message: `${owner} limit of ${limits.concurrency} inference requests at once is reached. Retry when one finishes.`, ...lane } },
    429, { ...headers, 'Retry-After': '5' });
  // Name what the allowance covers on this deployment: one pool, both lanes.
  const covers = c.env.SEALED_ENABLED === 'true' ? 'standard and Sealed inference' : 'standard inference';
  const when = new Date(rejection.resets_at).toISOString();
  const message = rejection.meter === 'session'
    ? `${owner} 5-hour session allowance (${usd(limits.session)} of ${covers}) is used up. It resets at ${when}.`
    : `${owner} weekly allowance (${usd(limits.weekly)} of ${covers}) is used up. It resets Monday 00:00 Pacific time (${when}).`;
  return c.json({ error: { code: 429, message: `${message} Web tools still work if your access permits them.`, ...lane } },
    429, { ...headers, 'Retry-After': String(Math.max(1, Math.ceil((rejection.resets_at - now) / 1000))) });
}

/**
 * An admitted request's handle for settlement, with the windows it was
 * admitted in. `secret` and `row`: the credential to forward with, which a
 * heal at admission may have replaced.
 */
export interface AllowanceLease {
  email: string; generation?: string; lease: string; backend: MeteredBackend; admitted: Admitted;
  secret: string; row: UserKeyRow | null;
}

/**
 * Whether this caller's inference draws on the account meters. Campus Pass
 * draws on its per-address meters instead (`admitCampus`); with allowances off,
 * every lane keeps its legacy limit (Sealed: SEALED_RPD_LIMIT, Campus Pass:
 * CAMPUS_RPD_LIMIT).
 */
export function meteredCaller(env: Bindings, auth: AuthResult): boolean {
  return allowancesEnabled(env) && !auth.isCampusMode && !!auth.userKeyRow;
}

async function admit(
  c: Context<AppEnv>, auth: AuthResult, cred: { secret: string; row: UserKeyRow | null }, backend: MeteredBackend, lane: object,
): Promise<AllowanceLease | Response | null> {
  if (!meteredCaller(c.env, auth)) {
    // Keyed spend that is never admitted: remember that metering was off.
    if (!allowancesEnabled(c.env) && !auth.isCampusMode && auth.userKeyRow) background(c, noteAllowancesOff(c.env));
    return null;
  }
  const limits = parseLimits(c.env);
  const unavailable = () => c.json({ error: { code: 503,
    message: 'Usage allowances are temporarily unavailable. This is a BayLeaf-side problem; please retry shortly.', ...lane } }, 503);
  if (!limits || !c.env.ACCOUNT_ALLOWANCES) return unavailable();
  const epoch = await allowanceEpoch(c.env);
  if (epoch === null) return unavailable();
  const email = auth.userKeyRow!.email, generation = auth.userKeyRow!.account_generation || undefined, now = Date.now();
  let { secret, row } = cred, hash = await keyHash(secret, backend);
  const admitted = await call<{ lease?: string; needsBaseline?: boolean; healed?: boolean; rejection?: Rejection;
    week?: string; sessionStart?: number | null }>(c.env, email, { op: 'admit', now, keyHash: hash, limits, generation, epoch });
  if (!admitted) return unavailable();
  if (admitted.rejection) return rejectionResponse(c, auth, admitted.rejection, limits, now, lane);
  if (admitted.needsBaseline) {
    // Read before forwarding so earlier spend on this key is never debited.
    // Fail closed: relaying without a baseline would leave every request made
    // until the counter is readable again unmetered (a zero reading is valid).
    let reading = await readCounterResult(c.env, backend, secret);
    // A key the provider no longer has (deleted upstream before its first
    // metered use) is healed here, before any baseline: otherwise every
    // request would fail closed before reaching the rejection that heals it.
    // `healBackendKey` confirms an OpenRouter key's absence with the
    // management API; a Tinfoil billing 404 is the same evidence a relay 401
    // is. A key minted by such a heal is never healed this way again, so a
    // provider that reports fresh keys as missing cannot churn keys.
    if (reading === 'absent' && row && !admitted.healed) {
      let healed: Awaited<ReturnType<typeof healBackendKey>>;
      try { healed = await healBackendKey(row, backend, secret, c.env); }
      catch {
        await call(c.env, email, { op: 'release', lease: admitted.lease!, generation });
        return unavailable();
      }
      if (healed) {
        ({ secret, row } = healed);
        hash = await keyHash(secret, backend);
        await call(c.env, email, { op: 'healed', keyHash: hash, generation });
        // The replacement is baselined like any key: fail closed if unreadable.
        reading = await readCounterResult(c.env, backend, secret);
      }
    }
    const stored = typeof reading === 'number' && await call(c.env, email, { op: 'baseline', keyHash: hash, reading, generation });
    if (!stored) {
      await call(c.env, email, { op: 'release', lease: admitted.lease!, generation });
      return unavailable();
    }
  }
  return { email, generation, lease: admitted.lease!, backend, secret, row,
    admitted: { week: admitted.week!, sessionStart: admitted.sessionStart ?? null } };
}

/**
 * Baseline a key that replaced the admitted one mid-request (an OpenRouter
 * heal), before the retry is forwarded: otherwise the first read of the new
 * key would take the retry's own cost as its baseline. False when the reading
 * cannot be read or stored; the caller must not forward then (fail closed, as
 * at admission). A key that already has a cursor keeps it.
 */
export async function baselineReplacement(env: Bindings, lease: AllowanceLease, secret: string): Promise<boolean> {
  const reading = await readCounter(env, lease.backend, secret);
  return reading !== null && !!await call(env, lease.email,
    { op: 'baseline', keyHash: await keyHash(secret, lease.backend), reading, generation: lease.generation });
}

/**
 * Admit a keyed standard-inference request, or return the 429/503 to send.
 * Returns null when allowances do not apply (see `meteredCaller`). Call after
 * the provider credential is resolved and immediately before forwarding.
 */
export function admitStandard(c: Context<AppEnv>, auth: AuthResult, cred: { secret: string; row: UserKeyRow | null }) {
  return admit(c, auth, cred, 'openrouter', {});
}

/**
 * Admit a keyed Sealed request against the same meters, or return the 429/503
 * to send (Sealed error shape). Needs only the caller and their Tinfoil key,
 * never the ciphertext body, which stays unread.
 */
export function admitSealed(c: Context<AppEnv>, auth: AuthResult, cred: { secret: string; row: UserKeyRow | null }) {
  return admit(c, auth, cred, 'tinfoil', { lane: 'sealed' });
}

function background(c: Context<AppEnv>, work: Promise<unknown>) {
  try { c.executionCtx.waitUntil(work); } catch { void work; }
}

/**
 * `fallback` unless ALLOWANCE_SETTLE_DELAY_MS overrides every delay, which
 * exists for harnesses (production leaves it unset).
 */
function settleDelay(env: Bindings, fallback: number): number {
  const raw = env.ALLOWANCE_SETTLE_DELAY_MS?.trim(), parsed = Number(raw);
  return raw && Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

async function settleReading(
  env: Bindings, email: string, generation: string | undefined, backend: MeteredBackend, secret: string, reading: number | null, admitted?: Admitted,
) {
  await call(env, email, { op: 'settle', now: Date.now(), keyHash: await keyHash(secret, backend), reading, perUsd: PER_USD[backend], admitted, generation });
}

async function settle(env: Bindings, lease: AllowanceLease, secret: string) {
  if (lease.backend === 'openrouter') {
    // Free the slot and leave the read to the account's alarm (see `alarm()`).
    // Tried twice (merging makes a repeat harmless). If the object still
    // cannot be reached, the lease expires, the next settlement on the key
    // catches up, and the read is counted as skipped.
    const op: Op = { op: 'defer', now: Date.now(), lease: lease.lease, email: lease.email, generation: lease.generation,
      keyHash: await keyHash(secret, 'openrouter'), admitted: lease.admitted, delayMs: settleDelay(env, OPENROUTER_READ_MS) };
    for (let attempt = 0; attempt < 2; attempt++) if (await call(env, lease.email, op)) return;
    await countSettlements(env, Date.now(), { skipped: 1 });
    return;
  }
  await call(env, lease.email, { op: 'release', lease: lease.lease, generation: lease.generation });
  const delayMs = settleDelay(env, TINFOIL_SETTLE_MS);
  if (delayMs > 0) await new Promise(resolve => setTimeout(resolve, delayMs));
  await settleReading(env, lease.email, lease.generation, lease.backend, secret, await readCounter(env, lease.backend, secret), lease.admitted);
}

/**
 * Settle after the response body finishes or is cancelled. The body is piped
 * through an identity stream without being read, parsed or retained (for
 * Sealed it is ciphertext; headers, including `Content-Encoding: identity`,
 * are copied unchanged). `secret()` names the key that actually served the
 * request (a heal may have replaced it). Without a lease the response is
 * returned unchanged.
 */
export function settleOnCompletion(
  c: Context<AppEnv>, lease: AllowanceLease | null, response: Response, secret: () => string,
): Response {
  if (!lease) return response;
  const run = () => settle(c.env, lease, secret()).catch(() => {});
  if (!response.body) { background(c, run()); return response; }
  const { readable, writable } = new TransformStream();
  background(c, response.body.pipeTo(writable).catch(() => {}).then(run));
  return new Response(readable, response);
}

/** Settle a request that failed before a response existed (cost may still have accrued). */
export function settleAfterFailure(c: Context<AppEnv>, lease: AllowanceLease | null, secret: string): void {
  if (lease) background(c, settle(c.env, lease, secret).catch(() => {}));
}

/**
 * Free a lease without reading a counter: for a request whose key was just
 * settled and deleted by a heal (`settleBeforeDelete`), where a read would 404.
 */
export async function releaseLease(env: Bindings, lease: AllowanceLease | null): Promise<void> {
  // Awaited, so a client retrying at once does not meet its own stale slot.
  if (lease) await call(env, lease.email, { op: 'release', lease: lease.lease, generation: lease.generation });
}

/**
 * Debit a Tinfoil key's unsettled spend immediately before BayLeaf deletes it,
 * because deletion erases the key from every billing view. No settle delay,
 * never throws, and the whole operation (read and debit) is cut off after
 * PRE_DELETE_READ_MS: a failure or stall loses that spend but must not hold up
 * the delete. A no-op unless allowances are on. Spend posting after this read
 * (a request still finishing on the old key) is lost.
 */
export async function settleBeforeDelete(
  email: string, tinfoilSecret: string, env: Bindings, generation?: string,
): Promise<void> {
  if (!allowancesEnabled(env) || !env.ACCOUNT_ALLOWANCES) return;
  const work = (async () => {
    const reading = await readCounter(env, 'tinfoil', tinfoilSecret, PRE_DELETE_READ_MS);
    if (reading !== null) await settleReading(env, email, generation || undefined, 'tinfoil', tinfoilSecret, reading);
  })().catch(() => { /* the delete proceeds regardless */ });
  let timer = 0;
  await Promise.race([work, new Promise<void>(resolve => { timer = setTimeout(resolve, PRE_DELETE_READ_MS) as unknown as number; })]);
  clearTimeout(timer);
}

/**
 * `/usage` meters. Read-only: no lease, baseline or write. Null when unknown.
 * `generation`: the account's; another generation's stored meters read as empty.
 */
export async function inspectMeters(env: Bindings, email: string, generation?: string) {
  const limits = parseLimits(env);
  if (!limits || !env.ACCOUNT_ALLOWANCES) return null;
  const s = await call<Inspected>(env, email, { op: 'inspect', now: Date.now(), generation: generation || undefined });
  return s && meterView(s, limits);
}

type Inspected = { session: MeterState['session']; week: MeterState['week'] };

/**
 * What became of an allowance reset's receipt: `applied` (the meters were
 * emptied by it, now or earlier), `empty` (both were already $0, nothing
 * changed, and the receipt can never apply), `voided` (it never applied and
 * never will), `unconfigured` (the meters are off or misconfigured: nothing
 * was sent). Null when the object could not be reached or its reply was lost:
 * the receipt may or may not have applied, and `voidReset` settles which.
 */
export type ResetOutcome = { status: 'applied'; meters: MeterView } | { status: 'empty' | 'voided' | 'unconfigured' } | null;

async function receiptOp(env: Bindings, email: string, op: Op & { op: 'reset' | 'void' }): Promise<ResetOutcome> {
  const limits = parseLimits(env);
  if (!limits || !env.ACCOUNT_ALLOWANCES) return { status: 'unconfigured' };
  const s = await call<Inspected | { empty: true } | { voided: true }>(env, email, op);
  if (!s) return null;
  if ('empty' in s) return { status: 'empty' };
  if ('voided' in s) return { status: 'voided' };
  return { status: 'applied', meters: meterView(s, limits) };
}

/** Empty both of an account's meters for a redeemed allowance reset, at most once per claim (see `resets.ts`). */
export function resetMeters(env: Bindings, email: string, generation: string | undefined, receipt: string) {
  return receiptOp(env, email, { op: 'reset', now: Date.now(), receipt, generation: generation || undefined });
}

/** Settle an interrupted redemption: `applied` if its reset reached the meters, otherwise `voided` for good. */
export function voidReset(env: Bindings, email: string, generation: string | undefined, receipt: string) {
  return receiptOp(env, email, { op: 'void', now: Date.now(), receipt, generation: generation || undefined });
}

/**
 * The opaque id of an account's meter object, which account retirement keeps
 * in its identity-free outbox instead of the email. Null without the binding.
 */
export function allowanceObjectId(env: Bindings, email: string): string | null {
  return env.ACCOUNT_ALLOWANCES?.idFromName(email).toString() ?? null;
}

/**
 * Erase a meter object by its opaque id (account retirement), if it still
 * belongs to `generation`, the retired account's (null: an outbox row from
 * before generations were recorded, which erases only meters that predate
 * them too). True once confirmed, or once the object is known to belong to a
 * later account at the same email, which keeps it.
 */
export async function wipeAllowanceObject(env: Bindings, id: string, generation: string | null): Promise<boolean> {
  try {
    const ns = env.ACCOUNT_ALLOWANCES;
    if (!ns) return false;
    const res = await ns.get(ns.idFromString(id)).fetch('https://allowance/', {
      method: 'POST', body: JSON.stringify({ op: 'wipe', generation } satisfies Op), signal: AbortSignal.timeout(8000) });
    await res.body?.cancel();
    return res.ok;
  } catch { return false; }
}

/** The `/usage` and `/campus-pass` shape of a session and weekly meter pair. */
export type MeterView = ReturnType<typeof meterView>;

function meterView(s: Inspected, limits: Limits) {
  const status = (used: number, limit: number) => used >= limit ? 'exhausted' as const : 'ok' as const;
  return {
    session: {
      unit: 'usd' as const, used: s.session.usd, limit: limits.session, status: status(s.session.usd, limits.session),
      started_at: s.session.start === null ? null : new Date(s.session.start).toISOString(),
      resets_at: s.session.start === null ? null : new Date(s.session.start + SESSION_MS).toISOString(),
    },
    weekly: {
      unit: 'usd' as const, used: s.week.usd, limit: limits.weekly, status: status(s.week.usd, limits.weekly),
      // From the stored week: a lagging clock must not pair new-week spend with the old reset.
      resets_at: new Date(weekEnd(s.week.id)).toISOString(),
    },
  };
}

// ── Campus Pass ────────────────────────────────────────────────────
//
// One meter per network address (`bucketKey`: an IPv4 address, an IPv6 /64)
// per campus week, in the same Durable Object class. Its name is
//
//   weekly salt = HMAC(CAMPUS_ALLOWANCE_SECRET, week id)
//   meter name  = "campus:" + HMAC(weekly salt, bucketKey(ip))
//
// so no raw address is stored, and without the secret two weeks' meters
// cannot be linked. The salt is derived, not stored: every isolate agrees on it
// with no extra read, and it changes at Monday 00:00 Pacific, when the new
// week's meter starts empty (a session open across that boundary ends early:
// generous, never harsher). Each week's object deletes itself an hour after the
// week ends. The secret holder can still test a guessed address against a
// meter that exists, which is why old weeks' meters are erased. No resets:
// there is no identity to grant them to.

const CAMPUS_METER_GRACE_MS = 60 * 60 * 1000;
/**
 * A Campus Pass response whose cost is unknown (a Sealed stream, whose usage
 * trailer never reaches the Worker, or an OpenRouter stream cut off before its
 * final chunk whose `GET /generation` lookup also fails) is charged a cautious
 * estimate, marked as one. It applies when the provider answered with HTTP 2xx,
 * since the provider may then have billed, even if BayLeaf then refuses to
 * relay the answer (a Sealed 2xx without its nonce, a decision it cannot use);
 * a non-2xx answer, or none at all, is charged nothing. The estimate is the
 * larger of a charge by size (request and response bytes) and a charge by
 * duration (request sent to body end), kept between a floor and a cap. Bytes
 * are counted as they pass and never read.
 *
 * It is a heuristic, not a bound on provider spend: hidden work (reasoning,
 * prompt processing, work a provider continues after a cancellation) is
 * visible only through duration, and nothing here sees a provider's bill. The
 * defaults price every byte as the costliest model either lane offers (Sealed's
 * Kimi K3.1 Pro on 2026-12-12: $4 per million input and $20 per million output
 * tokens, 1,048,576-token context): prompt text at about 3 bytes per token is
 * $1.33 per MB, streamed output in events of at least about 20 bytes per token
 * is $1 per MB, so $1.50 per MB of either overstates both. Duration charges 25
 * output tokens a second at $20 per million, $0.03 per minute. The floor is
 * the flat $0.02 charged before, so no estimate is lower than it was. Streamed
 * events and base64 media carry far more bytes per token, so the size charge
 * often overstates by an order of magnitude or more; the cap, about the
 * costliest single request that model allows (a full context and a 32k-token
 * reply, $4.85), keeps one attachment from costing more than a request can.
 * Overrides: CAMPUS_ESTIMATE_USD_PER_MB, CAMPUS_ESTIMATE_USD_PER_MINUTE,
 * CAMPUS_ESTIMATE_MAX_USD (each positive and bounded, else Campus Pass fails
 * closed).
 */
const DEFAULT_ESTIMATE_USD_PER_MB = 1.5;
const DEFAULT_ESTIMATE_USD_PER_MINUTE = 0.03;
const DEFAULT_ESTIMATE_MAX_USD = 5;
const ESTIMATE_MIN_USD = 0.02;
/** Upper bounds that keep a misconfigured rate from overflowing a debit. */
const ESTIMATE_RATE_LIMITS = { perMb: 1000, perMinute: 100, max: 100 };

/** Session and weekly limits default to the account values; concurrency is shared. */
function parseCampusLimits(env: Bindings): Limits | null {
  return limitsFrom(env.CAMPUS_SESSION_USD ?? env.ACCOUNT_SESSION_USD,
    env.CAMPUS_WEEKLY_USD ?? env.ACCOUNT_WEEKLY_USD, env.INFERENCE_CONCURRENCY);
}

/** The estimate's rates (see DEFAULT_ESTIMATE_USD_PER_MB); null if misconfigured. */
function estimateRates(env: Bindings): { perMb: number; perMinute: number; max: number } | null {
  // Positive and bounded: zero would silently stop estimating, and an
  // extreme value could overflow a debit.
  const rate = (raw: string | undefined, fallback: number, limit: number) => {
    if (!raw?.trim()) return fallback;
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 && value <= limit ? value : null;
  };
  const perMb = rate(env.CAMPUS_ESTIMATE_USD_PER_MB, DEFAULT_ESTIMATE_USD_PER_MB, ESTIMATE_RATE_LIMITS.perMb);
  const perMinute = rate(env.CAMPUS_ESTIMATE_USD_PER_MINUTE, DEFAULT_ESTIMATE_USD_PER_MINUTE, ESTIMATE_RATE_LIMITS.perMinute);
  const max = rate(env.CAMPUS_ESTIMATE_MAX_USD, DEFAULT_ESTIMATE_MAX_USD, ESTIMATE_RATE_LIMITS.max);
  return perMb === null || perMinute === null || max === null || max < ESTIMATE_MIN_USD ? null : { perMb, perMinute, max };
}

/** What the Worker saw of a request it cannot price: bytes each way, and when it was sent. */
export interface Exchange { requestBytes: number | (() => number); responseBytes: number; sentAt: number }

/** The cautious charge for an exchange of unknown cost (see DEFAULT_ESTIMATE_USD_PER_MB). */
function estimateCost(env: Bindings, x: Exchange, now: number): number {
  const rates = estimateRates(env)
    ?? { perMb: DEFAULT_ESTIMATE_USD_PER_MB, perMinute: DEFAULT_ESTIMATE_USD_PER_MINUTE, max: DEFAULT_ESTIMATE_MAX_USD };
  // A size that cannot be measured counts as 0, leaving duration and the
  // floor: settlement must still charge and free the slot.
  let requestBytes = 0;
  try { requestBytes = typeof x.requestBytes === 'function' ? x.requestBytes() : x.requestBytes; } catch { /* 0 */ }
  if (!Number.isFinite(requestBytes)) requestBytes = 0;
  const bySize = (Math.max(0, requestBytes) + Math.max(0, x.responseBytes)) / 1e6 * rates.perMb;
  const byDuration = Math.max(0, now - x.sentAt) / 60_000 * rates.perMinute;
  return round(Math.min(rates.max, Math.max(ESTIMATE_MIN_USD, bySize, byDuration)));
}

/** The UTF-8 size of a string, counted without allocating an encoded copy. */
export function utf8Bytes(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (unit < 0x80) bytes += 1;
    else if (unit < 0x800) bytes += 2;
    else if (unit >= 0xd800 && unit <= 0xdbff && i + 1 < text.length
      && (text.charCodeAt(i + 1) & 0xfc00) === 0xdc00) { bytes += 4; i++; }
    else bytes += 3; // other BMP units, and lone surrogates (encoded as U+FFFD)
  }
  return bytes;
}

/** A request body's declared size from its `Content-Length` header (the body is never touched); 0 when absent. */
export function declaredBytes(headers: Headers): number {
  const length = Number(headers.get('Content-Length'));
  return Number.isSafeInteger(length) && length > 0 ? length : 0;
}

/**
 * A request body to forward and its size so far: the body itself, untouched,
 * when `Content-Length` declares the size, otherwise (a chunked upload) a
 * pass-through that counts each chunk's bytes as the upstream fetch pulls it.
 * It reads only when pulled (nothing before the relay starts), never parses,
 * buffers or keeps a chunk, and passes cancellation back to the source.
 */
export function countedRequestBody(body: ReadableStream<Uint8Array> | null, headers: Headers) {
  const declared = declaredBytes(headers);
  if (!body || declared > 0) return { body, bytes: () => declared };
  const reader = body.getReader();
  let bytes = 0;
  const counted = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) controller.close();
      else { bytes += value.byteLength; controller.enqueue(value); }
    },
    cancel(reason) { return reader.cancel(reason); },
  }, { highWaterMark: 0 });
  return { body: counted, bytes: () => bytes };
}

/** An identity stream that counts the bytes passing through it, without reading them. */
function byteCounter() {
  let bytes = 0;
  const stream = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) { bytes += chunk.byteLength; controller.enqueue(chunk); },
  });
  return { stream, bytes: () => bytes };
}

async function hmac(key: BufferSource, data: string): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(data)));
}

/** This address's meter name for the week containing `now`, or null without the secret. */
export async function campusMeterName(env: Bindings, ip: string, now: number): Promise<string | null> {
  const secret = env.CAMPUS_ALLOWANCE_SECRET?.trim();
  if (!secret) return null;
  const salt = await hmac(new TextEncoder().encode(secret), `bayleaf-campus-allowance:v1:week:${weekWindow(now).id}`);
  const name = await hmac(salt, `bayleaf-campus-allowance:v1:address:${bucketKey(ip)}`);
  return 'campus:' + Array.from(name, b => b.toString(16).padStart(2, '0')).join('');
}

/** An admitted Campus Pass request: its address meter, slot, and the windows it was admitted in. */
export interface CampusLease { meter: string; lease: string; week: string; sessionStart: number | null }

function campusRejection(c: Context<AppEnv>, rejection: Rejection, limits: Limits, now: number, lane: object): Response {
  const headers = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };
  const alternative = 'Sign in with UCSC at https://api.bayleaf.dev/ for a free API key with its own allowance.';
  if (rejection.meter === 'concurrency') return c.json({ error: { code: 429,
    message: `This network address’s Campus Pass limit of ${limits.concurrency} inference requests at once is reached. Retry when one finishes. ${alternative}`, ...lane } },
    429, { ...headers, 'Retry-After': '5' });
  const covers = c.env.SEALED_ENABLED === 'true' ? 'standard and Sealed inference' : 'standard inference';
  const when = new Date(rejection.resets_at).toISOString();
  const message = rejection.meter === 'session'
    ? `The Campus Pass 5-hour session allowance shared on this network address (${usd(limits.session)} of ${covers}) is used up. It resets at ${when}.`
    : `The Campus Pass weekly allowance shared on this network address (${usd(limits.weekly)} of ${covers}) is used up. It resets Monday 00:00 Pacific time (${when}).`;
  return c.json({ error: { code: 429, message: `${message} Campus Pass web tools still work. ${alternative}`, ...lane } },
    429, { ...headers, 'Retry-After': String(Math.max(1, Math.ceil((rejection.resets_at - now) / 1000))) });
}

/**
 * Admit a Campus Pass request against its address meters, or return the
 * 429/503 to send. Null when allowances are off or the caller is keyed. Fails
 * closed (503) when enabled without the binding, valid limits, the meter
 * secret, or valid estimate rates.
 */
export async function admitCampus(
  c: Context<AppEnv>, auth: AuthResult, lane: 'standard' | 'sealed',
): Promise<CampusLease | Response | null> {
  if (!allowancesEnabled(c.env) || !auth.isCampusMode) return null;
  const extra = lane === 'sealed' ? { lane: 'sealed' } : {};
  const limits = parseCampusLimits(c.env), now = Date.now();
  const meter = auth.clientIp ? await campusMeterName(c.env, auth.clientIp, now) : null;
  const unavailable = () => c.json({ error: { code: 503,
    message: 'Usage allowances are temporarily unavailable. This is a BayLeaf-side problem; please retry shortly.', ...extra } },
    503, { 'Access-Control-Allow-Origin': '*' });
  if (!limits || !c.env.ACCOUNT_ALLOWANCES || !meter || estimateRates(c.env) === null) return unavailable();
  const admitted = await call<{ lease?: string; week?: string; sessionStart?: number | null; rejection?: Rejection }>(c.env, meter,
    { op: 'admit', now, keyHash: null, limits, expiresAt: weekWindow(now).end + CAMPUS_METER_GRACE_MS });
  if (!admitted) return unavailable();
  if (admitted.rejection) return campusRejection(c, admitted.rejection, limits, now, extra);
  return { meter, lease: admitted.lease!, week: admitted.week!, sessionStart: admitted.sessionStart ?? null };
}

/** Free the slot (unless already freed), then charge the request's cost to the windows it was admitted in. */
async function chargeCampus(env: Bindings, lease: CampusLease, cost: number | null, estimated: boolean, released = false) {
  if (!released) await call(env, lease.meter, { op: 'release', lease: lease.lease });
  if (cost !== null && cost > 0) await call(env, lease.meter,
    { op: 'debit', now: Date.now(), usd: cost, estimated, week: lease.week, sessionStart: lease.sessionStart });
}

/**
 * Free a Campus Pass slot for a request whose response is not relayed,
 * charging `cost` when the provider may still have billed it: a reported cost,
 * or `estimate`, an exchange to charge cautiously (see `estimateCost`).
 */
export function releaseCampus(
  c: Context<AppEnv>, lease: CampusLease | null, cost: { usd: number } | { estimate: Exchange } | null = null,
): void {
  if (!lease) return;
  const usd = cost === null ? null : 'usd' in cost ? cost.usd : estimateCost(c.env, cost.estimate, Date.now());
  background(c, chargeCampus(c.env, lease, usd, cost !== null && 'estimate' in cost).catch(() => {}));
}

/**
 * A Campus Pass Sealed response's reported cost, from Tinfoil's plaintext
 * usage header (never the ciphertext body): `cost_usd` when present. Null when
 * a successful response reports none (a stream's usage arrives in a trailer
 * the Worker never sees; a non-streaming response omits `cost_usd` when
 * Tinfoil cannot price it): it is then estimated (`settleCampusSealed`). A
 * failed response is charged only a cost it reports.
 */
export function campusSealedCost(ok: boolean, usageHeader: string | null): { usd: number } | null {
  for (const part of usageHeader?.split(',') ?? []) {
    const [name, value] = part.split('=', 2).map(s => s.trim());
    if (name === 'cost_usd' && value && Number.isFinite(Number(value)) && Number(value) >= 0) return { usd: Number(value) };
  }
  return ok ? null : { usd: 0 };
}

/**
 * Charge a Campus Pass Sealed request once its ciphertext finishes or is
 * cancelled: its reported cost, or (null) a cautious estimate from the
 * request's declared size, the response bytes that passed and the time since
 * the request was sent, marked as an estimate. The body is piped through a
 * byte counter, never read, parsed or retained, as in `settleOnCompletion`.
 */
export function settleCampusSealed(
  c: Context<AppEnv>, lease: CampusLease | null, response: Response, reported: { usd: number } | null,
  request: { requestBytes: number | (() => number); sentAt: number },
): Response {
  if (!lease) return response;
  const counter = byteCounter();
  const run = () => chargeCampus(c.env, lease,
    reported?.usd ?? estimateCost(c.env, { ...request, responseBytes: counter.bytes() }, Date.now()), reported === null).catch(() => {});
  if (!response.body) { background(c, run()); return response; }
  background(c, response.body.pipeTo(counter.stream.writable).catch(() => {}).then(run));
  return new Response(counter.stream.readable, response);
}

/**
 * Where OpenRouter puts a response's own cost and generation id, as key paths
 * from the root of a JSON document: the body of a non-streaming response, or
 * one SSE event (`response.*` for Responses events). Anything deeper or under
 * an array, such as a decision's `probabilities` or a caller's schema echoed in
 * a Responses object, is someone else's JSON and never matches.
 */
const COST_PATHS = new Set(['usage.cost', 'response.usage.cost']);
const ID_PATHS = new Set(['id', 'response.id']);
/** Longest key or generation id worth remembering; longer strings never match. */
const CAPTURE_MAX = 160;

/**
 * Watch an OpenRouter response for its own `usage.cost` as it passes: the
 * final SSE chunk of a chat completion, `response.completed` or
 * `response.incomplete` in a Responses stream, or the body of a non-streaming
 * response (decisions included). Every chunk is forwarded first and unchanged.
 *
 * A streaming JSON tokenizer tracks only the key path of the current value, so
 * text is scanned character by character and dropped: the only things kept are
 * the open containers' current keys (each at most CAPTURE_MAX characters), the
 * last root-level cost and the first root-level `gen-` id. Model output and
 * echoed caller JSON sit inside strings or below the root paths, so they cannot
 * forge either. A number is taken only once a delimiter ends it, so a stream
 * cut mid-number reports no cost. Outside a document (SSE field names,
 * comments, `[DONE]`) everything but `{` is ignored.
 */
function costTap() {
  const decoder = new TextDecoder();
  let bytes = 0;
  const stack: { array: boolean; key: string | null }[] = [];
  let inString = false, escaped = false, isKey = false, expectKey = false;
  let captured: string | null = null, number: string | null = null;
  let cost: number | null = null, id: string | null = null;
  const valuePath = () => stack.every(f => !f.array && f.key !== null) ? stack.map(f => f.key).join('.') : null;
  const scan = (text: string) => {
    for (const ch of text) {
      if (inString) {
        if (escaped) { escaped = false; captured = null; continue; } // escaped keys and ids never match
        if (ch === '\\') { escaped = true; continue; }
        if (ch === '"') {
          inString = false;
          const top = stack[stack.length - 1];
          if (isKey) { top.key = captured ?? '\u0000'; expectKey = false; }
          else if (captured?.startsWith('gen-') && id === null) id = captured;
          captured = null;
          continue;
        }
        if (captured !== null) captured = captured.length < CAPTURE_MAX ? captured + ch : null;
        continue;
      }
      if (number !== null) {
        if (/[0-9.eE+-]/.test(ch)) { number += ch; continue; }
        const value = Number(number);
        if (Number.isFinite(value) && value >= 0) cost = value;
        number = null;
      }
      if (stack.length === 0) {
        if (ch === '{') { stack.push({ array: false, key: null }); expectKey = true; }
        continue;
      }
      const top = stack[stack.length - 1];
      if (ch === '"') {
        inString = true;
        isKey = !top.array && expectKey;
        const path = isKey ? null : valuePath();
        captured = isKey || (path !== null && ID_PATHS.has(path)) ? '' : null;
      } else if (ch === '{') { stack.push({ array: false, key: null }); expectKey = true; }
      else if (ch === '[') { stack.push({ array: true, key: null }); expectKey = false; }
      else if (ch === '}' || ch === ']') { stack.pop(); expectKey = false; }
      else if (ch === ',') { if (!top.array) { top.key = null; expectKey = true; } }
      else if (ch === ':') expectKey = false;
      else if (/[0-9]/.test(ch)) {
        const path = valuePath();
        if (path !== null && COST_PATHS.has(path)) number = ch;
      }
    }
  };
  const stream = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) { controller.enqueue(chunk); bytes += chunk.byteLength; scan(decoder.decode(chunk, { stream: true })); },
    flush() { scan(decoder.decode()); },
  });
  return { stream, seen: () => ({ cost, id }), bytes: () => bytes };
}

/**
 * A generation's cost from OpenRouter's metadata (`GET /generation`), for a
 * stream that ended before its final usage chunk (a client disconnect). The
 * pool key is billed for what was generated, so look it up rather than charge
 * nothing. Metadata only; null while unknown.
 */
async function generationCost(env: Bindings, poolKey: string, id: string): Promise<number | null> {
  try {
    const res = await fetch(`${OPENROUTER_API}/generation?id=${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${poolKey}` }, redirect: 'manual', signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) { await res.body?.cancel(); return null; }
    const cost = (await res.json() as { data?: { total_cost?: unknown } }).data?.total_cost;
    return typeof cost === 'number' && Number.isFinite(cost) && cost >= 0 ? cost : null;
  } catch { return null; }
}

/**
 * Charge a Campus Pass OpenRouter request its own cost once the body ends or
 * is cancelled (see `costTap`). Without a final cost but with a generation id,
 * try `GET /generation` twice after the settle delay. If a successful
 * response's cost is still unknown, it is charged a cautious estimate from the
 * request's declared size, the response bytes that passed and the time since
 * the request was sent (`estimateCost`), marked as one; a failed response
 * without a cost is charged nothing. Without a lease the response is returned
 * unchanged.
 */
export function settleCampusOpenRouter(
  c: Context<AppEnv>, lease: CampusLease | null, response: Response, poolKey: string,
  request: { requestBytes: number | (() => number); sentAt: number },
): Response {
  if (!lease) return response;
  const tap = costTap();
  const run = async () => {
    const endedAt = Date.now(); // the duration ends with the body, not after the lookups below
    let { cost, id } = tap.seen();
    const lookup = cost === null && id !== null;
    if (lookup) {
      // Free the slot now; the lookup waits on OpenRouter, not on the client.
      await call(c.env, lease.meter, { op: 'release', lease: lease.lease });
      const delayMs = settleDelay(c.env, GENERATION_LOOKUP_MS);
      for (let attempt = 0; attempt < 2 && cost === null; attempt++) {
        if (delayMs > 0) await new Promise(resolve => setTimeout(resolve, delayMs));
        cost = await generationCost(c.env, poolKey, id!);
      }
    }
    const estimated = cost === null && response.ok;
    if (estimated) cost = estimateCost(c.env, { ...request, responseBytes: tap.bytes() }, endedAt);
    await chargeCampus(c.env, lease, cost, estimated, lookup);
  };
  if (!response.body) { background(c, run().catch(() => {})); return response; }
  background(c, response.body.pipeTo(tap.stream.writable).catch(() => {}).then(run).catch(() => {}));
  return new Response(tap.stream.readable, response);
}

/** `/campus-pass` and `/v1/auth/key` meters for an address. Read-only; null when unknown. */
export async function inspectCampusMeters(env: Bindings, ip: string) {
  const limits = parseCampusLimits(env), now = Date.now();
  const meter = await campusMeterName(env, ip, now);
  if (!limits || !env.ACCOUNT_ALLOWANCES || !meter || estimateRates(env) === null) return null;
  const s = await call<Inspected>(env, meter, { op: 'inspect', now });
  return s && { meters: meterView(s, limits), estimated_usd: s.week.estimated_usd ?? 0 };
}
