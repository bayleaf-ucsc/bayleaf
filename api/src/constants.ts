/**
 * BayLeaf API Constants
 */

import type { Bindings } from './types';

/** Exact owner shared by the sandbox probes and the inactivity reaper exemption. */
export const PROBE_SANDBOX_OWNER = 'probe@bayleaf.dev';

/** OIDC endpoint discovery result */
export interface OIDCEndpoints {
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint: string;
}

/**
 * Fetch OIDC endpoints from the provider's .well-known/openid-configuration.
 * Works with any compliant provider (CILogon, Google, Keycloak, Dex, etc.).
 */
export async function discoverOIDC(issuer: string): Promise<OIDCEndpoints> {
  const url = `${issuer.replace(/\/+$/, '')}/.well-known/openid-configuration`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`OIDC discovery failed: ${res.status} from ${url}`);
  const doc = await res.json() as OIDCEndpoints;
  if (!doc.authorization_endpoint || !doc.token_endpoint || !doc.userinfo_endpoint) {
    throw new Error(`OIDC discovery response missing required endpoints from ${url}`);
  }
  return doc;
}

export const OPENROUTER_API = 'https://openrouter.ai/api/v1';

/**
 * OpenChamber extension install target (issue #192). The launcher page and the
 * dashboard open exactly this deep link: the target is fixed here, never read
 * from a request, so /openchamber cannot become an open redirect or a generic
 * deep-link launcher. A release ZIP, not the repository URL, because cloning
 * needs Git and a fresh Mac has none (api/qualification/desktop-onboarding/).
 */
export const OPENCHAMBER_EXTENSION_REPO = 'https://github.com/bayleaf-ucsc/openchamber-bayleaf';
export const OPENCHAMBER_EXTENSION_ZIP = `${OPENCHAMBER_EXTENSION_REPO}/releases/latest/download/openchamber-bayleaf.zip`;
export const OPENCHAMBER_INSTALL_LINK = `openchamber://extensions/install?url=${encodeURIComponent(OPENCHAMBER_EXTENSION_ZIP)}`;
export const OPENCHAMBER_MIN_VERSION = '2.8.2';

/**
 * The install walkthrough on /openchamber: an object stem in the DOCS_MEDIA R2
 * bucket, served at /media/<stem>.{mp4,vtt,jpg} (video, captions, poster). The
 * suffix hashes all three files, so cached copies never go stale: a new render
 * gets a new stem, uploaded before the Worker that names it is deployed.
 */
export const OPENCHAMBER_VIDEO = 'openchamber/connect-bayleaf-f52c8908a416';

/**
 * Exact verifier/transport pin, shared by discovery and onboarding prose. Must be
 * 0.4.1 or later: earlier versions let OpenCode V2 load the transport from npm
 * `latest`, so the pin covered only configuration.
 * Used only in setup prose (llms.txt, the bayleaf-sealed skill, the dashboard):
 * the version BayLeaf recommends users pin themselves. No remote config names it
 * any more, since the Sealed login is retired. See politics/SECURITY.md.
 */
export const SEALED_PLUGIN = 'opencode-tinfoil@0.5.0';
// Enable the install recipe only after publication, provenance checks and
// deployment of both V3 relays. Bump the Sealed skill version at that point.
export const SEALED_PLUGIN_RELEASED = false;
export const SEALED_PLUGIN_NOTICE = `${SEALED_PLUGIN} is the V3 release candidate. Do not install it yet.
Wait for a published, verified release and updated BayLeaf setup instructions.
Older pins depend on legacy attestation scheduled to retire January 16, 2027.
Never switch to plaintext to work around an attestation failure.`;
export const SEALED_PYTHON_PACKAGE = 'tinfoil[openai]==0.16.1';
export function sealedPythonExample(model: string): string {
  return `import os
from tinfoil import EHBP, AttestationRelay, OpenAIClient, RouterAttestationRelay, RouterHTTPClient

proxy = "https://api.bayleaf.dev/sealed"
router = RouterHTTPClient(
    transport=EHBP(proxy_url=proxy),
    fetch_attestation=AttestationRelay(proxy),
    fetch_router_attestation=RouterAttestationRelay(proxy),
)
with OpenAIClient(router, api_key=os.environ["BAYLEAF_API_KEY"]) as client:
    response = client.chat.completions.create(
        model=${JSON.stringify(model)},
        messages=[{"role": "user", "content": "Hello!"}],
    )
    print(response.choices[0].message.content)`;
}

/**
 * Tinfoil admin/control plane, used only for per-user key lifecycle on the
 * Sealed lane (issue #55). Distinct from the *inference* plane, which is an
 * attested enclave origin under `*.tinfoil.sh` supplied per-request and
 * allowlisted in `routes/sealed.ts` — never hardcoded here, because the enclave
 * host legitimately varies and must be validated rather than assumed.
 */
export const TINFOIL_ADMIN_API = 'https://api.tinfoil.sh/api';

/** Parse a comma-separated model list, preserving order and removing duplicates. */
export function parseModelList(raw: string | undefined): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const models: string[] = [];
  for (const part of raw.split(',')) {
    const model = part.trim();
    if (!model || seen.has(model)) continue;
    seen.add(model);
    models.push(model);
  }
  return models;
}


/**
 * Amazon Bedrock `bedrock-mantle` OpenAI-compatible endpoint (us-west-2).
 * Speaks OpenAI Chat Completions and `/models` with a static bearer token
 * (no SigV4, no JWT minting). Its catalog is mostly open-weight but includes
 * closed-weight entries and exposes no mechanical weights predicate. The
 * backend is therefore disabled; enterprise BAA coverage would also be
 * required before enablement (issue #41).
 */
export const BEDROCK_MANTLE_API = 'https://bedrock-mantle.us-west-2.api.aws/v1';

// ── Alternate inference backends ─────────────────────────────────────
//
// BayLeaf routes chat completions by a `<prefix>:` on the model id. OpenRouter
// (`openrouter:`, or no prefix) is the always-on default. Everything else is an
// "alternate backend": a non-OpenRouter inference path we expose only when its
// ZDR posture is established and its enablement flag is set.
//
// Each alternate backend is one row here. A backend is live only when its env
// flag (`<BACKEND>_ENABLED`) is exactly the string "true". Anything else
// (empty, unset, "false", "0") means disabled, and all of its routing, model
// listing, and curated-model exposure is suppressed. Fail closed.
//
// Vertex (Google) is currently disabled pending a credible ZDR path with
// Google (issue #36). Amazon Bedrock (issue #41) is implemented via its
// `bedrock-mantle` endpoint, which speaks OpenAI Chat Completions with a plain
// bearer token (no SigV4, no JWT minting). Its catalog is MOSTLY open-weight
// but not mechanically so: closed frontier models (Claude, GPT-5.x, Grok)
// appear in it with no weights-availability field to filter on, so the
// backend is currently paused (issue #25 follow-up; see wrangler.jsonc).
// `wrangler.jsonc` is the enablement gate and names the public/security
// documents that must be maintained when either lane changes status.
// Each backend is one row below (`bedrock` / `bedrock:` / `BEDROCK_ENABLED`)
// plus its own routing block in routes/proxy.ts. The routing blocks differ per
// backend (Vertex mints a GCP JWT; Bedrock and OpenRouter use a static bearer),
// but the enable/expose/strip surface this table governs is identical.
export interface AltBackend {
  /** Stable internal id, e.g. "vertex". */
  key: string;
  /** Model-id prefix on the wire, e.g. "vertex:". */
  prefix: string;
  /**
   * Bindings env var that gates this backend; must equal "true" to enable.
   * One per backend, named `<BACKEND>_ENABLED` (e.g. "VERTEX_ENABLED",
   * future "BEDROCK_ENABLED").
   */
  envFlag: string;
  /** Human-readable label for error messages and docs. */
  label: string;
  /** Per-key daily request limit. Resets at midnight UTC. */
  rpdLimit: number;
  /** `user_keys` column holding this backend's per-key daily counter. */
  rpdCountField: 'vertex_rpd_count' | 'bedrock_rpd_count';
  /** `user_keys` column holding the date the counter was last reset (UTC). */
  rpdDateField: 'vertex_rpd_date' | 'bedrock_rpd_date';
}

export const ALT_BACKENDS: readonly AltBackend[] = [
  {
    key: 'vertex',
    prefix: 'vertex:',
    envFlag: 'VERTEX_ENABLED',
    label: 'Google Vertex AI',
    rpdLimit: 100,
    rpdCountField: 'vertex_rpd_count',
    rpdDateField: 'vertex_rpd_date',
  },
  {
    key: 'bedrock',
    prefix: 'bedrock:',
    envFlag: 'BEDROCK_ENABLED',
    label: 'Amazon Bedrock',
    rpdLimit: 100,
    rpdCountField: 'bedrock_rpd_count',
    rpdDateField: 'bedrock_rpd_date',
  },
];

/** Look up an alternate backend by its stable internal key, or null. */
export function altBackend(key: string): AltBackend | null {
  return ALT_BACKENDS.find((b) => b.key === key) ?? null;
}

/** True iff the named alternate backend's env flag is exactly "true". */
export function isBackendEnabled(env: Bindings, key: string): boolean {
  const backend = ALT_BACKENDS.find((b) => b.key === key);
  if (!backend) return false;
  return (env as unknown as Record<string, unknown>)[backend.envFlag] === 'true';
}

/** Convenience wrapper for the Vertex backend. */
export function isVertexEnabled(env: Bindings): boolean {
  return isBackendEnabled(env, 'vertex');
}

/** Convenience wrapper for the Bedrock backend. */
export function isBedrockEnabled(env: Bindings): boolean {
  return isBackendEnabled(env, 'bedrock');
}

/**
 * If `modelId` targets an alternate backend, return that backend; else null.
 * Lets callers decide whether a given model id needs an enablement check.
 */
export function altBackendForModel(modelId: string): AltBackend | null {
  return ALT_BACKENDS.find((b) => modelId.startsWith(b.prefix)) ?? null;
}

export const SESSION_COOKIE = 'bayleaf_session';
export const SESSION_DURATION_HOURS = 24;

export const BAYLEAF_TOKEN_PREFIX = 'sk-bayleaf-';


export const VERTEX_MODELS = [
  {
    id: "vertex:gemini-3.1-pro",
    name: "Vertex: Gemini 3.1 Pro",
    description: "Gemini 3.1 Pro is Google's flagship multimodal model on Vertex AI.",
    pricing: { prompt: "0.00000125", completion: "0.00001" },
    context_length: 2000000,
    architecture: { modality: "text+image+video+audio->text", tokenizer: "Gemini" },
    top_provider: { max_completion_tokens: 65536, is_moderated: false }
  },
  {
    id: "vertex:gemini-2.5-pro",
    name: "Vertex: Gemini 2.5 Pro",
    description: "Gemini 2.5 Pro is Google's most capable 2.5-generation model on Vertex AI.",
    pricing: { prompt: "0.00000125", completion: "0.00001" },
    context_length: 2000000,
    architecture: { modality: "text+image+video+audio->text", tokenizer: "Gemini" },
    top_provider: { max_completion_tokens: 65536, is_moderated: false }
  },
  {
    id: "vertex:gemini-2.5-flash",
    name: "Vertex: Gemini 2.5 Flash",
    description: "Gemini 2.5 Flash is a fast and cost-effective model on Vertex AI.",
    pricing: { prompt: "0.0000003", completion: "0.0000025" },
    context_length: 1000000,
    architecture: { modality: "text+image+video+audio->text", tokenizer: "Gemini" },
    top_provider: { max_completion_tokens: 65536, is_moderated: false }
  },
  {
    id: "vertex:gemini-2.5-flash-lite",
    name: "Vertex: Gemini 2.5 Flash Lite",
    description: "Gemini 2.5 Flash Lite is Google's fastest and lowest-cost model on Vertex AI.",
    pricing: { prompt: "0.0000001", completion: "0.0000004" },
    context_length: 1000000,
    architecture: { modality: "text+image+video+audio->text", tokenizer: "Gemini" },
    top_provider: { max_completion_tokens: 65536, is_moderated: false }
  },
  {
    id: "vertex:zai-org/glm-5-maas",
    name: "Vertex: GLM 5",
    description: "Z.AI's GLM 5, targeting complex systems engineering and long-horizon agentic tasks. Served via Vertex AI MaaS (global endpoint).",
    context_length: 200000,
    architecture: { modality: "text->text", tokenizer: "GLM" },
    top_provider: { max_completion_tokens: 128000, is_moderated: false }
  },
  {
    id: "vertex:zai-org/glm-4.7-maas",
    name: "Vertex: GLM 4.7",
    description: "Z.AI's GLM 4.7, designed for core/vibe coding, tool use, and complex reasoning. Served via Vertex AI MaaS (global endpoint).",
    context_length: 200000,
    architecture: { modality: "text->text", tokenizer: "GLM" },
    top_provider: { max_completion_tokens: 128000, is_moderated: false }
  }
];
