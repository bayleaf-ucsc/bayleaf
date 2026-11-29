/**
 * Auth Resolution Utility
 *
 * Shared logic for resolving *identity* across proxy, sandbox, and web routes.
 * Handles Campus Pass and Bayleaf proxy tokens (D1).
 *
 * Raw OpenRouter keys (`sk-or-...`) supplied by the user are NOT accepted:
 * BayLeaf tags `user` for attribution and meters traffic through managed
 * credentials. Forwarding a user-supplied OR key would bypass those controls.
 * Keyed users provision a `sk-bayleaf-` token; on-campus users use Campus Pass.
 *
 * **This resolves who is calling, not what credential to call upstream with.**
 * Backend credentials come from `utils/backend.ts`, and the split is load-bearing
 * rather than tidiness: of the five route files that call `resolveAuth`, only
 * `proxy.ts` and `sealed.ts` need an inference credential at all. `sandbox.ts`,
 * `web.ts`, and `wellknown.ts` authenticate users without touching a provider.
 * Since migration 0005 mints provider keys on first use, returning a credential
 * from here would mint an OpenRouter key for a user whose only request was ever
 * a sandbox exec.
 */

import type { Context } from 'hono';
import type { AppEnv, UserKeyRow } from '../types';
import { BAYLEAF_TOKEN_PREFIX } from '../constants';
import { getAuthIP, isCampusPassEligible } from './ip';
import { GRANT_PREFIX, guardGrant } from '../grants';
import { SANDBOX_TOKEN_PREFIX, authenticateSandboxCredential } from '../sandboxCredentials';
import { recordUserActivity, USER_ACTIVITY_COLUMNS } from '../userActivity';

export interface AuthResult {
  isCampusMode: boolean;
  /** Which credential kind authenticated the caller; reported by GET /whoami. */
  credential: 'key' | 'sandbox' | 'grant' | 'campus';
  userEmail: string | null;
  /**
   * Populated if auth was via a Bayleaf token. Its absence is what marks a
   * caller as unhealable in `utils/backend.ts`: Campus Pass credentials live in
   * env, not in a row we can rewrite.
   */
  userKeyRow?: UserKeyRow;
  clientIp: string | null;  // CF-Connecting-IP (or dev loopback); null if absent. Used for Campus Pass RPD.
}

/**
 * Resolve the auth credentials for a proxied request.
 * Returns an AuthResult on success, or a Response (error) on failure.
 */
export async function resolveAuth(
  c: Context<AppEnv>,
): Promise<AuthResult | Response> {
  const authHeader = c.req.header('Authorization');
  const providedKey = authHeader?.replace(/^Bearer\s+/i, '').trim();
  const clientIp = getAuthIP(c.req.raw, c.env);

  if (providedKey?.startsWith(GRANT_PREFIX)) {
    if (!c.get('grantOwner')) {
      const rejection = await guardGrant(c, providedKey);
      if (rejection) return rejection;
    }
    const row = c.get('grantOwner')!;
    await recordUserActivity(row.email, c.env, row.user_last_active_at);
    return { isCampusMode: false, credential: 'grant', userEmail: row.email, userKeyRow: row, clientIp };
  }

  // If no key, empty key, or "campus" token, check for campus access
  if (!providedKey || providedKey === '' || providedKey.toLowerCase() === 'campus') {
    if (isCampusPassEligible(c.req.raw, c.env)) {
      return {
        isCampusMode: true,
        credential: 'campus',
        userEmail: null,
        clientIp,
      };
    }
    return c.json({
      error: {
        message: 'Campus Pass works only on the UCSC campus network. Off campus, sign in with UCSC at https://api.bayleaf.dev/ to get a free API key.',
        code: 401,
      },
    }, 401);
  }

  if (providedKey.startsWith(SANDBOX_TOKEN_PREFIX)) {
    const row = await authenticateSandboxCredential(c.env, providedKey);
    if (!row) return c.json({ error: { message: 'Invalid or revoked sandbox access.', code: 401 } }, 401);
    await recordUserActivity(row.email, c.env, row.user_last_active_at);
    return { isCampusMode: false, credential: 'sandbox', userEmail: row.email, userKeyRow: row, clientIp };
  }

  // Bayleaf proxy token — resolve via D1. Stored in plaintext, unlike grant and
  // sandbox credentials (hashed): the dashboard's Copy button and the claim flow
  // re-deliver the existing key, which a hash cannot do. Accepted cost: a leaked
  // D1 export yields working keys (revocable from the dashboard).
  if (providedKey.startsWith(BAYLEAF_TOKEN_PREFIX)) {
    const row = await c.env.DB.prepare(
      `SELECT ${USER_ACTIVITY_COLUMNS} FROM user_keys WHERE bayleaf_token = ? AND revoked = 0`,
    ).bind(providedKey).first<UserKeyRow>();

    if (!row) {
      return c.json({
        error: {
          message: 'Invalid or revoked API key.',
          code: 401,
        },
      }, 401);
    }

    await recordUserActivity(row.email, c.env, row.user_last_active_at);
    // Note: no provider credential is read here. `or_key_secret` may legitimately
    // be NULL on a valid, active row — a user who has a token but has not yet
    // used an inference backend. Routes that need one call
    // `resolveBackendCredential`, which mints on demand.
    return {
        isCampusMode: false,
        credential: 'key',
        userEmail: row.email,
        userKeyRow: row,
        clientIp,
      };
  }

  // Anything else (including raw sk-or- keys) is rejected. BayLeaf only
  // accepts its own sk-bayleaf- tokens or Campus Pass; user-supplied OR
  // keys are not a supported path because they bypass user-field tagging
  // and budget enforcement.
  return c.json({
    error: {
      message: 'Unsupported API key. Use a BayLeaf-issued key (sk-bayleaf-...) or Campus Pass. Provision a free key at https://api.bayleaf.dev/.',
      code: 401,
    },
  }, 401);
}
