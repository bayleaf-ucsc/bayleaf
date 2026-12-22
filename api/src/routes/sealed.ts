/**
 * BayLeaf Sealed: EHBP ciphertext relay (issue #55, enabled in production)
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * WHAT THIS IS
 *
 * Every other inference lane in this Worker (`openrouter:`, `vertex:`,
 * `bedrock:`) forwards **plaintext** through `routes/proxy.ts`. That makes the
 * BayLeaf-operator ZOA story a *posture*: an operator with deploy rights could
 * ship a revision that logs request bodies (see `AGENTS.md`).
 *
 * The Sealed lane is the one route where that is not true. The client uses a
 * Tinfoil SDK to verify a hardware attestation and then encrypts the request
 * body to the attested enclave's HPKE key using EHBP (Encrypted HTTP Body
 * Protocol, RFC 9180 HPKE at the application layer, independent of TLS). This
 * Worker relays those bytes. It is on the auth path and can meter usage, but it
 * does not hold the enclave-bound key, so a malicious logging revision would
 * capture ciphertext.
 *
 * The precise, testable claim — deliberately narrower than "traffic never
 * touches BayLeaf":
 *
 *   BayLeaf carries encrypted traffic but does not possess the enclave-bound
 *   key required to read it. Plaintext requests are rejected rather than
 *   downgraded.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * WHY A SEPARATE FILE AND NOT A MODE BIT ON proxy.ts
 *
 * A boolean on the plaintext proxy would be one inverted condition away from
 * silently downgrading sealed traffic to a readable path. The two routes have
 * opposite obligations: `proxy.ts` parses JSON for validation, attribution,
 * routing, metering, and replayable credential healing; this route MUST NEVER
 * parse the body. Those cannot safely share a handler. Sealed constants also
 * live here rather than in `constants.ts` because this lane is not an
 * `ALT_BACKENDS` row — it has no `<prefix>:` model routing and no plaintext
 * forwarding block.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * POKA-YOKE INVARIANTS (each maps to a check below; do not relax casually)
 *
 *  1. Kill-switch fails closed: `SEALED_ENABLED` must be exactly "true".
 *  2. `/sealed/v1/*` accepts POST only. No GET, no bodyless requests. This one
 *     is genuinely cryptographic, not stylistic: see the note below.
 *  3. `Ehbp-Encapsulated-Key` required, 64 or 2240 lowercase hex digits.
 *  4. Enclave destination allowlisted to https + `*.tinfoil.sh`, no redirects.
 *  5. Client-supplied Tinfoil credentials rejected; BayLeaf credential stripped
 *     before forwarding; the server-side key is substituted.
 *  6. The body is NEVER parsed, cloned, schema-validated, or logged. It is
 *     passed as an opaque stream.
 *  7. A 2xx upstream response MUST carry `Ehbp-Response-Nonce` or we fail
 *     closed — that header is what proves the response came back encrypted.
 *  8. There is no fallback to `/v1/*`. Any failure is an error, never a
 *     downgrade.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * WHY BAYLEAF CANNOT READ EITHER DIRECTION, AND WHY POST-ONLY IS THE HINGE
 *
 * The server-side `tk_` credential is a bearer *authorization* token. It grants
 * no cryptographic capability against EHBP. Confidentiality binds to the
 * attested enclave keypair, not to the account credential, which is exactly how
 * BayLeaf can be the biller without being a reader.
 *
 * Requests: the SDK selects X25519 or hybrid MLKEM768-X25519 from the
 * verified evidence. `Ehbp-Encapsulated-Key` carries the public encapsulation.
 * The relay holds neither party's secret key.
 *
 * Responses: NOT encrypted under a fresh key that crosses the wire. The key is
 * derived from the same HPKE context:
 *
 *     exported_secret = context.export("ehbp response", 32)
 *     salt            = encapsulated_key || response_nonce
 *     prk             = HKDF-Extract(salt, exported_secret)
 *     key             = HKDF-Expand(prk, "key", 32)
 *
 * We see the whole salt and neither half of the input keying material.
 * `Ehbp-Response-Nonce` is a SALT, not a key, which is why relaying it in a
 * cleartext header is safe.
 *
 * The adversary to reason about is not a network attacker bound by this file.
 * It is BayLeaf itself at full power: an operator who can deploy any revision,
 * holds every user's `tk_` credential (and the Campus Pass pool key), and so
 * can replay, truncate, reroute, rewrite headers, and ORIGINATE its own EHBP
 * sessions to the enclave as any user. EHBP's spec (§7.4) says this directly:
 * "An intermediary with access to a bearer header can initiate its own
 * exchange using that credential." Code in this file constrains an honest
 * BayLeaf; the confidentiality argument has to survive a dishonest one.
 *
 * It does, for content in transit. A request body with an encrypted body is
 * sealed to a context derived from the client's ephemeral key; swapping the key
 * makes the body undecryptable, and the response key derives from that same
 * context. A session BayLeaf originates is its own session, and reads nothing
 * of the user's. A symbolic model (ProVerif, `api/fv/ehbp-proverif/`, issue
 * #182) proves request and response secrecy, strong secrecy of the prompt,
 * and response agreement against exactly this credential-holding relay.
 *
 * Invariant 2 (POST-only) remains, as defense in depth rather than as the
 * hinge it was once described as. Older EHBP text let a bodyless request
 * carry an encapsulated key and receive an encrypted response, which a relay
 * could exploit; current EHBP (§5.1, §5.2, §7.4, checked at spec commit
 * 69b1f78) sends bodyless requests in plaintext with no key, requires the
 * server to authenticate at least one plaintext byte before deriving response
 * keys, and makes clients fail any 1xx/2xx without an authenticated chunk. The
 * ProVerif model of the old behavior shows that a credential-holding relay
 * never needed key substitution anyway: it can just send its own request. Keep
 * the catalog at `/sealed/models` and do not add GET here, because a bodyless
 * reply on this path would be plaintext from the enclave.
 *
 * The real confidentiality CONDITION is upstream statelessness. Because
 * BayLeaf can open sessions as any user, anything Tinfoil retains per
 * credential and returns to a later request (stored responses, conversations,
 * files) would be readable by BayLeaf without ever learning the prompt. The
 * ProVerif state-keeping variant shows exactly that attack. A source audit of
 * the attested router (tinfoilsh/confidential-model-router, issue #182) found
 * no such retrieval API; it found one piece of per-credential state, the
 * inference engine's prefix cache, whose namespace is derived from the bearer
 * credential. A credential holder shares that namespace and can confirm a
 * GUESSED prompt prefix, by timing and, more precisely, through the cached
 * prompt-token count in the plaintext usage header. Clients close this by
 * sending `user_cache_secret` inside the sealed body, which the router mixes
 * into the namespace. RouterHTTPClient (JS 2.1.0, Python 0.16.1) injects a
 * runtime-local random secret for supported JSON requests by default;
 * raw EHBP clients may omit it, and Campus Pass callers
 * without one share a namespace. Never accept a cache secret chosen by
 * BayLeaf. Audited against the attested router v0.0.179 (commit 0f12701);
 * re-check whenever the attested router changes.
 *
 * What BayLeaf can still do without any key (EHBP §7.5), and must say:
 *   - replay a sealed request (each delivery is accepted and billed to the
 *     user's key) and choose which of the resulting responses to deliver;
 *   - truncate a response at a chunk boundary, leaving a valid shorter message;
 *   - rewrite method, path, headers and status, none of which is sealed;
 *   - observe chunk sizes and timing, which for one-chunk-per-token streaming
 *     reveals token lengths;
 *   - drop, delay or reorder exchanges.
 * And it sees caller identity, request counts, and the upstream usage header.
 * Content, no. Influence over delivery and metadata, yes. Say both.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * DEFERRED SCOPE
 *
 * `/sealed/policy` (the C1–C6 rubric and pinned-measurement artifact) remains
 * deferred. OpenAPI paths are registered manually below while handlers remain
 * plain Hono: this preserves the wildcard route and, more importantly, ensures
 * no validation middleware ever parses the opaque EHBP request body.
 */

import { OpenAPIHono, z } from '@hono/zod-openapi';
import type { AppEnv, Bindings } from '../types';
import { resolveAuth } from '../utils/auth';
import { resolveBackendCredential } from '../utils/backend';
import { healBackendKey } from '../provision';
import { campusAllowanceMessage, checkAndIncrement, parseLimit } from '../utils/campusRpd';
import {
  admitCampus, admitSealed, allowancesEnabled, campusSealedCost, countedRequestBody, meteredCaller, releaseCampus, releaseLease,
  settleAfterFailure, settleCampusSealed, settleOnCompletion,
} from '../allowances';
import {
  SealedAttestationRequestSchema,
  SealedAttestationResponseSchema,
  SealedErrorSchema,
  SealedHealthResponseSchema,
  SealedHostSchema, SealedRouterQuery, SealedEnclaveQuery,
  SealedModelsResponseSchema,
} from '../schemas';

// ── Sealed lane constants ────────────────────────────────────────────

/**
 * Tinfoil's Attestation Transparency Cache. Serves the signed attestation
 * bundle (SEV-SNP report + Sigstore bundle + VCEK + enclave cert) that the
 * client verifies before encrypting anything.
 *
 * GET returns the current router enclave. POST {"enclaveUrl": "..."} returns a
 * specific enclave's bundle — the SDK re-verifies with POST after an HPKE key
 * rotation, so BOTH verbs must be relayed.
 */
const TINFOIL_ATC_ATTESTATION = 'https://atc.tinfoil.sh/attestation'; // Legacy clients only
const ROUTER_PATH = '/router-attestation';
const ENCLAVE_PATH = '/.well-known/tinfoil-attestation';
const ROUTER_HOST = 'Tinfoil-Router-Host';
const ATC_ROUTER = `https://atc.tinfoil.sh${ROUTER_PATH}`;

/** EHBP request header carrying the HPKE encapsulated key (hex). */
const EHBP_ENCAPSULATED_KEY = 'Ehbp-Encapsulated-Key';

/** EHBP response header carrying the 32-byte response nonce (hex). */
const EHBP_RESPONSE_NONCE = 'Ehbp-Response-Nonce';

/** Client-supplied header naming the attested enclave to route to. Untrusted. */
const ENCLAVE_URL_HEADER = 'X-Tinfoil-Enclave-Url';

/** Opt in to header/trailer usage accounting so we can meter without decrypting. */
const REQUEST_USAGE_METRICS = 'X-Tinfoil-Request-Usage-Metrics';

/**
 * Upstream usage report, plaintext to the relay: token counts (including
 * cached prompt tokens), the model name, and in newer revisions cost. The model
 * field is encrypted in the request, so BayLeaf cannot REWRITE it, but this
 * header lets BayLeaf READ which model ran (issue #182).
 */
const USAGE_METRICS = 'X-Tinfoil-Usage-Metrics';

// Keep the request wire format explicit. Add another format only when the
// Tinfoil SDK and enclave agree on its authenticated suite selection.
const EhbpEncapsulatedKeySchema = z.string().regex(/^(?:[0-9a-f]{64}|[0-9a-f]{2240})$/).openapi({
  description: 'Lowercase hex HPKE encapsulation: X25519 (32 bytes) or MLKEM768-X25519 (1120 bytes), selected by the verified client.',
});

// The response nonce is a separate protocol field, independent of KEM size.
const EHBP_RESPONSE_NONCE_PATTERN = /^[0-9a-f]{64}$/;

/** Credential prefixes that must never arrive from a client on this route. */
const PROVIDER_CREDENTIAL_PREFIXES = ['tk_', 'admin_'];

/**
 * Never follow a redirect on this lane. A 3xx could walk a credential-bearing
 * request off the allowlisted enclave origin.
 *
 * The Workers runtime does NOT implement `redirect: 'error'` ("won't be
 * implemented since it does not make sense at the edge"), which is the obvious
 * way to express this and is what Tinfoil's Go reference proxy relies on. So
 * the invariant must be enforced in two parts: ask for `manual`, which returns
 * the 3xx as an ordinary response instead of following it, and then explicitly
 * treat any 3xx as a failure. Dropping either half silently re-opens the hole.
 */
const NO_REDIRECT: RequestInit = { redirect: 'manual' };

/** True iff the response is a redirect we must refuse to follow. */
function isRedirect(res: Response): boolean {
  return res.status >= 300 && res.status < 400;
}

// ── Helpers ──────────────────────────────────────────────────────────

/** True iff the Sealed kill-switch is exactly the string "true". Fails closed. */
export function isSealedEnabled(env: Bindings): boolean {
  return env.SEALED_ENABLED === 'true';
}

/** Fetch Tinfoil's model catalog without minting a per-user credential. */
export async function fetchSealedModels(env: Bindings): Promise<Array<Record<string, unknown>> | null> {
  const serverKey = env.TINFOIL_API_KEY;
  if (!serverKey) return null;

  try {
    const res = await fetch('https://inference.tinfoil.sh/v1/models', {
      headers: { Authorization: `Bearer ${serverKey}` },
      ...NO_REDIRECT,
    });
    if (!res.ok || isRedirect(res)) return null;
    const body = await res.json() as { data?: Array<Record<string, unknown>> };
    return body.data ?? [];
  } catch {
    return null;
  }
}

/**
 * Validate a client-supplied enclave URL against the allowlist.
 * Returns the normalized origin, or null if unacceptable.
 *
 * Treat this as untrusted input: without the allowlist, a client could use
 * BayLeaf's credential-substituting relay as an open proxy to any host.
 */
function allowedEnclaveOrigin(raw: string | undefined): string | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.port) return null;
  if (url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  if (!SealedHostSchema.safeParse(host).success) return null;
  // Origin only. Any client-supplied path, query, or fragment is discarded so
  // the request path comes from our own routing, not from the header.
  return url.origin;
}

/** Upstream paths whose 401/403 may heal the caller's Tinfoil key (step 9b). */
const SEALED_HEAL_PATHS = new Set(['/v1/chat/completions', '/v1/responses', '/v1/decisions']);

/** JSON error that never echoes request content back to the caller. */
function sealedError(message: string, status: 400 | 401 | 403 | 405 | 429 | 502 | 503) {
  return Response.json(
    { error: { message, code: status, lane: 'sealed' } },
    { status },
  );
}

// ── Route app ────────────────────────────────────────────────────────

export const sealedRoutes = new OpenAPIHono<AppEnv>();

// Register documentation separately from runtime handlers. In particular,
// never convert the ciphertext relay to `.openapi()`: request validation would
// parse or buffer the body, violating the route's central security invariant.
sealedRoutes.openAPIRegistry.registerPath({
  method: 'get',
  path: '/health',
  operationId: 'sealedHealth',
  tags: ['Sealed'],
  summary: 'Check Sealed lane health',
  description:
    'Checks V3 router discovery with a fresh nonce. Reachable means HTTP 200 with a Tinfoil router hostname; the client must still verify evidence and test inference separately.',
  security: [],
  responses: {
    200: {
      description: 'Sealed lane status',
      content: { 'application/json': { schema: SealedHealthResponseSchema } },
    },
    503: {
      description: 'Sealed is disabled on this deployment',
      content: { 'application/json': { schema: SealedErrorSchema } },
    },
  },
});

for (const [path, query, operationId, summary] of [
  [ROUTER_PATH, SealedRouterQuery, 'sealedRouterAttestation', 'Discover a router and fetch its V3 attestation'],
  [ENCLAVE_PATH, SealedEnclaveQuery, 'sealedEnclaveAttestation', 'Fetch fresh V3 evidence for a selected enclave'],
] as const) {
  sealedRoutes.openAPIRegistry.registerPath({
    method: 'get', path, operationId, summary, tags: ['Sealed'], security: [],
    description: 'Public, uncached nonce challenge. Verify the returned evidence client-side before sending ciphertext. Upstream errors pass through except redirects.',
    request: { query },
    responses: {
      200: {
        description: 'Unmodified attestation document',
        headers: path === ROUTER_PATH ? {
          [ROUTER_HOST]: { description: 'Candidate router hostname from Tinfoil ATC', schema: { type: 'string' } },
        } : undefined,
        content: { 'application/json': { schema: { type: 'object', additionalProperties: true } } },
      },
      400: { description: 'Malformed challenge, host or exclusion list' },
      502: { description: 'Upstream unreachable or redirect refused' },
      503: { description: 'Sealed disabled or upstream unavailable' },
    },
  });
}

sealedRoutes.openAPIRegistry.registerPath({
  method: 'get',
  path: '/attestation',
  operationId: 'getSealedAttestation',
  tags: ['Sealed'],
  deprecated: true,
  summary: 'Legacy: get the current signed attestation bundle',
  description:
    'Relays Tinfoil\'s signed enclave attestation bundle. The client must verify the bundle before encrypting any request; serving it through BayLeaf does not make BayLeaf a trusted attestation authority.',
  security: [],
  responses: {
    200: {
      description: 'Signed attestation bundle for the current inference router',
      content: { 'application/json': { schema: SealedAttestationResponseSchema } },
    },
    502: {
      description: 'Attestation service failure or refused redirect',
      content: { 'application/json': { schema: SealedErrorSchema } },
    },
    503: {
      description: 'Sealed is disabled on this deployment',
      content: { 'application/json': { schema: SealedErrorSchema } },
    },
  },
});

sealedRoutes.openAPIRegistry.registerPath({
  method: 'post',
  path: '/attestation',
  operationId: 'postSealedAttestation',
  tags: ['Sealed'],
  deprecated: true,
  summary: 'Legacy: get a signed attestation bundle after enclave key rotation',
  description:
    'Relays the Tinfoil SDK\'s attestation lookup for a specific enclave. Both GET and POST are required because the SDK re-verifies after an HPKE key rotation. The routing body contains no prompt or completion content.',
  security: [],
  request: {
    body: {
      required: true,
      content: { 'application/json': { schema: SealedAttestationRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'Signed attestation bundle for the requested enclave',
      content: { 'application/json': { schema: SealedAttestationResponseSchema } },
    },
    502: {
      description: 'Attestation service failure or refused redirect',
      content: { 'application/json': { schema: SealedErrorSchema } },
    },
    503: {
      description: 'Sealed is disabled on this deployment',
      content: { 'application/json': { schema: SealedErrorSchema } },
    },
  },
});

sealedRoutes.openAPIRegistry.registerPath({
  method: 'get',
  path: '/models',
  operationId: 'listSealedModels',
  tags: ['Sealed'],
  summary: 'List Sealed models',
  description:
    'Returns Tinfoil\'s complete live catalog with the bare model IDs clients must place inside encrypted requests. This plaintext catalog call contains no user content and does not mint a per-user provider key.',
  security: [],
  responses: {
    200: {
      description: 'Complete live Sealed model catalog',
      content: { 'application/json': { schema: SealedModelsResponseSchema } },
    },
    502: {
      description: 'Tinfoil catalog unavailable',
      content: { 'application/json': { schema: SealedErrorSchema } },
    },
    503: {
      description: 'Sealed is disabled or misconfigured',
      content: { 'application/json': { schema: SealedErrorSchema } },
    },
  },
});

sealedRoutes.openAPIRegistry.registerPath({
  method: 'post',
  path: '/v1/{path}',
  operationId: 'sealedInference',
  tags: ['Sealed'],
  summary: 'Relay an EHBP-encrypted inference request',
  description:
    'POST-only ciphertext relay for Tinfoil SDK requests. Use an EHBP-capable Tinfoil SDK rather than constructing this request manually. The SDK verifies hardware attestation, encrypts the complete OpenAI-compatible JSON body to the enclave, and decrypts the response. BayLeaf authenticates and rate-limits the caller, substitutes a server-held Tinfoil credential, and streams the bytes unchanged. BayLeaf never parses, buffers, clones, logs, or schema-validates the body. There is no plaintext fallback. The path may contain multiple segments, for example `chat/completions`, `responses`, or `decisions` (Tinfoil decision models such as `decision-medium`, with Tinfoil\'s native typed-question schema).',
  security: [{ Bearer: [] }, {}],
  request: {
    params: z.object({
      path: z.string().openapi({
        description: 'Tinfoil v1 operation path; may contain multiple slash-separated segments.',
        example: 'chat/completions',
      }),
    }),
    headers: z.object({
      'Ehbp-Encapsulated-Key': EhbpEncapsulatedKeySchema,
      'X-Tinfoil-Enclave-Url': z.string().url().openapi({
        description: 'Attested HTTPS enclave origin under tinfoil.sh, selected by the verified client.',
        example: 'https://inference.tinfoil.sh',
      }),
    }),
    body: {
      required: true,
      description: 'Opaque EHBP ciphertext. This is not plaintext JSON, even if the SDK retains `Content-Type: application/json`.',
      content: {
        'application/octet-stream': {
          schema: { type: 'string', format: 'binary' },
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Opaque EHBP-encrypted response. Decrypt with the same verified client transport.',
      headers: {
        'Ehbp-Response-Nonce': {
          description: 'Required lowercase hex response nonce. The client authenticates the ciphertext.',
          schema: { type: 'string', pattern: EHBP_RESPONSE_NONCE_PATTERN.source },
        },
        'X-Tinfoil-Usage-Metrics': {
          description: 'Non-streaming usage metadata, relayed to every caller exactly as Tinfoil reports it: token counts including `cached_prompt_tokens` and `uncached_prompt_tokens`, the model, and `cost_usd` when priced. Streaming usage arrives in an upstream trailer that Cloudflare Workers cannot expose. Campus Pass callers share one Tinfoil key. To isolate cached prefixes, send a private `user_cache_secret` per user inside the sealed request. The JS 2.1.0 and Python 0.16.1 router clients default to one random secret per runtime, shared by clients in that process or page.',
          schema: { type: 'string' },
        },
        'X-Bayleaf-Sealed-Relay': {
          description: 'Always `ciphertext` on relayed responses.',
          schema: { type: 'string', enum: ['ciphertext'] },
        },
      },
      content: {
        'application/octet-stream': {
          schema: { type: 'string', format: 'binary' },
        },
      },
    },
    400: {
      description: 'Missing encryption headers, unapproved enclave, or malformed encrypted request',
      content: { 'application/json': { schema: SealedErrorSchema } },
    },
    401: {
      description: 'Missing, invalid, or revoked BayLeaf API key',
      content: { 'application/json': { schema: SealedErrorSchema } },
    },
    403: {
      description: 'Client supplied a provider credential instead of a BayLeaf credential',
      content: { 'application/json': { schema: SealedErrorSchema } },
    },
    429: {
      description: 'Sealed daily request limit reached, or (when BayLeaf dollar allowances are enabled) the 5-hour session, weekly or concurrency allowance shared with standard inference: the account\'s for a key, the network address\'s for Campus Pass',
      content: { 'application/json': { schema: SealedErrorSchema } },
    },
    502: {
      description: 'Enclave unreachable, refused redirect, or successful upstream response was not encrypted',
      content: { 'application/json': { schema: SealedErrorSchema } },
    },
    503: {
      description: 'Sealed disabled, misconfigured, or provider credential replaced',
      content: { 'application/json': { schema: SealedErrorSchema } },
    },
  },
});

/**
 * Kill-switch guard for the whole lane. Runs before every handler so a
 * disabled lane cannot leak reachability or upstream state.
 */
sealedRoutes.use('*', async (c, next) => {
  if (!isSealedEnabled(c.env)) {
    return sealedError(
      'The BayLeaf Sealed lane is not enabled on this deployment.',
      503,
    );
  }
  await next();
});

/**
 * GET /sealed/health — kill-switch state and upstream reachability.
 * Unauthenticated. Carries no user content.
 */
sealedRoutes.get('/health', async (c) => {
  let attestationReachable = false;
  try {
    const nonce = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('');
    const res = await fetch(`${ATC_ROUTER}?nonce=${nonce}`, NO_REDIRECT);
    attestationReachable = res.status === 200 && SealedHostSchema.safeParse(res.headers.get(ROUTER_HOST)).success;
    void res.body?.cancel().catch(() => {});
  } catch {
    attestationReachable = false;
  }
  return c.json({
    lane: 'sealed',
    enabled: true,
    transport: 'ehbp',
    provider: 'tinfoil',
    server_credential_configured: Boolean(c.env.TINFOIL_API_KEY),
    attestation_reachable: attestationReachable,
  }, 200, { 'Cache-Control': 'no-store' });
});

// V3: discovery and re-verification both stay under the proxy mount. Never
// forward credentials or cache a challenge response; only the SDK verifies it.
async function relayEvidence(url: string, router: boolean) {
  let upstream: Response;
  try {
    upstream = await fetch(url, NO_REDIRECT);
  } catch {
    return sealedError('Attestation source unreachable.', 502);
  }
  if (isRedirect(upstream)) {
    void upstream.body?.cancel().catch(() => {});
    return sealedError('Attestation source attempted a redirect; refusing.', 502);
  }
  const headers = new Headers({ 'Cache-Control': 'no-store' });
  const type = upstream.headers.get('Content-Type');
  if (type) headers.set('Content-Type', type);
  const host = upstream.headers.get(ROUTER_HOST);
  if (router && host) headers.set(ROUTER_HOST, host);
  return new Response(upstream.body, { status: upstream.status, headers });
}

sealedRoutes.get(ROUTER_PATH, c => {
  const url = new URL(c.req.url);
  const params = Object.fromEntries(url.searchParams);
  if (Object.keys(params).length !== [...url.searchParams].length || !SealedRouterQuery.safeParse(params).success) {
    return sealedError('Expected one nonce and optionally an exclude list.', 400);
  }
  return relayEvidence(`${ATC_ROUTER}${url.search}`, true);
});

sealedRoutes.get(ENCLAVE_PATH, c => {
  const query = new URL(c.req.url).searchParams;
  const parsed = SealedEnclaveQuery.safeParse(Object.fromEntries(query));
  if (!parsed.success || [...query].length !== 2) return sealedError('Expected one nonce and one Tinfoil hostname.', 400);
  const { enclave, nonce } = parsed.data;
  return relayEvidence(`https://${enclave}${ENCLAVE_PATH}?nonce=${nonce}`, false);
});

/**
 * Legacy only: GET|POST /sealed/attestation. Never used as a V3 fallback.
 *
 * This is NOT a place BayLeaf gets to be trusted. The SDK verifies the bundle's
 * Sigstore signature and SEV-SNP report client-side regardless of who served
 * it, and cross-checks the HPKE public key against the enclave certificate's
 * SANs. Tampering here produces a client-side verification failure, not a
 * silent downgrade. We relay it only so a client needs exactly one network
 * dependency: BayLeaf.
 *
 * The SDK requires this URL be https, which constrains local dev (see
 * TESTING.md).
 */
sealedRoutes.on(['GET', 'POST'], '/attestation', async (c) => {
  const method = c.req.method;
  const upstream = await fetch(TINFOIL_ATC_ATTESTATION, {
    method,
    ...NO_REDIRECT,
    headers: { 'Content-Type': c.req.header('Content-Type') ?? 'application/json' },
    // The attestation request body carries routing metadata (enclaveUrl, repo),
    // never user content. Relayed opaquely.
    body: method === 'POST' ? c.req.raw.body : undefined,
  });
  if (isRedirect(upstream)) {
    return sealedError('Attestation source attempted a redirect; refusing.', 502);
  }

  return new Response(upstream.body, {
    status: upstream.status,
    headers: {
      'Content-Type': upstream.headers.get('Content-Type') ?? 'application/json',
      'Cache-Control': 'no-store',
    },
  });
});

/**
 * POST /sealed/v1/* — the ciphertext relay. The only inference path in this
 * Worker that never sees plaintext.
 *
 * Deliberately NOT mounted for GET: a bodyless request cannot carry an
 * encrypted body, and EHBP cannot encrypt a response to one (the encrypted
 * request body is what implicitly authenticates the encapsulated key; without
 * it a MITM could substitute their own). Catalog lookups belong on
 * `/sealed/models`, not here.
 */
sealedRoutes.post('/v1/*', async (c) => {
  // ── 1. Reject client-supplied provider credentials before anything else.
  // A `tk_` here would mean the caller is trying to use their own Tinfoil key
  // through our relay, which would put us in the position of laundering an
  // unmetered credential.
  const rawAuth = c.req.header('Authorization')?.replace(/^Bearer\s+/i, '').trim() ?? '';
  if (PROVIDER_CREDENTIAL_PREFIXES.some((p) => rawAuth.startsWith(p))) {
    return sealedError(
      'Do not send a Tinfoil credential to BayLeaf. Authenticate with a BayLeaf key (sk-bayleaf-...) or Campus Pass; BayLeaf supplies the provider credential.',
      403,
    );
  }

  // ── 2. Authenticate the caller with the existing BayLeaf auth resolver.
  // We use it purely as an identity/authorization gate. Its `.authorization`
  // field is an OpenRouter key and is intentionally discarded here — the
  // upstream for this lane is Tinfoil, not OpenRouter.
  const auth = await resolveAuth(c);
  if (auth instanceof Response) return auth;

  // ── 3. Require a supported EHBP envelope before forwarding the opaque body.
  // Header syntax is a relay check; the enclave authenticates the ciphertext.
  const encapsulatedKey = EhbpEncapsulatedKeySchema.safeParse(
    c.req.header(EHBP_ENCAPSULATED_KEY),
  );
  if (!encapsulatedKey.success || !c.req.raw.body || c.req.header('Content-Length') === '0') {
    return sealedError(
      `Sealed requires an encrypted body and valid ${EHBP_ENCAPSULATED_KEY}. Use the Tinfoil SDK with EHBP and both attestation relays at /sealed; there is no plaintext fallback.`,
      400,
    );
  }

  // ── 4. Resolve and allowlist the enclave destination.
  const enclaveOrigin = allowedEnclaveOrigin(c.req.header(ENCLAVE_URL_HEADER));
  if (!enclaveOrigin) {
    return sealedError(
      `Missing or unapproved ${ENCLAVE_URL_HEADER}. It must be an https origin under tinfoil.sh.`,
      400,
    );
  }

  // ── 5. Enforce BayLeaf's daily request limit before acquiring or using an
  // upstream credential. Campus Pass shares the provider-agnostic per-IP
  // counter with standard inference. Keyed users have an atomic D1 counter
  // dedicated to Sealed. With dollar allowances on, both are metered instead
  // (step 6b).
  const metered = meteredCaller(c.env, auth);
  if (auth.isCampusMode && auth.clientIp && !allowancesEnabled(c.env)) {
    const limit = parseLimit(c.env.CAMPUS_RPD_LIMIT);
    const status = await checkAndIncrement(c.env.CAMPUS_RPD, auth.clientIp, limit);
    if (status) {
      return sealedError(
        campusAllowanceMessage(status),
        429,
      );
    }
  } else if (auth.userKeyRow && !metered) {
    const limit = parseLimit(c.env.SEALED_RPD_LIMIT);
    const today = new Date().toISOString().split('T')[0];
    const result = await c.env.DB.prepare(
      `UPDATE user_keys
          SET sealed_rpd_count = CASE
                WHEN sealed_rpd_date = ? THEN sealed_rpd_count + 1
                ELSE 1
              END,
              sealed_rpd_date = ?
        WHERE ${callerAuthority(auth.userKeyRow).sql}
          AND (sealed_rpd_date != ? OR sealed_rpd_count < ?)`,
    ).bind(today, today, ...callerAuthority(auth.userKeyRow).values, today, limit).run();
    if (result.meta.changes === 0) {
      return sealedError(
        `Your API account’s Sealed daily allowance is used up (${limit} requests). Resets at midnight UTC. Standard inference has a separate allowance, and web tools still work.`,
        429,
      );
    }
  }

  // ── 6. Resolve the caller's own upstream credential, minting one on first
  // use of this lane (migration 0005). Keyed users get a per-user Tinfoil key
  // so that Sealed spend is attributable per user; Campus Pass has
  // no email and therefore no row, so it shares a pool key.
  //
  // Per-user keys are what make the out-of-band billing report useful: it
  // indexes spend by key *name*, and the name carries the user's email, so a
  // single admin call yields a per-user dollar table with no local join.
  //
  // We fail closed rather than falling back to the org-wide key. A fallback
  // would keep the request working while silently destroying the per-user
  // attribution that spend enforcement on this lane depends on.
  const cred = await resolveBackendCredential(auth, 'tinfoil', c.env);
  if (!cred) {
    return sealedError(
      'Could not obtain an upstream credential for your account. This is a BayLeaf-side problem, not a problem with your key; please retry shortly.',
      503,
    );
  }
  // ── 6b. Keyed accounts with dollar allowances on: admit against the meters
  // shared with standard inference (issue #194). Admission reads only the
  // caller and their Tinfoil key's billing counter, never the body. It follows
  // step 6 because the settlement cursor belongs to the key. Null when not
  // metered, so the flag off leaves this lane exactly as before.
  const lease = await admitSealed(c, auth, cred);
  if (lease instanceof Response) return lease;
  // Admission heals a key Tinfoil billing no longer knows before baselining
  // it, so the request goes out on whatever key admission settled on.
  const serverKey = lease?.secret ?? cred.secret;
  const credRow = lease ? lease.row : cred.row;
  // Campus Pass: its network address's meters, shared with Campus Pass
  // standard inference. Admission needs only the address, never the body.
  const campusLease = await admitCampus(c, auth, 'sealed');
  if (campusLease instanceof Response) return campusLease;

  // ── 7. Build the upstream URL from OUR path, not from client input.
  // `/sealed/v1/chat/completions` → `<enclave>/v1/chat/completions`.
  const path = new URL(c.req.url).pathname.replace(/^\/sealed/, '');
  const upstreamUrl = `${enclaveOrigin}${path}`;

  // ── 8. Construct a fresh header set. Allowlist, never copy-and-delete:
  // an inherited header is a leak waiting for someone to forget to strip it.
  // Note what is absent: the caller's BayLeaf credential, their IP, their
  // email, and every `x-stainless-*` client telemetry header.
  const upstreamHeaders = new Headers({
    Authorization: `Bearer ${serverKey}`,
    'Content-Type': c.req.header('Content-Type') ?? 'application/octet-stream',
    [EHBP_ENCAPSULATED_KEY]: encapsulatedKey.data,
    // Ask for usage accounting in headers, since we cannot read it from the
    // encrypted JSON.
    [REQUEST_USAGE_METRICS]: 'true',
  });
  const accept = c.req.header('Accept');
  if (accept) upstreamHeaders.set('Accept', accept);

  // ── 9. Forward the body as an opaque stream.
  // This is the load-bearing line of the whole lane. We do not call
  // `c.req.json()`, `.text()`, `.arrayBuffer()`, or `.clone()`. The bytes are
  // never materialized in Worker memory as a value we could log.
  // Campus Pass: what an unknown cost is estimated from, by size and time.
  // The size is the declared Content-Length header, with the body untouched;
  // without one (a chunked upload) it is the byte count of the chunks as the
  // fetch pulls them through a counter that never reads ahead, parses or keeps
  // them (`countedRequestBody`). Keyed callers' bodies always go straight through.
  const forwarded = campusLease ? countedRequestBody(c.req.raw.body, c.req.raw.headers)
    : { body: c.req.raw.body, bytes: () => 0 };
  const exchange = { requestBytes: forwarded.bytes, sentAt: Date.now() };
  let upstream: Response;
  try {
    upstream = await fetch(upstreamUrl, {
      method: 'POST',
      headers: upstreamHeaders,
      body: forwarded.body,
      ...NO_REDIRECT,
    });
  } catch {
    settleAfterFailure(c, lease, serverKey);
    releaseCampus(c, campusLease);
    return sealedError('Sealed upstream unreachable.', 502);
  }
  if (isRedirect(upstream)) {
    void upstream.body?.cancel().catch(() => {});
    settleAfterFailure(c, lease, serverKey);
    releaseCampus(c, campusLease);
    return sealedError(
      'Sealed upstream attempted a redirect. Refusing to carry a credential-bearing request off the attested origin.',
      502,
    );
  }

  // ── 9b. A rejected credential is healed but NOT retried.
  //
  // Every other lane retries inline via `sendWithHeal`, which requires the call
  // to be replayable. This one is not: we streamed the client's ciphertext body
  // straight through, so it is already consumed, and buffering it to enable a
  // retry would defeat the entire point of the lane.
  //
  // Healing anyway matters here more than on the plaintext catch-all, because
  // Sealed is the *only* route that uses a Tinfoil credential. With no heal at
  // all, a user whose key was deleted or exhausted upstream would receive 401s
  // forever with nothing able to repair the row. So we re-mint now and ask the
  // client to retry, which converts a permanent failure into a single retryable
  // one.
  //
  // The only credential in the upstream request is the one we supplied (the
  // caller's BayLeaf credential was validated in step 2 and stripped in step 7),
  // but the caller still chose the path and the *.tinfoil.sh host. A valid key
  // can be refused on a path it is not entitled to, and every heal mints a new
  // Tinfoil key while the old one stays live, so heal only on the inference
  // paths Sealed clients actually use (AGENTS.md: only BayLeaf-fixed upstream
  // paths may heal). Any other rejection is relayed unchanged. The host stays
  // caller-chosen: the router enclave is selected per request by attestation.
  if ((upstream.status === 401 || upstream.status === 403) && credRow && SEALED_HEAL_PATHS.has(path)) {
    // The heal settles the old key before deleting it (provision.ts), so this
    // lease only needs freeing: a counter read now would find the key gone.
    // Freed even if the heal throws, so a failed mint cannot hold a slot.
    void upstream.body?.cancel().catch(() => {});
    try {
      await healBackendKey(credRow, 'tinfoil', serverKey, c.env);
    } finally {
      await releaseLease(c.env, lease);
    }
    return sealedError(
      'Your Sealed credential was rejected upstream and has been replaced. Retry the request.',
      503,
    );
  }

  // ── 10. Require the EHBP nonce on success. This is the relay's protocol
  // check; the client authenticates the response ciphertext.
  const responseNonce = upstream.headers.get(EHBP_RESPONSE_NONCE)?.trim().toLowerCase();
  const usage = upstream.headers.get(USAGE_METRICS);
  if (upstream.ok && (!responseNonce || !EHBP_RESPONSE_NONCE_PATTERN.test(responseNonce))) {
    void upstream.body?.cancel().catch(() => {});
    settleAfterFailure(c, lease, serverKey);
    // The enclave answered, so the pool key may have been billed.
    releaseCampus(c, campusLease, campusSealedCost(true, usage) ?? { estimate: { ...exchange, responseBytes: 0 } });
    return sealedError(
      `Sealed upstream returned a success without a valid ${EHBP_RESPONSE_NONCE}. Refusing to relay a possibly unencrypted response.`,
      502,
    );
  }

  // ── 11. The usage header is relayed. Non-streaming responses report here;
  // streaming reports in an HTTP trailer, which the Workers runtime does not
  // expose (see TESTING.md). For keyed callers it is telemetry only: dollar
  // settlement uses the key's billing counter (step 12), so one accountant
  // covers streaming and non-streaming alike. Campus Pass shares one key, so
  // there its `cost_usd` is the request's cost (step 12).
  //
  // The header goes to every caller exactly as Tinfoil sent it, Campus Pass
  // included: BayLeaf passes on its true costs, and cached and uncached
  // prompt-token counts are a useful diagnostic. Campus Pass callers share
  // one Tinfoil credential and so one prompt-cache namespace unless their
  // client sends its own `user_cache_secret` (see the header comment); a
  // client that wants no cross-user cache hits sends a stable one per user, or
  // varies the start of its prompts. Hiding the counts would not close the
  // timing signal anyway.

  // ── 11b. Relay the response bytes unchanged.
  //
  // `Content-Encoding: identity` is load-bearing, not decorative. The Workers
  // runtime (and the Cloudflare edge) will transparently gzip a response whose
  // Content-Type looks compressible, such as application/json, whenever the
  // client sent a permissive Accept-Encoding. That silently breaks EHBP.
  //
  // The reason is a layering mismatch on the client: an EHBP transport parses
  // length-prefixed AES-GCM frames directly off the raw response stream, which
  // sits BELOW the HTTP library's content-decoding layer. So the client's
  // decryptor is handed gzip bytes and fails with a framing error, even though
  // an ordinary buffered HTTP client would have decompressed transparently and
  // seen nothing wrong. Declaring an explicit encoding suppresses the automatic
  // compression and keeps the ciphertext byte-exact.
  //
  // Compressing ciphertext is pointless anyway: it is incompressible by
  // construction. The only effect is corruption.
  const responseHeaders = new Headers({
    'Content-Type': upstream.headers.get('Content-Type') ?? 'application/octet-stream',
    'Content-Encoding': 'identity',
    'Cache-Control': 'no-store',
  });
  if (responseNonce) responseHeaders.set(EHBP_RESPONSE_NONCE, responseNonce);
  if (usage) responseHeaders.set(USAGE_METRICS, usage);
  // Relay observability: surface what the relay could actually see, so the
  // "BayLeaf is blind to content but not to metadata" claim is demonstrable
  // rather than asserted. Not a retention mechanism — nothing is stored.
  responseHeaders.set('X-Bayleaf-Sealed-Relay', 'ciphertext');
  responseHeaders.set('X-Bayleaf-Sealed-Usage-Visible', usage ? 'header' : 'none');

  // ── 12. Settle after the ciphertext finishes or is cancelled. The body is
  // piped through an identity stream, unread (Campus Pass's counts its bytes);
  // headers are copied unchanged. Keyed callers settle by billing counter;
  // Campus Pass is charged the header's `cost_usd`, or, when a stream hides
  // it, a cautious estimate by size or duration, marked as one. Without a
  // lease (allowances off) the response is as before.
  const relayed = new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  if (campusLease) return settleCampusSealed(c, campusLease, relayed, campusSealedCost(upstream.ok, usage), exchange);
  return settleOnCompletion(c, lease, relayed, () => serverKey);
});

/**
 * Explicit 405 for non-POST on the ciphertext route, so a misconfigured client
 * gets a clear protocol error instead of falling through to the 404 page.
 */
sealedRoutes.all('/v1/*', (c) =>
  sealedError(
    'The Sealed ciphertext relay accepts POST only. Bodyless requests cannot carry an encrypted body; use GET /sealed/models for the catalog.',
    405,
  ),
);

/**
 * GET /sealed/models — Tinfoil's catalog with bare upstream model IDs.
 *
 * The dedicated `/sealed` route establishes provider provenance. Unlike the
 * plaintext proxy, this relay cannot strip a model prefix because the model
 * field is inside the EHBP-encrypted body. The catalog therefore advertises
 * the exact bare IDs clients must encrypt and send (for example `glm-5-3`).
 *
 * This is a plaintext catalog request carrying no user content, which is why it
 * is a separate endpoint from the ciphertext relay rather than a GET on it.
 */
sealedRoutes.get('/models', async (c) => {
  // Deliberately the ORG key, not the caller's per-user key. Listing models is
  // a plaintext, user-content-free request, and pinning it to a per-user
  // credential would make catalog availability depend on a user's inference
  // credential state. It also avoids minting a per-user key as a side effect of mere
  // catalog browsing, which would defeat the on-demand minting in the relay.
  const serverKey = c.env.TINFOIL_API_KEY;
  if (!serverKey) return sealedError('Sealed lane is misconfigured.', 503);

  const data = await fetchSealedModels(c.env);
  if (!data) return sealedError('Sealed catalog unavailable upstream.', 502);
  return c.json({ object: 'list', data });
});
import { callerAuthority } from '../sandboxCredentials';
