# API journeys

*Internal design document, draft 2026-11-28. Nests under [../JOURNEYS.md](../JOURNEYS.md).*

This is the story map for BayLeaf API (`api.bayleaf.dev`): Campus Pass, keys and the
dashboard, plaintext open-weight inference, Sealed inference through Tinfoil, web
search and fetch, typed decisions, desktop onboarding (`opencode auth login`,
OpenChamber), `llms.txt` and the agent-facing docs, and the HF artifact gateway. The
sandbox, Inboxes and Rooms facets are reached through this Worker but have their own
maps; here they appear only as handoffs. The point is to anchor API tests in what
people and agents rely on, so that a test citing a story survives a rewrite of the
route under it.

**IDs.** Stories have permanent semantic slugs, unique within this file, cited from
elsewhere as `api:<slug>`. A slug names the need, never the stage, persona or
surface. If a story's meaning changes, retire the slug (strike it through, point to
the replacement) and mint a new one; never rename or reuse.

Status: **ok** (built, and a test in the repo exercises it; the test is cited),
**?** (built, untested against this story, including things only qualified by hand),
**gap** (missing), **obs** (literacy outcome, needs observation of people).

## Place in the world

**Factions.** The API is mostly where *Students* and *Researchers* who have outgrown
Chat arrive (Grad builder above all), where *Instructors* build small things for a
class, and where *Agents* live: most API traffic is an agent's, not a person's. *Peer
builders* read it as the most copyable part of BayLeaf. *Campus governance* and
*Organized critics* come to verify its claims, since it is the platform's ZOA target
and the place where "open weights only" is enforced in code. *Upstream providers*
(OpenRouter, Tinfoil, Tavily, Hugging Face, Cloudflare) sit directly behind it; every
route is a contract with one of them. The *Operator* holds deploy rights here, which
is exactly the power the ZOA posture says it constrains.

**Literacy demanded.** L-env (a client, a config, a key, an `AGENTS.md`) and L-infra
(what a model slug is, who serves it, what a dollar allowance buys). Campus Pass and
the one-command desktop login exist to lower that demand for people who have neither.

**Literacy taught.** L-infra first: model namespaces, providers, prices, dollar
allowances (a 5-hour session and a week, with the flag on; daily limits with it
off), open-weight evidence. L-data at two borders: plaintext vs. Sealed, and
history-storing Chat vs. the non-storing API. L-env through `llms.txt`, which teaches
agents (and the people reading over their shoulders) how a harness is wired.

**Borders owned:** on/off the campus network (Campus Pass); keyless/keyed; plaintext
vs. Sealed; history-storing (Chat) vs. non-storing (API, as the destination people
cross into). **Borders crossed:** BayLeaf's machines vs. the user's machine (desktop
onboarding writes config onto the user's computer); BayLeaf vs. off-map (OpenChamber's
default free model and its classification providers); private vs. shared (app tokens
hand a slice of one person's allowance to an app or class).

**Trust root and storage.** BayLeaf, with no standing operator access to content: no
prompt or completion is stored or logged, Workers Observability is off, ZDR is forced
on every plaintext forward. This is a posture, not an attested guarantee: a deploy
could change it. Sealed is structural: BayLeaf relays ciphertext it cannot decrypt,
and still sees identity, timing, sizes, counts and non-streaming token usage. The API
stores identity and credential rows (D1), model-policy verdicts and per-network
counters (KV), and operator-approved public model files (R2). See
[RETENTION.md](RETENTION.md).

## People

| Persona | Faction | Seed | Setting | What they need most |
|---|---|---|---|---|
| **Grad builder** | Students / Researchers | Grad builder | own laptop, scripts and notebooks, open weights, a paper to reproduce | a stable OpenAI-compatible endpoint, known models and cost, a key that keeps working |
| **Desk setup** | Instructors | TA | installs OpenChamber from the guide, has never used a terminal | one command that works, and proof afterwards that BayLeaf (not a vendor) is answering |
| **Lab script** | Students | Lab | campus network, borrowed or lab machine, no account wanted | inference with nothing to create, and a clear limit |
| **App builder** | Instructors | Course builder | static class page or small tool used by students | keyless on campus, or a narrow expiring token for others, without leaking their own key |
| **Interviewer** | Researchers | Interviewer | consented transcripts, IRB protocol | inference the operator cannot read, and words they can cite to the IRB |
| **Reviewer** | Governance | Reviewer | source, tests, live endpoints, no account | to check open-weight enforcement, ZDR forcing and Sealed ciphertext from outside |
| **Peer builder** | Peer builders | Peer builder | reads the repo to copy the Worker | patterns that are legible and reproducible without BayLeaf's credentials |
| **Successor** | Operator and contributors | Successor | inherits deploy rights | key lifecycle and allowance invariants that tests, not memory, protect |
| **Agent** | Agents | Agent | fetched `llms.txt`, holds a key or Campus Pass, small or large model | the right endpoint, a working config, and errors that name the next step |

## Entrances, returns and exits

**Entrances**
- From the landing page or the getting-started guide, at Cross borders: people who
  found Chat's limits (no project files, history they would rather not store) and are
  told the desktop is a step up in privacy and capability at once.
  `journey:chat-to-desktop`.
- From a classmate's or instructor's script on the campus network, at Arrive, with no
  idea an API exists. `journey:oncampus-no-setup`.
- From an agent that was told to read `llms.txt`, at any stage: the Agent arrives
  before its person understands what was configured.
- From Pouch, which uses Campus Pass, keys, Sealed and the HF gateway: people arrive
  here without visiting a page at all. `journey:borrowed-computer-no-trace`.
- From governance and peer campuses, at Trust, through the source and docs.
  `journey:claims-independently-verifiable`, `journey:pattern-copied-elsewhere`.

**Returns**
- The allowance resets (a 5-hour session and Monday 00:00 Pacific with
  `ALLOWANCES_ENABLED` on; daily with it off): the API is a utility one comes back
  to every working day, and its recurring need is "is it still working, and how
  much is left".
- The model landscape moves: recommended and curated models change, and Practitioners
  return to choose again for reasons (`journey:model-choice-for-reasons`).
- A credential event: a leaked key, a new laptop, a class that needs app tokens this
  quarter (`journey:issue-and-revoke-key`).

**Exits**
- To the user's own machine: desktop OpenChamber is the main exit, where conversation
  history never touches BayLeaf (`journey:chat-to-desktop`).
- To the sandbox, Inboxes and Rooms through the same key (`journey:work-while-away`,
  `journey:class-activity-by-link`).
- To local inference with weights from the HF mirror (`journey:inference-to-own-machine`).
- To another OpenAI-compatible provider, keeping `AGENTS.md` and skills
  (`journey:swap-provider-keep-context`).
- To informed refusal: a Reviewer or Organizer who has read what the API can and
  cannot promise, and declines it for some work (`journey:informed-refusal`).

## Backbone

`Arrive → Orient → Get access → Connect a client → Infer → Reach beyond → Watch the meter → Leave`

### 1. Arrive (platform: Arrive)
- **keyless-on-campus** ?: on the campus network, an OpenAI-compatible request with no key gets an answer from an open-weight model. serves: journey:oncampus-no-setup. (TESTING.md section 12 manual runbook; 2026-10-11 live cross-origin browser demo; no automated test performs Campus Pass inference)
- **campus-availability-before-spending** ok: before generating anything, a person or page can ask whether keyless inference is available here, how much of the address's shared allowance remains and when it resets (its session and weekly dollar meters with `ALLOWANCES_ENABLED` on, today's request quota with it off), and why not if not (off campus, allowance or pool exhausted, disabled, unknown), without disclosing their address or any shared-pool dollar amount. serves: journey:oncampus-no-setup, journey:offcampus-way-in, journey:allowance-visible. (`scripts/test-campus-pass.mjs`; meters: `scripts/test-allowances.mjs`)
- **offcampus-reason-and-way-in** ok (synthetic HTTP): an off-campus Standard request without a key is refused with the Campus Pass network boundary and the UCSC sign-in URL for a free API key. serves: journey:offcampus-way-in. (`scripts/harness-grants.mjs`)
- **api-is-what-it-says** ?: the landing page says in one screen what the API is: open-weight models only, no stored prompts or completions, Campus Pass on campus, a key elsewhere, and how it differs from Chat's stored history. serves: journey:what-it-is-and-isnt, journey:history-difference-in-context. (`src/templates/landing.tsx`)

### 2. Orient (platform: Trust, Deepen)
- **agent-orients-from-llms-txt** ok: an agent that fetches `/llms.txt` finds access choices, client setup, provider pinning and where exact contracts live; every page advertises it with `Link: rel="describedby"`. serves: journey:steer-with-agents-md. (`scripts/test-docs.mjs`: structure, links and selected phrases, not agent comprehension)
- **contract-matches-behavior** ok: the OpenAPI spec is generated from the same schemas that validate requests, so a builder reading `/docs` reads what the server enforces, including which credentials each route accepts. serves: journey:claims-independently-verifiable. (`scripts/test-docs.mjs`)
- **small-agent-self-onboards** gap: a small on-device model, given only `llms.txt`, configures a working client without wasted calls. No AX playtest exists for the API. serves: journey:chat-to-desktop.
- **sealed-both-halves-stated** ?: wherever Sealed is described, both halves are said: BayLeaf cannot read content, and it does see identity, timing, sizes and counts. serves: journey:storage-stated-truly, journey:choose-sealed-knowingly. (README, AGENTS.md, `llms.txt`; no test checks the wording)
- **operator-power-stated** ?: the docs say plainly that the no-content posture rests on the operator not deploying a logging revision, not on attestation. serves: journey:operator-capability-legible. (RETENTION.md header; nothing lets a Reviewer check which revision is deployed)

### 3. Get access (platform: Cross borders)
- **campus-identity-only** ok: sign-in admits only UCSC identities; an allowed email domain asserted by another identity provider is refused. serves: journey:issue-and-revoke-key. (`scripts/harness-grants.mjs` "login asserted by another IdP")
- **key-never-on-screen** ok: a key is copied, never displayed, so a screen-share cannot leak it; the copied bytes are exactly the credential. also: Trust. serves: journey:issue-and-revoke-key. (`scripts/harness-grants.mjs` SSR checks; TESTING.md 2026-10-14 headed-browser clipboard qualification for app tokens; the ordinary key card is checked only by hand)
- **revoke-and-reissue** ok: a leaked key is revoked in one action and a new one issued; other configured services keep their provider-side state, so revocation does not hand out a fresh budget. serves: journey:issue-and-revoke-key. (`scripts/harness-provision.mjs --live`)
- **revoke-says-what-breaks** ?: before revoking, a person can tell what stops working (desktop configs, scripts, app tokens) and what does not (managed sandbox apps hold their own credential). serves: journey:issue-and-revoke-key. (dashboard copy; untested)
- **claim-without-pasting** ok: a terminal or desktop app gets a key by showing an approval URL; the person approves in a browser, and the credential arrives on the app's stdout only, never in visible terminal noise. serves: journey:chat-to-desktop. (`scripts/test-claim-curl.mjs`)
- **claim-phishing-named** ok: an approval request that started on a different network or country says so, makes the approver confirm explicitly, never lets the requester's chosen name head the page, and ends with a revoke hint. serves: journey:issue-and-revoke-key, journey:borders-named-consistently. (`scripts/test-claim-approval.mjs`)
- **narrow-token-for-others** ok: an App builder issues an app token limited to named models and scopes, expiring, revocable at once, drawing on their own allowance, and the consent page names each scope and discloses identity sharing. also: Build for others. serves: journey:class-activity-by-link, journey:rerunnable-open-weight-tool, journey:participant-exposure-known. (`scripts/harness-grants.mjs`)

### 4. Connect a client (platform: Cross borders, Shape)
- ~~**one-command-desktop**~~ retired 2026-12-04: OpenChamber 2.7.3 stopped bundling the `opencode` command, so the terminal step became a second install. Replaced by `api:gui-sign-in-desktop`; the terminal login remains for terminal agents and Sealed (`api:claim-without-pasting`, `api:sealed-is-a-separate-choice`).
- **gui-sign-in-desktop** ?: Desk setup adds the BayLeaf OpenChamber extension from one button (or a pasted release-ZIP address), approves its permissions, signs in from Connect provider through a browser approval, and sees a BayLeaf model as the default with Zen hidden: no terminal, Git or restart. serves: journey:chat-to-desktop. (`qualification/desktop-onboarding/openchamber-extension-{macos,windows}.md`: on Git-less macOS and Windows guests, 2026-12-03, extension 0.2.0 installed by pasting GitHub's branch archive after the repository URL failed, and everything after install passed; the shipping release-ZIP deep link was proven separately by the operator, not on a Git-less guest; relaunch persistence untested; fixed install target in `scripts/test-docs.mjs`; no repeatable end-to-end test)
- **off-map-defaults-named** ?: the setup tells Desk setup that OpenChamber's out-of-box free model and its classification providers are off-map and how to keep them off. serves: journey:borders-named-consistently, journey:can-say-where-prompt-went. (GETTING-STARTED "Installing OpenChamber"; OPENCHAMBER.md "Optional: Check That Classification Providers Are Off"; the extension hides Zen; BayLeaf controls neither)
- **curated-defaults-no-silent-substitution** ok: discovery offers a short curated model list with prices and never quietly swaps in another default when a recommendation disappears. serves: journey:model-choice-for-reasons. (`scripts/test-sealed-models.mjs` for Sealed; Standard discovery untested)
- **plain-provider-path** ?: a Grad builder can skip remote config and use the API as an ordinary OpenAI-compatible provider: base URL, key, model slug. serves: journey:swap-provider-keep-context. (GETTING-STARTED, `llms.txt`)
- **sealed-is-a-separate-choice** ?: Sealed uses the extension's sign-in and a user-pinned plugin, and appears as its own provider, so a person can tell which lane a conversation used. serves: journey:choose-sealed-knowingly. (`routes/wellknown.ts`; separate login retired; V3 desktop flow not qualified)

### 5. Infer (platform: First win, Deepen, Trust)
- **open-weights-only** ?: any plaintext model a person can reach has published weights that resolve on Hugging Face; a closed model is refused, and an unknown verdict fails closed. serves: journey:claims-independently-verifiable. (denial tested for decisions in `scripts/test-decisions.mjs` and for app-token issuance in `harness-grants.mjs`; the ordinary-key chat path only in TESTING.md's manual runbook)
- **zdr-forced-on-every-forward** ok: a caller cannot loosen retention: every plaintext forward carries ZDR and no data collection, whatever the request asked. serves: journey:claims-independently-verifiable. (`scripts/harness-grants.mjs` upstream mock asserts it on every forward)
- **caller-instructions-unchanged** ?: BayLeaf adds no system prompt; what the caller sends is what the model sees. serves: journey:personal-system-prompt, journey:explain-agent-behavior. (TESTING.md section 1, manual)
- **sealed-only-ciphertext** ok (legacy), ? (V3): on Sealed, plaintext is rejected rather than downgraded, tampered ciphertext and substituted destinations fail, and only ciphertext crosses BayLeaf for inference bodies. serves: journey:choose-sealed-knowingly, journey:claims-independently-verifiable. (`scripts/harness-sealed.py`, live, needs Tinfoil credit)
- **forged-attestation-refused** ok (Python V3): the client accepts genuine evidence and refuses each tested mutation. serves: journey:claims-independently-verifiable. (`scripts/harness-sealed-attestation.py`, [evidence](evidence/2026-12-22-sealed-v3.md))
- **reproducible-provider** ok: a Grad builder can pin an exact upstream provider with fallbacks off, so a result can be rerun under the same conditions. serves: journey:rerunnable-open-weight-tool. (`scripts/test-docs.mjs` checks the documented pin)
- **typed-decisions** ok: a builder asks a decision model for a probability, choice or score over text, images, audio or video, under the same open-weight and allowance rules. serves: journey:rerunnable-open-weight-tool. (`scripts/test-decisions.mjs`)

### 6. Reach beyond (platform: Deepen, Move beyond)
- **web-context-on-one-key** ?: the same key (or an app token with web scopes) searches and fetches pages for an agent, through BayLeaf's shared provider account. serves: journey:toolkit-tradeoff-at-toggle. (`routes/web.ts`; no story-level test found)
- **weights-from-campus-mirror** ok: a browser or local client downloads approved open-weight model files keylessly from BayLeaf, byte-exact, with no request reaching Hugging Face or any third party. serves: journey:inference-to-own-machine, journey:borrowed-computer-no-trace. (`scripts/test-hf.mjs`; `scripts/qualify-hf-browser.mjs`)
- **weights-verifiable-elsewhere** ok: anyone can recompute the mirror's hashes from the Hub at the pinned commit and check every served byte. serves: journey:claims-independently-verifiable. (`scripts/verify-hf-release.mjs`, live)
- **direct-integration-setup** ?: an agent finds Google Workspace and Canvas setup that keeps the service credential on the user's machine, with the boundary stated (model requests can still carry the content). serves: journey:direct-integration-own-credentials. (`llms.txt`, DIRECT-INTEGRATIONS.md)

### 7. Watch the meter (platform: Deepen)
- **allowance-visible-keyed** ?: a keyed user, or their agent, can read spend, remaining allowance and reset without spending anything: with `ALLOWANCES_ENABLED` on, the account's session and weekly dollar meters and any redeemable resets (`/usage` `meters`/`resets`, the dashboard's allowance card); with it off, per backend. serves: journey:allowance-visible. (`/v1/auth/key`, `/usage`, dashboard; `scripts/test-allowances.mjs`, `scripts/test-resets.mjs`; TESTING.md "Dollar allowances" and section 10 manual)
- **reset-only-by-the-person** ok (synthetic): an operator grants expiring allowance resets, and only the person redeems one on the dashboard, never a key, app token or agent. serves: journey:allowance-visible. (`scripts/test-resets.mjs`, `scripts/test-grant-resets.mjs`)
- **sealed-requests-not-dollars** ok (flag off): the Sealed card keeps request allowance and dollar spending apart, says the allowance is not a dollar budget, and shows unavailable readings as unavailable, never as zero. With the flag on the card drops request stats and points to the shared dollar allowance. serves: journey:allowance-visible. (`scripts/test-sealed-dashboard.mjs`; `scripts/test-resets.mjs`; TESTING.md 2026-10-14 browser label check)
- **exhaustion-explained** ok (synthetic HTTP): a used-up allowance names the API account or app token creator, the reset, and which other tools may still work: the session or weekly meter with `ALLOWANCES_ENABLED` on, the OpenRouter key's daily, weekly or monthly cap with it off. With it on, a tripped OpenRouter key cap is named as BayLeaf's safety ceiling, not the allowance (`npm run test:allowances`). Lifetime caps and other 403s preserve their original meaning. serves: journey:allowance-visible, journey:first-win-teaches-a-limit. (`scripts/test-allowances.mjs`; `scripts/harness-grants.mjs`)
- **trouble-never-mints-budget** ok: provider trouble or a crafted path never hands out a fresh budget: only a confirmed-deleted upstream key is replaced, and the BayLeaf key outlives every provider key. persona: Successor. serves: journey:successor-runs-playbook. (`scripts/harness-grants.mjs` heal checks; `scripts/harness-provision.mjs --live`)
- **cost-teaches-infra** obs: after a month of use, Grad builder can say roughly what a task costs on two models and who is paid. serves: journey:model-choice-for-reasons.

### 8. Leave (platform: Move beyond)
- **disconnect-cleanly** ?: users can disconnect the extension, remove the Sealed plugin pin and log out of any separate standard CLI sign-in. serves: journey:swap-provider-keep-context, journey:take-everything-out. (`llms.txt`; untested)
- **account-ages-out** ok: an account inactive for 18 months is retired with its keys, provider credentials revoked with retries, and Inbox and Room retirements recorded in the same transaction. serves: journey:take-everything-out. (`scripts/test-user-retention.mjs`)
- **delete-my-account-now** gap: a person can delete their API account and every derived provider key themselves, today, without waiting 18 months or emailing the operator. No self-service route exists. serves: journey:take-everything-out.

## Cross-surface journeys

- **Chat to desktop.** Desk setup reads Chat's limits in GETTING-STARTED, installs
  OpenChamber, and adds the extension and signs in (`api:claim-without-pasting` → `api:gui-sign-in-desktop`).
  The border owed an explanation is two-sided: history leaves BayLeaf
  (`journey:history-difference-in-context`) and the off-map defaults stay off
  (`api:off-map-defaults-named`). On the other side: `chat:onward-when-outgrown`
  (Chat says, where it matters, when a desktop app would serve better).
- **Desktop into the sandbox.** Once keyed, a desktop agent pushes files or runs
  commands in the same sandbox Chat's Code Sandbox uses. The API hands over at the
  personal key; Campus Pass is refused there. See `sandbox:sandbox-home-on-phone`,
  `sandbox:key-prerequisite-way-through`.
- **Work while away.** A keyed agent creates an Inbox through `/inboxes` and checks it
  later (`journey:work-while-away`). The API owns identity and the facade; storage of
  content is Inboxes' and must be stated there: `inbox:storage-boundary-before-creation`.
- **Class activity.** An App builder creates a Room through `/rooms` and, if the page
  needs inference, issues a narrow app token (`api:narrow-token-for-others`) or relies
  on campus keyless access (`api:campus-availability-before-spending`). See
  `rooms:participant-told-at-the-door`.
- **Pouch on the API.** Pouch rides Campus Pass or a pasted or claimed key into Sealed
  (`api:sealed-only-ciphertext`), shows the Sealed allowance (`pouch:A6`), and installs
  local models from the mirror (`api:weights-from-campus-mirror`). Pouch teaches the
  attestation the API only relays (`pouch:T1`).
- **Out to one's own machine.** Grad builder moves from the API to a local model via
  the HF mirror or another provider, keeping `AGENTS.md` and skills
  (`api:plain-provider-path`, `api:disconnect-cleanly`, `journey:inference-to-own-machine`).

## Pins

Tests or documented checks that look like pins of prototype detail. Labeled here, not changed.

- pin: `test-docs.mjs` asserts exact operation counts (16 computer-use, 20 Inboxes
  operations); adding a route fails a docs test without any need being affected.
- pin: `test-docs.mjs` matches literal prose in `llms.txt` (for example "pin a
  known-working OpenRouter provider on every request"); the need is that pinning is
  documented, not that sentence.
- pin: `test-docs.mjs` asserts the plain Scalar shell has no header ("Keep the
  original plain Scalar shell"); a taste decision, not a reader need.
- pin: `test-claim-curl.mjs` fixes the curl argv shape, including the retained
  `/unix` start suffix the docs call compatibility metadata.
- pin: `test-sealed-models.mjs` asserts exact key order of curated entries.
- pin: TESTING.md section 14 expects the literal "N of 100 requests used today" card
  text (flag off) and the meter wording (flag on).
- stale pin: TESTING.md's real-browser sandbox fixture still clicks `#openchamber-start`
  and expects six service cards, although hosted OpenChamber was retired on 2026-11-28.

## Upward

*Merged into [../JOURNEYS.md](../JOURNEYS.md) on 2026-11-28; kept here as the record of what this map reported.*

**(a) Platform stories this surface should serve but does not**
- `journey:operator-capability-legible`: the API is where it matters most, and a Reviewer
  cannot check which revision is deployed or that Observability is still off. A public
  deployed-version-to-commit mapping would make the posture checkable.
- `journey:allowance-visible`: Standard cap explanations are covered by
  api:exhaustion-explained; upstream-wide outages are separate.
- `journey:take-everything-out`: no self-service account deletion (`api:delete-my-account-now`).
- `journey:borders-named-consistently`: the API's own vocabulary drifts: "Standard",
  "plaintext" and "OpenRouter lane"; "app token", "grant" and "temporary inference token";
  "Campus Pass" and "keyless". A shared glossary is needed before border tests can
  assert consistent names.
- `journey:can-say-where-prompt-went`: nothing in desktop onboarding helps a person say
  afterwards that prompts go laptop → BayLeaf → OpenRouter → a named provider.

**(b) Proposed new platform stories**
- `exhaustion-explained-in-place`: on every metered surface, running out names the
  allowance, its reset and what still works.
- `agent-self-onboards-from-docs`: an agent, including a small on-device model, sets up
  a working client from published agent-facing docs alone (AX playtest).
- `shared-pool-said-plainly`: wherever a pooled allowance applies (Campus Pass per network
  address), people learn that others' use counts against theirs.
- `credential-scope-before-handing`: before giving a credential to an app, agent or
  class, its holder sees what it can do, for how long, and on whose allowance.
- `weights-without-third-party`: open-weight model files can be fetched from campus
  infrastructure without contacting a third party.
- `upstream-failure-legible`: when an upstream provider fails, the person sees which one
  and what still works, rather than a generic error.

**(c) Platform-map claims this reading contradicts**
- Section 4 passage "Chat → API key" and `journey:issue-and-revoke-key` ("Chat → API"):
  keys are not issued from Chat. The real passages are guide → terminal claim → browser
  approval, and landing → API dashboard.
- `journey:oncampus-no-setup` lists Campus Pass on the API: true for scripts, browser apps
  and Pouch, but the recommended desktop setup always needs sign-in and a key.
- Terrain row "API Sealed ... teaches L-data (attestation)": the API relays attestation;
  OpenCode verifies it invisibly. Pouch teaches it; the API does not.
- Terrain row "Desktop ... trust root the user's machine plus BayLeaf, stores local files
  only": OpenChamber's out-of-box model and classification providers are off-map peers
  that can receive conversation excerpts; the row should name them.
- Section 7 lists "Desktop onboarding" as a separate unmapped product; its onboarding is
  served by this Worker and mapped here (Connect a client).
- Stale API docs found in passing: TESTING.md notes a 15-minute sandbox auto-stop (now a
  one-hour idle pause); HF-GATEWAY.md's exposure table still names hosted OpenChamber.
