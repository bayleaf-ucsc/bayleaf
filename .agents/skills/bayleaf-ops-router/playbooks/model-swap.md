---
source-skill: bayleaf-ops-router
description: Select, evaluate, and deploy a model for Chat's Basic or Help workspace models or a BayLeaf API recommendation.
status: practiced
last-reviewed: 2026-09-01
---

# Model Swap (Chat / API)

## When to use

Selecting, evaluating, and deploying a model in either of two independent roles:

- **BayLeaf Chat:** change `base_model_id` on the `basic` or `help` Open WebUI
  workspace model, including vision capability handling. A private
  `basic-canary` workspace model isolates evaluation from production users.
- **BayLeaf API plaintext:** change the general-use recommendation exposed by
  `/recommended-model`, documentation and dashboard examples, and OpenCode
  onboarding. This does **not** provide a server-side fallback when callers omit
  `model`; callers still choose a model on every inference request.
- **BayLeaf API Sealed:** change the recommended Tinfoil model and curated
  companions exposed in documentation and the OpenCode remote provider.

These roles share selection policy but not deployment state. The API
recommendation does not need to match Chat's Basic or Help model.

## Shared selection gates

- **[HUMAN GATE]** Adam already has personal experience with the candidate
  model (used it himself, not just seen benchmarks). If not, candidates are
  discussion, not deployment. Experience gained through a canary run counts.
- A plaintext candidate must be reachable through a **ZDR provider endpoint** via
  OpenRouter (platform floor; see root `AGENTS.md`). Do not scrape the
  provider's listing page: the machine-checkable source of truth is
  `GET https://openrouter.ai/api/v1/endpoints/zdr` (filter on model name).
  Beware truncating the list (e.g. `head`): entries are unordered and a
  truncated grep reads as "absent".
- **Provider diversity (strong preference, not a requirement).** Prefer
  candidates served by multiple providers, with at least one domestic
  (US-based) one, to keep exits credible and avoid vendor lock-in. A model
  with exactly one provider — especially a foreign first-party endpoint —
  concentrates both supply risk and exit risk; name that trade-off explicitly
  before swapping a production model onto it. If a single provider *is*
  deemed acceptable, also ask whether paying OpenRouter overhead to reach
  that one provider is a responsible use of funds versus accessing the
  provider directly.
- **Availability where the swap lands.** Chat does not depend on the BayLeaf
  API, so the operative Chat check is the candidate being served by a provider
  **configured in OWUI** (such as OpenRouter): translate the slug to
  OWUI's `openrouter.<owner>/<model>` form and, if the connection curates or
  disables models, ask the admin whether to enable the candidate. The
  open-weight preference still holds as policy. Do not treat presence in
  `GET https://api.bayleaf.dev/v1/models` as passing the gate: that listing
  checks only for a nonempty `hugging_face_id`. Make an authenticated inference
  request through BayLeaf API with the candidate instead. HTTP success proves
  the stronger current gate passed, including successful resolution of the
  reported Hugging Face repository; 403 is a blocker, not a timing deviation.
  Read the 403 body: an exhausted upstream key budget also returns 403. That is
  not a policy denial, but it is not a pass either. Leave the gate pending, and
  do not raise a cap to clear it.
  Off-campus, source `~/.tokens/bayleaf-api` and use `$BAYLEAF_API_KEY` (same
  recipe as the API canary). This API request is policy evidence even though
  Chat's production traffic routes directly through its OWUI connection.

### API recommendation criteria

The API recommendation is specifically for general-purpose coding-agent
harnesses running on users' local machines. It is not BayLeaf's answer to every
inference workload, and narrow jobs such as bulk classification may rationally
select a different model.

- Published open weights are required, not merely preferred.
- The model should be extremely inexpensive at its sustainable list price while
  remaining strong at coding, tool use, instruction following, and long-running
  agent work. Do not justify the choice from a temporary discount alone.

#### Interpreting DeepSWE

Consult [DeepSWE](https://deepswe.datacurve.ai/) as a recurring comparative
signal for coding-agent capability and cost. The leaderboard ranks runs, not
bare model names, and changes over time. Interpret its metrics as follows:

- **Score:** an estimate of the probability that an agent driven by this
  configuration can satisfactorily complete a task. The benchmark tasks are
  software engineering, so transfer to other general-purpose work is an
  informed extrapolation, not a measured probability.
- **Average cost per task:** the provider inference cost of getting work done,
  not merely the price of one token or request.
- **Agent steps:** a proxy for human oversight cost. High-step agents tend to be
  clumsy (creating mistakes they later repair) or unwise (acting before enough
  context exists or taking unnecessary actions). More steps also give a human
  observer more activity to inspect and understand.
- **Output tokens:** a weak diagnostic here. Providers generate tokens at
  different rates for a given model, and most are hidden reasoning tokens a
  human usually does not review.

Compare score, average task cost, and agent steps at equivalent reasoning
effort. A candidate that improves all three is an easy swap. A candidate that
sacrifices one to improve the others may still win, but requires explicit debate
rather than an automatic weighted score. DeepSWE remains one input, not a
deployment gate: triangulate it with Adam's sustained use, live ZDR/provider
facts, and the API canary below.

Record which role is changing and apply these gates before following that
role's path below. Passing the gates for one role does not imply that both roles
should move together.

## Chat path (Basic / Help)

1. **Canary first, always.** Create or retarget `basic-canary` (a private
   clone of `basic`) in `chat/models/basic-canary/model.json` to point at the
   candidate slug, then push it with `models create` / `models update`.
   **Zero grants are invisible even to the admin** — the completions path
   hides ungranted models from everyone, owner included — so the canary
   carries one explicit read grant for Adam's user
   (`5cbb2fa9-feeb-4e6f-9d58-e300f52448f8`). Production models are never the
   first to run a candidate. Delete or retarget the canary after the
   evaluation. Compare an existing canary with `basic` first: its prompt drifts
   between evaluations.
   **Fresh-slug gotcha:** a newly released base model can fail completions
   with "Model not found" even though OpenRouter serves it, because OWUI's
   connection-model cache hasn't picked it up yet. Diagnose by flipping the
   canary to a known-good slug (differential test); if that works, hit
   `GET /api/models` to refresh the cache, point the canary back at the
   candidate, and retest.
   **Non-admin access gate:** provider discovery and a public
   preset grant are not enough. The candidate must have an active OWUI model
   record with read grants covering the preset's audience, including every
   intermediate base-model hop. Public presets use a public-read base record
   with `meta.hidden: true` to keep the raw model out of the picker. Hidden is
   not access control: direct raw-model invocation remains allowed. This
   tradeoff was accepted for Basic/Help; do not silently apply public grants
   to a restricted model. See `chat/models/base-glm-5.3-flash/model.json`.
2. **Reasoning effort is a posture decision, not a model constant.** Set it
   from the pair of the underlying model's character and the role it plays
   here. Enumerate the candidate's supported reasoning efforts from its
   OpenRouter listing *before* pushing anything, and if the current model.json
   pins an effort the candidate does not support (e.g. `none` on an always-on
   reasoner), the pin must change: a candidate that cannot disable reasoning changes the
   production model's character (latency, cost, tone) even with identical
   prompts. For a chat-facing model, prioritize responsiveness over depth:
   glm-5.3-flash is particularly thinky by default, so Chat pins it to `low`.
   Heavy thinking is not a defect — it is what the API path's consumers
   (autonomous coding-agent harnesses) want from the same model, which is why
   one candidate can rationally run hot there and cool here. Record the
   choice either way.
3. Edit `chat/models/<id>/model.json` in the repo: set `base_model_id` to the
   OpenRouter slug (e.g. `openrouter.<owner>/<model>`).
4. Vision handling: like
    reasoning effort, a posture decision, set from the underlying model's
    capabilities and the target's role. If the new model is vision-capable,
    set `meta.capabilities.vision: true` so OWUI
    routes image inputs; if not, `false`. Running without vision is a
    legitimate, cheaper posture we have used repeatedly; the prompt should not
    promise image understanding the model can't do. When swapping several
    models in one pass, decide vision **per target** and record the posture
    call explicitly: a vision-capable base does not obligate every target to
    advertise it, and a target's old minimal posture shouldn't silently
    disable a capability its new base offers. Update
    `chat/DESIGN.md` §2's model description in the same pass.
5. Push: `set -a && source ~/.tokens/owui/chat-bayleaf-dev && set +a && uvx
   owui-cli models update chat/models/<id>/model.json`
6. **[HUMAN GATE]** The user exercises the swapped model in prod: a real
    conversation, an image upload if vision is on, a tool call. Model quality
    judgment is not delegable. Exercise this gate **on the canary first** —
    production models are never the first to run a candidate — and push
    production only on a canary pass; a prod spot-check closes the cycle.
7. Record: commit the model.json + DESIGN.md edit as
   `update: swap <model> to <slug>`.

### Chat verification

- `uvx owui-cli --json models show <id>` returns the new `base_model_id`.
- User confirms conversation quality (manual gate).
- An actual **non-admin** request completes through each changed preset. A
  successful admin canary does not pass this gate; neither does seeing the model
  in `/api/models`. Use the dedicated synthetic user where its permissions fit
  the intended audience. After a Basic swap, verify the authenticated
  `probe.bayleaf.dev/chat/basic` check as well. Do not add probe-only grants that
  hide an access failure affecting ordinary users.

### Chat rollback

Restore the prior `base_model_id`, capability fields, and any model-specific
parameters in `chat/models/<id>/model.json`, then run `models update` again.

Instant and complete; this is why the repo file is edited first and pushed,
never hand-edited in the OWUI UI. The canary needs no rollback at all:
retarget it or delete it (`owui-cli models delete basic-canary`).

## API path (recommended model)

1. **Canary by explicit request.** No separate API deployment or canary object is
   needed: callers already select arbitrary model slugs. Send representative
   requests to the production API with the candidate's full namespaced slug
   (`openrouter:<owner>/<model>`), without changing `RECOMMENDED_MODEL`.
   On Adam's machine, load the credential with `set -a && source
   ~/.tokens/bayleaf-api && set +a`, then use `$BAYLEAF_API_KEY`. The file is a
   shell assignment, not a raw token; passing its complete contents as the
   Bearer value produces a misleading 401. Use the request shapes in
   `api/TESTING.md` rather than duplicating them here. The request must return
   an actual successful inference response: catalog presence alone does not
   prove that the Hugging Face repository resolves, and HTTP 403 fails the
   open-weight gate.
2. Test the behavior that recommendation consumers will actually receive:
   omit optional reasoning/provider parameters unless the integration normally
   supplies them. At minimum, run one ordinary response and one agentic tool-use
   workload. Add multimodal input when that capability contributes to the
   selection. Confirm valid responses, tool-call shape, latency, and plausible
   usage accounting; quality judgment remains Adam's human gate. Save the actual
   text when an exact-text assertion fails: a passing retry does not explain it.
   Use curl for metadata checks; the edge can refuse Python's default user agent.
3. Edit `api/wrangler.jsonc`: set `RECOMMENDED_MODEL` to the full namespaced
   slug. Decide explicitly whether the displaced recommendation belongs in
   `OPENCODE_CURATED_MODELS`; do not retain or remove it accidentally. The
   recommended slug is injected into OpenCode's model list automatically, so it
   need not also appear in the curated companion string.
4. Run `npx tsc --noEmit` from `api/`, then deploy with `npm run deploy`.
5. Verify after Cloudflare propagation:
   - `GET https://api.bayleaf.dev/recommended-model` returns the candidate slug
     and display name.
   - An authenticated `GET /.well-known/opencode/config` contains the candidate
     in the provider model map and sets top-level `model` to it.
   - Repeat the ordinary and tool-use canary requests against the deployed API.
   The inference route itself is unchanged, but these checks catch upstream
   drift and malformed model metadata at the moment of promotion.
   Update `chat/probe/index.mjs`'s `API_MODEL` and its `CATALOG_BASE` and
   `CURATED_LISTS` mirrors in the same change, run its drift
   test, and, when that route is deployed, verify `/api/recommended`. The probe
   intentionally pins checked-in configuration rather than discovering the
   recommendation at runtime.
6. **[HUMAN GATE]** Adam confirms the promoted recommendation behaves as
   expected in a real agent session. This is distinct from changing Chat's
   Basic model.
7. Record: commit `api/wrangler.jsonc` and any playbook refinement as
   `update: recommend <slug> for BayLeaf API`.

### API rollback

Restore the prior `RECOMMENDED_MODEL` and curated-list decision in
`api/wrangler.jsonc`, redeploy, and repeat the endpoint and OpenCode-config
checks. Inference requests that explicitly named either model are unaffected.

## API curated companions (`OPENCODE_CURATED_MODELS`)

Grooming the companion list follows the shared gates and the API canary above,
with lighter promotion:

1. Compare the candidate with each current entry on **ZDR** prices (cheapest
   `endpoints/zdr` entry, not OpenRouter's headline price), input modalities,
   and benchmarks sharing a source and harness. Each entry should hold a
   distinct cost/capability tier; drop one that another entry dominates on
   both cost and capability.
2. Run the ordinary and tool-use canary requests with the namespaced slug.
3. Edit `OPENCODE_CURATED_MODELS` and `CURATED_LISTS` in `chat/probe/index.mjs`
   together; run `npm test` there and `npx tsc --noEmit` in `api/`.
4. The personal-experience gate may be met by deploying as a trial: deploy the
   API, confirm the authenticated `/.well-known/opencode/config` lists the
   candidate, deploy the probe and check `/models/curated`, then Adam uses the
   model in a real OpenCode session before the commit. Rollback is the same
   two-line edit and both deploys.
5. Record as `update: swap <old> for <new> in OpenCode curated models`.
   Removed models stay callable by explicit slug.

## API Sealed path (recommended and curated models)

1. Confirm each candidate is present in `GET /sealed/models`, has the required
   chat endpoint and capabilities, and remains consistent with BayLeaf's
   open-weight policy. Tinfoil does not provide a mechanical weights field, so
   do not automatically expose its entire future catalog. Check catalog
   deprecation dates and prices, not just names.
2. Canary the candidate through `opencode-tinfoil` and the production Sealed
   relay before changing discovery. Use the candidate's bare Tinfoil ID and an
   explicit temporary provider if it is not yet curated.
3. Update `SEALED_RECOMMENDED_MODEL` and `SEALED_CURATED_MODELS` in
   `api/wrangler.jsonc`. Keep the recommendation out of the companion list;
   `buildSealedModelEntries` injects it first and removes duplicates. Move
   `SEALED_MODEL`, `CATALOG_BASE` and `CURATED_LISTS` in `chat/probe/index.mjs`
   in the same change.
4. Update current Sealed examples, run `npx tsc --noEmit`, and deploy.
5. Verify the authenticated OpenCode config contains the recommendation first,
   all intended companions, and the complete Tinfoil marker. Leave
   `enclaveURL` unset for the standard router: the verifier derives it from the
   signed attestation bundle. Set it only when deliberately targeting a specific
   enclave, paired with any non-default `configRepo`.
6. Run a real request through the deployed `bayleaf-sealed-remote/<model>`
   provider in an isolated OpenCode configuration. This avoids mistaking local
   auth or plugin-version drift for a production failure. Pass `--standalone`:
   the shared background server confounds environment overrides.
7. Record `api/wrangler.jsonc` and synchronized examples
   as `update: recommend <model> for BayLeaf Sealed`.

### API Sealed rollback

Restore the previous recommendation and companion list, redeploy, and repeat
the remote-config and encrypted-inference checks. Explicit model requests remain
available whenever Tinfoil still serves the model.
