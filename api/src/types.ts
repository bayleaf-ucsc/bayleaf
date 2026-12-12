/**
 * BayLeaf API Type Definitions
 */

/** Cloudflare Worker bindings (env vars + secrets) */
export interface Bindings {
  BROWSER_ARRIVALS_ENABLED?: string;
  PREVIEW_BROWSER_ARRIVALS_ENABLED?: string;
  BROWSER_SANDBOX_ENABLED?: string;
  SANDBOX_BROWSER: DurableObjectNamespace;
  GRANTS_ENABLED?: string;
  GRANTS_MAX_SECONDS?: string;
  // Owner-authenticated HTTP preview POC. Fail closed unless explicitly enabled.
  PREVIEWS_ENABLED?: string;
  PREVIEWS_API_ORIGIN?: string;
  PREVIEWS_DOMAIN?: string;
  PREVIEWS_SECRET?: string;
  PREVIEWS_INSTALLATION_KEY?: string;
  PREVIEW_CONNECTIONS: DurableObjectNamespace;
  // BayLeaf Inboxes (issue #97) owner RPC. Proof of concept; fail closed unless "true".
  INBOXES?: InboxManagement;
  INBOXES_ENABLED?: string;
  INBOXES_PILOT_OWNER?: string;
  INBOX_STREAM_SECONDS?: string;
  INBOX_STREAM_POLL_MS?: string;
  INBOX_STREAM_WRITE_MS?: string;
  // BayLeaf Rooms (issue #159) owner RPC. Fail closed unless exactly "true".
  ROOMS?: RoomManagement;
  ROOMS_ENABLED?: string;

  // GCP / Vertex AI
  // Master kill-switch for the Vertex backend. When not exactly the string
  // "true", all `vertex:` routing, model listing, and curated-model exposure
  // is disabled (see isVertexEnabled in constants.ts). Disabled by default
  // pending a credible ZDR path with Google (issue #36).
  VERTEX_ENABLED: string;
  GCP_PROJECT_ID: string;
  GCP_REGION: string;
  GCP_SERVICE_ACCOUNT_EMAIL: string;
  GCP_SERVICE_ACCOUNT_PRIVATE_KEY: string;

  // Amazon Bedrock (bedrock-mantle, OpenAI-compatible)
  // Master kill-switch for the Bedrock backend. When not exactly the string
  // "true", all `bedrock:` routing, model listing, and curated-model exposure
  // is disabled (see isBedrockEnabled in constants.ts). The POC bearer token is
  // from a personal AWS account with no UCSC BAA coverage; production must use
  // an enterprise-account key (issue #41).
  BEDROCK_ENABLED: string;

  // BayLeaf Sealed — attested confidential-inference lane (issue #55)
  // Master kill-switch, same fail-closed semantics as VERTEX_ENABLED /
  // BEDROCK_ENABLED: must be exactly the string "true" or the entire /sealed
  // surface answers 503. Unlike the other backends this is NOT an ALT_BACKENDS
  // row: the sealed lane has no `<prefix>:` model routing and never forwards
  // plaintext. See routes/sealed.ts.
  SEALED_ENABLED: string;
  SEALED_RPD_LIMIT: string;

  // Dollar allowances for keyed standard and Sealed inference (issue #194, src/allowances.ts).
  // Off unless exactly "true". The binding is optional so harnesses without it
  // keep today's behavior; enabled without it fails closed (503).
  ALLOWANCES_ENABLED?: string;
  ACCOUNT_ALLOWANCES?: DurableObjectNamespace;
  ACCOUNT_SESSION_USD?: string;    // 5-hour session allowance, USD
  ACCOUNT_WEEKLY_USD?: string;     // Monday-to-Monday (Pacific) allowance, USD
  INFERENCE_CONCURRENCY?: string;  // Per-account (and per Campus Pass address) requests in flight
  ALLOWANCE_SETTLE_DELAY_MS?: string; // Harness override only; unset in production
  // Campus Pass meters, per network address (part 3). Session and weekly
  // default to the ACCOUNT_* values when unset.
  CAMPUS_SESSION_USD?: string;
  CAMPUS_WEEKLY_USD?: string;
  CAMPUS_ESTIMATE_USD_PER_MB?: string; // Campus Pass cautious estimate for an unknown cost, by request and response bytes
  CAMPUS_ESTIMATE_USD_PER_MINUTE?: string; // ... and by duration; the larger is charged
  CAMPUS_ESTIMATE_MAX_USD?: string; // ... capped at this per request
  CAMPUS_ALLOWANCE_SECRET?: string; // Worker secret: keys the weekly salt for address meter names

  // HF artifact gateway (issue #121). Fail closed unless exactly "true".
  // HF_ARTIFACTS holds only operator-approved public model artifacts, keyed by
  // SHA-256; HF_TOKEN is a read-only Hub token used by the mirror cron alone,
  // never on a download request and never sent beyond huggingface.co.
  HF_GATEWAY_ENABLED?: string;
  HF_ARTIFACTS?: R2Bucket;
  HF_TOKEN?: string;

  // Public documentation media (the /openchamber walkthrough video). Holds only
  // operator-published files, never request content; routes serve exact keys.
  DOCS_MEDIA?: R2Bucket;

  // D1 database
  DB: D1Database;

  // KV namespace for Campus Pass per-IP RPD counters
  CAMPUS_RPD: KVNamespace;
  // Workers rate limit on creating device claims, per client IP. Optional so
  // tests and local dev without the binding are unaffected (no limit applied).
  CLAIM_INITIATE_LIMIT?: { limit(options: { key: string }): Promise<{ success: boolean }> };
  // OpenRouter model decisions only. No prompts or completions are cached.
  MODEL_STATUS: KVNamespace;

  // Public configuration
  SPENDING_LIMIT_DOLLARS: string;
  SPENDING_LIMIT_RESET: string;
  KEY_NAME_TEMPLATE: string;
  ALLOWED_EMAIL_DOMAIN: string;
  RECOMMENDED_MODEL: string;       // Model slug shown in dashboard examples
  OPENCODE_CURATED_MODELS: string; // Comma-separated namespaced slugs for OpenCode wellknown config (in addition to RECOMMENDED_MODEL)
  SEALED_RECOMMENDED_MODEL: string; // Bare Tinfoil model ID used in Sealed examples
  SEALED_CURATED_MODELS: string;   // Comma-separated companion IDs, in addition to SEALED_RECOMMENDED_MODEL

  // OIDC configuration (provider-agnostic: works with CILogon, Google, etc.)
  OIDC_ISSUER: string;             // e.g. "https://cilogon.org" or "https://accounts.google.com"
  OIDC_SCOPES: string;             // e.g. "openid email profile org.cilogon.userinfo"
  OIDC_AUTHORIZE_PARAMS: string;   // Extra query params for /authorize (e.g. "idphint=urn:mace:incommon:ucsc.edu")
  OIDC_REQUIRED_IDP?: string;      // If set, userinfo `idp` must equal it (CILogon; the hint above is only a preselection)
  OIDC_LOGIN_BUTTON_TEXT: string;  // e.g. "Sign in with UCSC"
  
  // Campus Pass configuration
  CAMPUS_IP_RANGES: string;        // Comma-separated CIDR ranges (e.g., "128.114.0.0/16,169.233.0.0/16")
  CAMPUS_RPD_LIMIT: string;        // Per-IP daily request limit for Campus Pass (parsed as integer)
  DIRECTORY_ENABLED?: string;      // "true" enables GET /directory/{cruzid}; anything else fails closed
  DIRECTORY_RPD_LIMIT?: string;    // Per-account daily directory lookups (parsed as integer)
  // Dev-only: when exactly "true", getAuthIP() falls back to 127.0.0.1 when
  // CF-Connecting-IP is absent (local dev has no Cloudflare edge). Never set in
  // production — it would re-introduce the CWE-290 fail-open getAuthIP prevents.
  DEV_LOOPBACK_AUTH: string;
  
  // Sandbox (Daytona) configuration
  DAYTONA_V2_CREATE_ENABLED?: string;
  DAYTONA_V2_IMAGE?: string;
  DAYTONA_V2_REGION?: string;
  DAYTONA_V2_REAPER_DELETE?: string;
  SANDBOX_MIGRATION_READONLY?: string;
  PREVIEWS_V2_UPSTREAM_SUFFIXES?: string;
  DAYTONA_DEPLOYMENT_LABEL: string; // Label prefix for sandbox tagging (e.g. chat.bayleaf.dev; shared with Lathe per issue #14)
  SANDBOX_REAPER_MODE?: string; // "dry-run", "delete", or disabled; daily 30-day inactivity cleanup
  USER_RETENTION_MODE?: string; // "dry-run", "delete", or disabled; 18-calendar-month account retention

  // Secrets (set via wrangler secret put)
  OPENROUTER_PROVISIONING_KEY: string;
  OIDC_CLIENT_ID: string;
  OIDC_CLIENT_SECRET: string;
  CAMPUS_POOL_KEY: string;         // Shared OpenRouter key for campus access
  // Shared Tinfoil key for Campus Pass on the Sealed lane. Campus Pass has no
  // email and therefore no D1 row, so it cannot hold a per-user key; a pool
  // credential is the only option, and it is consequently NOT healable from the
  // request path (see utils/backend.ts). Sealed spend by campus users is
  // attributable only in aggregate, which is the same tradeoff the OpenRouter
  // pool key already makes.
  CAMPUS_SEALED_KEY: string;

  DAYTONA_API_KEY: string;         // Sandbox provider API key

  // Amazon Bedrock bearer token (bedrock-mantle). Long-term Bedrock API key
  // (IAM CreateServiceSpecificCredential, service bedrock.amazonaws.com).
  BEDROCK_BEARER_TOKEN: string;

  // Tinfoil inference credential for the Sealed lane (issue #55).
  //
  // LEGACY / FALLBACK: a single `bayleaf`-org key, still used for the plaintext
  // catalog at GET /sealed/models. Per-user keys (migration 0005) cover the
  // ciphertext relay; the catalog deliberately stays on the org key so listing
  // models has no per-user credential dependency or minting side effect.
  //
  // This credential is NEVER vended to a client. The relay substitutes it for
  // the caller's BayLeaf credential. A user who held it could call Tinfoil
  // directly over plain HTTPS with no attestation and no EHBP, which would
  // silently void the lane's entire confidentiality claim.
  TINFOIL_API_KEY: string;

  // Tinfoil ADMIN credential, used only to mint and delete per-user keys.
  //
  // Strictly more dangerous than OPENROUTER_PROVISIONING_KEY: Tinfoil's admin
  // API re-reveals key secrets on read (`GET /api/keys` returns every user's
  // `tk_` in plaintext), so a leak of this exposes every user's inference
  // credential, not merely the ability to create and destroy keys. Do not use
  // it for anything that a mint/delete does not strictly require, and prefer a
  // separate Worker for billing reconciliation so the request path never gains
  // the ability to enumerate user credentials.
  TINFOIL_ADMIN_KEY: string;

  // Web search and fetch providers
  TAVILY_API_KEY: string;          // Tavily API key (used for both /web/search and /web/fetch)

  // Google Workspace CLI (gws) — optional; enables /docs/gws-* endpoints
  GWS_CLIENT_ID: string;           // OAuth client ID from GCP project (Desktop app)
  GWS_CLIENT_SECRET: string;       // OAuth client secret from GCP project
  GWS_PROJECT_ID: string;          // GCP project ID (e.g. "gws-cli-playground-ucsc")
}

export interface Session {
  email: string;
  name: string;
  picture?: string;
  exp: number; // JWT standard: seconds since epoch
}

export interface OpenRouterKey {
  hash: string;
  name: string;
  label: string;
  disabled: boolean;
  limit: number | null;
  limit_remaining: number | null;
  limit_reset: string | null;
  usage: number;
  usage_daily: number;
  usage_weekly: number;
  usage_monthly: number;
  created_at: string;
  updated_at: string | null;
  expires_at: string | null;
}

export interface OpenRouterKeyCreated extends OpenRouterKey {
  key: string; // The actual API key, only available at creation time
}

/** Hono context variables (set by middleware, read by handlers) */
export interface Variables {
  computerCaller?: UserKeyRow;
  session: Session;
  inferenceGrant?: InferenceGrant;
  grantOwner?: UserKeyRow;
  /** Inbox owner: the caller's account_generation, set by the inbox auth middleware. */
  inboxOwner?: string;
  /** Room owner: the caller's account_generation, set by the rooms auth middleware. */
  roomOwner?: string;
}

export interface InferenceGrant {
  id: string;
  name: string | null;
  owner_email: string;
  owner_token_hash: string;
  models_json: string;
  /** JSON array of GrantScope. Migration 0020 backfilled older rows; NULL fails closed. */
  scopes_json: string | null;
  /** JSON array of bound inbox handles; NULL when no inboxes.* scope (migration 0021). */
  inboxes_json: string | null;
  /** JSON array of bound ~/bayleaf-apps folder names; NULL without sandbox.files.* (0022). */
  sandbox_dirs_json: string | null;
  expires_at: number;
  created_at: number;
  client_name: string | null;
  redirect_uri: string | null;
}

export interface GrantTransaction {
  id: string;
  browser_hash: string;
  client_id: string;
  client_name: string;
  redirect_uri: string;
  models_json: string;
  scopes_json: string | null;
  /** Chosen by the visitor on the consent page, so NULL until approval. */
  inboxes_json: string | null;
  /** Named by the app at initiation and shown on the consent page. */
  sandbox_dirs_json: string | null;
  lifetime: number;
  challenge: string;
  state: string;
  expires_at: number;
  code_hash: string | null;
  owner_email: string | null;
  owner_token_hash: string | null;
  grant_expires_at: number | null;
}

/** Row from the user_keys D1 table */
export interface UserKeyRow {
  email: string;
  account_generation: string;
  /** Request-only authority marker, never a user_keys column. */
  sandbox_credential_id?: string;
  /** Request-only trusted metadata from sandbox-credential ownership validation. */
  toolbox_proxy_url?: string;
  bayleaf_token: string;
  // Backend provider credentials are NULL until the user first touches that
  // backend (migration 0005). They are caches hanging off the bayleaf_token,
  // not co-equal columns: the token is the identity record and the only
  // mandatory credential. Never assume these are populated — go through
  // `ensureBackendKey` in provision.ts.
  or_key_hash: string | null;
  or_key_secret: string | null;
  revoked: number;           // 0 = active, 1 = revoked
  created_at: string;
  daytona_sandbox_id: string | null;  // cached sandbox ID (null = not yet provisioned)
  /** Joined from users for write coalescing; never a user_keys column. */
  user_last_active_at?: number | null;
  vertex_rpd_count: number;
  vertex_rpd_date: string;
  bedrock_rpd_count: number;
  bedrock_rpd_date: string;
  // Tinfoil / Sealed lane (issue #55). `tinfoil_key` is both the inference
  // credential and the management handle, since Tinfoil has no separate id.
  // `tinfoil_key_name` is the join column back to the out-of-band billing
  // report, which indexes spend by key name.
  tinfoil_key: string | null;
  tinfoil_key_name: string | null;
  sealed_rpd_count: number;
  sealed_rpd_date: string;
}

/**
 * A Tinfoil inference key as returned by the admin API.
 *
 * Note the absence of any `id`/`hash` field: `key` is the identifier, which is
 * why `UserKeyRow` needs no Tinfoil analogue of `or_key_hash`.
 */
export interface TinfoilKey {
  key: string;
  name: string;
  disabled: boolean;
  expires_at: string | null;
  max_tokens: number | null;
  tokens_used: number;
  input_tokens_used: number;
  output_tokens_used: number;
  request_count: number;
  is_admin: boolean;
  /** Always null in practice: provider-side model scoping is not supported. */
  scope: unknown;
  metadata: Record<string, string>;
  created_at: string;
  last_used_at: string | null;
}

/**
 * Create returns the same shape as a list entry. Unlike OpenRouter, the secret
 * is not create-time-only — Tinfoil re-reveals it on every admin read — so
 * there is no separate "…Created" variant carrying an extra field. The alias
 * exists to keep `provision.ts` symmetric across the two providers.
 */
export type TinfoilKeyCreated = TinfoilKey;


/** `bayleaf-inboxes` InboxManagement RPC stub (inbox/DESIGN.md). Every method
 * takes the owner's account_generation first and returns JSON or `{error}`;
 * the body and attachment reads return a Response on success. */
export type InboxManagement = Record<'getLimits' | 'createInbox' | 'listInboxes' | 'getInbox' | 'updateInbox' | 'destroyInbox' | 'listMessages' |
  'getMessage' | 'getMessageText' | 'getMessageBody' | 'getAttachment' | 'setArchived' | 'deleteMessage' | 'createCredential' |
  'listCredentials' | 'revokeCredential' | 'listEvents' | 'acquireEventStream' | 'readEventStream' | 'releaseEventStream' | 'exportInbox' | 'getMessageHar' | 'retireOwner',
  (owner: string, ...args: unknown[]) => Promise<unknown>>;

/** `bayleaf-rooms` RoomManagement RPC stub (rooms/DESIGN.md). Every method takes the
 * owner's account_generation first and returns JSON or `{error}`, never throws by contract.
 * exportRoom returns `{content_type, body}` with a string or Uint8Array body. */
export type RoomManagement = Record<'getLimits' | 'createRoom' | 'listRooms' | 'getRoom' | 'updateRoom' | 'deleteRoom' |
  'issueCredentials' | 'listCredentials' | 'revokeCredential' | 'exportRoom' | 'retireOwner',
  (owner: string, ...args: unknown[]) => Promise<unknown>>;

/** Hono app environment type */
export type AppEnv = {
  Bindings: Bindings;
  Variables: Variables;
}
