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
 * cursor). Both backends draw on the same meters:
 *
 * - OpenRouter: `GET /auth/key`, `data.usage`, in USD.
 * - Tinfoil (Sealed): `POST /api/billing/usage/key?time=all`, read with the
 *   admin key for this one key, converted to integer nanodollars. The Sealed
 *   body is ciphertext and is never read; the counter is the only cost source.
 *   Tinfoil shows a cost 0.3 to 3 s after a response ends (measured
 *   2026-12-11), hence a longer settle delay.
 *
 * The cursor makes
 * settlement self-correcting: a missed or late cost is picked up by the next
 * settlement for that key. A key with no cursor (existing keys at rollout, a
 * freshly minted or healed key) is baselined before forwarding, so historical
 * spend is never debited. If that baseline cannot be read and stored, the
 * request is refused (503) rather than relayed unmetered.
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
 * and a SHA-256 of each provider key with its last counter reading. Never
 * request or response content, never a provider secret. Bodies are piped
 * through unread. App tokens and sandbox credentials draw from their owner's
 * account because every keyed caller resolves to the owner's `user_keys` row.
 *
 * Disabled unless ALLOWANCES_ENABLED is exactly "true"; then every helper here
 * is a no-op and the request path is unchanged.
 */

import type { Context } from 'hono';
import type { AppEnv, Bindings } from './types';
import type { AuthResult } from './utils/auth';
import { OPENROUTER_API } from './constants';
import { getTinfoilLifetimeNanos } from './tinfoil';

export const SESSION_MS = 5 * 60 * 60 * 1000;
/** A lost settlement cannot hold a concurrency slot longer than this. */
const LEASE_MS = 15 * 60 * 1000;
/**
 * Wait before reading the counter after a response ends. OpenRouter's `usage`
 * may lag completion; how long is unqualified. Tinfoil billing lagged 0.3–3 s
 * in 8 of 8 measured requests. A reading that is still behind is harmless,
 * because the next settlement for the key picks up the rest.
 */
const SETTLE_DELAY_MS = { openrouter: 2000, tinfoil: 4000 } as const;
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
  week: { id: string; usd: number };
  /** Lease id -> expiry (ms). */
  leases: Record<string, number>;
  /**
   * SHA-256 of a provider key -> its last lifetime spend reading, in the
   * backend's own unit (USD for OpenRouter, integer nanodollars for Tinfoil).
   */
  cursors: Record<string, number>;
}

interface Limits { session: number; weekly: number; concurrency: number }

type Op =
  | { op: 'admit'; now: number; keyHash: string; limits: Limits }
  | { op: 'baseline'; keyHash: string; reading: number }
  | { op: 'release'; lease: string }
  /** `perUsd`: reading units per dollar (1 for OpenRouter, 1e9 for Tinfoil). */
  | { op: 'settle'; now: number; keyHash: string; reading: number | null; perUsd: number }
  | { op: 'inspect'; now: number };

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
 * One instance per account email. Every operation is storage-only (no outside
 * fetch), so the input gate makes each one atomic. Time always comes from the
 * Worker, which lets harnesses advance it.
 */
export class AccountAllowance {
  constructor(private state: DurableObjectState, private env: Bindings) {}

  async fetch(req: Request): Promise<Response> {
    let body: Op;
    try { body = await req.json() as Op; } catch { return Response.json({ error: 'bad request' }, { status: 400 }); }
    const stored = await this.state.storage.get<MeterState>('state');
    if (body.op === 'inspect') {
      // Read-only: the rolled view is computed, never written back.
      const s = stored ? structuredClone(stored) : emptyState(body.now);
      roll(s, body.now);
      return Response.json({ session: s.session, week: s.week, in_flight: Object.keys(s.leases).length });
    }
    const s = stored ?? emptyState('now' in body ? body.now : 0);
    if (body.op === 'admit') {
      const { now, limits } = body;
      const changed = roll(s, now) || !stored;
      let rejection: Rejection | null = null;
      if (s.week.usd >= limits.weekly) rejection = { meter: 'weekly', resets_at: weekEnd(s.week.id) };
      else if (s.session.start !== null && s.session.usd >= limits.session)
        rejection = { meter: 'session', resets_at: s.session.start + SESSION_MS };
      else if (Object.keys(s.leases).length >= limits.concurrency) rejection = { meter: 'concurrency' };
      if (rejection) {
        // An exhausted client retrying in a loop should not cost a write per 429.
        if (changed) await this.state.storage.put('state', s);
        return Response.json({ rejection });
      }
      s.session.start ??= now;
      const lease = crypto.randomUUID();
      s.leases[lease] = now + LEASE_MS;
      await this.state.storage.put('state', s);
      return Response.json({ lease, needsBaseline: !(body.keyHash in s.cursors) });
    }
    if (body.op === 'baseline') {
      // First reading wins; a concurrent request's later baseline must not move it.
      if (!(body.keyHash in s.cursors)) {
        this.setCursor(s, body.keyHash, body.reading);
        await this.state.storage.put('state', s);
      }
      return Response.json({ ok: true });
    }
    if (body.op === 'release') {
      // The concurrency slot frees when the body ends, not after the counter read.
      if (body.lease in s.leases) {
        delete s.leases[body.lease];
        await this.state.storage.put('state', s);
      }
      return Response.json({ ok: true });
    }
    if (body.op === 'settle') {
      const { now, keyHash, reading, perUsd } = body;
      roll(s, now);
      let debit = 0;
      if (reading !== null) {
        const cursor = s.cursors[keyHash];
        if (cursor === undefined) this.setCursor(s, keyHash, reading);
        else if (reading > cursor) {
          debit = (reading - cursor) / (perUsd > 0 ? perUsd : 1);
          this.setCursor(s, keyHash, reading);
          s.week.usd = round(s.week.usd + debit);
          // The session is charged only while open; a settlement never opens one.
          if (s.session.start !== null) s.session.usd = round(s.session.usd + debit);
        }
      }
      await this.state.storage.put('state', s);
      return Response.json({ debit });
    }
    return Response.json({ error: 'unknown op' }, { status: 400 });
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

// ── Worker side ────────────────────────────────────────────────────

function parseLimits(env: Bindings): Limits | null {
  const session = Number(env.ACCOUNT_SESSION_USD), weekly = Number(env.ACCOUNT_WEEKLY_USD);
  const concurrency = Number(env.INFERENCE_CONCURRENCY);
  if (!Number.isFinite(session) || !Number.isFinite(weekly) || !(session > 0) || !(weekly > 0)
    || !Number.isInteger(concurrency) || concurrency < 1) return null;
  return { session, weekly, concurrency };
}

async function call<T>(env: Bindings, email: string, op: Op): Promise<T | null> {
  try {
    const ns = env.ACCOUNT_ALLOWANCES!;
    const res = await ns.get(ns.idFromName(email)).fetch('https://allowance/', { method: 'POST', body: JSON.stringify(op) });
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

/** The key's lifetime spend, or null when unreadable. Metadata only. */
async function readCounter(env: Bindings, backend: MeteredBackend, secret: string, timeoutMs = 8000): Promise<number | null> {
  if (backend === 'tinfoil') return getTinfoilLifetimeNanos(secret, env, timeoutMs);
  try {
    const res = await fetch(`${OPENROUTER_API}/auth/key`, {
      headers: { Authorization: `Bearer ${secret}` }, redirect: 'manual', signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) { await res.body?.cancel(); return null; }
    const usage = (await res.json() as { data?: { usage?: unknown } }).data?.usage;
    return typeof usage === 'number' && Number.isFinite(usage) && usage >= 0 ? usage : null;
  } catch { return null; }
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

/** An admitted request's handle for settlement. */
export interface AllowanceLease { email: string; lease: string; backend: MeteredBackend }

/**
 * Whether this caller's inference draws on the account meters. Campus Pass
 * keeps its own counter until part 3; with allowances off, every lane keeps its
 * legacy limit (Sealed: SEALED_RPD_LIMIT).
 */
export function meteredCaller(env: Bindings, auth: AuthResult): boolean {
  return allowancesEnabled(env) && !auth.isCampusMode && !!auth.userKeyRow;
}

async function admit(
  c: Context<AppEnv>, auth: AuthResult, secret: string, backend: MeteredBackend, lane: object,
): Promise<AllowanceLease | Response | null> {
  if (!meteredCaller(c.env, auth)) return null;
  const limits = parseLimits(c.env);
  const unavailable = () => c.json({ error: { code: 503,
    message: 'Usage allowances are temporarily unavailable. This is a BayLeaf-side problem; please retry shortly.', ...lane } }, 503);
  if (!limits || !c.env.ACCOUNT_ALLOWANCES) return unavailable();
  const email = auth.userKeyRow!.email, hash = await keyHash(secret, backend), now = Date.now();
  const admitted = await call<{ lease?: string; needsBaseline?: boolean; rejection?: Rejection }>(
    c.env, email, { op: 'admit', now, keyHash: hash, limits });
  if (!admitted) return unavailable();
  if (admitted.rejection) return rejectionResponse(c, auth, admitted.rejection, limits, now, lane);
  if (admitted.needsBaseline) {
    // Read before forwarding so earlier spend on this key is never debited.
    // Fail closed: relaying without a baseline would leave every request made
    // until the counter is readable again unmetered (a zero reading is valid).
    const reading = await readCounter(c.env, backend, secret);
    const stored = reading !== null && await call(c.env, email, { op: 'baseline', keyHash: hash, reading });
    if (!stored) {
      await call(c.env, email, { op: 'release', lease: admitted.lease! });
      return unavailable();
    }
  }
  return { email, lease: admitted.lease!, backend };
}

/**
 * Admit a keyed standard-inference request, or return the 429/503 to send.
 * Returns null when allowances do not apply (see `meteredCaller`). Call after
 * the provider credential is resolved and immediately before forwarding.
 */
export function admitStandard(c: Context<AppEnv>, auth: AuthResult, secret: string) {
  return admit(c, auth, secret, 'openrouter', {});
}

/**
 * Admit a keyed Sealed request against the same meters, or return the 429/503
 * to send (Sealed error shape). Needs only the caller and their Tinfoil key,
 * never the ciphertext body, which stays unread.
 */
export function admitSealed(c: Context<AppEnv>, auth: AuthResult, tinfoilSecret: string) {
  return admit(c, auth, tinfoilSecret, 'tinfoil', { lane: 'sealed' });
}

function background(c: Context<AppEnv>, work: Promise<unknown>) {
  try { c.executionCtx.waitUntil(work); } catch { void work; }
}

/**
 * Per-backend default; ALLOWANCE_SETTLE_DELAY_MS overrides every backend and
 * exists for harnesses (production leaves it unset).
 */
function settleDelay(env: Bindings, backend: MeteredBackend): number {
  const raw = env.ALLOWANCE_SETTLE_DELAY_MS?.trim(), parsed = Number(raw);
  return raw && Number.isFinite(parsed) && parsed >= 0 ? parsed : SETTLE_DELAY_MS[backend];
}

async function settleReading(env: Bindings, email: string, backend: MeteredBackend, secret: string, reading: number | null) {
  await call(env, email, { op: 'settle', now: Date.now(), keyHash: await keyHash(secret, backend), reading, perUsd: PER_USD[backend] });
}

async function settle(env: Bindings, lease: AllowanceLease, secret: string) {
  await call(env, lease.email, { op: 'release', lease: lease.lease });
  const delayMs = settleDelay(env, lease.backend);
  if (delayMs > 0) await new Promise(resolve => setTimeout(resolve, delayMs));
  await settleReading(env, lease.email, lease.backend, secret, await readCounter(env, lease.backend, secret));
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
  if (lease) await call(env, lease.email, { op: 'release', lease: lease.lease });
}

/**
 * Debit a Tinfoil key's unsettled spend immediately before BayLeaf deletes it,
 * because deletion erases the key from every billing view. No settle delay,
 * never throws, and the whole operation (read and debit) is cut off after
 * PRE_DELETE_READ_MS: a failure or stall loses that spend but must not hold up
 * the delete. A no-op unless allowances are on. Spend posting after this read
 * (a request still finishing on the old key) is lost.
 */
export async function settleBeforeDelete(email: string, tinfoilSecret: string, env: Bindings): Promise<void> {
  if (!allowancesEnabled(env) || !env.ACCOUNT_ALLOWANCES) return;
  const work = (async () => {
    const reading = await readCounter(env, 'tinfoil', tinfoilSecret, PRE_DELETE_READ_MS);
    if (reading !== null) await settleReading(env, email, 'tinfoil', tinfoilSecret, reading);
  })().catch(() => { /* the delete proceeds regardless */ });
  let timer = 0;
  await Promise.race([work, new Promise<void>(resolve => { timer = setTimeout(resolve, PRE_DELETE_READ_MS) as unknown as number; })]);
  clearTimeout(timer);
}

/** `/usage` meters. Read-only: no lease, baseline or write. Null when unknown. */
export async function inspectMeters(env: Bindings, email: string) {
  const limits = parseLimits(env);
  if (!limits || !env.ACCOUNT_ALLOWANCES) return null;
  const now = Date.now();
  const s = await call<{ session: MeterState['session']; week: MeterState['week'] }>(env, email, { op: 'inspect', now });
  if (!s) return null;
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
