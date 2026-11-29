# BayLeaf Sandboxes journeys

*Internal design document, draft 2026-11-28, nests under [../JOURNEYS.md](../JOURNEYS.md).*

This is the story map for BayLeaf Sandboxes: the public home at `sandbox.bayleaf.dev`,
the Daytona-backed workspace behind it, its managed apps (OpenCode Web, code-server,
JupyterLab, Files, Shell, Desktop), private and public previews, the in-guest `bayleaf`
CLI/MCP and computer use. Its job is to tie the sandbox's tests to what people and
agents need from a small cloud computer, so a rewrite of the controller, the installer
or the provider would keep the tests that matter and drop the ones that only pin
today's prototype.

**Story identifiers.** Each story has a permanent semantic slug, unique within this
file, cited from elsewhere as `sandbox:<slug>`. The slug names the need, never the
stage, persona or surface. If a story's meaning changes, retire it (strike it
through, with a note pointing to its replacement) and mint a new slug; never rename
or reuse one.

## Place in the world

**Who comes and why.** *Students* come to try an agent that "uses a computer" without
installing one on their own laptop, often after hearing about vendor agent products.
*Researchers* and grad students come to run services, notebooks and previews on open
weights. *Instructors* (mostly TAs) come to demonstrate agentic AI or to host a small
class artifact. *Staff* come for Files plus JupyterLab on an export. *Campus governance*
comes to check what is private, what is stored and who can read it. *Agents* live here:
OpenCode Web's agent, Chat's Lathe agent, Pouch and desktop agents reaching in through
the API. *Upstream providers* (Daytona for compute, Cloudflare for the gateway, the
upstream projects whose releases are installed) set the floor of what is possible.
The *operator* holds the levers this surface most needs to make legible: retention,
sizing and what an idle machine costs.

**Literacy.** The surface demands little at the front door: the public page is written
for a Newcomer in L-env ("a small computer in the cloud for trying things out"). It
demands L-env once someone works in it (projects, ports, which app shares which
files). It teaches:

- **L-env**: there is a whole computer behind the agent; the agent's localhost is not
  yours; one workspace folder is shared by every app; skills and AGENTS.md travel to
  the desktop.
- **L-data**: isolation from your laptop is not protection from software you run here;
  inference is ZDR but files and app histories are stored and the operator can reach
  them; a public link exposes whatever the app can do.
- **L-infra**: compute sleeps, wakes, costs memory and disk, and is deleted after 30
  days without recorded activity; Daytona, Cloudflare and the upstream projects are
  named.
- **L-use**: multi-step delegation to an agent that runs software, not only text.

**Borders owned or crossed** (platform section 4): signed out/in (CILogon, through the
API's authority); keyless/keyed (managed apps need a personal key; Campus Pass gets no
sandbox); history-storing vs. non-storing (the API keeps no content, the sandbox keeps
files and app histories); private vs. shared (private previews vs. public links,
app-token folder grants); BayLeaf's machines vs. the user's machine (the sandbox is
explicitly not the laptop, and its exit is the desktop); BayLeaf vs. off-map (upstream
apps you can later install yourself).

**Trust root and storage.** BayLeaf (API authority, owner Durable Object, preview
gateway on Cloudflare) plus Daytona (filesystem, processes, paused memory). The
Sandboxes Worker holds no D1 binding, provider credential or user key. Stored: the
workspace filesystem, installed software, app settings and agent conversations, and a
host-scoped placeholder credential that authenticates only to the API. Paused machines
also keep process memory. No BayLeaf-side content copy; the operator can access
Daytona storage, and the page says so.

## People

| Persona | Faction | Seed persona | Situation | What they need most |
|---|---|---|---|---|
| **Tinkerer** | Students | First-year (later, curious) | own laptop, signed in, has heard of "AI agents that use computers" | try an agent that runs software, without installing anything or risking their own files |
| **Chat crosser** | Students / Instructors | Course builder | already uses Chat's Code Sandbox toolkit | a direct interface to the same files, and to know what is shared with Chat and what is not |
| **Grad builder** | Students / Researchers | Grad builder | building a tool on open weights; runs servers, notebooks, previews | a real Linux box with known limits, a preview link for a collaborator, a path to their own machine |
| **TA** | Instructors | TA | section in an hour, wants to show agentic AI or host a small class page | something that works the first time and a link that exposes only what they intend |
| **Analyst** | Staff | Analyst | an export to explore, cautious about data class | upload, analyze in a notebook, download, and know where the file lived meanwhile |
| **Reviewer** | Governance | Reviewer | checking claims from outside | private links truly private, no general credential in the guest, storage and deletion stated truly |
| **Operator** | Operator and contributors | Successor | runs the maintain-sandbox playbook | a fleet whose retention, cost and repair are legible and do not depend on waking users' machines |
| **Agent** | Agents | Agent | OpenCode Web inside the guest; Lathe from Chat; Pouch or a desktop agent through the API | to know where it is, what it may expose, what survives sleep, and errors it can recover from |

## Entrances, returns and exits

The sandbox sits between the platform's two poles: Chat (convenient, stored history,
low L-env) and the desktop (private to the user, high L-env). People arrive here when
they want more capability than Chat without yet taking on their own machine, so most
entrances are border crossings and the best exits are further ones.

**Entrances**

- From the landing page or a peer, at Hear/Arrive: the public overview explains what a
  sandbox is before any sign-in (journey:hear-by-name, journey:what-it-is-and-isnt).
- From Chat's Code Sandbox toolkit, at Deepen: a Chat crosser has files from Lathe and
  wants a direct interface (journey:toolkit-tradeoff-at-toggle). Chat cannot create a
  sandbox; creation happens here or through the API.
- From GETTING-STARTED's OpenCode Web section, at Cross borders, as a lighter step
  before the desktop (journey:chat-to-desktop is the next step, not this one).
- From the API dashboard, whose sandbox card points here for apps
  (journey:issue-and-revoke-key, since managed apps need a personal key).
- From a desktop or Pouch agent calling `/sandbox/*`, at Shape (pouch:I7).
- Off-map: people who have seen vendor agent products and want to try one under
  campus terms.

**Returns**

- A project in progress: the files are still there, the app reopens after sleep.
- A preview link that expired after 24 hours and needs reissuing.
- Running software that cannot run on their own device (a Chromebook, a locked lab
  machine, a phone browser).
- An agent task started before class (work pauses with the machine; see exits).

**Exits**

- To the desktop (journey:chat-to-desktop, journey:steer-with-agents-md): the page and
  the agent's orientation skill both say routine agent work belongs on your own
  computer, and that project instructions and skills carry over.
- To the user's own installation of an upstream app (journey:pattern-copied-elsewhere
  at personal scale): every card links its upstream project.
- To Inboxes, Rooms or the desktop for work that must happen while the user is away,
  since a paused sandbox does nothing (journey:work-while-away).
- Out with their files before the 30-day deletion (journey:take-everything-out).
- Informed refusal (journey:informed-refusal): someone reads that the operator can
  reach storage and that sandbox software can reach every shared file, and keeps
  their data elsewhere.
- To the commons via SUPPORT.md from any failed setup (journey:group-request-traceable).

## Backbone

`Arrive → Sign in → Set up an app → Work with the agent → Preview and share → Sleep and return → Take work out and leave`

### 1. Arrive (platform: Hear, Arrive, Trust)

- **sandbox-explained-before-signin** ok: signed out, one page says what a sandbox is (a separate small computer, shared files, sleeps when you are done) and lists its apps without asking for anything. serves: journey:what-it-is-and-isnt. (`sandbox/test-worker.mjs`: overview copy, static decorative hero, no frames)
- **looking-costs-nothing** ok: viewing the page, signed out or in, contacts no management service and wakes no machine. serves: journey:storage-stated-truly; journey:compute-on-purpose. (`sandbox/test-worker.mjs` "anonymous overview does not contact management", "prefetched login link is passive"; `harness-sandbox-browser.mjs` "passive dashboard/status probes never wake")
- **deletion-rule-visible** ok: the 30-day inactivity deletion is stated outside any disclosure, before the person invests work. serves: journey:storage-stated-truly. (`sandbox/test-worker.mjs` callout; `test-sandbox-policy.mjs`)
- **operator-access-stated** ?: the page says workspace files and app histories are stored, operators can access that storage, and isolation from your laptop is not protection from software you run. serves: journey:storage-stated-truly, journey:history-difference-in-context. (`sandbox/page.tsx` "Who can see"; no test asserts it)
- **sleep-told-truly** ?: the page says what sleep keeps and loses. It currently says "Running programs stop, including unfinished agent tasks", which describes a full stop; Daytona v2 pause preserves processes (`api/DAYTONA-V2.md`, `GETTING-STARTED.md`). serves: journey:storage-stated-truly. (copy contradiction; see Upward c)
- **agent-finds-orientation** ok: an agent that fetches the root finds `llms.txt` by a `Link` header, without signing in. serves: journey:claims-independently-verifiable. (`sandbox/test-worker.mjs`)
- **sandbox-home-accessible** ?: keyboard focus, live status regions, 44px targets and reduced motion are built; no accessibility conformance report covers this surface. serves: journey:arrive-accessibly. (`sandbox/AGENTS.md`)
- **sandbox-home-on-phone** ?: the layout collapses to one column; checked by eye, not by test. serves: journey:arrive-on-phone.

### 2. Sign in (platform: Arrive, Cross borders)

- **one-campus-signin** ok: sign-in is the campus CILogon login the API already uses, held in a host-only cookie; there is no second password. serves: journey:offcampus-way-in. (`sandbox/test-worker.mjs` cookie scope; `harness-service-sessions.mjs`)
- **signin-wakes-never-creates** ok: signing in tries to wake an existing sandbox once and never creates a machine or installs anything; a provider outage does not block sign-in. serves: journey:compute-on-purpose. (`harness-sandbox-browser.mjs` "login wake is private, never creates or installs"; `sandbox/test-worker.mjs` "wake outage must not block login")
- **key-prerequisite-way-through** ?: if the person has no personal key, setup says to create one in the API dashboard first; the dashboard links back. Never walked as one newcomer journey. serves: journey:issue-and-revoke-key, journey:borders-named-consistently. (`api/src/sandboxBrowser.ts` `personal_key_required`)
- **signout-scope-said** gap: signing out ends only the Sandboxes session; open app tabs and API sessions persist, and the page does not say so. serves: journey:borders-named-consistently. (`sandbox/README.md`; logout itself tested in `sandbox/test-worker.mjs`)

### 3. Set up an app (platform: First win, Cross borders)

- **agent-opens-in-a-tab** ok: choosing Open on OpenCode Web creates the sandbox if needed, installs a verified release, connects BayLeaf inference and opens a private tab. serves: journey:first-class-task. also: Deepen. (`harness-sandbox-browser.mjs` "OpenCode Web configures the private origin before readiness"; synthetic provider only. On 2026-11-28 a live fresh install failed `release_verification_failed` from a guest TLS mismatch, recovered by a full stop/start)
- **setup-progress-legible** ok: setup shows named steps, elapsed time and the last failure with a short reason, and failures are recoverable by retry. serves: journey:first-win-teaches-a-limit. (`harness-sandbox-browser.mjs` "interrupted setup retries boundedly, then fails with recoverable diagnostics")
- **one-setup-at-a-time-said** ok: a second setup while one is opening is refused with a reason, not queued silently. serves: journey:allowance-visible. (`harness-sandbox-browser.mjs` code-server busy response)
- **too-small-said-early** ok: a sandbox too small for an app is refused before any credential transfer or machine change, with a support path. serves: journey:first-win-teaches-a-limit. (`harness-sandbox-browser.mjs` "small existing sandboxes fail before credential transfer")
- **guest-holds-no-general-key** ok: apps in the guest hold only a placeholder that works against the API and nowhere else; no ordinary personal key or provider key is installed. serves: journey:claims-independently-verifiable, journey:operator-capability-legible. (`harness-sandbox-credentials.mjs`; live disposable check in `api/DAYTONA-V2.md`)
- **app-links-owner-only** ok: every managed app link denies anonymous visitors and other signed-in people, over HTTP and WebSockets. serves: journey:claims-independently-verifiable. (`harness-sandbox-browser.mjs` ttyd/Jupyter/OpenCode gates, "another owner has independent lifecycle state"; `harness-previews.mjs`)
- **desktop-only-on-purpose** ok: Desktop starts only from its card, needs an existing sandbox, opens in its own tab, and its Stop revokes access first without waking a sleeping machine. serves: journey:toolkit-tradeoff-at-toggle. (`harness-sandbox-browser.mjs` "Desktop uses Daytona computer use, never installs or creates")
- **one-workspace-many-apps** ?: a file uploaded in Files is the same file in OpenCode Web, VS Code and JupyterLab. Each app is set up on the shared root; no test follows a file across apps. serves: journey:export-to-checked-result.

### 4. Work with the agent (platform: Deepen, Shape)

- **agent-knows-where-it-is** ?: the agent's orientation skill says the default project folder, that the user's localhost is elsewhere, that nothing runs while asleep and how to expose a port. Discovery is checked structurally, not by a model. serves: journey:explain-agent-behavior. (`harness-shared-mcp.mjs`; `api/sandbox-plugin/skills/bayleaf-sandboxes/SKILL.md`)
- **agent-starts-in-the-workspace** ?: OpenCode Web may open to an empty Projects list; the card's help tells the person to add the workspace folder by path. A workaround in copy, not a tested behavior. serves: journey:first-class-task.
- **allowance-from-inside** ok: the agent can read the person's current budgets without spending inference, and app use draws on the same allowance as everywhere else. serves: journey:allowance-visible. (`harness-sandbox-browser.mjs` "usage inspection reports separate units ... never provisions keys")
- **consequential-tools-ask** ok: computer-use clicks and typing through the shared tools ask the person in OpenCode before running. serves: journey:egress-approved-and-recorded. (`harness-shared-mcp.mjs`, isolated OpenCode permission request/reply)
- **untrusted-text-marked** ok: inbox content reaching the agent through the CLI is framed as untrusted, and sender text cannot close the frame. serves: journey:verify-before-relying. (`test-sandbox-cli.mjs`)
- **agent-uses-the-screen** ?: the agent can screenshot and drive the Desktop through `bayleaf` tools. Built and tested against synthetic Toolbox; live screenshots fail at the provider (HTTP 500 mapped to 410 `session_ended`), unresolved. serves: journey:toolkit-tradeoff-at-toggle. (`test-computer.mjs`, `test-sandbox-cli.mjs`; `api/sandbox-cli/README.md`)
- **install-something-else** ?: the person asks the agent to install and launch software that has no card, then opens it through a private link. serves: journey:steer-with-agents-md.
- **instructions-travel-to-desktop** ?: AGENTS.md and skills written in the sandbox work unchanged in desktop OpenChamber, since both run OpenCode. Claimed in copy; untested. serves: journey:shared-skill-works-unchanged, journey:swap-provider-keep-context.
- **why-the-agent-cannot-see-my-laptop** obs: the person can explain why the agent sees the sandbox's files and not their own, and why a task stopped when the sandbox slept. serves: journey:explain-agent-behavior, journey:can-say-where-prompt-went.

### 5. Preview and share (platform: Build for others, Cross borders)

- **preview-private-by-default** ok: exposing a port gives a private, owner-only link unless public is asked for explicitly. serves: journey:participant-exposure-known. (`test-sandbox-cli.mjs` default-access contract; `harness-previews.mjs`)
- **public-link-consequence-said** ?: before a link goes public, the person learns that anyone with it can use the app, including any authority injected by upstream headers. Said to the agent (skill, CLI docs); no human-facing explanation at the moment of exposure. serves: journey:participant-exposure-known, journey:borders-named-consistently.
- **link-lifetime-honest** ok: links last up to 24 hours; expiry ends access, not the app, and does not stop the machine; reissuing gives a fresh origin. serves: journey:storage-stated-truly. (`harness-sandbox-browser.mjs` "expiry revokes access without Toolbox polling", "explicit restart ... gets a fresh origin")
- **app-folder-grant-bounded** ok: a static app the person authorizes can read or write only named folders under the apps directory, nothing else; the consent page warns that symlinks can widen this. serves: journey:class-activity-by-link, journey:participant-exposure-known. (`test-grant-sandbox-files.mjs`; symlink widening documented, not enforced, #174)

### 6. Sleep and return (platform: Deepen; also Trust)

- **reopen-after-sleep** ok: returning after a pause reopens the same app at the same link if it is unexpired; after a full restart, a stale link is replaced rather than trusted. serves: journey:first-class-task. (`harness-sandbox-browser.mjs` "Start verifies boot generation, keeping the lease after pause", "replaces a stale lease after a same-ID full reboot"; live pause/resume in `api/DAYTONA-V2.md`)
- **status-never-wakes** ok: reloading the page or reading status never wakes the machine or renews its clock. serves: journey:compute-on-purpose. (`harness-sandbox-browser.mjs` "status remains passive", "GET never probes or wakes")
- **stop-app-honest** ok: Stop app revokes access first, never wakes a sleeping machine, says when process cleanup is still pending and does not promise to end detached jobs. serves: journey:storage-stated-truly. (`harness-sandbox-browser.mjs` "stop during setup cannot register later ... sleeping stop never wakes", "Stop never resumes")
- **chat-and-sandbox-agree** ?: a machine replaced from Chat or the API is found again without inheriting stale app readiness; that Chat and Sandboxes see the same files is claimed, not tested end to end (nor is lathe:neighbors-share-sandbox upstream). serves: journey:toolkit-tradeoff-at-toggle. (`harness-sandbox-browser.mjs` "passive status rediscovers a machine replaced by Chat/API")
- **no-work-while-away-said** ?: the page and the agent's skill say work cannot progress while the sandbox sleeps and not to promise scheduled work. serves: journey:work-while-away (by pointing elsewhere).
- **idle-cost-legible** gap: the person (or a Reviewer) can learn what an idle sandbox costs. "Releasing compute resources" is true, but paused machines still bill memory as storage, and that is not said anywhere user-facing. serves: journey:cost-legible. (`.agents/skills/bayleaf-ops-router/evidence/maintain-sandbox.md`, 2026-11-28)

### 7. Take work out and leave (platform: Move beyond)

- **download-results** ?: Files downloads a file or a folder as an archive; only the workspace folder is shown, so app histories and settings elsewhere in the home directory are not reachable from it. serves: journey:take-everything-out.
- **whole-sandbox-export** gap: no single action takes out everything the sandbox holds (workspace, agent conversations, app settings). serves: journey:take-everything-out.
- **delete-my-sandbox** ?: the person deletes their sandbox from the API dashboard, and the dashboard says deletion is final. App tokens cannot delete it (`test-grant-sandbox-files.mjs`); owner deletion and its verification are not exercised by a test found here. serves: journey:take-everything-out.
- **deletion-only-when-truly-idle** ok: inactivity deletion takes only paused or stopped machines past 30 days, rechecks just before deleting and verifies absence. serves: journey:storage-stated-truly. (`test-sandbox-reaper.mjs`)
- **warned-before-deletion** gap: nobody is told before their sandbox is deleted, and the clock is Daytona-recorded activity (a sign-in wake renews it; quiet reading elsewhere does not), not the person's sense of "last used". serves: journey:warned-before-loss.
- **next-step-is-your-computer** ok: the page names desktop OpenChamber and the getting-started guide as where routine agent work goes, and says each app can be installed on your own computer. serves: journey:chat-to-desktop, journey:inference-to-own-machine. (`sandbox/test-worker.mjs`)
- **decline-with-reasons** obs: someone reads the storage and operator-access terms and decides not to put a class of data here, and can say why. serves: journey:informed-refusal.

## Cross-surface journeys

**Chat to a direct interface.** A Chat crosser has used Code Sandbox for a week
(chat:toolkits-off-until-chosen, serving journey:toolkit-tradeoff-at-toggle) and
wants to see the files Lathe made. GETTING-STARTED sends them here; they sign in
(sandbox:one-campus-signin), open OpenCode Web (sandbox:agent-opens-in-a-tab) and find
the same workspace (sandbox:chat-and-sandbox-agree). The handoff owes them one fact:
Chat conversations and sandbox agent conversations are separate, though files are
shared. The FAQ says it; no test does.

**Chat with no sandbox yet.** Lathe runs with automatic creation off, so a first-time
Chat user gets a missing-sandbox message (chat:sandbox-setup-elsewhere). Chat's
design doc says that message points to the API dashboard and a "Set up sandbox"
control; the API dashboard now points to this site instead, where opening any app
creates the machine (sandbox:agent-opens-in-a-tab). The wording may be stale: worth
one test that follows the message's own instructions.

**Living in the sandbox, then leaving it.** A Grad builder notices they open OpenCode
Web every day. The page and orientation skill say that is the sign to install
OpenChamber (sandbox:next-step-is-your-computer, journey:chat-to-desktop). They take
the project out (sandbox:download-results; sandbox:whole-sandbox-export is the gap),
and their AGENTS.md and skills come along (sandbox:instructions-travel-to-desktop,
journey:steer-with-agents-md).

**Pouch reaches in.** A Pouch agent pulls files from the sandbox into the browser
(pouch:I7), each transfer approved (pouch:D10, journey:egress-approved-and-recorded).
Waking the machine is unavoidable today, which costs activity on the retention clock
(sandbox:status-never-wakes holds for status, not for file reads). Pushing sealed
files back (pouch:O6) is a gap on Pouch's side; this surface would then hold only
ciphertext.

**Work while away goes elsewhere.** A TA asks the sandbox agent to "check for replies
tonight". The skill tells the agent not to promise it (sandbox:no-work-while-away-said);
the right handoff is an Inbox that receives while the machine sleeps
(inbox:receive-while-everything-off, journey:work-while-away) or the desktop.

**A class page that saves to the sandbox.** A TA builds a static activity
(rooms:class-in-one-call) whose results land in a sandbox folder through an app
token (api:narrow-token-for-others, sandbox:app-folder-grant-bounded). The
border here is private vs. shared: students' submissions become files in the TA's
sandbox, under its retention and operator access (journey:participant-exposure-known).

**From the desktop to the phone.** A desktop agent uploads a project through the API
(sandbox:download-results) so the person can keep going from a phone browser in
OpenCode Web (sandbox:reopen-after-sleep, sandbox:sandbox-home-on-phone).

## Pins

Tests or behaviors that pin prototype detail rather than needs. Labeled here only;
nothing is changed.

- pin: `sandbox/test-worker.mjs` asserts literal copy ("A small computer in the cloud",
  "Start with OpenCode Web", "VS Code (code-server)", "on your own computer"). The need
  is sandbox:sandbox-explained-before-signin and sandbox:next-step-is-your-computer;
  the strings are today's wording.
- pin (retirement guard): the same file and `test-sandbox-policy.mjs` assert that
  Nanobot, CollabMD and the OpenChamber card are absent. Useful while old links exist;
  delete after the retired names stop circulating.
- pin: `test-sandbox-policy.mjs` asserts `SERVICE_DEFS.ttyd.port === 8794`. Port
  uniqueness (asserted on the line above) is the need; the number is not.
- pin: `test-sandbox-policy.mjs` asserts the HTML contains "30 days are deleted". The
  need is that stated retention equals the reaper's constant; a test deriving the
  number from `INACTIVITY_MS` would survive a policy change and catch a copy drift.
- pin (design choice): `test-sandbox-policy.mjs` forbids `progressbar`, `aria-valuenow`
  and `requestAnimationFrame`. This encodes "do not fake a percentage for setup", a
  reasonable choice, but it should cite sandbox:setup-progress-legible rather than ban
  an ARIA role outright.
- pin (migration): `harness-sandbox-browser.mjs` "a legacy unnamed OpenChamber
  controller record is never read". Retire once no such records remain.
- pin (copy): user-facing help names provider paths (`/home/daytona/workspace`) and
  a Desktop memory figure ("about 450 MB"). The provider's username in copy couples the
  story to Daytona; the figure will drift untested.
- smell: "If it opens to an empty Projects list, choose Add project" is a workaround in
  help text standing in for sandbox:agent-starts-in-the-workspace.

## Upward

*Merged into [../JOURNEYS.md](../JOURNEYS.md) on 2026-11-28; kept here as the record of what this map reported.*

**(a) Platform stories this surface should serve but does not**

- journey:take-everything-out: Files exports only the workspace folder; agent
  conversations and app settings live outside it, and there is no whole-sandbox export
  (sandbox:whole-sandbox-export).
- journey:borders-named-consistently: one sandbox is called "sandbox", "workspace",
  "machine" and "compute" on the same page, and its states are "sleep" (page), "pause"
  (docs, Daytona) and "stopped" (API, reaper), which mean different things for running
  processes. Sign-out scope is unstated (sandbox:signout-scope-said).
- journey:participant-exposure-known: public exposure is explained to the agent, not to
  the person at the moment of crossing (sandbox:public-link-consequence-said).
- journey:allowance-visible: the dashboard shows no allowance, compute size or idle
  cost; only the agent can read usage from inside.
- journey:arrive-accessibly: no ACR or automated accessibility check covers this
  surface; the landing ACR explicitly does not.

**(b) Proposed new platform stories**

- journey:compute-on-purpose (Trust; also Arrive): machines are created, woken or kept
  awake only by a deliberate action the person can name; looking never costs compute
  or renews retention. Sufficiency made testable; this surface already has the tests.
- journey:warned-before-loss (Trust; also Move beyond): before stored work is
  deleted for inactivity, the person is warned in time to take it out, and the clock
  is explained in their terms. Applies to Sandboxes, Chat history and Inboxes.
- journey:cost-legible (Deepen; L-infra): a person can learn what their resource
  costs awake, paused and stopped, and why the platform chose the trade (paused memory
  is billed as storage; the operator kept pause for process survival).
- journey:try-before-install (First win; also Move beyond): a person tries unfamiliar
  software, especially an agent, on a separate computer before installing it on their
  own, then installs it knowingly or declines. This is the sandbox's reason to exist,
  and no current slug names it.
- journey:isolation-is-not-safety (Trust; obs): a person can say that a separate computer
  protects their laptop but not the files they put there from the software they run.

**(c) Platform-map claims this reading contradicts**

- Section 4 Terrain, Sandbox row, "Reach: key holders": sign-in is the campus
  account; credentialed managed apps additionally require a personal key, Desktop
  requires an existing sandbox, and Campus Pass is refused on every `/sandbox` route.
  Suggest "campus accounts with a personal key".
- Same row, "Demands L-env": the front door is written for an L-env Newcomer. Suggest
  "Demands: little to enter, L-env to work"; "Teaches: L-env, L-data, L-infra" (sleep,
  retention, named providers), not only L-use and L-env.
- Same row, "Stores content: yes, files": also installed software, agent
  conversations, app settings, paused process memory and a placeholder credential.
  Trust root should also name the Cloudflare-hosted preview gateway.
- Section 4 Passages, "Chat Code Sandbox → API sandbox": provisioning runs the other
  way. Chat only discovers and wakes; Sandboxes (or the API) creates. The passage
  should read "Chat Code Sandbox ↔ Sandboxes (same workspace; creation here)".
- Section 5 seed cast puts the Grad builder's reproducibility need on the sandbox;
  30-day deletion and hand-built environments cut against that, so the sandbox
  should be a staging ground for that persona, with the desktop or git as the
  reproducible home.
- Adjacent documents, for whoever audits journey:storage-stated-truly: `sandbox/page.tsx`
  says running programs stop at sleep, while `GETTING-STARTED.md` and `chat/DESIGN.md`
  say a pause preserves them (v2 behavior); `api/RETENTION.md` lists a Campus Pass
  "ephemeral, per-request" sandbox, but the routes refuse Campus Pass with 403;
  `sandbox/README.md` says a still-running OpenChamber process "ends when its sandbox
  next sleeps", which holds for stop, not pause.
