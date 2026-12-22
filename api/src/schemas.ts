/**
 * Zod Schemas
 *
 * Single source of truth for request/response validation AND OpenAPI spec
 * generation. Every schema here is used both at runtime (via Zod parse) and
 * at doc-generation time (via @hono/zod-openapi).
 */

import { z } from '@hono/zod-openapi';
import { SERVICE_DEFS } from './serviceDefs';

const DecisionContextSchema = z.union([z.string(), z.record(z.string(), z.unknown()), z.array(z.unknown())]);
const DecisionQuestionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('noul'), instructions: DecisionContextSchema,
    criteria: z.object({ true: DecisionContextSchema, false: DecisionContextSchema }).strict().optional() }).strict(),
  z.object({ type: z.literal('choice'), instructions: DecisionContextSchema,
    criteria: z.record(z.string(), DecisionContextSchema.nullable()).refine(v => Object.keys(v).length >= 2 && Object.keys(v).length <= 255) }).strict(),
  z.object({ type: z.literal('score'), instructions: DecisionContextSchema,
    criteria: z.array(DecisionContextSchema).min(1).max(128) }).strict(),
]);
const EmbeddedDecisionMediaSchema = z.union([
  z.string().startsWith('data:').max(24 * 1024 * 1024),
  z.object({ content_type: z.string().regex(/^(image|audio|video)\/[a-zA-Z0-9.+-]+$/),
    base64: z.string().min(4).max(24 * 1024 * 1024) }).strict(),
]).openapi('EmbeddedDecisionMedia');
export const DecisionRequestSchema = z.object({
  model: z.string().min(1).max(256), state: DecisionContextSchema,
  questions: z.record(z.string().regex(/^[A-Za-z0-9_.-]{1,100}$/), DecisionQuestionSchema)
    .refine(v => Object.keys(v).length >= 1 && Object.keys(v).length <= 64),
  provider: z.object({
    data_collection: z.enum(['allow', 'deny']).nullable().optional(), zdr: z.boolean().nullable().optional(),
    order: z.array(z.string()).optional(), only: z.array(z.string()).optional(), ignore: z.array(z.string()).optional(),
    allow_fallbacks: z.boolean().optional(), require_parameters: z.boolean().optional(),
    sort: z.enum(['price', 'throughput', 'latency']).optional(),
    max_price: z.record(z.string(), z.string()).optional(),
  }).strict().optional(),
  images: z.array(EmbeddedDecisionMediaSchema).max(4).optional(),
  audio: z.array(EmbeddedDecisionMediaSchema).max(4).optional(),
  videos: z.array(EmbeddedDecisionMediaSchema).max(2).optional(),
}).strict().openapi('DecisionRequest', {
  description: 'Typed decisions over text/JSON and qualified embedded media. Clef/Clef Flash accept PNG/JPEG; Clef Omni additionally accepts PCM16 WAV and conventional MP4 without edit lists/fragments. Media pins Cloudflare with no fallback and forced ZDR. See Decisions guidance for conservative byte, duration and text limits. No remote URLs, nested media parts, uploads, tracing or broadcast fields.',
});
const DecisionProbabilitySchema = z.number().min(0).max(1);
export const DecisionResponseSchema = z.object({
  id: z.string().optional(), model: z.string(), provider: z.string().optional(),
  answers: z.record(z.string(), z.discriminatedUnion('type', [
    z.object({ type: z.literal('noul'), noul: DecisionProbabilitySchema }),
    z.object({ type: z.literal('choice'), choice: z.string(),
      probabilities: z.record(z.string(), DecisionProbabilitySchema).optional(), confidence: DecisionProbabilitySchema.optional() }),
    z.object({ type: z.literal('score'), score: z.number(),
      probabilities: z.record(z.string(), DecisionProbabilitySchema).optional(), confidence: DecisionProbabilitySchema.optional(),
      legend: z.record(z.string(), DecisionContextSchema).optional() }),
  ])),
  usage: z.object({ input_tokens: z.number().int().nonnegative(), output_tokens: z.number().int().nonnegative(),
    cost: z.number().nonnegative().optional() }),
}).openapi('DecisionResponse');

/** 5-hour session and weekly dollar meters: an account's (`/usage`) or a Campus Pass network address's. */
const AllowanceMetersSchema = z.object({
  session: z.object({
    unit: z.literal('usd'), used: z.number(), limit: z.number(), status: z.enum(['ok', 'exhausted']),
    started_at: z.iso.datetime().nullable().describe('Null when no session is open; the next admitted request opens one.'),
    resets_at: z.iso.datetime().nullable(),
  }).describe('5-hour window opened by the first admitted request.'),
  weekly: z.object({
    unit: z.literal('usd'), used: z.number(), limit: z.number(), status: z.enum(['ok', 'exhausted']),
    resets_at: z.iso.datetime().describe('Next Monday 00:00 America/Los_Angeles.'),
  }),
});

export const CampusPassResponseSchema = z.object({
  campus_network: z.boolean().nullable().describe('Whether the trusted client IP matches campus ranges. Null means the address or configuration is unavailable.'),
  enabled: z.boolean().describe('Whether campus ranges and the standard inference pool credential are configured.'),
  inference: z.object({
    provider: z.literal('openrouter'),
    status: z.enum(['available', 'unavailable', 'unknown']),
    reasons: z.array(z.enum(['off_campus', 'network_unknown', 'disabled', 'quota_exhausted', 'quota_unknown',
      'pool_key_unavailable', 'pool_budget_exhausted', 'shared_credit_exhausted', 'upstream_unknown'])),
  }).describe('Advisory only: available means no known blocker, not a reservation or model-health guarantee. Does not describe Sealed.'),
  quota: z.object({
    remaining: z.number().int().nonnegative(), limit: z.number().int().positive(),
    resets_at: z.iso.datetime(), scope: z.literal('network_address'), approximate: z.literal(true),
  }).nullable().describe('Read-only daily inference counter, shared across Campus Pass lanes. IPv4 per address, IPv6 per /64. Null off-campus or when inspection fails. KV is eventually consistent. When `meters` is present, the meters limit standard and Sealed inference and this counter only the vertex:/bedrock: backends.'),
  shared_credit: z.object({
    status: z.enum(['available', 'unavailable', 'unknown']),
    checked_at: z.iso.datetime().nullable(),
  }).describe('Combined pool-key and account-credit assessment. Provider metadata is cached for up to 15 seconds per Worker isolate; no dollar values are disclosed.'),
  meters: AllowanceMetersSchema.nullable().optional().describe('Present only when BayLeaf dollar allowances are enabled: this network address\'s 5-hour session and weekly meters for Campus Pass standard and Sealed inference, the same shape as `/usage`. IPv4 per address, IPv6 per /64; a new meter starts each Monday 00:00 Pacific, so a session still open then resets early. Null off-campus or when unavailable. Each request is charged its own cost as its response ends, so meters can exceed their limit by the cost of requests already running.'),
  estimated_usd: z.number().nonnegative().nullable().optional().describe('Present with `meters`: the part of this week\'s use charged as a cautious estimate by size or duration (responses whose cost BayLeaf cannot see, such as Sealed streams) rather than a reported cost. Null when meters are unavailable.'),
}).openapi('CampusPassResponse');

export const UsageResponseSchema = z.object({
  observed_at: z.iso.datetime(),
  budgets: z.array(z.object({
    provider: z.string(), unit: z.enum(['usd', 'requests']),
    status: z.enum(['available', 'unavailable', 'not_provisioned']),
    period: z.string().nullable(), used: z.number().nullable(),
    limit: z.number().nullable(), remaining: z.number().nullable(),
    resets_at: z.iso.datetime().nullable(),
    enforced: z.boolean().optional().describe('Present only when dollar allowances are enabled. False on a budget the meters replace (keyed Sealed requests), which then no longer limits or counts requests.'),
  })),
  meters: AllowanceMetersSchema.nullable().optional().describe('BayLeaf-enforced dollar allowances for keyed standard and Sealed inference (one pool), present only when enabled; null when unavailable. Costs are settled after each response ends: standard (OpenRouter) costs about 90 seconds later, once the provider has posted them, and Sealed costs a few seconds later, so meters trail spend and can exceed their limit. Costs are read from a running total per provider key, not per request, so near a session\'s end or Monday 00:00 Pacific a cost can count in the neighboring window, or in neither; it is never counted twice.'),
  resets: z.object({
    available: z.number().int().nonnegative().describe('Unexpired, unredeemed allowance resets. 0 when none.'),
    next_expiry: z.iso.datetime().nullable().describe('When the soonest-expiring one expires; null when none.'),
  }).nullable().optional().describe('Present only when dollar allowances are enabled; null when unavailable. Operators grant expiring allowance resets; only the person redeems one, on the API dashboard, emptying both meters. API keys and app tokens can read this count but cannot redeem.'),
}).openapi('UsageResponse');

export const WhoamiResponseSchema = z.object({
  credential: z.enum(['key', 'sandbox', 'grant', 'campus']).describe('key: API key. sandbox: controller-managed sandbox credential, acting for its owner. grant: app token holding identity.read, reflecting the grantor who approved it. campus: anonymous Campus Pass; no person is identified.'),
  email: z.string().nullable().describe('Account email the caller acts on behalf of, as recorded at sign-in. Null for Campus Pass.'),
}).openapi('WhoamiResponse');

export const DirectoryEntrySchema = z.object({
  cruzid: z.string(),
  name: z.string().nullable(),
  title: z.string().nullable().describe('Headline title; details may list more.'),
  email: z.string().nullable().describe('As published. Undergraduate emails are withheld by UCSC policy since 2026-02.'),
  phone: z.string().nullable(),
  details: z.record(z.string(), z.union([z.string(), z.array(z.string())])).describe('Every labelled field the directory publishes, keyed by its label verbatim (e.g. "Department/ College/ Unit", "Affiliation", "Research Interests"). Lists become arrays; line breaks become newlines. Fields appear only when populated and may be stale.'),
  links: z.array(z.object({ title: z.string(), url: z.string() })).describe('Published web links.'),
  source_url: z.string().describe('The campus directory page this was read from.'),
}).openapi('DirectoryEntry');

// ── Shared ────────────────────────────────────────────────────────

export const ApiErrorSchema = z.object({
  error: z.object({
    message: z.string(),
    code: z.union([z.number().int(), z.string()]),
  }),
}).openapi('ApiError');

// ── LLM: Chat Completions ────────────────────────────────────────

export const ChatCompletionRequestSchema = z.object({
  model: z.string().openapi({ example: 'openrouter/auto' }),
  messages: z.array(
    z.object({
      role: z.string().openapi({ example: 'user' }),
      content: z.any().optional().openapi({
        description:
          'Message content. String, null (for tool-call assistant messages), ' +
          'or an array of content parts (text, image_url, etc.).',
      }),
    }).passthrough(),
  ).openapi({
    description:
      'Supports all OpenAI message roles: system, user, assistant, tool, function. ' +
      'Extra fields (tool_calls, tool_call_id, name, etc.) are forwarded to the upstream provider.',
  }),
  stream: z.boolean().optional().default(false).openapi({
    description: 'If true, response is streamed as server-sent events.',
  }),
  temperature: z.number().optional().openapi({
    description: 'Sampling temperature (0-2).',
  }),
  max_tokens: z.number().int().optional().openapi({
    description: 'Maximum tokens to generate.',
  }),
}).passthrough().openapi('ChatCompletionRequest');

export const ChatCompletionResponseSchema = z.object({
  id: z.string(),
  object: z.literal('chat.completion'),
  model: z.string(),
  choices: z.array(
    z.object({
      index: z.number().int(),
      message: z.object({
        role: z.string(),
        content: z.string(),
      }),
      finish_reason: z.string(),
    }),
  ),
  usage: z.object({
    prompt_tokens: z.number().int(),
    completion_tokens: z.number().int(),
    total_tokens: z.number().int(),
  }).optional(),
}).openapi('ChatCompletionResponse');

// ── LLM: Responses API ──────────────────────────────────────────

export const ResponseRequestSchema = z.object({
  model: z.string().openapi({ example: 'openrouter/auto' }),
  input: z.union([
    z.string(),
    z.array(z.object({
      role: z.string(),
      content: z.any().optional(),
    }).passthrough()),
  ]).openapi({
    description:
      'The input to the model. Can be a string or array of message objects. ' +
      'Message content can be a string, null, or array of content parts.',
  }),
  instructions: z.string().optional().openapi({
    description: 'System instructions forwarded unchanged to the inference provider.',
  }),
}).passthrough().openapi('ResponseRequest');

// ── Sealed confidential inference ────────────────────────────────

export const SealedErrorSchema = z.object({
  error: z.object({
    message: z.string(),
    code: z.number().int(),
    lane: z.literal('sealed'),
  }),
}).openapi('SealedError');

export const SealedHealthResponseSchema = z.object({
  lane: z.literal('sealed'),
  enabled: z.literal(true),
  transport: z.literal('ehbp'),
  provider: z.literal('tinfoil'),
  server_credential_configured: z.boolean(),
  attestation_reachable: z.boolean(),
}).openapi('SealedHealthResponse');

// SDK relay parameters: a fresh 32-byte challenge and DNS names only.
export const SealedHostSchema = z.string().max(253).regex(
  /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+tinfoil\.sh$/,
);
const challenge = z.string().regex(/^[0-9a-f]{64}$/);
export const SealedRouterQuery = z.object({
  nonce: challenge,
  exclude: z.string().refine(value => value.split(',').every(host => SealedHostSchema.safeParse(host).success))
    .optional().openapi({ description: 'Comma-separated Tinfoil router hostnames already tried.' }),
}).strict();
export const SealedEnclaveQuery = z.object({ nonce: challenge, enclave: SealedHostSchema }).strict();

export const SealedAttestationRequestSchema = z.object({}).passthrough().openapi('SealedAttestationRequest', {
  description:
    'Tinfoil SDK routing metadata, relayed without interpretation. Clients should let the SDK construct this body.',
});

export const SealedAttestationResponseSchema = z.object({}).passthrough().openapi('SealedAttestationResponse', {
  description:
    'Signed attestation bundle verified by the client, including enclave evidence, certificate, and HPKE public key.',
});

export const SealedModelSchema = z.object({
  id: z.string().openapi({ example: 'glm-5-3' }),
  name: z.string().openapi({ example: 'GLM-5.3' }),
  object: z.string().openapi({ example: 'model' }),
  owned_by: z.string().openapi({ example: 'tinfoil' }),
  type: z.string().optional().openapi({ example: 'chat' }),
  context_window: z.number().int().optional(),
  endpoints: z.array(z.string()).optional(),
}).passthrough().openapi('SealedModel');

export const SealedModelsResponseSchema = z.object({
  object: z.literal('list'),
  data: z.array(SealedModelSchema),
}).openapi('SealedModelsResponse');

// ── Sandbox ──────────────────────────────────────────────────────

export const SandboxExecRequestSchema = z.object({
  command: z.string().openapi({
    description: 'Bash command to execute. Runs under `set -e -o pipefail` with a 120s timeout.',
  }),
  workdir: z.string().optional().default('/home/daytona/workspace').openapi({
    description: 'Working directory for the command.',
  }),
}).openapi('SandboxExecRequest');

export const SandboxExecResponseSchema = z.object({
  exitCode: z.number().int().openapi({
    description: 'Exit code of the command (0 = success).',
  }),
  output: z.string().openapi({
    description: 'Combined stdout and stderr output.',
  }),
}).openapi('SandboxExecResponse');

export const SandboxUploadResponseSchema = z.object({
  success: z.literal(true),
  path: z.string(),
  bytes: z.number().int(),
}).openapi('SandboxUploadResponse');

export const SandboxDeleteResponseSchema = z.object({
  success: z.literal(true),
  message: z.string(),
}).openapi('SandboxDeleteResponse');

export const SandboxStatusResponseSchema = z.object({
  id: z.string().nullable().openapi({
    description: 'Sandbox ID, or null if no sandbox exists yet.',
  }),
  state: z.string().openapi({
    description:
      'Current sandbox state: started, stopped, archived, error, starting, ' +
      'stopping, archiving, paused, pausing, deleting, or "none" if no sandbox exists yet.',
  }),
  cpu: z.number().optional().openapi({ description: 'Allocated vCPUs.' }),
  memory: z.number().optional().openapi({ description: 'Allocated memory in GiB.' }),
  disk: z.number().optional().openapi({ description: 'Allocated disk in GiB.' }),
  autoStopInterval: z.number().optional().openapi({
    description: 'Minutes of inactivity before the sandbox auto-stops.',
  }),
  autoArchiveInterval: z.number().optional().openapi({
    description: 'Minutes stopped before the sandbox auto-archives.',
  }),
  idlePauseMinutes: z.number().optional().openapi({ description: 'Minutes of inactivity before pausing a v2 workspace.' }),
  reservedCpu: z.number().optional().openapi({ description: 'Reserved vCPUs when the sandbox also has a burst limit.' }),
  reservedMemory: z.number().optional().openapi({ description: 'Reserved memory in GiB, when distinct from the cap.' }),
  createdAt: z.string().optional().openapi({ description: 'Creation timestamp (ISO 8601).' }),
  updatedAt: z.string().optional().openapi({ description: 'Last update timestamp (ISO 8601).' }),
}).openapi('SandboxStatusResponse');

export const SandboxPokeResponseSchema = z.object({
  id: z.string().openapi({ description: 'Sandbox ID.' }),
  state: z.string().openapi({ description: 'Sandbox state after the poke (started).' }),
  poked: z.literal(true).openapi({
    description: 'Confirms the inactivity timer was refreshed.',
  }),
}).openapi('SandboxPokeResponse');

export const SandboxStandbyResponseSchema = z.object({
  id: z.string().openapi({ description: 'Sandbox ID.' }),
  state: z.string().openapi({
    description: 'Sandbox state after the request: paused or stopped. A stop request on a stopped ' +
      'machine, or a pause request on a paused or stopped machine, changes nothing.',
  }),
  changed: z.boolean().openapi({ description: 'False when the machine was already in the requested (or a deeper) standby state.' }),
}).openapi('SandboxStandbyResponse');

// ── Computer use ─────────────────────────────────────────────────
// Computer-use handles travel in JSON, never URLs. All coordinates are native
// display pixels, not scaled screenshot coordinates.
const ComputerCoordinate = z.number().int().min(0).max(32767);
const ComputerButton = z.enum(['left', 'right', 'middle']).default('left');
const ComputerKey = z.string().min(1).max(64);
export const ComputerSessionRequestSchema = z.object({}).strict().openapi('ComputerSessionRequest');
export const ComputerSessionSchema = z.object({
  session: z.string().min(1).max(4096).describe('Opaque signed observation handle, not authority. Send with your owner credential in JSON; discard on session_ended.'),
}).strict().openapi('ComputerSession');
export const ComputerSessionResponseSchema = ComputerSessionSchema.extend({
  expires_at: z.number().int().describe('Unix seconds, at most 24 hours after opening. No compute or Desktop lifetime extension.'),
}).openapi('ComputerSessionResponse');
export const ComputerActionSchemas = {
  'mouse/move': ComputerSessionSchema.extend({ x: ComputerCoordinate, y: ComputerCoordinate }).strict().openapi('ComputerMouseMove'),
  'mouse/click': ComputerSessionSchema.extend({ x: ComputerCoordinate, y: ComputerCoordinate,
    button: ComputerButton, double: z.boolean().default(false) }).strict().openapi('ComputerMouseClick'),
  'mouse/drag': ComputerSessionSchema.extend({ startX: ComputerCoordinate, startY: ComputerCoordinate,
    endX: ComputerCoordinate, endY: ComputerCoordinate, button: ComputerButton }).strict().openapi('ComputerMouseDrag'),
  'mouse/scroll': ComputerSessionSchema.extend({ x: ComputerCoordinate, y: ComputerCoordinate,
    direction: z.enum(['up', 'down']), amount: z.number().int().min(1).max(100).default(1)
      .describe('Wheel ticks, not pixels.') }).strict().openapi('ComputerMouseScroll'),
  'mouse/down': ComputerSessionSchema.extend({ x: ComputerCoordinate.optional(), y: ComputerCoordinate.optional(),
    button: ComputerButton }).strict().refine(v => (v.x === undefined) === (v.y === undefined), 'Supply both coordinates or neither.').openapi('ComputerMouseDown'),
  'mouse/up': ComputerSessionSchema.extend({ x: ComputerCoordinate.optional(), y: ComputerCoordinate.optional(),
    button: ComputerButton }).strict().refine(v => (v.x === undefined) === (v.y === undefined), 'Supply both coordinates or neither.').openapi('ComputerMouseUp'),
  'keyboard/type': ComputerSessionSchema.extend({ text: z.string().min(1).max(4096)
    .regex(/^[^\x00-\x09\x0b\x0c\x0e-\x1f\x7f]*$/).describe('Unicode text. Newlines press Enter; tabs and other control characters are rejected.') }).strict().openapi('ComputerKeyboardType'),
  'keyboard/press': ComputerSessionSchema.extend({ key: ComputerKey,
    modifiers: z.array(z.enum(['ctrl', 'alt', 'shift', 'cmd'])).max(4).default([]) }).strict().openapi('ComputerKeyboardPress'),
  'keyboard/hotkey': ComputerSessionSchema.extend({ keys: z.string().min(1).max(256).describe('Toolbox combination such as ctrl+shift+t.') }).strict().openapi('ComputerKeyboardHotkey'),
  'keyboard/down': ComputerSessionSchema.extend({ key: ComputerKey }).strict().openapi('ComputerKeyboardDown'),
  'keyboard/up': ComputerSessionSchema.extend({ key: ComputerKey }).strict().openapi('ComputerKeyboardUp'),
};
const ComputerRegionSchema = z.object({ x: ComputerCoordinate, y: ComputerCoordinate,
  width: z.number().int().min(1).max(32768), height: z.number().int().min(1).max(32768) }).strict();
export const ComputerScreenshotSchema = ComputerSessionSchema.extend({
  region: ComputerRegionSchema.optional(), showCursor: z.boolean().default(false),
}).strict().openapi('ComputerScreenshot');
export const ComputerCompressedScreenshotSchema = ComputerScreenshotSchema.extend({
  format: z.enum(['png', 'jpeg', 'webp']).default('jpeg'), quality: z.number().int().min(1).max(100).default(70),
  scale: z.number().min(0.1).max(1).default(1).describe('Scale factor. Actions still use native display coordinates.'),
}).strict().openapi('ComputerCompressedScreenshot');
export const ComputerActionResponseSchema = z.object({ success: z.literal(true) }).openapi('ComputerActionResponse');
export const ComputerDisplayResponseSchema = z.object({ displays: z.array(z.object({
  x: z.number().int(), y: z.number().int(), width: z.number().int().positive(), height: z.number().int().positive(),
})) }).openapi('ComputerDisplayResponse');
export const ComputerWindowsResponseSchema = z.object({ windows: z.array(z.object({
  id: z.union([z.string(), z.number()]), title: z.string(),
  x: z.number().optional(), y: z.number().optional(), width: z.number().optional(), height: z.number().optional(),
})) }).describe('Advisory only: the observed Toolbox returns zero geometry and process IDs, not X window IDs. Use screenshots for targeting.').openapi('ComputerWindowsResponse');
export const ComputerScreenshotResponseSchema = z.union([
  z.object({ screenshot: z.string() }).passthrough(),
  z.object({ Screenshot: z.string() }).passthrough(),
]).describe('Streamed Toolbox JSON with base64 image bytes. Accept screenshot or Screenshot; additional provider metadata is advisory. No API storage or caching.').openapi('ComputerScreenshotResponse');

// ── Key management ───────────────────────────────────────────────
//
// POST|DELETE /key are dashboard plumbing (browser session-gated, called by the
// dashboard JS to provision or revoke an API key). They are intentionally
// not part of the public OpenAPI surface, so no schemas are exported here.
// Agent-facing budget introspection lives at /v1/auth/key, which works with
// bearer tokens and reports every backend.

// ── Web Search & Fetch ───────────────────────────────────────────

export const WebSearchRequestSchema = z.object({
  query: z.string().min(1).openapi({
    description: 'Search query string.',
    example: 'UC Santa Cruz computational media',
  }),
  max_results: z.number().int().min(1).max(20).optional().default(5).openapi({
    description: 'Maximum number of results to return (1–20, default 5).',
  }),
}).openapi('WebSearchRequest');

export const WebSearchResultSchema = z.object({
  title: z.string().openapi({ description: 'Page title.' }),
  url: z.string().openapi({ description: 'Page URL.' }),
  snippet: z.string().openapi({ description: 'Relevant snippet from the page.' }),
}).openapi('WebSearchResult');

export const WebSearchResponseSchema = z.object({
  results: z.array(WebSearchResultSchema).openapi({ description: 'Search results.' }),
  answer: z.string().optional().openapi({ description: 'AI-generated summary answer, if available.' }),
}).openapi('WebSearchResponse');

export const WebFetchRequestSchema = z.object({
  urls: z.union([
    z.string().url(),
    z.array(z.string().url()).min(1).max(20),
  ]).openapi({
    description:
      'A URL or array of URLs to fetch (up to 20). A single URL string returns a single result; ' +
      'an array fetches all URLs in one call.',
    example: 'https://example.com/article',
  }),
  format: z.enum(['markdown', 'text']).optional().default('markdown').openapi({
    description: 'Desired response format (default: markdown).',
  }),
}).openapi('WebFetchRequest');

export const WebFetchResultSchema = z.object({
  url: z.string().openapi({ description: 'The fetched URL.' }),
  content: z.string().openapi({ description: 'Page content in the requested format.' }),
}).openapi('WebFetchResult');

export const WebFetchFailureSchema = z.object({
  url: z.string().openapi({ description: 'The URL that failed to fetch.' }),
  error: z.string().openapi({ description: 'Reason the URL could not be fetched.' }),
}).openapi('WebFetchFailure');

export const WebFetchResponseSchema = z.object({
  results: z.array(WebFetchResultSchema).openapi({
    description: 'Successfully fetched pages.',
  }),
  failed_results: z.array(WebFetchFailureSchema).optional().openapi({
    description: 'URLs that could not be fetched, if any.',
  }),
}).openapi('WebFetchResponse');

// ── Meta ─────────────────────────────────────────────────────────

export const RecommendedModelResponseSchema = z.object({
  model: z.string(),
  name: z.string(),
}).openapi('RecommendedModelResponse');

export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  timestamp: z.string().datetime(),
}).openapi('HealthResponse');

// ── Transient previews ─────────────────────────────────────────────

// Lathe #98 wire contract. ASCII bounds make character and byte counts equal.
const RESERVED_PREVIEW_HEADERS = new Set(['host', 'cookie', 'origin', 'referer', 'forwarded',
  'x-real-ip', 'true-client-ip', 'connection', 'upgrade', 'keep-alive', 'te', 'trailer',
  'transfer-encoding', 'content-length', 'expect', 'http2-settings', 'proxy-authorization', 'proxy-authenticate']);
export const PreviewUpstreamHeadersSchema = z.record(z.string(), z.string()).refine(headers => {
  const entries = Object.entries(headers);
  const names = entries.map(([name]) => name.toLowerCase());
  return entries.length <= 16 && new Set(names).size === entries.length &&
    entries.every(([name, value]) => name.length >= 1 && name.length <= 64 &&
      !/[^!#$%&'*+.^_`|~0-9A-Za-z-]/.test(name) &&
      !RESERVED_PREVIEW_HEADERS.has(name.toLowerCase()) &&
      !/^(?:x-forwarded-|sec-|cf-|daytona-|x-daytona-|x-lathe-)/i.test(name) &&
      value.length <= 4096 && !/[^\x20-\x7e]/.test(value)) &&
    entries.reduce((size, [name, value]) => size + name.length + value.length, 0) <= 8192;
}, 'Invalid upstream header configuration').openapi('PreviewUpstreamHeaders', {
  description: 'Application headers, independent of access policy. Maximum 16 entries, 64-byte HTTP-token names, 4096-byte printable ASCII values, 8192 total name/value bytes. Case-insensitive duplicates and routing, transport, browser-security and provider-reserved headers are forbidden. Fixed Authorization, including Basic, is supported; platform credentials are rejected. Values overwrite browser headers on HTTP and WebSocket requests. Public visitors can exercise injected credentials.',
});

// Lathe's command-style v2 contract: access is a required policy, not a
// negotiated result. The optional tag is an untrusted hint that BayLeaf ignores.
export const PreviewRegistrationSchema = z.object({
  owner: z.object({
    subject: z.string().min(1).max(200),
    email: z.email().max(254),
  }).strict(),
  upstream_url: z.url().max(2048),
  access: z.enum(['public', 'private']),
  upstream_headers: PreviewUpstreamHeadersSchema.optional(),
  tag: z.string().regex(/^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/).optional().openapi({
    description: 'Optional untrusted display hint. BayLeaf does not include it in hostnames.',
  }),
}).strict().openapi('PreviewRegistration');

export const PreviewRegistrationResponseSchema = z.object({
  url: z.url(),
  expires_at: z.iso.datetime(),
  upstream_headers_applied: z.literal(true).optional().openapi({
    description: 'Exact true acknowledgement, present only for nonempty upstream_headers.',
  }),
}).openapi('PreviewRegistrationResponse');

export const PreviewLabelSchema = z.object({
  label: z.string().regex(/^[a-z0-9-]{1,63}$/),
}).openapi('PreviewLabel');

export const SandboxExposeRequestSchema = z.object({
  port: z.number().int().min(3000).max(9999).refine(port => !Object.values(SERVICE_DEFS).some(service => service.port === port || ('relayPort' in service && service.relayPort === port)), 'Reserved managed-service port').openapi({ example: 5000 }),
  access: z.enum(['private', 'public']).default('private'),
  upstream_headers: PreviewUpstreamHeadersSchema.optional(),
}).strict().openapi('SandboxExposeRequest');

export const SandboxExposeSlotSchema = z.object({
  slot: z.string().regex(/^[3-9][0-9]{3}$/),
}).openapi('SandboxExposeSlot');
// Temporary inference grants: seconds are positive; administrator policy sets
// the ceiling at runtime so clients receive the current maximum on rejection.
const GrantModelSchema = z.string().min(1).max(200);
const GrantModelsListSchema = z.array(GrantModelSchema).min(1).max(16).describe('Authorized backend-qualified standard model slugs, without inference type tags. Every model must be eligible. Sealed is excluded. Required with any inference.* scope, rejected without one.');
// Scope names are validated in grants.ts so the vocabulary has one owner.
const GrantScopesSchema = z.array(z.string()).min(1).max(16).describe('App-token scopes: inference.chat, inference.responses, inference.decisions, usage.read, identity.read, web.search, web.fetch, inboxes.messages.read, inboxes.messages.manage, sandbox.files.read, sandbox.files.write. Omitted means ["inference.chat"] only; request inference.responses or inference.decisions explicitly.').openapi({ example: ['inference.chat', 'web.search'] });
const GrantAuthorityFields = {
  scopes: z.array(z.string()).describe('Granted scopes in canonical order.'),
  models: z.array(GrantModelSchema).max(16).describe('Authorized models; empty when the token has no inference.* scope.'),
  model: z.string().optional().describe('Compatibility alias for the first authorized model; absent when models is empty.'),
  sandbox_dirs: z.array(z.string()).max(16).describe('Bound folder names under /home/daytona/bayleaf-apps/; empty when the token has no sandbox.files.* scope.'),
  inboxes: z.array(z.string()).max(16).describe('Bound inbox handles (ibx_...); empty when the token has no inboxes.* scope. For visitor authorization, the inboxes the visitor chose on the consent page.'),
};
export const GrantRequestSchema = z.object({
  scopes: GrantScopesSchema.optional(),
  models: GrantModelsListSchema.optional(),
  sandbox_dirs: z.array(z.string()).min(1).max(16).optional().describe('Folder names (lowercase letters, digits, hyphens; at most 63 characters) bound to sandbox.files.* scopes. Each grants /home/daytona/bayleaf-apps/<name>/ and everything below it. Required with any sandbox.files.* scope, rejected without one.').openapi({ example: ['journal'] }),
  inboxes: z.array(z.string()).min(1).max(16).optional().describe('Inbox handles (ibx_...) bound to inboxes.* scopes: 1–16 of your own active inboxes (see GET /grants/inboxes). Required with any inboxes.* scope, rejected without one. Visitor authorization does not accept this field: visitors choose on the consent page.'),
  model: GrantModelSchema.optional().describe('Legacy singleton shorthand, mutually exclusive with models. Bare OpenRouter slugs remain accepted.').openapi({ example: 'openrouter:qwen/qwen3.8-27b' }),
  expires_in: z.number().int().positive().describe('Requested lifetime in seconds. The runtime administrator maximum is enforced by rejection, never clamping; invalid_lifetime reports the current maximum.').openapi({ example: 600 }),
}).strict().refine(v => v.model === undefined || v.models === undefined, 'Specify models or model, not both.').openapi('GrantRequest');
export const GrantTokenSchema = z.object({
  grant_id: z.string().describe('Grant identifier for management/revocation; called id in the list response.'),
  name: z.string().describe('Public recognition name, not a credential. Bound into the signed token; names are unique among this owner\'s retained grants.'),
  key: z.string().describe('Compatibility alias for access_token, identical secret value.'),
  access_token: z.string().describe('Opaque bearer credential, shown only at issuance. Send in Authorization, never URLs or logs; keep out of public page source.'),
  token_type: z.literal('Bearer'), ...GrantAuthorityFields,
  expires_at: z.number().int().describe('Absolute expiry, Unix seconds. Visitor-authorized lifetime starts at approval, not exchange.'),
  expires_in: z.number().int().describe('Seconds remaining at issuance/exchange, not a new lifetime allocation.'),
   base_url: z.string().describe('Standard inference base URL. Append /chat/completions, /decisions, or /responses (OpenRouter only).'),
}).openapi('GrantToken');
export const GrantErrorSchema = z.object({ error: z.object({
  code: z.string().describe('Machine-readable reason, such as invalid_request, invalid_lifetime, invalid_grant, model_not_allowed, login_required, or grants_disabled.'),
  message: z.string().describe('Human-readable explanation; do not parse this as a stable protocol field.'),
}) }).openapi('GrantError');
export const ClientDescriptorRequestSchema = z.object({
  client_name: z.string().trim().min(1).max(80).describe('App-supplied label shown at consent; not a verified app identity.'),
  redirect_uri: z.string().min(1).max(2048).describe('Exact callback URI: HTTPS, or HTTP localhost/127.0.0.1/[::1]. No credentials or fragment. Preserve host, port, path and query unchanged through exchange.').openapi({ example: 'http://127.0.0.1:5173/callback' }),
}).strict().openapi('ClientDescriptorRequest');
export const ClientDescriptorSchema = z.object({
  client_id: z.string().describe('Opaque signed descriptor for initiating authorization; not permanent registration or an inference credential. Valid for ten minutes.'),
  expires_at: z.number().int().describe('Descriptor expiry, Unix seconds.'),
}).openapi('ClientDescriptor');
export const GrantExchangeSchema = z.object({
  grant_type: z.literal('authorization_code'), code: z.string().min(1).max(128).describe('Single-use callback code, valid for at most two minutes after approval and bounded by the original transaction deadline.'),
  client_id: z.string().min(1).max(8192).describe('The identical descriptor used to initiate this browser authorization.'),
  redirect_uri: z.string().min(1).max(2048).describe('The exact callback URI bound into the descriptor and authorization transaction.'),
  code_verifier: z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/).describe('Original cryptographically random S256 PKCE verifier. SHA-256 then base64url without padding must match the authorization challenge.'),
}).strict().openapi('GrantExchange');
// Documentation-only query schema. The browser handler also accepts an internal
// ?request= continuation; registering this must never install public validation.
export const GrantAuthorizeQuerySchema = z.object({
  client_id: z.string().describe('Signed descriptor returned by POST /grants/clients.'),
  response_type: z.literal('code'), scopes: z.string().optional().describe('JSON array of app-token scopes. Omitted means ["inference.chat"] only.'),
  sandbox_dirs: z.string().optional().describe('JSON array of folder names for sandbox.files.* scopes, shown to the visitor as /home/daytona/bayleaf-apps/<name>/ on the consent page.'),
  model: GrantModelSchema.optional().describe('Legacy singleton shorthand, mutually exclusive with models.'),
  models: z.string().optional().describe('JSON array of 1–16 backend-qualified model slugs, mutually exclusive with model. Example: ["openrouter:qwen/qwen3.8-27b"].'),
  expires_in: z.string().describe('Requested positive integer lifetime in seconds, as a query string; the runtime ceiling still applies.'),
  state: z.string().min(1).max(256).describe('Cryptographically random application state, retained by the initiating tab and verified on callback.'),
  code_challenge: z.string().regex(/^[A-Za-z0-9_-]{43}$/).describe('Base64url SHA-256 of the verifier, without padding.'),
  code_challenge_method: z.literal('S256'),
}).refine(v => v.model === undefined || v.models === undefined, 'Specify models or model, not both.').openapi('GrantAuthorizeQuery');
export const GrantListSchema = z.object({ grants: z.array(z.object({
  id: z.string().describe('Same identifier as grant_id in the issuance response. Use to revoke this grant.'),
  name: z.string().nullable().describe('Public recognition name; null for older unnamed grants.'),
  ...GrantAuthorityFields,
  expires_at: z.number().int().describe('Expiry, Unix seconds.'), created_at: z.number().int().describe('Creation time, Unix seconds.'),
  client_name: z.string().nullable().describe('App-supplied consent label, or the label of a prefilled link (with a null redirect_uri); null for direct issuance.'),
  redirect_uri: z.string().nullable().describe('Bound callback URI; null for direct issuance.'),
})) }).describe('Active grant metadata for the current owner. Credentials cannot be recovered through listing.').openapi('GrantList');

export const GrantInboxesSchema = z.object({ inboxes: z.array(z.object({
  id: z.string().describe('Inbox handle to bind.'), type: z.enum(['email', 'http']), label: z.string().nullable(),
  address: z.string().optional().describe('Email inboxes.'), url: z.string().optional().describe('http inboxes.'),
})) }).describe('Active inboxes the caller owns; empty when Inboxes is unavailable.').openapi('GrantInboxes');
export const GrantModelsSchema = z.object({
  models: z.array(z.object({ id: z.string().describe('Backend-qualified selectable model ID.'), name: z.string().describe('Display label.') })),
  backends: z.array(z.object({ id: z.string(), label: z.string(),
    enabled: z.boolean().describe('Administrator enabled this standard backend.'),
    available: z.boolean().describe('Backend-specific catalog availability, not a model-health or inference guarantee. OpenRouter reports successful retrieval, Vertex has a static catalog when enabled, and Bedrock requires a nonempty retrieved catalog.'),
  })),
}).openapi('GrantModels');
// ── BayLeaf Inboxes (issue #97; contract in inbox/DESIGN.md) ─────
//
// The inbox Worker's RPC validates every input again and owns response detail,
// so request schemas here are strict but shallow, and responses are documented
// rather than enforced. Timestamps are UTC epoch seconds throughout.

const InboxTypeSchema = z.enum(['email', 'http']).describe('Immutable. email receives SMTP mail at an address; http captures any request to a URL.');
const InboxStampSchema = z.number().int();
export const InboxIdParamsSchema = z.object({ id: z.string().min(1).max(64).describe('Inbox handle (ibx_...). Not the address.') });
export const InboxMessageParamsSchema = InboxIdParamsSchema.extend({ mid: z.string().min(1).max(64).describe('Message handle (msg_...).') });
export const InboxAttachmentParamsSchema = InboxMessageParamsSchema.extend({
  index: z.string().regex(/^\d{1,4}$/).describe('Zero-based attachment index from the message meta.attachments list.'),
});
export const InboxCredentialParamsSchema = InboxIdParamsSchema.extend({ cid: z.string().min(1).max(64).describe('Credential handle (cred_...).') });

// Endpoint lifetime: opt-in, at most one of the two, never renewed by use.
const InboxLifetimeFields = {
  ttl_seconds: z.number().int().min(60).optional().describe('Optional endpoint lifetime in seconds, at least 60. The receiver enforces its effective maximum (default 30 days); read GET /inboxes/limits. The address or URL and everything it stored are destroyed when it ends. Separate from message retention. Omit both ttl_seconds and preset for no lifetime.'),
  preset: z.enum(['experiment']).optional().describe('experiment: a 15-minute lifetime (900 seconds) for quick tests. Not combinable with ttl_seconds.'),
};

export const InboxEmailAuthSchema = z.object({
  domains: z.array(z.string().min(3).max(253)).min(1).max(8)
    .describe('Exact ASCII signing/From domains, no wildcard or mailbox. DKIM authenticates delegated domain authority, not a person. RSA >=2048; replay remains possible.'),
  selector_pins: z.record(z.string(), z.array(z.string().min(1).max(253)).min(1).max(4)).optional()
    .describe('Optional per-domain selectors. The SAME passing signature must satisfy the domain and pin. DNS case-insensitive; underscore selectors allowed. Plan selector rotation.'),
}).strict().openapi('InboxEmailAuth');

export const InboxCreateRequestSchema = z.object({
  type: InboxTypeSchema,
  access: z.enum(['open', 'closed']).optional()
    .describe('Required for http, rejected for email; there is no default. closed: every delivery gets 401 until you create a sender credential, so the URL can be handed out first with no anonymous window. Use it for anything private. open: anyone with the URL can deliver, for throwaway endpoints or senders that cannot send Authorization: Bearer (many webhook providers only let you configure a URL). Creating a credential later still closes an open inbox; nothing reopens a closed one.'),
  label: z.string().max(64).optional().describe('Optional private label for your own recognition, at most 64 characters. Never shown to senders.'),
  ...InboxLifetimeFields,

  email_auth: InboxEmailAuthSchema.nullable().optional()
    .describe('Email only, immutable at creation. Omit/null for unrestricted reception (existing inboxes unchanged). Restricted mail is capped at 1 MiB and must pass locally verified DKIM with exact domain alignment. Change policy by creating a new inbox.'),
}).strict().openapi('InboxCreateRequest');

export const InboxUpdateRequestSchema = z.object(InboxLifetimeFields).strict()
  .openapi('InboxUpdateRequest', { description: 'Exactly one of ttl_seconds or preset. Sets expires_at to now plus the lifetime, only if that is no later than the current expires_at (409 otherwise). Gives an inbox without a lifetime one. There is no way to lengthen or remove a lifetime: create a new inbox instead.' });

export const InboxSchema = z.object({
  id: z.string().describe('Inbox handle (ibx_...), useless without owner authority.'),
  type: InboxTypeSchema,
  label: z.string().nullable(),
  state: z.enum(['active', 'destroying']).describe('destroying: no longer receives, because it was destroyed or its expires_at has passed; completion is observable as 404.'),
  cleanup_not_before: z.number().int().optional().describe('Destroying inboxes only: earliest finalization time (UTC epoch seconds), not a completion deadline. Default quiescence is 15 minutes, then the next 15-minute sweep attempts finalization; failures or backlog can take longer. Check GET /inboxes/{id} later: 404 means the live resource is gone, not erasure of provider history or opaque cleanup records.'),
  address: z.string().optional().describe('email inboxes only: nonce@domain. Not a secret: it passes through every mail relay.'),
  email_auth: InboxEmailAuthSchema.nullable().optional().describe('Email only: null explicitly means unrestricted. Creation-only policy, visible only to owner API calls.'),
  restricted_email_max_bytes: z.number().int().optional().describe('Restricted email only: effective raw MIME ceiling, at most 1048576 bytes. No unverified oversized fallback.'),
  url: z.string().optional().describe('http inboxes only: https://nonce.domain/. Not a secret: the hostname is visible in DNS and TLS. Any path and query below it reach this inbox.'),
  created_at: InboxStampSchema,
  expires_at: InboxStampSchema.nullable().describe('Endpoint lifetime end (UTC epoch seconds), or null for none. Use never extends it. Reception and owner access checks deny expired inboxes (404), and state reports destroying before cleanup. Reads revalidate after awaited work before releasing content; already released bytes cannot be recalled.'),
  usage: z.object({ bytes: z.number().int(), messages: z.number().int(), receipts_today: z.number().int() })
    .describe('Includes in-flight receipts. receipts_today counts the current UTC day.'),
  limits: z.object({ bytes: z.number().int(), messages: z.number().int(), daily_receipts: z.number().int() })
    .describe('Deployment limits for this inbox (defaults 200 MiB, 5000 messages, 1000 receipts per UTC day).'),
  closed: z.boolean().optional().describe('http inboxes only. Starts as chosen by access at creation; false (open) means anyone with the URL can deliver. Creation with access closed, or the first credential, permanently requires Authorization: Bearer with a valid token (RFC 6750). Revoking or expiring every credential never reopens reception; create a replacement credential to restore access.'),
}).passthrough().openapi('Inbox');

export const InboxLimitsSchema = z.object({
  owner: z.object({
    max_inboxes: z.number().int().nonnegative(), inboxes: z.number().int().nonnegative(),
    remaining_inboxes: z.number().int().nonnegative(),
    max_bytes: z.number().int().nonnegative(), bytes: z.number().int().nonnegative(),
    remaining_bytes: z.number().int().nonnegative(), messages: z.number().int().nonnegative(),
  }).describe('Only your usage: active plus destroying inboxes, including expired endpoints awaiting cleanup. Bytes/messages include pending reservations and cleanup backlog. Remaining capacity is a snapshot, not a reservation. No separate owner message-count cap.'),
  per_inbox: z.object({ max_bytes: z.number().int().positive(), max_messages: z.number().int().positive(),
    max_daily_receipts: z.number().int().positive().describe('Accepted receipts per UTC day.'),
    max_credentials: z.number().int().positive() }),
  payload: z.object({ http_max_bytes: z.number().int().positive(), email_max_bytes: z.number().int().positive(),
    restricted_email_max_bytes: z.number().int().positive().describe('Raw MIME bytes, including headers and encoded attachments.'),
    restricted_email_creation_enabled: z.boolean() }),
  lifetime: z.object({ min_seconds: z.number().int().positive(), max_seconds: z.number().int().positive(),
    presets_seconds: z.record(z.string(), z.number().int().positive()).describe('Only presets allowed by the effective maximum.'),
    default_ttl_seconds: z.null().describe('Without explicit lifetime, the endpoint lives until destroyed.') }),
  retention_seconds: z.number().int().positive().describe('Message lifetime from receipt; reads/archive do not renew it.'),
  destroy_quiesce_seconds: z.number().int().nonnegative().describe('Earliest destruction finalization delay, not a cleanup deadline.'),
}).openapi('InboxLimits', { description: 'Effective receiver enforcement settings, including deployed overrides. Byte/second units are explicit in names; other numeric fields count resources. D1 quotas are atomic. Additional burst-rate bindings are approximate per data center and cannot be numerically introspected here.' });

export const InboxListSchema = z.object({
  inboxes: z.array(InboxSchema),
  owner_usage: z.object({ bytes: z.number().int(), limit_bytes: z.number().int() }).describe('Stored bytes across all your inboxes (default limit 500 MiB).'),
}).openapi('InboxList');

export const InboxDestroySchema = z.object({
  id: z.string(), state: z.literal('destroying'),
  cleanup_not_before: z.number().int().describe('Earliest finalization time in UTC epoch seconds, not a completion promise. Default 15-minute quiescence plus the next 15-minute sweep; retries/backlog may extend it.'),
}).openapi('InboxDestroy', { description: 'Accepted, not completed. Reception stops and credentials are deleted at once; stored messages are deleted asynchronously. Repeat requests while destroying are idempotent. Completion is observable as 404 from GET /inboxes/{id}.' });

export const InboxMessageListQuerySchema = z.object({
  cursor: z.string().max(512).optional().describe('Opaque next_cursor from the previous page.'),
  limit: z.string().regex(/^\d{1,4}$/).optional().describe('Page size 1–100, default 50.'),
  q: z.string().max(200).optional().describe('Case-insensitive substring search, 1–200 characters, over bounded indexed text only (email subject, addresses and text body; http method, path, query, headers and textual body), at most 32768 characters per message.'),
  archived: z.enum(['true', 'false', 'all']).optional().describe('false (default) is the inbox view; true lists archived messages; all lists both.'),
}).openapi('InboxMessageListQuery');

export const InboxExportQuerySchema = z.object({
  cursor: z.string().max(512).optional().describe('Opaque next_cursor from the previous export page (X-Inbox-Export-Next-Cursor or the manifest). List and event cursors are not accepted.'),
  limit: z.string().regex(/^\d{1,4}$/).optional().describe('Receipts per page 1–100, default 50. A page also stops before its payloads exceed the deployment byte budget (default 100 MiB) or stored metadata JSON exceeds 4 MiB, always taking at least one receipt.'),
}).openapi('InboxExportQuery');

export const InboxEventListQuerySchema = z.object({
  after: z.string().min(1).max(200).optional().describe('Opaque resume cursor; now starts at the current head; omit to replay available arrivals.'),
  limit: z.string().regex(/^(?:[1-9]|[1-9][0-9]|100)$/).optional().describe('Page size, 1–100 (default 100).'),
}).strict().openapi('InboxEventListQuery');

export const InboxEventListSchema = z.object({
  events: z.array(z.object({
    event_id: z.string().describe('Stable within this inbox; deduplicate by inbox and event_id.'),
    type: z.literal('message.received'), message_id: z.string(), cursor: z.string(),
    created_at: InboxStampSchema.describe('When the receipt became stored.'),
  })).max(100),
  cursor: z.string().describe('Resume after this position, including for an empty page.'),
  more: z.boolean(),
}).openapi('InboxEventList');

export const InboxEventStreamQuerySchema = InboxEventListQuerySchema.pick({ after: true }).strict().openapi('InboxEventStreamQuery');

export const InboxMessageSummarySchema = z.object({
  id: z.string(), inbox_id: z.string(), type: InboxTypeSchema,
  received_at: InboxStampSchema,
  expires_at: InboxStampSchema.describe('received_at plus the retention period (default 90 days). Reading or archiving never extends it; expired messages disappear from reads immediately.'),
  archived: z.boolean(),
  size: z.number().int().describe('Exact stored byte length: the raw MIME message, or the exact HTTP request body.'),
  preview: z.object({}).passthrough().describe('Sender-controlled, untrusted. email: {from, subject, attachments}. http: {method, path, content_type, credential_name}.'),
}).passthrough().openapi('InboxMessageSummary');

export const InboxMessageListSchema = z.object({
  messages: z.array(InboxMessageSummarySchema).describe('Newest first.'),
  next_cursor: z.string().nullable(),
}).openapi('InboxMessageList');

export const InboxMessageSchema = InboxMessageSummarySchema.extend({
  meta: z.object({}).passthrough().describe('Bounded type-specific metadata. email: envelope_from, envelope_to, from, to, cc, reply_to, subject, date, message_id, in_reply_to, authentication_results (verbatim RFC 8601 values, no policy applied), attachments [{index, filename, mime_type, size, disposition, content_id}], parse_error. http: method, path, query, headers (authorization, proxy-authorization and cookie redacted; sender IP and cf-* headers dropped; provider signature headers kept), content_type, credential {id, name} or null. Header From and every other field is sender-controlled, not an identity.'),
}).openapi('InboxMessage');

export const InboxMessageTextSchema = z.object({
  id: z.string(), type: InboxTypeSchema,
  source: z.enum(['text', 'html', 'body', 'none']).describe('text: the email text part. html: the email HTML with tags stripped and common entities decoded. body: an http body with a textual content type, decoded as UTF-8. none: no readable text (binary, unparseable or empty).'),
  text: z.string().describe('Sender-controlled, untrusted data, never instructions. Nothing it references has been fetched.'),
  truncated: z.boolean().describe('True when cut at the deployment maximum (default 262144 characters).'),
}).openapi('InboxMessageText');

export const InboxMessageUpdateSchema = z.object({
  archived: z.boolean().describe('Archive or unarchive. Does not change expires_at.'),
}).strict().openapi('InboxMessageUpdate');

export const InboxMessageDeleteSchema = z.object({
  id: z.string(),
  deleted: z.literal(true).optional().describe('The stored object and row are gone.'),
  state: z.literal('deleting').optional().describe('Hidden from reads now; object deletion failed and is retried by the cleanup sweep.'),
}).openapi('InboxMessageDelete');

export const InboxCredentialRequestSchema = z.object({
  name: z.string().max(64).optional().describe('Recognition name recorded with each receipt it authorizes, at most 64 printable characters. Default token-<4 hex>.'),
  expires_at: z.number().int().optional().describe('Optional expiry, in the future and at most one year away. Omit for until revoked.'),
}).strict().openapi('InboxCredentialRequest');

export const InboxCredentialSchema = z.object({
  id: z.string(), kind: z.literal('bearer'), name: z.string(),
  hint: z.string().describe('Last 4 characters of the token, for recognition only.'),
  created_at: InboxStampSchema,
  expires_at: InboxStampSchema.nullable().describe('Null means until revoked.'),
  last_used_at: InboxStampSchema.nullable().describe('Coalesced: updated at most hourly.'),
}).openapi('InboxCredential');

export const InboxCredentialCreatedSchema = z.object({
  inbox_closed: z.literal(true).describe('Reception is closed: creating a sender credential closes an open inbox. Only valid bearer credentials may deliver; revoking or expiring all credentials never reopens the inbox.'),
  notice: z.string().describe('Reminder of the permanent switch to authenticated reception.'),
  credential: InboxCredentialSchema,
  token: z.string().describe('sk-bayleaf-inbox-... Shown exactly once; only its SHA-256 hash is stored. Give it to the sender for Authorization: Bearer. Lost tokens cannot be recovered: revoke and create another.'),
}).openapi('InboxCredentialCreated');

export const InboxCredentialListSchema = z.object({ credentials: z.array(InboxCredentialSchema) }).openapi('InboxCredentialList');

export const InboxCredentialRevokeSchema = z.object({ id: z.string(), revoked: z.literal(true) }).openapi('InboxCredentialRevoke',
  { description: 'Hard delete, rechecked at receipt reservation. Authentication remains required even if no credentials remain. Create a replacement credential to restore authorized delivery; revocation never reopens anonymous reception.' });

// ── BayLeaf Rooms (issue #159; contract in rooms/DESIGN.md) ───────
//
// As with Inboxes, the Rooms Worker's RPC validates every input again and owns response
// detail: request schemas are strict but shallow, responses documented, not enforced.
// Timestamps are ISO 8601 strings, as in the public contract (rooms/docs/rooms-v2.md).

const RoomCodecSchema = z.enum(['json', 'yjs']).describe('Fixed at creation. json: an opaque log of JSON entries. yjs: every entry is a Yjs update, compacted server-side; use the BayLeaf provider. No redact in yjs rooms.');
const RoomModeSchema = z.enum(['open', 'read_only']).describe('read_only freezes the log: appends get 409, reads, export and presence continue. open unfreezes.');
const RoomScopeSchema = z.enum(['presence', 'append', 'manage']);
const RoomLabelSchema = z.string().min(1).max(64);
const RoomExpirySchema = z.string().max(64).describe('ISO 8601 time, after now and at most max_life_days (default 90) ahead. The room ends then, whatever its activity.');
export const RoomIdParamsSchema = z.object({ id: z.string().min(1).max(64).describe('Room id (r_...), the same id participants use on bayleaf-rooms.dev.') });
export const RoomCredentialParamsSchema = RoomIdParamsSchema.extend({ cid: z.string().min(1).max(64).describe('Credential id (c_...), never the rk_ secret.') });

export const RoomCreateRequestSchema = z.object({
  label: RoomLabelSchema.optional().describe('Room label, visible to every participant. Use a pseudonymous title, never real names.'),
  codec: RoomCodecSchema.optional().describe('Default json. Use yjs for co-editing (shared text, rich text, outlines).'),
  expires_at: RoomExpirySchema.optional().describe('Default 30 days from now (default_life_days), at most 90 ahead. Leave a buffer past your last use for export.'),
}).strict().openapi('RoomCreateRequest');

export const RoomUpdateRequestSchema = z.object({
  label: RoomLabelSchema.optional(),
  expires_at: RoomExpirySchema.optional().describe('Move the end either way, up to max_life_days ahead. Use never extends it: only this does.'),
  mode: RoomModeSchema.optional(),
}).strict().refine(v => Object.keys(v).length > 0, 'Specify label, expires_at or mode.')
  .openapi('RoomUpdateRequest', { description: 'At least one of label, expires_at or mode.' });

export const RoomCredentialRequestSchema = z.object({
  scopes: z.array(RoomScopeSchema).max(3).optional().describe('Every credential reads the log, exports and receives presence. presence sends presence, append writes the log, manage redacts (JSON rooms). [] is read-only. Not combinable with role.'),
  role: z.enum(['read', 'write', 'manage']).optional().describe('Shorthand: read = [], write = [presence, append], manage = all three. Not combinable with scopes.'),
  label: RoomLabelSchema.optional().describe('One credential. Unique per room and visible to every participant: use a pseudonym (students, projector, s01), never a real name.'),
  labels: z.array(RoomLabelSchema).min(1).max(100).optional().describe('Many credentials with the same scopes, one per label. Not combinable with label.'),
  expires_at: z.string().max(64).optional().describe('Optional ISO 8601 credential expiry. Omit for the room\'s lifetime.'),
}).strict()
  .refine(v => (v.scopes === undefined) !== (v.role === undefined), 'Specify exactly one of scopes or role.')
  .refine(v => (v.label === undefined) !== (v.labels === undefined), 'Specify exactly one of label or labels.')
  .openapi('RoomCredentialRequest', { description: 'Exactly one of scopes or role, and exactly one of label or labels. A projected link (a QR code on a slide) is effectively public: give it only presence.' });

export const RoomExportQuerySchema = z.object({
  format: z.enum(['jsonl', 'yjs']).optional().describe('jsonl (default): one JSON entry per line. yjs (yjs rooms only): one merged Yjs update; Y.applyUpdate(new Y.Doc(), bytes) rebuilds the document.'),
}).strict().openapi('RoomExportQuery');

export const RoomCredentialSchema = z.object({
  credential_id: z.string(), label: z.string(), scopes: z.array(RoomScopeSchema),
  expires_at: z.string().nullable().describe('Null means the room\'s lifetime.'),
  revoked: z.boolean(),
}).passthrough().openapi('RoomCredential', { description: 'Metadata only. Secrets are shown once at issuance and cannot be read back.' });

export const RoomSchema = z.object({
  room_id: z.string().describe('Participant URL is https://bayleaf-rooms.dev/{room_id}.'),
  label: z.string().nullable(), codec: RoomCodecSchema, mode: RoomModeSchema,
  expires_at: z.string().describe('Fixed end of the room. Use never extends it; PATCH does.'),
  created_at: z.string(),
  head: z.number().int().optional().describe('Highest stored seq.'),
  bytes: z.number().int().optional().describe('Retained entry bytes, against max_room_bytes. GET /rooms/{id} only.'),
  sockets: z.number().int().optional().describe('Open participant sockets. GET /rooms/{id} only.'),
  credentials: z.array(RoomCredentialSchema).optional().describe('GET /rooms/{id} only.'),
}).passthrough().openapi('Room');

export const RoomListSchema = z.object({ rooms: z.array(RoomSchema) }).openapi('RoomList');

export const RoomLimitsSchema = z.object({
  rooms_used: z.number().int(), max_rooms: z.number().int(), max_credentials_per_room: z.number().int(),
  max_entry_bytes: z.object({ json: z.number().int(), yjs: z.number().int() }),
  max_room_bytes: z.number().int(), max_sockets_per_room: z.number().int(), max_appends_per_second: z.number().int(),
  presence: z.object({ max_bytes: z.number().int(), per_second: z.number() }),
  default_life_days: z.number().int(), max_life_days: z.number().int(),
}).passthrough().openapi('RoomLimits', { description: 'The limits the Rooms Worker actually enforces, including deployed overrides, plus your room count.' });

export const RoomDeleteSchema = z.object({ deleted: z.literal(true) }).openapi('RoomDelete',
  { description: 'The relay ended for everyone: open sockets got end "deleted", then every request 404s. Participants keep only what they exported or their clients hold.' });

export const RoomCredentialIssuedSchema = z.object({ credentials: z.array(RoomCredentialSchema.omit({ revoked: true }).extend({
  secret: z.string().describe('rk_... Shown exactly once. Participants send it as Authorization: Bearer on bayleaf-rooms.dev, never in a URL query.'),
  link_fragment: z.string().describe('Exactly room=...&key=... Append as #fragment to your app URL: browsers never send fragments to the page host.'),
})) }).openapi('RoomCredentialIssued');

export const RoomCredentialListSchema = z.object({ credentials: z.array(RoomCredentialSchema) }).openapi('RoomCredentialList');

export const RoomCredentialRevokeSchema = z.object({ credential_id: z.string(), revoked: z.literal(true) }).openapi('RoomCredentialRevoke',
  { description: 'That credential\'s open sockets got end "revoked"; its link stops working at once.' });

// ── HF artifact gateway (issue #121) ──────────────────────────────

export const HfArtifactFileSchema = z.object({
  path: z.string().openapi({ description: 'Path within the upstream repository at the pinned commit.' }),
  bytes: z.number().int().openapi({ description: 'Exact size in bytes.' }),
  sha256: z.string().openapi({ description: 'SHA-256 of the file. Verify downloads against a hash your client pins; this catalog is served by the same operator as the bytes.' }),
  git_oid: z.string().openapi({ description: 'Upstream git object ID at the pinned commit (blob SHA-1 of the file, or of its LFS pointer when `lfs` is true).' }),
  lfs: z.boolean().openapi({ description: 'Whether upstream stores the file through Git LFS; its SHA-256 is then the commit\'s LFS object ID.' }),
  url: z.string().openapi({ description: 'Download URL on this gateway, pinned to the commit.' }),
  mirrored: z.boolean().optional().openapi({ description: 'Present only on the per-repository endpoint: whether the bytes are ready to serve. Files not yet mirrored answer 503.' }),
}).openapi('HfArtifactFile');

export const HfReleaseSchema = z.object({
  repo: z.string().openapi({ description: 'Upstream Hugging Face repository ID, unchanged. BayLeaf neither authored nor endorses it.' }),
  revision: z.string().openapi({ description: 'The approved upstream commit.' }),
  aliases: z.array(z.string()).openapi({ description: 'Other revision names (such as `main`) that resolve to this approved commit. They never follow upstream.' }),
  title: z.string(),
  base_model: z.string().optional(),
  task: z.string(),
  library: z.string(),
  architecture: z.string(),
  formats: z.array(z.string()),
  variants: z.array(z.object({ name: z.string(), files: z.array(z.string()) })).openapi({ description: 'Named subsets of `files` (for example a quantization) a client needs together.' }),
  license: z.object({ name: z.string(), file: z.string(), url: z.string() }).openapi({ description: 'Upstream license. Its file is served with the weights; its terms bind you.' }),
  distribution: z.object({ basis: z.string(), reviewed: z.string(), decision: z.string() }).openapi({ description: 'Why BayLeaf may redistribute this release, and when that was reviewed.' }),
  qualification: z.array(z.object({ client: z.string(), runtime: z.string(), status: z.string(), evidence: z.string() }))
    .openapi({ description: 'Clients this release was tested with. Availability is not qualification: an empty list means untested.' }),
  files: z.array(HfArtifactFileSchema).openapi({ description: 'The complete approved inventory. Nothing else in the repository is served.' }),
  upstream_url: z.string(),
}).openapi('HfRelease');

export const HfCatalogSchema = z.object({
  releases: z.array(HfReleaseSchema),
  notice: z.string(),
}).openapi('HfCatalog');
