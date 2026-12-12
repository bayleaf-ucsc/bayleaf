/**
 * API Proxy Route Handlers
 *
 * Proxies Chat Completions (/v1/chat/completions) and Responses API
 * (/v1/responses) requests without modifying caller instructions.
 * Resolves sk-bayleaf- proxy tokens to real OR keys via D1.
 * Supports Campus Pass for on-campus users.
 *
 * Note: this sub-app is mounted at /v1, so paths are relative to /v1.
 */

import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import type { Context } from 'hono';
import { proxy } from 'hono/proxy';
import type { AppEnv } from '../types';
import { OPENROUTER_API, BEDROCK_MANTLE_API, VERTEX_MODELS, isVertexEnabled, isBedrockEnabled, altBackend, ALT_BACKENDS, isBackendEnabled } from '../constants';
import { resolveAuth, type AuthResult } from '../utils/auth';
import { explainStandardAllowance, resolveBackendCredential, sendWithHeal, type BackendCredentialHandle } from '../utils/backend';
import { getGCPAccessToken } from '../utils/gcp';
import { campusAllowanceMessage, checkAndIncrement, inspectCounter, parseLimit } from '../utils/campusRpd';
import { checkOpenWeightModel, hasPublishedWeights, openRouterSlug } from '../openWeight';
import { enforceGrantModel, requireScope } from '../grants';
import {
  admitCampus, admitStandard, allowancesEnabled, baselineReplacement, declaredBytes, inspectCampusMeters, releaseCampus,
  settleAfterFailure, settleCampusOpenRouter, settleOnCompletion,
} from '../allowances';
import { fetchBedrockModels, supportsOpenRouterOperation, supportsOpenRouterModels } from '../standardModels';
import {
  ChatCompletionRequestSchema,
  ChatCompletionResponseSchema,
  ResponseRequestSchema,
  ApiErrorSchema,
} from '../schemas';

export const proxyRoutes = new OpenAPIHono<AppEnv>();

/**
 * Per-key daily request limits, sourced from the ALT_BACKENDS table so the
 * dashboard, error messages, and `data.bayleaf` payload all agree. Resets at
 * midnight UTC.
 */
const VERTEX_RPD_LIMIT = altBackend('vertex')!.rpdLimit;
const BEDROCK_RPD_LIMIT = altBackend('bedrock')!.rpdLimit;

// ── GET / (mounted as /v1) — bare root returns 200 OK ─────────────
// Some agent harnesses probe the base_url to test connectivity.
proxyRoutes.get('/', (c) => c.body(null, 200));

/**
 * Enforce the Campus Pass per-IP daily request limit. No-op for keyed users.
 * Returns null on pass, or a 429 JSON Response on cap-exceeded.
 *
 * Called by every billable standard inference route: /chat/completions,
 * /responses, /decisions and the POST /v1/* catch-all. Inspection routes
 * (/models, /auth/key) and GET passthroughs are not gated.
 *
 * With ALLOWANCES_ENABLED on, the Campus Pass dollar meters replace this
 * counter (`sendMetered`), so it is a no-op unless `priced` is false: the
 * vertex:/bedrock: backends report no per-request cost, so their Campus Pass
 * traffic stays on the request counter.
 */
export async function enforceCampusRpd(
  env: AppEnv['Bindings'],
  auth: AuthResult,
  priced = true,
): Promise<Response | null> {
  if (!auth.isCampusMode) return null;
  // In campus mode, isCampusPassEligible guarantees clientIp is non-null
  // (getAuthIP returned an on-campus IP). Guard for the type system.
  if (!auth.clientIp) return null;
  if (allowancesEnabled(env) && priced) return null;
  const limit = parseLimit(env.CAMPUS_RPD_LIMIT);
  const status = await checkAndIncrement(env.CAMPUS_RPD, auth.clientIp, limit);
  if (status === null) return null;
  return Response.json(
    {
      error: {
        message: campusAllowanceMessage(status),
        code: 429,
      },
    },
    {
      status: 429,
      headers: { 'Access-Control-Allow-Origin': '*' },
    },
  );
}

/**
 * Set the `user` field for OR per-user attribution. Always overwritten, never
 * caller-chosen, so one caller cannot attribute traffic to another address.
 */
function injectUser(body: { user?: string }, auth: AuthResult): void {
  if (auth.userEmail) {
    body.user = auth.userEmail;
  } else if (auth.isCampusMode) {
    body.user = 'campus-anonymous';
  } else {
    delete body.user;
  }
}

/**
 * Pin ZDR in the request body as well as in OpenRouter account settings.
 *
 * The account-level ZDR-only setting is on, but it is invisible to anyone
 * auditing this repository. Overwriting here (not rejecting) makes the
 * guarantee legible from source; it is belt and suspenders. Caller routing
 * preferences (order, only, sort, ...) survive; the retention fields cannot be
 * loosened. Mirrors the allowlisted payload in decisions.ts.
 */
function forceZdr(body: Record<string, unknown>): void {
  const p = body.provider;
  const provider = p && typeof p === 'object' && !Array.isArray(p) ? p : {};
  body.provider = { ...provider, data_collection: 'deny', zdr: true };
}

/**
 * Refuse OpenRouter server-side tools (web search via Exa, PDF/OCR parsing, ...).
 *
 * They send request content to processors outside the ZDR provider set and
 * PRIVACY.md's subprocessor list, and on Campus Pass they bill the shared pool
 * key. Rejected rather than stripped so callers never silently lose a search
 * they asked for; BayLeaf's own /web/search and /web/fetch are the alternative.
 */
const SERVER_TOOL_FIELDS = ['plugins', 'web_search_options'] as const;
function rejectServerTools(c: Context<AppEnv>, body: Record<string, unknown>): Response | null {
  // Tool entries OpenRouter executes itself; client-executed function/custom tools pass.
  const serverTool = Array.isArray(body.tools) && body.tools.some(t =>
    /^(web_search|openrouter:)/.test(String((t as { type?: unknown } | null)?.type ?? '')));
  const field = serverTool ? 'tools' : SERVER_TOOL_FIELDS.find(key => key in body);
  return field ? c.json({ error: { code: 400, message:
    `\`${field}\` (OpenRouter server-side tools) is not supported. Use /web/search or /web/fetch; see https://api.bayleaf.dev/llms.txt.` } }, 400) : null;
}

/** API keys and all their app tokens share one atomic daily counter. */
async function enforceKeyedBackendRpd(c: Context<AppEnv>, auth: AuthResult, key: string): Promise<Response | null> {
  if (!auth.userKeyRow) return null; // Campus Pass has its own shared guard.
  const backend = altBackend(key)!;
  const today = new Date().toISOString().slice(0, 10);
  // Column identifiers come exclusively from the internal backend table.
  const count = backend.rpdCountField, date = backend.rpdDateField;
  const accepted = await c.env.DB.prepare(`UPDATE user_keys
    SET ${count} = CASE WHEN ${date} = ? THEN ${count} + 1 ELSE 1 END, ${date} = ?
    WHERE ${callerAuthority(auth.userKeyRow).sql} AND (${date} <> ? OR ${count} < ?)
    RETURNING email`).bind(today, today, ...callerAuthority(auth.userKeyRow).values, today, backend.rpdLimit).first();
  if (accepted) return null;
  const owner = auth.credential === 'grant' ? 'The app token creator’s' : 'Your API account’s';
  return c.json({ error: {
    message: `${owner} ${backend.label} daily request allowance is used up (${backend.rpdLimit} requests). `
      + 'Resets at midnight UTC. Web tools and other inference backends still work if your access permits them.',
    code: 429,
  } }, 429);
}

/**
 * No usable upstream credential could be obtained for this caller.
 *
 * Reached when a per-user key could not be minted (provider admin API down or
 * rejecting) or when the Campus Pass pool binding is unset. Deliberately a 503
 * rather than a 401: the caller authenticated fine, it is our side that cannot
 * currently talk to the provider on their behalf.
 *
 * Note there is no fallback to the campus pool key for a keyed user. Silently
 * substituting a shared credential would keep the request working while
 * destroying the per-user attribution that spend accounting depends on, and it
 * would bill one user's traffic to the shared pool.
 */
export function upstreamCredentialUnavailable(c: Context<AppEnv>) {
  return c.json({
    error: {
      message: 'Could not obtain an upstream credential for your account. This is a BayLeaf-side problem, not a problem with your key; please retry shortly.',
      code: 503,
    },
  }, 503);
}

function openWeightForbidden(c: Context<AppEnv>, model: string) {
  return c.json({
    error: {
      message: `BayLeaf API could not verify published open weights for OpenRouter model "${model}". Closed-weight models and models with indeterminate status are not permitted.`,
      code: 403,
    },
  }, 403);
}

/** API keys may request fallbacks, but every selectable slug obeys the same policy. */
async function enforceTextFallbacks(c: Context<AppEnv>, body: Record<string, unknown>): Promise<Response | null> {
  if (body.route !== undefined && body.route !== 'fallback')
    return c.json({ error: { code: 400, message: 'Only explicit model fallback routing is supported.' } }, 400);
  if (body.models === undefined) return null;
  if (!Array.isArray(body.models) || body.models.length < 1 || body.models.length > 16
    || body.models.some(m => typeof m !== 'string' || !m.includes('/') || /\s/.test(m)
      || (m.includes(':') && !m.startsWith('openrouter:') && m.indexOf(':') < m.indexOf('/'))))
    return c.json({ error: { code: 400, message: 'Specify 1–16 OpenRouter fallback model slugs.' } }, 400);
  const models = (body.models as string[]).map(openRouterSlug);
  for (const model of models) if (await checkOpenWeightModel(model, c.env) !== 'open') return openWeightForbidden(c, model);
  if (!await supportsOpenRouterModels(models, ['text']))
    return c.json({ error: { code: 400, message: 'Every fallback must have verified ZDR text-generation support.' } }, 400);
  body.models = models;
  return null;
}

/**
 * Forward OpenRouter inference under the caller's dollar allowance
 * (src/allowances.ts; a no-op unless ALLOWANCES_ENABLED): the account's meters
 * for a keyed caller, the network address's for Campus Pass. Admission happens
 * after every policy check, so a refused request never takes a lease. A keyed
 * response is settled after its body ends, against whichever key served it; a
 * Campus Pass response is charged the `usage.cost` it carries, read as it
 * passes, because the shared pool key's counter cannot say whose it was.
 */
export async function sendMetered(
  c: Context<AppEnv>, auth: AuthResult, cred: BackendCredentialHandle,
  send: (secret: string) => Promise<Response>, heal = true, body?: unknown,
): Promise<Response> {
  const campus = await admitCampus(c, auth, 'standard');
  if (campus instanceof Response) return campus;
  if (campus) {
    // What an unknown cost is estimated from (allowances.ts): the size of the
    // JSON body forwarded (`body`, else the declared Content-Length) and when.
    // Measured only if an estimate is needed, after the response.
    const request = { requestBytes: body === undefined ? declaredBytes(c.req.raw.headers)
      : () => new TextEncoder().encode(JSON.stringify(body)).length, sentAt: Date.now() };
    let response: Response;
    try {
      response = heal ? await sendWithHeal(cred, c.env, send) : await send(cred.secret);
    } catch (error) {
      // No response at all: nothing is charged, as on the Sealed lane.
      releaseCampus(c, campus);
      throw error;
    }
    // Pool credentials are never healed (no row), so cred.secret served it.
    return settleCampusOpenRouter(c, campus, response, cred.secret, request);
  }
  const lease = await admitStandard(c, auth, cred);
  if (lease instanceof Response) return lease;
  // Admission may have healed a key OpenRouter no longer had.
  const handle = lease ? { ...cred, secret: lease.secret, row: lease.row } : cred;
  let used = handle.secret;
  const tracked = async (secret: string) => {
    // A heal's replacement key is baselined before its retry, as at admission.
    if (lease && secret !== used && !await baselineReplacement(c.env, lease, secret)) return c.json({ error: { code: 503,
      message: 'Usage allowances are temporarily unavailable. This is a BayLeaf-side problem; please retry shortly.' } }, 503);
    used = secret;
    return send(secret);
  };
  let response: Response;
  try {
    response = heal ? await sendWithHeal(handle, c.env, tracked) : await tracked(handle.secret);
  } catch (error) {
    settleAfterFailure(c, lease, used);
    throw error;
  }
  return settleOnCompletion(c, lease, response, () => used);
}

/** Forward a modified JSON body to OpenRouter and return the response. */
async function forwardJson(
  url: string,
  authorization: string,
  body: unknown,
): Promise<Response> {
  const res = await proxy(url, {
    method: 'POST',
    headers: {
      'Authorization': authorization,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  res.headers.set('Access-Control-Allow-Origin', '*');
  return res;
}

// ── POST /responses — Responses API proxy ─────────────────────────

const responsesRoute = createRoute({
  method: 'post',
  path: '/responses',
  middleware: [requireScope('inference.responses')] as const,
  operationId: 'createResponse',
  tags: ['LLM'],
  summary: 'Responses API',
  description:
    'OpenAI Responses API endpoint. Caller-provided `instructions` are forwarded unchanged.',
  security: [{ Bearer: [] }, {}] as Record<string, string[]>[],
  request: {
    body: {
      required: true,
      content: {
        'application/json': {
          schema: ResponseRequestSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Response result',
      content: {
        'application/json': {
          schema: z.object({}).passthrough().openapi({
            description: 'OpenAI Responses API response object',
          }),
        },
      },
    },
    400: {
      description: 'Invalid request body',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
    401: {
      description: 'Missing, invalid, revoked, or expired credential. App token expiry uses error.code=token_expired and WWW-Authenticate: Bearer error="invalid_token".',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
    403: {
      description: 'The model is not verifiably open-weight, or exceeds the app token scope (error.code=insufficient_scope).',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
  },
});

proxyRoutes.openapi(responsesRoute, async (c) => {
  const auth = await resolveAuth(c);
  // Auth guard: resolveAuth() returns a pre-built error Response when auth
  // fails. This is a raw Response, not a typed Hono response, because the
  // auth layer is shared across routes and predates the OpenAPI types.
  if (auth instanceof Response) return auth as any;

  const rpdRejection = await enforceCampusRpd(c.env, auth);
  if (rpdRejection) return rpdRejection as any;

  const body = c.req.valid('json') as {
    model: string;
    user?: string;
    [k: string]: unknown;
  };

  const model = openRouterSlug(body.model);
  const grantRejection = enforceGrantModel(c, body);
  if (grantRejection) return grantRejection as any;
  const toolRejection = rejectServerTools(c, body);
  if (toolRejection) return toolRejection as any;
  if (await checkOpenWeightModel(model, c.env) !== 'open') {
    return openWeightForbidden(c, model) as any;
  }
  body.model = model;

  const fallbackRejection = await enforceTextFallbacks(c, body);
  if (fallbackRejection) return fallbackRejection as any;
  if (!await supportsOpenRouterOperation(model, 'text'))
    return c.json({ error: { message: 'This model does not have verified text-generation support.', code: 400 } }, 400) as any;

  injectUser(body, auth);
  forceZdr(body);

  // Proxy passthrough: forwarding the upstream response verbatim. The actual
  // response shape comes from OpenRouter, not from our Zod schema.
  const cred = await resolveBackendCredential(auth, 'openrouter', c.env);
  if (!cred) return upstreamCredentialUnavailable(c) as any;

  const response = await sendMetered(c, auth, cred, (secret) =>
    forwardJson(`${OPENROUTER_API}/responses`, `Bearer ${secret}`, body), true, body);
  return explainStandardAllowance(response, auth, c.env) as any;
}, (result, c) => {
  if (!result.success) {
    // Hook return type is not modeled by the library's generics
    return c.json({ error: { message: 'Invalid JSON in request body.', code: 400 } }, 400) as any;
  }
});

// ── POST /chat/completions — Chat Completions proxy ───────────────

const chatCompletionsRoute = createRoute({
  method: 'post',
  path: '/chat/completions',
  middleware: [requireScope('inference.chat')] as const,
  operationId: 'chatCompletions',
  tags: ['LLM'],
  summary: 'Chat Completions',
  description:
    'OpenAI-compatible chat completions endpoint. Supports streaming via `stream: true`. ' +
    'Caller-provided system and developer messages are forwarded unchanged. ' +
    'OpenRouter provider-routing settings are forwarded in the JSON body: to pin a known-working ' +
    'provider (for example, for consistent vision support), include `"provider": {"only": ["EXACT-PROVIDER-SLUG"], "allow_fallbacks": false}` ' +
    'on every request. Copy the exact endpoint slug from the model\'s OpenRouter page; ' +
    'unavailable or non-ZDR endpoints fail rather than switch providers. ' +
    '`provider.order` alone is a preference, not a strict pin; custom routing headers are not forwarded. ' +
    'ZDR is always enforced (`provider.zdr`/`data_collection` are overwritten). OpenRouter server-side tools ' +
    '(`plugins`, `web_search_options`, `web_search*` tool types) are rejected with 400; use `/web/search` and `/web/fetch`.',
  security: [{ Bearer: [] }, {}] as Record<string, string[]>[],
  request: {
    body: {
      required: true,
      content: {
        'application/json': {
          schema: ChatCompletionRequestSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Completion result (or SSE stream if `stream: true`)',
      content: {
        'application/json': {
          schema: ChatCompletionResponseSchema,
        },
      },
    },
    401: {
      description: 'Missing, invalid, revoked, or expired credential. App token expiry uses error.code=token_expired and WWW-Authenticate: Bearer error="invalid_token".',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
    403: {
      description: 'The model is not verifiably open-weight, or exceeds the app token scope (error.code=insufficient_scope).',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
  },
});

proxyRoutes.openapi(chatCompletionsRoute, async (c) => {
  const auth = await resolveAuth(c);
  // Auth guard — see note on responsesRoute handler above.
  if (auth instanceof Response) return auth as any;

  const rpdRejection = await enforceCampusRpd(c.env, auth);
  if (rpdRejection) return rpdRejection as any;

  const body = c.req.valid('json') as {
    model?: unknown;
    user?: string;
    [k: string]: unknown;
  };

  injectUser(body, auth);

  // Prefix routing
  const grantRejection = enforceGrantModel(c, body);
  if (grantRejection) return grantRejection as any;
  const toolRejection = rejectServerTools(c, body);
  if (toolRejection) return toolRejection as any;
  const modelStr = typeof body.model === 'string' ? body.model : '';
  
  if (modelStr.startsWith('vertex:')) {
    // Master kill-switch: when the Vertex backend is disabled, reject `vertex:`
    // traffic before any GCP auth. Fail closed (issue #36 — no credible ZDR
    // path with Google). Mirror this guard for any future alternate backend.
    if (!isVertexEnabled(c.env)) {
      return c.json({ error: { message: 'The Vertex AI backend is currently disabled. Use an `openrouter:` model instead. See https://api.bayleaf.dev/llms.txt for available models.', code: 503 } }, 503) as any;
    }
    // Keyed users: enforce per-key Vertex RPD against the user_keys row.
    // Campus Pass users: already counted by enforceCampusRpd above (one
    // unified per-IP counter applies across all providers); no per-key
    // bookkeeping exists or is needed. With dollar allowances on, Vertex
    // reports no per-request cost, so Campus Pass stays on the counter.
    if (allowancesEnabled(c.env)) {
      const campusLimit = await enforceCampusRpd(c.env, auth, false);
      if (campusLimit) return campusLimit as any;
    }
    const backendLimit = await enforceKeyedBackendRpd(c, auth, 'vertex');
    if (backendLimit) return backendLimit as any;

    // Rewrite model name
    let targetModel = modelStr.replace('vertex:', '');
    if (!targetModel.includes('/')) {
      targetModel = `google/${targetModel}`;
    }
    body.model = targetModel;

    // Forward to Vertex OpenAI-compatible endpoint.
    // We route all Vertex traffic through the `global` location because some
    // partner MaaS models (e.g. zai-org/glm-*) are only published there. Gemini
    // models are also available globally, so a single endpoint covers all cases.
    try {
      const accessToken = await getGCPAccessToken(c.env.GCP_SERVICE_ACCOUNT_EMAIL, c.env.GCP_SERVICE_ACCOUNT_PRIVATE_KEY);
      const projectId = c.env.GCP_PROJECT_ID;
      const vertexUrl = `https://aiplatform.googleapis.com/v1beta1/projects/${projectId}/locations/global/endpoints/openapi/chat/completions`;

      return forwardJson(vertexUrl, `Bearer ${accessToken}`, body) as any;
    } catch (e: any) {
      return c.json({ error: { message: `Failed to route to Vertex AI: ${e.message}`, code: 500 } }, 500) as any;
    }
  } else if (modelStr.startsWith('bedrock:')) {
    // Master kill-switch: when the Bedrock backend is disabled, reject
    // `bedrock:` traffic before any upstream call. Fail closed (issue #41 —
    // the POC token is from a non-BAA personal account; production needs an
    // enterprise-account key). Mirror of the Vertex guard above.
    if (!isBedrockEnabled(c.env)) {
      return c.json({ error: { message: 'The Amazon Bedrock backend is currently disabled. Use an `openrouter:` model instead. See https://api.bayleaf.dev/llms.txt for available models.', code: 503 } }, 503) as any;
    }
    // Keyed users: enforce per-key Bedrock RPD against the user_keys row.
    // Bedrock spend goes to AWS, not OpenRouter, so it is not metered by the
    // OpenRouter dollar budget and needs its own counter. Campus Pass users
    // are already counted by enforceCampusRpd above (unified per-IP counter
    // across all providers); no per-key bookkeeping exists or is needed.
    // As for Vertex, the counter still applies with dollar allowances on.
    if (allowancesEnabled(c.env)) {
      const campusLimit = await enforceCampusRpd(c.env, auth, false);
      if (campusLimit) return campusLimit as any;
    }
    const backendLimit = await enforceKeyedBackendRpd(c, auth, 'bedrock');
    if (backendLimit) return backendLimit as any;

    // Strip the `bedrock:` prefix; forward the mantle model id verbatim
    // (e.g. `bedrock:google.gemma-3-12b-it` -> `google.gemma-3-12b-it`).
    // mantle ids already carry their owner segment, so no rewrite beyond
    // prefix removal. Auth is a static bearer token (no JWT minting).
    body.model = modelStr.replace('bedrock:', '');
    return forwardJson(`${BEDROCK_MANTLE_API}/chat/completions`, `Bearer ${c.env.BEDROCK_BEARER_TOKEN}`, body) as any;
  } else {
    // OpenRouter passthrough
    const model = openRouterSlug(modelStr);
    if (await checkOpenWeightModel(model, c.env) !== 'open') {
      return openWeightForbidden(c, model) as any;
    }
    body.model = model;
    const fallbackRejection = await enforceTextFallbacks(c, body);
    if (fallbackRejection) return fallbackRejection as any;
    if (!await supportsOpenRouterOperation(model, 'text'))
      return c.json({ error: { message: 'This model does not have verified text-generation support.', code: 400 } }, 400) as any;
    forceZdr(body);
    const cred = await resolveBackendCredential(auth, 'openrouter', c.env);
    if (!cred) return upstreamCredentialUnavailable(c) as any;

    const response = await sendMetered(c, auth, cred, (secret) =>
      forwardJson(`${OPENROUTER_API}/chat/completions`, `Bearer ${secret}`, body), true, body);
    return explainStandardAllowance(response, auth, c.env) as any;
  }
}, (result, c) => {
  if (!result.success) {
    // Hook return type is not modeled by the library's generics
    return c.json({ error: { message: 'Invalid JSON in request body.', code: 400 } }, 400) as any;
  }
});

// ── GET /models — Custom Models Interceptor ─────────────────────────
// Intercepts the models list to inject Vertex AI models and prefix OpenRouter models.

const modelsRoute = createRoute({
  method: 'get',
  path: '/models',
  operationId: 'listModels',
  tags: ['LLM'],
  summary: 'List available models',
  description: 'Lists open-weight models: OpenRouter entries (prefixed with openrouter:) are filtered to those OpenRouter reports as having published Hugging Face weights, plus Vertex AI (vertex:) and Amazon Bedrock (bedrock:) models when those backends are enabled. OpenRouter inference additionally verifies that the reported Hugging Face repository resolves.',
  security: [{ Bearer: [] }, {}],
  responses: {
    200: { description: 'Model list' },
    401: { description: 'Missing or invalid API key' },
  },
});

proxyRoutes.openapi(modelsRoute, async (c) => {
  const auth = await resolveAuth(c);
  if (auth instanceof Response) return auth as any;

  try {
    const cred = await resolveBackendCredential(auth, 'openrouter', c.env);
    if (!cred) return upstreamCredentialUnavailable(c) as any;

    const res = await sendWithHeal(cred, c.env, (secret) =>
      fetch(`${OPENROUTER_API}/models?output_modalities=text,decisions&zdr=true`, { headers: { Authorization: `Bearer ${secret}` } }));
    
    if (!res.ok) {
      return new Response(await res.text(), { status: res.status, headers: { 'Access-Control-Allow-Origin': '*' } }) as any;
    }

    const data = await res.json() as { data: any[] };

    // Open-weight listing policy (issue #25): list only models OpenRouter
    // reports as having published weights on HuggingFace. The predicate must be
    // truthiness, NOT != null: OR emits "" for most weightless models (127 of
    // 367 on 2026-07-29, including gpt-5.5), so a null check would silently
    // fail open. No hand-maintained override list: genuine misses (e.g.
    // mistral-large-2512) fail closed and are OpenRouter's to fix upstream.
    // Inference performs the stronger live repository check on cache misses.
    // If OR degrades the field to null-everything, both listing and routing
    // shrink closed rather than leaking proprietary models.
    const orModels = data.data
      .filter(hasPublishedWeights)
      .map(model => ({
        ...model,
        id: `openrouter:${model.id}`,
        name: `OpenRouter: ${model.name}`
      }));

    // Combine with Vertex models, but only when the Vertex backend is enabled.
    // When disabled, the picker must not advertise models we will reject.
    const vertexModels = isVertexEnabled(c.env) ? VERTEX_MODELS : [];

    // Bedrock (mantle) models are fetched live and prefixed with `bedrock:`,
    // only when the backend is enabled. Unlike Vertex's hardcoded curated
    // list, mantle's catalog shifts often, so we mirror its `/models` at
    // request time. A mantle failure must not break the whole listing — we
    // tolerate it by contributing no Bedrock entries (same posture as an OR
    // 5xx affecting only its own slice).
    const bedrockModels = await fetchBedrockModels(c.env);

    return c.json({ data: [...orModels, ...vertexModels, ...bedrockModels] }, 200, { 'Access-Control-Allow-Origin': '*' }) as any;
  } catch (e: any) {
    return c.json({ error: { message: `Failed to fetch models: ${e.message}`, code: 500 } }, 500, { 'Access-Control-Allow-Origin': '*' }) as any;
  }
});


// ── GET /auth/key — Augmented key info interceptor ────────────────
// OpenRouter exposes /v1/auth/key as a way for an agent to introspect its
// budget. Since BayLeaf splits traffic across two backends, we intercept this
// endpoint, forward to OpenRouter to get the OR-side limits, and splice in a
// `data.bayleaf` block describing per-backend usage. The OR-shaped top-level
// fields (data.usage, data.limit, data.limit_remaining, data.label, data.rate_limit)
// are passed through unchanged so existing OR-aware clients keep working.

const authKeyRoute = createRoute({
  method: 'get',
  path: '/auth/key',
  operationId: 'getKeyInfo',
  tags: ['LLM'],
  summary: 'Inspect API key budget',
  description:
    'Returns the OpenRouter `/auth/key` response augmented with a `data.bayleaf` ' +
    'block reporting per-backend usage. The `bayleaf.openrouter` sub-object ' +
    'mirrors the OR-side dollar budget. For keyed users, `bayleaf.vertex` ' +
    'reports the per-key requests-per-day budget consumed by `vertex:` model ' +
    'traffic. For Campus Pass connections, `bayleaf.campus` reports the ' +
    'unified per-IP requests-per-day budget covering all providers (Vertex ' +
    'and OpenRouter alike). When BayLeaf dollar allowances are enabled, ' +
    '`bayleaf.campus` also carries `meters` (the network address\'s 5-hour ' +
    'session and weekly dollar meters, the same shape as `/usage`) and ' +
    '`estimated_usd`; the meters then limit Campus Pass standard and Sealed ' +
    'inference, and the request counter only the `vertex:`/`bedrock:` backends.',
  security: [{ Bearer: [] }, {}],
  responses: {
    200: { description: 'Key info' },
    401: { description: 'Missing or invalid API key' },
  },
});

proxyRoutes.openapi(authKeyRoute, async (c) => {
  const auth = await resolveAuth(c);
  if (auth instanceof Response) return auth as any;

  // Fetch the OR-side response. We keep its status code and payload shape
  // for the top-level fields, then splice in our `bayleaf` augmentation.
  let orStatus: number;
  let orPayload: { data?: Record<string, unknown> } = {};
  try {
    const cred = await resolveBackendCredential(auth, 'openrouter', c.env);
    if (!cred) return upstreamCredentialUnavailable(c) as any;

    const res = await sendWithHeal(cred, c.env, (secret) =>
      fetch(`${OPENROUTER_API}/auth/key`, { headers: { Authorization: `Bearer ${secret}` } }));
    orStatus = res.status;
    if (res.ok) {
      orPayload = await res.json() as { data?: Record<string, unknown> };
    } else {
      // Forward OR's error verbatim — no augmentation makes sense here.
      return new Response(await res.text(), {
        status: res.status,
        headers: { 'Access-Control-Allow-Origin': '*' },
      }) as any;
    }
  } catch (e: any) {
    return c.json({ error: { message: `Failed to fetch key info: ${e.message}`, code: 500 } }, 500, { 'Access-Control-Allow-Origin': '*' }) as any;
  }

  const orData = orPayload.data ?? {};
  const orUsage = typeof orData.usage === 'number' ? orData.usage : null;
  const orLimit = typeof orData.limit === 'number' ? orData.limit : null;
  const orRemaining = typeof orData.limit_remaining === 'number'
    ? orData.limit_remaining
    : (orLimit !== null && orUsage !== null ? orLimit - orUsage : null);

  // Build the bayleaf augmentation. OR sub-block always present; Vertex only
  // when we have a keyed user (the per-key Vertex RPD counter lives in the
  // user_keys row). Campus sub-block present for Campus Pass connections,
  // reporting the unified per-IP RPD that covers all providers.
  // A request-per-day block: one per enabled alternate backend, plus `campus`.
  interface RpdBlock {
    requests_today: number;
    limit: number;
    limit_remaining: number;
    resets_at: string;
    applies_to: string;
  }
  // The dollar-denominated OpenRouter block; shape differs from RpdBlock because
  // OR meters spend, not request count.
  interface SpendBlock {
    usage: number | null;
    limit: number | null;
    limit_remaining: number | null;
    applies_to: string;
  }
  // Keyed by backend name so the ALT_BACKENDS loop below can fill it without a
  // hardcoded field per backend.
  // Campus Pass with dollar allowances on: the RpdBlock stays (additive change),
  // and the address meters are added beside it.
  type CampusMeters = NonNullable<Awaited<ReturnType<typeof inspectCampusMeters>>>;
  interface CampusBlock extends RpdBlock {
    meters?: CampusMeters['meters'] | null;
    estimated_usd?: number | null;
  }
  const bayleaf: Record<string, RpdBlock | SpendBlock | CampusBlock> = {
    openrouter: {
      usage: orUsage,
      limit: orLimit,
      limit_remaining: orRemaining,
      applies_to: 'models with prefix "openrouter:"',
    },
  };

  // Per-backend RPD, driven off ALT_BACKENDS so this surface can't drift from
  // /v1/models and the routing block. Only *enabled* backends are reported:
  // advertising a budget for a backend that answers 503 is worse than silence,
  // because an agent will plan around a capability it doesn't have.
  if (auth.userKeyRow) {
    const row = auth.userKeyRow;
    const today = new Date().toISOString().split('T')[0];
    // Next midnight UTC: bump to tomorrow's date and pin to 00:00:00Z.
    const tomorrow = new Date();
    tomorrow.setUTCHours(24, 0, 0, 0);
    for (const backend of ALT_BACKENDS) {
      if (!isBackendEnabled(c.env, backend.key)) continue;
      // If the stored date is stale, the next /v1/chat/completions call will
      // reset the counter to 1. From the agent's perspective, today's usage is
      // effectively zero — report it that way.
      const requestsToday = row[backend.rpdDateField] === today ? row[backend.rpdCountField] : 0;
      bayleaf[backend.key] = {
        requests_today: requestsToday,
        limit: backend.rpdLimit,
        limit_remaining: Math.max(0, backend.rpdLimit - requestsToday),
        resets_at: tomorrow.toISOString(),
        applies_to: `models with prefix "${backend.prefix}"`,
      };
    }
  }

  if (auth.isCampusMode && auth.clientIp) {
    const limit = parseLimit(c.env.CAMPUS_RPD_LIMIT);
    const status = await inspectCounter(c.env.CAMPUS_RPD, auth.clientIp, limit);
    const block: CampusBlock = {
      requests_today: status.count,
      limit: status.limit,
      limit_remaining: status.remaining,
      resets_at: status.resetsAt,
      applies_to: 'all /v1/chat/completions and /v1/responses requests (per network address)',
    };
    if (allowancesEnabled(c.env)) {
      // The meters now limit standard and Sealed inference; the request counter
      // above still limits only the unpriced vertex:/bedrock: backends.
      const metered = await inspectCampusMeters(c.env, auth.clientIp);
      block.meters = metered?.meters ?? null;
      block.estimated_usd = metered?.estimated_usd ?? null;
      block.applies_to = 'requests counter: vertex: and bedrock: models only; meters: all other standard and Sealed inference (per network address, per campus week)';
    }
    bayleaf.campus = block;
  }

  return c.json(
    { data: { ...orData, bayleaf } },
    orStatus as 200,
    { 'Access-Control-Allow-Origin': '*' },
  ) as any;
});


// ── Catch-all — General OpenRouter proxy ──────────────────────────
// Paths like /models, /auth/key, etc. These are documented in OpenAPI
// as a generic proxy but the handler forwards everything transparently.

const proxyGetRoute = createRoute({
  method: 'get',
  path: '/{path}',
  operationId: 'proxyGet',
  tags: ['LLM'],
  summary: 'Generic /v1/* proxy (GET)',
  description:
    'Catch-all GET proxy for any `/v1/*` path not handled by a more specific route above. ' +
    'Forwards to OpenRouter with your resolved credentials. ' +
    'Note: chat completions are routed by `model` prefix to OpenRouter or Vertex AI; ' +
    'this catch-all only covers OpenRouter-only paths (rarely needed once `/v1/models`, ' +
    '`/v1/auth/key`, `/v1/chat/completions`, and `/v1/responses` are accounted for).',
  security: [{ Bearer: [] }, {}],
  request: {
    params: z.object({
      path: z.string().openapi({ example: 'credits' }),
    }),
  },
  responses: {
    200: { description: 'Proxied OpenRouter response' },
    401: {
      description: 'Missing, invalid, or revoked API key',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
  },
});

const proxyPostRoute = createRoute({
  method: 'post',
  path: '/{path}',
  operationId: 'proxyPost',
  tags: ['LLM'],
  summary: 'Generic /v1/* proxy (POST)',
  description:
    'Catch-all POST proxy for any `/v1/*` path not handled by a more specific route above. ' +
    'Forwards to OpenRouter with your resolved credentials.',
  security: [{ Bearer: [] }, {}],
  request: {
    params: z.object({
      path: z.string(),
    }),
  },
  responses: {
    200: { description: 'Proxied OpenRouter response' },
    401: {
      description: 'Missing, invalid, or revoked API key',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
  },
});

/**
 * Shared catch-all proxy handler.
 *
 * Accepts `Context<AppEnv>` (not the route-specific generic) because this
 * handler is shared between GET and POST catch-all routes and returns a raw
 * proxied Response from OpenRouter — not a typed Hono response.
 */
async function handleProxy(c: Context<AppEnv>): Promise<Response> {
  const url = new URL(c.req.url);
  const path = url.pathname.replace('/v1', '');
  const openRouterUrl = `${OPENROUTER_API}${path}${url.search}`;

  const auth = await resolveAuth(c);
  if (auth instanceof Response) return auth;

  // The System One alias must not bypass the typed decision policy/quota path.
  if (path.replace(/\/+$/, '') === '/systemone') return c.json({ error: {
    code: 400, message: 'Use /v1/decisions for typed inference.',
  } }, 400);

  if (c.req.method === 'POST') {
    let body: Record<string, unknown>;
    try {
      body = await c.req.json() as Record<string, unknown>;
    } catch {
      return openWeightForbidden(c, 'unknown');
    }
    if (typeof body.model !== 'string') return openWeightForbidden(c, 'unknown');
    const toolRejection = rejectServerTools(c, body);
    if (toolRejection) return toolRejection;

    const model = openRouterSlug(body.model);
    if (await checkOpenWeightModel(model, c.env) !== 'open') {
      return openWeightForbidden(c, model);
    }
    body.model = model;

    const fallbackRejection = await enforceTextFallbacks(c, body);
    if (fallbackRejection) return fallbackRejection;
    if (!await supportsOpenRouterOperation(model, 'text'))
      return c.json({ error: { message: 'Use /v1/decisions for decision models.', code: 400 } }, 400);
    forceZdr(body);
    // Campus Pass inference on any path counts: the request counter while
    // allowances are off (this path once skipped it), the address meters in
    // sendMetered while they are on.
    const rpdRejection = await enforceCampusRpd(c.env, auth);
    if (rpdRejection) return rpdRejection;
    const cred = await resolveBackendCredential(auth, 'openrouter', c.env);
    if (!cred) return upstreamCredentialUnavailable(c);
    // No sendWithHeal here, deliberately, even though the parsed body would make
    // the call replayable. The caller chooses the upstream path, so a 401 is not
    // evidence of a dead credential: a valid inference key gets 401 on
    // management-only paths such as /keys. Healing on it would let any caller
    // mint a fresh $5/day key at will, resetting their budget and any per-user
    // cap from spend-limits.mjs. A truly dead key surfaces as 401 here and is
    // healed by the next fixed-path route (/chat/completions, /responses,
    // /decisions).
    const response = await sendMetered(c, auth, cred,
      (secret) => forwardJson(openRouterUrl, `Bearer ${secret}`, body), false, body);
    return explainStandardAllowance(response, auth, c.env);
  }

  // GET passthroughs have no request body and need no model-policy decision.
  const cred = await resolveBackendCredential(auth, 'openrouter', c.env);
  if (!cred) return upstreamCredentialUnavailable(c);
  const res = await proxy(openRouterUrl, {
    ...c.req,
    headers: {
      ...c.req.header(),
      Authorization: `Bearer ${cred.secret}`,
      host: undefined,
    },
  });
  res.headers.set('Access-Control-Allow-Origin', '*');
  return res;
}

// Proxy passthrough: the handler returns a raw Response from OpenRouter,
// not a typed Hono response matching the route's declared schema.
proxyRoutes.openapi(proxyGetRoute, async (c) => handleProxy(c) as any);
proxyRoutes.openapi(proxyPostRoute, async (c) => handleProxy(c) as any);
import { callerAuthority } from '../sandboxCredentials';
