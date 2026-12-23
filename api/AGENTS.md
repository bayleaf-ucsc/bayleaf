# BayLeaf API

Follow the [repository rules](../AGENTS.md). This Hono Worker serves
`api.bayleaf.dev`. Start with `src/index.ts` for route order, `wrangler.jsonc`
for bindings and switches, and [the source and route map](API-MAP.md) for handlers,
scripts and discovery endpoints. Apply D1 migrations in order.

## Data posture: ZDR + ZOA target

Never log, cache or store inference content, including in D1 or error paths.
Keep Workers Observability disabled. Never inject identity where it will persist.
An operator sees metadata (model, token counts, timestamps) and has no standing
access to plaintext content in flight. An operator with deploy rights could add
logging. That would break this posture. Never claim hardware-attested zero
operator access like [AWS Mantle](https://aws.amazon.com/blogs/machine-learning/exploring-the-zero-operator-access-design-of-mantle/).

Keep OpenRouter **Verified ZDR Only** on account-wide. Select **All models,
Verified ZDR only**. Separately verify **Safety Retention** for Google, OpenAI,
All other models and any new groups: ZDR only, every exception off. Disable
all Data Training options, including prompt publication and discounts
([account checks](../AGENTS.md#project-overview)). Keep `forceZdr` in
`src/routes/proxy.ts`: `provider.zdr: true`, `provider.data_collection: "deny"`.
`npm run test:grants` checks those fields only. Neither they nor a public ZDR
listing establish endpoint eligibility. Test with BayLeaf's account before
recommending a model. Preserve restrictions on routing failure.

OpenRouter listings require a truthy `hugging_face_id`; inference also requires
a resolving repository. Fail closed (403). Cache only definite verdicts for
24 hours. Keep Vertex and Bedrock disabled pending [backend checks](INFERENCE.md#inference-backends).

Read [Sealed](SEALED.md) before touching `/sealed/*`. Clients verify attestation
and encrypt to the enclave. BayLeaf carries ciphertext without the decryption
key. Keep `/sealed/v1/*` POST-only and separate from `proxy.ts`. Never parse,
clone, buffer or log the body, accept plaintext or fall back to standard inference.
State the limits too: BayLeaf sees identity, timing, sizes, counts and non-streaming
usage (including model), can replay and select replies, truncate at chunk
boundaries and rewrite unsealed headers/status. Confidentiality assumes Tinfoil
exposes no readable state across requests sharing a credential (#182).

## Commands

From `api/`, see [TESTING.md](TESTING.md) for setup and live tests.

```bash
npm run dev      # Local dev
npm run deploy   # Deploy
npx tsc --noEmit # Type check
node scripts/harness-provision.mjs --live # Key lifecycle integration test (needs wrangler dev; see TESTING.md)
```

The provisioning harness requires `--live` before reading credentials or making
requests; importing it does not run it. Offline cleanup/CLI-guard checks:
`node scripts/test-provision-cleanup.mjs` (no credentials or live providers).

Local `.dev.vars` carries a stale
`OPENROUTER_PROVISIONING_KEY` (OpenRouter answers 401 "Invalid management
key"), so anything that provisions a key fails locally with a 500 until you
override it. See the recipe at the top of `TESTING.md`.

After `wrangler deploy`, old and new versions can coexist for tens of seconds.
Repeat surprising probes before diagnosing a regression.

## Code style

Use strict TypeScript, `hono`, `zod`, `@hono/zod-openapi`, Web APIs and Workers
globals only. Keep shared types in `src/types.ts`, prefer `import type`, export
only what callers need. Use PascalCase interfaces, camelCase functions and
SCREAMING_SNAKE constants. Access bindings via `c.env`. Return `null` or an
error response on failure. Use `c.html()`, `c.json()`, `c.redirect()` and
`await response.json() as { data: T[] }`. Reserve `as any` for raw `Response`
handlers in proxies and auth guards.

Mount `OpenAPIHono<AppEnv>` sub-apps with `app.route()`. Define Zod schemas in
`src/schemas.ts` with `.openapi('Name')`; use `createRoute()` and `app.openapi()`
for validation and OpenAPI. Keep browser routes out of the spec with plain
`.get()` and `.post()`. Forward caller instructions and messages unchanged.

## Don'ts

Never show keys on screen, even during demos. Use `type="password"` and Copy
buttons. App tokens stay in a JS closure with no secret input or Show button.
Never commit credentials. Read [Daytona access rules](SERVICE-OPERATIONS.md#maintenance-keys)
first: every state change, deletion or Toolbox access requires explicit operator
approval each time.

## Documentation ownership

For any capability addition, material change, enablement or retirement, run the
[exposure playbook](../.agents/skills/bayleaf-ops-router/playbooks/bayleaf-powered-agent-capabilities.md)
across hosted OpenCode Web, Chat, desktop skills and `llms.txt`.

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

## Before changing a route

- [Identity, provisioning and healing](INFERENCE.md): `resolveAuth` identifies
  callers. Only `provision.ts` mints or heals backend keys, lazily. Never heal
  on caller-chosen paths, including GET and POST `/v1/*` catch-alls.
- [App tokens and decisions](INFERENCE.md#app-tokens), [GRANTS.md](GRANTS.md),
  [SCOPES.md](SCOPES.md), [DECISIONS.md](DECISIONS.md): run the global scope
  gate before routes and the model gate before forwarding. Deny undeclared access.
- [Accounts, deletion and telemetry](SERVICE-OPERATIONS.md), [RETENTION.md](RETENTION.md):
  keep account retirement separate from key rotation and sandbox expiry.
  Require operator approval before enabling deletion.
- [Previews, diagnostics, Rooms and HF](SERVICE-OPERATIONS.md#transient-preview-gateway):
  dispatch preview hosts before CORS and API routes. Read the linked service
  contracts and run their checks.

### Browser sandbox lifecycle (issue #81)

Read [managed services and cleanup](SERVICE-OPERATIONS.md#browser-sandbox-lifecycle)
and [SANDBOX-BROWSER.md](SANDBOX-BROWSER.md). Keep status reads passive.
Revoke access before cleanup. Preserve user files. Stream screenshots without
caching or logging; keep content-bearing exceptions out of the Worker logger.

## Cost accounting

[Allowances](ALLOWANCES.md) covers keyed settlement, Campus Pass, resets and
read-only inspection. Standard and Sealed share one account allowance.
Never debit both a key counter and a response header. See [billing measurements
and rollout history](evidence/2026-12-22-api-history.md).

### Rolling back

**Never use `wrangler rollback` for allowances.** Follow the [full rollback and
re-enable procedure](ALLOWANCES.md#rolling-back). Keep #209 or later with
migration 0026 deployed, restore provider caps and sweep existing keys. Verify
the flag-off epoch before re-enabling.
