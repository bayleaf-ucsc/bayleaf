# Chat journeys

*Internal design document, draft 2026-11-28. Nests under [../JOURNEYS.md](../JOURNEYS.md).*

A story map for BayLeaf Chat (chat.bayleaf.dev, Open WebUI), written to anchor
tests and design changes in what people need from a browser chat surface rather
than in what Open WebUI happens to do today. The backbone is one visit; the
platform map holds the months-long arc. Stories have permanent semantic slugs,
unique within this file and cited from elsewhere as `chat:<slug>`. A slug names
the need, never a stage, persona or surface. When a story's meaning changes,
retire the slug (strike it through, point to its replacement) and mint a new
one; never rename or reuse.

Status markers follow the platform map: **ok** (built, and a test in this repo
exercises it), **?** (built, untested against this story), **gap** (missing),
**obs** (literacy outcome, needs observation of people). Most of Chat is
upstream Open WebUI plus configuration, and most of what is tested here is
BayLeaf's own plugins and jobs, so **?** dominates. That is the honest reading.

## Place in the world

**Who comes here.** Chat is the platform's front door and its most-used room.
**Students** come for help that fits coursework and life, often on a phone,
often worried about integrity rules; some arrive because a course agent was
placed in their model list before they ever signed in. **Staff** come for relief
from routine writing and email work and need to know what data they may paste.
**Instructors** come to try the thing their students use, to build or run a
course agent, or to decide on a policy. **Governance** reviewers and
**Organized critics** come to check what Chat stores and who can read it, since
Chat is the one surface where the operator can read content by design. **Agents**
live here too: Basic, Help and course agents, on a small open-weight model,
steered by system prompts, skills and toolkits they did not write.

**Literacy.** Chat demands little: L-use at the User stage. It teaches more than
it demands. L-use (decomposing, iterating, editing and branching a
conversation as a document); L-judge (Basic is told to say when it is guessing
and which toolkit would ground it); L-data (the saved/temporary distinction,
toolkit trade-offs, the role-aware P3/FERPA/P4 guidance); L-env (personal
system prompt, no hidden memory, skills the agent visibly consults). It points
past itself for L-infra and L-commons (offramp skill, Help, the public repo).

**Borders it owns or crosses** (platform section 4): signed out/in (CILogon,
ucsc.edu email only); history-storing (Chat) vs. non-storing (API), the border
Chat exists on the storing side of; saved vs. temporary chat, a border inside
Chat; BayLeaf vs. tool providers at each toolkit toggle (Tavily, Daytona,
Google); BayLeaf's machines vs. the user's machine (Chat to desktop); BayLeaf
vs. off-map (Canvas, where course transcripts land; personal model endpoints
via Tether, which leave the ZDR promise).

**Trust root and storage.** BayLeaf, hosted on DigitalOcean. Inference is ZDR
via OpenRouter; that boundary covers inference only. Chat stores conversations,
attachments, profile fields and the personal system prompt in an encrypted
database the operator can read; managed backups hold deleted rows until they
age out. Conversations expire 30 days after last activity, accounts after 18
months of inactivity, and self-descriptions currently follow the account clock.

## People

| Persona | Faction | Seed persona | Situation | What they need most |
|---|---|---|---|---|
| **First-year** | Students | First-year | phone, between classes, first sign-in | a useful answer quickly, without an integrity mistake |
| **Enrolled** | Students | First-year | a course agent already in the model list; due date this week | an agent that knows the course, and a way to submit the work with its process |
| **Analyst** | Staff | Analyst | laptop, email threads and a recurring report | to know what may be pasted here, and Workspace help without handing over the inbox |
| **Course builder** | Instructors | Course builder | setting up a course agent this quarter | to shape the agent from Canvas without operator labor, and to know what it can read |
| **TA** | Instructors | TA | grading submitted transcripts, front line of questions | to see what the agent saw and did, not only what the student pasted |
| **Tinkerer** | Students / Researchers | Grad builder | outgrowing chat: wants files, code, a preview link | a sandbox from the browser, and a clear road to the desktop |
| **Reviewer** | Governance | Reviewer | checking a storage or access claim | the stored-history, retention, hold and operator-access facts, in words that match the system |
| **Skeptic** | Instructors / Critics | Skeptic, Organizer | trying it to decide a policy or a refusal | to see the system prompt, the model, and the limits without adopting anything |
| **Agent** | Agents | Agent | a sub-trillion open-weight model; system prompt, skills, per-chat toolkits | to know which tools are on this turn, what storage the chat is in, and when to send the user elsewhere |

## Entrances, returns and exits

Entrances:
- From the landing page or a syllabus, TA or friend, at Newcomer in every
  dimension (journey:hear-by-name). Chat is where most people first get a
  result (journey:first-class-task).
- From a vendor chatbot, carrying vendor habits: expecting memory, expecting
  deletion to be soft, not expecting to see a system prompt. Chat's job is to
  unlearn some of those (journey:storage-stated-truly).
- Placed by an instructor: a course agent is waiting at first sign-in, so the
  student arrives already inside a course group (journey:course-fit-without-operator).
- From an AI-policy argument: a Skeptic or Organizer arrives to inspect rather
  than use, often with high L-infra and low L-use (journey:what-it-is-and-isnt).

Returns:
- The recurring small task, on whichever device is at hand: chats follow the
  account across devices (journey:arrive-on-phone).
- The course: each assignment brings the Enrolled student back to the course
  agent, and the TA back to submitted transcripts.
- Growing context: people return once they have learned to bring a rubric, a
  document or a personal system prompt, which is the L-env rung Chat teaches
  (journey:personal-system-prompt).

Exits:
- To the desktop and the API when context needs local files or the operator
  should not see the conversation (journey:chat-to-desktop,
  journey:issue-and-revoke-key).
- To Pouch when the browser must hold the work and nothing should stay behind
  (journey:borrowed-computer-no-trace).
- To Canvas, carrying a transcript as coursework (off-map, outside Chat's
  retention boundary).
- To the commons, with a request or a use case (journey:use-case-becomes-recipe).
- To informed refusal: having seen what the agent does and what it costs, a
  person decides not to use it for some work (journey:informed-refusal). The
  offramp skill treats help with leaving as a legitimate use of Chat.

## Backbone

`Arrive → Orient → Ask → Ground → Shape context → Course work → Keep or delete → Leave`

### 1. Arrive (platform: Arrive)
- **campus-sign-in** ?: "Continue with UCSC" leads through CILogon and campus Duo back to Chat; the password never reaches BayLeaf, and BayLeaf learns only what the consent screen shows. serves: journey:oncampus-no-setup. (DESIGN.md §1 OAuth; GETTING-STARTED "Logging In"; the probe injects a session and skips login)
- **non-campus-told-why** ?: someone whose asserted email is not exactly `ucsc.edu` is refused on every sign-in, and is told why and where else to go. serves: journey:offcampus-way-in. (domain gate in DESIGN.md §1; the refusal wording is unaudited)
- **course-agent-waiting** ?: an enrolled student signing in for the first time finds the course agent already in their model list, with nothing to do. serves: journey:course-fit-without-operator. (DESIGN.md §1b placeholder merge)
- **chat-on-phone** ?: Chat works on a phone and installs as a home-screen app. serves: journey:arrive-on-phone. (USE-CASES "funding opportunity"; no phone test)
- **chat-accessible** ?: sign-in, the composer, the sidebar and toolkit toggles work by keyboard and screen reader. serves: journey:arrive-accessibly. (politics/VPAT-chat.md, chat/vpat-recordings/; not rerun per upgrade)
- **arrival-count-off-by-default** ok: the signed-out arrival counter loads only when explicitly switched on, and refuses foreign loaders. serves: journey:claims-independently-verifiable. (chat/image/test_browser_assets.py; signed-in non-collection has local proof only)

### 2. Orient (platform: Trust, Deepen)
- **which-model-am-i-talking-to** ?: a suggested first question asks which model and provider this is; Basic answers that it is a sub-trillion open-weight model behind ZDR inference and admits it cannot be sure which. The exact model is findable elsewhere. serves: journey:model-choice-for-reasons. (models/basic/model.json prompt and suggestions; exact name only on the landing FAQ)
- **storage-answer-in-conversation** ?: asking "how are my chats stored?" gets a true answer for this chat: saved (in the database, readable by the administrator, outside the ZDR boundary, deleted for real from the UI) or temporary (not saved). serves: journey:history-difference-in-context, journey:storage-stated-truly. (per-request storage context added for Basic; no test; backups caveat missing, see Upward)
- **what-may-i-paste** ?: staff and faculty get role-aware data guidance that keeps two statuses apart: technically cleared to P3, FERPA records not yet authorized, never P4. serves: journey:can-say-where-prompt-went. also: Trust (role context added per request from campus affiliation; no test)
- **system-prompt-visible** ?: Help shows the system prompt of any model the user can access, and the same definitions are public on GitHub. serves: journey:claims-independently-verifiable, journey:what-it-is-and-isnt. (tools/help_toolkit; DESIGN.md "Model-prompt transparency"; no test)
- **service-questions-answered** ?: Help lists the user's groups and models and accepts a group invitation, redirecting other tasks to Basic. serves: journey:group-request-traceable. (models/help, tools/help_toolkit; no test)

### 3. Ask (platform: First win)
- **first-answer-from-basic** ok: as an ordinary user, Basic answers an opening prompt, the reply renders, the chat is saved, and the synthetic chat is then deleted. serves: journey:first-class-task. (chat/probe/index.test.mjs tests the probe; the deployed probe exercises Chat itself; campus login skipped)
- **guessing-named** ?: Basic says when it is guessing about campus facts and names the toolkit that would ground it, without scolding. serves: journey:first-win-teaches-a-limit. (Basic prompt "Grounding beats guessing"; needs an AX playtest with the real model)
- **context-before-heavy-lifting** ?: for graded or policy-bound work, Basic asks for the rubric, assignment or AI policy first, and just helps on low-stakes tasks. serves: journey:first-class-task, journey:verify-before-relying. (Basic prompt and Student role context; no test)
- **conversation-is-editable** ?: users edit their own and the assistant's messages, branch and move between branches, and see token counts and cost, practising context work that vendor apps hide. serves: journey:explain-agent-behavior. also: Shape (upstream Open WebUI; DESIGN.md note from Adam)
- **off-the-record-chat** ?: a temporary chat is not saved, and the agent knows and says so when it matters. serves: journey:history-difference-in-context, journey:borrowed-computer-no-trace. (per-request storage context; no test)
- **limit-reached-says-when** ?: hitting the request limit says how long to wait, and the rejected request does not count. serves: journey:allowance-visible. (rate limiter; message names one model although the limit pools all models)
- **allowance-before-limit** gap: a user can see how much of their request allowance remains before hitting it, and what the limit is for (sufficiency, cost). serves: journey:allowance-visible.

### 4. Ground (platform: Cross borders, Deepen)
- **toolkits-off-until-chosen** ?: web, Code Sandbox and Google Workspace are off in a new chat; Basic suggests one only when it would help, after consulting a skill the user can watch it read. serves: journey:toolkit-tradeoff-at-toggle. (skills/web-search, code-sandbox, google-workspace; GETTING-STARTED "Toolkits")
- **tradeoff-shown-at-toggle** gap: the toggle itself says, in a line, what leaves and to whom (search terms to Tavily; open-ended network reach from the sandbox; Google data into the conversation). Today the explanation lives in the guide and in the agent's reply, not at the toggle. serves: journey:toolkit-tradeoff-at-toggle, journey:borders-named-consistently.
- **web-sources-inspectable** ?: expanding a search or extract call shows the exact queries, URLs and extracted text, and the agent will list its sources on request. serves: journey:verify-before-relying. (web_context_toolkit; GETTING-STARTED "Web Context")
- **search-without-identity** ?: web queries go to Tavily without the user's identity, and BayLeaf keeps none. serves: journey:storage-stated-truly. (PRIVACY.md; no test)
- **sandbox-setup-elsewhere** ?: with no sandbox yet, the agent tells the user exactly where to set one up and to come back and retry. serves: journey:chat-to-desktop. also: Cross borders, lathe:provisioning-elsewhere (tools/lathe/valves.public.json missing-sandbox message)
- **sandbox-keeps-files** ?: files persist across chats; the sandbox pauses when idle and wakes; a stop loses running processes and interpreter state but not files, and the agent is told what was lost. serves: journey:steer-with-agents-md. also: lathe:return-after-absence, lathe:told-what-was-lost, lathe:python-state-persists (DESIGN.md "Code Sandbox"; tagged upstream Lathe tests; BayLeaf's own configuration is not separately tested)
- **preview-private-by-default** ?: every exposure requires the agent to choose private or public; private is the guidance and fails closed to the owner's login, but nothing enforces the choice: public links are possible and the risk of a model choosing public is stated, not hidden. serves: journey:participant-exposure-known. also: lathe:wrapper-plugs-in (DESIGN.md "Accepted risk"; api/PREVIEWS.md)
- **sandbox-deletion-elsewhere** ?: asking the agent to delete the sandbox returns guidance to Delete Sandbox on the API dashboard, with no confirmation dialog and no Daytona request; BayLeaf's deletion revokes sandbox credentials and verifies removal. serves: journey:take-everything-out. also: lathe:deletion-elsewhere (tools/lathe/valves.public.json; Lathe 2.1.1+ unit tests; Adam's prod playtest 2026-11-28)
- **sandbox-secrets-warned** ?: credentials placed in the sandbox's environment settings are masked in the UI but readable by the agent's shell, and the user is told to scope them narrowly. serves: journey:toolkit-tradeoff-at-toggle. (DESIGN.md "UserValves")
- **workspace-consent-per-chat** ?: each chat starts with no Google access; the user consents per capability, up to a read-only ceiling; tokens live only in memory and vanish on restart. serves: journey:toolkit-tradeoff-at-toggle, journey:direct-integration-own-credentials. (gws_toolkit; chat/multiworker tests a lab variant, not production)
- **trifecta-understood** obs: a user who enables Workspace and web together can say how private data could leak through them. serves: journey:can-say-where-prompt-went.

### 5. Shape context (platform: Shape, Deepen)
- **personal-prompt-applies** ?: a personal system prompt is applied to every new chat and visibly changes behavior; Basic suggests it when the user keeps re-pasting context. serves: journey:personal-system-prompt. (GETTING-STARTED "Customization"; Basic prompt "Persisting context")
- **personal-prompt-lifetime** ?: the user can find that the personal prompt and profile fields last as long as the account, not 30 days, and that clearing them is on them. serves: journey:storage-stated-truly. (PRIVACY.md, RETENTION.md "Self-descriptions"; stated in docs, not in the settings screen)
- **no-hidden-memory** ?: Chat keeps no automatic memory; what carries between chats is what the user put there. serves: journey:explain-agent-behavior. (global builtin-tool defaults in DESIGN.md; no test)
- **agent-reads-not-authors** ok: the agent can read platform skills but cannot create tools or skills from a conversation, even for admins. serves: journey:explain-agent-behavior. (chat/functions/*/test_function.py, authoring-block test)
- **skill-reading-visible** ?: when the agent consults a skill, the call appears in the conversation and can be expanded. serves: journey:explain-agent-behavior. (lazy skill loading, DESIGN.md "Global Admin Settings")

### 6. Course work (platform: Shape, Build for others, First win)
- **course-prompt-from-canvas** ?: an instructor changes the course agent's behavior by editing a Canvas page, without signing in to Chat; new chats pick it up. serves: journey:course-fit-without-operator. (DESIGN.md §4; no test; existing chats keep the cached prompt)
- **course-reads-stay-in-course** ok: the course agent reads only this course's published, course-wide Canvas content; hidden items look the same as missing ones; no student records. serves: journey:course-fit-without-operator, journey:participant-exposure-known. (tools/brace3_canvas_toolkit/test_tool.py)
- **course-github-public-only** ok: the course agent inspects public repositories, commits, Actions and Pages evidence, and private or redirected repositories fail closed. serves: journey:course-fit-without-operator. (tools/brace3_github_toolkit/test_tool.py)
- **course-drive-shared-library** ok: the course agent reads Docs, Sheets and Slides shared with the course identity, requires course membership even for admins, and searches one folder at a time. serves: journey:course-fit-without-operator. (tools/brace3_drive_toolkit/test_tool.py; no per-course file separation)
- **submit-transcript-as-work** ok: a student submits the conversation, with tool calls and reasoning, to a Canvas assignment in this course after confirming; nothing uploads without confirmation or an enrollment match. serves: journey:first-class-task, journey:take-everything-out. (functions/brace3_submit_action/test_function.py; non-admin end-to-end unverified)
- **grader-sees-process** ?: a TA reads a submitted transcript and sees what the agent read and did, in a stable, parseable format. serves: journey:course-policy-with-reasons. (DESIGN.md transcript schema; grader workflow untested)
- **course-setup-self-service** gap: an instructor creates a course agent, its group and its credentials without the operator, using their own Canvas authority. Today the operator provisions placeholders, the group, the model and the tokens. serves: journey:course-fit-without-operator. also: Build for others
- **course-exposure-known** gap: a student in a course agent can find, in the chat, what the instructor's credentials let the agent read and where a submitted transcript goes. serves: journey:participant-exposure-known.

### 7. Keep or delete (platform: Trust, Move beyond)
- **chats-follow-me** ?: a conversation started on the phone continues on the laptop. serves: journey:arrive-on-phone. (upstream; USE-CASES)
- **expires-after-30-days** ok: conversations inactive for 30 days are deleted daily, and orphaned attachments are swept after a 24-hour grace; incomplete inventories abort rather than guess. serves: journey:storage-stated-truly. (chat/test_retention_cleanup.py)
- **hold-preserves** ok: accounts under a records hold, and admins, are never deleted by the job; a hold placed or activity seen just before deletion stops it. serves: journey:storage-stated-truly. (chat/test_retention_cleanup.py)
- **inactive-account-removed** ok: an account with no activity for 18 calendar months is deleted with its chats; invalid or future timestamps never authorize deletion. serves: journey:storage-stated-truly. (chat/test_retention_cleanup.py)
- **inactivity-warned** gap: a person is warned before their account or chats expire. Account deletion sends no advance notice, and BayLeaf has no outbound mail channel; past notices were emails the operator wrote by hand. serves: journey:take-everything-out.
- **policy-change-in-time** gap: a person learns of a retention change before it deletes their work. The 2026-11-14 shortening applied the same day, with a banner after the fact; the trade was one policy state for the operator against an export window for users. serves: journey:storage-stated-truly.
- **self-descriptions-expire** gap: self-descriptions expire on the conversation clock while access persists on the account clock. Blocked upstream. serves: journey:storage-stated-truly.
- **delete-is-real** ?: deleting a chat in the UI removes it from the live database at once; attachments follow within about 48 hours; backups age out on the host's schedule. serves: journey:take-everything-out. (RETENTION.md §2, §4; no test of the UI path)
- **export-everything** ?: Settings, Data Controls, Export Chats gives a JSON copy of the user's conversations. serves: journey:take-everything-out. (PRIVACY.md "Your controls"; upstream)
- **close-account-by-request** ?: a person can ask for their account and data to be deleted, by email. serves: journey:take-everything-out. (PRIVACY.md)
- **aggregate-analysis-disclosed** ?: a Reviewer finds that the operator may run a de-identified, aggregate analysis of chats, and how long its intermediates live. serves: journey:operator-capability-legible. (PRIVACY.md; chat/analysis/clio-gist)

### 8. Leave (platform: Move beyond, Cross borders)
- **onward-when-outgrown** ?: when someone wants local files, more control or operator-blind storage, the agent points to a desktop agent on the BayLeaf API, and beyond BayLeaf, and treats leaving as a legitimate use. serves: journey:chat-to-desktop, journey:swap-provider-keep-context, journey:informed-refusal. (skills/offramp; GETTING-STARTED "Customization")
- **personal-endpoint-border** ?: choosing a personal model endpoint is said, at the moment of choosing, to leave BayLeaf's ZDR promise. serves: journey:borders-named-consistently. (PRIVACY.md subprocessors; in-product wording unaudited)
- **sensitive-work-moved** obs: a user with something the operator should not read moves that work to the API, desktop or Pouch, and can say why. serves: journey:can-say-where-prompt-went, journey:choose-sealed-knowingly.
- **request-from-chat** ?: a user who hits a wall finds how to file a request or contact the operator from inside Chat. serves: journey:group-request-traceable. (Help model; SUPPORT.md; no in-product link audited)

## Cross-surface journeys

**Landing to first win.** A First-year finds bayleaf.dev from a syllabus
(journey:hear-by-name), signs in (chat:campus-sign-in), asks Basic "how are my
chats stored?" (chat:storage-answer-in-conversation) and gets a first answer
(chat:first-answer-from-basic). Handoff: a link and a campus sign-in. The
landing page's model FAQ (proposed landing:exact-model-named) is the only place
the exact model is named, so chat:which-model-am-i-talking-to depends on it.

**Chat to a sandbox and back.** A Tinkerer enables Code Sandbox; the agent
reports no sandbox and sends them to Sandboxes (chat:sandbox-setup-elsewhere →
sandbox:one-workspace-many-apps), where a managed app provisions one
under a separate sign-in; back in Chat, the same workspace wakes
(chat:sandbox-keeps-files). Exposing a service hands off again: a private
preview needs the owner's API login (chat:preview-private-by-default →
sandbox:app-links-owner-only). Two sign-ins for one person is the seam worth testing.

**Chat to desktop.** A Grad builder outgrows the personal prompt
(chat:personal-prompt-applies), asks how to keep conversations off the server,
and the offramp skill points them to OpenChamber on the API
(chat:onward-when-outgrown → journey:chat-to-desktop,
api:one-command-desktop). The handoff carries nothing: no transcript export into
the desktop agent, no shared skill format between Chat skills and AGENTS.md.

**Chat to Pouch.** A Lab persona on a borrowed computer realises a saved chat
stays on a server (chat:off-the-record-chat) and that a temporary chat still
uses the operator's machine; Pouch keeps the transcript in the browser
(pouch:L3, journey:borrowed-computer-no-trace). Chat does not mention Pouch
today; the offramp skill covers desktop, subscriptions and Tinfoil only.

**Canvas to Chat to Canvas.** An Enrolled student opens the course agent, which
reads the assignment from Canvas (chat:course-reads-stay-in-course), works, and
submits the transcript (chat:submit-transcript-as-work); the TA reads it in
Canvas (chat:grader-sees-process, journey:course-policy-with-reasons). The
transcript leaves Chat's 30-day clock for Canvas's records regime, which is the
point: coursework belongs in the course's system of record.

**Chat to the commons.** A Skeptic reads Basic's system prompt through Help
(chat:system-prompt-visible), finds it on GitHub, and files an issue
(chat:request-from-chat → journey:group-request-traceable; the commons has
no map yet).

**Chat as Lathe's hosted platform.** Lathe's map treats BayLeaf Chat as its
*hosted platform* constellation: provisioning, deletion, previews and retention
live outside Lathe (lathe:provisioning-elsewhere, lathe:deletion-elsewhere,
lathe:wrapper-plugs-in). Two Lathe stories stay open on both sides:
lathe:many-workers-one-truth (live multi-worker qualification, lathe#110) and
lathe:retention-is-the-admins-job, a gap Lathe ships no reference job for and
that BayLeaf shares as journey:warned-before-loss. `lathe:` citations resolve
against `tools/lathe/journeys.slugs`, refreshed on each Lathe bump.

## Pins

Existing tests or behaviors that look like pins of prototype detail. Labeled
here; not changed.

- pin: the transcript's tool-result collapse threshold (256 bytes of UTF-8 YAML)
  in functions/brace3_submit_action/test_function.py
  (`test_tool_result_openness_uses_rendered_yaml_utf8_bytes`). The need is
  "readable transcript"; the number is taste. The schema version attribute, by
  contrast, is a contract with graders and is not a pin.
- pin: `test_metadata_matches_public_tools` and
  `test_metadata_matches_named_tools_and_excludes_reserved_context` in the
  Brace3 toolkit tests pin generated tool-schema shape, an Open WebUI artifact.
- pin: the course ID is derived from the model ID (`brace3-NNN`) for the Canvas
  prompt fetch. A naming convention doing authorization work; a rewrite should
  carry the course in explicit metadata, as the GitHub toolkit already does.
- pin: course toolkits appear in enrolled users' tool pickers on other models,
  because Open WebUI requires a tool read grant for model-bound tools. Users
  perceive it; nobody needs it.
- pin: the rate-limit numbers (10 per minute, 100 per hour, 1000 per 60 hours),
  process-local and reset on restart. The need is a legible sufficiency limit
  (chat:allowance-before-limit); the numbers are tuning.
- pin: Basic's opt-out phrase (mention "system prompt" in the personal prompt
  to stop reminders) and the suggestion prompts (a countdown-timer artifact, a
  UCSC joke). Prototype charm; keep the two storage and model questions.
- implementation, not journey: chat/multiworker/test_state.py (a lab for shared
  toolkit state, not deployed), chat/scripts/test-lathe-rollout.py (operator
  rollout safety), the pagination and envelope cases in
  chat/test_retention_cleanup.py, and the probe's model-tracking checks in
  chat/probe/index.test.mjs. All useful; none cites a person's need.

## Upward

*Merged into [../JOURNEYS.md](../JOURNEYS.md) on 2026-11-28; kept here as the record of what this map reported.*

**(a) Platform stories Chat should serve but does not.**
- journey:allowance-visible: Chat has no meter; the limit appears only as an
  error that names a single model although the limit pools all models.
- journey:toolkit-tradeoff-at-toggle: the trade-off is explained by the guide
  and by the agent after it reads a skill, not at the toggle.
- journey:course-fit-without-operator: only prompt editing is self-service;
  groups, rosters, models and Canvas and GitHub credentials are provisioned by
  the operator, with the operator's own Canvas token.
- journey:borders-named-consistently: Chat's words are Open WebUI's
  ("Integrations", "Tools", "Temporary Chat", "Data Controls") and match neither
  pouch/LANGUAGE.md nor the platform's border names.
- journey:take-everything-out: export exists, but account deletion is by email
  to the operator, and no one is warned before expiry.
- journey:borrowed-computer-no-trace: Chat never points to Pouch, the surface
  built for it.

**(b) Proposed new platform stories.**
- `retention-change-before-it-bites`: a person learns of a storage-policy
  change in time to act on it (export, delete, move). Names the trade between
  operator simplicity and users' window. (Trust)
- `transcript-as-coursework`: AI-assisted work is submitted with its process,
  and graders can read what the agent saw and did. Students and Instructors.
  (Build for others, Lead)
- `course-data-boundary-legible`: participants in an instructor-run agent can
  see what the instructor's credentials let the agent read. Generalizes
  journey:participant-exposure-known beyond Rooms and Inboxes. (Trust)
- `exact-model-findable`: from inside any surface, a user can find the exact
  model and provider behind a persona in one step, even when the model cannot
  name itself. (Deepen)
- `transcript-as-editable-document`: a user edits and branches a conversation
  to practise context work that vendor apps hide. L-env. (Shape)
- `personal-endpoint-crossing`: bringing one's own model endpoint into a hosted
  surface leaves the platform's inference promise, and the surface says so. Also
  propose adding "BayLeaf-selected vs. personal endpoint" to the borders in
  section 4.

**(c) Platform-map claims this reading contradicted.**
- Section 4 says Chat teaches "L-data at toolkit toggles". The toggles teach
  nothing beyond a tool description; the teaching is done by the agent after it
  reads a skill, and by GETTING-STARTED.md.
- Section 4 gives Chat's reach as "campus accounts (CILogon)". More exactly:
  any CILogon identity whose asserted email domain is exactly `ucsc.edu`; the
  identity-provider hint is not enforced. On/off campus is not a Chat border.
- Section 4 gives Chat's trust root as BayLeaf alone. DigitalOcean hosts the
  database and its backups, which keep deleted rows until they age out.
- journey:oncampus-no-setup lists "Chat sign-in" as getting an answer "without
  creating anything". First sign-in creates an account on an 18-month clock and
  requires campus Duo; it is not the keyless path.
- journey:course-fit-without-operator is marked **?**. For the "without
  operator" part it is a **gap** (see (a)).
- journey:allowance-visible notes Chat wording as unaudited. Audited: a
  wait-time error exists, no meter, so **gap** for Chat.
- GETTING-STARTED.md (not the platform map, but cited by it) says sandbox links
  "can only be followed by the logged-in user". DESIGN.md says public access
  exists and the model may choose it, an accepted risk. It also says deleted
  chats are "no longer accessible by the operator"; backups and the up-to-48-hour
  attachment window qualify that. It calls toolkit opt-in "per-message"; Open
  WebUI's tool selection appears to persist per chat (worth verifying).
- chat/DESIGN.md §3 says missing-sandbox errors point to the API dashboard; the
  recorded valve message points to Sandboxes and a managed app. Doc drift
  inside Chat.
