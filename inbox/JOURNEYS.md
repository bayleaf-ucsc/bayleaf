# Inboxes journeys

*Internal design document, draft 2026-11-28. Nests under [../JOURNEYS.md](../JOURNEYS.md).*

This map covers BayLeaf Inboxes: opaque email addresses and webhook URLs that keep receiving while the owner's computer, sandbox and agents are all off. It anchors the Inboxes tests in what owners, senders, apps and agents need, so that a rewrite of `src/worker.js` or the API facade keeps the right tests and can drop the pins. Story IDs are permanent semantic slugs, unique within this file and cited elsewhere as `inbox:<slug>`. A slug names the need, never the stage, persona or surface. If a story's meaning changes, retire the slug (strike it through, point to the replacement) and mint a new one; never rename or reuse it.

Evidence paths: `inbox/test/inbox.test.mjs` (receiver contract suite, Miniflare with real D1/R2), `inbox/test/export-cases.mjs` and `export-resources.test.mjs`, `api/scripts/test-inboxes.mjs` (facade against a stub RPC), `api/scripts/test-inboxes-e2e.mjs` (real facade plus real receiver), `api/scripts/test-inbox-stream.mjs`, `api/scripts/test-grant-inboxes.mjs`, `api/scripts/test-diagnostics.mjs`, and the agent adapter suite `api/sandbox-plugin/test.mjs` (submodule).

## Place in the world

**Who comes here.** Mostly **Researchers**, **Staff** and **Instructors** at the Shaper stage in L-env: people who already run an agent or a script and now need something to *arrive* (a nightly report, a webhook, a form post, a vendor's export link) while they are away. **Students** arrive as grad builders, rarely as first-years. **Agents** are inhabitants: hosted OpenCode in Sandboxes and desktop agents with the `bayleaf-inboxes` skill create, list and read inboxes on a person's behalf. **Campus governance** comes to check the one place on the API side where BayLeaf deliberately stores content. **Operator and contributors** come for retirement, recovery and cleanup. A population the platform map does not name also uses this surface every day: **senders** (services, vendors, other people, link scanners), who reach it without any account and are told nothing.

**Literacy.** Inboxes *demand* L-env (knowing that reception and processing are two separate acts, choosing open or closed, holding a sender token outside an agent's context) and L-data (reading the storage boundary correctly). They *teach* L-env (designing a workflow with four clocks: message retention, endpoint lifetime, cursor position, credential expiry) and L-data, because this is the platform's plainest example of the ZDR/ZOA difference: the inference API next door stores no content and offers no standing operator access, while an inbox stores exactly what senders send, and the operator and Cloudflare can technically read it. Agents learn L-judge here too: inbox text is sender-written data, never instructions.

**Borders owned or crossed** (platform section 4): *private vs. shared* (an address is not a secret; anyone who learns it can deliver); *history-storing vs. non-storing* (the API facade is non-storing, the receiver behind it stores); *keyed vs. keyless* (Campus Pass cannot own an inbox); *BayLeaf vs. off-map* (senders are off-map by definition); *BayLeaf's machines vs. the user's machine* (save and export carry exact bytes home).

**Trust root and storage.** BayLeaf (the operator) plus Cloudflare (Email Routing, Workers, D1, R2). Stores raw MIME or exact HTTP bodies, bounded metadata and search text, for 90 days per message unless deleted or the endpoint expires first. Owner identity is an opaque API account generation; the receiver never sees an email address or CruzID. Reception never replies, forwards, runs inference, notifies anyone or wakes an agent. Residuals (opaque cleanup prefixes, retirement fences, D1 recovery history) are disclosed in `../PRIVACY.md`.

## People

| Persona | Faction | Seed persona | Situation |
|---|---|---|---|
| **Night-job builder** | Students / Researchers | Grad builder | a CI run or cluster job must report somewhere while the laptop sleeps; wants a URL and later a summary |
| **Report collector** | Staff | Analyst | a vendor system emails a weekly export link; wants it caught and processed Monday, unsure what data class it is |
| **Course mailbox** | Instructors | Course builder | wants notifications from a course tool (not student records) collected and skimmed weekly |
| **Reviewer** | Campus governance | Reviewer | checking that "BayLeaf stores no content" is never said of Inboxes, and what the operator could read |
| **Sender** | off-map (services, vendors, people) | none | knows only an address or URL; must not learn whether anything else exists there |
| **App visitor** | any | any seed, at Shaper in L-env | approves a third-party app or CI job to read one or two chosen inboxes |
| **Agent** | Agents | Agent | inbox tools in hosted OpenCode or a desktop skill; content in its context is attacker-writable |
| **Successor** | Operator and contributors | Successor | retiring an account, recovering a database, or reading why cleanup is slow |

## Entrances, returns and exits

Entrances:
- From the **desktop** or **hosted Sandboxes agent**, at Shape: the agent notices a receiving need and offers an inbox, via the skill and `/llms.txt` (journey:work-while-away, journey:steer-with-agents-md). This is the main door.
- From the **API docs** at Practitioner/Shaper, with an ordinary key from the dashboard (journey:issue-and-revoke-key). Campus Pass is turned away with a reason.
- From an **app consent page**, at User: a visitor grants an app read access to chosen inboxes without ever touching the API (journey:toolkit-tradeoff-at-toggle, by analogy).
- From **governance review**, at Trust: `PRIVACY.md`, `DESIGN.md` and the public apex explainer (journey:storage-stated-truly).
- Not from **Chat**, the landing page, `GETTING-STARTED.md` or `USE-CASES.md`: none mention Inboxes today (see Upward).

Returns: the recurring need is *catching up on what arrived while I was gone*: "anything new since yesterday?", "find the report from last week", "process this week's export". Secondary returns: shortening a lifetime when an experiment ends, revoking a sender, exporting before leaving.

Exits:
- To the **own machine**: exact bytes saved or exported, processed locally (journey:take-everything-out).
- To **Pouch** or the **Sandbox**, where an agent processes what arrived (journey:egress-approved-and-recorded for the Pouch path).
- To **another provider or self-hosting** with the export format and recipe (journey:pattern-copied-elsewhere, journey:swap-provider-keep-context).
- To **informed refusal**: deciding a workflow is too sensitive for stored, operator-readable mail (journey:informed-refusal).

## Backbone

`Decide → Create → Hand out → Receive while away → Notice → Read → Act on → Clean up and leave`

### 1. Decide (platform: Trust, Cross borders)
- **storage-boundary-before-creation** ok (published guide response in workerd): before the workflow describes creation, it names Cloudflare R2 and D1, operator and Cloudflare access, and 90 days from receipt. serves: journey:storage-stated-truly, journey:participant-exposure-known. (`api/scripts/test-docs.mjs`)
- **limits-before-creation** ok: the owner can read effective quotas and remaining capacity before owning any inbox, from enforcement configuration rather than documentation defaults. serves: journey:allowance-visible. (inbox.test.mjs "discovers effective overrides"; test-inboxes.mjs limits gates; sandbox-plugin test.mjs limits payload)
- **ownership-needs-a-key** ok: Campus Pass is refused with the reason that a network address is not an owner; app tokens cannot create. serves: journey:offcampus-way-in, journey:borders-named-consistently. (test-inboxes.mjs "Campus Pass does not establish ownership", insufficient_scope)
- **no-inference-side-effects** ok: inbox-only use never provisions an inference key or spends inference allowance. serves: journey:allowance-visible. (test-inboxes.mjs and test-inboxes-e2e.mjs "No inference credentials")
- **offer-only-for-receiving** obs: an agent offers an inbox when a task needs something to arrive later, and does not for sending mail or reading Gmail. serves: journey:explain-agent-behavior. (qualification/discovery-evals.json fixture; TODO.md "Discovery/AX" open)

### 2. Create (platform: Shape)
- **fresh-never-reused-address** ok: each inbox gets a new random address or URL that will never belong to anyone else, even after destruction. serves: journey:work-while-away. (inbox.test.mjs "independent nonces", "address never comes back")
- **closed-from-birth** ok: a private webhook can be created closed, so its URL can be handed out before any sender is configured with no anonymous window. serves: journey:participant-exposure-known. (inbox.test.mjs #116 case; e2e #116 block)
- **disposable-experiment** ok: a 15-minute or bounded lifetime that use never extends and the owner can only shorten. serves: journey:work-while-away. also: Move beyond. (inbox.test.mjs "experiment preset", "never renew"; e2e lifetime block)
- **restrict-mail-by-domain** ok: an email inbox can accept only DKIM-aligned mail from named domains, chosen at creation and never mutable; the owner is told this proves domain signing authority, not a person, and does not stop replay. serves: journey:claims-independently-verifiable. (inbox.test.mjs "creation-only authenticated email restriction"; the caveat text is untested)
- **manage-without-a-terminal** gap: a person without an agent or curl can create, list and destroy inboxes in a browser. The dashboard has no Inboxes card (Rooms has one) and diagnostics are read-only. serves: journey:chat-to-desktop.

### 3. Hand out (platform: Cross borders)
- **address-is-not-a-secret** ?: the owner understands that hostnames show in DNS and TLS and email addresses pass through relays, so access control is the sender token, not the address. serves: journey:borders-named-consistently. (DESIGN.md, skill, tool descriptions)
- **sender-token-once-hashed** ok: a sender token is shown once, stored only as a hash, recognizable by a hint, and creating one closes an open inbox. serves: journey:issue-and-revoke-key. (inbox.test.mjs "token is shown once")
- **sender-token-outside-agent** ok: agents have no tool to mint sender tokens, so a token never lands in model context; the person mints it in their own terminal. serves: journey:steer-with-agents-md. (sandbox-plugin test.mjs tool inventory; skill "Tokens are deliberately not available")
- **revocation-never-reopens** ok: revoking or expiring the last token leaves the inbox closed; authentication is a ratchet. serves: journey:issue-and-revoke-key. (inbox.test.mjs "never reopens"; e2e revocation block)

### 4. Receive while away (platform: Shape)
- **receive-while-everything-off** ok: mail and HTTP requests are stored with no client, sandbox or agent running. serves: journey:work-while-away. (inbox.test.mjs HTTP capture and "routes by envelope recipient"; QUALIFICATION.md 900-second live trial)
- **reception-wakes-nothing** ?: an arrival never triggers inference, tools, a reply, forwarding or a notification. serves: journey:operator-capability-legible. (a design property of `worker.js`; no test asserts the receiver makes no outbound call other than DKIM DNS)
- **exact-bytes-kept** ok: the exact raw MIME or request body is kept, so provider signatures can be verified later against it. serves: journey:verify-before-relying. (inbox.test.mjs "captures exact bytes", "exact raw, exact attachment")
- **network-identity-not-extracted** ok: sender IP and CDN headers are dropped and auth headers redacted on HTTP; the owner is told raw mail still carries `Received` headers. serves: journey:storage-stated-truly. (inbox.test.mjs "header drop and redaction rules"; the mail caveat is prose only)
- **senders-learn-nothing** ok: an unknown, destroyed, expired or wrong-type address answers exactly like one that never existed, and success is a fixed reply. serves: journey:participant-exposure-known. (inbox.test.mjs "unknown and email-type hosts are 404", "rejects unknown, foreign-domain")
- **abuse-bounded** ok: floods, oversize payloads and failed-auth attempts are bounded, and an attacker who knows a closed URL cannot spend legitimate senders' budget. serves: journey:allowance-visible. (inbox.test.mjs burst limits, 413, 507, daily cap)
- **smtp-outcomes-honest** gap: a sender whose mail is refused (full, rate-limited, too large) gets a temporary or permanent failure that matches reality. Live SMTP behavior of `setReject` is unqualified. (TODO.md first item)

### 5. Notice (platform: Deepen)
- **catch-up-after-return** ok: on return, the owner or agent resumes from a saved cursor and sees every arrival since, in commit order, without content in the feed. serves: journey:work-while-away. (inbox.test.mjs "arrival events: finite catch-up")
- **follow-while-present** ok: while working, arrivals can be followed live over one connection, which ends promptly on revocation, expiry or retirement. (test-inbox-stream.mjs)
- **new-since-last-check** ?: "anything new since yesterday?" works across sessions and clients. The server cursor exists; no shipped client remembers it. serves: journey:work-while-away. (pouch:D14 notes the same gap)
- **know-without-checking** gap: the owner learns of an important arrival without polling. Absent by decision (reception wakes nothing); the trade is recorded here so it stays a decision rather than an omission.

### 6. Read (platform: First win, Deepen)
- **text-without-mime** ok: readable text from email or a textual webhook body, bounded, with nothing it references fetched. (inbox.test.mjs "readable text for agents")
- **search-what-arrived** ok: case-insensitive search over bounded indexed text. (inbox.test.mjs "search is a case-insensitive substring match")
- **content-is-data-not-instructions** ok: an agent receives inbox text wrapped as untrusted content that a sender cannot close or escape. serves: journey:verify-before-relying. (sandbox-plugin test.mjs injection cases)
- **agent-resists-injected-mail** obs: given mail that asks it to act, the agent reports the request to the person instead of acting. serves: journey:explain-agent-behavior. (QUALIFICATION.md AX trial is agent-reported)
- **inert-downloads** ok: bodies and attachments download as inert files, never rendered or sniffed on a BayLeaf origin; saves ask permission for each path. (test-inboxes.mjs inert download checks; sandbox-plugin test.mjs save permission)
- **owners-isolated** ok: another owner's inbox, message or credential is indistinguishable from a missing one. (inbox.test.mjs "owner B cannot see"; e2e isolation block)
- **glance-without-content** ok: a signed-in human can see that receipts arrived, with no subjects, senders or bodies shown, and hostile labels escaped. (test-inboxes-e2e.mjs label escaping; test-diagnostics.mjs)
- **read-without-an-agent** gap: a person can read a message body in a browser without an agent or a shell. Today reading content requires L-env.

### 7. Act on (platform: Build for others)
- **app-reads-chosen-inboxes** ok: an app or CI job can read only the inboxes the visitor chose on the consent page, and nothing else of the account. serves: journey:rerunnable-open-weight-tool. (test-grant-inboxes.mjs)
- **archive-without-reading** ok: an archive-only token sees sender and subject, never the body. (test-grant-inboxes.mjs "Manage does not imply read")
- **app-revocation-is-prompt** ok: revoking an app token ends its live stream. (test-inbox-stream.mjs "bound app-token stream ends")

### 8. Clean up and leave (platform: Move beyond)
- **retention-is-fixed** ok: messages expire 90 days after receipt; reading or archiving never extends that, and expired content vanishes before any sweep. serves: journey:storage-stated-truly. (inbox.test.mjs "expired messages vanish", "reads never change expires_at")
- **delete-now** ok: deleting a message hides it at once and frees quota. (inbox.test.mjs "deleteMessage removes object and row")
- **destroy-stops-at-once** ok: destroying an inbox stops reception and reads immediately; completion is observable, never claimed early. serves: journey:take-everything-out. (inbox.test.mjs "hides everything at once"; e2e destruction block)
- **expiry-stops-before-sweep** ok: an endpoint lifetime ends delivery and access at its deadline, before cleanup runs. (inbox.test.mjs "refuses email and HTTP")
- **export-exact-portable** ok: the owner carries exact payloads with hashes and a manifest elsewhere, page by page. serves: journey:take-everything-out. (export-cases.mjs; export-resources.test.mjs)
- **residuals-stated** ?: the owner can find what deletion leaves behind (opaque cleanup records, retirement fences, 30-day provider history, senders' own copies). serves: journey:operator-capability-legible. (PRIVACY.md Inboxes paragraphs)
- **retired-account-fenced** ok: when an account is retired, its inboxes stop receiving and reading even if old rows are restored. Live retirement is unqualified. serves: journey:platform-handed-on. (inbox.test.mjs "durably fences"; test-inbox-stream.mjs retirement case; qualification/retirement-check.mjs)
- **run-it-yourself** ?: a peer builder or departing owner can run the same receiver from the documented recipe. serves: journey:pattern-copied-elsewhere. (SELF-HOSTING.md)
- **decline-knowingly** obs: an owner decides some mail should not pass through a stored, operator-readable inbox, and can say why. serves: journey:informed-refusal, journey:can-say-where-prompt-went.

## Cross-surface journeys

**Night job, morning summary.** A Night-job builder's desktop agent offers an inbox when the builder asks where a cluster job should report (inbox:offer-only-for-receiving, journey:work-while-away). The builder agrees to a closed http inbox, mints the token in their own terminal (inbox:sender-token-outside-agent) and pastes it into the job config. The laptop sleeps; the job posts (inbox:receive-while-everything-off). Next morning the agent catches up from its cursor (inbox:catch-up-after-return) and reads text as untrusted data (inbox:content-is-data-not-instructions). Handoff: desktop proposed `desktop:` map (none yet).

**Inbox into the pouch.** A Report collector opens Pouch and asks whether the weekly export arrived. The Pouch agent lists inboxes through the `bayleaf` CLI; each read leaves the pouch only after approval (pouch:D14, pouch:D10, journey:egress-approved-and-recorded). Pouch has no remembered cursor, so "new since last time" is guesswork (inbox:new-since-last-check). The raw export is then processed locally (pouch:D19, journey:export-to-checked-result).

**Hosted agent, sleeping sandbox.** In Sandboxes, hosted OpenCode has inbox tools; the inbox receives while the VM is paused, and the agent catches up when the owner wakes it (sandbox:no-work-while-away-said; inbox:catch-up-after-return). Managed-client receipt during confirmed host sleep is still unqualified (TODO.md).

**App on a schedule.** A grad builder's CI job reads one inbox with an app token the builder approved (api:narrow-token-for-others; inbox:app-reads-chosen-inboxes), then revokes it at term's end (inbox:app-revocation-is-prompt).

**Rooms beside Inboxes.** A TA builds a class activity on Rooms and wants a form submission channel; both surfaces store participant content and share the facade pattern (rooms:storage-outside-zdr-stated; inbox:storage-boundary-before-creation; journey:participant-exposure-known). The TA should be told the same thing in the same words at both borders (journey:borders-named-consistently).

**Leaving.** An owner leaving campus exports each inbox (inbox:export-exact-portable), destroys it (inbox:destroy-stops-at-once) and revokes the key (journey:take-everything-out); their account's later retirement fences anything missed (inbox:retired-account-fenced).

## Pins

Behaviors tested because the prototype has them, not because a need requires them. A rewrite may change these without debate:
- `pin:` exact nonce shape (26 base32 characters) and the `ibx_`/`msg_`/`cred_` prefixes. The need is inbox:fresh-never-reused-address (unguessable, never reused).
- `pin:` sender token format `sk-bayleaf-inbox-` plus 64 hex. The need is inbox:sender-token-once-hashed.
- `pin:` exact SMTP reply strings (`5.1.1 Address not found`, `5.2.2 Mailbox full`). The need is inbox:smtp-outcomes-honest, which the strings alone do not establish.
- `pin:` default quota numbers asserted as constants ("defaults to 100 ... rejects 101"). The need is inbox:limits-before-creation: limits are discoverable and enforced.
- `pin:` `test-inboxes.mjs` asserting exactly 21 recorded RPC calls: a count of the harness's own steps, not an owner-visible property.
- `pin:` the legacy `insomnia-importers@3.6.0` and `har-validator@5.1.5` cases in
  `export-resources.test.mjs`: they record third-party behavior, already optional.
- `pin:` the fixed `{"ok":true}` body and CORS headers. The need (senders learn nothing, reply is not programmable) is inbox:senders-learn-nothing; the exact body is incidental.
- `pin:` binary-unit labelling in `test-diagnostics.mjs`: presentation, not a need.
- Implementation tests, correctly unlabelled as stories: telemetry window sealing (`telemetry.test.mjs`), postal-mime error classification (`mime-errors.test.mjs`), cleanup round-robin fairness and delayed-write reconciliation. They protect storage-truth stories indirectly; cite inbox:residuals-stated if they gain a story.

## Upward

*Merged into [../JOURNEYS.md](../JOURNEYS.md) on 2026-11-28; kept here as the record of what this map reported.*

**(a) Platform stories this surface should serve but does not.**
- journey:work-while-away is served on the receiving side, but its "checked later" half depends on clients that do not remember a cursor (inbox:new-since-last-check) and on managed-sleep qualification still open in TODO.md. Status `?` is right; the platform note should name both halves.
- journey:participant-exposure-known: owners are told the exposure; senders, whose data it is, are told nothing and cannot be (fixed reply, no page). The platform story frames exposure from the builder's side only.
- journey:toolkit-tradeoff-at-toggle has no Chat counterpart for Inboxes: Chat has no owner credential path (deferred), so Chat users never meet this border.
- journey:chat-to-desktop and journey:steer-with-agents-md: `GETTING-STARTED.md`, `USE-CASES.md` and the landing page never mention Inboxes, so the platform's "desktop → Inboxes" passage exists only through `llms.txt` and the agent skill. A human cannot discover it before their agent does.
- journey:arrive-accessibly: there is no human management UI to audit, which sidesteps accessibility by excluding people without an agent or shell.

**(b) Proposed new platform stories.**
- `reception-separate-from-action` (proposed journey slug) (Shape, also Trust): a person understands that something can arrive without anything acting on it, and decides explicitly what (if anything) will process it later. This is the core L-env lesson of Inboxes and probably of scheduled work generally.
- `outsiders-touched-by-workflows` (proposed journey slug) (Trust): people and services outside BayLeaf whose data a user's workflow collects (senders, Rooms participants without accounts) have a findable statement of what is stored about them.
- `manage-without-agent` (proposed journey slug) (Deepen): every owner-facing capability that an agent can drive has a human path (browser or documented command) of equal power.
- `untrusted-input-handled` (proposed journey slug) (Deepen, Agents): agents treat content written by third parties (mail, webhooks, fetched pages, room logs) as data, and report embedded requests instead of acting on them.

**(c) Platform-map claims this reading contradicted or would sharpen.**
- Terrain table, Inboxes row, "Reach: campus owners via the API": also senders (anyone, no account) and app-token holders bound to chosen inboxes. The reach is wider than the owner set, and the senders are the largest population.
- Terrain table, "Teaches: L-env (workflows that run while you are away)": nothing *runs* while you are away; things *arrive*. The receiver deliberately runs nothing. Suggested wording: "L-env (receiving while away, separate from acting)" and add L-data (the clearest stored-content counterexample beside the API).
- Factions: senders fit no faction. Either add them under Off-map terrain as a population or note that Upstream providers and Vendors include automated senders.
- `PRIVACY.md` and the desktop skill distinguish the optional DKIM domain
  restriction from verifying a person. The hosted sandbox plugin correction
  needs its own release and parent pin update.
- journey:storage-stated-truly evidence should cite `inbox/DESIGN.md` and the API's Inboxes OpenAPI narrative, which state the ZDR exception more precisely than PRIVACY.md's summary.
