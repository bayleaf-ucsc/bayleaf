/**
 * Backend credential acquisition for the request path.
 *
 * `resolveAuth` establishes *who* is calling; this establishes *which upstream
 * credential* to call with. They are deliberately separate, because most routes
 * need only the former: `/sandbox/*`, `/web/*`, and `/.well-known/*` all
 * authenticate users without touching an inference provider. Folding credential
 * acquisition into `resolveAuth` would mint an OpenRouter key for a user whose
 * only ever request was a sandbox exec, which is exactly what migration 0005
 * decoupled.
 *
 * Two auth modes resolve differently:
 *
 * - **Keyed users** get a per-user key from D1, minted on first use of that
 *   backend (`ensureBackendKey`). Healable, because the credential lives in a
 *   row we can rewrite.
 * - **Campus Pass** users have no email and therefore no row, so they share a
 *   pool credential from the environment. **Not healable**: an env var cannot be
 *   rewritten from the request path, so a dead pool key is an operator problem,
 *   not something the Worker can repair. `sendWithHeal` reflects that by
 *   returning the upstream error unchanged when there is no row.
 */

import type { AuthResult } from './auth';
import type { Bindings, UserKeyRow } from '../types';
import { type BackendKind, ensureBackendKey, healBackendKey } from '../provision';
import { allowancesEnabled } from '../allowances';

/** A credential plus what is needed to replace it if the provider rejects it. */
export interface BackendCredentialHandle {
  secret: string;
  kind: BackendKind;
  /** The row to rewrite when healing; null for Campus Pass (env-held pool key). */
  row: UserKeyRow | null;
}

/** Which binding holds the shared Campus Pass credential for each backend. */
const CAMPUS_POOL_BINDING: Record<BackendKind, 'CAMPUS_POOL_KEY' | 'CAMPUS_SEALED_KEY'> = {
  openrouter: 'CAMPUS_POOL_KEY',
  tinfoil: 'CAMPUS_SEALED_KEY',
};

/**
 * Get the upstream credential this caller should use for a given backend,
 * minting a per-user key if they have none yet.
 *
 * Returns null when no credential could be obtained: an unconfigured campus
 * pool key, a keyed caller with no row, or a failed mint. Callers should treat
 * that as a 503 rather than falling back to another credential — silently
 * substituting a shared key for a per-user one would break the per-user
 * attribution the whole scheme exists to provide.
 */
export async function resolveBackendCredential(
  auth: AuthResult,
  kind: BackendKind,
  env: Bindings,
): Promise<BackendCredentialHandle | null> {
  if (auth.isCampusMode) {
    const secret = env[CAMPUS_POOL_BINDING[kind]];
    return secret ? { secret, kind, row: null } : null;
  }

  if (!auth.userKeyRow) return null;

  const cred = await ensureBackendKey(auth.userKeyRow, kind, env);
  return cred ? { secret: cred.secret, kind, row: cred.row } : null;
}

/**
 * Perform an upstream call, healing the credential once if it is rejected.
 *
 * The inference path trusts the credential stored in D1 rather than validating
 * it first — for Tinfoil a liveness check is not even possible without
 * enumerating the whole org's keys, and for OpenRouter it would add a
 * round-trip to every request. The cost of that choice is that a stale
 * credential is discovered by *using* it, so one inline retry converts what
 * would be a user-visible 401 into a transparent recovery.
 *
 * `send` must be replayable. That is a real constraint, not a formality: a
 * caller that has already consumed the client's request body cannot re-send it,
 * which is why the `/v1/*` streaming passthrough does not use this helper.
 *
 * `send` must also target an upstream path BayLeaf chose, never one the caller
 * chose. A 401 only means "dead credential" for a request the credential is
 * entitled to make. On a caller-chosen path (OpenRouter's management-only
 * `/keys`, for example) a perfectly valid key gets 401, and every heal mints a
 * fresh daily budget while the old key keeps its spend. That is why the
 * `/v1/*` POST catch-all forwards without healing despite having a replayable
 * body (regressed once, in 277ed95; `npm run test:grants` now guards it).
 *
 * OpenRouter returns 403 for an exhausted per-key daily spend cap, as well as
 * other valid-key denials. Never heal an OpenRouter 403: doing so creates a new
 * $5/day key and lets the caller spend again. Its invalid/revoked-key response
 * is 401. Tinfoil can reject an invalid credential with 401 or 403. A 429 or
 * 5xx says nothing about either credential's validity.
 */
export async function sendWithHeal(
  handle: BackendCredentialHandle,
  env: Bindings,
  send: (secret: string) => Promise<Response>,
): Promise<Response> {
  const res = await send(handle.secret);
  if (res.status !== 401 && (handle.kind !== 'tinfoil' || res.status !== 403)) return res;

  // Campus Pass: pool key lives in env, so there is nothing to rewrite.
  if (!handle.row) return res;

  const healed = await healBackendKey(handle.row, handle.kind, handle.secret, env);
  if (!healed) return res;

  return send(healed.secret);
}

/**
 * OpenRouter's refusal when a key's own limit is spent: 403 with
 * `Key limit exceeded (<period> limit)`. The daily form is observed in
 * production (`evidence/testing.md`); weekly and monthly follow the same shape
 * in OpenRouter's limits documentation (`limit_reset` is daily, weekly or
 * monthly; windows are UTC, weeks start Monday). A lifetime cap ("total") is
 * not a reset window and is left as is.
 */
const KEY_CAP = /^Key limit exceeded \((daily|weekly|monthly) limit\)(?:[.!]|\s|$)/i;

/** When an OpenRouter key-cap window rolls over (UTC, per OpenRouter). */
const CAP_RESET = { daily: 'at midnight UTC', weekly: 'Monday 00:00 UTC', monthly: 'on the 1st of the month, 00:00 UTC' } as const;

/**
 * Translate OpenRouter's key-cap refusal only. A bare 403 can also mean a
 * policy denial. Inspect a bounded copy of the error (at most 4 KiB), never a
 * successful completion or stream. Preserve all other responses.
 *
 * With dollar allowances on, the key's cap is BayLeaf's circuit breaker (about
 * 2x the weekly allowance), not the person's allowance, which the meters
 * enforce before the request is sent; say so rather than call it the allowance.
 */
export async function explainStandardAllowance(res: Response, auth: AuthResult, env: Bindings): Promise<Response> {
  if (res.status !== 403 || !res.body || !res.headers.get('Content-Type')?.includes('application/json')) return res;
  const reader = res.clone().body!.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let bytes = 0;
  let period: keyof typeof CAP_RESET;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 4096) return res;
      text += decoder.decode(value, { stream: true });
    }
    const error = JSON.parse(text + decoder.decode())?.error;
    const match = error?.code === 403 && typeof error.message === 'string' ? KEY_CAP.exec(error.message) : null;
    if (!match) return res;
    period = match[1].toLowerCase() as keyof typeof CAP_RESET;
  } catch {
    return res;
  } finally {
    // Cancellation of a tee branch can wait for the other branch to finish.
    void reader.cancel().catch(() => {});
  }
  void res.body.cancel().catch(() => {});
  const owner = auth.isCampusMode ? 'The shared Campus Pass pool’s'
    : auth.credential === 'grant' ? 'The app token creator’s' : 'Your API account’s';
  const alternative = auth.isCampusMode ? ' Sign in with UCSC for a free API key at https://api.bayleaf.dev/.' : '';
  const resets = `It resets ${CAP_RESET[period]}.`;
  const message = allowancesEnabled(env)
    ? `${owner} Standard inference reached BayLeaf’s ${period} safety ceiling on its OpenRouter key. This is a backstop against runaway spending, not your allowance. ${resets} Web tools still work if your access permits them.${alternative}`
    : `${owner} Standard ${period} spending allowance is used up. ${resets} Web tools still work if your access permits them.${alternative}`;
  return Response.json({ error: { code: 403, message } },
    { status: 403, headers: { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' } });
}
