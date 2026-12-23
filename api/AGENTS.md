# BayLeaf API

Cloudflare Worker built with **Hono** + **@hono/zod-openapi**: OIDC auth (provider-agnostic via .well-known discovery; currently CILogon), OpenRouter key provisioning, LLM proxy with caller-controlled instructions, sandboxed code execution (Daytona), web search and page fetching (Tavily), Campus Pass (IP-based auth).

**Architecture**: Multi-file TypeScript under `src/`, D1 for key mappings + cached sandbox IDs. Zod schemas are the single source of truth for request/response validation and OpenAPI spec generation. Bundled by Wrangler.

## Data posture: ZDR + ZOA target

This service is the platform's **zero-operator-access (ZOA) target**, in the
sense of the [AWS Mantle design](https://aws.amazon.com/blogs/machine-learning/exploring-the-zero-operator-access-design-of-mantle/).
Two layered commitments:

- **ZDR (zero data retention)** — the baseline. Prompts and completions are
  streamed through to the upstream provider with **no local caching** and are
  **never written to D1, logs, or any store** (see `RETENTION.md`).
  OpenRouter enforces **Verified ZDR Only** at the account level. Check
  [both Safety Retention settings separately](../AGENTS.md#project-overview).
  `forceZdr` in `src/routes/proxy.ts` also forces `provider.zdr: true` and
  `provider.data_collection: "deny"`. `npm run test:grants` checks the request
  fields only. Neither those fields nor a public ZDR catalog listing proves
  that a model has an eligible endpoint under this account. Test with the
  BayLeaf account before recommending a model; preserve the restrictions if
  routing fails.
- **ZOA posture** — the API additionally exposes **no operator interface to read
  request content in flight**: Workers Observability is **disabled**
  (`wrangler.jsonc`), there is no request-body logging, and no interactive shell
  into the runtime. The only operator-observable signal is request *metadata*
  (model, token counts, timestamps). An operator therefore has **no standing
  access** to prompt or completion content.

This is a ZOA **posture**, not a hardware-attested ZOA **guarantee** like
Mantle: there is no NitroTPM-style attestation or signed-deploy barrier, so an
operator with deploy rights *could* ship a revision that logs request bodies.
**Treat any change that stores or logs request/response content as a material
break of this posture.** In particular: do not add request-body logging, do not
re-enable Workers Observability for content, do not introduce response caching of
prompt/completion text, and do not inject the user identity anywhere it would be
persisted. Public wording must claim the *posture* ("retains no content, no
standing operator access to content in flight"), not full attested ZOA.
The `HF_ARTIFACTS` R2 bucket (issue #121) stores only operator-approved public
model artifacts and no request content.

### The one exception: BayLeaf Sealed

`/sealed/*` (`src/routes/sealed.ts`, issue #55, **enabled in production**) is the
only lane where the above is stronger than a posture. Clients verify a hardware
attestation and encrypt request bodies to the enclave's HPKE key (EHBP, RFC 9180
HPKE at the application layer, independent of TLS). The Worker relays ciphertext.
A body-logging revision would capture ciphertext, so BayLeaf-operator
zero-operator-access becomes structural rather than promised.

The claim to make is narrow and testable, and **is not** "traffic never touches
BayLeaf":

> BayLeaf carries encrypted traffic but does not possess the enclave-bound key
> required to read it. Plaintext requests are rejected rather than downgraded.

Metadata is explicitly **not** covered. BayLeaf still sees caller identity,
timing, byte sizes, request counts, and (non-streaming) token usage. It can
also, without any key, replay a sealed request and choose which response to
deliver, truncate a response at a chunk boundary, and rewrite unsealed
headers and status (EHBP §7.5). The content claim assumes Tinfoil keeps no
per-credential state that a later request can read back, since BayLeaf holds
the credentials (issue #182). Say both halves.


## First-party telemetry integration

The separate `telemetry.bayleaf.dev` collector receives anonymous-root browser
arrivals and aggregate scheduler reports from `src/telemetry.ts`. Production
`BROWSER_ARRIVALS_ENABLED` and `TELEMETRY_ENABLED` are enabled. Private dashboard
pages have no arrival client. Source write tokens are separate from collector read
authority; delivery is bounded and must not block API or cleanup work. No inference
content or per-request Sealed metadata is collected. Ordinary scheduled deletion
report verification remains pending; see `../telemetry/qualification/rollout.md`.

`src/utils/campus-networks.json` is the canonical range list shared with the
collector's browser-only coarse network classifier. The API matcher supports
`CAMPUS_IP_RANGES=@ucsc` and explicit CIDR lists; unknown aliases fail closed.
The checked-in and deployed config use the alias (deployed 2026-10-24). No raw address is stored
in telemetry. Read `../telemetry/AGENTS.md` before changing these contracts.

## Commands

```bash
npm run dev      # Local dev
npm run deploy   # Deploy
npx tsc --noEmit # Type check
node scripts/harness-provision.mjs --live # Key lifecycle integration test (needs wrangler dev; see TESTING.md)
```

The provisioning harness requires `--live` before reading credentials or making
requests; importing it does not run it. Offline cleanup/CLI-guard checks:
`node scripts/test-provision-cleanup.mjs` (no credentials or live providers).

**Heads-up on local dev:** `.dev.vars` carries a stale
`OPENROUTER_PROVISIONING_KEY` (OpenRouter answers 401 "Invalid management
key"), so anything that provisions a key fails locally with a 500 until you
override it. See the recipe at the top of `TESTING.md`.

**Operator maintenance keys** live in `api/.env` (gitignored), separate from the
Worker's secrets: `OPENROUTER_MAINTENANCE_KEY` and `DAYTONA_MAINTENANCE_KEY`.
The Daytona key is a project API key for the same project as the Worker's
`DAYTONA_API_KEY`, on `https://api.daytona.com` (v2), with no expiry. It
can read, create, pause, wake, delete and Toolbox-exec into any user's sandbox,
and read their Daytona Secrets: standing operator access to user files. Read-only
inventory and diagnosis (labels stripped from output) need no approval; any state
change, Toolbox access or deletion needs the operator's explicit approval each
time. Daytona does not return deleted sandboxes from search, and audit logs are
not on BayLeaf's plan, so record IDs and timestamps before acting. Never copy it
into a Worker, the sandbox plugin or any committed file. `.dev.vars`'
`DAYTONA_API_KEY` is a stale pre-v2 key (401).

## File Structure

```
src/
  index.ts              Entry point: OpenAPIHono app, cors, route mounting, .doc31() spec, error handler
  types.ts              Bindings, Session, OpenRouterKey, UserKeyRow, AppEnv (Hono generics)
  schemas.ts            Zod schemas — single source of truth for validation + OpenAPI spec
  constants.ts          OIDC discovery helper, OPENROUTER_API, ALT_BACKENDS, cookie config
  openrouter.ts         OpenRouter API primitives (findKeyByHash, createKey, deleteKey, getModelInfo)
  tinfoil.ts            Tinfoil admin primitives (createTinfoilKey, deleteTinfoilKey, sanitizeTinfoilKeyName)
  provision.ts          Row + per-backend key lifecycle: getActiveRow, provisionToken, ensureUserRow,
                        ensureBackendKey, healBackendKey, resolveOrKeyInfo
  allowances.ts         Dollar session/weekly meters for keyed standard and Sealed inference, one pool, and per
                        Campus Pass address (issue #194; AccountAllowance DO; off unless ALLOWANCES_ENABLED;
                        `npm run test:allowances`)
  resets.ts             Allowance resets ledger (`quota_resets`): /usage summary, redemption, daily expiry sweep
                        (issue #194 part 4; `npm run test:resets`)
  daytona.ts            Daytona sandbox API client (lifecycle, exec, file ops)
  web.ts                Web search and page fetch clients (Tavily Search + Tavily Extract)
  hfRegistry.ts         HF artifact gateway: approved-release registry, lookup, registryProblems()
  hfMirror.ts           HF artifact gateway: hourly cron mirror of approved blobs into R2 (HF_TOKEN boundary)
  hfReleases.json       Approved HF releases (repo, commit, file inventory, terms), bundled at build
  utils/
    auth.ts             resolveAuth(): IDENTITY only — Campus Pass or Bayleaf token. Returns no credential.
    backend.ts          resolveBackendCredential() + sendWithHeal(): per-backend credential + 401 heal-retry
    campusRpd.ts        Per-IP requests-per-day counter for Campus Pass (KV-backed; with ALLOWANCES_ENABLED
                        only for the unpriced vertex:/bedrock: backends)
    gcp.ts              GCP service-account JWT minting (Vertex backend, currently disabled)
    ip.ts               IP range parsing, campus pass checks
    session.ts          HMAC session tokens, cookie helpers
    token.ts            sk-bayleaf- token generator
  templates/
    layout.tsx          Base HTML layout, renderPage, ErrorPage, recommendedModelHint
    landing.tsx         Landing page template
    dashboard.tsx       Dashboard page template (key card, LLM card, sandbox card + client JS)
  routes/
    previews.ts         Public/private transient preview gateway; contract and live evidence in PREVIEWS.md
    auth.tsx            authRoutes: /login, /callback, /logout
    claim.tsx           claimRoutes: RFC 8628-style device flow for handing a key to a terminal
    dashboard.tsx       dashboardRoutes: / (landing), /dashboard (self-heals sandbox ID cache)
    docs.ts             docsRoutes: /docs (Scalar viewer), /docs/openapi.json, /docs/SKILL.md
    hf.ts               Keyless HF artifact gateway: /hf/catalog, /hf/.../resolve/... (issue #121)
    key.ts              keyRoutes: POST|DELETE /key (session-gated, hidden from the spec)
    llms.ts             llmsRoutes: /llms.txt and the agent-facing skill prose
    proxy.ts            proxyRoutes: POST /responses, POST /chat/completions, /v1/* catch-all
    resets.ts           resetDashboardRoutes: session-only POST /dashboard/resets/redeem (hidden from the spec)
    sealed.ts           sealedRoutes: BayLeaf Sealed EHBP ciphertext relay (issue #55, enabled; fails closed)
    sandbox.ts          sandboxRoutes: GET / (status), POST /exec, POST /poke|pause|stop, GET|PUT /files/* (app-token folder check), DELETE /
    web.ts              webRoutes: POST /search, POST /fetch (OpenAPI-documented)
    wellknown.ts        Standard OpenCode discovery and remote config; tombstones for the retired Sealed login; /sealed/catalog
migrations/             D1 schema, applied in order (0001 user_keys … 0010 preview access policy)
scripts/
  spend-limits.mjs      Operator tool: adjust OR-side caps (--reset=daily/weekly/monthly) by roster or current cap
  grant-resets.mjs      Operator tool: grant expiring allowance resets by email or roster (dry run unless --apply;
                        `npm run test:grant-resets`)
  harness-sealed.py     Sealed lane conformance suite (needs wrangler dev over HTTPS; see TESTING.md)
  harness-sealed-attestation.py  Checks client refusal of invalid attestation evidence
  hf-release.mjs        Operator tool: author an HF release's file inventory and hashes from a pinned commit
  test-hf.mjs           HF artifact gateway contract tests (`npm run test:hf`)
  qualify-hf-browser.mjs  Browser qualification of the HF gateway with Transformers.js
  open-weight-policy/   Historical OpenRouter-spend analysis for the evidence policy
    analyze.mjs          Writes local, mode-0600 metadata and spend reports
    README.md            Policy scope and invocation
  sealed/               Local fail-closed proxy for clients without native EHBP support
    proxy.py            OpenAI-compatible Tinfoil SDK proxy
    README.md           Usage and OpenCode/OpenChamber configuration
```

**Key lifecycle lives in one place.** `provision.ts` is the only module that
creates, heals, or re-provisions a user's backend provider keys. The dashboard
render, all three `/key` verbs, and the claim flow's approve step all go
through it. Four near-copies of this logic previously drifted apart; don't
reintroduce a fifth.

**Token issuance and backend keys are decoupled (migration 0005).** The
`sk-bayleaf-` token is the identity record; provider keys are caches minted on
**first use of each backend** via `ensureBackendKey`. So `or_key_secret` and
`tinfoil_key` are nullable and may legitimately be NULL on a valid active row —
never assume they are populated, and never read them directly from a route.

The payoff is that "user never had a key" and "user's key vanished upstream"
became the same code path. Both are `swapBackendKey`, a compare-and-swap
differing only in its expected value (`NULL` to mint, the failed secret to
heal). They were previously `provisionKey`'s revoked-row-reuse branch and
`resolveOrKey`'s self-heal branch, which is precisely what drifted.

Three invariants it protects:

1. **The bayleaf token outlives every backend key.** Healing rewrites provider
   columns in place and never touches `bayleaf_token`. Only revocation mints a
   new token.
2. **One active row per email** (`email` is the primary key).
3. **A mint race never leaks a billable provider key.** Concurrent requests can
   both see an absent key and both mint; the CAS lets one win and the losers
   delete what they created. Verified under load: 8 concurrent first-use
   requests produced 7 `Discarding redundant` cleanups and exactly 1 surviving
   upstream key.

**Credentials are acquired per backend, not by `resolveAuth`.** `resolveAuth`
answers *who is calling*; `utils/backend.ts` answers *which upstream credential
to use*. Keep them separate: of the five route files that call `resolveAuth`,
only `proxy.ts` and `sealed.ts` need an inference credential. Folding
acquisition into `resolveAuth` would mint an OpenRouter key for a user whose
only request was ever a `/sandbox/exec`.

**Liveness is discovered by use, not by checking.** The request path trusts the
stored secret and treats an upstream 401/403 as the heal signal, retrying once
inline (`sendWithHeal`). This is forced for Tinfoil, whose admin API has no
single-key read (`GET /api/keys/{key}` is 405), so a proactive check would mean
enumerating every key in the org on every request. Only routes with a
BayLeaf-fixed upstream path may heal: on a caller-chosen path a valid key can
get 401 (OpenRouter's management-only `/keys`), and healing that mints a fresh
budget on demand. So the `/v1/*` catch-all **never heals** on GET or POST, even
though its POST body is parsed and replayable (returns the 401; a later
fixed-path route heals). This regressed once, in 277ed95, and is now guarded by
`npm run test:grants`. As defense in depth, an OpenRouter heal also requires the
management API to confirm the stored key is gone (404, `getKeyPresence`);
present, disabled, or unknown refuses, so no upstream status code alone can
mint budget. The Sealed relay cannot replay its body, so it
heals without retrying, and only on its fixed inference paths
(`/v1/chat/completions`, `/v1/responses`, `/v1/decisions`; any other
caller-chosen path relays the 401/403 unchanged), then asks the client to retry, because
Sealed is the only consumer of Tinfoil credentials and would otherwise
dead-end). OpenRouter heals only on 401: its 403 can mean the key's spend cap was
reached, and healing that would mint a fresh budget. Tinfoil heals on 401/403.
Re-minting on 429/5xx would churn keys under load and, since a fresh key resets
to the global spend default, hand out budget as a side effect of provider trouble.

**BayLeaf is the system of record for inference allowances; provider caps are
circuit breakers** (issue #194, with `ALLOWANCES_ENABLED` `"true"`). Each
account has one dollar allowance shared by standard (OpenRouter) and Sealed
(Tinfoil) inference: a 5-hour session from the first admitted request, a week
from Monday 00:00 America/Los_Angeles (`ACCOUNT_SESSION_USD`,
`ACCOUNT_WEEKLY_USD`), and at most `INFERENCE_CONCURRENCY` requests in flight.
The meters live in the account's `AccountAllowance` Durable Object
(`src/allowances.ts`), not in D1 and not in a provider cap. A request is admitted
while neither meter is used up and settled after its response ends by the change
in the provider key's lifetime spend counter (see "Cost accounting" below). App
tokens and sandbox credentials draw on their owner's meters. Expiring resets,
granted by operators and redeemed only by the person, live in D1
(`quota_resets`, "Allowance resets" below). The dollar values are uncalibrated
placeholders and may change. Do not add a per-key D1 limit column: the meters
are per account and already have one home.

**Status: enabled in production 2026-12-12 (Worker `ae25e779`), parts 1 to 4,**
with every per-user OpenRouter key swept to the $50 weekly breaker (two
deliberately lower $1/day keys excepted) and `CAMPUS_ALLOWANCE_SECRET` set.
Keyed standard and Sealed settlement and `/usage` meters are production-verified;
Campus Pass meters and the dashboard cards are not yet observed live. Evidence:
`evidence/2026-12-12-allowances-rollout.md`. **OpenRouter's lifetime `usage`
lags a completion by about 60 to 75 s** (measured at rollout), longer than
`waitUntil` can wait, so a keyed OpenRouter request is read **once, 90 s after
its body ends, from a Durable Object alarm**: the `defer` op frees the slot and
records a pending read (email, key SHA-256, due time, admitting windows; no
secret, no content), and `alarm()` looks up the account's current key in D1,
reads `/auth/key` once per key for everything due, and debits the key's change
since its cursor to the windows of the first due entry applied to that read
(attribution is per read, not per request). Reads for one key and admission ending
within 10 s share one read. Meters therefore trail OpenRouter spend by about
90 s, and a request's cost lands without a further request. A failed read is
retried after 30 s, doubling, until 30 minutes after it came due, then dropped
(the key's next read catches up).

**Keyed costs are not exactly attributed to windows.** The only keyed record is
a lifetime counter per provider key (OpenRouter `usage`, Tinfoil `time=all`),
so a reading cannot separate spend across a session end or Monday 00:00, nor
tell which request a late-posting cost belongs to. BayLeaf's policy for an
ambiguous change: debit all of it to the session and week of the request whose
read saw it, charging each window only while it is still open (`charge`); never
split, never charge twice (the cursor always advances). Consequences run both
ways:

- Late-posting cost: a cost that posts after its own read is picked up by the
  key's next read, in *that* request's windows, so a Sunday cost can land in
  Monday's week.
- Read crossing Monday 00:00: a read due after Monday 00:00 for a Sunday request
  charges the old week if the account has not rolled yet (the next admission
  then replaces that week) or drops the week's share if it has. Up to about 90 s
  of Sunday spend can go uncounted (up to 30 minutes while OpenRouter reads
  fail and are retried, since the retry keeps its Sunday windows), and a Monday request whose cost posts before
  that read can miss the new week's meter too.

The same holds at a session's end and for keyed
Sealed (4 s). Do not promise per-request window attribution in docs or copy:
that would need a cost receipt per request, which keyed reads do not have.
Campus Pass is exact here, because its costs are per request.

A heal that replaced the key before the read leaves
nothing to read (OpenRouter had lost the key); a heal's replacement key is
baselined before the retry is forwarded (503 if it cannot be), so the deferred
read never mistakes the retry's own cost for a baseline.
Deployed 2026-12-12 (Worker `b95ccf7a`, PR #205) and production-verified: a
keyed request's cost reached `/usage` about 94 s later with no further request
(evidence file, "Follow-up"). Before that, the read ran 2 s after completion, so each cost landed at the
key's *next* request. Keyed Sealed (4 s, `waitUntil`) and Campus Pass (cost
read from the response) are unchanged.

**Rolling back.** Turning allowances off takes two steps. Never use
`wrangler rollback` for either.

1. Set `ALLOWANCES_ENABLED` to `"false"` in `wrangler.jsonc` and deploy current
   `main` (PR #209, main `323bf16`, Worker `bd693a32`, or later, with migration
   0026 applied). Keep such a version deployed for as long as the flag is off:
   only these versions record that it was off (D1 `allowance_epoch`), which
   re-enabling needs.
2. Restore the legacy OpenRouter caps: in the same flag-off deployment, set
   `SPENDING_LIMIT_DOLLARS` to `"5.0"` and `SPENDING_LIMIT_RESET` to `"daily"`
   (stamped on newly minted or healed keys), then reverse-sweep existing $50
   weekly per-user keys with `scripts/spend-limits.mjs` (rollout evidence,
   "Rollback"). The sweep changes only keys matching an active D1 row and
   leaves the keys it skips at their existing caps: keys still attached to
   revoked rows (revoking and reissuing a BayLeaf token keeps the provider keys)
   are listed as SKIP and keep the $50 weekly cap until changed by hand.

With the flag off, #209 or later keeps each account's session and week totals;
an account alarm processing a due read while the flag is off discards the
account's pending reads and key cursors.

**Re-enabling:** first confirm the flag-off epoch was recorded. The write is
best effort: flag-off keyed requests attempt it in the background, and the
hourly cron also attempts it after service-session cleanup succeeds. From
`api/`:

```bash
npx wrangler d1 execute bayleaf-keys --remote \
  --command "SELECT disabled_seen_at FROM allowance_epoch WHERE id = 1"
```

`disabled_seen_at` is in Unix milliseconds. If the query fails, the row is
missing, or `disabled_seen_at` is not later than the flag-off deploy, leave the
flag off and check again. Without a newer epoch, an account that retains an old
cursor can be charged flag-off spend by a later settlement.
Then allow about 90 s after the last flag-off OpenRouter response
finishes, and set the flag back on (restoring the weekly breaker defaults and
forward-sweeping keys if returning to the rollout configuration) and deploy.
The 90 s is BayLeaf's normal delay before reading the counter, not a guarantee
that every cost has posted. The first keyed admission that sees the newer epoch
clears the account's cursors and pending reads, and each key is then baselined
before its own next admitted request is forwarded (the re-enable rule under
"Crash safety" below). That baseline excludes flag-off cost already visible in
the provider's counter; cost posted later can still be charged.

**Why older versions are unsafe.** Versions before #209 record no flag-off
epoch, so flag-off spend can be charged to the meters. On #205 to #208
(`b95ccf7a`, `49467f13`, `c7a27b8c`) a pending OpenRouter read can charge it
even while the flag is off. On any version with account meters before #209, a
key that keeps its old cursor has that spend included in a later settlement, in
whichever session and week it charges. The #194 versions before #205 (`c025e066`, `ae25e779`, `98ae5812`)
treat every alarm as a Campus Pass week's expiry: a pending-read alarm that
fires under one of them erases the account's whole meter object (session, week
and key cursors). Alarms can fire late and #209 retries reads, so this is not
limited to the last 90 s of use. Versions before #209 also lack the
account-generation check, so their retirement cleanup can erase the meters of
an account re-created at the same email. The rollout's first rollback point
`ea29c6e1` predates #194 and its `AccountAllowance` class migration altogether.


**Crash safety (migration 0026; apply it before deploying the Worker).** A
pending read and its alarm are written together, and every write rearms the
alarm, so a lost alarm is repaired by the account's next request. Reads that ran
late, were retried, were skipped or failed are counted per UTC day, without
identity, in D1 `allowance_settlements` (see `RETENTION.md`). A key the provider
no longer has (OpenRouter `/auth/key` 401 confirmed by the management API's 404,
or Tinfoil billing 404) is healed at admission before its baseline, at most once
per replacement key; the replacement is baselined fail-closed. Meters carry the
account generation: a re-created account at the same email neither inherits them
nor loses its own to the old account's erase. Reset redemptions carry a claim id
and a meter-side receipt that applies at most once; interrupted claims are
settled at the person's next redemption and by the daily cron. **Re-enable
rule:** any Worker from PR #209 (`bd693a32`) onward that sees
`ALLOWANCES_ENABLED` off records that observation in D1 `allowance_epoch`
(best effort, not the exact toggle time). Once the flag is back on, the first
keyed admission that sees the newer epoch drops the account's cursors and
pending reads, and each key is baselined before its own next admitted request
is forwarded. The baseline excludes flag-off cost already visible in the
provider's counter; cost posted later can still be charged, so allow about 90 s
after the last flag-off OpenRouter response, and confirm the epoch row is newer
than the flag-off deploy, before re-enabling. Roll back by
setting the flag off on #209 or later, not by deploying an older version
(which records no epoch); see "Rolling back" above. `npm run test:allowances`, `test:resets` and
`test:user-retention` hold the fault-injection checks; `KEEP_GOING=1` reports
every check instead of stopping at the first failure.

`createKey()` still stamps `SPENDING_LIMIT_DOLLARS`/`SPENDING_LIMIT_RESET` on
each OpenRouter key, and per-user or per-cohort caps are still set OR-side with
`scripts/spend-limits.mjs`. With the meters on, that cap is a circuit breaker,
not the allowance: the rollout step is to change it to a weekly cap of about
2x `ACCOUNT_WEEKLY_USD`, in two parts: set `SPENDING_LIMIT_DOLLARS`/
`SPENDING_LIMIT_RESET` in `wrangler.jsonc` (stamped only on newly minted or healed
keys), and sweep existing keys with `scripts/spend-limits.mjs`, once per existing
cap: for the current $5 daily default, `node scripts/spend-limits.mjs --from=5
--limit=50 --reset=weekly` (a dry run), then the same with `--apply`; repeat
with `--from=<n>` for any per-user or per-cohort cap, or `--roster=<file>` for a
cohort. Until swept, an existing key keeps its old daily cap, which can refuse
requests before the meters do. A heal replaces a confirmed-missing OpenRouter key
with a new one at the global cap, so provider-side spend starts again from zero
while the account meters persist. Dashboard revoke/re-provision rotates only the
BayLeaf token and retains backend keys, so it resets neither provider-side spend
nor the meters.
Tinfoil credentials are minted without a provider-side lifetime token cap.

With the flag off, the legacy limits apply: OpenRouter's per-key cap is the
standard allowance (OpenRouter is its system of record, daily as configured),
keyed Sealed is limited by `SEALED_RPD_LIMIT` on the user's D1 row, and Campus
Pass by the shared per-IP `CAMPUS_RPD_LIMIT`. With the flag on, keyed Sealed's
D1 counter is neither checked nor written, and Campus Pass draws on its network
address's dollar meters (see "Campus Pass meters" below).

**Key names are provider-constrained, and Tinfoil's are lossy.** Tinfoil rejects
`@ : + ( ) , / '` in key names (`400 "must not contain special characters"`;
alphanumerics, space, `-`, `_`, `.` are fine), so the canonical
`KEY_NAME_TEMPLATE` value is *not* a legal Tinfoil name.
`sanitizeTinfoilKeyName` maps the rejects to `_`, and `tinfoil_key_name` stores
the name the provider echoed back, so attribution never has to invert the
sanitizer. The exact email survives in the key's `metadata.bayleaf_email`.
Collision risk is nil while `ALLOWED_EMAIL_DOMAIN` restricts sign-up to one
domain; revisit if that ever changes.

## Code Style

### Account activity

Migration 0017 introduces independent `users(email, created_at, last_active_at)`
with UTC epoch timestamps. `userActivity.ts` coalesces authenticated activity by
UTC day, using joined activity in existing auth reads to avoid redundant writes.
Browser login may establish a user without a key. Key revocation/reissuance must
not reset account age or imply sandbox/user deletion. Historical last activity is
NULL, never fabricated. Activity preparation and account retirement are separate.
See `RETENTION.md` and `npm run test:user-activity`.

Migration 0018 and `userRetention.ts` add a disabled-by-default
18-calendar-month daily reaper. `USER_RETENTION_MODE=dry-run` is non-mutating;
`delete` retires local accounts/keys atomically and retries captured provider
revocations through an identity-free outbox. Holds/exemptions and resource
dependencies are checked inside the D1 transaction. Read `RETENTION.md` before
rollout. Test with `npm run test:user-retention`. Do not enable deletion without
operator approval. Deployed 2026-10-18 Pacific first in dry-run mode, then enabled
with explicit approval as `USER_RETENTION_MODE=delete`;
SELECT-only production qualification found zero candidates among 122 accounts,
none of which predated the 18-month cutoff. A scheduled invocation has not yet
been verified. See the version and qualification snapshot in `RETENTION.md`.

**Naming**: Interfaces `PascalCase`, functions `camelCase`, top-level constants `SCREAMING_SNAKE`.

**Patterns**:
- Runtime deps: `hono`, `zod`, `@hono/zod-openapi`. Otherwise only Web APIs and CF Workers globals.
- Route files export `OpenAPIHono<AppEnv>` sub-apps, mounted via `app.route()` in index.ts
- API routes use `createRoute()` + `app.openapi()` for automatic validation and spec generation
- Browser-facing routes (auth, dashboard) use plain `.get()` / `.post()` — hidden from the OpenAPI spec
- Zod schemas live in `src/schemas.ts`; use `.openapi('Name')` to register as named components
- Proxy/auth-guard handlers that return raw `Response` objects use `as any` escape — inherent to the proxy pattern
- Access bindings via `c.env`, use `c.html()`, `c.json()`, `c.redirect()` for responses
- Return `null` on failure, don't throw
- Type assertions for JSON: `await response.json() as { data: T[] }`
- `tsconfig.json` has `strict: true`
- Each file exports only what other files need
- Types live in `src/types.ts`; import with `import type` where possible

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

- **`vertex:` — Google Vertex AI. Currently DISABLED** (`VERTEX_ENABLED: "false"`
  in `wrangler.jsonc`). We could not obtain Google's Abuse Monitoring opt-out, so
  we cannot promise ZDR parity with OpenRouter (issue #36). The routing block
  (`routes/proxy.ts`) and GCP JWT minting (`utils/gcp.ts`) remain in place; flip
  the flag to `"true"` to re-enable. Note the GCP service-account secrets must be
  set for it to function.
- **`bedrock:` — Amazon Bedrock (`bedrock-mantle`). Implemented, currently
  DISABLED** (`BEDROCK_ENABLED: "false"` in `wrangler.jsonc`). mantle speaks
  OpenAI Chat Completions and `/models` with a **static bearer token** (no
  SigV4, no JWT minting), so the routing block (`routes/proxy.ts`) is a thin
  prefix-strip + `forwardJson`, much simpler than Vertex's JWT block.
  - **Why paused (2026-07-29, issue #25 follow-up):** mantle's catalog is
    mostly open-weight but not mechanically so. Closed frontier models
    (claude-haiku-4-5, gpt-5.4/5.6, grok-4.3, palmyra-vision) appear in it,
    and mantle exposes **no weights-availability field** to filter on, so the
    open-weight listing policy cannot be enforced the way it is for
    OpenRouter. An earlier claim in this file that mantle "serves an
    open-weight catalog" was wrong.
  - **Retention mechanics (verified against AWS docs):** every mantle model
    carries `data_retention.allowed_modes`. Models accepting `'none'` run
    zero-retention regardless of account config; the closed gpt-5.x entries
    accept only `['default', 'provider_data_share']` and **cannot** run ZDR.
    Setting the AWS account's mantle mode to `'none'`
    (`PUT /v1/data_retention`) makes non-ZDR models report
    `status: "unavailable"` and blocks them server-side, including crafted
    slugs. `fetchBedrockModels` independently filters the listing to
    ZDR-capable models (`'none' in allowed_modes`), which fails closed if
    mantle ever drops the metadata.
  - **Re-enable checklist:** (1) enterprise-account token with UCSC BAA
    (issue #41 Track B; the POC token is a personal AWS account with **no BAA
    coverage**), and in the enterprise setup apply AWS's SCP pattern denying
    `bedrock-mantle:PutAccountDataRetention` and project writes unless the
    mode is `'none'` (condition key `bedrock-mantle:DataRetentionMode`), so
    no operator can ever flip the account to `provider_data_share`; (2) **DONE
    on the POC account 2026-07-29:** account mantle mode set to `'none'`
    (`PUT /v1/data_retention`) after granting the API-key IAM user an identity
    policy allowing `bedrock-mantle:PutAccountDataRetention` (the key ships
    without it; 403 `access_denied` until added). Verified live: gpt-5.4
    reports `status: "unavailable"`, a direct invocation is rejected (HTTP
    400), and gpt-oss-120b still serves under mode `'none'` (HTTP 200). The
    setting is account-scoped, so it must be re-applied on the enterprise
    account, where the item-(1) SCP should make it permanent. Note the mantle
    inference plane is configured separately from the bedrock-runtime control
    plane, and only the mantle plane matters to us; (3) resolve the weights-listing question: the ZDR
    filter still admits closed-weight ZDR-capable models (claude-haiku,
    grok), so re-enabling needs either a mantle weights predicate or an
    accepted maintained list; (4) complete the documentation gate listed beside
    `BEDROCK_ENABLED` in `wrangler.jsonc`: add AWS to `PRIVACY.md` and
    update the status, account-coverage, and data-flow claims in the named
    security, dependency, FERPA, retention, and landing-page documents.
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

## BayLeaf Sealed (`/sealed/*`, issue #55)

**Status: V3 and legacy relays enabled in production.** See
[qualification](evidence/2026-12-22-sealed-v3.md) for the Python streamed
request and remaining client checks. Migrate pinned clients before January 16,
2027. Use explicit EHBP and both attestation fetchers at the same `/sealed`
mount. The client verifies each document. Never enable direct SDK defaults
or retry a failed request through standard inference. With
`ALLOWANCES_ENABLED` `"true"`, keyed Sealed shares the account's dollar meters
with standard inference (see the cost accounting section), and Campus Pass
Sealed shares its network address's meters (see "Campus Pass meters" below).
With the flag off, the legacy request counts apply: `SEALED_RPD_LIMIT` (500)
Sealed requests per day per keyed user, and Campus Pass's shared
`CAMPUS_RPD_LIMIT` (100) inference requests per day per IP bucket, including
Sealed. Tinfoil credentials have no provider-side lifetime token cap.

History of the legacy count: the keyed limit was raised from 100 to 500 on
2026-09-29 after a representative GLM-5.3 agentic task used 91 requests and cost
$1.88. At that observed average, 500 requests would cost about $10.33, not the
standard lane's then $5 daily budget. This was deliberate agentic-task headroom,
not dollar-denominated enforcement.

**Testing the lane requires keyed auth off-campus.** `scripts/harness-sealed.py`
honours `SEALED_AUTH`, defaulting to `campus`. Campus Pass only resolves from a
campus IP, so verifying a deployed instance from elsewhere needs a
`sk-bayleaf-` token: `SEALED_BASE=https://api.bayleaf.dev/sealed
SEALED_AUTH=sk-bayleaf-... ./scripts/harness-sealed.py`. Use the operator's own
key; do not seed a synthetic `user_keys` row or borrow the probe key. Prefer
keyed auth anyway, since Campus Pass shares an env-held pool key and so skips
the per-user credential path. An existing key still exercises only the stored
credential, not first-use minting, compare-and-swap, or healing. Note that testing
against prod also removes the local-HTTPS cert dance, because the Tinfoil SDK's
https requirement is satisfied natively.

**One observation worth not re-debugging:** immediately after `wrangler deploy`,
Cloudflare serves old and new versions concurrently for tens of seconds, so
`/sealed/*` probes flap between the old behaviour and the new one. A single
surprising status right after a deploy is almost certainly propagation, not a
bug. Confirm with repeated probes before investigating.

Sealed is deliberately **not** an `ALT_BACKENDS` row. It has no `<prefix>:` model
routing and it never forwards plaintext, so it shares no code with
`routes/proxy.ts`. The plaintext proxy parses JSON for schema validation,
attribution, model routing, metering, and replayable credential healing;
`sealed.ts` must never parse the body. These opposite obligations are why Sealed
is a separate route and **must never become a mode flag on the plaintext proxy**.

```
GET      /sealed/health        Kill-switch state + upstream reachability
GET|POST /sealed/attestation   Legacy bundle (both verbs during transition)
GET      /sealed/router-attestation                 V3 router selection and document
GET      /sealed/.well-known/tinfoil-attestation    V3 enclave document
GET      /sealed/models        Tinfoil catalog with bare model IDs
GET      /sealed/catalog       Curated Sealed chat models and prices for self-configured clients (wellknown.ts)
POST     /sealed/v1/*          EHBP ciphertext relay. POST only. Includes decisions (DECISIONS.md).
```

### Invariants. Do not relax these without reading why they exist.

1. `SEALED_ENABLED` must equal `"true"`; anything else 503s the whole lane,
   `/sealed/health` included.
2. **`/sealed/v1/*` is POST-only, as defense in depth.** Older EHBP text let a
   bodyless request carry a key and get an encrypted reply that a relay could
   hijack; current EHBP (§5.1, §5.2, §7.4) answers bodyless requests in
   plaintext with no key, so a GET here would just be a plaintext enclave
   reply on a lane that promises none. The catalog lives at `/sealed/models`.
   Note the stronger adversary: BayLeaf holds every user's `tk_` and can
   originate its own EHBP sessions, so key substitution was never its best
   attack. Confidentiality against that adversary rests on EHBP plus upstream
   statelessness per credential; see the comment block in `sealed.ts`, the
   ProVerif model in `fv/ehbp-proverif/`, and issue #182.
3. Require `Ehbp-Encapsulated-Key` and validate only documented formats
   (`EhbpEncapsulatedKeySchema`): 64 hex digits for X25519 or 2240 for
   hybrid encapsulation. The response nonce stays 64 hex digits.
   Header shape alone cannot establish successful client verification.
4. `X-Tinfoil-Enclave-Url` is **untrusted input**, allowlisted to `https` +
   `*.tinfoil.sh`. Without it, our credential-substituting relay is an open
   proxy. The upstream path comes from *our* routing, never from the header.
5. Client-supplied `tk_`/`admin_` credentials are rejected (403); the caller's
   BayLeaf credential is stripped and the server-side key substituted. Headers
   are built by **allowlist**, not copy-and-delete, so nothing leaks by
   forgetting to strip it.
6. The body is never parsed, cloned, buffered, schema-validated, or logged. No
   `c.req.json()`, `.text()`, `.arrayBuffer()`, or `.clone()` on this route.
7. A 2xx upstream response must carry a valid `Ehbp-Response-Nonce` or we return
   502. That header is the fail-closed signal that the reply came back encrypted.
8. No fallback to `/v1/*`, ever. Every failure is an error, never a downgrade.
9. V3 attestation GETs carry no credentials or inference bodies. Forward
   the challenge and optional exclusions to the fixed ATC router endpoint;
   for enclave refresh validate the host and forward only the challenge
   to its fixed well-known path. Reject redirects, avoid caching, preserve
   `Tinfoil-Router-Host` and expose it to browsers. Allow SDK headers on
   preflight. See [Tinfoil's proxy contract](https://docs.tinfoil.sh/guides/proxy-server.md).

### Three Workers-specific gotchas, all found the hard way

- **`redirect: 'error'` does not exist in Workers** ("won't be implemented since
  it does not make sense at the edge"), which is what Tinfoil's Go reference
  proxy uses. The no-redirect invariant needs *both* halves of the `NO_REDIRECT`
  idiom: ask for `manual`, then explicitly treat 3xx as failure. Dropping either
  half silently reopens the hole.
- **`Content-Encoding: identity` is load-bearing.** Workers/the CF edge will gzip
  a compressible-looking `Content-Type` when `Accept-Encoding` permits. That
  corrupts EHBP, because a client's EHBP transport parses length-prefixed frames
  *below* its HTTP library's content-decoding layer, so it receives gzip bytes
  and fails. An ordinary buffered client would have decompressed transparently
  and shown nothing wrong, which makes this a nasty one to diagnose. Compressing
  ciphertext is pointless anyway.
- **Streaming usage accounting is unavailable *in the Worker*.** Tinfoil sends usage
  for streamed responses as an HTTP trailer; the Workers `fetch()` API has no
  trailer accessor, and the trailer is dropped rather than passed through to the
  client. Non-streaming reports in a header and works. This constrains
  *in-flight* accounting only — see the cost accounting section, because the
  authoritative numbers are available out-of-band and do include streaming.

### Cost accounting: reconciliation, not request counting

With `ALLOWANCES_ENABLED` `"true"`, Sealed spend is enforced in dollars by
BayLeaf's own meters (issue #194). Keyed requests settle from the user's
Tinfoil key billing counter; Campus Pass Sealed shares one key, so each request
is charged `cost_usd` from the usage header, or a cautious estimate by size or
duration when a successful response shows none. The
measurements and the reconciliation design further down (2026-07-29 to
2026-10-22) are the historical investigation that led there; keep them as
evidence, not as instructions. With the flag off, Sealed is still limited by
request count (`SEALED_RPD_LIMIT`, Campus Pass `CAMPUS_RPD_LIMIT`).

**Issue #194, part 2 (`ALLOWANCES_ENABLED`, on in production since 2026-12-12):** keyed Sealed requests are
admitted against the account's 5-hour session, weekly and concurrency meters
(`src/allowances.ts`), shared with standard inference. Each request is settled
by counter change: about 4 s after the ciphertext response ends or is
cancelled, the Worker reads the user's key with
`POST /api/billing/usage/key?time=all` (admin key, this one key only), converts
dollars to integer nanodollars (`Math.round(cost * 1e9)`) and debits the change
since the stored reading. The first admission on a key baselines it, and is
refused with 503 if the baseline cannot be read or stored. The body is
piped through unread; admission needs only the caller and the key. Deleting a
Tinfoil key erases its spend from every billing view, so `provision.ts` settles a
key immediately before a heal deletes it (bounded, never blocking the delete).
Spend posting after that read, or on a key Tinfoil invalidated first, is lost,
with no dollar bound: the concurrency limit caps requests in flight, but a slot
frees when a body ends, before its charge posts, so several finished requests
can still be unposted when the key is deleted. Account retirement does not settle: its
outbox is identity-free and the account is gone. Evidence:
`evidence/2026-12-11-tinfoil-billing-settlement.md`. The weekly-reset,
admit-then-settle shape supersedes the daily-controller analysis in
[`SEALED-SPEND-LIMITS.md`](SEALED-SPEND-LIMITS.md) (issue #82) for keyed
accounts; Campus Pass Sealed moved in part 3 (below). With the flag off, the 2026-10-05
deferral (`SEALED-SPEND-LIMITS.md`, and item 2 of the enablement record below)
still describes production. Settlement now runs on the
inference Worker, departing from the "separate Worker" suggestion below: the
request path already held `TINFOIL_ADMIN_KEY` for minting, and the billing read
names one key and never enumerates.

The dashboard now reads the existing user's key with `POST /api/billing/usage/key`
for explicit UTC day-to-date and calendar-month-to-date ranges. It displays
spending and today's total tokens (including streaming) separately from the
allowance: with the flag on, the "Your Inference Allowance" card's meters, and
the Sealed card drops its D1 request stats; with it off, the D1 daily request
allowance. These are read-only, uncached metadata lookups, not spend
enforcement or a reconciler. No key is minted/healed for billing; unavailable
readings are never shown as zero. `npm run test:sealed-dashboard` covers the
provider helper and synthetic rendering; append `-- --serve` for a local preview.

Measured 2026-07-29. The relay's in-flight visibility is poor, but the
out-of-band accounting is excellent, so **spend enforcement should be
dollar-denominated, not request-count based**.

What the Worker sees at request time:

- Non-streaming: `X-Tinfoil-Usage-Metrics: prompt=,completion=,total=,model=`.
  Note `model=` is present *even though EHBP encrypted `model` in the request
  body*, so the relay learns which model ran without decrypting anything.
- Streaming: nothing at all (see the trailer gotcha above).
- As measured 2026-07-29, neither carried dollars. Re-observed 2026-10-22: the
  non-streaming header now also includes `cost_usd=` and cached/uncached prompt
  token counts (see `DECISIONS.md`). It is telemetry only; allowances settle
  from the billing counter.

What is available out-of-band, and this is the useful part:

```
GET /api/billing/usage?time=<window>     # org admin key
```

One call returns org-wide spend broken down **per key, then per model**, with
`cost` in dollars. Windows: `5m, 15m, 30m, 1h, 24h, today, 7d, 30d, 60d, 90d,
180d, 365d, 3mo, 6mo, 12mo, all`. Measured properties:

- **Includes streaming.** Verified: a streamed request moved `tokens_used` by
  exactly its reported total (3587 -> 3849) and `requests` 24 -> 25.
- **Reconciles fast.** Already correct at the first poll, 6s after the request.
  Not bisected below that.
- **`keys` is indexed by key NAME.** With per-user keys named after the user,
  this response *is* a per-user dollar table with no local join. This is a
  concrete payoff of the decision to allow the email in the key name.
- `POST /api/billing/usage/key?time=<window>` with `{"key":"tk_..."}` gives the
  same for a single key, if per-user granularity is ever needed on demand.

**Tinfoil is the system of record for Sealed spend** (what a key cost), as
OpenRouter is for the proxy lane; with the flag on, BayLeaf's meters are the
system of record for the *allowance* (how much more may be spent). The
historical proposal was to cache a recent *reading* in D1 for the fast path;
that was never built. Issue #194 instead keeps one settlement cursor per key in
the account's Durable Object, and is the explicit revision of the earlier
no-local-limit rule that a BayLeaf-managed allowance required.

**Do not also debit from the response header.** Two accounting paths that can
disagree is the failure this file already warns about for spend limits. Use
reconciliation as the accountant and treat the usage header as telemetry (it is
the only place model popularity is observable without decrypting). The one
exception is Campus Pass, whose shared key makes reconciliation unattributable:
there the header is the only accountant, never alongside a counter.

### Campus Pass meters (issue #194, part 3)

With `ALLOWANCES_ENABLED` on, Campus Pass draws on the same session/weekly/
concurrency meters as accounts, one per network address (`bucketKey`) per
campus week, limited by `CAMPUS_SESSION_USD`/`CAMPUS_WEEKLY_USD` (default: the
account values) and `INFERENCE_CONCURRENCY`. The meter's name is
`HMAC(HMAC(CAMPUS_ALLOWANCE_SECRET, week id), bucketKey(ip))`: no raw address is
stored, weeks are unlinkable without the secret, and each week's object deletes
itself (DO alarm) an hour after the week ends. Enabled without the secret, the
binding or valid limits, Campus Pass inference fails closed (503). No resets.
Costs are per request, because the pool key's counter cannot attribute:

- OpenRouter: `usage.cost` read as the response passes (`costTap` in
  `allowances.ts`): a streaming JSON tokenizer accepts only the root paths
  `usage.cost`/`response.usage.cost` and `id`/`response.id`, so echoed caller
  JSON (decision probabilities, Responses schemas) cannot forge a cost; every
  chunk is forwarded first, and no text is buffered, stored or logged. A
  request is charged only to the week and session it was admitted in (exact,
  unlike keyed reads, because the cost is the request's own). A session open
  at Monday 00:00 Pacific resets early: the new week's meter is a new object,
  which starts empty with no session.
  A stream cut before its final chunk is priced by `GET /generation` with the
  pool key; still unknown, a successful response is charged the cautious
  estimate below (a failed one nothing).
- Sealed: `cost_usd` from `X-Tinfoil-Usage-Metrics`, never the body. A stream
  (usage in a dropped trailer) or an unpriced response is charged the cautious
  estimate and counted in the week's `estimated_usd`.
- The cautious estimate (`estimateCost` in `allowances.ts`) is the larger of
  request plus response bytes times `CAMPUS_ESTIMATE_USD_PER_MB` (default $1.50)
  and minutes from sending to the body's end times
  `CAMPUS_ESTIMATE_USD_PER_MINUTE` (default $0.03), both derived from the
  costliest model either lane offers, at least $0.02 (the old flat charge) and
  at most `CAMPUS_ESTIMATE_MAX_USD` (default $5, about that model's costliest
  single request) per request. It applies to a provider HTTP 2xx whose cost is
  unknown, even when BayLeaf then refuses to relay it. It is a heuristic, not a
  bound on provider spend: hidden or post-cancellation work shows only as
  duration. The per-MB rate overstates streamed events and base64 media by an
  order of magnitude or more; the cap bounds that. Request
  bytes are the forwarded JSON for OpenRouter; for Sealed, the declared
  `Content-Length` (body untouched) or, for a chunked upload, a byte count taken
  as the relay's fetch pulls each chunk through `countedRequestBody`, which
  never reads ahead, parses or keeps one. Response bytes are counted as they
  pass, never parsed. A request with no response at all is charged nothing.
  Invalid rates fail closed (503) on both lanes and `/campus-pass` reports no meters. These are not the
  session or weekly knobs, which stay uncalibrated.
- The usage header is relayed unchanged to every caller, Campus Pass included
  (cached/uncached prompt tokens, `cost_usd`). A 2026-12 strip of the cache
  counts on Campus Pass (`fv/evidence/2026-11-29-tinfoil-state-audit.md`,
  recommendation 3) was reversed: relay true costs and cache counts unchanged,
  and document the shared pool key and prompt cache instead of making the
  system less legible.

`vertex:`/`bedrock:` report no per-request cost, so their Campus Pass traffic
stays on `CAMPUS_RPD_LIMIT`. The POST `/v1/*` catch-all now counts Campus Pass
in either mode (it used to skip it). `/campus-pass` and `/v1/auth/key`
(`bayleaf.campus`) add `meters` and `estimated_usd` beside the unchanged
counter fields.

### Allowance resets (issue #194, part 4)

Operators, or their agents, grant expiring resets with `scripts/grant-resets.mjs`
(`--email` or `--roster`, `--expires-in` or `--expires-at`, `--count`, required
`--by`, operator-only `--reason`; dry run unless `--apply`). Emails without an
account may be granted (rosters before term). Migration `0025` adds
`quota_resets`; apply it before deploying, because retirement also writes the new
outbox column. Only the person redeems one, from the dashboard card
(`templates/resets.tsx`) through session-only `POST /dashboard/resets/redeem`
(`routes/resets.ts`): any `Authorization` header is refused, so API keys,
sandbox credentials and app tokens can never spend a reset, and writes need the
exact Origin plus `X-BayLeaf-Action: allowance-reset`. Redemption claims the
soonest-expiring active D1 row in one conditional UPDATE (refused for 30 s after
another claim by the same person, so two tabs cannot spend two), then the account's
`AccountAllowance` empties both meters (`reset` op; leases and cursors kept). The
object refuses when both meters are already $0, and the claim is undone then or
when the object is unavailable. `/usage` adds `resets: { available, next_expiry }`
(app tokens with `usage.read` see it); the dashboard shows counts and dates. Never
return `reason` or `granted_by` to the person. The 08:17 UTC cron marks expired
rows first and independently of the other daily cleanups; reads also check
`expires_at`. The same sweep deletes expired, unredeemed resets of emails with no
`users` row once they expired more than 30 days ago. Account retirement deletes the rows and erases the meter object
through the identity-free outbox (`allowance_object`, see `RETENTION.md`). A
reset keeps the week and closes the session, so a request admitted before
redemption whose cost is read afterwards lands on the emptied week, never a new
session (subject to "Keyed costs are not exactly attributed to windows" above).

**What a rate limit is still for.** In a polling-based design, enforcement lags
accounting. Exposure includes requests admitted during that lag and requests
still in flight. Concurrency and rate guardrails could constrain this exposure
and deter abuse; they are not implemented as a dollar controller, and a dollar
bound also requires a defensible worst-case request cost. Request count is not
the cost model.

**Suggested split.** Put the reconciler in a **separate Worker** with its own
`TINFOIL_ADMIN_KEY` binding, sharing D1. The inference Worker then holds only
per-user `tk_` values read from D1 and literally cannot mint, enumerate, or read
billing. Cloudflare secrets are per-Worker, so a cron handler in the *same*
Worker does not achieve this — it would leave admin authority reachable from the
request path.

Established 2026-12-11 (`evidence/2026-12-11-tinfoil-billing-settlement.md`):
a deleted key vanishes from every billing view, org totals included, and a cost
appears 0.3–3 s after the response ends, streaming or not. Not yet established:
Admin API rate limits, and billing delay under load or for long generations.

### Enablement record

The lane is live. Two of the four original gate items were satisfied, and two
were deliberately dropped or deferred. The reasoning matters more than the
checkbox, so it is recorded rather than deleted.

1. **Per-user Tinfoil keys: DONE (migration `0005`).** One Tinfoil key per user
   email, minted on **first use of the lane** and stored in `tinfoil_key`, so
   usage is attributable per user and BayLeaf can meter each user (a per-user
   RPD limit, or with `ALLOWANCES_ENABLED` on, settlement by that key's
   billing counter).
   Campus Pass has no email and so shares `CAMPUS_SEALED_KEY`,
   mirroring `CAMPUS_POOL_KEY`; pool credentials live in env and are therefore
   not healable from the request path.

   Two decisions worth not re-litigating. **The email may appear in the Tinfoil
   key name** (2026-07-29): the line being defended is that *data* is opaque to
   the provider, not that identity or metadata is. If that ever changes, apply
   the same policy to OpenRouter in the same pass rather than treating the lanes
   differently. And **the admin credential is accepted on the inference path**
   (2026-07-29), reversing an earlier "mint at provisioning time only" stance:
   minting at token issuance would let a Tinfoil outage block signup and would
   issue Sealed credentials to users who never touch the lane. The mitigation is
   that `tinfoil.ts` exports no key-enumeration function, so a compromised
   request path can mint and delete but not read other users' credentials.
   Note this makes `TINFOIL_ADMIN_KEY` more dangerous than
   `OPENROUTER_PROVISIONING_KEY`: Tinfoil re-reveals secrets on read, so a leak
   of the admin key exposes every user's inference credential.
2. **Dollar-denominated spend enforcement: DEFERRED (2026-10-05); built behind
   `ALLOWANCES_ENABLED` by issue #194** (keyed accounts in part 2, Campus Pass
   in part 3), which supersedes the analysis below while the flag is on. See
   `SEALED-SPEND-LIMITS.md` and issue #82. The 2026-10-05 reasoning: a daily
   controller would need durable policy, accounting lineage, rollover/recovery
   coordination, and verified provider semantics. With the flag off the lane
   still uses `SEALED_RPD_LIMIT` alone, so exposure is constrained by request
   count rather than by a dollar budget. With it on, `INFERENCE_CONCURRENCY`
   caps requests in flight, but, as predicted, does not by itself establish a
   dollar overshoot bound: a meter can end over its limit by what admitted
   requests cost.
3. **`/sealed/policy`: DROPPED as a prerequisite.** The original plan was to
   publish the C1–C6 rubric plus a pinned enclave measurement allowlist. The
   reason it was dropped is that a BayLeaf-served trust policy is circular: the
   guarantee is carried entirely by the client, and Tinfoil's verifier already
   checks SEV-SNP hardware, Sigstore source provenance against a pinned config
   repo, runtime measurement, and HPKE key binding. The legacy client refused
   the five tested bundle mutations. That evidence predates V3. A client
   that skips verification gets none of the guarantee
   no matter what we publish. Pinning is a client-side obligation we can neither
   enforce nor usefully substitute for. Revisit only when there is a mechanical
   consumer of an accepted-measurement policy; issue #62 is the first plausible
   one.
4. **Tinfoil subprocessor disclosure: DONE and live.** `PRIVACY.md`
   identifies the content and metadata boundaries, and the GitHub Pages revision
   is published at `https://github.com/bayleaf-ucsc/bayleaf/blob/main/PRIVACY.md`.

## Routes

### Documentation ownership

When adding, materially changing, enabling, or retiring an API capability, run
`.agents/skills/bayleaf-ops-router/playbooks/bayleaf-powered-agent-capabilities.md`
(relative to the repo root). It coordinates explicit exposure decisions across
hosted OpenCode Web, Chat, desktop agent skills and `llms.txt`; HTTP
documentation alone does not make a capability discoverable to configured agents.

`/llms.txt` owns broad agent orientation, access choices, client setup and workflows
(including direct external GWS/Canvas integrations). It must meaningfully cover
the HTTP API, but link to code-owned contracts rather than duplicate exhaustive
field/endpoint tables. `/docs/openapi.json` owns exact HTTP contracts through route
definitions and `schemas.ts`. `apiReference.ts` supplies the shared overview;
the Grants protocol narrative lives beside its handlers. `/docs` renders that same
spec through the original plain Scalar shell, not a second prose
contract. Derive deployment facts from bindings/helpers and share package pins.
Repository guides own rationale, operational history and substantial examples.
`npm run test:docs` checks schemas, security alternatives, reciprocal navigation,
heading links and alternate deployment settings without live traffic.

### Campus Pass browser availability

`GET /campus-pass` (`routes/campusPass.ts`) is unauthenticated, read-only, and
OpenAPI-documented. It separates trusted campus-network membership from service
configuration and returns the caller's approximate per-network daily `quota`
(the legacy request counter; with dollar allowances on it no longer limits
standard or Sealed inference, and the address's `meters` and `estimated_usd`
decide `quota_exhausted`/`quota_unknown` instead) plus
standard OpenRouter availability. Shared credit combines pool-key budget layers
(`/key`) with account credit (`/credits`, existing management credential); only
reduced status metadata is cached for 15 seconds per isolate. Never expose
provider payloads, shared dollar amounts, credentials, or the caller's IP (the
address's own meters are the exception). Responses are
`no-store`; provider/KV failures are unknown, not exhausted. No provisioning,
healing, inference, or counter writes. The assessment does not cover Sealed or
model-specific readiness. `npm run test:campus-pass` covers synthetic full-app
HTTP behavior; `examples/campus-pass.html` exercises real cross-origin JS.

### Daily sandbox inactivity reaper

`src/sandboxReaper.ts` owns the 30-day inactivity sweep at 08:17 UTC, distinct
from hourly preview/grant cleanup. Production deletion is enabled and requires
`SANDBOX_REAPER_MODE=delete` and `DAYTONA_V2_REAPER_DELETE=true`.
Read `RETENTION.md`
before enabling it or performing initial overdue cleanup. Uses only Daytona
control-plane metadata, exact deployment-label ownership, complete paginated
discovery, fresh activity/state checks, and verified deletion before clearing
cached IDs. Never wake compute or renew activity during cleanup.
Deployed 2026-10-27 Pacific (Worker `07a68672-382c-4cff-9e3d-9f55f12794f2`): the exact configured-deployment
owner `probe@bayleaf.dev` is exempt from this sandbox inactivity sweep so an
existence monitor can remain passive indefinitely. No general exemption label,
keepalive, account-retention change, or automatic recreation is introduced.
The separate active wake canary uses operator-only `POST /sandbox/probe/{pause,wake}`
with the existing dedicated ordinary key. It verifies exact owner, requires the
previously observed fixture ID and a standby state before waking, and never
creates a machine. The probe pins the final pause to the same fixture. This
internal operation is outside the public OpenAPI surface. See
[`../chat/probe/README.md`](../chat/probe/README.md) for rollout state.
`npm run test:sandbox-reaper` is credential-free; production dry-run found six
candidates among eight machines on 2026-10-06. Observability remains disabled;
there is no new monitoring store or alert integration.

### Computer-use owner methods (v1, deployed 2026-10-24)

`routes/computer.ts` mounts `/sandbox/computer/*`, with exact contracts in
`schemas.ts`. Read `COMPUTER-USE.md` for design, exposure decisions and qualification.
These methods never create/start/wake compute or start Desktop. `computerUse.ts`
owns Toolbox forwarding, generation handles and the no-op floor-control seam.
The sole non-`/computeruse/*` Toolbox operation is a constant read-only process
probe of boot ID, Xfce session PID and process starttime, at session open and in
parallel with each screenshot. Never interpolate caller input into that command.
Screenshot bodies stream through without caching/logging; local error handlers
must keep content-bearing exceptions away from the generic Worker logger.
Run `npm run test:computer` and `npm run test:docs`. No adapter parity is claimed.

### Browser sandbox lifecycle (issue #81)

**Hosted OpenChamber retired in the 2026-11-28 revision (deployed 2026-11-28: API `74b94721`, Sandboxes `d3711627`, plugin `d4f8ae0`):**
OpenCode Web (`opencode-web`) is the sole managed agent interface; desktop
OpenChamber remains the recommended desktop app. `SERVICE_DEFS.openchamber`
(slot `__browser`, port 3100) and its installer adapter are removed; legacy
`__browser` slot links fail closed. The ordinary-key `GET /sandbox/browser/status`
and `POST /sandbox/browser/{start,restart,stop}` routes are gone; only browser-session
`POST /sandbox/browser/access/{revoke,rotate}` remain for the API dashboard. Public
previews are no longer framable by a hosted OpenChamber origin. Existing files and
histories under `~/.local/share/bayleaf/browser` are preserved; running processes
end at the next sleep; no sandbox is woken. See `SANDBOX-BROWSER.md`.

**Desktop deployed 2026-10-24:** `SERVICE_DEFS.desktop` uses
`driver: 'computeruse'`: Toolbox `/computeruse/start|status|stop` instead of the
installer, never sandbox creation, a fixed private `__desktop` slot (x11vnc has
no password) and a registry-fixed noVNC landing path that the gateway's login
callback also uses. Stop revokes first and never wakes a paused machine.
Read `DESKTOP.md` first.

**CollabMD retired 2026-11-04 Pacific; deployed:** all remaining managed apps
use private owner-authenticated gateways. Existing user documents and collaboration
sidecars are not deleted. `COLLABMD.md` preserves historical deployment evidence.
Generic public/private preview API capability remains unchanged. Owner-authorized
Stop app still revokes access before cleanup, never wakes sleeping compute, reports
partial cleanup honestly and does not promise to terminate detached jobs.

**Issue #90 local revision (rollout pending):** read `SANDBOX-CREDENTIALS.md`.
Migration 0015 separates sandbox verifier metadata and account-generation sessions
from ordinary-key validity. `sandboxCredentials.ts` owns custody/lifecycle; provider
mint/heal remains in `provision.ts`. Managed gateway `owner_key_hash` now contains
the sandbox credential ID. Do not restore ordinary-key checks in these paths.

Deployed and enabled on 2026-10-03 (`BROWSER_SANDBOX_ENABLED=true`); see
`SANDBOX-BROWSER.md` for the contract and rollout gates. The dedicated `sandbox/`
dashboard owns managed-service controls; the API dashboard retains low-level
machine controls. `src/sandboxBrowser.ts` exports an owner-scoped Durable
Object, `routes/sandboxBrowser.ts` exposes session-only access revoke/rotate, and
`scripts/browser-setup.py` is the embedded versioned Linux installer. Migration
0013 binds managed preview generations to the current owner's key fingerprint.
No personalized hostname or second workspace is created.

The dashboard move was deployed on 2026-10-08 after coordinated migration and rollout.
`SandboxManagement` (`src/serviceSessions.ts`) is a named private Worker RPC
entrypoint for the Sandboxes frontend. Migration 0014 stores hashed, revocable
24-hour sessions and short-lived two-host login transactions. The existing API
OIDC authority remains canonical; never broaden cookies or mount the RPC as an
unprotected HTTP route. Successful explicit login wakes/pokes existing compute
through the controller's queue without creating a machine or installing apps.
All GET/status reads stay passive. See `sandbox/README.md` and `RETENTION.md`.

`sandbox-plugin/` is a Git submodule of `bayleaf-ucsc/opencode-sandbox` and owns
the plugin and its canonical `skills/`. `scripts/build-sandbox-plugin.py` derives
the remote-config Git pin from its clean checkout. Push plugin changes before
deploying the Worker; the main repo's submodule update can remain uncommitted
during production evaluation. The build refuses a checkout behind or diverged
from the recorded pointer (run `git submodule update` after pulling). Skills register directly from the installed V2
package. See `sandbox-plugin/README.md`.
`/usage` is personal-key, read-only budget
inspection: no provisioning/healing, inference calls, or counter mutation. With
`ALLOWANCES_ENABLED` on it also returns `meters` (the account's `session` and
`weekly` dollar meters, shared by standard and Sealed: `used`, `limit`,
`status`, `resets_at`; null when unreadable) and `resets` (`available`,
`next_expiry`), and marks the `sealed` request budget `enforced: false`.
Inspection never opens a session, takes a lease or moves a cursor, and a key or
app token can read `resets` but never redeem one.

GET status must never call Toolbox, start compute, refresh activity, or install
anything. Setup alarms have a bounded deadline; owner-edited breadcrumbs are
diagnostics, never authorization. The controller never stops the shared machine
at browser expiry. Do not use the legacy `ensureSandbox` lookup-failure behavior
as a creation decision. Python source imports require the `.py` text loader in
both Wrangler and esbuild harnesses. `npm run test:sandbox-browser` runs the
installer failure tests and synthetic workerd/D1/DO lifecycle checks.

Deployed 2026-10-06: browser links last up to 24 hours without
continue/stop actions or a work-session extension ritual. Link expiry does not
kill local applications. Installer layout v2 replaces the prior expiry-killing
supervisor on the next deliberate setup, not by waking users' machines.
`createV2Sandbox` in `daytonaV2.ts` gives both creation paths 1 reserved vCPU
(burst to 2), 2 GiB RAM, a 10 GiB disk cap, and a one-hour idle pause.
The daily reaper owns inactivity retention. Existing machines are not resized.
Sleeping-link owner resume is deferred to issue #85.

### Temporary inference tokens (issue #76)

**Scoped revision (app tokens), deployed 2026-11-10** (Worker `1a104f1d-2541-4dd5-aebf-0f11da29229f`, evidence in `GRANTS.md`): grants carry scopes
(`GRANT_SCOPES` in `src/grants.ts`): the three `inference.*` scopes bound to
models, plus `usage.read`, `identity.read` (`/whoami` reports `grant` and the
grantor's email) and `web.search`/`web.fetch` (BayLeaf's shared Tavily account, no
per-user web budget). Omitted scopes mean `inference.chat` only; NULL
`scopes_json` fails closed, so migration `0020` backfills existing rows with the
three inference scopes. Roll out as: apply `0020`, deploy, then re-run its two
backfill UPDATEs once (rows the old Worker inserted in between would fail closed). Routes opt in with `requireScope`; the global gate admits a grant only
where exactly one declared scope matches and the grant holds it, so an undeclared
route denies every app token. User-facing name is "app token"; "grant", operation IDs,
the token prefix and the dashboard anchor are unchanged. Inbox scopes
(`inboxes.messages.read`, `inboxes.messages.manage`), deployed 2026-11-10 (Worker
`6daf7666`, evidence in `GRANTS.md`), are bound to 1–16 of the grantor's own active inboxes (`inboxes_json`,
migration `0021`, apply before deploying), checked at issuance, approval and
exchange; visitors choose inboxes on the consent page, and the facade's `owner()`
checks the `{id}` binding. Sandbox-file scopes (`sandbox.files.read` for
`GET /sandbox/files/*`, `sandbox.files.write` for `PUT`) deployed
2026-11-11 (Worker `ee81bde1-12cf-4344-b4c3-541bbea6a500`): bound to `sandbox_dirs`, 1–16 app-named folders under
`/home/daytona/bayleaf-apps/` (`sandbox_dirs_json`, migration `0022`, applied), enforced by a lexical decoded-path check in `routes/sandbox.ts`
middleware (`insideSandboxDirs`). No listing, exec, status, keep-alive or delete.
Design, open questions and exclusions: `SCOPES.md`. Statements below describe the
deployed inference-only revision.

**Model-set revision deployed 2026-10-13:** migration `0016`
rebuilds grants and authorization transactions with required `models_json` and
retires the singular `model` columns. A production read-only check found both
tables empty on 2026-10-13; the migration requires that they remain empty.
New issuance accepts 1–16 backend-qualified slugs without type tags; `model`
request shorthand is separate from storage. Consent, exchange and inference check
the entire model set. `/v1/decisions` joins the inference route allowlist.
Production version `a923004f-c34b-4876-ab72-a433fe08f420` passed real Clef/Clef Flash,
Gemma 4 token inference, wrong-slot/fallback policy denial and exact grant cleanup.
Production dashboard create/revoke and explicit two-model consent with S256 PKCE
exchange passed after human login; see `DECISIONS.md` for evidence and smoke scripts.
Read `DECISIONS.md` and run `npm run test:decisions` as well as grant tests.
Decision inference reuses backend enablement, credentials and allowances: no
independent decision switch. The OpenRouter catalog query includes text and
decision outputs; weight-verdict cache keys are v2. Request-time operation checks
reject a slug in the wrong slot. **2026-11-11 deployed and production-qualified**
(`9d290e2c-00f8-4c2e-a51f-a628d5d6470b`):
`decisionMedia.ts` translates top-level embedded PNG/JPEG, PCM16 WAV and conventional
MP4 into native OpenRouter state parts for the Cloudflare Clef endpoint, pinned with
no fallback and live ZDR checks. Ordinary-key images and scoped-token audio/video
passed live checks; off-campus keyless denial passed, positive campus media remains
unverified. Read `DECISIONS.md` for conservative limits, cross-media confusion,
soundtrack restrictions and live evidence. Do not bypass the adapter using nested
media parts or broaden formats/providers without qualification. Hosted/desktop
adapters remain explicitly deferred.

Enabled in production on 2026-09-29 with a one-hour maximum, raised to 30 days on
2026-11-02 for CI secrets (see `GRANTS.md`). Read `GRANTS.md`
for the contract, rollout evidence, and browser example. Migration `0011`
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

The named-token follow-up (migration `0012`, deployed 2026-09-29) adds a public
memorable name unique among each owner's retained grants, with collision retry.
The name is bound into the signature and readable token prefix; legacy unnamed
tokens remain valid. `templates/grants.tsx` places create/copy/revoke controls in
the main dashboard, displaying recognition metadata only. Temporary credentials
remain in a JS closure until reload; no secret input or Show button. Keep “grant”
for permissions/protocol identifiers and “app token” (formerly “temporary
inference token”) for users.
`llms.txt` distinguishes ordinary keys, temporary tokens, standard inference, and Sealed.

Prefilled token links (`/grants/new?...`, deployed 2026-11-16, Worker `2bbd4680`): a
browser-only page, hidden from the spec, where a signed-in person issues a token with
link-chosen settings and copies it unseen. One parser (`linkRequest`) serves GET
render and POST issuance; no inbox scopes. See GRANTS.md.

The all-standard-backend follow-up was deployed on 2026-09-29. `standardModels.ts`
canonicalizes model IDs, checks backend eligibility and supplies `/grants/models`
for the full dropdown (prefixes preserved, disabled backends unselectable).
Temporary tokens support enabled OpenRouter, Vertex and Bedrock chat inference;
Responses remains OpenRouter-only and Sealed remains excluded. Vertex/Bedrock
per-user counters are atomic and shared by ordinary keys and temporary tokens.
No new migration or production backend enablement is part of this change.

### Transient preview gateway (issues #71 and #72)

Deployed #113 web revision: `routes/diagnostics.ts` serves owner-only snapshots at
`/diagnostics/proxies` and `/diagnostics/inboxes` on the API identity origin.
Existing browser sign-in returns directly there, not through the main dashboard's
provider-key healing. No new auth authority, inference credentials, application
probe, compute wake, lifecycle control or anonymous private-page arrival script.
Preserve Inboxes account-generation isolation; the pilot-owner setting is empty
for authenticated community access (2026-10-21). Public apex explanations and
generic preview recovery share `templates/diagnostics.ts`; new arrival switches
are enabled with explicit approval. See `PREVIEWS.md`, `inbox/DESIGN.md`,
`telemetry/browser/README.md` and `telemetry/qualification/diagnostics.md` for
production evidence. Real UCSC owner login, both diagnostic views, private-app
handoff and real signed-in non-owner denial against synthetic resources are
verified. Invalid Daytona destinations can redirect browser user agents to
external provider login; the gateway correctly blocks that with 502 in either
access mode. Do not mistake the generic error text for proof of owner-gate denial.

`PREVIEWS_ENABLED=true` for the bounded POC deployed 2026-09-17. See `PREVIEWS.md` before changing this
facet. `POST /previews/registrations` and its DELETE counterpart accept only
the single Lathe installation's `PREVIEWS_INSTALLATION_KEY` Worker Secret.
Lathe registration requires `access: public | private`; the Worker enforces the
requested policy and returns `url` and `expires_at`. The issue #86 revision
also accepts optional registration-scoped `upstream_headers` in either access mode
and acknowledges nonempty dictionaries with exact `upstream_headers_applied: true`.
Destination and headers share the existing encrypted field; see `PREVIEWS.md`
for validation, credential exclusions, rotation and rollout evidence (API/plugin
deployed 2026-10-08; Chat upgrade and live app qualification recorded separately). Since 2026-10-27 (#118, Lathe
preview-wrapper contract revision 2) the gateway forwards every non-reserved
browser header on same-origin app requests instead of an allowlist, and passes
small app error bodies unless they name the upstream; see PREVIEWS.md. Lathe supplies no slot,
so each registration is an independent lease. `POST /sandbox/expose` and
`DELETE /sandbox/expose/{slot}` accept only the caller's normal BayLeaf user key
and retain port-based replacement. No model-provided owner is accepted.

Preview-host dispatch precedes all API CORS and routes. The broker uses the
existing API browser login plus a two-host transaction proof. Migration 0007
stores encrypted upstream credentials, permanent owner-name reservations,
installation-subject mappings, and expiring login transactions. The hourly
scheduled handler removes expired registrations/flows when enabled.

`npm run test:previews` is the local workerd/D1/Durable Object security harness.
The gateway supports WebSockets with active expiry/revocation and server-set app
cookies with host/generation isolation. Ordinary workers and same-origin frames
are permitted, including service workers on fresh `{cruzid}-{access}-{nonce}` origins.
There are no stable aliases or visible ports. Migration 0009 queues retired
hostnames atomically for socket invalidation. See PREVIEWS.md for live dufs and
code-server evidence, the 1-GiB code-server OOM, and the successful 4-GiB terminal
test. Four-hour wall-clock soak and full browser-feature compatibility are not
established. Production Chat runs upstream Lathe 0.31.0 with wrapping enabled;
private and public isolated tests plus production-tool exposure smoke passed. See the
rollout record in `chat/DESIGN.md` and `PREVIEWS.md`.

### Rooms owner facade (issue #159)

Deployed and open to campus 2026-11-11 (API version `70e0ea4b`, Rooms Worker
`3a399ca6`); `ROOMS_ENABLED` is `"true"`. `routes/rooms.ts`
mounts `/rooms` (OpenAPI tag `Rooms`) and relays to the separate `bayleaf-rooms`
Worker's `RoomManagement` RPC over the `ROOMS` service binding, on the Inboxes
pattern: disabled 404 before auth, auth before Zod, 4 KiB bodies, owner identity is
`account_generation`, no inference provisioning, inert exports. Read
`../rooms/DESIGN.md` first. Ordinary keys, sandbox credentials and the account-wide
`rooms.read`/`rooms.manage` app-token scopes own rooms (`SCOPES.md`); Campus Pass
does not. The dashboard card uses session-only `/dashboard/rooms` endpoints (list,
set end 90 days ahead, delete), hidden from the spec; it never shows `rk_` secrets.
Migration `0023` adds `room_retirements`, written with identity deletion; the daily
account-retention run retries `ROOMS.retireOwner`, which works while disabled.
Docs: `/docs/rooms.md` (participant contract), the `bayleaf-rooms` desktop skill,
`llms.txt` and `apiReference.ts`. Hosted sandboxes get the plugin's skill when the
setup request carries `rooms_enabled`. Deploy order: Rooms Worker, then `0023`,
then the API. Run `npm run test:rooms` and `npm run test:docs`.

### HF artifact gateway (issue #121)

Deployed 2026-11-01. `routes/hf.ts` serves approved Hugging Face model artifacts
keylessly and read-only under `/hf`, Hub-shaped for Transformers.js. It mirrors
ahead of time, never proxies: the hourly cron (`hfMirror.ts`) copies approved
blobs into R2 (`HF_ARTIFACTS`) keyed by SHA-256, and downloads never contact
Hugging Face. `HF_TOKEN` is read-only and sent only to `huggingface.co`, never on
a download path. R2 holds only public artifacts, never request content.
`HF_GATEWAY_ENABLED` is the kill switch. Read `HF-GATEWAY.md` before changing
this facet; run `npm run test:hf` and `npm run test:docs`.

```
/                       Landing       /login         OIDC start      /callback   OIDC callback
/logout                 Clear         /dashboard     User UI         /key        POST|DELETE
/v1/responses           Responses API proxy (caller instructions forwarded unchanged)
/v1/chat/completions    Chat completions proxy (caller messages forwarded unchanged)
/v1/*                   General OpenRouter proxy (models, auth/key, etc.)
/sandbox                GET: sandbox status (keyed only, no side effects)
/sandbox/exec           POST: bash execution (keyed only, persistent)
/sandbox/poke           POST: refresh inactivity timer / wake sandbox (keyed only)
/sandbox/files/*        GET: download file, PUT: upload file (keyed; app tokens only in bound folders)
/sandbox                DELETE: destroy user's sandbox (keyed or session)
/web/search              POST: web search (Tavily)
/web/fetch               POST: fetch page content from one or more URLs (Tavily Extract)
/sealed/health          GET: Sealed kill-switch state + upstream reachability (issue #55)
/sealed/attestation     GET|POST: legacy Tinfoil attestation bundle
/sealed/router-attestation              GET: V3 candidate router and document
/sealed/.well-known/tinfoil-attestation GET: V3 enclave document
/sealed/models          GET: Sealed Tinfoil catalog with bare model IDs
/sealed/v1/*            POST: EHBP ciphertext relay. POST only, no plaintext fallback
/.well-known/opencode                 GET: OpenCode discovery for standard BayLeaf
/.well-known/opencode/config          GET: Authenticated standard OpenCode config
/sandbox/.well-known/opencode         GET: Sandbox V2 discovery
/sandbox/.well-known/opencode/config  GET: Owner-key sandbox V2 config
/sealed/.well-known/opencode          GET: tombstone manifest; the Sealed login is retired (it let BayLeaf change Sealed's encryption setup)
/sealed/.well-known/opencode/config   GET: empty config, overwriting stale logins' cached config (an error would not)
/sealed/retired                       GET: 410 notice; the tombstone's login command fails on it
/sealed/catalog                       GET: curated Sealed models and prices (public, not a provider definition)
/recommended-model      Current recommended model slug + display name (JSON, unauthenticated)
/campus-pass            Read-only keyless standard inference availability for the caller
/whoami                 Caller's own account email + credential kind (null email for Campus Pass; app tokens only with identity.read)
/directory/{cruzid}     One public campus directory entry as JSON (personal key; uncached; daily cap)
/rooms                  Rooms owner facade (issue #159): limits, rooms, credentials, export; 404 unless enabled
/hf/catalog             GET: approved HF releases (keyless; issue #121)
/hf/catalog/{ns}/{repo} GET: one repository's approved releases, with per-file mirror state
/hf/{ns}/{repo}/resolve/{revision}/{path}  GET|HEAD: approved artifact bytes from R2 (Range supported)
/docs                   Interactive API docs (Scalar viewer, loads /docs/openapi.json)
/docs/openapi.json      OpenAPI 3.1 spec (auto-generated from Zod schemas)
/docs/SKILL.md          Agent skill file (public; personalized with email when authenticated)
/docs/gws-oauth-client.json  Google Workspace CLI OAuth config (authenticated or campus)
```

## Don'ts

- Don't use Node.js-specific APIs — only Web APIs and CF Workers globals
- Don't throw — return null/error responses
- Don't hand-code OpenAPI schemas — define Zod schemas in `schemas.ts` and use `createRoute()`
- Don't display API keys in plaintext (no `type="text"` inputs, no visible tokens in the page). Users may screen-share while demoing the system. Always use `type="password"` inputs and "Copy" buttons that write to the clipboard. The key value should never be visible on screen.
- Don't add body parsing, buffering, logging, or a `GET` handler to
  `/sealed/v1/*`, and don't merge it into `routes/proxy.ts`. Read the
  invariants section above first: several of those look like cleanups and are
  actually the security properties.
