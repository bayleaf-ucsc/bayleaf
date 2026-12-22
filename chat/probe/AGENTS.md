# BayLeaf Probe

One Cloudflare Worker at `https://probe.bayleaf.dev`, a non-public operational
service protected by HTTP Basic authentication. UptimeRobot polls it for
availability and response-time monitoring; `https://status.bayleaf.dev` is the
public UptimeRobot status surface, not this Worker's UI. The Worker owns no
history, dashboard, or alert delivery. Read `README.md` for the full measurement
contract, qualification procedures, credential handling, and deployment state.

## Probe Layers

All routes accept GET and HEAD; inference routes use the fixed prompt `What's BayLeaf?` and
perform fresh work. HEAD withholds headers until the transaction finishes,
including browser cleanup. HTTP 200 means the whole contract passed, not just
that a server answered. The two OWUI layers use the same dedicated non-admin
`probe@bayleaf.dev` account under ordinary model permissions and rate limits.
The BayLeaf API layer uses a distinct credential for that same pseudo-user.

| Route | What success establishes | What it does not test |
|---|---|---|
| `/chat/basic` | OWUI API-key authentication, model authorization, filters, OpenRouter connection, and a complete nonempty SSE answer from Basic | Browser UI, Socket.IO, saved conversations, or campus login; no chat/session IDs are sent |
| `/chat/basic/e2e` | Remote Cloudflare browser loads Basic, submits through the UI, renders a completed answer, verifies its persisted record, closes the browser, and deletes the exact synthetic chat | Campus login: an ordinary session JWT is injected rather than exercising CILogon |
| `/openrouter/basic` | Direct OpenRouter streaming inference on `z-ai/glm-5.3-flash`, explicitly restricted to ZDR providers, using the shared SSE validator | OWUI, its credentials, or Basic's system prompt and injected context |
| `/api/recommended` | Keyed BayLeaf API auth and D1 resolution, per-user OpenRouter credential acquisition, open-weight enforcement, explicit ZDR routing, and complete SSE inference on the namespaced recommended model | Campus Pass, Sealed, sandbox/web routes, recommendation discovery, or factual correctness |
| `/api/sealed` | Fresh hardware/source verification, keyed BayLeaf auth, EHBP relay, authenticated decryption, and complete SSE inference on the Sealed recommendation | Direct-provider isolation, Campus Pass, other models, tools, browser integrations, or factual correctness |
| `/models/curated` | Both curated model lists (api/wrangler.jsonc `RECOMMENDED_MODEL` + `OPENCODE_CURATED_MODELS` on OpenRouter, `SEALED_RECOMMENDED_MODEL` + `SEALED_CURATED_MODELS` on Tinfoil) still resolve against each provider's live public `/v1/models` catalog | Provider deprecation notices before removal (reported 200 with `deprecated` in the JSON); inference health of listed models; other API models |
| `/api/sandbox` | Keyed BayLeaf auth, Daytona control-plane access and existence of the probe owner's sandbox, regardless of runtime health | Creation, wake/resume, Toolbox, file I/O, applications, campus login or other users' machines |
| `/api/sandbox/wake` | Confirmed standby → Daytona resume/start → confirmed standby on the existing probe fixture | Creation, guest execution, Toolbox, file I/O, applications, campus login or other machines |

Browser failure with HTTP success points toward the browser/session/persistence
path; OWUI HTTP failure with direct success points toward the OWUI-specific path.
These are diagnostic leads, not proofs: credentials, provider routing, context,
output length, caches, and transient load differ. None checks factual correctness.
`/api/recommended` checks the plaintext keyed API path, not BayLeaf Sealed.

`/api/sandbox` reuses `BAYLEAF_API_KEY` for a fixed fresh `GET /sandbox`, including
when the monitor calls HEAD. A nonempty ID/state is required; `none`, deletion
and destruction (including in-progress) fail. Running, stopped, archived,
transitional and error states otherwise pass. No wake, poke, retry or automatic
recreation. The exact probe owner is exempt from the API's inactivity reaper.
Deployed/qualified 2026-10-27 Pacific; UptimeRobot monitor `804453127` polls hourly
with a 30-second timeout and appears on BayLeaf Status. Detailed summaries for
this new layer are intentionally not exported to telemetry pending policy review.
Alert delivery remains unverified. See README for qualification evidence.

`/api/sandbox/wake` is deployed with `SANDBOX_WAKE_ENABLED=true`.
Use the dedicated `BAYLEAF_API_KEY` and the API's probe-owner-only lifecycle
operations. Preserve the fixture ID across wake and cleanup. The 40-second work
budget plus 12-second final pause fit a 60-second monitor with network headroom;
use production qualification to confirm the monitor's behavior. The first
production checks detected a Daytona capacity refusal. UptimeRobot monitor
`802945271` is configured for daily checks; a live successful wake and alert
delivery remain unverified. See README.

`/models/curated` is the credential-free exception: it fetches (never infers)
the two public provider catalogs, so probe runs cost nothing beyond Worker
invocation. Its constants mirror the API's curated lists and are pinned to
`api/wrangler.jsonc` by a drift test; update them together (+1) with any list
grooming. A Tinfoil `deprecated: true` flag appears in the authenticated JSON
as `deprecated: ["tinfoil:<id>"]`, while HTTP stays 200 — groom proactively on
that signal; absence (503) means the slug no longer resolves at all.

## Measurement Snapshot (2026-09-08)

Sealed was deployed and GET/HEAD-qualified on 2026-10-07 as version
`2e27f1f2-aeb7-4c19-b127-d4bbc5304f5e`: Worker totals 22.184/2.066 seconds,
anonymous requests denied. An initial GET timed out before first reply bytes at
25 seconds. These observations do not establish a latency baseline or reliable
alert threshold. Adam confirmed UptimeRobot setup on 2026-10-07; public inclusion
and recorded history were observed. Failure causes and alert delivery remain
unverified; see README.

Production qualification at 19:38-19:40 UTC, version
`b30214e8-7ae7-4a33-916c-c7b006b1fbe5`. These are concrete examples of current
measurements, **not established typical values, averages, percentiles, or SLOs**.
Each column is an independent request. All six returned 200 / `ok`.

| Route | GET Worker total | HEAD Worker total |
|---|---:|---:|
| `/chat/basic` | 13.130 s | 17.775 s |
| `/chat/basic/e2e` | 19.963 s | 16.753 s |
| `/openrouter/basic` | 14.456 s | 1.601 s |

Browser detail distinguishes cumulative event offsets from additive phases:

| Measurement | Kind | GET | HEAD |
|---|---|---:|---:|
| First visible answer | Offset from Worker start | 15.291 s | 12.868 s |
| Completed rendered answer | Offset from Worker start | 19.337 s | 16.219 s |
| Persistence read/validation | Sequential phase | 75 ms | 54 ms |
| Browser close | Sequential phase | 124 ms | 87 ms |
| Exact-chat cleanup | Sequential phase | 237 ms | 249 ms |

Both synthetic chats were independently observed and confirmed deleted; no chats
remained. Totals exclude monitor-to-Worker transport and response delivery.
UptimeRobot response times therefore need not equal these Worker totals.

The API layer was deployed as version
`1af21000-c643-46c8-95b6-97cd65ee86a9` and independently qualified at
02:37-02:38 UTC on 2026-09-09. Authenticated GET/HEAD returned 200 / `ok` with
Worker totals of 3.115/2.407 s; anonymous GET/HEAD returned 401 without detailed
metrics. The `probe@bayleaf.dev` API identity has a verified `$1/day` OpenRouter
cap. These are also single observations, not a baseline. Adam created the
UptimeRobot monitor at a 15-minute interval; initial collection and alerts still
require verification.

## Metrics and Monitoring

- Existing probe executions also send bounded, authenticated summaries to the
  separate `telemetry.bayleaf.dev` Worker/D1 collector, with `TELEMETRY_ENABLED=true`
  and dedicated `TELEMETRY_PROBE_WRITE_TOKEN`. No extra inference is scheduled for
  telemetry. Summaries have 90-day active retention; no response content, credentials
  or user identities are exported. Delivery failure must not change probe outcomes.
  UptimeRobot continues to own availability history, public status and alerts;
  telemetry separately retains approved detailed summaries for private analysis.
  See `../../telemetry/AGENTS.md` and `../../telemetry/qualification/rollout.md`.

- Authenticated GET returns metrics-v2 JSON; HEAD returns the same measurement
  contract through headers. `Server-Timing` carries additive `p_<phase>` durations
  and total/accounted/unaccounted summaries. `X-BayLeaf-Probe-Events` carries
  cumulative event offsets, never additional durations to sum.
- HTTP phases separate response headers, first byte, first non-reasoning answer,
  answer streaming, stop-to-DONE, DONE-to-EOF, validation, and stream cleanup.
- Browser phases separate acquisition/setup, navigation, composer preparation,
  submission, remaining render waits, persistence verification, close, and chat
  cleanup. Event offsets expose overlapping document/auth/creation/render work.
  A persistence read is not a measurement of the original database write.
- Configure ordinary UptimeRobot HTTP monitors with HTTP Basic authentication;
  use the monitoring password, never an upstream credential. Five-minute polling
  means nominally 288 transactions/day per route, plus retries. UptimeRobot owns
  collection, history, alerts, and the public status page; do not assume it stores
  the detailed phase headers. Inspect authenticated GET JSON for decomposition.
- HTTP work has a 25-second deadline (plus up to one second of cleanup), suitable
  for a 30-second monitor. Browser work has a 55-second deadline plus up to roughly
  21 seconds of close/cleanup. UptimeRobot's 60-second maximum cannot cover that
  worst case: treat browser monitoring as experimental until budgets are aligned.
- The deployed browser JWT expires **2027-10-09 19:56:27 UTC**. It was minted
  inside Chat on 2026-10-09 for the verified non-admin probe identity; only the
  resulting token was installed in the Worker. Automatic renewal is not installed.
  Follow `README.md` for explicit renewal; distinguish an expired monitor
  credential from a campus-user outage.
- Production endpoint qualification is recorded; UptimeRobot collection, public
  status-page inclusion of each monitor, and alert delivery require separate
  verification. Do not infer those from a successful direct probe request.

## Implementation Rules

- Keep all probe layers in this one Worker, separate from BayLeaf API. It may
  hold the dedicated non-admin Chat API key, ordinary monitoring session JWT,
  an OpenRouter inference-only key, and a dedicated BayLeaf API token for
  `probe@bayleaf.dev`. Never an administrator credential, JWT-signing secret,
  or OpenRouter management/provisioning key.
- Direct `/openrouter/basic` pins Basic's checked-in base model and enforces
  `provider.zdr: true`. Update its constant and drift test with Basic model swaps.
  It omits Basic's system prompt and injected context, not a matched workload.
- `/api/recommended` pins the checked-in `RECOMMENDED_MODEL`; update its constant
  and drift test with API recommendation changes. Keep its BayLeaf token and
  OpenRouter spend cap separate from human users.
- Metrics v2: authenticated GET JSON and HEAD headers include additive,
  nonoverlapping monotonic phases, separately named event offsets, and failed
  phases plus independent cleanup. Never label cumulative offsets as durations
  or subtract independent requests to claim pure OWUI/database overhead.
- Browser success requires completed visible output, verified persistence, and
  confirmed exact synthetic-chat cleanup. Close and cleanup get independent
  bounded budgets after cancellation. Never delete unmarked or unrelated chats.
- Session injection skips campus login; do not claim CILogon coverage.
- OWUI v0.13.0 can replace the initially visible composer. Resolve, focus, paste
  and validate within one retried browser task, not separate selector/focus calls.
  Repair deployed as `44fb81c1-c6a4-4167-a910-c879c81147d0` on 2026-11-04 Pacific;
  actual browser GET/HEAD passed with confirmed persistence, close and cleanup.
- OWUI v0.13.5 shows the composer about a second before set-up selects the model;
  a submit then throws "Model not selected" with no request. Preparation waits
  for `#model-selector-model-button` to read `Selected model: …` before pasting.
  Deployed as `f06cf71f-83d5-4aae-9fa0-bda4b8235458` on 2026-11-28 Pacific.
- Fixed upstream, model, and prompt. No caller-supplied inference parameters.
- Sealed source uses `tinfoil@2.1.0` with explicit EHBP and both V3 attestation
  relays at `https://api.bayleaf.dev/sealed`. Require a fresh router challenge
  and same-host re-verification before the single encrypted POST. V3 deployed
  and GET/HEAD-qualified 2026-12-22 UTC; see README for evidence and rollback.
  Keep pinned verifier/EHBP libraries, the dedicated `BAYLEAF_API_KEY`,
  25-second HTTP deadline, and independent limiter key `sealed`. Never bypass
  verification or downgrade/retry inference. No content/key persistence. Review
  crypto upgrades and rerun mutation/inference checks. `worker.mjs` exports only
  the default runtime handler; test helpers/constants stay in `index.mjs`.
- HEAD must do the same work as GET and withhold headers until completion.
- Never turn partial output, rate limiting, or a cached result into success.
- No response contents, credentials, or raw errors in logs or metric responses.
- No D1, KV, scheduled jobs, custom UI, or notification pipeline without a new
  requirement. UptimeRobot owns collection, history, and alert delivery.
- `npm test` and `npx wrangler deploy --dry-run` before deploying.
- `*.secrets.json` and `.dev.vars*` are ignored. Never print or commit them.
- Do not change existing Chat grants merely to make the probe green.
