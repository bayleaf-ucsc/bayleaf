# Rooms journeys

*Internal design document, draft 2026-11-28. Nests under [../JOURNEYS.md](../JOURNEYS.md).*

This map describes what BayLeaf Rooms does for the people who build with it, the
people who join by link, and the agents who do most of the building, so that Rooms
tests can be anchored in needs rather than in the spike's accidental details. It
follows the Pouch format ([../pouch/JOURNEYS.md](../pouch/JOURNEYS.md)). Stories have
permanent semantic slugs, unique within this file, cited from elsewhere as
`rooms:<slug>`. A slug names the need, never the stage, persona or surface. If a
story's meaning changes, retire the slug (strike it through, point to the
replacement) and mint a new one; never rename or reuse one.

Evidence names files under `rooms/worker/test/` unless another path is given. The
local suite (`spike.mjs`, `prod.mjs`, `browser.mjs`, run by `npm test` or by hand)
runs against wrangler on Miniflare. The `prod-*.mjs` and `restore-drill.mjs` drivers
are operator-run against production or a local drill; their dated results are in
[QUALIFICATION.md](QUALIFICATION.md). `test-rooms` means `api/scripts/test-rooms.mjs`
(the owner facade against a stub Worker).

## Place in the world

**Who comes here.** *Instructors* (Course builders and TAs) arrive with a class
activity in mind: a shared board, a poll, a co-edited transcription, dots on a
projected slide. *Students* arrive twice over: most as participants who never learn
the word "Rooms", a few as builders. *Researchers* (Grad builders) come for
co-editing or shared state in a research tool without running a server. *Agents*
do the owner work: in practice an agent in desktop OpenCode or hosted OpenCode Web
reads a skill, provisions rooms and writes the app. *Campus governance* and
*Organized critics* come to check two claims: that stored content is described
truly, and that "the commons does not depend on the owner" means something. The
*Operator and contributors* come for retirement, expiry and the kill switch.
*Upstream providers* matter here more than on the inference surfaces: Cloudflare
holds the stored content, and the builder's app usually depends on GitHub Pages and
a CDN such as esm.sh.

**Literacy.** Rooms *demands* L-env (an agent, a key, a hosted page, the owner plane)
and, from builders, more L-data than the platform table admits: choosing scopes per
link, pseudonymous labels, keeping graded work and rosters out. It *teaches*
L-commons (building something others use) and a specific piece of political
literacy: BayLeaf relays, it does not arbitrate (DECISIONS.md item 2), and the
authority that remains (quotas, credentials, freeze, redact, delete) is named rather
than hidden. Participants are asked for almost no literacy at all, which is the
point and also the risk: they cross a storage border without being told by BayLeaf
(see **participant-told-at-the-door**).

**Borders it owns or crosses** (platform section 4): *private vs. shared* (a
capability link turns a private plan into a shared space; Rooms owns this border);
*history-storing vs. non-storing* (Rooms stores content, outside the API's ZDR/ZOA
posture, on the same `api.bayleaf.dev` host that otherwise stores none); *keyless
vs. keyed* (owners need a key, sandbox credential or `rooms.*` app token; Campus Pass
is refused; participants need only a link); *BayLeaf's machines vs. off-map*
(GitHub Pages, Canvas messages for links, esm.sh); *signed in vs. not*
(participants never sign in).

**Trust root and storage.** BayLeaf and Cloudflare. Each room is one Durable Object
holding its log (JSON entries or Yjs updates), label, credential labels, scopes,
expiries and SHA-256 digests of secrets; a D1 index holds owner (an opaque account
generation, never an email), label, codec and times. Presence is relayed in memory
and never stored. The operator and Cloudflare can technically read room content
(PRIVACY.md). Rooms end at a fixed expiry: 30 days by default, at most 90 ahead;
use never renews it.

## People

| Persona | Faction | Seed persona | Situation | What they need most |
|---|---|---|---|---|
| **Board TA** | Instructors | TA, Course builder | desktop OpenCode with a key, a GitHub account, a section of 30 next week | a live board students join from a Canvas link, gone by the end of the week, no server to babysit |
| **Lecturer** | Instructors | Course builder | 120-person recorded lecture, phones joining by projected QR code, all quarter | anonymous real-time signals, nothing kept, a link that is harmless once recorded |
| **Transcriber** | Students | First-year, Lab | phone or lab computer, opens a link from Canvas, flaky wifi, comes back across days | to join without an account, never lose an edit, see who else is here, take the result away |
| **Grad builder** | Researchers | Grad builder | co-editing or shared state in a research tool, open weights elsewhere | a CRDT room and provider that just work, an export that needs no BayLeaf |
| **Reviewer** | Governance | Reviewer | checking the privacy notice against the system | what is stored, who can read it, and whether telemetry and logs carry content |
| **Organizer** | Critics | Organizer | deciding whether "relays, does not arbitrate" is real or rhetoric | proof that participants, not only owners, can take the commons with them |
| **Successor** | Operator and contributors | Successor | inheriting the Worker | retirement, expiry, kill switch and restore that work from the docs alone |
| **Builder agent** | Agents | Agent | a fresh agent with a skill catalog, curl, a key it must not print, and a brief that never says "Rooms" | discovery by request words, a short true contract, a provider instead of 500 lines of sync plumbing, errors it can act on |

## Entrances, returns and exits

**Entrances.**
- From desktop OpenCode or OpenChamber, after **journey:chat-to-desktop** and
  **journey:steer-with-agents-md**: a Shaper in L-env asks their agent for something
  shared, and the catalog skill matches the request words. Stage: Build for others.
- From a hosted sandbox (OpenCode Web), where the plugin skill sanctions owner-plane
  curl with the sandbox credential. Stage: Shape, moving into Build for others.
- From off-map, for participants: a link in Canvas, an email or a projected QR code.
  Stage: Newcomer across the board, and they stay one as far as BayLeaf knows.
- Not from Chat (omitted by decision, QUALIFICATION exposure matrix), not from the
  landing page, and not from Pouch (its CSP allows only `api.bayleaf.dev`).

**Returns.**
- Builders return every term or quarter: activities recur, rooms expire, and the
  next class needs fresh links. The recurring need is a known, cheap setup.
- Participants return across days to the same activity on the same device.
- Owners return to extend, freeze or delete before expiry, by agent or by the
  dashboard card.

**Exits.**
- To the participant's own machine: any credential exports the whole room, and a
  Yjs export rebuilds with plain `yjs` (**journey:take-everything-out**).
- To the institution's record system: graded work is submitted to Canvas or a repo,
  never kept in a room (DECISIONS.md item 7).
- To another platform: the export is JSONL or a Yjs update, so an app can move to a
  self-hosted relay (**journey:pattern-copied-elsewhere**).
- To informed refusal: an instructor who reads that room content is operator-readable
  may keep the activity on paper (**journey:informed-refusal**).
- Account deletion retires every room (**journey:take-everything-out**).

## Backbone

`Recognize the need → Know the terms → Provision → Share links → Join → Work together → Return → Steer the room → Take it out and end`

### 1. Recognize the need (platform: Build for others; also: Shape)
- **found-by-request-words** ?: an agent given "my students should share sticky notes live from a page I host", with no mention of BayLeaf or Rooms, finds the Rooms skill and proposes it. serves: journey:class-activity-by-link. (AX runs 02–05 on draft skill text; the fresh-session discovery check in QUALIFICATION is still pending)
- **no-server-to-babysit** ?: a Board TA gets shared, durable state for a week without writing, paying for or keeping alive a server. serves: journey:class-activity-by-link, journey:work-while-away. (AX 01 vs 02: a 200-line `ws` server on a sandbox with re-expose chores, against none; no test)
- **fit-and-misfit-stated** ?: the skill and contract say what Rooms is not for (grades, rosters, official records, private per-user storage), so a builder rules it in or out before building. serves: journey:what-it-is-and-isnt. (`api/src/routes/docs.ts`, both skills; AX 01 ruled Inboxes out on a clear stated limit, the same mechanism)
- **offered-only-when-real** ok: when Rooms is switched off, agents are not told it exists. serves: journey:storage-stated-truly. (`api/sandbox-plugin/test.mjs` "Rooms skill only with exact true"; test-rooms: disabled flag is indistinguishable from a missing path)

### 2. Know the terms (platform: Trust; also: Cross borders)
- **storage-outside-zdr-stated** ok (published guide response in workerd): before building, the guide names Cloudflare storage, who can read it, and the default and maximum lifetime. serves: journey:storage-stated-truly, journey:participant-exposure-known. (`api/scripts/test-docs.mjs`; participant entry is a separate story)
- **participant-told-at-the-door** gap: a Transcriber opening a link learns, from BayLeaf and not only from the builder's goodwill, that what they add is stored and who can read it. serves: journey:participant-exposure-known, journey:storage-stated-truly. (nothing in `whoami`, the provider or the demo carries a notice; every AX app added its own or none)
- **owner-powers-named** ?: the powers the owner keeps over participants (freeze, revoke, redact, delete, expiry) are named in the contract, so neither side mistakes the relay for a neutral arbiter or a locked vault. serves: journey:operator-capability-legible. (`docs/rooms-v2.md` principle paragraph; untested)
- **no-content-in-telemetry** ok: a Reviewer can check that Rooms telemetry carries no owner, room id, secret, label or presence state. serves: journey:claims-independently-verifiable. (`prod.mjs` low phase: "no owner, room id, secret or presence state in telemetry")
- **no-content-in-logs** ?: the Worker logs no entries, labels, ids, secrets or IPs, and observability is off. serves: journey:claims-independently-verifiable, journey:operator-capability-legible. (config read in the QUALIFICATION checklist; a Reviewer cannot verify it from outside, the same deploy-rights limit as the API)
- **presence-never-kept** ?: cursors, nicknames and "ready" dots exist only while relayed: not in storage, exports or telemetry. serves: journey:storage-stated-truly. (DESIGN.md invariant; telemetry check above; no test inspects storage or exports for presence)

### 3. Provision (platform: Build for others; also: Shape)
- **limits-before-plan** ok: the builder agent reads the enforced limits and current usage first and plans within them. serves: journey:allowance-visible. (`prod.mjs`: getLimits reports lowered limits as enforced)
- **class-in-one-call** ok: one request issues a labelled link per student (up to 100 per room). serves: journey:class-activity-by-link. (`spike.mjs` "bulk credential issue"; `prod.mjs` credential cap)
- **quota-refusal-plain** ok: the 21st room or 101st link is refused with a named reason, and nothing half-made is left behind. serves: journey:allowance-visible. (`prod.mjs`: `limit`, `credential_limit`, no orphan D1 row; concurrent issue races)
- **own-rooms-only** ok: an owner, or an agent holding their key, can touch only their own rooms; foreign and unknown rooms look the same. serves: journey:claims-independently-verifiable. (`prod.mjs` foreign owner; test-rooms)
- **app-token-least-power** ok: a script or CI job can hold an expiring `rooms.read` or `rooms.manage` token instead of the owner key. The trade is stated: `rooms.manage` mints links, so it can effectively read every room. serves: journey:issue-and-revoke-key. (test-rooms; `prod-scopes.mjs` 49/49)
- **owner-key-stays-out** ?: the owner credential never lands in a page, repo, link or transcript; Campus Pass is refused for owner work. serves: journey:issue-and-revoke-key, journey:offcampus-way-in. (Campus Pass 403 in test-rooms and `prod-scopes.mjs`; the "never in a page" part is skill text, untested behaviorally)
- **asked-before-acting** ?: the agent asks before creating, freezing, revoking or deleting. serves: journey:explain-agent-behavior. (skill text only; there is no native approval, unlike Pouch egress)
- **many-rooms-one-kit** gap: an instructor overview over eight group rooms gets one link or kit, not a hand-invented multi-room fragment. serves: journey:class-activity-by-link. (AX 04a, 04b; DECISIONS.md "Open")

### 4. Share links (platform: Cross borders; also: Build for others)
- **link-holds-no-secret-in-source** ok: the secret travels in the URL fragment, the page source is safe in a public repo, and the fragment is scrubbed after reading. serves: journey:class-activity-by-link. (`browser.mjs` "link fragment scrubbed"; `prod-smoke.mjs` link shape)
- **public-link-least-power** ok: a link that will be projected, recorded or put in a QR code can carry presence only, so it cannot write the log. serves: journey:participant-exposure-known. (`spike.mjs` presence-only cannot append; `prod-smoke.mjs`)
- **link-dies-on-schedule** ok: a per-lecture link expires minutes after the lecture, and open sockets on it end then. serves: journey:participant-exposure-known. (`prod.mjs` "a silent socket gets end 'expired' when its credential expires")
- **links-reach-the-right-hands** gap: the builder has a supported way to hand 30 private links to 30 students. serves: journey:class-activity-by-link. (AX 04a; today: Canvas messages or email, off-map, by hand)
- **labels-warned-visible** ?: the builder is told that labels are visible to every participant, so pseudonyms are used. serves: journey:participant-exposure-known. (contract and skill; AX 03 asked for it)

### 5. Join (platform: Arrive; also: Trust)
- **join-without-account** ok: a Transcriber joins with only the link, no sign-in and no cookie. serves: journey:oncampus-no-setup, journey:borrowed-computer-no-trace. (`prod-smoke.mjs` participant plane with `rk_` only; `prod.mjs` public surfaces set no cookie)
- **join-from-phone-anywhere** ?: a participant on a phone on another network joins and co-edits as well as one on campus. serves: journey:arrive-on-phone. (`prod-browser.mjs` used two contexts on one machine; the different-networks check is pending)
- **late-joiner-sees-now** ok: someone who joins late sees the current document, the current slide and who is here. serves: journey:class-activity-by-link. (`spike.mjs` fresh read-only client from `after=0`; `ready` peers snapshot)
- **my-link-says-what-it-can** ok: the app can tell a participant what their link lets them do, and lock the editor if it cannot write. serves: journey:borders-named-consistently. (`spike.mjs` whoami scopes; `browser.mjs` editor locks)
- **full-room-says-so** ok: when a room is at its socket cap, the next person gets a named refusal, not a hang. serves: journey:offcampus-way-in. (`prod.mjs` low phase; `prod-fanout.mjs` 201st socket 429 `room_busy`)

### 6. Work together (platform: First win; also: Build for others)
- **converge-without-arbiter** ok: concurrent edits merge on every screen with no lock or turn-taking, and both contributions survive. serves: journey:class-activity-by-link. (`spike.mjs` concurrent inserts, 600 interleaved edits; `browser.mjs` "both contributions survive")
- **see-who-is-here** ok: carets and names appear for others and vanish when they leave, within seconds. serves: journey:class-activity-by-link. (`spike.mjs` awareness and departure; `browser.mjs` caret labels)
- **trust-only-the-stamp** ok: an app can trust the server-stamped credential label (a slide change only from `projector`) and treat everything else as a claim; co-editing rooms deliberately carry no stamp. serves: journey:verify-before-relying. (`spike.mjs` presence `cred`, redact keeps `cred`, yjs entries carry no `cred`)
- **edit-never-silently-lost** ok: an edit made across a dropped connection arrives once; an edit that can never sync is announced (`diverged`), never dropped silently. serves: journey:class-activity-by-link. (`spike.mjs` abrupt disconnect, 900 KB paste; `prod-browser.mjs` 1.15 MB paste)
- **offline-reload-keeps-edits** gap: unsent edits survive a reload while offline. serves: journey:class-activity-by-link. (`docs/rooms-v2-yjs.md` says they live in memory only)
- **whole-class-presence-holds** ok: a full room (200 people) sending presence at the published rate stays up. serves: journey:class-activity-by-link. (`prod-fanout.mjs` in production 2026-12-17, Worker `a6acbaed`: 200 sockets at a nominal 5/s for 10 s, none closed, all 10 sampled receivers ended with every other sender's final state, each peer refreshed about every 0.6 s; legacy wire and 900 B states also stayed up, refreshed every 3.3 s and 9.6 s. Open edge as of 2026-12-17 (historical; see the rerun at the end of this entry): 53 `presence_rate` refusals against about 10,000 scheduled updates. Traced the same day on an isolated deployment: senders whose original messages went out on time were refused when those messages were handled in bunches (where the bunching arose was not determined), and the test client's retries multiplied the count; the limiter now holds a second of credit. Rerun in production 2026-12-18 UTC, Worker `9e0dc89d`: batches and the legacy wire at 200 sockets and 5/s, and the legacy audience deck, none closed and no `presence_rate` refusal, one run each; `evidence/presence-settling.md`, "Limiter rerun in production". Untested: many devices behind one campus NAT sharing an egress or access link, where a per-address or per-link limit could act on a whole class at once; QUALIFICATION.md, "Measuring fan-out from one client", has the measurement that would test it)
- **lecture-hall-signals-hold** ok: with 150 presence-only phones and a projector, every phone's final tap reaches the projector through a burst of taps, and against the pre-batching build measured from the same client on the same day the projector's median rises by less than the 100 ms tick and its p99 stays within 100 ms in at least 5 of 6 paired runs. serves: journey:class-activity-by-link. (`evidence/presence-settling.md`, 2026-12-17, six interleaved blocks on isolated deployments: every final tap held in all 18 trials; projector median 73 ms before batching, 152 ms after on the legacy wire and 141 ms on batches (paired differences +69 and +54 ms); p99 within +100 ms of the old build in 5 of 6 blocks for each phase on each wire, in 4 of 6 for both phases together on the legacy wire, with single trials as high as 1,428 ms; the old build's tail may be inflated by the test client's retries, so this is the stated criterion met, not equivalence shown. Restated on that date: the earlier wording, "p99 under 200 ms", held on 2026-11-12 (140 and 185 ms) and on neither build on 2026-12-17 (363 to 1,029 ms before batching), so an absolute figure measured from one laptop is not a property of the room)
- **one-copy-recipe** ok: a builder copying the demo's import map gets an editor with one Yjs and one ProseMirror, so collaboration does not break silently. serves: journey:shared-skill-works-unchanged. (`browser.mjs` no "Yjs was already imported", one module file each)
- **plumbing-is-small** ?: with the provider, the builder agent writes about 90 lines of plumbing instead of about 525. serves: journey:rerunnable-open-weight-tool. (AX 04a vs 04b, hypothetical sketches)

### 7. Return (platform: Deepen)
- **come-back-tomorrow** ok: a participant who returns days later on the same device lands in the same room without the link. serves: journey:class-activity-by-link. (`spike.mjs` reload restores; `browser.mjs`)
- **two-links-one-device** ok: a projector link and a student link on one laptop do not overwrite each other. serves: journey:class-activity-by-link. (`spike.mjs` storageKey; AX 05 found the bug)
- **stored-key-stays-home** ok: a stored link key is never sent to a different host. serves: journey:claims-independently-verifiable. (`spike.mjs`, `browser.mjs` base mismatch)
- **forget-this-device** ?: a participant on a shared lab computer can remove the stored link. serves: journey:borrowed-computer-no-trace. (`provider.forget()`, demo button; untested)
- **room-outlives-everyone** ok: the room keeps its state while every browser, sandbox and agent is off, and across a server restart. serves: journey:work-while-away. (`spike.mjs verify`)
- **owner-sees-rooms-without-agent** ?: an owner sees their rooms, codecs and expiry on the dashboard and can extend or delete without an agent. serves: journey:allowance-visible, journey:take-everything-out. (test-rooms dashboard endpoints; real owner login pending)

### 8. Steer the room (platform: Shape; also: Lead)
- **freeze-ends-record-not-talk** ok: freezing stops writes but presence keeps flowing; edits that raced the freeze are kept and sent on unfreeze. serves: journey:class-activity-by-link. (`prod-smoke.mjs` presence in a frozen room; `spike.mjs`; `prod-browser.mjs`)
- **remove-one-person** ok: revoking one link ends that person's sockets and nobody else's. serves: journey:class-activity-by-link. (`spike.mjs` revoked socket ends)
- **remove-one-entry** ok: in a JSON room the owner can tombstone one entry, keeping sequence and attribution; co-editing rooms have no redact, because it would corrupt everyone's document. serves: journey:class-activity-by-link. (`spike.mjs` redact; absence in yjs rooms by contract, not separately tested)
- **extend-before-the-end** ok: the owner moves expiry within 90 days ahead; use never moves it. serves: journey:allowance-visible. (`prod.mjs` updateRoom; test-rooms dashboard extension)
- **replace-a-leaked-link** gap: mid-lecture, a flooded link is rotated without kicking the whole lecture. serves: journey:participant-exposure-known. (deferred as policy, DECISIONS.md item 14)

### 9. Take it out and end (platform: Move beyond; also: Trust)
- **any-holder-exports** ok: any participant, not only the owner, can download the whole room. serves: journey:take-everything-out. (`spike.mjs` participant export; `prod-smoke.mjs`)
- **export-needs-no-bayleaf** ok: a Yjs export rebuilds with plain `yjs`, a JSON export is JSON lines. serves: journey:take-everything-out, journey:pattern-copied-elsewhere. (`spike.mjs`; `prod-browser.mjs`)
- **ends-on-time-for-everyone** ok: at expiry or deletion every socket gets a reason, then the room is gone. serves: journey:take-everything-out. (`prod.mjs` alarm expiry, cron backstop, delete)
- **leaving-campus-retires-rooms** ok: account deletion destroys every room, ends sockets and fences the owner, and a database restore does not resurrect content. serves: journey:take-everything-out. (`prod.mjs` retire; test-rooms ledger; `restore-drill.mjs` 37/37; live retirement armed, not yet recorded)
- **switch-off-cleanly** ok: the operator can switch Rooms off, and retirement still works while off. serves: journey:successor-runs-playbook. (`prod.mjs` off phase; `prod-scopes.mjs`)
- **graded-work-elsewhere** obs: builders keep grades, rosters and real names out and submit graded work to Canvas. serves: journey:course-policy-with-reasons.
- **relay-not-arbiter-understood** obs: a builder can explain, in their own words, what the room decides (order, quotas) and what it leaves to people. serves: journey:explain-agent-behavior.
- **participant-can-say-who-sees** obs: a participant can say who can read what they added. serves: journey:can-say-where-prompt-went.

## Cross-surface journeys

**Desktop to a class activity.** A Board TA, past **journey:chat-to-desktop**, asks
their OpenCode agent for a live board. The agent finds the catalog skill
(**rooms:found-by-request-words**), reads limits (**rooms:limits-before-plan**),
asks before creating (**rooms:asked-before-acting**), issues 30 pseudonymous links
(**rooms:class-in-one-call**) using a key claimed in **api:claim-without-pasting**,
publishes to GitHub Pages and hands the links over in Canvas
(**rooms:links-reach-the-right-hands**, a gap; off-map). Students join on phones
(**rooms:join-without-account**). This is **journey:class-activity-by-link**.

**Hosted sandbox as the owner's workshop.** A Grad builder in OpenCode Web
(**sandbox:agent-knows-where-it-is**) has the plugin skill and the sandbox
credential. The sandbox writes the app and provisions rooms, but the room, not the
VM, holds the state, so the sandbox can stop (**rooms:room-outlives-everyone**).
The handoff gap: the links file and exports start inside the VM, and moving them
to the user's machine has no documented route (AX 03;
**sandbox:download-results**).

**Inboxes and Rooms as one family for people, two contracts for agents.** People
meet "places data accumulates while your agent is away" (DECISIONS.md item 1); a
workflow may collect submissions in an inbox and show them live in a room. The
handoff is the human framing only: **inbox:receive-while-everything-off** and
**rooms:room-outlives-everyone**, under **journey:work-while-away**. AX 03 showed
that merging the agent-facing contracts costs four contradictions.

**Chat to Rooms, by referral only.** A Course builder in Chat asks whether students
can share a board. Chat has no Rooms tool by decision, so the honest path is a
referral to the desktop route (**chat:onward-when-outgrown**; then
**journey:chat-to-desktop**).

**Out to the participant's machine and beyond.** At the end of the week the TA
freezes (**rooms:freeze-ends-record-not-talk**); every student downloads
(**rooms:any-holder-exports**) and grades go to Canvas (**rooms:graded-work-elsewhere**).
A Peer builder can rebuild the export on another relay
(**rooms:export-needs-no-bayleaf**; **journey:pattern-copied-elsewhere**).

**Pouch cannot reach a room.** Pouch's CSP allows only `api.bayleaf.dev`, and its
`bayleaf` CLI covers web, sandbox and inboxes, not rooms. A Pouch agent can neither
own nor join one (**pouch:D10** covers the egress model a future crossing would use).

## Pins

Tests or behaviors that look like pins of prototype detail rather than needs. Label
them `pin:` when touched; do not change them because of this list.

- `prod.mjs` "20 rooms created, the 21st returns limit" and "the 101st credential":
  pins today's numbers. The need (**rooms:quota-refusal-plain**) is that the refusal
  matches what `getLimits` reports; reading the cap from `getLimits` would survive a
  limit change.
- `prod.mjs` rate-limit window `okN >= 45 && okN <= 90` and "failed auth: 30 x 401,
  then 429": pin the token-bucket arithmetic and `REJECT_LIMIT=30`. The need is the
  next check ("a valid credential still works while the reject bucket is empty").
- `spike.mjs` "log compacted: fewer than 200 entries", with `COMPACT_ENTRIES=200`
  injected by `run.mjs`: pins the compaction threshold. The need is that the log
  stays small and the merged state is exact.
- `browser.mjs` "exactly one Yjs module file loaded" matches esm.sh URL shapes by
  regex: pins the CDN's path layout. The need is the absence of the duplicate-Yjs
  warning, already a separate check.
- `browser.mjs` "freeze locks both editors (contenteditable=false)": pins Tiptap's
  DOM. The need is that typing is refused and the banner explains why.
- The `/owner/*` dev shim: the whole local suite reaches the owner plane through an
  HTTP shim that production never serves, while the real RPC path is exercised only
  against a stub in test-rooms. Both call the same `call()`, which keeps this honest,
  but a test that cites a story should prefer the real facade.
- The unversioned `/client/y-bayleaf.js` alias, byte-identical to `@1`: kept because
  the spike shipped it; AX 04b asked for the pinned name only.

## Upward

*Merged into [../JOURNEYS.md](../JOURNEYS.md) on 2026-11-28; kept here as the record of what this map reported.*

**(a) Platform stories Rooms should serve but does not.**
- **journey:participant-exposure-known** is a gap on the participant side, not only
  the builder's: BayLeaf tells the builder, but nothing BayLeaf serves tells someone
  who joined by link (**rooms:participant-told-at-the-door**).
- **journey:allowance-visible**: limits are visible, cost is not. QUALIFICATION
  prices an audience deck at about $0.0025 per room-hour and a saturated room at
  about $1.44, yet no builder sees either, so the sufficiency term in the world
  section is invisible here.
- **journey:arrive-accessibly**: no Rooms story or test covers accessibility of the
  demo or the provider's status signals; the burden falls on every builder.
- **journey:class-activity-by-link** was held back by **rooms:whole-class-presence-holds**,
  which passed in production on 2026-12-17, and again on 2026-12-18 with no
  presence message refused after the limiter change. Appends in a full room
  stalled on some connections when one home laptop held about 190 of the
  sockets. With 190 listeners on a datacentre machine the appends gate passed
  in 3 trials of 3 (no delivery more than 1,000 ms over the fastest delivery
  in that process; the closest was 931 ms, and this is not an end-to-end
  bound), and during the laptop's stalls the other machine had the same
  entries on time. That rules out a delay common to all recipients and does
  not locate the fault (`evidence/presence-settling.md`, "A second vantage").
  #165's closing rule is met as amended (QUALIFICATION.md). **Untested for
  this story:** a class of many devices behind one campus NAT sharing an
  egress or access link (QUALIFICATION.md, "Measuring fan-out from one
  client").

**(b) Proposed new platform stories.**
- **journey:outsiders-know-terms** (Arrive; also Trust): someone who joins a
  shared space by another person's link, without a BayLeaf account, learns what is
  stored and who can read it. Rooms and shared Inboxes addresses both need it.
- **journey:commons-exportable-by-participants** (Move beyond; also Lead): any
  participant can take the shared thing with them, so the commons does not depend on
  the owner's goodwill. This is the Organizer's test of "relays, does not arbitrate".
- **journey:public-link-least-power** (Cross borders): a link that will be
  projected, recorded or posted carries the least power that works and dies on
  schedule.
- **journey:graded-work-goes-elsewhere** (Build for others): activity substrates are
  not records; graded or official work goes to the institution's systems.
- **journey:cost-legible** (Deepen, L-infra): a builder can see what
  a shared activity costs, in money and load, before running it for a class.
- **journey:docs-match-behavior** (Trust, Agents): the contract an agent reads
  matches the running system. AX 05 called drift "a trust ding"; see (c).

**(c) Platform-map claims this reading contradicts or refines.**
- Terrain table, Rooms row: the trust root is "BayLeaf" alone, but stored content
  sits with Cloudflare too (PRIVACY.md names both). "Demands L-env" understates it:
  builders also need L-data (scopes, pseudonyms, what to keep out).
- World section: "Chat stores history by design and says so" is the only named
  exception to non-storage. Rooms and Inboxes also store content by design, on
  hosts reached through `api.bayleaf.dev`, and should be named beside Chat.
- **journey:participant-exposure-known** (gap) is right but mis-aimed: the builder
  can already tell (contract, skill, PRIVACY.md); the missing half is the participant.
- **journey:class-activity-by-link** (?) is better read as mostly ok with one known
  failing case: owner flow, links, join, convergence, freeze, export and expiry all
  have tests, local and production, and the presence overload is recorded, not
  hypothetical.
- Passages: "desktop → Inboxes and Rooms" omits hosted OpenCode Web, a sanctioned
  owner path, and the off-map legs every Rooms journey uses (GitHub Pages, Canvas,
  a CDN).
- Section 7 lists Rooms as "AX reports, no story map"; this file is that map.
- Inside Rooms, docs still contradict the deployed system: `docs/rooms-v2.md` and
  `docs/rooms-v2-yjs.md` say "Not deployed", `worker/README.md` says "Not deployed
  yet", and QUALIFICATION's exposure matrix still names hosted OpenChamber, retired
  2026-11-28. The provider's plain presence mode (`setPresence`) remains
  undocumented outside source comments, as AX 05 found.
