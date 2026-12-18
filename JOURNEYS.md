# BayLeaf platform journeys

*Internal design document. Auditors are welcome to read it; it is written for the
operator and the operator's agents. Draft, 2026-11-28.*

This is the world the journeys happen in. Product story maps (such as
[pouch/JOURNEYS.md](pouch/JOURNEYS.md)) describe what one surface does for one
visit; this document describes who lives on campus, what they want, what changes
in them as they use AI, and which surfaces carry them there. Its job is to anchor
test suites in people's needs rather than in the accidental details of early
prototypes: a test that cites a story here should survive a rewrite of the
surface it runs against.

Four layers, each generative for the next:

1. **World:** the situation BayLeaf exists in, and its power relations.
2. **Factions:** groups with shared interests, leverage and stances. Personas are
   drawn from factions; they are not invented one by one.
3. **Literacy:** the change in people (and agents) that use produces. This is the
   dimension BayLeaf is actually trying to move; the surfaces are means.
4. **Terrain:** the surfaces, their borders and the passages between them.

Then a cast of seed personas, a platform backbone with permanent story slugs, the nesting
rule for product maps, and rules for deriving tests.

Disciplines in play: participatory design and HCI (personas, story maps),
curriculum design (literacy progressions), political economy and STS (factions,
leverage), software testing (deriving suites from stories), and agent experience
(AX) for the agents who are also inhabitants.

## 1. World

UC Santa Cruz in the mid-2020s. Generative AI arrived as consequential but normal
technology, sold to universities mostly as seat licenses and integrated assistants
by a few firms whose terms (retention, training, pricing, roadmap) the campus does
not set. Faculty, students and staff use those products individually, often on
personal accounts, with uneven understanding of where their data goes. Campus
governance (ITS, the Academic Senate, privacy and accessibility offices, UCOP
procurement) moves slowly and reasonably fears both adoption and refusal.

BayLeaf is a faculty-operated counterplatform inside that situation: one situated
response among others (critique, organizing, policy, refusal), which makes
alternative terms concrete. Those terms, which every journey should respect:

- **ZDR everywhere, ZOA where possible.** Inference retains nothing; the API carries
  no standing operator access to content; Sealed carries only ciphertext. Chat
  (history), Sandboxes (files), Inboxes (received mail and webhooks) and Rooms
  (participant logs) store content by design, outside that posture, and must say
  so at the moment someone crosses into them.
- **Open weights preferred, proprietary bounded.** The API lane is open-weight only.
- **Sufficiency, not scale.** Allowances and rate limits are features: they make
  cost (financial and ecological) legible.
- **Revisable and answerable.** Users can see the source, request changes, and
  organize (BLUGs). The operator reads issues.
- **Leaving is a journey, not churn.** Moving to one's own models, another
  platform, or informed refusal counts as success if it is chosen knowingly.

The world's standing tensions, which journeys should surface rather than resolve
by fiat: capability vs. privacy; convenience vs. legibility; individual
productivity vs. collective bargaining power; the operator's privileged position
vs. the platform's claims about operator access; a bus factor of one.

## 2. Factions

A faction is a group whose members share interests, fears, leverage and a stance
toward AI and toward BayLeaf. Members differ in literacy; factions differ in
power. Most real people belong to more than one.

| Faction | Wants | Fears | Holds (leverage) | Stance toward BayLeaf |
|---|---|---|---|---|
| **Students** (undergrad and grad) | help that fits their work and budget; to not be accused | integrity charges, surveillance, being left behind, cost | numbers, tuition politics, word of mouth | enthusiasts to refusers; most never hear of it |
| **Instructors** (faculty, lecturers, TAs) | course-fit tools, integrity they can explain, less clerical work | deskilling students, extra labor, policy whiplash | syllabus authority, course groups, Senate voice | curious to hostile; TAs carry the labor |
| **Researchers** | analysis help under IRB, consent and data-class rules | data leaving the protocol, irreproducibility | grants, data, protocols | want guarantees they can cite |
| **Staff** | relief from repetitive work, clear permission | violating policy unknowingly, job loss | operational knowledge, unions | cautious; often the most practical users |
| **Campus governance** (ITS/CISO, privacy, accessibility, Senate, UCOP procurement) | defensible risk, accessibility, procurement compliance | breach, liability, precedent | review, approval, contracts, shutdown | reviewed and permitted, not adopted |
| **Organized critics** (labor, environmental, abolitionist, disability-justice and refusal positions) | accountability, refusal as a legitimate choice, material limits | normalization, extraction, enclosure of teaching labor | collective action, public argument | some see a useful counterexample, some see co-optation |
| **Vendors** (frontier labs, integrated-suite sellers) | seats, data, lock-in, mindshare | open alternatives eligible for procurement | money, defaults, bundling | rival frame; BayLeaf exists partly to keep alternatives eligible |
| **Upstream providers** (OpenRouter, Tinfoil, Daytona, Cloudflare, Tavily, DigitalOcean) | paying customers | abuse, cost overruns | terms of service, uptime, price | dependencies; each a trust boundary (politics/DEPENDENCIES.md) |
| **Peer builders** (other campuses, open-source projects) | reusable patterns, shared fixes | duplicated effort | code, comparison (politics/LANDSCAPE.md) | allies and reference points |
| **Operator and contributors** (Adam, collaborators, future maintainers) | a platform that outlives its founder | bus factor, burnout, misrepresentation | deploy rights, which is exactly the power the ZOA posture constrains | builders |
| **Outsiders** (people reached by someone else's workflow: email senders, webhook callers, link participants without accounts) | not to be surprised by what was kept about them | silent collection | almost none, which is why they need stating | mostly unaware BayLeaf exists; often the largest population on a surface |
| **Agents** (models inside Chat, Pouch, OpenChamber, the sandbox, cloud agents) | clear context, recoverable errors, legible tools | ambiguity, silent failure, token waste | the actions they take on people's behalf | inhabitants; judged by AX |

Rules for using factions:

- Every persona names one primary faction. Stories that only make sense for one
  faction say so.
- Governance, critics and auditors are users, not obstacles: their journeys
  (verify a claim, find the retention policy, refuse) get story IDs too.
- When a story helps one faction at another's expense, name the trade in the story.

## 3. Literacy (the magic)

The surfaces are physical; what they do to people is mostly cognitive and social.
Literacy here is several dimensions that grow separately, not one ladder.

| Dimension | Asks | Early | Later |
|---|---|---|---|
| **L-use** Operational | Can I get useful work out of it? | asks one-shot questions | decomposes tasks, iterates, delegates |
| **L-judge** Epistemic | When should I believe it? | trusts fluent text | verifies against sources, recognizes failure shapes, knows when not to use it |
| **L-data** Privacy and trust | Where does what I type go, and who can see it? | does not ask | places data by class (P1–P3) on the right surface; reads ZDR vs. ZOA vs. stored history correctly |
| **L-env** Context and environment | What shapes the agent's behavior? | default prompt only | writes system prompts, AGENTS.md, skills; picks files, tools and sandboxes deliberately |
| **L-infra** Infrastructural and political | Who runs this, at what cost, on whose terms? | it is "the AI" | names providers, models, costs, dependencies and power; compares vendors and counterplatforms |
| **L-commons** Communal and pedagogical | Can I help others and change the platform? | solitary use | teaches, runs or joins a BLUG, files grounded requests, contributes skills or use cases |

Stages, applied per dimension (a person can be a Shaper in L-env and a
Newcomer in L-data):

1. **Newcomer:** has heard of it, or not; no working model of it.
2. **User:** gets results on one surface with defaults.
3. **Practitioner:** chooses among surfaces, models and tools for reasons.
4. **Shaper:** changes the environment: prompts, skills, project folders, keys.
5. **Steward:** leads themselves and others; organizes, teaches, builds for others,
   or argues for and practices refusal.

Rules of the magic:

- **Informed refusal is a Steward outcome**, not a failed journey. A journey that
  ends with "I understand this well enough to decline it here, and I can explain
  why to my students" is complete.
- **Literacy is mostly not testable by automation.** Stories that claim to move a
  dimension are marked **obs** (needs observation of people: playtests, BLUG
  notes, interviews) unless the surface property behind them can be checked.
- **Surfaces should teach at their borders.** The moment someone crosses a border
  (enabling a toolkit, issuing a key, approving an egress) is where the platform
  owes them a true, short explanation. These moments are testable.
- **Agents have literacy too.** For an agent, L-env is knowing its tools and
  namespace, L-data is knowing what leaves the pouch, L-judge is recovering from
  errors. AX playtests measure it.

## 4. Terrain

Surfaces, with who can reach them, which trust root they sit under, what they
store, and which literacy they demand or teach.

| Surface | Reach | Trust root | Stores content? | Demands | Teaches |
|---|---|---|---|---|---|
| **Landing** bayleaf.dev, blog, markdown docs | anyone | none | no | nothing | L-infra, L-data (claims) |
| **Chat** chat.bayleaf.dev | CILogon identities asserting a `ucsc.edu` email; first sign-in creates an account (on and off campus alike) | BayLeaf (operator can read history), DigitalOcean (database and backups) | yes, history, attachments, account | L-use | L-use; L-data mostly through the agent and the guides, not the interface |
| **Chat toolkits** web, Code Sandbox, Google Workspace, course groups | opt in per chat, or access by group | BayLeaf plus the named upstream | varies | L-use | L-env; L-data only where the agent explains |
| **API** api.bayleaf.dev, Campus Pass, keys | campus network keyless for scripts, browser apps and Pouch; keys from the dashboard or a terminal claim; the desktop setup always uses a key | BayLeaf, no standing access | no content; metadata and model verdicts | L-env, L-infra | L-infra (models, allowances, providers) |
| **API Sealed** | same | attested Tinfoil enclave | no; ciphertext only | L-data | little by itself: the API relays attestation and clients verify it silently; Pouch is where attestation is shown |
| **Desktop** OpenChamber/OpenCode on the API | own computer | the user's machine plus BayLeaf, plus the app's own default model and classification providers (off-map, can receive conversation excerpts) | local files only (on BayLeaf's side) | L-env | L-env (AGENTS.md, skills, git) |
| **Sandboxes** sandbox.bayleaf.dev, hosted by Daytona | UCSC sign-in; API key for direct management; Campus Pass refused | BayLeaf, Daytona, Cloudflare (preview gateway) | yes: files, installed software, agent conversations, app settings, paused process memory | little to enter, L-env to work | L-env, L-data, L-infra (pause, retention, named upstreams) |
| **Pouch** pouch.bayleaf.dev | anyone; Sealed via Campus Pass or key | browser, BayLeaf Sealed, or localhost | in the browser only; approved egress can store on Sandboxes or Inboxes; BayLeaf sees metadata | L-use (L-env for delegation and agent graphs) | L-data (egress, trust roots, attestation), L-env, L-infra |
| **Inboxes** | owners via the API, app-token holders for chosen inboxes, and anyone who sends | BayLeaf, Cloudflare | yes, received mail and webhooks, exact bytes | L-env (no human management interface) | L-env (receiving while away, separate from acting), L-data |
| **Rooms** | owners via the API (desktop or hosted OpenCode Web); participants by link, no account | BayLeaf, Cloudflare | yes, room logs (presence is not kept) | L-env, L-data | L-commons (building for others), L-data |
| **Direct integrations** Canvas, Google Workspace from a local agent | own credentials | the user's machine and the campus service | no BayLeaf copy | L-env, L-data | L-data (credential scope) |
| **Status, telemetry status, source** | anyone | none | aggregate only | L-infra | L-infra (verifying claims) |
| **Commons** GitHub issues, BLUGs, support email | anyone | none | public issues | L-commons | L-commons |
| **Off-map** vendor chatbots, Canvas built-ins, personal accounts | everyone | vendors | yes | nothing | what BayLeaf is compared against |

Borders (where BayLeaf owes an explanation), in [LANGUAGE.md](LANGUAGE.md) terms:
on the campus network (Campus Pass) vs. off campus (sign in for an API key);
signed out vs. signed in (Chat account or API account); API key vs. app token;
transient vs. stored; kept only on your device vs. kept by a host; Standard
(plaintext) vs. Sealed (encrypted to the enclave); BayLeaf vs. your browser,
your own machine, an upstream or a campus service; in the pouch vs. leaves the
pouch; private vs. shared or public; BayLeaf-selected model vs. personal
endpoint; BayLeaf vs. off-map.

Passages (handoffs between surfaces that journeys rely on): landing → Chat;
landing → API dashboard → key; guide → terminal claim approved in a browser → key
on the desktop; Chat Code Sandbox ↔ Sandboxes (same workspace; created on
Sandboxes, only found and woken from Chat); Chat → desktop (GETTING-STARTED);
desktop or hosted OpenCode Web → Inboxes and Rooms, with off-map legs (GitHub
Pages, Canvas, a CDN) for the static apps Rooms serves; any surface → commons;
any surface → leaving. Getting Started points to Pouch as an account-free
alternative to Chat; the landing page still has no direct Pouch or Inboxes entry.

## 5. Seed cast

Personas are generated as **faction × literacy profile × home terrain × situation**
(device, time, data class, network). This seed cast is for coverage, not
completeness; add personas by the same recipe. Product maps keep their own,
more specific personas and map them here (section 7).

| Persona | Faction | Literacy profile (notable) | Home terrain | Situation |
|---|---|---|---|---|
| **First-year** | Students | Newcomer across the board; uses a vendor app on a phone | off-map, then Chat | phone, between classes, worried about integrity rules |
| **Lab** | Students | User in L-use, Newcomer in L-data | Pouch, Chat | borrowed computer, 40 minutes, leave nothing behind |
| **Returning student** | Students | Practitioner in L-use, User in L-data; holds a key | Pouch, Chat, own phone | small edits on files they already have, often on a flaky connection |
| **Skeptic** | Instructors | Practitioner in L-judge and L-infra, Newcomer in L-use | landing, commons | wants to decide a course policy, not to adopt |
| **Course builder** | Instructors | Practitioner in L-use, rising in L-env | Chat course groups, Canvas | setting up AI for a class this quarter |
| **TA** | Instructors | User to Practitioner | Chat, desktop | grading load, front line of student questions |
| **Interviewer** | Researchers | Practitioner in L-data (IRB), User in L-use | Pouch, desktop | recordings under a consent protocol |
| **Grad builder** | Students / Researchers | Shaper in L-env | API, desktop and git (sandbox as staging, since it is deleted when idle and built by hand) | writing a research tool on open weights, needs reproducibility |
| **Analyst** | Staff | User in L-use, cautious in L-data | Chat, Pouch | messy exports, recurring report, unclear permission |
| **Reviewer** | Governance | Steward in L-data and L-infra, little L-use | landing, source, status | verifying a security, privacy or accessibility claim |
| **Organizer** | Critics | Steward in L-infra and L-commons | commons, landing | assessing whether to engage, refuse, or demand terms |
| **Peer builder** | Peer builders | Steward in L-infra, Shaper in L-env | source, API | another campus deciding what to copy |
| **Successor** | Operator and contributors | Shaper in L-env, Newcomer to this codebase | repo, ops playbooks | inheriting BayLeaf when the founder steps back |
| **Agent** | Agents | varies by model size, down to on-device small models | every surface | context window, tools, and errors are its whole world |

## 6. Platform backbone

One person's arc across months, not one visit. Status markers follow the Pouch
convention: **ok** (built and tested), **?** (built, untested against this story),
**gap** (missing), plus **obs** (literacy outcome, needs observation of people).
Statuses below are first-pass readings of the documentation, not an audit; the
first job of a test-derivation pass is to correct them.

`Hear → Arrive → Trust → First win → Deepen → Cross borders → Shape → Build for others → Lead → Move beyond`

The arc is a tendency, not a track. Stages can co-occur and recur: an instructor
who decides on an AI-free course and writes a policy explaining why is in Lead
and Move beyond at once. Each story is filed under its primary stage and lists
any others as `also:`.

**Story identifiers.** Each story has a semantic slug (`offcampus-way-in`), unique
within this file and cited from elsewhere as `journey:<slug>` (product maps use
their own prefix, as in `pouch:D10`). The slug names the need, never the stage,
persona or surface, so a story can move between stages, gain personas or change
surfaces without being renamed. Slugs are permanent: if a story's meaning
changes, retire it (strike it through, with a note pointing to its replacement)
and mint a new slug; never reuse one. Every cited slug must exist here, which a
lint can check.

### Hear
- **hear-by-name** ?: a First-year hears about BayLeaf from a syllabus, TA or friend and can find it by name. Getting Started links to Pouch; the landing page still has no direct Pouch or Inboxes entry. (landing:choose-by-need, search; rooms:found-by-request-words)
- **what-it-is-and-isnt** ?: a Skeptic finds in one page what BayLeaf is, who runs it, what it stores and does not, and what it is not (not ITS-adopted, not a vendor). (landing, README; sandbox:sandbox-explained-before-signin, rooms:fit-and-misfit-stated)
- **politics-stated-plainly** gap: an Organizer finds BayLeaf's political position and its unresolved tensions stated plainly, not as marketing. (politics/POSITION.md exists; linkage from landing unaudited)
- **heard-from-peers** obs: people hear of BayLeaf through BLUGs and colleagues, not only through the operator. also: Lead

### Arrive
- **oncampus-no-setup** ?: on the campus network, a person gets a useful answer without signing in or creating anything. True for scripts, browser apps and Pouch through Campus Pass; not for Chat (first sign-in creates an account) or the recommended desktop setup (always a key). (api:keyless-on-campus, pouch:A2)
- **offcampus-way-in** ?: off campus, the reason something is unavailable is clear, and so is the way in. (api:offcampus-reason-and-way-in, chat:non-campus-told-why, pouch:A3)
- **borrowed-computer-no-trace** ?: a Lab persona on a borrowed computer can work and leave nothing behind. Chat never points such a person to Pouch, the surface built for it. (pouch:L3) also: Move beyond
- **arrive-on-phone** ?: arrival works on a phone. (chat:chat-on-phone, sandbox:sandbox-home-on-phone, rooms:join-from-phone-anywhere; pouch Phone persona)
- **arrive-accessibly** ?: arrival is accessible: keyboard, screen reader, contrast, reflow. Conformance reports cover the landing page, Chat and the API; none covers Pouch, Sandboxes or Rooms, and Inboxes has no human interface to audit. (politics/VPAT-*.md; chat:chat-accessible, sandbox:sandbox-home-accessible)
- **agent-self-onboards-from-docs** ?: an agent, including a small on-device model, sets up a working client from the published agent-facing docs alone. (api:small-agent-self-onboards, api:agent-orients-from-llms-txt, sandbox:agent-finds-orientation)
- **outsiders-know-terms** gap: people outside BayLeaf whose data someone's workflow collects (email senders, webhook callers, participants who join by link without an account) can find what is stored about them and who can read it. Today the builder is told, the outsider is not. (rooms:participant-told-at-the-door, inbox:senders-learn-nothing) also: Trust

### Trust
- **storage-stated-truly** gap: on every surface, a person can find what is stored, for how long, and who can read it. Local tests cover the owner entry copy for Sandboxes, Inboxes and Rooms, and PRIVACY.md describes Chat recovery copies and Pouch. The participant’s own entry notice for Rooms remains open. (chat:storage-answer-in-conversation, sandbox:operator-access-stated, inbox:storage-boundary-before-creation, rooms:participant-told-at-the-door)
- **history-difference-in-context** ?: the Chat/API difference in stored history is stated where it matters, not only in the privacy notice. (chat:off-the-record-chat) also: Cross borders
- **claims-independently-verifiable** ?: a Reviewer can verify the strongest claims independently: open-weight enforcement, Sealed ciphertext, no content logging, status history. Pouch's releases are recorded in Sigstore's public log from `pouch-v1` on, so a saved copy can be checked without BayLeaf (pouch/RELEASES.md, #138); nothing checks the copy nobody saves. (pouch:T2, api:sealed-only-ciphertext, api:open-weights-only, api:forged-attestation-refused)
- **operator-capability-legible** gap: a Reviewer can verify what the operator *could* do, not only what the operator says it does (deploy rights vs. ZOA posture). A public mapping from deployed revision to commit would make the API posture checkable. (api:operator-power-stated, sandbox:operator-access-stated, rooms:owner-powers-named)
- **docs-match-behavior** gap: what people and agents read about a surface matches what it does. Drift was found on every surface during the first mapping pass (2026-11-28); the shared cause is procedure and dated evidence interleaved in the same documents. (api:contract-matches-behavior, rooms AX 05)
- **warned-before-loss** gap: before stored work is deleted for inactivity, or a storage policy changes, the person is told in time to take it out, and the clock is explained in their terms. BayLeaf has no way to send mail or notifications itself (Inboxes only receives); the few notices so far, such as the one when automatic deletion began, were emails the operator wrote by hand. An outbound channel, or a deliberate decision against one, comes first. (chat:inactivity-warned, chat:policy-change-in-time, sandbox:warned-before-deletion)
- **history-kept-only-by-me** ?: a person can keep working history that only their own device holds, and knows that device's limits (extensions, other users of it). (pouch:L1–L3)
- **isolation-is-not-safety** obs: a person can say that a separate computer protects their laptop, but not the files they put there from the software they run there.
- **shared-pool-said-plainly** ?: wherever a pooled allowance applies (Campus Pass per network address, Chat limits across models), people learn that others' use counts against theirs. (pouch:A6)
- **can-say-where-prompt-went** obs: L-data: users can say, in their own words, where their prompt went (for the desktop: laptop, BayLeaf, OpenRouter, a named provider).

### First win
- **first-class-task** ?: a First-year finishes a real task for a class in one sitting with the Basic model. (chat:first-answer-from-basic)
- **export-to-checked-result** ?: an Analyst turns an export into a checked result without uploading raw data elsewhere. (pouch:DB1–DB4; pouch:D19 in the Analyst section)
- **result-comes-with-recipe** ?: a result arrives with the script that reproduces it, so it can be checked, rerun and handed on. (pouch:DB1–DB4)
- **recordings-stay-on-device** ?: sensitive audio or video is transcribed without leaving the computer, and the person can tell it did not. (pouch:TR1–TR5) also: Cross borders
- **try-before-install** ?: a person tries unfamiliar software, especially an agent, on a separate computer before installing it on their own, then installs it knowingly or declines. (sandbox:install-something-else, sandbox:decline-with-reasons) also: Move beyond
- **canvas-rescue** ?: a Course builder rescues a real Canvas problem. (USE-CASES.md)
- **first-win-teaches-a-limit** obs: the first win teaches one true thing about limits (a wrong answer caught, an allowance seen).

### Deepen
- **toolkit-tradeoff-at-toggle** gap: enabling a toolkit (web, sandbox, Workspace) explains, at that moment, what it trades for capability. In Chat the guide and the agent explain it, not the toggle. (chat:tradeoff-shown-at-toggle; GETTING-STARTED "Privacy and Capability") also: Cross borders
- **personal-system-prompt** ?: a user writes a personal system prompt and sees it change behavior. (chat:personal-prompt-applies) also: Shape
- **allowance-visible** gap: a person can see their allowance and what running out means on every metered surface. Local tests cover API allowance refusals and the Chat account’s pooled request-limit message; Chat still has no pre-limit meter. Pouch shows Sealed usage, and agents in Sandboxes can inspect the shared API allowance. (pouch:A6, chat:allowance-before-limit, api:allowance-visible-keyed, api:exhaustion-explained, sandbox:allowance-from-inside)
- **cost-legible** gap: a person can learn what a resource or shared activity costs, in money and load, in each state (awake, paused, stopped) and before running it for a class, and why the platform chose the trade. (sandbox:idle-cost-legible, api:cost-teaches-infra; Rooms prices room-hours in QUALIFICATION.md but shows no builder)
- **compute-on-purpose** gap: machines are created, woken or kept awake only by a deliberate action the person can name; looking never costs compute or renews retention. Held on the Sandboxes home; broken by read-only sandbox requests from Pouch, which wake the VM. (sandbox:looking-costs-nothing, sandbox:status-never-wakes)
- **model-choice-for-reasons** ?: a user can pick a model for a reason and find out, in one step, what that model is and who serves it, even when the model cannot name itself. (chat:which-model-am-i-talking-to, api:curated-defaults-no-silent-substitution)
- **upstream-failure-legible** ?: when an upstream provider fails, the person sees which one and what still works, rather than a generic error.
- **work-survives-network-loss** ok: when the network drops, files, editing and local tools keep working, nothing is lost, and the person knows exactly what needs the network. (pouch:F1–F3, LH7)
- **heavy-download-asked-first** ?: anything large or licensed is fetched only after the person sees its size, source and license, and can remove it. (pouch:F4)
- **untrusted-input-handled** ?: agents treat content written by third parties (mail, webhooks, fetched pages, room logs) as data, and report embedded requests instead of acting on them. (inbox:content-is-data-not-instructions, inbox:agent-resists-injected-mail, sandbox:untrusted-text-marked)
- **manage-without-agent** gap: every owner-facing capability an agent can drive has a human path of equal power, or the absence is a recorded sufficiency decision. (inbox:manage-without-a-terminal, inbox:read-without-an-agent, rooms:owner-sees-rooms-without-agent)
- **person-acts-first** ?: when the person and an agent both want to act, the person's action wins and the agent is told why. (pouch:D28)
- **verify-before-relying** obs: L-judge: users verify before relying, and report doing so.

### Cross borders
- **issue-and-revoke-key** ?: a user issues a key (from the API dashboard, or by approving a terminal claim in a browser), understands what it grants, and knows what revoking it breaks. (api:claim-without-pasting, api:revoke-and-reissue, api:revoke-says-what-breaks)
- **credential-scope-before-handing** ?: before giving a credential to an app, agent or class, its holder sees what it can do, for how long, and on whose allowance, including the choice between one shared token on the hander's allowance and a prefilled token link each person redeems on their own. (api:narrow-token-for-others, rooms:app-token-least-power, sandbox:app-folder-grant-bounded)
- **chat-to-desktop** ?: a user moves from Chat to the desktop, installs OpenChamber, points it at the API, and opens a project folder. (chat:onward-when-outgrown, api:gui-sign-in-desktop; GETTING-STARTED "Desktop Apps")
- **choose-sealed-knowingly** ?: on the API and the desktop, a user chooses Sealed over plaintext for sensitive work and can tell they did. (In Pouch there is no plaintext lane; its choice is between trust roots.) (api:sealed-is-a-separate-choice, api:sealed-both-halves-stated)
- **egress-approved-and-recorded** ?: in → out of the pouch: every egress is approved, and the transcript records what left. Browser evidence covers web search only. (pouch:D10, pouch:TM7)
- **public-link-least-power** ?: a link that will be projected, recorded or posted carries the least power that works, dies on schedule, and its consequence is told to the person, not only the agent. (rooms:public-link-least-power, sandbox:public-link-consequence-said)
- **personal-endpoint-crossing** ?: bringing one's own model endpoint into a hosted surface leaves the platform's inference promise, and the surface says so. (chat:personal-endpoint-border)
- **weights-without-third-party** ?: open-weight model files can be fetched from campus infrastructure without contacting a third party. (api:weights-from-campus-mirror)
- **direct-integration-own-credentials** ?: a local agent reaches Canvas or Google Workspace directly with the user's own credentials and no BayLeaf copy. (api:direct-integration-setup; DIRECT-INTEGRATIONS.md)
- **borders-named-consistently** ?: at each crossing, the surface names the border in shared terms. [LANGUAGE.md](LANGUAGE.md) is adopted; the retired-terms check covers public entry copy and local journey tests cover selected refusals. Paths outside that check still need audit.

### Shape
- **steer-with-agents-md** ?: a Grad builder writes AGENTS.md and skills that steer an agent, and keeps the project in git. (sandbox:instructions-travel-to-desktop; GETTING-STARTED)
- **course-fit-without-operator** gap: a Course builder configures a course-fit model or group without operator labor per course. Only prompt editing is self-service; groups, rosters, models and Canvas and GitHub credentials are set up by the operator. (chat:course-setup-self-service) also: Build for others
- **course-data-boundary-legible** ?: participants in an instructor-run agent can see what the instructor's credentials let it read. (chat:course-exposure-known, chat:course-reads-stay-in-course) also: Trust
- **agent-that-teaches** ?: a desktop user sets up an agent to help them learn rather than do the work for them. No learning-oriented profile exists in Pouch. (GETTING-STARTED "Set Up Your Agent to Help You Learn")
- **transcript-as-editable-document** ?: a user edits and branches a conversation to practise the context work that vendor apps hide. (chat:conversation-is-editable, pouch:D12)
- **work-while-away** ?: things arrive while the user is away (an Inbox receives a callback or email) and are found and acted on later. The receiving half works; the "since last time" half lacks a remembered cursor in clients. (inbox:receive-while-everything-off, inbox:catch-up-after-return, inbox:new-since-last-check)
- **reception-separate-from-action** ?: a person understands that something can arrive without anything acting on it, and decides explicitly what, if anything, will process it later. (inbox:reception-wakes-nothing, sandbox:no-work-while-away-said)
- **delegated-work-visible** ?: a person can see, steer and stop every agent working on their behalf, and stopping means nothing more is sent. (pouch:D16, pouch:S1–S5, pouch:D29)
- **explain-agent-behavior** obs: L-env: users explain why their agent behaves as it does.

### Build for others
- **class-activity-by-link** ?: a TA builds a small static class activity with shared state on Rooms, and students join by link. Owner flow, links, join, convergence, freeze, export and expiry are tested; a full room at the published presence limits stayed up in production on 2026-12-17; with the rate limiter changed, a production rerun on 2026-12-18 refused no presence message sent at the published rate; appends in a full room stalled on some connections when one home laptop held about 190 of its sockets and not when a datacentre machine held them, which rules out a delay common to all recipients and does not locate the fault; many devices behind one campus NAT are untested. (rooms:class-in-one-call, rooms:join-without-account, rooms:whole-class-presence-holds)
- **shared-skill-works-unchanged** ?: a Shaper shares a skill or project folder that works for a colleague unchanged, including across surfaces (desktop skills into Pouch is untested).
- **rerunnable-open-weight-tool** ?: a Grad builder publishes a tool on open weights that others can rerun at known cost. (api:reproducible-provider)
- **participant-exposure-known** ?: a builder can tell, before sharing, what their participants' data exposure will be. Rooms and Inboxes tell the builder in their contracts; Sandboxes explains public links to the agent, not the person. The participant's side is **outsiders-know-terms**. (rooms:storage-outside-zdr-stated, inbox:storage-boundary-before-creation) also: Trust
- **graded-work-goes-elsewhere** ?: activity substrates are not records; graded or official work goes to the institution's systems, and builders are told so. (rooms:graded-work-elsewhere)
- **transcript-as-coursework** ?: AI-assisted work is submitted with its process, and graders can read what the agent saw and did. (chat:submit-transcript-as-work, chat:grader-sees-process) also: Lead

### Lead
- **blug-outlives-operator** gap: a BLUG forms, meets, and survives without the operator. (BLUGS.md; none active yet)
- **group-request-traceable** ?: a group files a grounded request and can see what happened to it. Pouch has no route to issues or support. (chat:request-from-chat; BLUGS.md, GitHub issues, SUPPORT.md private route)
- **use-case-becomes-recipe** ?: a user contributes a use case that becomes a recipe for others. (USE-CASES.md "Contributing") also: Build for others
- **course-policy-with-reasons** obs: an Instructor sets and explains a course AI policy with reasons drawn from their own use or refusal. also: Move beyond (when the policy is refusal; see **informed-refusal**)
- **successor-runs-playbook** ?: a Successor runs a routine operation from a playbook alone. (.agents/skills/bayleaf-ops-router)
- **structured-literacy-path** gap: a structured way to build human literacy exists beyond prose guides. (the `training/` site listed in AGENTS.md is not on disk)

### Move beyond
- **take-everything-out** gap: a user takes everything with them and closes the door: files, transcripts, keys revoked, account data deleted. Pieces exist; missing are self-service API account deletion (Chat deletion is by email), a whole-sandbox export (conversations and settings live outside the workspace folder), and key revocation from Pouch. (chat:export-everything, chat:close-account-by-request, api:delete-my-account-now, sandbox:whole-sandbox-export, inbox:export-exact-portable, rooms:any-holder-exports, pouch:L1, pouch:O1–O3)
- **commons-exportable-by-participants** ?: any participant can take the shared thing with them, so the commons does not depend on the owner's goodwill. (rooms:any-holder-exports, rooms:export-needs-no-bayleaf)
- **inference-to-own-machine** ?: a user moves inference to their own machine with as little change to their workflow as possible. Pouch's Localhost provider has no subagents, and Local Network Access from the deployed origin is untested. (pouch:LH1–LH10; OpenCode provider config)
- **swap-provider-keep-context** ?: a user swaps BayLeaf for another OpenAI-compatible provider and keeps their AGENTS.md and skills. (api:plain-provider-path, api:disconnect-cleanly)
- **informed-refusal** obs: a person decides not to use AI for some work and can explain why. (sandbox:decline-with-reasons, inbox:decline-knowingly) also: Lead (when they explain it to others)
- **pattern-copied-elsewhere** ?: a Peer builder copies a pattern to another campus from the public repo and docs. (inbox:run-it-yourself) also: Lead
- **platform-handed-on** gap: BayLeaf itself can be handed to an institution or a successor (politics/ACCOUNTS.md bus-factor work).

## 7. Product maps nest here

A product map (one surface, one visit, built features) lives in that product's
directory as `JOURNEYS.md` and follows the Pouch format: place in the world,
people, entrances/returns/exits, backbone, cross-surface journeys, pins, and
upward findings. To nest:

1. **Map personas to factions and seed cast.** Each product persona names a
   faction and, if one fits, the seed persona it specializes.
2. **Map its backbone to platform stories.** Each product story names the
   platform stories it serves (`serves: journey:<slug>`). A product story serving
   none is a smell (feature without a need); a platform story no product serves
   is a gap here.
3. **Cite across levels** as `pouch:D10` from here, and
   `journey:egress-approved-and-recorded` from there. Product maps may keep their
   own ID schemes; new ones should prefer permanent slugs too.
4. **Keep detail down.** Implementation evidence (test names, dates, screenshots)
   belongs in the product map, or better in a sibling `evidence/` file, not here.
5. **Report upward.** A product map's "Upward" section lists platform stories it
   should serve but does not, proposed new platform stories, and platform claims
   it contradicts. Merging those here is part of every mapping pass.

| Map | Prefix | Stories (first pass, 2026-11-28) |
|---|---|---|
| [chat/JOURNEYS.md](chat/JOURNEYS.md) | `chat:` | 55 |
| [api/JOURNEYS.md](api/JOURNEYS.md) (includes desktop onboarding and the HF gateway) | `api:` | 40 |
| [sandbox/JOURNEYS.md](sandbox/JOURNEYS.md) | `sandbox:` | 46 |
| [inbox/JOURNEYS.md](inbox/JOURNEYS.md) | `inbox:` | 45 |
| [rooms/JOURNEYS.md](rooms/JOURNEYS.md) | `rooms:` | 56 |
| [pouch/JOURNEYS.md](pouch/JOURNEYS.md) (positional IDs, frozen; some repeat, so cite with the section) | `pouch:` | about 150 |
| [landing/JOURNEYS.md](landing/JOURNEYS.md) | `landing:` | 5 |
| [commons/JOURNEYS.md](commons/JOURNEYS.md) | `commons:` | 4 |

The landing and commons maps start with documentation readings; their stories
need user-facing qualification.

## 8. Deriving tests

The point of this document. A test is anchored in a need when it would still be
the right test after the surface under it were rewritten.

- **Check citations.** `python3 scripts/check_journeys.py` fails when a cited
  `prefix:id` is not defined in its map, or a slug is defined twice.
- **Cite a story.** Every journey test names a story slug (and a product story if
  one exists). A test with no story is either an implementation test (fine, but
  labeled so) or a sign a story is missing.
- **Assert what the persona perceives or relies on**, not how the surface does it:
  "the off-campus reason is stated and the way in is one action away", not "the
  button has id `signin`". Trust stories assert the property ("only ciphertext
  leaves"), checked from outside where possible.
- **Borders are the richest test sites.** Every crossing in section 4 should have
  a test that the explanation shown is present, true and short, on every surface
  that crosses it.
- **Personas parameterize runs.** Device, network, data class and literacy
  profile become test fixtures: phone width, off-campus network, private window,
  screen reader, small on-device agent.
- **Agents run journeys too.** For each stage, an AX playtest with a small and a
  large model, reporting where the agent got lost (see the `rooms/ax/` reports and
  `pouch/notes/agent-stories-draft.md`).
- **obs stories get instruments, not assertions:** a BLUG notes template, a
  playtest protocol, a short self-assessment (issue #64). Their evidence goes in a
  sibling `evidence/` file, not here.
- **Pins are not needs.** When a prototype behavior is tested only because it
  exists today, label the test `pin:` so a rewrite may delete it without debate.

## 9. Open questions

- Is literacy six dimensions, or fewer that we can actually observe?
- Should a stage be allowed to regress (a Practitioner who stops verifying)?
  Probably yes, and some journeys are about recovering it.
- Which factions do we under-serve on purpose (sufficiency), and where is that
  written down?
- Where does the off-map terrain enter the tests: comparison stories ("why not
  just use the vendor app?") with honest answers?
- The shared vocabulary now exists as [LANGUAGE.md](LANGUAGE.md) (proposed,
  2026-11-28). When it is adopted, the border names in section 4 should be
  rewritten in its words.
- Is agent-only management of Inboxes (and largely Rooms) a sufficiency choice?
  If so, record it; if not, it is **manage-without-agent**.
- Separating procedure from dated evidence across `*/AGENTS.md`, `TESTING.md`,
  `DESIGN.md` and `QUALIFICATION.md` looks like the main remedy for
  **docs-match-behavior**. Worth one cross-surface pass.
