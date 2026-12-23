# API source and route map

Selected entry points. Check `src/index.ts` for mounts and `/docs/openapi.json`
for the public HTTP contract. OIDC uses `.well-known` discovery (CILogon).
D1 stores key mappings and cached sandbox IDs.

## File Structure

```
src/
  index.ts              Entry point: OpenAPIHono app, cors, route mounting, .doc31() spec, error handler
  types.ts              Bindings, Session, OpenRouterKey, UserKeyRow, AppEnv (Hono generics)
  schemas.ts            Zod schemas: single source of truth for validation + OpenAPI spec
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
    auth.ts             resolveAuth(): IDENTITY only: Campus Pass or BayLeaf token. Returns no credential.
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
migrations/             Apply all in order, including 0001 user_keys and 0010 preview access policy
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

## Routes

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
