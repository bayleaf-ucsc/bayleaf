# Identity and inference

## Provider credentials

Keep one active row per email (primary key). `resolveAuth` returns identity
only. `utils/backend.ts` resolves the upstream credential only for routes that
need one. A sandbox exec must never mint an OpenRouter key.

Route dashboard, `/key` and claim approval through `src/provision.ts`. Since
migration 0005, a valid `sk-bayleaf-` token can have NULL `or_key_secret` and
`tinfoil_key`. Never read them directly in routes. `ensureBackendKey` mints on
first use of each backend. `swapBackendKey` compares against NULL for a mint
or the failed secret for a heal. Losing writers delete their billable keys.
Healing preserves `bayleaf_token`; revocation and reissue rotate it while
keeping provider keys, spend and [account meters](ALLOWANCES.md).

### Healing

Use the stored secret. Only BayLeaf-fixed upstream paths may heal. A caller
can elicit 401 from a valid key on OpenRouter's management-only `/keys`.
Replacing that key would reset its provider budget. Never heal GET or POST
`/v1/*` catch-all requests, even with a replayable body. Return the upstream
error. Never remint on 429 or 5xx. Run `npm run test:grants`.

- OpenRouter: require 401 and a management 404 from `getKeyPresence`.
  Refuse present, disabled or unknown keys. A 403 may mean the cap was reached.
  `sendWithHeal` retries once after [baselining](ALLOWANCES.md#crash-safety).
- [Sealed](SEALED.md): heal on 401/403 only for `/v1/chat/completions`,
  `/v1/responses` and `/v1/decisions`. Ask the client to retry; never replay
  ciphertext. Relay other paths' errors unchanged. Tinfoil's `GET /api/keys/{key}`
  returns 405. Never enumerate keys to check liveness. See also the separate
  billing 404 rule at admission.
- Campus Pass uses `CAMPUS_POOL_KEY` and `CAMPUS_SEALED_KEY` from the
  environment. The request path cannot heal them.

Keep enumeration out of `tinfoil.ts`. Lazy minting keeps a Tinfoil outage
from blocking signup but puts `TINFOIL_ADMIN_KEY` on the inference path.
Unlike `OPENROUTER_PROVISIONING_KEY`, a leaked Tinfoil admin key exposes every
user's credential because Tinfoil returns secrets on read. Email is permitted
in provider key names. Change that policy for both providers together.

**Key names are provider-constrained, and Tinfoil's are lossy.** Tinfoil rejects
`@ : + ( ) , / '` in key names (`400 "must not contain special characters"`;
alphanumerics, space, `-`, `_`, `.` are fine), so the canonical
`KEY_NAME_TEMPLATE` value is *not* a legal Tinfoil name.
`sanitizeTinfoilKeyName` maps the rejects to `_`, and `tinfoil_key_name` stores
the name the provider echoed back, so attribution never has to invert the
sanitizer. The exact email survives in the key's `metadata.bayleaf_email`.
Collision risk is nil while `ALLOWED_EMAIL_DOMAIN` restricts sign-up to one
domain; revisit if that ever changes.

## Inference Backends

Chat completions are routed by a `<prefix>:` on the `model` id. **OpenRouter**
(`openrouter:`, or no prefix) is the always-on default. Anything else is an
**alternate backend** declared in the `ALT_BACKENDS` table in `src/constants.ts`
(internal key, wire prefix, `<BACKEND>_ENABLED` env flag, label).

Each alternate backend has a kill-switch env var that must equal the string
`"true"` to enable it; any other value (including unset) **fails closed**. When
disabled, the backend's `/v1/chat/completions` routing is rejected with 503, its
models are dropped from `GET /v1/models`, and its `<prefix>:` entries are
stripped from the OpenCode curated list in `routes/wellknown.ts`. Use
`isBackendEnabled(c.env, key)` / `isVertexEnabled(c.env)` (`src/constants.ts`).

Independently of backends, OpenRouter access is restricted to verifiably
open-weight models. `GET /v1/models` lists only entries with a truthy
`hugging_face_id` (NOT `!= null`: OR emits `""` for most weightless models, so a
null check fails open). Every OpenRouter inference path additionally requires
that repository URL to resolve. Positive and definite-negative decisions are
cached in `MODEL_STATUS` KV for 24 hours; lookup failures are denied but not
cached. Missing, malformed, or unavailable evidence fails closed with 403.
Tinfoil is outside this check because its current catalog lists only open-weight
models and the Sealed request body, including its model field, is encrypted from
BayLeaf. Unlike plaintext, BayLeaf does not enforce that catalog property itself:
if Tinfoil adds a proprietary model, policy must be revisited before exposing it.

### Disabled backends

Keep `VERTEX_ENABLED` and `BEDROCK_ENABLED` false. Vertex lacks Google's
Abuse Monitoring opt-out (#36). Re-enabling also requires GCP service-account
secrets for `utils/gcp.ts` JWT minting. Bedrock Mantle uses a static bearer
token with prefix stripping and `forwardJson` in `routes/proxy.ts`.

Before enabling Bedrock:

1. Obtain an enterprise token covered by UCSC's BAA (#41 Track B). The
   personal proof-of-concept account has no coverage.
2. Set Mantle mode to `'none'` on that account via `PUT /v1/data_retention`.
   Grant the API-key IAM user `bedrock-mantle:PutAccountDataRetention` first
   (otherwise 403 `access_denied`). The `bedrock-runtime` control plane is
   separate. Use an SCP denying that action and project writes unless
   `bedrock-mantle:DataRetentionMode` is `'none'`. Verify server-side rejection
   of unsupported models even by direct slug (`status: "unavailable"`).
3. Keep `fetchBedrockModels` limited to `data_retention.allowed_modes` containing
   `'none'`, failing closed on missing metadata. Some closed models also pass.
   Require a weights predicate or an accepted maintained list before exposure.
4. Complete the documentation gate beside `BEDROCK_ENABLED` in `wrangler.jsonc`:
   add AWS to [privacy disclosures](../PRIVACY.md) and update status, coverage
   and data flows in security, dependency, FERPA, retention and landing documents.

- **Models** are **live-fetched** from mantle's `/models` at `GET /v1/models`
  time and prefixed with `bedrock:` (unlike Vertex's hardcoded
  `VERTEX_MODELS`), since the catalog shifts often. A mantle failure
  contributes zero entries rather than breaking the listing.
- **Per-key RPD**: Bedrock spend goes to AWS, not OpenRouter, so it is not
  metered by the OR dollar budget. A per-key daily counter (`bedrock_rpd_count`
  / `bedrock_rpd_date`, migration `0004`, limit `BEDROCK_RPD_LIMIT`) mirrors
  Vertex's. Campus Pass users are covered by the unified per-IP counter.
  Surfaced under `data.bayleaf.bedrock` in `GET /v1/auth/key`. These daily
  request counters stay in force with `ALLOWANCES_ENABLED` on, because the
  dollar meters have no cost source for `vertex:`/`bedrock:`. Moving either
  backend onto the meters when re-enabling it needs a per-request or per-key
  cost source first.

## App tokens

Read [GRANTS.md](GRANTS.md) and [SCOPES.md](SCOPES.md) for #76. Use "app token" for
people, "grant" for the protocol. Preserve operation IDs, prefix and dashboard
anchor. Keep ordinary keys, app tokens, standard inference and Sealed distinct
in `llms.txt`. Maximum lifetime: 30 days. Migration `0011`
adds expiring grants and authorization transactions, never a durable app registry.
`src/grants.ts` owns purpose-separated signed descriptors/tokens, global scope
enforcement, and cleanup. `routes/grants.tsx` owns direct issuance, management UI,
browser consent, and atomic S256 PKCE code exchange. `npm run test:grants` uses
synthetic workerd/D1 and mocked providers; `--serve` on its script enables a
synthetic browser preview. It does not test live CILogon or real provider spend.

The global grant gate must run before API routes, and the model gate before
either plaintext inference handler forwards. Never resolve a disposable token
as an unrestricted owner identity outside that gate. Both issuance paths reuse
the owner's provider credential and allowance; issuance must not provision a
provider key. Expiry is signed so `401 token_expired` survives row cleanup.
Owner-key fingerprints prevent grant revival after normal-key rotation.

Migration `0012` adds a public
memorable name unique among each owner's retained grants, with collision retry.
The name is bound into the signature and readable token prefix; legacy unnamed
tokens remain valid. `templates/grants.tsx` places create/copy/revoke controls in
the main dashboard, displaying recognition metadata only. Temporary credentials
remain in a JS closure until reload; no secret input or Show button.

`/grants/new?...` is browser-only and hidden from the spec. Signed-in users
issue and copy unseen tokens with link-chosen settings. Keep `linkRequest`
shared by GET and POST. Exclude inbox scopes.

Use `requireScope`. Exactly one declared scope must match and the grant must
hold it. Deny undeclared routes. Omitted scopes default to `inference.chat`;
NULL `scopes_json` fails closed. Apply `0020` to backfill all three inference
scopes, deploy, then repeat both UPDATEs once for rows written during rollout.
See `GRANT_SCOPES` in `src/grants.ts`.

- Bind `inference.*` to models. Migration `0016` requires empty grants and
  authorization transactions; it replaces singular `model` with `models_json`.
  Accept 1–16 backend-qualified slugs without type tags; `model` is request
  shorthand only. Consent, exchange and inference check the entire model set.
  Allow `/v1/decisions`. `standardModels.ts` canonicalizes IDs and supplies
  `/grants/models` with prefixes intact and disabled backends unselectable.
  Chat allows enabled OpenRouter, Vertex and Bedrock; Responses only OpenRouter.
  Exclude Sealed. Vertex and Bedrock share atomic per-user counters across
  ordinary keys and app tokens.
- `usage.read` permits inspection; `identity.read` reveals `grant` and the
  grantor's email at `/whoami`. `web.search` and `web.fetch` use shared Tavily
  credentials without a per-user budget.
- Bind `inboxes.messages.read` and `inboxes.messages.manage` to 1–16 active
  grantor inboxes (`inboxes_json`, apply `0021` before deployment). Check at
  issuance, approval and exchange. Visitors select inboxes at consent. The
  facade's `owner()` checks `{id}`.
- `sandbox.files.read` (GET) and `sandbox.files.write` (PUT) on `/sandbox/files/*`
  bind `sandbox_dirs` to 1–16 app-named folders below `/home/daytona/bayleaf-apps/`
  (`sandbox_dirs_json`, `0022`). Keep the lexical decoded-path check in
  `routes/sandbox.ts` (`insideSandboxDirs`). No listing, exec, status, keep-alive
  or delete.
- [Rooms scopes](SERVICE-OPERATIONS.md#rooms-owner-facade) are account-wide.

## Decisions

Read `DECISIONS.md` and run `npm run test:decisions` as well as grant tests.
Decision inference reuses backend enablement, credentials and allowances: no
independent decision switch. The OpenRouter catalog query includes text and
decision outputs; weight-verdict cache keys are v2. Request-time operation checks
reject a slug in the wrong slot.

`decisionMedia.ts` translates top-level embedded PNG/JPEG, PCM16 WAV and conventional
MP4 into native OpenRouter state parts for the Cloudflare Clef endpoint, pinned with
no fallback and live ZDR checks. Read [DECISIONS.md](DECISIONS.md) for conservative limits, cross-media confusion,
soundtrack restrictions and live evidence. Do not bypass the adapter using nested
media parts or broaden formats/providers without qualification. Hosted/desktop
adapters remain explicitly deferred.
