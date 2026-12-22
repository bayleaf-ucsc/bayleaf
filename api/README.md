# BayLeaf API

API key provisioning, LLM inference proxy, and sandboxed code execution for UC Santa Cruz, part of [BayLeaf](https://bayleaf.dev), a situated counterplatform for Generative AI.

## Features

- **OIDC Authentication**: Provider-agnostic sign-in (CILogon, Google, or any OIDC provider)
- **API Key Provisioning**: Automatic key management (one key per user, authenticates all services)
- **Standard Inference**: OpenAI-compatible OpenRouter endpoints with caller-controlled instructions, restricted to verifiably open-weight models
- **Sealed Inference**: Active Tinfoil confidential inference route whose current catalog lists only open-weight models, with request bodies encrypted from BayLeaf
- **Code Sandbox**: Persistent Linux sandbox per user for code execution, file upload/download — backed by Daytona
- **Self-Service Dashboard**: Create, view, and revoke API keys; see LLM usage stats and sandbox status
- **Tool Integrations**: Distributes setup instructions and credentials for Google Workspace CLI and Canvas LMS CLI
- **Campus Pass**: On-campus users can access inference and web tools without authentication; sandbox access requires an API key

**Transient previews:** [Transient previews](PREVIEWS.md) provide fresh
`{cruzid}-{access}-{nonce}` URLs for running sandbox services, either explicitly public
or owner-authenticated. The gateway adds
keyed `POST /sandbox/expose` and installation-authenticated Lathe registration.
The gateway supports HTTP, WebSockets, and server-managed application cookies;
live dufs and code-server core-operation checks passed. BayLeaf Chat uses
upstream Lathe 0.29.6 with private-by-default policy selection.

## Architecture

This is a Cloudflare Worker (Hono) with a D1 database:

1. Authenticates users via OIDC (endpoints discovered from `OIDC_ISSUER`, restricted to `@ucsc.edu` by default)
2. Uses the OpenRouter Provisioning API to manage per-user LLM API keys
3. Proxies plaintext `/v1/*` requests to OpenRouter without adding system instructions
4. Relays encrypted `/sealed/v1/*` request bodies to attested Tinfoil enclaves without parsing them
5. Proxies `/sandbox/*` requests to Daytona for sandboxed code execution and file operations

A single `sk-bayleaf-` token authenticates plaintext and Sealed inference and the sandbox service. D1 stores the key mapping and caches provider credentials and the Daytona sandbox ID. `MODEL_STATUS` KV stores only plaintext model-policy verdicts, never prompts or completions.

With `ALLOWANCES_ENABLED` on, the `AccountAllowance` Durable Object (`src/allowances.ts`) is the system of record for inference allowances: one object per account holds its session and weekly dollar meters, in-flight leases, and a SHA-256 of each provider key with its last lifetime-spend reading (never content, never a provider secret); Campus Pass gets one per network address per week under an HMAC name. Requests are admitted while neither meter is used up and settled after each response ends. For keyed accounts, BayLeaf reads the provider key's lifetime spend counter (for OpenRouter, once from a Durable Object alarm 90 s after the response, since its counter lags about a minute); because each reading is a running total, spend near a session's end or Monday 00:00 Pacific can count in the neighboring window or in neither, never twice. For Campus Pass, each request is charged its own cost when its response ends (a successful response whose cost is not visible, such as a Sealed stream or an OpenRouter stream cut off whose cost cannot be found, is charged a cautious estimate by size or duration, marked as one). The D1 table `quota_resets` records operator-granted, expiring allowance resets (`scripts/grant-resets.mjs`), which only the person can redeem on the dashboard. OpenRouter key caps (`SPENDING_LIMIT_*`) become circuit breakers.

### D1 Schema

```
user_keys
├── email                TEXT PRIMARY KEY
├── bayleaf_token        TEXT NOT NULL UNIQUE   ← user-facing key
├── or_key_hash          TEXT                    ← OpenRouter key hash (nullable until first use)
├── or_key_secret        TEXT                    ← OpenRouter key secret (nullable until first use)
├── revoked              INTEGER DEFAULT 0
├── created_at           TEXT DEFAULT now()
├── daytona_sandbox_id   TEXT DEFAULT NULL      ← cached sandbox ID
├── tinfoil_key          TEXT DEFAULT NULL      ← Sealed credential (nullable until first use)
└── tinfoil_key_name     TEXT DEFAULT NULL      ← Tinfoil billing attribution
```

## Deployment

### Prerequisites

- [Cloudflare account](https://dash.cloudflare.com/sign-up)
- [Wrangler CLI](https://developers.cloudflare.com/workers/wrangler/install-and-update/)
- OIDC provider credentials (CILogon, Google, or any compliant provider)
- OpenRouter account with Provisioning API key
- Daytona account with API key

### Setup

1. Clone and install dependencies:
   ```bash
   git clone https://github.com/bayleaf-ucsc/bayleaf.git
   cd bayleaf/api
   npm install
   ```

2. Create the D1 database and apply migrations:
   ```bash
   wrangler d1 create bayleaf-keys
   wrangler d1 migrations apply bayleaf-keys --remote
   ```

3. Configure secrets:
   ```bash
   wrangler secret put OPENROUTER_PROVISIONING_KEY
   wrangler secret put OIDC_CLIENT_ID
   wrangler secret put OIDC_CLIENT_SECRET
   wrangler secret put CAMPUS_POOL_KEY
   wrangler secret put DAYTONA_API_KEY
   # Optional: enable Google Workspace CLI credential distribution
   wrangler secret put GWS_CLIENT_ID
   wrangler secret put GWS_CLIENT_SECRET
   wrangler secret put GWS_PROJECT_ID
   ```

4. Update `wrangler.jsonc` with your configuration (non-secret values)

5. Deploy:
   ```bash
   npm run deploy
   ```

6. **Important**: After deployment is working, disable observability in `wrangler.jsonc` to avoid data accumulation:
   ```jsonc
   "observability": {
     "enabled": false
   }
   ```

### OIDC Provider Setup

Register your deployment's callback URL (`https://your-domain/callback`) with your OIDC provider:

- **CILogon**: Register at https://cilogon.org/oauth2/register — request the `org.cilogon.userinfo` scope for affiliation data
- **Google**: Create OAuth 2.0 credentials in the [Google Cloud Console](https://console.cloud.google.com/)

Then configure `OIDC_ISSUER` and related vars in `wrangler.jsonc`, and set `OIDC_CLIENT_ID` / `OIDC_CLIENT_SECRET` as secrets.

### Environment Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `SPENDING_LIMIT_DOLLARS` | Spend cap stamped on each new per-user OpenRouter key. With allowances off it is the standard allowance; with them on, a circuit breaker (rollout: about 2x `ACCOUNT_WEEKLY_USD`, weekly) | `5.0` |
| `SPENDING_LIMIT_RESET` | Reset period of that cap | `daily` |
| `ALLOWANCES_ENABLED` | Dollar allowances (issue #194). Exactly `"true"` turns on the shared standard and Sealed meters for accounts and Campus Pass; anything else keeps the legacy limits | `false` |
| `ACCOUNT_SESSION_USD` | Per-account dollar allowance for a 5-hour session (uncalibrated placeholder; may change) | `7.50` |
| `ACCOUNT_WEEKLY_USD` | Per-account dollar allowance for the week from Monday 00:00 Pacific (uncalibrated placeholder; may change) | `25` |
| `INFERENCE_CONCURRENCY` | Inference requests in flight per account or Campus Pass address | `4` |
| `CAMPUS_SESSION_USD` | Campus Pass 5-hour session allowance per network address (defaults to the account value) | `7.50` |
| `CAMPUS_WEEKLY_USD` | Campus Pass weekly allowance per network address (defaults to the account value) | `25` |
| `CAMPUS_ESTIMATE_USD_PER_MB` | Campus Pass cautious estimate for a successful response of unknown cost: dollars per MB of request and response; the larger of this and the next is charged, counted as `estimated_usd` | `1.5` |
| `CAMPUS_ESTIMATE_USD_PER_MINUTE` | The same estimate's dollars per minute from sending the request to the end of the response | `0.03` |
| `CAMPUS_ESTIMATE_MAX_USD` | The most one such estimate charges, about the costliest single request the catalog allows (estimates are at least $0.02; all three rates must be positive and bounded) | `5` |
| `CAMPUS_RPD_LIMIT` | Per-address daily request limit for Campus Pass inference while allowances are off; with them on, only `vertex:`/`bedrock:` (resets midnight UTC) | `100` |
| `DIRECTORY_RPD_LIMIT` | Per-account daily campus directory lookups (unaffected by allowances) | `200` |
| `KEY_NAME_TEMPLATE` | Template for key names (`$email` replaced) | `BayLeaf API for $email` |
| `ALLOWED_EMAIL_DOMAIN` | Restrict to this email domain | `ucsc.edu` |
| `OIDC_ISSUER` | OIDC provider issuer URL (endpoints discovered via .well-known) | `https://cilogon.org` |
| `OIDC_SCOPES` | Space-separated OIDC scopes | `openid email profile org.cilogon.userinfo` |
| `OIDC_AUTHORIZE_PARAMS` | Extra query params for authorize URL (a hint, not enforcement) | `idphint=urn:mace:incommon:ucsc.edu` |
| `OIDC_REQUIRED_IDP` | Optional: userinfo `idp` claim must equal this (CILogon) | `urn:mace:incommon:ucsc.edu` |
| `OIDC_LOGIN_BUTTON_TEXT` | Login button label | `Sign in with UCSC` |
| `CAMPUS_IP_RANGES` | CIDR ranges for Campus Pass (comma-separated, empty = disabled) | `128.114.0.0/16,169.233.0.0/16` |
| `DAYTONA_V2_REGION` | Region for new sandboxes | `us-east-ash-1` |
| `DAYTONA_V2_IMAGE` | Verified Daytona image for new sandboxes | See `wrangler.jsonc` |
| `DAYTONA_DEPLOYMENT_LABEL` | Label prefix for sandbox tagging. Shared with chat.bayleaf.dev's Lathe so a user has one sandbox across both services (issue #14). | `chat.bayleaf.dev` |
| `SEALED_ENABLED` | Master kill-switch for Sealed. Must be exactly `"true"`; anything else 503s all of `/sealed/*`. | `true` |
| `SEALED_RPD_LIMIT` | Per-user daily request guardrail for keyed Sealed traffic while allowances are off (the dollar meters replace it) | `500` |
| `SEALED_RECOMMENDED_MODEL` | Recommended Sealed model (bare Tinfoil ID) | `deepseek-v4-1-flash` |
| `SEALED_CURATED_MODELS` | Comma-separated companion Sealed models (bare Tinfoil IDs) | `glm-5-3,kimi-k3-1-pro` |

Sealed curation targets coding-agent use without treating every model as interchangeable:
DeepSeek V4.1 Flash is the fast, inexpensive, vision-capable recommendation.
Tinfoil upgraded its bare ID in place to the 1017 revision; the standard API
pins `openrouter:deepseek/deepseek-v4.1-flash-1214`. GLM 5.3 remains a text-only
companion and Kimi K3.1 Pro a premium multimodal option. Tinfoil's documentation
still labels DeepSeek experimental, and its live catalog labels Kimi K3.1 Pro
experimental. Kimi K3 is deprecated with a catalog deprecation date of 2026-11-12.

OpenCode discovery intersects the explicit curated IDs with the live catalog,
omits deprecated or non-chat entries, and includes available per-million-token
pricing. It never silently substitutes another default if the recommendation
disappears. This is discovery, not an inference allowlist: the relay cannot
inspect encrypted model IDs. GLM 5.3 costs substantially more per token than
Flash and does not accept images. With allowances on, Sealed draws on the same
dollar meters as standard inference, so pricier models use them up faster; with
them off, the 500-request guardrail is **not a dollar cap**.
For an encrypted ordinary-response and full tool-use canary, export
`BAYLEAF_API_KEY` and run `uv run --script scripts/sealed/canary.py`;
`SEALED_CANARY_MODEL` optionally selects another bare model ID.

### Secrets

| Secret | Description |
|--------|-------------|
| `OPENROUTER_PROVISIONING_KEY` | OpenRouter provisioning API key |
| `OIDC_CLIENT_ID` | OIDC provider client ID |
| `OIDC_CLIENT_SECRET` | OIDC provider client secret |
| `CAMPUS_POOL_KEY` | Shared OpenRouter key for Campus Pass. Its spend limit is set by the operator in the OpenRouter console, not by code; values are not recorded here |
| `DAYTONA_API_KEY` | Sandbox provider API key |
| `GWS_CLIENT_ID` | Google Workspace CLI OAuth client ID (optional, enables GWS distribution) |
| `GWS_CLIENT_SECRET` | Google Workspace CLI OAuth client secret |
| `GWS_PROJECT_ID` | GCP project ID for the OAuth client |
| `TINFOIL_ADMIN_KEY` | Sealed: mints and deletes per-user Tinfoil keys. Higher blast radius than the OpenRouter provisioning key, because Tinfoil re-reveals key secrets on read. |
| `TINFOIL_API_KEY` | Sealed: org key, used only for the plaintext catalog at `/sealed/models` |
| `CAMPUS_SEALED_KEY` | Sealed: shared pool key for Campus Pass, which has no email and so cannot hold a per-user key. Its limit is set by the operator in the Tinfoil console, not by code; values are not recorded here |
| `CAMPUS_ALLOWANCE_SECRET` | 32 random bytes keying the weekly salt that names Campus Pass address meters, so no raw address is stored. Required before `ALLOWANCES_ENABLED`; without it Campus Pass inference fails closed (503). Rotating it mid-week gives every address a fresh meter |

## Campus Pass

Campus Pass allows users on the UC Santa Cruz campus network to access inference, web search/fetch, and other supported API routes without signing in or creating an API key. Sandbox routes require an API key.

### How it works

1. When a supported request arrives with no API key (or `Bearer campus`), the system checks the client IP
2. If the IP matches a configured campus CIDR range, inference requests are proxied using a shared pool key
3. Inference requests draw on dollar meters shared by everyone on that network address (IPv4 address or IPv6 /64): a 5-hour session, a week from Monday 00:00 Pacific, and a concurrency limit, with standard and Sealed in one pool. The meter is named by a keyed HMAC of the address under a weekly salt, never the raw address, and is erased an hour after the week ends. With `ALLOWANCES_ENABLED` off, a per-address daily request limit (`CAMPUS_RPD_LIMIT`) applies instead
4. Sandbox requests return `403`; users can provision a free API key for sandbox access

### Configuration

1. Pre-provision a shared OpenRouter key and add it as a secret:
   ```bash
   wrangler secret put CAMPUS_POOL_KEY
   ```

2. Set the campus IP ranges in `wrangler.jsonc`:
   ```jsonc
   "CAMPUS_IP_RANGES": "128.114.0.0/16,169.233.0.0/16,192.35.220.0/24,192.35.223.0/24,2607:F5F0::/32"
   ```

### Usage

On-campus users can access the API without any authentication:

```bash
# LLM Chat Completions — no Authorization header needed on campus
curl https://api.bayleaf.dev/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{"model": "deepseek/deepseek-v3.2", "messages": [{"role": "user", "content": "Hello!"}]}'
```

Off-campus users will receive a 401 error directing them to get an API key at https://api.bayleaf.dev/

## API Endpoints

### User-Facing

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/` | GET | Landing page |
| `/login` | GET | Start OIDC flow |
| `/callback` | GET | OIDC callback |
| `/logout` | GET | Clear session |
| `/dashboard` | GET | Dashboard (key management, LLM stats, sandbox status) |
| `/key` | POST | Create new key (returns key in JSON) |
| `/key` | DELETE | Revoke current key |

### LLM Inference Proxy

| Endpoint | Description |
|----------|-------------|
| `/v1/responses` | Responses API (caller instructions forwarded unchanged) |
| `/v1/chat/completions` | Chat completions (caller messages forwarded unchanged) |
| `/v1/completions` | Text completions |
| `/v1/models` | List available models |
| `/v1/*` | All other OpenRouter endpoints |

OpenRouter inference is limited to models for which OpenRouter publishes a
nonempty Hugging Face repository ID and that repository resolves successfully.
Positive and definite-negative verdicts are cached in `MODEL_STATUS` KV for 24
hours. Lookup failures and malformed responses are `unknown`: they return HTTP
403 but are not cached. Prompts and completions are never cached. OpenRouter's
[public catalog](https://openrouter.ai/models) is broader than BayLeaf's
permitted set and includes models BayLeaf rejects.

Vertex AI, AWS Bedrock, and NRP are disabled and carry no inference traffic.

### BayLeaf Sealed (Confidential Inference)

An active, opt-in, end-to-end-encrypted inference route through Tinfoil. Its
current catalog lists only open-weight models, but BayLeaf does not independently
enforce that composition. It is mounted as a sibling of `/v1`, never inside it,
so it shares no path or middleware with the plaintext proxy.

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/sealed/health` | GET | Kill-switch state and upstream attestation reachability. Carries no user content. |
| `/sealed/attestation` | GET, POST | Deployed legacy bundle relay, including POST for re-verification. |
| `/sealed/router-attestation?nonce=…` | GET | V3: candidate router and its attestation from Tinfoil ATC. Optional `exclude` lists hosts to skip. Exposes `Tinfoil-Router-Host` to browsers. |
| `/sealed/.well-known/tinfoil-attestation?nonce=…&enclave=…` | GET | V3: fresh attestation from the named Tinfoil enclave, including for re-verification. |
| `/sealed/models` | GET | Sealed catalog with **bare** model IDs (no prefix), because the `model` field lives inside the encrypted body and cannot be rewritten by the relay. (BayLeaf can still read which model ran from Tinfoil's plaintext usage header.) |
| `/sealed/v1/*` | POST | EHBP ciphertext relay. POST only; anything else is 405. |

The client verifies a hardware attestation and encrypts the request body to the enclave's HPKE key (EHBP, RFC 9180 HPKE at the application layer, independent of TLS) before those bytes reach BayLeaf. BayLeaf substitutes a server-side provider credential, meters the request, and relays the ciphertext without parsing it. **There is no plaintext fallback:** a request missing a valid `Ehbp-Encapsulated-Key` is rejected with 400 rather than served over a readable path. A generic OpenAI-compatible client is therefore not sufficient; see `https://api.bayleaf.dev/llms.txt` for the supported client setup.

BayLeaf sees caller identity, timing, byte sizes, request counts, and non-streaming usage including the model. Content confidentiality depends on the verifying client and on Tinfoil keeping no content retrievable with the provider credential BayLeaf holds. See [retention](RETENTION.md#sealed-traffic-sealed-enabled).

#### Sealed V3 migration

**Both V3 relays are live alongside the legacy bundle.** The Python client
verified fresh evidence and completed a keyed, encrypted stream in production
([qualification](evidence/2026-12-22-sealed-v3.md)). Health checks V3 router
reachability only. Migrate remaining clients before January 16, 2027.
Desktop users should [pin `opencode-tinfoil@0.5.0`](../OPENCHAMBER.md)
for V3. Older pins still use legacy attestation.

Follow [Tinfoil's proxy guide](https://docs.tinfoil.sh/guides/proxy-server.md)
with one HTTPS mount, `https://api.bayleaf.dev/sealed`, for all three settings.
The SDK verifies the router and enclave documents locally. Omitting either
relay can cause direct connections to Tinfoil. Never retry a failed Sealed
request through standard inference.

* [JavaScript `tinfoil@2.1.0`](https://www.npmjs.com/package/tinfoil/v/2.1.0):
  pass `transport: { kind: "ehbp", proxyURL: mount }`,
  `fetchAttestation: attestationRelay(mount)` and
  `fetchRouterAttestation: routerAttestationRelay(mount)` to `RouterHTTPClient.create`.
* [Python `tinfoil[openai]==0.16.1`](https://pypi.org/project/tinfoil/0.16.1/):
  pass `transport=EHBP(proxy_url=mount)`,
  `fetch_attestation=AttestationRelay(mount)` and
  `fetch_router_attestation=RouterAttestationRelay(mount)` to `RouterHTTPClient`.

Give that router client to Tinfoil's `OpenAIClient` with the BayLeaf credential
(`bearerToken` in JavaScript, `api_key` in Python). It appends `/v1/` under the
mount. An adapter reading existing `baseURL` (`…/sealed/v1/`) and
`attestationBundleURL` (`…/sealed`) settings should validate that they name
this same mount and map them to the three settings above. Reject inconsistent
values. The old setting name does not select the legacy bundle protocol.

### Code Sandbox

| Endpoint | Method | Auth | Description |
|----------|--------|------|-------------|
| `/sandbox` | GET | Keyed only | Report sandbox status without side effects (`state: "none"` if none exists) |
| `/sandbox/exec` | POST | Keyed only | Execute a bash command. Body: `{"command": "...", "workdir?": "..."}`. Returns `{"exitCode": 0, "output": "..."}` |
| `/sandbox/poke` | POST | Keyed only | Refresh the inactivity timer to prevent auto-stop; wakes a stopped sandbox. Returns `{"id": "...", "state": "started", "poked": true}` |
| `/sandbox/files/*` | GET | Keyed only | Download a file by absolute path |
| `/sandbox/files/*` | PUT | Keyed only | Upload a file by absolute path (raw body) |
| `/sandbox` | DELETE | Keyed or session | Destroy the user's sandbox |

Use a personal BayLeaf key for workspace lifecycle operations. Each owner gets
one persistent workspace on demand. Workspaces pause after a period of
inactivity, preserving running processes. Eligible paused or stopped workspaces
are deleted after a longer period of inactivity. See [Retention](RETENTION.md)
for the current settings.

Default working directory is `/home/daytona/workspace`. No output truncation.

### Documentation & Tool Integrations

| Endpoint | Method | Auth | Description |
|----------|--------|------|-------------|
| `/docs` | GET | Public | Interactive API docs (Scalar viewer) |
| `/docs/openapi.json` | GET | Public | OpenAPI 3.1 spec |
| `/docs/SKILL.md` | GET | Authenticated or campus | Agent skill file (LLM, sandbox, coding agent setup, GWS, Canvas) |
| `/docs/gws-oauth-client.json` | GET | Authenticated or campus | Google Workspace CLI OAuth client config |
| `/recommended-model` | GET | Public | Current recommended model slug and display name |

The SKILL.md endpoint serves a dynamic Markdown document that coding agents can fetch to self-configure. It recommends OpenChamber as the graphical frontend for the OpenCode integration and includes setup instructions for OpenCode, Goose, and pi, as well as Google Workspace CLI and Canvas LMS CLI integration guides. When GWS env vars are configured, the GWS section includes full onboarding instructions; when they are absent, the section is omitted. The cross-service architecture and trust boundaries are documented separately in [`../DIRECT-INTEGRATIONS.md`](../DIRECT-INTEGRATIONS.md); these CLIs call Google or Canvas directly rather than using BayLeaf API as their service gateway.

## License

MIT License - see [LICENSE](LICENSE)

## Links

- [BayLeaf Chat](https://bayleaf.dev)
- [OpenRouter](https://openrouter.ai/)
- [Daytona](https://www.daytona.io/)
- [Cloudflare Workers](https://developers.cloudflare.com/workers/)
