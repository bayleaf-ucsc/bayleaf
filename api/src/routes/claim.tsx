/**
 * Claim-code device flow.
 *
 * A generic browser-mediated handshake that lets an untrusted process running
 * in a terminal acquire the user's existing BayLeaf API key, gated by a
 * one-time approval in a logged-in browser session, without the key ever
 * crossing a screen-visible channel. Modeled on OAuth 2.0 device authorization
 * grant (RFC 8628).
 *
 * Two-code design (this is the screen-share-safe property):
 *
 *   user_code    Short, human-readable (XXXX-XXXX). Displayed in the user's
 *                terminal and on the browser approval page so they can
 *                visually verify they're approving the same session that
 *                their terminal initiated. Appears in the claim_url shared
 *                with the browser. Carries no entropy of cryptographic value.
 *   device_code  Long (128-bit), high-entropy hex string. Held by the polling
 *                terminal as its bearer credential against /poll. Never
 *                displayed to the user, never appears in the browser URL,
 *                never appears on screen during a live demo.
 *
 * An attacker who watches a screen share sees only the user_code. They can
 * use it to *visit* the approval page (and might try social engineering),
 * but they cannot poll for the resulting key without the device_code, which
 * stays in the legitimate terminal's process memory the entire time.
 *
 * Endpoints:
 *
 *   POST /auth/claim/initiate
 *     Public. Body: { client?: string } (free-form short label, e.g. "OpenCode").
 *     Returns: { device_code, user_code, claim_url, expires_in, poll_interval }.
 *     Writes one expiring D1 row, indexed by both codes.
 *
 *   GET /auth/claim?c=USER_CODE
 *     Browser-facing. Looks up via the user_code index, then the canonical
 *     record. If the user is not signed in, redirects through /login with a
 *     return-to-here cookie. If signed in, renders an approval page showing
 *     the requesting client's name, the user_code (which the user verifies
 *     matches their terminal), the user's identity, and the requesting IP's
 *     rough origin. Submits to /auth/claim/approve via POST with a CSRF token.
 *
 *   POST /auth/claim/approve
 *     Browser-facing. Session-required, CSRF-checked. Body: form-encoded
 *     user_code + token + action (approve|deny). On approve, fetches (or
 *     mints) the user's existing sk-bayleaf-... token and marks the row
 *     approved. On deny, sets status 'denied'. The token stays in user_keys.
 *
 *   GET /auth/claim/poll?d=DEVICE_CODE
 *     Public. Looks up the canonical record directly by device_code. Returns:
 *       202 { status: "pending" }
 *       200 { status: "approved", key: "sk-bayleaf-..." }  (then deletes row)
 *       410 { status: "denied" }                            (then deletes row)
 *       404 { status: "expired" }
 *
 * D1 row:
 *   ClaimRecord = {
 *     status: 'pending' | 'approved' | 'denied',
 *     user_code: string,             // for cross-reference / cleanup
 *     client: string,                // sanitized requesting client name
 *     created_at: number,            // ms since epoch (initiate time)
 *     initiator_ip: string | null,   // CF-Connecting-IP at initiate time
 *     initiator_country: string | null, // normalized CF-IPCountry / request.cf.country
 *     initiator_asn: number | null,  // request.cf.asn at initiate time (0024)
 *     initiator_network: string | null, // request.cf.asOrganization (0024)
 *     expires_at: number,            // ms since epoch
 *     approved_by: string | null,    // email of approving user
 *     approved_token_hash: string | null, // fingerprint at approval (0027)
 *   }
 *
 * Security notes:
 *
 * - The device_code is the bearer credential against /poll. 128 bits of
 *   entropy (32 hex chars) makes guessing irrelevant within the 10-min TTL.
 * - The user_code is decorative for the polling channel: knowing it gives
 *   an attacker no ability to retrieve the key (they'd need to guess the
 *   device_code as well, which they can't observe and can't brute-force).
 * - The CSRF token on the approve form is a HMAC over (user_code, email,
 *   action) signed with OIDC_CLIENT_SECRET. An attacker who tricks a logged-in
 *   user into visiting a malicious URL cannot forge the form submission.
 * - One-shot delivery: GET /auth/claim/poll conditionally deletes the row as soon
 *   as it returns the key (or on deny). A second poll returns 404 expired.
 * - Existing-key delivery: we hand back the user's current dashboard key. If
 *   they don't have one yet, we mint one (same code path as POST /key).
 *   Revocation from the dashboard invalidates the key everywhere it's used.
 * - Attacker-initiated phishing (RFC 8628 §5.4): the two codes stop someone who
 *   only watches the user_code, not someone who *starts* the claim and sends the
 *   victim its claim_url. That attacker holds the device_code. Defences here:
 *   the attacker-chosen client label never heads the page; the page compares
 *   where the claim started with where it is being approved (utils/claimOrigin);
 *   a different network or country requires an explicit, server-checked
 *   confirmation; and claim creation is rate-limited per IP to bound bulk link
 *   minting. Residual risk: an attacker on the victim's own network (same IP or
 *   ASN, e.g. one campus NAT) gets no extra prompt, and a coached victim can
 *   still tick the box. Cross-device approval (Pouch's QR code) stays supported.
 */

import { Hono } from 'hono';
import { html } from 'hono/html';
import type { Context } from 'hono';
import type { AppEnv, Session } from '../types';
import { getSession } from '../utils/session';
import { ensureUserRow } from '../provision';
import { hash } from '../grants';
import { renderPage, ErrorPage } from '../templates/layout';
import { setCookie, getCookie, deleteCookie } from 'hono/cookie';
import { bucketKey } from '../utils/ip';
import {
  compareOrigins, describeOrigin, needsOriginConfirmation, normalizeCountry, originOf,
  type NetworkOrigin, type OriginMatch,
} from '../utils/claimOrigin';

export const claimRoutes = new Hono<AppEnv>();

// ── Configuration ────────────────────────────────────────────────

/** Claim lifetime (must align with `expires_in` we return to clients). */
const CLAIM_TTL_SECONDS = 600;

/** Poll interval we ask polling clients to honor (informational). */
const POLL_INTERVAL_SECONDS = 1;

/** Max length of the user-supplied client label, after sanitization. */
const CLIENT_LABEL_MAX_LEN = 40;

/** Default client label if the caller doesn't supply one. */
const DEFAULT_CLIENT_LABEL = 'a coding agent';

/** Cookie name for "where to send the user after they sign in" (claim flow only). */
const RETURN_TO_COOKIE = 'claim_return_to';

/** Device-code cookie used by shell-free OpenCode onboarding. */
const CURL_DEVICE_COOKIE = 'bayleaf_claim_device';

// ── Types ────────────────────────────────────────────────────────

type ClaimStatus = 'pending' | 'approved' | 'denied';

interface ClaimRecord {
  device_code: string;
  status: ClaimStatus;
  user_code: string;
  client: string;
  created_at: number;
  expires_at: number;
  initiator_ip: string | null;
  initiator_country: string | null;
  approved_by: string | null;
  approved_token_hash: string | null;
  curl_platform: 'windows' | 'unix' | null;
  // Migration 0024. Null for older rows and when the edge omits the fields.
  initiator_asn?: number | null;
  initiator_network?: string | null;
}

/** Where a stored claim started, in the same shape as a live request origin. */
function initiatorOrigin(record: ClaimRecord): NetworkOrigin {
  return {
    ip: record.initiator_ip,
    // Stored raw from CF-IPCountry; normalize like a live origin (drops XX/T1).
    country: normalizeCountry(record.initiator_country),
    asn: record.initiator_asn ?? null,
    network: record.initiator_network ?? null,
  };
}

/**
 * Per-IP flood bound on creating claims. Returns a 429 response when the
 * caller is over the limit, or null to continue. No binding (tests, local
 * dev) means no limit; a missing client IP shares one bucket.
 */
async function claimRateLimited(c: Context<AppEnv>): Promise<Response | null> {
  const limiter = c.env.CLAIM_INITIATE_LIMIT;
  if (!limiter) return null;
  const ip = c.req.header('CF-Connecting-IP');
  const { success } = await limiter.limit({ key: `claim:${ip ? bucketKey(ip) : 'unknown'}` });
  if (success) return null;
  c.header('Retry-After', '60');
  return c.json({ error: 'Too many sign-in requests from this network. Wait a minute and try again.' }, 429);
}

// ── Helpers ──────────────────────────────────────────────────────

/**
 * Generate a short, human-readable user code: 8 Crockford-base32 chars
 * formatted as ABCD-1234. Crockford's alphabet (no I, L, O, U) keeps it
 * unambiguous when read off a screen. This carries ~40 bits of entropy,
 * which is ample for collision-free uniqueness among currently-pending
 * claims under a 10-minute TTL but is *not* the polling credential.
 */
function generateUserCode(): string {
  const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += alphabet[bytes[i] % 32];
  }
  return `${out.slice(0, 4)}-${out.slice(4)}`;
}

/**
 * Generate the device code: 32 lowercase hex chars (128 bits of entropy).
 * This is the bearer credential the polling terminal uses against /poll;
 * never displayed on screen, never appears in any URL the user opens.
 */
function generateDeviceCode(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Normalize a user code from URL/form input (uppercase, strip whitespace). */
function normalizeUserCode(raw: string): string {
  return raw.trim().toUpperCase();
}

/** Light validation on a user code: must match ABCD-1234 after normalization. */
function isWellFormedUserCode(code: string): boolean {
  return /^[0-9A-Z]{4}-[0-9A-Z]{4}$/.test(code);
}

/** Validation on a device code: 32 lowercase hex chars exactly. */
function isWellFormedDeviceCode(code: string): boolean {
  return /^[0-9a-f]{32}$/.test(code);
}

/**
 * Sanitize the user-supplied client label.
 *
 * The label is rendered verbatim on the approval page (an HTML form), so we
 * must strip anything that could break out of the surrounding text node or
 * attribute. We allow only letters, digits, space, and a small set of safe
 * punctuation. Length is capped. Empty input falls back to the default.
 */
function sanitizeClientLabel(input: unknown): string {
  if (typeof input !== 'string') return DEFAULT_CLIENT_LABEL;
  const cleaned = input
    .replace(/[^A-Za-z0-9 _.\-+@/()]/g, '')
    .trim()
    .slice(0, CLIENT_LABEL_MAX_LEN);
  return cleaned || DEFAULT_CLIENT_LABEL;
}

/**
 * HMAC-SHA-256 over a canonical string, returning a base64url digest.
 * Used for CSRF tokens scoped to (email, user_code, action).
 */
async function hmacSign(secret: string, data: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(data));
  return btoa(String.fromCharCode(...new Uint8Array(sig)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/** CSRF token canonical input: `${email}|${userCode}|${action}`. */
async function csrfToken(secret: string, email: string, userCode: string, action: string): Promise<string> {
  return hmacSign(secret, `${email}|${userCode}|${action}`);
}

/** Constant-time string compare to thwart token-shape timing leaks. */
function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Resolve the user's current sk-bayleaf-... token, minting one if they don't
 * have an active key yet. Returns null on persistent failure to provision.
 *
 * Thin wrapper over the shared lifecycle in ../provision, which is also what
 * the dashboard and the /key routes use. Keeping it named locally documents
 * the one thing the claim flow actually needs: a token, not a key object.
 *
 * Note this deliberately provisions no backend provider keys. A terminal
 * claiming a token has not yet said which backend it will use, and since
 * migration 0005 those are minted on first use of each lane.
 */
async function ensureUserToken(
  email: string,
  env: AppEnv['Bindings'],
): Promise<string | null> {
  const row = await ensureUserRow(email, env);
  return row?.bayleaf_token ?? null;
}

function claimDb(c: Context<AppEnv>): D1DatabaseSession {
  // Device-flow coordination cannot tolerate a replica lagging behind approval.
  return c.env.DB.withSession('first-primary');
}

async function getClaimByDevice(c: Context<AppEnv>, deviceCode: string): Promise<ClaimRecord | null> {
  return claimDb(c).prepare(
    'SELECT * FROM claim_codes WHERE device_code = ? AND expires_at > ?',
  ).bind(deviceCode, Date.now()).first<ClaimRecord>();
}

async function getClaimByUser(c: Context<AppEnv>, userCode: string): Promise<ClaimRecord | null> {
  return claimDb(c).prepare(
    'SELECT * FROM claim_codes WHERE user_code = ? AND expires_at > ?',
  ).bind(userCode, Date.now()).first<ClaimRecord>();
}

async function consumeDenial(c: Context<AppEnv>, record: ClaimRecord): Promise<boolean> {
  const result = await claimDb(c).prepare(
    `DELETE FROM claim_codes WHERE device_code = ? AND status = 'denied' AND expires_at > ?`,
  ).bind(record.device_code, Date.now()).run();
  return result.meta.changes === 1;
}

// Consume and read the active token in the same primary statement. A poll
// never provisions, and only the winning poll can compare the snapshot.
async function consumeApproval(c: Context<AppEnv>, deviceCode: string): Promise<string | null> {
  const row = await claimDb(c).prepare(
    `DELETE FROM claim_codes
     WHERE device_code = ? AND status = 'approved' AND expires_at > ?
     RETURNING approved_token_hash,
       (SELECT bayleaf_token FROM user_keys WHERE email = claim_codes.approved_by AND revoked = 0) AS token`,
  ).bind(deviceCode, Date.now()).first<{ approved_token_hash: string | null; token: string | null }>();
  if (!row?.token || !row.approved_token_hash) return null;
  return await hash(row.token) === row.approved_token_hash ? row.token : null;
}

async function createClaim(
  c: Context<AppEnv>,
  clientLabel: string,
  curlPlatform?: 'windows' | 'unix',
) {
  // Opportunistic cleanup bounds storage even if an expired claim is never revisited.
  await claimDb(c).prepare('DELETE FROM claim_codes WHERE expires_at <= ?').bind(Date.now()).run();

  // INSERT OR IGNORE makes either unique-code collision safe without a check/write race.
  for (let i = 0; i < 5; i++) {
    const userCode = generateUserCode();
    const deviceCode = generateDeviceCode();
    const createdAt = Date.now();
    const initiatorIp = c.req.header('CF-Connecting-IP') ?? null;
    // Network identity for the approval page's origin comparison (claimOrigin.ts).
    const origin = originOf(c.req.raw);
    // Normalized, with the request.cf fallback, so the country check at approval
    // sees the same value the live origin would.
    const initiatorCountry = origin.country;
    const result = await claimDb(c).prepare(
      `INSERT OR IGNORE INTO claim_codes
       (device_code, user_code, status, client, created_at, expires_at,
        initiator_ip, initiator_country, curl_platform, initiator_asn, initiator_network)
       VALUES (?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      deviceCode,
      userCode,
      clientLabel,
      createdAt,
      createdAt + CLAIM_TTL_SECONDS * 1000,
      initiatorIp,
      initiatorCountry,
      curlPlatform ?? null,
      origin.asn,
      origin.network,
    ).run();
    if (result.meta.changes !== 1) continue;

    const baseUrl = absoluteBaseUrl(new URL(c.req.url));
    console.log(`claim initiate: user_code=${userCode} client=${clientLabel} ip=${initiatorIp ?? '-'} country=${initiatorCountry ?? '-'}`);
    return {
      deviceCode,
      userCode,
      claimUrl: `${baseUrl}/auth/claim?c=${encodeURIComponent(userCode)}`,
    };
  }
  return null;
}

// ── POST /auth/claim/initiate ────────────────────────────────────

claimRoutes.post('/initiate', async (c) => {
  // Body is optional (just a client label). Tolerate empty/non-JSON bodies.
  let clientLabel = DEFAULT_CLIENT_LABEL;
  try {
    const ct = c.req.header('Content-Type') ?? '';
    if (ct.includes('application/json')) {
      const body = await c.req.json<{ client?: unknown }>().catch(() => ({} as { client?: unknown }));
      clientLabel = sanitizeClientLabel(body.client);
    } else if (ct.includes('application/x-www-form-urlencoded')) {
      const form = await c.req.parseBody().catch(() => ({}));
      clientLabel = sanitizeClientLabel((form as Record<string, unknown>).client);
    }
  } catch {
    // fall through with default label
  }

  const limited = await claimRateLimited(c);
  if (limited) return limited;

  const claim = await createClaim(c, clientLabel);
  if (!claim) return c.json({ error: 'Could not create a claim.' }, 500);

  return c.json({
    device_code: claim.deviceCode,
    user_code: claim.userCode,
    claim_url: claim.claimUrl,
    expires_in: CLAIM_TTL_SECONDS,
    poll_interval: POLL_INTERVAL_SECONDS,
  });
});

// ── Shell-free OpenCode claim transport ───────────────────────────

claimRoutes.get('/curl/start/:mode/:platform', async (c) => {
  const mode = c.req.param('mode');
  // Only the standard login remains; the Sealed login is retired (wellknown.ts).
  if (mode !== 'standard') return c.body(null, 404);
  const platform = c.req.param('platform').toLowerCase() === 'windows_nt' ? 'windows' : 'unix';
  const client = 'OpenCode for BayLeaf';
  const limited = await claimRateLimited(c);
  if (limited) return limited;
  const claim = await createClaim(c, client, platform);
  if (!claim) return c.text('Could not create a claim.', 500);
  setCookie(c, CURL_DEVICE_COOKIE, claim.deviceCode, {
    path: '/auth/claim/curl',
    httpOnly: true,
    sameSite: 'Strict',
    maxAge: CLAIM_TTL_SECONDS,
    secure: new URL(c.req.url).hostname !== 'localhost',
  });
  // Only the public approval URL is displayable, never the device secret/key.
  c.header('X-BayLeaf-Claim-URL', claim.claimUrl);
  c.header('Cache-Control', 'no-store');
  return c.body(null, 204);
});

// Repeats the pending claim's public approval URL without creating a claim. The
// discovery command reads it on a second transfer that reuses start's verified
// TLS connection: stock Windows curl 8.8.0 fails write-out during a fresh HTTPS
// handshake (curl #13845, fixed in 8.9.0), but not on a reused connection.
claimRoutes.get('/curl/url', async (c) => {
  const deviceCode = (getCookie(c, CURL_DEVICE_COOKIE) ?? '').trim();
  if (!isWellFormedDeviceCode(deviceCode)) return c.body(null, 404);
  const record = await getClaimByDevice(c, deviceCode);
  if (!record || record.status !== 'pending') return c.body(null, 404);
  const baseUrl = absoluteBaseUrl(new URL(c.req.url));
  c.header('X-BayLeaf-Claim-URL', `${baseUrl}/auth/claim?c=${encodeURIComponent(record.user_code)}`);
  c.header('Cache-Control', 'no-store');
  return c.body(null, 204);
});

claimRoutes.get('/curl/instructions/:platform', async (c) => {
  const platform = c.req.param('platform');
  if (platform !== 'windows' && platform !== 'unix') return c.body(null, 404);

  const deviceCode = (getCookie(c, CURL_DEVICE_COOKIE) ?? '').trim();
  if (!isWellFormedDeviceCode(deviceCode)) return c.body(null, 404);
  const record = await getClaimByDevice(c, deviceCode);
  if (!record) return c.body(null, 404);
  if (record.curl_platform !== platform) return c.body(null, 404);

  const baseUrl = absoluteBaseUrl(new URL(c.req.url));
  c.header('Cache-Control', 'no-store');
  return c.text(
    `\nOpen this URL to approve access:\n${baseUrl}/auth/claim?c=${encodeURIComponent(record.user_code)}` +
    `\n\nRequest code: ${record.user_code}\nWaiting for approval...` +
    `\nAfter approval, restart OpenCode to access BayLeaf.\n\n`,
  );
});

claimRoutes.get('/curl/poll', async (c) => {
  const deviceCode = (getCookie(c, CURL_DEVICE_COOKIE) ?? '').trim();
  if (!isWellFormedDeviceCode(deviceCode)) {
    return c.text('Claim session is missing or expired.', 404);
  }

  const record = await getClaimByDevice(c, deviceCode);
  if (!record) {
    deleteCookie(c, CURL_DEVICE_COOKIE, { path: '/auth/claim/curl' });
    return c.text('Claim session expired.', 404);
  }

  if (record.status === 'pending') {
    // curl retries 429 and honors Retry-After, giving every poll a fresh Worker
    // request and D1 primary session without a hot loop.
    c.header('Cache-Control', 'no-store');
    c.header('Retry-After', String(POLL_INTERVAL_SECONDS));
    return c.body(null, 429);
  }
  if (record.status === 'denied') {
    if (!await consumeDenial(c, record)) return c.text('Claim session expired.', 404);
    deleteCookie(c, CURL_DEVICE_COOKIE, { path: '/auth/claim/curl' });
    return c.text('Authorization denied.', 403);
  }
  const token = await consumeApproval(c, deviceCode);
  deleteCookie(c, CURL_DEVICE_COOKIE, { path: '/auth/claim/curl' });
  if (!token) return c.text('Claim session expired.', 404);
  console.log(`claim curl-success: user_code=${record.user_code} email=${record.approved_by ?? '-'}`);
  c.header('Cache-Control', 'no-store');
  return c.text(token);
});

// ── GET /auth/claim?c=USER_CODE ──────────────────────────────────

claimRoutes.get('/', async (c) => {
  const codeRaw = c.req.query('c') ?? '';
  const userCode = normalizeUserCode(codeRaw);

  if (!isWellFormedUserCode(userCode)) {
    return renderPage(
      c,
      <ErrorPage title="Invalid claim code" message="The link you followed has a malformed claim code. Return to your terminal and run the setup command again." />,
      400,
    );
  }

  // Session-required. If absent, set a return-to cookie and redirect through /login.
  const session = await getSession(c);
  if (!session) {
    setCookie(c, RETURN_TO_COOKIE, `/auth/claim?c=${encodeURIComponent(userCode)}`, {
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
      maxAge: 600,
      secure: new URL(c.req.url).hostname !== 'localhost',
    });
    return c.redirect('/login', 302);
  }

  const record = await getClaimByUser(c, userCode);
  if (!record) {
    return renderPage(
      c,
      <ErrorPage title="Claim code expired" message="This claim code has expired or was already used. Return to your terminal and run the setup command again to start over." />,
      404,
    );
  }
  if (record.status !== 'pending') {
    return renderPage(
      c,
      <ErrorPage title="Already responded" message={`This claim was already ${record.status}. Return to your terminal and run the setup command again if you need to start over.`} />,
      409,
    );
  }

  const approveTok = await csrfToken(c.env.OIDC_CLIENT_SECRET, session.email, userCode, 'approve');
  const denyTok = await csrfToken(c.env.OIDC_CLIENT_SECRET, session.email, userCode, 'deny');
  const initiator = initiatorOrigin(record);
  const approver = originOf(c.req.raw);
  return renderPage(
    c,
    <ApprovalPage
      session={session}
      userCode={userCode}
      record={record}
      approveTok={approveTok}
      denyTok={denyTok}
      initiator={initiator}
      approver={approver}
      match={compareOrigins(initiator, approver)}
    />,
  );
});

// ── POST /auth/claim/approve ─────────────────────────────────────

claimRoutes.post('/approve', async (c) => {
  const session = await getSession(c);
  if (!session) {
    return renderPage(c, <ErrorPage title="Sign in required" message="Your session expired. Sign in and try again." />, 401);
  }

  const form = await c.req.parseBody().catch(() => ({}));
  const codeRaw = String((form as Record<string, unknown>).code ?? '');
  const action = String((form as Record<string, unknown>).action ?? '');
  const submittedToken = String((form as Record<string, unknown>).token ?? '');
  const userCode = normalizeUserCode(codeRaw);

  if (!isWellFormedUserCode(userCode) || (action !== 'approve' && action !== 'deny')) {
    return renderPage(c, <ErrorPage title="Bad request" message="Malformed approval form." />, 400);
  }

  const expected = await csrfToken(c.env.OIDC_CLIENT_SECRET, session.email, userCode, action);
  if (!constantTimeEqual(expected, submittedToken)) {
    return renderPage(c, <ErrorPage title="Security check failed" message="Form token didn't validate. Reload the approval page and try again." />, 403);
  }

  const record = await getClaimByUser(c, userCode);
  if (!record) {
    return renderPage(c, <ErrorPage title="Claim code expired" message="This claim code has expired. Return to your terminal and run the setup command again." />, 404);
  }
  if (record.status !== 'pending') {
    return renderPage(c, <ErrorPage title="Already responded" message={`This claim was already ${record.status}.`} />, 409);
  }

  if (action === 'deny') {
    const result = await claimDb(c).prepare(
      `UPDATE claim_codes SET status = 'denied', approved_by = ?
       WHERE device_code = ? AND status = 'pending' AND expires_at > ?`,
    ).bind(session.email, record.device_code, Date.now()).run();
    if (result.meta.changes !== 1) {
      return renderPage(c, <ErrorPage title="Claim code expired" message="This claim has expired or was already answered." />, 409);
    }
    console.log(`claim deny: user_code=${userCode} email=${session.email} client=${record.client}`);
    return renderPage(c, <ResultPage kind="denied" client={record.client} />);
  }

  // action === 'approve'
  // Re-derive the origin comparison here rather than trusting the page: an
  // approval from a different network than the one that started the claim
  // must carry the explicit confirmation the page asks for.
  const initiator = initiatorOrigin(record);
  const approver = originOf(c.req.raw);
  const match = compareOrigins(initiator, approver);
  if (needsOriginConfirmation(match) && String((form as Record<string, unknown>).confirm_origin ?? '') !== 'yes') {
    // Re-render a fresh form from the current comparison: the page that was
    // submitted may predate a network change and have had no checkbox at all.
    const denyTok = await csrfToken(c.env.OIDC_CLIENT_SECRET, session.email, userCode, 'deny');
    return renderPage(c, <ApprovalPage session={session} userCode={userCode} record={record}
      approveTok={submittedToken} denyTok={denyTok} initiator={initiator} approver={approver}
      match={match} confirmationMissing />, 400);
  }
  const token = await ensureUserToken(session.email, c.env);
  if (!token) {
    return renderPage(c, <ErrorPage title="Could not provision a key" message="Failed to provision your BayLeaf API key. Try the dashboard's Get key flow first, then run the setup command again." />, 500);
  }
  const result = await claimDb(c).prepare(
    `UPDATE claim_codes SET status = 'approved', approved_by = ?, approved_token_hash = ?
     WHERE device_code = ? AND status = 'pending' AND expires_at > ?
       AND EXISTS (SELECT 1 FROM user_keys WHERE email = ? AND revoked = 0 AND bayleaf_token = ?)`,
  ).bind(session.email, await hash(token), record.device_code, Date.now(), session.email, token).run();
  if (result.meta.changes !== 1) {
    return renderPage(c, <ErrorPage title="Claim code expired" message="This claim has expired or was already answered." />, 409);
  }
  console.log(`claim approve: user_code=${userCode} email=${session.email} client=${record.client}`);
  return renderPage(
    c,
    <ResultPage
      kind="approved"
      client={record.client}
    />,
  );
});

// ── GET /auth/claim/poll?d=DEVICE_CODE ───────────────────────────

claimRoutes.get('/poll', async (c) => {
  c.header('Cache-Control', 'no-store');
  const deviceCode = (c.req.query('d') ?? '').trim();
  if (!isWellFormedDeviceCode(deviceCode)) {
    return c.json({ status: 'expired' }, 404);
  }

  const record = await getClaimByDevice(c, deviceCode);
  if (!record) {
    return c.json({ status: 'expired' }, 404);
  }

  if (record.status === 'pending') {
    return c.json({ status: 'pending' }, 202);
  }
  if (record.status === 'denied') {
    // One-shot delete on denial too, so a denied code can't be polled forever.
    if (!await consumeDenial(c, record)) return c.json({ status: 'expired' }, 404);
    return c.json({ status: 'denied' }, 410);
  }
  const token = await consumeApproval(c, deviceCode);
  if (!token) return c.json({ status: 'expired' }, 404);
  console.log(`claim poll-success: user_code=${record.user_code} email=${record.approved_by ?? '-'}`);
  return c.json({ status: 'approved', key: token }, 200);
});

// ── Pages ─────────────────────────────────────────────────────────

interface ApprovalPageProps {
  confirmationMissing?: boolean;
  session: Session;
  userCode: string;
  record: ClaimRecord;
  approveTok: string;
  denyTok: string;
  initiator: NetworkOrigin;
  approver: NetworkOrigin;
  match: OriginMatch;
}

const ORIGIN_NOTICE: Record<OriginMatch, string> = {
  'same-ip': '',
  'same-network': '',
  'different-network': 'This request started on a different network than the one you are on now.',
  'different-country': 'This request started in a different country than the one you are in now.',
  unknown: 'BayLeaf could not confirm that this request started on your network.',
};

function ApprovalPage({ session, userCode, record, approveTok, denyTok, initiator, approver, match, confirmationMissing }: ApprovalPageProps) {
  // The client label is attacker-choosable, so it never heads the page; the
  // heading is neutral and the label is shown as an unverified claim.
  const confirm = needsOriginConfirmation(match);
  const startedFrom = `${describeOrigin(initiator)}${initiator.ip ? ` (${initiator.ip})` : ''}`;

  // Inline styles only here — this page is one-shot, no need to thread CSS through layout.
  return (
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>Approve sign-in — BayLeaf API</title>
        {html`<style>
          * { box-sizing: border-box; }
          body { font-family: system-ui,-apple-system,sans-serif; line-height: 1.6;
            max-width: 560px; margin: 0 auto; padding: 2rem 1rem; background: #fafafa; color: #333; }
          h1 { color: #003c6c; margin-top: 0; }
          .ident { background: white; border: 1px solid #ccc; border-radius: 6px; padding: 1rem; margin: 1rem 0; }
          .ident strong { color: #003c6c; }
          .request-code { font-family: ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
            background: #f0f0f0; padding: 0.15rem 0.35rem; border-radius: 3px; user-select: all; }
          .meta { color: #555; font-size: 0.9rem; }
          form { display: inline; }
          button { padding: 0.75rem 1.5rem; border: none; border-radius: 4px; font-size: 1rem; cursor: pointer; }
          .approve { background: #003c6c; color: white; }
          .approve:hover { background: #005a9e; }
          .deny { background: white; color: #333; border: 1px solid #ccc; margin-left: 0.5rem; }
          .actions { margin-top: 1.5rem; }
          .warn { font-size: 0.9rem; color: #7a5a00; background: #fff8e1; border: 1px solid #ffd54f;
            padding: 0.75rem; border-radius: 4px; margin-top: 1rem; }
          .origin { background: white; border: 1px solid #ccc; border-radius: 6px; padding: 1rem; margin: 1rem 0; }
          .origin p { margin: 0 0 0.5rem 0; }
          .origin p:last-child { margin-bottom: 0; }
          .origin-mismatch { background: #fdecea; border: 2px solid #b3261e; color: #5f2120; }
          .confirm { display: flex; gap: 0.5rem; align-items: flex-start; margin: 0 0 1rem 0; }
          .confirm input { margin-top: 0.35rem; width: 1.1rem; height: 1.1rem; flex: none; }
          .approve-form { display: block; }
        </style>`}
      </head>
      <body>
        <h1>Approve a sign-in request?</h1>
        {confirmationMissing && (
          <p class="warn">
            <strong>Approval needs one more step.</strong> This request started on a different
            network than yours. Tick the box below only if you started it yourself. If someone
            sent you this link, choose Deny.
          </p>
        )}
        <p>
          Only approve a sign-in you started yourself, in an app or terminal you opened.
        </p>
        <div class="ident">
          <p style="margin: 0 0 0.5rem 0;">
            <strong>Request code:</strong> <span class="request-code">{userCode}</span>
          </p>
          <p style="margin: 0;">
            <strong>Signed in as:</strong> {session.email}
            {' '}<a href="/logout">Switch account</a>
          </p>
        </div>
        <div class={confirm ? 'origin origin-mismatch' : 'origin'}>
          <p><strong>Request started from:</strong> {startedFrom}</p>
          <p><strong>You are on:</strong> {describeOrigin(approver)}</p>
          {confirm && (
            <p>
              <strong>{ORIGIN_NOTICE[match]}</strong>
              {' '}That is expected if you started sign-in on another device, such as
              your phone or a remote machine. If someone sent you this link, choose Deny.
            </p>
          )}
        </div>
        <p>
          An app that calls itself <strong>{record.client}</strong> is asking for your key.
          BayLeaf does not verify this name: whoever starts a sign-in request can choose it.
        </p>
        <p>
          Approval sends your personal BayLeaf API key to that client. This is full
          API access, not access limited to this app: it can use your inference
          allowance, search and fetch the web, run code and access files in your
          sandbox, and manage your inboxes and rooms. Access lasts until the key
          is revoked from your <a href="/dashboard">API dashboard</a>; revoking
          it also disconnects other clients using the same key.
        </p>
        <p class="warn">
          <strong>Do not approve a code or QR link someone sent you.</strong>
          {' '}An attacker can send their own sign-in request to get your key.
          Check that this code matches the app or terminal where you started
          sign-in. If you did not start it, or the code does not match, click
          <strong> Deny</strong>.
        </p>
        <div class="actions">
          <form method="post" action="/auth/claim/approve" class={confirm ? 'approve-form' : undefined}>
            <input type="hidden" name="code" value={userCode} />
            <input type="hidden" name="action" value="approve" />
            <input type="hidden" name="token" value={approveTok} />
            {confirm && (
              <div class="confirm">
                <input type="checkbox" id="confirm_origin" name="confirm_origin" value="yes" required />
                <label for="confirm_origin">
                  I started this sign-in myself on another device or network.
                </label>
              </div>
            )}
            <button type="submit" class="approve">Approve</button>
          </form>
          <form method="post" action="/auth/claim/approve">
            <input type="hidden" name="code" value={userCode} />
            <input type="hidden" name="action" value="deny" />
            <input type="hidden" name="token" value={denyTok} />
            <button type="submit" class="deny">Deny</button>
          </form>
        </div>
      </body>
    </html>
  );
}

interface ResultPageProps {
  kind: 'approved' | 'denied';
  client: string;
}

function ResultPage({ kind, client }: ResultPageProps) {
  const title = kind === 'approved' ? 'Approved' : 'Denied';
  const msg = kind === 'approved'
    ? `${client} has been authorized. You can safely close this tab.`
    : `Authorization for ${client} was denied. You can close this tab.`;
  return (
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>{title} — BayLeaf API</title>
        {html`<style>
          body { font-family: system-ui,-apple-system,sans-serif; line-height: 1.6;
            max-width: 560px; margin: 0 auto; padding: 2rem 1rem; background: #fafafa; color: #333; }
          h1 { color: #003c6c; margin-top: 0; }
        </style>`}
      </head>
      <body>
        <h1>{title}</h1>
        <p>{msg}</p>
        {kind === 'approved' && (
          <p>
            Did not start this yourself? Revoke your key now on the{' '}
            <a href="/dashboard">API dashboard</a>. That cuts off whoever received it.
          </p>
        )}
      </body>
    </html>
  );
}

// ── Tiny URL helper ──────────────────────────────────────────────

/**
 * See routes/wellknown.ts for the rationale. Kept local to avoid a cross-route
 * import dependency.
 */
function absoluteBaseUrl(u: URL): string {
  const isLocal = u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '0.0.0.0';
  return `${isLocal ? u.protocol.replace(':', '') : 'https'}://${u.host}`;
}

// ── Login return-to support ──────────────────────────────────────

/**
 * Read the return-to cookie set on /auth/claim's redirect-to-login path,
 * delete it, and return the value if it's a safe-looking same-origin path.
 * Used by routes/auth.tsx after successful OIDC callback.
 */
export function consumeClaimReturnTo(c: import('hono').Context<AppEnv>): string | null {
  const cookieVal = getCookie(c, RETURN_TO_COOKIE);
  if (!cookieVal) return null;
  deleteCookie(c, RETURN_TO_COOKIE, { path: '/' });
  // Only honor a same-origin path that starts with /auth/claim?c= (avoid open-redirect).
  if (/^\/auth\/claim\?c=[A-Z0-9-]{1,16}$/i.test(cookieVal)) return cookieVal;
  return null;
}
