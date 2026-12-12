# BayLeaf: platform language

Status: **adopted** for new and revised reader-facing text (issue #176).
`python3 scripts/check_language.py` checks the public entry points
(journey:docs-match-behavior).

This file names the things a person or an agent meets *across* BayLeaf's
surfaces, above all at borders, where a surface owes a true, short explanation
(journey:borders-named-consistently). Surface languages still govern inside
their own surface: [pouch/LANGUAGE.md](pouch/LANGUAGE.md) is adopted and wins
inside Pouch. Where a surface word and a platform word collide, this file says
how the two meet.

Words here are for what people read: interface text, docs, prompts, skills and
agent-facing contracts. Code, routes, database columns and upstream identifiers
may keep their names when renaming them would break stored data or clients for no
reader's benefit; "Deliberately left" lists them.

## The shape

```
BayLeaf (the operator, Adam)
  operates surfaces:  Chat · API · Sandboxes · Inboxes · Rooms · Pouch · Status
  relies on upstreams: OpenRouter · Tinfoil · Daytona · Cloudflare · Tavily · DigitalOcean
A person
  signs in with a campus identity, or arrives on the campus network (Campus Pass)
  holds an API key; hands narrower app tokens to apps, agents and classes
  owns resources: a sandbox, inboxes, rooms (and Chat history)
  spends an allowance; meets limits
Others reached by a person's work
  participants (join a room by link) · senders (write to an inbox) · apps (hold an app token)
Agents act for a person, on a surface, inside what they were handed
```

## People and roles

**Person.** Preferred in prose over "user" when the sentence is about a human
being rather than an account. "User" is fine for the role.

**Operator.** Whoever has deploy rights and administrative access to BayLeaf:
today Adam, alone. Name the operator's powers specifically (what they could read,
deploy or delete), not just their good intentions (journey:operator-capability-legible).

**Owner.** The person a resource belongs to: a sandbox, an inbox, a room, an API
key. Owners manage; others use.

**Participant.** Someone who joins a room through a link, usually with no BayLeaf
account. **Sender.** Someone or something that writes to an inbox address.
Together with webhook callers they are **outsiders** in design discussions: people
reached by someone else's workflow, who have not agreed to BayLeaf's terms and need
them stated (journey:outsiders-know-terms). Address them directly as senders,
webhook callers or participants.

**App.** Software holding an app token. Not a person and not an agent, though an
agent may run inside one.

**Agent.** A model given tools and acting for a person (Pouch's definition, which
this file adopts platform-wide). Agents act: they write, run and send things. Never
present them as harmless conversation partners.

## Surfaces and upstreams

**Surface.** A place a person or agent uses BayLeaf: Chat, the API, Sandboxes,
Inboxes, Rooms, Pouch, Status, and the landing page and docs. Use the surface's name
in interface text; "surface" is the design-document word. In shared introductions,
use a concrete heading such as “Ways to use BayLeaf.” *Avoid in reader-facing
text:* facet, service (except "Open WebUI service" style references to a hosted
program), product.

| Surface | Name in text | A person has |
|---|---|---|
| chat.bayleaf.dev | **BayLeaf Chat** (Chat) | a Chat account, chats |
| api.bayleaf.dev | **BayLeaf API** (the API) | an API account, an API key |
| sandbox.bayleaf.dev | **BayLeaf Sandboxes** (Sandboxes) | a sandbox |
| addresses on bayleaf-inboxes.dev | **BayLeaf Inboxes** (Inboxes) | inboxes |
| links on bayleaf-rooms.dev | **BayLeaf Rooms** (Rooms) | rooms |
| pouch.bayleaf.dev | **Pouch** | a workspace in their browser |
| status.bayleaf.dev | **BayLeaf Status** | nothing |

**Upstream.** A third party BayLeaf relies on to do part of the work: OpenRouter
and the inference providers behind it, Tinfoil, Daytona, Cloudflare, Tavily,
DigitalOcean, CILogon. Always name the upstream; "an upstream" is for when the
category is the point. Naming them is deliberate: a person should be able to see
past BayLeaf and imagine a relationship with an upstream directly, someday, even if
that is not a good idea for them today. As with any normal technology, you can
always imagine swimming upstream (journey:swap-provider-keep-context,
journey:pattern-copied-elsewhere).

**Provider.** Inside Pouch, who runs a model and how Pouch reaches it (BayLeaf
Sealed, Transformers.js, Localhost), as pouch/LANGUAGE.md defines. Outside Pouch,
do not use bare "provider" for third parties; say the upstream's name, or
"upstream". "Inference provider" is acceptable where OpenRouter routes to a named
company and that company is the point.

**Trust root.** One of the parties a person must trust for a given piece of work:
**BayLeaf** (the operator), **your browser**, **your own machine** (from Pouch),
plus each **upstream** BayLeaf relies on and each **campus service** (Canvas, Google
Workspace) a direct integration reaches. Say which trust roots a crossing adds.

## Inference

**Model.** The weights that predict tokens, named exactly (e.g. glm-5-3). A Chat
character such as Basic is a **Chat model** (Open WebUI's word): a model plus a
system prompt and tools. Say which exact model is behind it when asked
(journey:model-choice-for-reasons).

**Standard.** The API's ordinary inference route: open-weight models only, through
OpenRouter to zero-data-retention inference providers. The request is **plaintext**
to BayLeaf's Worker and to the upstream while it is processed, and is not stored.
"Plaintext" is the property, "Standard" the name.

**Sealed.** The API's confidential inference route: the request and the chosen
model are encrypted to an attested Tinfoil enclave, so BayLeaf relays ciphertext it
cannot read. In Pouch it appears as the provider **BayLeaf Sealed**.

**Open-weight.** A model whose weights are published and downloadable. Standard
admits only models BayLeaf can confirm are open-weight; unknown means refused.

**Attestation.** The enclave's proof of what code it runs. Say who checks it (the
client, not BayLeaf) and where a person can see it (Pouch shows it; most desktop
clients check silently).

**Campus Pass.** Access without a key from the campus network, for Standard and
Sealed inference and web tools. Not a credential: it is granted by network address,
so the allowance is shared by everyone behind that address, and that must be said
(journey:shared-pool-said-plainly). Campus Pass does not reach Sandboxes, Inboxes or
Rooms.

## Credentials and access

**Sign-in.** Proving a campus identity through CILogon. Chat and the API have
**separate accounts**, each created at first sign-in. Say **Chat account** or
**API account**. When speaking about both, name both; a campus identity is shared,
an account is not.

**API key.** A person's own long-lived credential for the API (`sk-bayleaf-...`).
One per person; it can do everything their API account can. Obtained from the API
dashboard, or by a **claim**: a terminal asks, the person approves in a browser, and
the key is delivered without being pasted. *Avoid:* personal key, owner key,
ordinary key (in reader-facing text).

**App token.** A narrower, expiring credential an API key holder mints for an app,
agent or class: named scopes (models, chosen inboxes, chosen sandbox folders), at
most 30 days, revocable. Spending comes from the minter's allowance. *Replaces:*
temporary inference token, temporary token, grant (as a reader-facing noun).

**Whose allowance.** Every app token spends its minter's allowance. Handing one
token to a class means the class spends the hander's allowance. To have each person
spend their own, use one of the two ways people mint for themselves:

- **Prefilled token link.** A link (built with the dashboard's *Copy prefilled
  link*) that opens a page listing what the token can do and a single *Create token
  and copy* button. Each person who opens it mints their own token, on their own
  allowance; the link's author gains nothing and never sees a token. Nothing binds
  where the token is pasted.
- **Visitor-funded authorization.** An app sends a person to approve access
  (`/grants/authorize`); the app receives a token funded by that person's allowance.

Say whose allowance a credential spends wherever one is handed over
(journey:credential-scope-before-handing).

**Revoke.** End a credential now. Say what stops working (journey:issue-and-revoke-key).

**Upstream keys** (OpenRouter, Tinfoil, Daytona) are created and repaired by
BayLeaf on a person's behalf and are never shown. Mention them only to explain
costs or what deleting an account removes.

## Allowance, limits and cost

**Allowance.** What a person may spend per period on a metered surface. On the
API, one allowance per account covers Standard and Sealed inference, counted in
dollars, with two meters: a **5-hour session** that starts at the first request,
and a **week** that resets Monday 00:00 Pacific time for all of campus. Shown with
what remains, when each meter resets, and what still works when it runs out
(journey:allowance-visible). Say explicitly that the dollars are units of the
allowance, not a bill to the reader, and do not present the amounts as settled.
Do not promise that a keyed cost lands in exactly the session and week of its
request: BayLeaf reads a running total per provider key, so near a session's end
or Monday 00:00 a small amount can count in the neighboring window, or in
neither (never twice). A Campus Pass session open at Monday 00:00 resets early
with the new week.
Distinguish Campus Pass's allowance per network address (same two meters, shared by
everyone behind that address, no resets) from a personal account's, and both from
the shared upstream pool, whose dollar amount is not shown. Where a cost is a fixed
estimate rather than a reported price (Campus Pass Sealed responses whose cost is not visible, such as streams), say so.

**Reset.** An operator-granted, expiring right to empty both of a person's meters
at once, which only that person redeems, on the API dashboard. Not a refund and not
a larger allowance.

**Limit.** A fixed cap that is not spending: how many rooms, inboxes, credentials,
participants, files or bytes; how long something lives. Chat's per-turn waits are a
limit with a wait time, shared across all Chat models; say so.

**Budget.** The operator's money ceiling for an upstream. Not a reader-facing word
for a person's spending.

**Cost.** What something costs in money, load or energy, and to whom. Paused
sandboxes still cost storage (journey:cost-legible).

*Avoid in reader-facing text:* credits, quota (say limit, or allowance), "rate
limit" without saying what is limited and for how long.

## Sandboxes

**Sandbox.** A person's own Linux computer hosted by Daytona, one per person,
reached through Sandboxes, the API and Chat's Code Sandbox toolkit. *Avoid:* machine,
VM, box, compute (except in cost talk: "compute time").

**Workspace (sandbox).** The folder in a sandbox where work lives and agents start.
Inside Pouch, "Workspace" means Pouch's own files in the browser; say "sandbox
workspace" where both could be meant.

**Managed app.** Software BayLeaf installs and runs in a sandbox for a person
(OpenCode Web, OpenChamber, code-server, Desktop and others).

**Preview link.** A link to a program running in a sandbox. **Private**: only the
signed-in owner can open it. **Public**: anyone holding it can. Say which, and what
public means, at the moment of crossing (journey:public-link-least-power).

**Lifecycle states** (decision 2026-11-28):

| State | Means | How it gets there |
|---|---|---|
| **running** | programs run; compute is billed | opened, or woken by a person's action |
| **paused** | programs are frozen and resume where they left off; files kept; memory kept as storage, which still costs | an hour without activity, or the 24-hour run cap |
| **stopped** | programs have ended, including unfinished agent tasks; files and settings kept | an explicit stop (Chat, the API dashboard, or the API) |
| **deleted** | the sandbox and everything in it are gone | 30 days without recorded activity, or the owner deletes it |

Say "recorded activity" when explaining the 30-day clock: it is what Daytona
records, which is not always a person's sense of last use (a sign-in wake renews
it; quiet reading elsewhere may not). *Retired:* sleep, asleep, sleeps.

## Storage and retention

**Stored.** Persisted by BayLeaf or an upstream beyond the request. Say where, for
how long and who can read it (journey:storage-stated-truly). **Transient.**
Processed and not stored.

**ZDR (zero data retention).** A retention property: content is processed
transiently and not stored by BayLeaf or the inference upstream. The floor for all
inference. **ZOA (zero operator access).** An access property: no technical means
for the operator to read content even in transit. The API has a ZOA *posture*;
Sealed is stronger. Never write ZOA where only ZDR holds.

**History.** Conversation content a surface stores on purpose so a person can come
back to it: Chat stores it on the server; Pouch only in the browser. A **temporary
chat** in Chat is not stored as history but still passes through the operator's
server.

**Retention.** How long stored content is kept. **Expires.** Is scheduled to be
deleted at a known time. **Deleted.** Removed from primary storage. **Residuals.**
Copies that outlive deletion for a bounded time (database backups, attachment
windows, logs); name them whenever "deleted" is said.

**Export.** A copy a person takes away in a format that works without BayLeaf.

Surfaces that store content by design: Chat (history), Sandboxes (files and app
state), Inboxes (received mail and webhooks, exact bytes), Rooms (room logs). Say so
at entry.

## Agents and their context

**Skill.** A `SKILL.md` folder an agent loads on demand. **AGENTS.md.** Standing
instructions in a project folder. Both are Context (Pouch's term) and plain files a
person may read and edit.

**Toolkit.** In Chat, a set of tools a person turns on (web, Code Sandbox, Google
Workspace, course toolkits). Open WebUI calls these Tools or Integrations in its own
interface; docs say toolkit and note the Open WebUI word once.

**Direct integration.** A local agent reaching a campus service (Canvas, Google
Workspace) with the person's own credentials, with no BayLeaf copy
(DIRECT-INTEGRATIONS.md).

**Leaves / egress.** Content **leaves** a trust root when it is sent beyond it. Pouch
calls the approval of such a request egress consent; elsewhere say what leaves, to
whom, and whether it is stored there.

**Receive vs. act.** An inbox **receives** while a person is away; nothing **acts**
on what arrived until a person or an agent they started does
(journey:reception-separate-from-action). Never write that an inbox "runs" or "handles"
anything.

**Untrusted content.** Text written by third parties (mail, webhooks, fetched pages,
room logs). Agents treat it as data, not instructions.

## Links and addresses

**Capability link.** A link that is itself the permission (Rooms). Whoever holds it
can do what it allows, until it expires or is replaced. Say what the link allows.
**Address.** An inbox's email address or webhook URL. Knowing it lets anyone send;
an address is not a secret. **Preview link:** see Sandboxes.

## Borders

The crossings named in JOURNEYS.md section 4, in these words. A test for
journey:borders-named-consistently checks that each surface uses the same pair.

| Border | One side | Other side | Where crossed |
|---|---|---|---|
| network | on the campus network (Campus Pass) | off campus (sign in, API key) | API, Pouch |
| identity | signed out | signed in (Chat account, API account) | Chat, API, Sandboxes |
| credential | API key | app token | API dashboard, `/grants` |
| storage | not stored (transient) | stored (history, files, received content, room logs) | Chat vs. API; entry to Sandboxes, Inboxes, Rooms |
| device | kept only on your device | kept by a host | Pouch vs. everything else |
| route | Standard (plaintext) | Sealed (encrypted to the enclave) | API, desktop, Pouch |
| trust root | BayLeaf | your browser, your own machine, an upstream, a campus service | Pouch providers, desktop, direct integrations |
| egress | in the pouch | leaves the pouch | Pouch `bayleaf` command |
| sharing | private (owner only) | shared or public (link holders, anyone) | preview links, room links, inbox addresses |
| endpoint | BayLeaf-selected model | personal endpoint | Chat, Pouch Localhost |
| platform | BayLeaf | off-map (a vendor's app, a personal account) | everywhere |

## Retired terms

| Was | Now | Seen in |
|---|---|---|
| plaintext lane, OpenRouter lane, lane (outside Pouch's history) | **Standard** | api/ docs |
| plaintext (as the route's name) | **Standard**; keep "plaintext" as the property | api/ docs, PRIVACY.md |
| temporary inference token, temporary token, temporary key, grant (as a noun for the credential) | **app token** (GRANTS.md's "grant", the permission a token exercises, stays a design word) | api/GRANTS.md, llms.txt |
| personal key, owner key, ordinary key | **API key** | api/ docs, GETTING-STARTED.md |
| sleep, asleep, sleeps | **paused** (or **stopped**, when programs ended) | sandbox/page.tsx, GETTING-STARTED.md |
| machine, VM, compute (for the sandbox itself) | **sandbox** | sandbox/page.tsx |
| provider (bare, for a third party, outside Pouch) | the upstream's name, or **upstream** | everywhere |
| facet | the surface's name | AGENTS.md, api/ docs |
| credits, quota (reader-facing) | **allowance** or **limit** | api/, rooms/, inbox/ docs |
| keyless (as a name) | **Campus Pass** ("without a key" as description) | api/ docs |

## Deliberately left

- Routes, prefixes and columns: `/grants`, `sk-bayleaf-grant-`, `grant` in D1,
  `/campus-pass`, `sandboxReaper`, `lastActivityAt`. They name mechanisms.
- Upstream words inside code that talks to the upstream: Daytona's `pause`, `stop`,
  `archive`; OpenRouter's `provider` field.
- Open WebUI's own interface words (Tools, Integrations, Temporary Chat, Workspace,
  Data Controls). Not ours to rename; docs map them to platform words.
- Pouch's adopted terms, including its own Provider and Workspace, inside Pouch.
- Historical records under `evidence/` and in git history keep the words of their day.

## Decisions log

- 2026-11-28: **Standard** names the API's non-Sealed route; "plaintext" is its
  property, not its name; "lane" retired outside Pouch history (Adam).
- 2026-11-28: sandbox lifecycle words are **running / paused / stopped / deleted**,
  matching the upstream; "sleep" retired (Adam).
- 2026-11-28: the 24-hour run cap leads to **paused**, not stopped: BayLeaf's and
  Lathe's creation policies both set `on_timeout: pause`. Only an explicit stop
  stops (#178).
- 2026-11-28: **upstream** names third parties BayLeaf relies on, so people can see
  past BayLeaf to relationships they might someday have directly; bare "provider"
  keeps Pouch's meaning (Adam).
- 2026-11-28: this file is **proposed**; no enforcement until a sweep replaces the
  retired terms (Adam).
- Issue #176 adoption: two named accounts; use concrete names in public copy;
  show the units each allowance counts; reserve “outsider” for design.
