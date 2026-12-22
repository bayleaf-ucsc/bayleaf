# Agentic Manual Testing — BayLeaf API

See [dated testing evidence](evidence/testing.md) for past runs.
For a credential-free preview of the published guides and OpenAPI viewer,
run `npm run test:docs -- --serve` from `api/`.

Runbook for agents performing manual smoke tests against the live
BayLeaf API deployment. The user provides a `sk-bayleaf-*` API key;
every test below uses `curl` against `https://api.bayleaf.dev`.

Inspired by Simon Willison's
[Agentic manual testing](https://simonwillison.net/guides/agentic-engineering-patterns/agentic-manual-testing/)
pattern — have the agent execute real requests and inspect real output,
not hoped-for output.

Run these after any deploy that touches routing, templates, proxy
logic, or sandbox integration. Each section is self-contained — run
them in order because the sandbox tests build on each other and the
final step destroys the sandbox.

---

## Campus Pass availability

```bash
npm run test:campus-pass
npx tsc --noEmit
```

Credential-free full-app HTTP tests use synthetic KV and mocked OpenRouter
metadata in Node (the unrelated Worker RPC base is stubbed). They cover trusted
IP eligibility, IPv6 bucketing, daily quota reads without writes, pool and account
credit, unknown/error states, provider-cache expiry/coalescing, CORS preflight,
generated OpenAPI, and the JS guidance in `llms.txt`. No inference is performed.

After deployment, check `GET /campus-pass` from a real off-campus browser and a
real campus browser. Do not forge client-IP headers as a substitute for the
campus test. Confirm `Cache-Control: no-store`, wildcard CORS, no dollar amounts
or IP disclosure, and the `inspectCampusPass` operation in `/docs/openapi.json`.
Serve `api/examples/campus-pass.html` with an ordinary local static server to
exercise cross-origin JS. Generating deliberately consumes allowance; initial
page load and Check again do not. Provider readings are advisory, not proof of
model health or a reservation of funds.

With `ALLOWANCES_ENABLED` on, `GET /campus-pass` also returns `meters`
(`session` and `weekly`: `used`, `limit`, `status`, `resets_at`) and
`estimated_usd`, the address's own dollar meters, which are the only dollar
amounts it may disclose. `quota_exhausted`/`quota_unknown` then come from the
meters, not the daily request counter in `quota`.

## Dollar allowances (issue #194)

```bash
npm run test:allowances    # meters, admission, settlement, Campus Pass, real workerd/D1/DO
npm run test:resets        # quota_resets ledger, redemption, /usage resets, dashboard cards
npm run test:grant-resets  # scripts/grant-resets.mjs argument parsing and SQL
npx tsc --noEmit
```

All three are credential-free: synthetic accounts, mock OpenRouter and Tinfoil,
no live traffic. The dollar values in `wrangler.jsonc` are uncalibrated
placeholders, so the tests set their own limits; do not read them as targets.

After a deploy with the flag on, check with your own key (never the probe's):

- `GET /usage` returns `meters` (`session`, `weekly`) and `resets`
  (`available`, `next_expiry`), and the `sealed` budget has `enforced: false`.
  Reading it twice in a row changes nothing (no session opens).
- `/dashboard` shows the "Your Inference Allowance" card with session and weekly
  meters for every keyed account; the Standard card shows OpenRouter spend
  labelled as a backstop, and the Sealed card hides its request stats.
- One small standard request, then `/usage`: the session opened at once
  (`started_at` set), and about 90 s later (the deferred OpenRouter read) both
  meters rose by the request's price, with no further request.
- With a reset granted (`node scripts/grant-resets.mjs --email=... --expires-in=1d
  --by=... --apply`), the dashboard's "Allowance resets" card redeems it once
  meters are above $0. Redeeming with an `Authorization` header is refused.

## Local: transient preview harness

```bash
npm run test:previews
npx tsc --noEmit
```

Runs the bundled Worker in workerd with ephemeral D1, synthetic credentials,
and mock upstreams. No live services or local `.dev.vars` secrets are used.
Tests strict v2 registration, public and private enforcement, the two-host login
handoff, copied-URL rejection, origin checks, forwarding, keyed exposure,
expiry, revocation, and cleanup.
See [PREVIEWS.md](PREVIEWS.md) for the separate real-browser and Daytona
qualification gates. The harness does not prove those gates.

### Running the Sealed harness against a deployed instance

**V3:** both [attestation relays](README.md#sealed-v3-migration) are live
([production checks](evidence/2026-12-22-sealed-v3.md)). The legacy bundle service
cannot qualify them. Get approval before any live inference, even through a
local Worker. For OpenCode, use the verified `opencode-tinfoil@0.5.0` release or an
isolated test build.

Use the operator's own `sk-bayleaf-` key. The relay checks are
identity-independent, and a run consumes the keyed Sealed
allowance. Do not seed a throwaway `user_keys` row: an unregistered synthetic
account in the campus namespace is indistinguishable from a person in account
counts and retention, and its cleanup (D1 row plus Tinfoil key) was never
scripted. Do not borrow the probe Worker's `probe@bayleaf.dev` key either.

An existing key exercises the stored per-user Tinfoil credential, not first-use
minting or healing. Those remain covered by the local provisioning harness and
by each real user's first Sealed request, not by this run.

```bash
SEALED_BASE=https://api.bayleaf.dev/sealed \
SEALED_AUTH=sk-bayleaf-... \
  ./scripts/harness-sealed.py

# Verification only. The local HTTPS fixture requires the cert and matching
# dev-key.pem from the setup below, even against a deployed Worker.
SEALED_CA="$TMPDIR/sealed-tls/dev-cert.pem" SEALED_BASE=https://api.bayleaf.dev/sealed \
  ./scripts/harness-sealed-attestation.py
```

`SEALED_OPENCODE=1` opts the second command into paid OpenCode inference.
For an unpublished build set `SEALED_PLUGIN` to the isolated local plugin URL
and supply `SEALED_AUTH` off campus. Require a genuine V3 positive control followed
by a verifier rejection through the same isolated standalone configuration.
The checker in `scripts/sealed_opencode_check.py` defaults to the published pin.
For future upgrades, change the public `SEALED_PLUGIN` in `src/constants.ts`
only after publication and qualification. The positive
control requires `SEALED_AUTH` or eligible Campus Pass and consumes allowance.
Only recognizable verifier refusal after successful genuine inference is PASS.
Startup/plugin/auth/network failures and unknown diagnostics are INCONCLUSIVE,
with exit 2, not PASS. Raw client output is not printed or persisted by the checker.
Offline classification
and same-configuration sequencing checks: `python3 -B scripts/test-sealed-opencode-check.py`.

For OpenCode V2 canaries, use `opencode run --standalone` with temporary
configuration and state so the CLI does not reuse a shared background server
with a different environment. Provider enumeration, plugin loading, successful
inference, and fail-closed behavior are separate checks. An OpenCode attestation
test needs fresh evidence for each client challenge. A recorded legacy bundle
cannot serve as the genuine control.
Model-not-found, credential, or plugin-load errors are inconclusive, not proof
that attestation enforcement worked.

`SEALED_AUTH` defaults to `campus`, which only resolves from a campus IP. Use a
keyed token off-campus, and prefer it regardless: Campus Pass shares an env-held
pool key and exercises none of the minting, CAS, or healing paths.

`SEALED_ENABLED` is `"true"` in production. This says nothing about which
attestation routes have been deployed. Do not delete the operator's account
or provider credential after a run.

## Automated: the key lifecycle harness

OpenRouter returns a specific 403 for an exhausted daily key allowance. Never
heal a 403: only a confirmed missing OpenRouter key can be replaced. See the
[spend-cap experiment](evidence/testing.md#empirical-openrouter-spend-cap-response-2026-09-23).

`scripts/harness-provision.mjs` is the one part of this file that runs itself.
It exercises every path through `src/provision.ts` (fresh token provision, lazy
backend minting, 409 on double-provision, self-heal after upstream key loss,
revoke/re-provision with retained provider state, both claim-flow entry points,
and concurrent first-use cleanup) against `wrangler dev --local`, asserting on
both the local D1 row and the real OpenRouter key inventory. No prod involvement.

```bash
# .dev.vars has a stale OPENROUTER_PROVISIONING_KEY; override it with the
# working management key from .env for the duration of the run.
python3 -c "import os;e=dict(l.strip().split('=',1) for l in open('.env') if '=' in l);p=os.environ['TMPDIR']+'/or-override.env';open(p,'w').write('OPENROUTER_PROVISIONING_KEY='+e['OPENROUTER_MAINTENANCE_KEY']+'\n');os.chmod(p,0o600)"
npx wrangler dev --port 8799 --local --env-file .dev.vars --env-file "$TMPDIR/or-override.env" &
sleep 12
node scripts/harness-provision.mjs --live
```

Without `--live`, the harness exits 2 before reading credentials/configuration or
making requests. Importing it does not execute it. Offline exception-safety checks:
`node scripts/test-provision-cleanup.mjs`. These normally import the actual runner
with synthetic HTTP, D1 and credential inputs, without VM modules or import/global
replacements. Permission-restricted child processes check the actual CLI guard and
import silence, using `--experimental-permission` on Node 22.0–22.12 and
`--permission` where supported. Both smoke checks retain credential/config-read
and subprocess restrictions; network permissions additionally deny networking on
Node versions that support them. Qualified with Node 26.11.1 only: the older-22
compatibility path has not been executed, and no higher Node minimum is imposed.
Tests cover the original 12 failure scenarios, complete multi-page discovery across
both exact run-owned names, unrelated-resource preservation, and draining late
concurrent mints before cleanup. They do not qualify live providers.

The live harness creates real OpenRouter keys for unique per-run `*@example.invalid`
addresses and cleans up in `finally`. Cleanup rediscovers exact run-owned names,
including keys not yet recorded in D1, then verifies provider and D1 deletion.
Each discovery or absence-verification phase scans the complete paginated provider
inventory once for both exact run-owned names, not once per email. Every deletion
still requires its own fresh provider hash-and-name ownership check.
Cleanup failure is reported separately without replacing an original test exception.
Failures emit bounded `HARNESS_DIAGNOSTIC` JSON records: phase, run ID, a fixed
exception-class label, and, for harness-tagged failures only, literal operation
and reason labels plus numeric HTTP status where available. Cleanup aggregates
include their known safe causes, capped at 12 records plus a truncation marker
per report. Unknown exceptions (including untrusted aggregates) are class-only;
messages, stacks, response bodies, credentials, hashes and provider names are never
included in these diagnostics. Cleanup evidence is additional to the original
failure, whose object and failed exit outcome are preserved.
Every provider deletion first requires a fresh provider lookup with an exact
unique run-owned name and matching hash. D1 hashes and the harness inventory are
only candidates: unowned or unverifiable candidates are not deleted and prevent a
clean-cleanup report. Offline tests include poisoned-D1 and stale unowned inventory
cases and verify that lookup failures issue no DELETE requests.
**It refuses to run if the OpenRouter admin key is
rejected**, because a 401 makes every upstream lookup return `null`, which
turns both the assertions and the cleanup check into false greens — that
failure mode leaked two real keys the first time this harness was written.
Process termination (for example SIGKILL) cannot run `finally`. If interrupted or
cleanup fails, inspect the printed run ID and sweep only its exact owned names:

```bash
# list any survivors before deleting
node -e 'fetch("https://openrouter.ai/api/v1/keys?limit=100",{headers:{Authorization:"Bearer "+process.env.K}}).then(r=>r.json()).then(j=>console.log(j.data.filter(k=>(k.name||"").includes("example.invalid"))))'
```

---

## Automated: the Sealed conformance harness

`scripts/harness-sealed.py` and `scripts/harness-sealed-attestation.py` exercise
BayLeaf Sealed (`src/routes/sealed.ts`, issue #55): the EHBP ciphertext
relay that carries end-to-end-encrypted bodies to an attested Tinfoil enclave.
Local Worker runs can still reach Tinfoil and incur real costs.

Between them they assert three properties of Sealed:

1. an encrypted completion succeeds end to end through the Worker;
2. the Worker observes only ciphertext, yet still receives usage metadata;
3. plaintext, tampered ciphertext, destination substitution, client-supplied
   provider credentials, and invalid attestation documents all fail **closed**.

For V3, check that initial discovery and subsequent verification use only
the configured BayLeaf mount. Exercise both GET routes, browser preflight
and access to `Tinfoil-Router-Host`. Check both streaming and buffered
responses and record which SDK and runtime actually completed each check.
Neither a successful GET nor passing the legacy suite proves V3 readiness.

From `api/`, run `node scripts/test-sealed-v3.mjs` for offline workerd tests.
For real public evidence, install `tinfoil@2.1.0` in a scratch directory,
then append `--public-sdk /absolute/path/to/scratch` to the command.
Only public attestation GETs leave the machine. The harness intercepts the
SDK's ciphertext before inference.

### Local HTTPS setup

The V3 SDK allows HTTP on loopback. To exercise HTTPS locally, use a
throwaway certificate and explicitly trust it in the test process.

```bash
# 1. Throwaway cert for localhost. $TMPDIR, never the work tree.
mkdir -p "$TMPDIR/sealed-tls" && cd "$TMPDIR/sealed-tls"
openssl req -x509 -newkey rsa:2048 -sha256 -days 7 -nodes \
  -keyout dev-key.pem -out dev-cert.pem \
  -subj "/CN=localhost" \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1" \
  -addext "basicConstraints=critical,CA:TRUE"

# 2. Check local bindings before any authorized inference. SEALED_ENABLED
#    must be "true". Campus Pass uses CAMPUS_SEALED_KEY; TINFOIL_API_KEY
#    alone does not authorize Campus Pass inference. Never commit secrets.
cd -

# 3. wrangler dev over TLS
npx wrangler dev --port 8787 --local-protocol https \
  --https-cert-path "$TMPDIR/sealed-tls/dev-cert.pem" \
  --https-key-path  "$TMPDIR/sealed-tls/dev-key.pem" &
sleep 14

# 4. Run both harnesses
SEALED_CA="$TMPDIR/sealed-tls/dev-cert.pem" ./scripts/harness-sealed.py
SEALED_CA="$TMPDIR/sealed-tls/dev-cert.pem" ./scripts/harness-sealed-attestation.py
```

**`.dev.vars` is not hot-reloaded.** Flipping `SEALED_ENABLED` requires a
restart of `wrangler dev`, which is easy to mistake for a broken kill-switch.
To verify it fails closed, set it to `false`, restart, and confirm both V3
attestation routes, inference and `/sealed/health` answer `503`.

### Two traps in the client-side TLS setup

Both cost real debugging time; the harnesses handle them, but anything
hand-rolled will hit them.

- **Do not `export` `SSL_CERT_FILE` / `REQUESTS_CA_BUNDLE`.** It breaks `uv`'s
  own TLS when it resolves dependencies (`invalid peer certificate:
  UnknownIssuer`). The harnesses set them *inside* the process instead, from
  `$SEALED_CA`.
- **The CA bundle must be certifi's roots PLUS the dev cert, not the dev cert
  alone.** Keep normal HTTPS trust for other requests. The old Sigstore
  TUF refresh diagnostic concerned the legacy SDK.

### Known-absent: streaming usage accounting

`harness-sealed.py` reports streaming usage as `ABSENT (trailer not surfaced)`.
That is expected, not a regression. Tinfoil returns usage for streamed responses
as an **HTTP trailer** (it announces `Trailer: X-Tinfoil-Usage-Metrics` and
emits the value after the body), and the Cloudflare Workers `fetch()` API
exposes no trailer accessor. Verified live: a direct request to the enclave
receives the trailer, the same request through the relay does not, and it is
dropped rather than passed to the client. Non-streaming responses report usage
in an ordinary response header and work fine.

Consequence: **token-based quota cannot be enforced in-flight for streaming
traffic.** It does not follow that quota must be request-count based. The
authoritative per-key, per-model dollar cost is available out-of-band from
`GET /api/billing/usage?time=<window>`, it includes streamed usage, and it
reconciles within about 6 seconds. See the cost accounting section of
`AGENTS.md`.

### Non-determinism to expect

`/sealed/router-attestation` can return different routers on separate calls.
Check each result with the requesting SDK. Do not require a fixed router
hostname or identical public keys across separate selections.

---

## Prerequisites

The user must supply:

- A valid BayLeaf API key (`sk-bayleaf-...`)

Store it in a shell variable for the session:

```bash
KEY="sk-bayleaf-..."
```

---

## 1. LLM Proxy — Chat Completions

Verify caller-controlled system instructions on the `/v1/chat/completions`
endpoint.

```bash
curl -s https://api.bayleaf.dev/v1/chat/completions \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "z-ai/glm-5",
    "messages": [
      {"role": "system", "content": "Reply with exactly CALLER_INSTRUCTIONS_PRESERVED."},
      {"role": "user", "content": "Follow the system instruction."}
    ]
  }' | python3 -m json.tool
```

**Check:**

- Response is valid JSON with `choices[0].message.content`
- `choices[0].message.content` is `CALLER_INSTRUCTIONS_PRESERVED`
- The response does not contain a BayLeaf-added system instruction
- `usage` object is present with `prompt_tokens` and `completion_tokens`

### Open-weight enforcement

OpenRouter inference requires both a nonempty `hugging_face_id` in OpenRouter's
catalog and successful resolution of that Hugging Face repository. The ordinary
request above is therefore also the positive gate test: repeat it to exercise
the 24-hour positive cache.

Request a known proprietary model through every OpenRouter POST path and verify
it is rejected before inference:

```bash
# Dedicated Chat Completions route
curl -i https://api.bayleaf.dev/v1/chat/completions \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d '{"model":"openai/gpt-5.4","messages":[{"role":"user","content":"Hello"}]}'

# Dedicated Responses route
curl -i https://api.bayleaf.dev/v1/responses \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d '{"model":"openai/gpt-5.4","input":"Hello"}'

# Generic POST catch-all
curl -i https://api.bayleaf.dev/v1/completions \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d '{"model":"openai/gpt-5.4","prompt":"Hello"}'

# The generic POST catch-all must also fail closed when model is absent
curl -i https://api.bayleaf.dev/v1/completions \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d '{"prompt":"Hello"}'
```

**Check:** all four requests return HTTP 403 with an error stating that
published open weights could not be verified. Repeat a proprietary-model
request to exercise the 24-hour definite-negative cache. Lookup failures such
as OpenRouter/Hugging Face timeouts also return 403, but are deliberately not
cached; verifying that distinction requires inspecting or controlling
`MODEL_STATUS`, not merely repeating a live smoke test.

The dedicated Chat Completions and Responses schemas require `model`; omitting
it there returns HTTP 400 during schema validation. The explicit missing-model
403 above covers the generic POST path, whose body is parsed by the catch-all.

---

## 2. LLM Proxy — Tool-use conversation

Verify that multi-turn conversations with tool calls pass through
validation. This exercises `role: 'tool'` messages, assistant messages
with `content: null` + `tool_calls`, and extra fields like
`tool_call_id` — all of which must survive schema validation and be
forwarded to OpenRouter.

```bash
curl -s https://api.bayleaf.dev/v1/chat/completions \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "z-ai/glm-5",
    "messages": [
      {"role": "user", "content": "What is the weather in Santa Cruz?"},
      {"role": "assistant", "content": null, "tool_calls": [
        {"id": "call_abc123", "type": "function", "function": {"name": "get_weather", "arguments": "{\"location\": \"Santa Cruz, CA\"}"}}
      ]},
      {"role": "tool", "tool_call_id": "call_abc123", "content": "{\"temperature\": 62, \"condition\": \"sunny\"}"},
      {"role": "user", "content": "Summarize that in one sentence."}
    ]
  }' | python3 -m json.tool
```

**Check:**

- Response is valid JSON (not `"Invalid JSON in request body"`)
- `choices[0].message.content` contains a weather summary referencing
  the tool result (62 degrees, sunny)
- `usage` object is present

---

## 3. LLM Proxy — Responses API

Verify that `/v1/responses` forwards caller-provided `instructions` unchanged
while retaining user-field attribution.

```bash
curl -s https://api.bayleaf.dev/v1/responses \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "z-ai/glm-5",
    "input": "Follow the supplied instruction.",
    "instructions": "Reply with exactly CALLER_INSTRUCTIONS_PRESERVED."
  }' | python3 -m json.tool
```

**Check:**

- Response contains an `instructions` field in the JSON
- That field is exactly the caller-supplied instruction, with no BayLeaf prefix
- The generated output is `CALLER_INSTRUCTIONS_PRESERVED`
- `user` field is set (should be the email associated with the key)

---

## 4. LLM Proxy — Models list

Verify the catch-all GET proxy works.

```bash
curl -s https://api.bayleaf.dev/v1/models \
  -H "Authorization: Bearer $KEY" \
  | python3 -c 'import sys,json; d=json.load(sys.stdin)["data"]; assert d; assert all(m["id"].startswith("openrouter:") for m in d); assert all(isinstance(m.get("hugging_face_id"),str) and m["hugging_face_id"].strip() for m in d); print(f"OK: {len(d)} open-weight candidates")'
```

**Check:**

- Prints `OK: <N> open-weight candidates` where N is a positive number.
- Every listed model is prefixed with `openrouter:` and has a nonempty
  `hugging_face_id`. This listing predicate does not resolve every repository;
  the stronger resolution check happens when a model is used for inference.
- No `vertex:` or `bedrock:` entries appear while those backends are disabled.


---

## 4.5. LLM Proxy — Disabled Vertex Routing

Verify that the disabled Vertex backend fails closed before GCP authentication
or inference.

```bash
curl -i https://api.bayleaf.dev/v1/chat/completions \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "vertex:gemini-2.5-flash",
    "messages": [{"role": "user", "content": "What is the capital of California?"}]
  }'
```

**Check:** HTTP `503`, with an error stating that the Vertex AI backend is
currently disabled and directing the caller to an `openrouter:` model.



## 5. Sandbox — Execute a command

This creates (or reuses) a persistent sandbox tied to the key's user.
The first request may take 10–30 seconds if the sandbox needs to be
provisioned or started.

From the campus network (or local development), first verify that Campus Pass
cannot create a sandbox:

```bash
curl -s -w '\nHTTP %{http_code}\n' \
  https://api.bayleaf.dev/sandbox/exec \
  -H "Authorization: Bearer campus" \
  -H "Content-Type: application/json" \
  -d '{"command": "echo this-must-not-run"}'
```

**Check:** HTTP `403`, with a message directing the caller to provision a free
personal key. Confirm in Daytona that no sandbox was created.

```bash
curl -s https://api.bayleaf.dev/sandbox/exec \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d '{"command": "echo hello-from-sandbox && uname -a && pwd"}' \
  | python3 -m json.tool
```

**Check:**

- `exitCode` is `0`
- `output` contains `hello-from-sandbox`, a Linux kernel version, and
  `/home/daytona/workspace`

---

## 6. Sandbox — Upload a file

```bash
curl -s -X PUT \
  "https://api.bayleaf.dev/sandbox/files/home/daytona/workspace/smoke-test.txt" \
  -H "Authorization: Bearer $KEY" \
  --data-binary "smoke test payload"
```

**Check:**

- Response JSON: `{"success": true, "path": "/home/daytona/workspace/smoke-test.txt", "bytes": 18}`

---

## 7. Sandbox — Download the file

```bash
curl -s "https://api.bayleaf.dev/sandbox/files/home/daytona/workspace/smoke-test.txt" \
  -H "Authorization: Bearer $KEY"
```

**Check:**

- Body is exactly `smoke test payload`

---

## 8. Sandbox — Verify via exec

Cross-check that the uploaded file is visible inside the sandbox.

```bash
curl -s https://api.bayleaf.dev/sandbox/exec \
  -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" \
  -d '{"command": "cat /home/daytona/workspace/smoke-test.txt"}' \
  | python3 -m json.tool
```

**Check:**

- `exitCode` is `0`
- `output` is `smoke test payload`

---

## 9. Sandbox — Destroy

```bash
curl -s -X DELETE https://api.bayleaf.dev/sandbox \
  -H "Authorization: Bearer $KEY" \
  | python3 -m json.tool
```

**Check:**

- `{"success": true, "message": "Sandbox deleted."}`

Optionally re-run step 5 afterward to confirm a fresh sandbox is
provisioned from scratch (the first request will be slow again).

---

## 10. Key lifecycle — read-only checks

The provision/self-heal path in `src/provision.ts` backs four surfaces: the
dashboard render, all three `/key` verbs, and the claim flow's approve step.
Exercise the non-destructive half here.

**Do not run the revoke/re-provision test below on your own primary key unless
you're willing to have a new `sk-bayleaf-` token minted** — revoking mints a new
token and invalidates the old one everywhere it's configured.

Budget introspection (the canonical, agent-facing endpoint):

```bash
curl -s https://api.bayleaf.dev/v1/auth/key \
  -H "Authorization: Bearer $KEY" | python3 -m json.tool
```

**Check:**

- `data.limit` and `data.limit_remaining` are present, `data.usage` is a number
- `data.bayleaf.openrouter` mirrors those with an `applies_to` naming the
  `openrouter:` prefix
- One block per *enabled* alternate backend (`bedrock`, `vertex`) with
  `requests_today` / `limit` / `resets_at`. A disabled backend must be absent.
- With `ALLOWANCES_ENABLED` on, `data.limit` is the OpenRouter key's circuit
  breaker, not the allowance; the account's dollar meters are in `GET /usage`
  (see "Dollar allowances" above).

Dashboard render for a signed-in user (browser, or with a session cookie). With
allowances off:

```bash
curl -s https://api.bayleaf.dev/dashboard -H "Cookie: $SESSION_COOKIE" | rg -o 'Daily limit[^<]*'
```

**Check:**

- The key card shows daily/monthly usage, i.e. `resolveOrKey` found the
  upstream key. If usage is missing but the page still renders, the OR key
  lookup failed — that's the deliberate non-fatal path, worth investigating but
  not a page break.
- No `sk-` value appears anywhere in the HTML (see the "Don'ts" in AGENTS.md).

With allowances on, grep for `Your Inference Allowance` instead: the card shows
the session and weekly meters ("$X of $Y"), or says the meters cannot be read
(never that they are used up). The Standard card then shows today's and this
month's OpenRouter spend, labelled as a backstop, with no "Daily limit" line.

**Self-heal (destructive to the upstream OR key, safe for the user).** Delete
the user's key on OpenRouter, then load the dashboard. A new OR key should be
created, the D1 row updated in place, and the user's `sk-bayleaf-` token should
keep working unchanged. Confirm the token still authenticates afterward with the
`/v1/auth/key` call above, and note that the new key carries the *global*
`SPENDING_LIMIT_DOLLARS`, not any cohort limit previously set via
`scripts/spend-limits.mjs`. With allowances on, the account's meters are
unchanged by the heal: the new key is baselined on its first request, so its
earlier spend is never charged.

---

## 11. Error pages (browser-facing)

Verify the JSX error page template renders. No auth needed.

```bash
curl -s -o /dev/null -w "%{http_code}" https://api.bayleaf.dev/nonexistent-page
```

**Check:**

- HTTP status is `404`

Optionally fetch the body and confirm it contains `Not Found` and the
BayLeaf layout (header, footer, API Reference link).

---

## 12. Campus Pass: address meters or RPD counter (campus-only)

**Run only from a UCSC IP or `127.0.0.1`.**

**With `ALLOWANCES_ENABLED` on**, Campus Pass standard and Sealed inference
draw on the address's dollar meters. Inspect them with `GET /campus-pass` or
`GET /v1/auth/key` (no key): `data.bayleaf.campus` adds `meters` and
`estimated_usd`, and its `applies_to` says the request counter now covers only
`vertex:`/`bedrock:`. Make the billable call below, wait a few seconds, and
re-inspect: `meters.session.used` and `meters.weekly.used` rose by the
response's `usage.cost`, and `requests_today` did not change. No raw IP appears.

**With the flag off**, the steps below verify the unified per-IP daily request
counter that gates `/v1/chat/completions` and `/v1/responses` for Campus Pass
users.

Inspect the current counter without consuming a request:

```bash
curl -s https://api.bayleaf.dev/v1/auth/key \
  | python3 -m json.tool
```

**Check:**

- Response has `data.bayleaf.campus` with `requests_today`, `limit`,
  `limit_remaining`, `resets_at`, and an `applies_to` describing the
  per-network-address scope.
- `limit` matches `CAMPUS_RPD_LIMIT` (default 100).
- `resets_at` is a future ISO-8601 timestamp at midnight UTC.

Make a billable Campus Pass call:

```bash
curl -i https://api.bayleaf.dev/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "model": "openrouter:z-ai/glm-5",
    "messages": [{"role": "user", "content": "ping"}]
  }' | python3 -m json.tool
```

Then re-inspect:

```bash
curl -s https://api.bayleaf.dev/v1/auth/key \
  | python3 -m json.tool
```

**Check:**

- `data.bayleaf.campus.requests_today` incremented by exactly 1.
- `limit_remaining` decremented by exactly 1.

---

## 13. Campus Pass — Disabled Vertex routing (campus-only)

Verify Campus Pass does not bypass the Vertex backend kill-switch.

```bash
curl -i https://api.bayleaf.dev/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "model": "vertex:gemini-2.5-flash-lite",
    "messages": [{"role": "user", "content": "What is the capital of California?"}]
  }'
```

**Check:**

- Response is HTTP `503`, with an error stating that Vertex AI is disabled.
- No GCP inference occurs. The Campus Pass counter may already have incremented:
  its unified limit is enforced before backend-prefix routing.

---

## 14. Campus Pass — Landing page card (campus-only, browser)

Visit `https://api.bayleaf.dev/` from a campus IP in a browser.

**Check:**

- With allowances on, the Campus Pass card shows the address's meters: "This
  5-hour session: **$X** of $Y ... This week: **$X** of $Y (resets <time>)",
  and a refresh after a Campus Pass call shows them risen by that call's price.
- With allowances off, the Campus Pass card shows a usage line: "**N** of 100 requests used
  today by your network address. Resets <time>."
- No raw IP address appears anywhere on the page.
- Flag off: after making a Campus Pass call, refreshing the page shows the count
  bumped by one.

---

## Notes

- **Don't skip step 9.** The sandbox tests are ordered so that the
  final step cleans up. If you stop mid-sequence, a sandbox is left
  running (it pauses after about one idle hour, preserving processes).
- **Streaming is not tested here.** A `"stream": true` test for chat
  completions would need to inspect SSE chunks, which is awkward in
  `curl`. If streaming behavior is suspect, use `curl --no-buffer` and
  visually inspect the `data:` lines.
- **Campus Pass requires being on the UCSC network** or `127.0.0.1`. The
  Campus Pass tests in §11–§13 cannot run from an arbitrary remote machine.
- **Dashboard and landing pages** are session-authenticated HTML routes.
  They can be spot-checked by visiting `https://api.bayleaf.dev/` in a
  browser and signing in, but are not covered by this curl-based
  runbook.
# Disposable inference grants

`npm run test:grants` runs the grant/PKCE security harness against isolated
workerd and D1, with synthetic identities and mocked providers. It requires no
credentials and makes no live inference calls. It covers issuance, model sets,
auth/scope, quotas, PKCE, revocation, cleanup and HTTP/SSR contracts. It does
**not** execute the dashboard client or establish clipboard/DOM/storage secrecy.
See [GRANTS.md](GRANTS.md) for rollout and verification status.

## Real-browser qualification: synthetic backends, actual application UI

UI qualification is an **agentic manual release check**, not an unattended
browser regression suite. There is no replacement DOM, VM-executed client,
source-mutation calibration, or browser-test framework. HTTP/SSR PASS output
must never be reported as browser PASS. Record the browser/version, commands,
scenarios, observations and any missing evidence for each qualification run.

From `api/`, with dependencies and the pinned submodules initialized, start each
server in its own terminal:

```bash
npm run pretest:grants
node scripts/harness-grants.mjs --serve
node scripts/test-sandbox-policy.mjs --serve
node scripts/test-sealed-dashboard.mjs --serve
```

The first command generates local build inputs, not production credentials.
The three servers serve unmodified application
templates and client scripts. Only external backends/identities are synthetic.
`/__harness-login` exists only in the grant harness; `/__fixture/*` exists only
in the loopback sandbox preview. Neither is a production test endpoint. Use
one qualifying browser at a time, since the sandbox scenario is process-wide.
Stop the servers with Ctrl-C when finished.

Use a real browser's DevTools, OpenChamber browser tools, or Rodney:

```bash
uvx rodney --help
uvx rodney start --local
uvx rodney open http://localhost:8789/__harness-login
```

Keep the Rodney profile outside the repository, or exclude its `.rodney/`
directory. No real CILogon, Daytona, Canvas or inference credentials are needed.
Do not follow external links or press unrelated account/provider controls.

### Sandboxes: passive reads, explicit actions, failure and expiry

```bash
curl -s -X POST http://127.0.0.1:8790/__fixture/passive
uvx rodney open http://127.0.0.1:8790
# Choose ready, failure or expired without changing the application's script:
curl -s -X POST http://127.0.0.1:8790/__fixture/ready
uvx rodney click '#opencode-web-start'
uvx rodney sleep 6
```

- On initial load all six service cards are idle. Network/preview stdout must
  show six status GETs, no service POST. Bring the window out of and back into
  focus: expect status GETs only. An explicitly dispatched Window focus event
  in the real engine checks the listener, but is not native OS focus evidence.
- A start click issues exactly one `POST /services/opencode-web/start`, then
  passive polling. Opening becomes ready after two fixture seconds, observed
  on the next poll. Sibling cards stay idle. Inspect the live Open link:
  HTTPS fixture URL, `_blank`, `noopener noreferrer`. Do not navigate to it.
- Expand `#opencode-web-troubleshoot` before clicking `#opencode-web-restart`:
  the real browser correctly keeps that button inaccessible when collapsed.
  Expect one restart POST, passive polling and ready again.
- Select `failure`, reload, click start and wait six seconds. Expect failed,
  “Try again”, and collapsed diagnostics. Select `ready` and click Try again
  to qualify retry. Only OpenCode Web progresses; other apps remain idle.
- Select `expired` before clicking an available start/retry button to exercise
  action-time 401, and reload under `expired` to exercise passive-read 401.
  Inspect signed-out phase, visible sign-in control, hidden/disabled mutation
  buttons and absent Open href. Further focus/polling must not refresh the
  expired service. The other service cards must not be signed out with it.

The preview tests client behavior, not the production controller's passive-read
policy; automatic lifecycle/backend harnesses own that independent contract.

### App tokens: actual clipboard and native DOM/storage

At `http://localhost:8789/__harness-login`, expand Create a token. Check the
qualified model catalog, disabled backend options and recommended selection;
create a token with the real form, then click its Copy token control.

Capture the exact fixture `access_token` from the real `POST /grants` response
using DevTools Network or a read-only CDP observer, not a monkeypatched fetch or
clipboard. Read the actual browser clipboard with its normal permission and
compare the full value byte-for-byte with that response. A “token copied” status
alone does not prove exact clipboard contents. Do not print the credential in
screenshots or commit network captures containing credentials.

Inspect native `document.documentElement.outerHTML`, every input/textarea/select
value, localStorage and sessionStorage for the exact credential. It must be
absent, including attributes, hidden controls and live values. Reload: the
recognition name remains, but Copy token is gone and storage remains clear.
Revoke only tokens created during qualification; preserve the preexisting
fixture inventory. The HTTP harness already tests owner-scoped revoke/cleanup.
Serve `examples/grants/` on a separate loopback port to qualify browser consent
handoff separately; dashboard qualification does not establish that flow.

If clipboard permission/read access is unavailable, mark exact-copy qualification
**incomplete**, even when the Copy button reports success. Never substitute a
clipboard stub, DOM emulator or string inspection as proof.

### Sealed: labels are part of the UI contract

These states describe the card with `ALLOWANCES_ENABLED` off. With it on, the
Sealed card hides the request-count stats (the dollar meters on the "Your
Inference Allowance" card are the limit) and keeps only Tinfoil spend and tokens;
`npm run test:resets` checks that server-rendered page, not this browser
fixture.

Open each URL in the real browser and inspect the Sealed card's rendered text
and native metric containers, not just unrelated occurrences of numbers in HTML:

| URL (`http://127.0.0.1:8791/`) | Expected labeled values |
| --- | --- |
| `?state=normal` | Today's Requests 91; Remaining 409; Limit 500; Today's Spend $1.8800; Month $5.2500; Tokens 102,345 |
| `?state=unavailable` | Same request allowance; both spends and today's tokens Unavailable, not zero |
| `?state=zero` | Today's Spend $0.0000 and Tokens 0; month still $5.2500; allowance unchanged |
| `?state=exceeded` | Requests 501, Remaining 0, Limit 500; spend and tokens unchanged from normal |
| `?state=unprovisioned` | First-request explanation, unavailable billing rather than fabricated zero |

The request-count allowance and dollar spending must remain separately labeled;
the note says this is not a dollar budget. These browser judgments deliberately
do not run inside `test:sealed-dashboard`. That command retains provider-helper
validation, billing method/body/auth/UTC ranges, failure handling, no billing for
an absent key, disabled-lane/auth behavior and basic SSR smoke checks. Its
test-only view-boundary observer delegates unchanged to the real DashboardPage
and asserts that the actual route passes a stale count as 0 of 500 requests and
a current-day count as 91 of 500, with billing intact. This checks the server's
view-model assembly (including a missing `sealedUsage` prop), not rendered
label/value relationships or browser behavior.

## OpenCode curl onboarding regression

Run `npm run test:claim-approval` from `api/` for offline browser approval
and both poll routes against in-memory SQLite with the real migrations.
Only approval can provision. Poll consumes the claim once and returns the
approved token only if it is still active. Revocation, rotation, deletion and
legacy approvals without a fingerprint return 404.

**Rollout:** Apply D1 migration `0027_claim_token_binding.sql` before deploying
the API Worker. Never backfill existing approvals from the current key. Users
with unbound approvals must restart sign-in. Older Workers can still provision
at poll, so keep claim traffic paused during mixed-version propagation if a
continuous guarantee is required. Roll forward with the binding check intact.

Run `npm run test:claim-curl` from `api/` without credentials. It checks the
Standard/Sealed start responses and legacy instruction routes, then runs the
advertised Standard/Sealed/Sandbox curl commands against a local fixture with
stdout/stderr pipes and a synthetic approved-credential sentinel. No login,
provider key, inference request or production database is involved.

The shell-free command requires **curl >= 7.84.0** for `%header{name}`
([curl manual](https://curl.se/docs/manpage.html#-w)). The previous OS-variable
flow required 8.3.0. Start remains an empty 204 with the same scoped HttpOnly
device cookie; `X-BayLeaf-Claim-URL` adds only the existing user-facing approval
URL. `--write-out` sends it to process stderr, not Windows `CON`, so a background
OpenCode service can capture it. `--next` resets write-out before polling;
stdout contains only the approved credential. Old platform instruction routes
remain supported. The retained `/unix` start suffix is compatibility metadata,
not OS detection. The first HTTP fixture missed a native Windows curl 8.8.0
HTTPS failure: any write-out enables certificate-info parsing, which fails on
unrecognized certificate OIDs ([curl #13845](https://github.com/curl/curl/issues/13845),
fixed in 8.9.0). The deployed revision therefore failed Windows GUI onboarding.

The interim `/windows` aliases are retired. Use the canonical Standard,
Sealed and Sandboxes login URLs on all platforms.

## Multimodal decisions (#98)

`npm run test:decisions` now uses generated PNG/JPEG, PCM WAV and MP4 fixtures.
It needs local `ffmpeg` with libx264 as well as the installed npm dependencies;
there are no live credentials or upstream calls. `npm run test:grants` additionally
checks decision-scoped app-token media, model/scope denial and pinned routing.

Explicit live qualification: `node scripts/smoke-decision-media.mjs --live`.
Without `--live` it exits before reading credentials or generating fixtures.
Requires macOS `say` (synthetic speech), ffmpeg, and a private OpenRouter management
key file, default `~/.tokens/openrouter-mgmt`, overridable with
`OPENROUTER_MANAGEMENT_KEY_FILE`. A file may contain one raw token or a shell
assignment; the runner extracts it without executing the file or printing it.
It creates one $0.25 lifetime-capped key expiring after an hour, runs at most 12
serial inference attempts through the local workerd route with live upstreams,
and deletes/verifies absence of that exact key in `finally`. Run only with approved
spend; each run creates another cap. It never deploys, changes a user's key, or
claims production authentication/allowance qualification. Add `--production` to
test the deployed BayLeaf route instead: reads one private BayLeaf owner credential
from `BAYLEAF_API_KEY_FILE` (default `~/.tokens/bayleaf-api`), tests ordinary-key
images, issues one 10-minute `inference.decisions` app token for the three Clef slugs,
tests audio/video, then revokes and verifies the exact token. Production allows at
most 13 positive inference attempts (including eligible Campus Pass) and caps the
requested provider price at $0.30/M input and zero output. It shares the owner's
allowance and has no separate upstream lifetime cap. Off-campus runs verify keyless
denial, not positive campus inference. Console evidence uses
synthetic content only. See `DECISIONS.md` for evidence and deliberately narrow
formats/limits.
