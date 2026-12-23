# Privacy

> [BayLeaf](https://bayleaf.dev): a situated counterplatform for Generative AI at UC Santa Cruz

This is a plain-spoken summary of what BayLeaf collects, where it goes, and how
long it lives. The canonical retention policies for each service are kept in the
public repository and linked below. Last updated: December 2026.

## What BayLeaf is, for privacy purposes

BayLeaf is a single-operator, faculty-operated service run by
[Adam Smith](mailto:amsmith@ucsc.edu) (Dept. of Computational Media) for the UC
Santa Cruz campus community. It is *not* a system of record. Anything users want
to keep should be copied into an appropriate destination (Google Drive, email,
Canvas, GitHub, etc.) before retention windows close.

Following a security review by the UC Santa Cruz Information Technology Services
(ITS) office, the campus Chief Information Security Officer (CISO) and his team
cleared BayLeaf, on technical security grounds, to handle data up to
[**Protection Level 3 (P3)**](https://its.ucsc.edu/get-support/it-guides/data-and-it-resource-classification/data-protection-levels/)
under UCSC's data classification policy. That is a *security* determination, not
blanket authorization for every use of regulated records. There is no separate
platform-wide Registrar approval pending: restrictions apply to particular uses.
Users are responsible for ensuring their use of student education records complies
with FERPA and other applicable rules. Never paste P4 data at all (e.g.
health information, payment card data, or personally identifiable information
classified at P4). The review attests to BayLeaf's security posture, not to
institutional adoption: BayLeaf remains a faculty-operated service, not an
ITS-operated or ITS-supported one.

## What gets collected

- **Inboxes (authenticated campus community, opt-in):** BayLeaf Inboxes on
  `bayleaf-inboxes.dev` deliberately stores received email and webhook content in
  a dedicated Cloudflare R2 bucket and bounded metadata/search text in a separate
  D1 database. This is **not zero-data-retention storage or zero operator access**:
  the administrator and Cloudflare can technically access stored content. Raw mail
  includes mail-server and sender headers such as `Received`; HTTP paths, queries, bodies
  and other headers can contain personal data or secrets. Selected authentication,
  cookie and network headers are redacted/dropped for HTTP, not a general secret
  scrubber. Write credentials are hashed, shown once and revocable. New email
  inboxes can require a verified DKIM signature from an allowed domain, optionally
  pinned to a selector. This verifies domain signing authority; the individual
  sender’s identity remains unverified. Arrivals never trigger inference, forwarding,
  replies or agent execution. Authenticated campus owners have had access since
  October 21, 2026; the remaining qualification tests are accepted limitations
  (see [Inboxes qualification](inbox/QUALIFICATION.md)). See
  [the Inboxes contract](inbox/DESIGN.md).
- **Inboxes operational telemetry:** fixed-window aggregate counts cover email and
  webhook acceptance/rejection, inbox lifecycle and cleanup outcomes. Records
  contain no inbox/account identifiers, addresses, sender IPs, headers, paths,
  subjects, filenames, credentials or payloads. Reads require the separate
  operator capability. Retention is at most **90 days**, including local export
  buffers; retry and recovery limits mean these are operational observations, not
  authoritative billing or guaranteed delivery counts. Identifier-free browser
  arrivals are enabled on the Proxies
  apex (`/` and `/unavailable`) and Inboxes apex (`/`), using the same first-party
  browser policy. Unavailable preview browser
  navigations hand off to the generic apex page without forwarding their hostname,
  path or query. Preview applications, inbox receipt URLs, authenticated diagnostics
  and plaintext `/llms.txt` requests are excluded. Capability-host referrers are
  discarded at source and rejected by the collector.
- **Rooms (authenticated campus community, opt-in):** BayLeaf Rooms on
  `bayleaf-rooms.dev` deliberately stores what participants add to a room: JSON
  entries, or Yjs document updates in co-editing rooms. Each room keeps its
  entries, its label, its credentials' labels, scopes and expiry, and a SHA-256
  digest of each credential secret (the secret itself is shown once and not
  stored) in its own Cloudflare Durable Object. A separate D1 database indexes
  each room's owner (an opaque account generation, never an email), label,
  codec, and creation and expiry times. This is **not zero-data-retention storage
  or zero operator access**: the administrator and Cloudflare can technically
  access stored content. Every link holder can read and export the whole room,
  and credential labels are visible to every participant, so use pseudonyms. In
  ordinary rooms the server stamps each entry with the label of the credential
  that wrote it; co-editing rooms carry no such stamp. Presence (cursors, names,
  "ready" signals) is relayed live to connected participants, held only in
  memory while relayed and never stored. Apps, including BayLeaf's own client
  library, keep room links in the participant's browser storage on their device.
  Rooms set no cookies and never run inference, code or agents. The Rooms
  Worker has observability disabled and logs no IP addresses, content, labels or
  credentials; Cloudflare processes connection metadata as for every BayLeaf
  Worker (see edge logs below). Rooms are for live activities, not records: keep
  grades, rosters and real-name mappings out. See
  [the Rooms contract](rooms/docs/rooms-v2.md) and
  [design](rooms/DESIGN.md).
- **Rooms operational telemetry:** aggregate counts in fixed 15-minute windows
  (room lifecycle, appends and their bytes, connections, presence relays and
  fan-out frames), split only by room format and a fixed outcome. They exclude
  room and credential identifiers, labels, owners, IP addresses, paths, content
  and presence state, are kept for at most 90 days like other telemetry, and are
  never published. Counting is best-effort and switched off entirely when Rooms
  telemetry is disabled.
- **Identity (Chat and API):** CruzID, email, and display name from CILogon at
  sign-in. The email is used to identify your account, route you to the right
  groups, and (for the API) tag upstream requests for per-user rate limiting.
- **Conversations (Chat):** messages and chat metadata are stored in encrypted
  DigitalOcean PostgreSQL; attachment bytes are stored separately in DigitalOcean
  Spaces. This storage lets you return to
  past conversations. They are accessible only to you and the system
  administrator. The administrator may occasionally run an aggregate usage
  analysis ([`chat/analysis/clio-gist`](chat/analysis/clio-gist/README.md)):
  an LLM, reached only through ZDR endpoints, writes a de-identified summary of
  each conversation, and the administrator reads cluster-level descriptions of
  what BayLeaf is used for. The conversation export and intermediate files are
  deleted within 30 days.
- **Pouch:** sessions, files and settings are stored in this browser, with no
  BayLeaf copy. They remain until you erase them or the browser clears its
  storage. A mounted folder or export is a separate copy on your device.
  Transformers.js runs inference in the browser; Localhost sends plaintext to
  your local model server, whose storage settings you control. BayLeaf Sealed
  sends encrypted inference to Tinfoil and exposes request metadata to BayLeaf.
  An approved `bayleaf` command can send content outside Pouch, where the
  destination’s retention applies. See [what Pouch stores and sends](pouch/README.md).
- **Sandbox files (Chat and API, opt-in):** if you use the Code Sandbox, files
  you create live inside your Daytona sandbox. There is no persistent volume
  backing it: deleting the sandbox is final.
- **Browser sandbox (managed agents, opt-in):** the sandbox-credential revision
  (issue #90, rollout pending) gives your machine a separate credential held in
  Daytona's encrypted organization Secrets service. The sandbox holds an opaque
  placeholder; Daytona substitutes the credential in HTTPS headers only for
  `api.bayleaf.dev`. This grants the existing broad keyed API access and shares
  your allowances. Daytona can access the credential and proxy-processed traffic;
  Sealed request content retains its application-layer encryption and attestation.
  Sandbox access has its own revocation control and survives revocation of your
  API key. Deletion/revocation invalidates access immediately in BayLeaf;
  owned Daytona secrets are deleted by retryable cleanup. Existing installations
  retain managed API key copies until their apps complete migration. Agent
  conversations, configuration, and files persist there and are accessible to
  programs running as you and to the platform operator. Browser-access deadlines
  do not erase that history. Inference uses Standard through OpenRouter;
  this does not make sandbox storage zero-retention or zero-operator-access.
- **Transient previews (Chat and API, experimental and opt-in):** opening a
  public or private sandbox URL sends application traffic through Cloudflare to
  Daytona. The gateway stores an encrypted temporary upstream access URL and,
  when configured, application headers,
  access policy, owner/internal-slot metadata,
  and short-lived login transactions, but does not store HTTP bodies. Owner-name
  reservations and installation identity mappings persist to prevent names being
  reassigned. Configured application credentials may already appear in tool
  arguments/history and may be reflected or stored by applications. Public
  visitors can exercise credentials injected into public previews. Browser
  application state can survive preview expiry. See the
  [preview retention schedule](api/RETENTION.md#transient-previews-bounded-poc).
- **Retired collaborative editor rooms (2026-11-04 Pacific):** CollabMD
  is no longer a supported managed app; all remaining managed
  apps use private owner-authenticated gateways. Retirement does not delete
  existing documents, comments or collaboration sidecars from the sandbox, change
  their ordinary retention policy, or recall collaborators' copies. Old managed
  room URLs no longer grant access. Retirement does not terminate existing local
  app processes or separately created previews. See the
  [historical qualification record](api/COLLABMD.md).
- **App tokens (API, opt-in when enabled):** approving an app gives it a
  temporary bearer token, limited to the scopes listed on the consent page.
  Inference scopes use your existing allowance; web search and fetch scopes use
  BayLeaf's shared web-search account, which has no per-user budget. If you
  approve the identity scope, the app learns your BayLeaf email address (a token
  you issue yourself with that scope reveals it to anyone holding the token). If you
  approve the inbox read scope (when available), the app can read everything the
  inboxes you choose have stored or will receive, until the token expires or you
  revoke it. The separate archive scope alone lets it archive or unarchive messages
  whose handles it already knows, seeing each one's sender and subject (or HTTP
  method and path) but never its body. If you approve a sandbox file read scope
  (when available), the app can read every file in the named folders under
  `/home/daytona/bayleaf-apps/` in your BayLeaf Sandbox, whoever wrote it; a write
  scope lets it create or overwrite files there. The app chooses the folder names, and
  another app using the same name shares that folder. Using such a token wakes your
  sandbox and creates one if you have none. BayLeaf
   stores grant metadata (owner, token name, permitted scopes, models, inboxes and sandbox folder names, expiry, optional app name and callback)
  and short-lived authorization transactions, not a permanent app registration.
  Expired records are removed by hourly cleanup while the feature is enabled;
  D1 backup retention also applies. The receiving app may handle or retain what
  you enter. See the [grant retention schedule](api/RETENTION.md#temporary-inference-tokens-enabled).
- **Prompt and completion traffic (API and Chat):** not stored by BayLeaf.
  Ordinary requests are streamed through OpenRouter to LLM providers operating
  under [zero-data-retention](https://openrouter.ai/docs/guides/features/zdr),
  which prohibits routine storage of prompts and responses and their use for
  training. See [OpenRouter's exceptions below](#subprocessors).
  Requests made through the API's optional Sealed
  route are encrypted by your client directly to a verified Tinfoil secure
  enclave; BayLeaf relays ciphertext and cannot read the prompt or completion.
  The [BayLeaf API](https://api.bayleaf.dev) goes further: it keeps no copy of
  this traffic and offers no operator interface to read your request content as
  it passes through (request-tracing is disabled), an approach inspired by
  [zero-operator-access](https://aws.amazon.com/blogs/machine-learning/exploring-the-zero-operator-access-design-of-mantle/)
  designs. Chat is the exception: to let you carry conversations between
  devices, it stores your message history (see below).
- **API allowance meters (API):** BayLeaf enforces each account's inference
  allowance itself. For each account it keeps one small record in a Cloudflare
  Durable Object: the dollars used in the current 5-hour session and the current
  week, when the session started, short-lived markers for requests in progress,
  and, for each provider key, a SHA-256 hash of the key (never the key) with the
  key's last lifetime spend reading. For about 90 seconds after a standard
  request ends, while BayLeaf waits for OpenRouter to post its cost, the record
  also notes your account email, that key hash and when to read it; that note is
  deleted once read, or after at most about 30 more minutes if OpenRouter cannot
  be read meanwhile. It also keeps an opaque id for your account (the same
  random id BayLeaf's database holds, so a later account at the same email never
  shares the record), and, after you redeem an allowance reset, a random id for
  that redemption so it can never apply twice, deleted at your first request
  after 35 days (or when the record is erased).
  BayLeaf counts, per day, how many such cost readings ran late, were retried,
  were skipped or failed, with no email, key or request attached, and keeps
  those counts for 90 days. BayLeaf keeps no series of past windows: the
  last recorded session and week stay until the next request overwrites them, or
  until the record is erased at account retirement, so there is no usage history
  at BayLeaf.
  Spend is read from the provider's billing counters after a request ends, not
  from your prompts or completions. **Campus Pass** has the same meters per network
  address, but the record is named by a keyed hash of the address that changes
  every week, so it stores no raw IP address and one week's record cannot be linked
  to another's without BayLeaf's secret; each week's record is erased an hour after
  the week ends. Campus Pass shares one provider key, so BayLeaf reads each
  request's own cost instead: as an OpenRouter response passes through, the Worker
  scans it for its `usage.cost` field (and the generation id, to look the cost up
  if a stream is cut short), keeping only that number and id; for Sealed it reads
  `cost_usd` from Tinfoil's plaintext usage header, never the encrypted body, and
  charges a cautious estimate from the request's size, the number of response bytes
  and the time taken (never their content) when a successful response shows no cost
  (as with streams). BayLeaf
  forwards Tinfoil's cost and token counts to everyone unchanged, Campus Pass
  included. Because Campus Pass users share one Tinfoil key, they also share
  Tinfoil's short-term prompt cache (which speeds up prompts that start the same
  way), unless their app separates it with a cache secret (`user_cache_secret`)
  of its own for each person. V3 clients can share a default
  secret within a running program or browser page. An app that serves many
  people needs a different secret for each of them. Without one, the
  count of cached tokens can show that another campus user recently sent the
  same opening text. To avoid this, use an app that gives you your own cache
  secret, or vary the start of your prompts. None of this stores or logs prompt or
  completion content: zero data retention and the API's no-standing-access posture
  are unchanged.
- **Allowance resets (API):** when an operator grants you an allowance reset,
  BayLeaf records your email, who granted it, an optional reason, and when it was
  granted, expires, is redeemed or is marked expired. You see only how many resets
  you have and when they expire; the grantor and reason stay with operators.
- **Web search and page fetch (Chat and API):** queries and URLs you ask
  BayLeaf to look up are forwarded to Tavily and not retained by BayLeaf.
  Tavily does not receive your identity.
- **Model artifact downloads (API, no key required):** the
  [HF artifact gateway](api/HF-GATEWAY.md) at `api.bayleaf.dev/hf/` serves
  operator-approved public model files without a key or sign-in. To answer each
  request, BayLeaf and Cloudflare process request metadata such as your IP
  address, the time, and which files and byte ranges you asked for. BayLeaf does
  not log or store these requests, and they add nothing to telemetry; Cloudflare
  edge logs apply as below. Hugging Face receives no per-user requests: BayLeaf
  fetches each approved file once in advance and serves its own stored copy.
- **OpenChamber extension (optional, runs on your computer):** the
  [BayLeaf extension](https://github.com/bayleaf-ucsc/openchamber-bayleaf) for the
  OpenChamber desktop app keeps your BayLeaf key in OpenCode's credential store on
  the machine running OpenCode (your computer, for the desktop app; the server, if
  you use OpenChamber's web version), alongside your session history. It sends the key only to `api.bayleaf.dev`: to fetch the curated
  model list (at startup, at sign-in, and about every 10 minutes while signed in),
  to show your usage, and for its setup check. Like any request with your key,
  these update your account's single last-active date; BayLeaf does not log them.
  OpenChamber downloads the extension from GitHub, and the setup check asks GitHub
  for the latest version, so GitHub sees your network address but not your key or
  identity. The extension sends no telemetry. Its setup check reports to the agent
  as a tool result, so your account email and usage figures go to whichever model
  that chat uses, like any tool result (never your key). The install page and walkthrough
  video at `api.bayleaf.dev/openchamber` load no tracking script.
- **Edge logs:** standard Cloudflare and DigitalOcean platform logs (IPs,
  status codes, timestamps) are kept by those vendors at their default
  retention (~72 hours for Cloudflare).
- **First-party operational telemetry (rolling out):** BayLeaf
  operates a private Cloudflare Worker/D1 collector for five classes of observations:
  public-page arrivals, native Open WebUI aggregate metrics, aggregate deletion-job
  summaries, summaries of existing synthetic monitoring probes, and aggregated
  sandbox lifecycle transitions. Metrics also include organization-level sandbox
  resource usage and limit gauges. Arrivals store
  only the destination service, collector-assigned time, referring hostname
  (or unknown), and a coarse network location: campus-network, other-network or
  unknown. The collector transiently compares Cloudflare's connecting IP with
  the campus ranges, then stores only that category, never the IP, an IP hash or
  prefix, or forwarded headers. This describes network location, **not campus
  affiliation**: VPN use, visitors and off-campus access limit its interpretation.
  Referrer paths/queries/fragments are never stored. They count observations,
  **not unique visitors**: no visitor IDs, tracking cookies, stable pseudonyms or
  per-client deduplication. Native metrics contain aggregate HTTP counts/duration
  histograms and user-count gauges with fixed method, sanitized route, status and
  instance categories, not an individual request history. Deletion/probe summaries
  retain run IDs/times, aggregate counts, outcomes, fixed result codes, durations,
  phase/event timings and cleanup status where supplied, not raw logs or errors.
  Sandbox lifecycle observations count creation and state-change events in
  15-minute UTC buckets, with old/new state categories. They count transitions,
  **not distinct sandboxes or people**. Resource gauges retain only reviewed
  region and sandbox-class categories, without sandbox or organization IDs.
  Raw webhook payloads are verified transiently and discarded; keyed delivery
  receipts identify event retries, not sandboxes. Daytona's shared OpenTelemetry
  exporter can also send per-sandbox metrics, logs and traces to the collector's
  transport. Per-sandbox metrics are filtered out; log/trace bodies are cancelled
  without application-level reading or storage. This does not prevent Cloudflare
  from transiently receiving those bodies, or alter Daytona's own retention.
  None of these classes stores prompts, completions, identities, IP addresses,
  user agents, private URLs, credentials or arbitrary model strings. Sealed is
  represented **only by synthetic probe summaries**, not user-request inference
  metadata. Transport/platform processing can still see connection metadata;
  the stored telemetry schema does not remove that visibility. The operator can
  read this telemetry; it is not zero-operator-access. Approval to deploy and
  collect was given on October 20, 2026, but does not establish that any source
  is live. See the [rollout and retention record](telemetry/README.md#retention-and-rollout-gates).

**API decision inference:** typed decision
requests send state, questions and criteria through OpenRouter under the same
ZDR and published-weight eligibility policy. BayLeaf retains no request or answer
content. Upstream model, usage and timing metadata remain observable. Embedded
media requests are rejected until transport and ZDR are qualified; no media upload
store is introduced. See [qualification and exposure scope](api/DECISIONS.md).

## How long things stick around

BayLeaf publishes its full retention schedules in the public source repo,
version-controlled alongside the code that enforces them:

- [Chat retention policy](chat/RETENTION.md): conversations are auto-deleted
  **30 days** after their last activity (since 2026-11-14, previously 90 days;
  applied the same day it was announced, without a grace period). Unreferenced uploads are swept daily
  once at least **24 hours** old; deleting a conversation does not itself delete
  its attachments. An unreferenced upload may remain until the next eligible
  daily sweep (normally within about 48 hours of conversation deletion).
  DigitalOcean database recovery copies can retain deleted rows for up to
  [**seven days**](https://docs.digitalocean.com/products/databases/postgresql/how-to/restore-from-backups/)
  after removal from the live database. Chat account rows, including profiles and settings, are
  scheduled for deletion after **18 calendar months** without activity, measured
  from the later of account creation and last authenticated activity. Temporary
  chats count as activity; a connected browser can also keep an account active.
  Admin and held accounts are exempt from account deletion. Anything you write
  about yourself in your profile or settings (bio, gender, date of birth, status
  message, personal system prompt) currently lasts as long as the account, not
  the shorter conversation clock, because Open WebUI offers no administrator
  route to clear those fields alone. Delete them yourself when you no longer
  want them stored. This Chat-only rule
  does not erase every associated resource or delete separate API accounts or
  sandboxes. Cleanup logs contain aggregate counts and content-free diagnostics,
  never identifiers.
- **Inboxes:** accessible messages expire **90 days from receipt**, regardless of
  reading or archiving. Early deletion removes exact payload bytes and indexed
  content through retryable cleanup; inbox destruction stops reception/access
  immediately but finalization waits at least 15 minutes and a scheduled sweep.
  An owner may give an inbox an explicit lifetime (one minute to 30 days); when it
  ends, reception and access checks deny the expired inbox before cleanup, and the
  same destruction path follows. Reads recheck after awaited work before releasing
  content; bytes already released cannot be recalled. In-flight storage writes may
  finish later and are removed through durable reconciliation.
  Backlog/outages can extend physical cleanup, which is not yet campus-qualified.
  Opaque inbox identifiers and cleanup cursors remain **indefinitely** to reconcile
  storage writes that finish late; these records contain no owner, address or
  message content. D1 Paid recovery history may retain deleted database metadata
  and indexed text for **30 days**. Senders and downloading clients have their own
  copies. Account retirement and recovery still have qualification gaps;
  this is verified live-store cleanup, not literal erasure of every trace.
  **Deployed retirement hardening:** separate API and inbox retirement records
  retain opaque account generations and retirement/retry/acknowledgement timestamps
  indefinitely to prevent revoked generations regaining inbox access and to replay
  cleanup after recovery. They contain no email, address or message content, but
  remain linkable account metadata. The cross-service retirement handoff is
  eventual; reception stops when the inbox fence acknowledges, not atomically with
  API identity deletion. Recovery must stay disabled until fences are reconciled
  and verified. If both retirement ledgers roll back without complete independent
  deletion history, Inboxes remains closed pending an operator recovery decision.
  Sufficient restored history can preserve surviving access; a destructive reset
  of old generations/endpoints requires explicit later operator authorization,
  not an automatic reset. Standard backups do not guarantee that history.
  The mechanism is deployed for community inboxes;
  full live retirement/recovery qualification remains unfinished and is an
  explicitly accepted limitation of community availability.
- **Rooms:** each room has a fixed expiry, by default **30 days** after creation
  and never more than **90 days** ahead. Use never extends it. The owner can move
  it earlier or later, each time at most 90 days ahead, so a room lasts beyond 90
  days only through deliberate owner extensions. At expiry, owner deletion or
  account retirement, the room follows one destruction path: connected
  participants are disconnected, the room's Durable Object storage is deleted in
  one atomic operation, and its index row is removed. A scheduled sweep every 15
  minutes retries any destruction that did not finish. Revoked credentials keep
  their label and digest in the room until it ends. Idempotency records older
  than 24 hours are pruned on the room's next append; otherwise they are deleted
  when the room ends. Cloudflare keeps
  [point-in-time recovery history for Durable Object SQLite storage for 30 days](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/#pitr-point-in-time-recovery-api),
  so a deleted room's content remains technically recoverable by the operator
  for up to **30 days** after deletion; D1 Paid recovery history can likewise
  retain deleted index rows for **30 days**. Participants' exports and the copies
  their browsers hold are outside BayLeaf's reach. On account retirement the API
  records the retirement in the same transaction as identity deletion and retries
  daily until Rooms acknowledges it; Rooms then keeps a permanent fence (the
  opaque account generation and a timestamp, linkable account metadata) so the
  retired account can never own rooms again, and destroys every room it owned.
  This handoff is eventual: link holders can keep using a room between identity
  deletion and acknowledgement.
- [API retention policy](api/RETENTION.md): prompts and completions are **not
  stored**. Accounts and their keys are eligible for daily cleanup after **18
  calendar months** without activity, measured from the later of account creation
  and last authenticated activity. API requests and authenticated visits to the
  API or Sandboxes dashboard refresh the user's activity, coalesced once per UTC
  day. Anonymous Campus Pass use does not refresh an identified account. Revoking
  an API key does not delete the user or sandbox, or reset the account clock.
  Held and explicitly exempt accounts are preserved, as are accounts with unknown,
  invalid or future timestamps. Cleanup waits for sandbox resources and other
  access dependencies to clear; persistent sandboxes have their separate **30-day**
  inactivity policy. Account retirement removes local account/key and associated
  authorization/session records, with upstream key revocations retried if a provider
  is unavailable. Account retirement also deletes the account's allowance-reset
  records and erases its allowance meter record (retried until confirmed); while an
  account exists, its reset records are kept as an audit log. Resets granted to an
  email that has no account (it never signed in) are deleted once they have
  expired unredeemed for more than 30 days. Campus Pass
  meters are erased an hour after each week ends. Cloudflare keeps recovery
  history for up to **30 days** after either kind of meter is erased, and for
  deleted reset records. Permanent preview-name reservations remain to prevent origin
  reassignment; provider billing history and backups are not erased by this job.
  There is no extra rollout grace period or automated advance-warning email.
- **Operational telemetry:** all five classes have a **90-day maximum
  live lifetime from observation**, not from receipt or download. Expired rows
  are excluded from private reads immediately; physical deletion runs in bounded
  minute-by-minute batches and can lag during backlog or outages. Cloudflare D1
  paid-plan Time Travel can retain deleted rows for **up to 30 additional days
  after physical deletion**, so recovery copies can outlive day 90 plus purge
  delay. Restores must reapply retention and remove expired rows before use.
  No automatic exports or long-term archive are created. Operator-created
  reports, exports and derived artifacts must be deleted by their underlying
  observations' expiry (the earliest expiry when several are included); copying
  or aggregation does not restart the clock or justify indefinite retention.
  Lifecycle expiry starts at the beginning of its 15-minute bucket, never later
  than the event. Five content-free policy rows persist to prevent retention increases or
  resurrection of retired observations. These telemetry rules do not change
  the separate conversation, account, sandbox, provider-billing or platform-log
  retention schedules.

## Your controls

- **Delete on demand.** In Chat, *Settings → Data Controls* lets you delete
  individual conversations or all of them from the live database; the attachment
  sweep and database recovery window above still apply. In the API dashboard you can revoke
  your key and destroy your sandbox. Room owners can revoke room links or delete
  a room through the API; any link holder can export a room first.
- **Export.** *Settings → Data Controls → Export Chats* in the Chat interface
  gives you a JSON export of your chats.
- **Records hold.** If you are subject to a litigation hold, audit, or CPRA
  request, contact the operator to place a hold on your conversations and accounts
  until it is lifted (see [Chat retention policy §3](chat/RETENTION.md#3-records-hold)
  and [API account retention](api/RETENTION.md#account-retirement-mechanism-migration-0018-enabled)).
- **Account closure.** Email [amsmith@ucsc.edu](mailto:amsmith@ucsc.edu) to
  request your account and all associated data be deleted.

## Subprocessors

These are the third-party services that handle data on behalf of BayLeaf.
BayLeaf selects them with privacy in mind: ordinary LLM providers operate under
zero-data-retention via OpenRouter, Sealed inference uses client-verified
confidential computing through Tinfoil, infrastructure vendors are bound by
their own data-protection terms, and authentication is handled by a non-profit
research-and-education identity broker.

When you explicitly connect and select a personal model endpoint in Chat,
that endpoint is not a BayLeaf-selected subprocessor. It receives the model
request, which can include prior conversation context. BayLeaf does not verify
its retention policy, and BayLeaf's inference ZDR promise does not cover it.
Use only endpoints you trust and are authorized to send that data to.

- [OpenRouter](https://openrouter.ai/): LLM request routing. OpenRouter can read
  prompts and responses in transit. BayLeaf enables
  [Verified ZDR Only](https://openrouter.ai/blog/announcements/verified-zdr/)
  across its account. Providers can qualify through a quarterly independent
  audit or Stripe's vendor security assessment. Verification concerns the
  evidence behind a provider's commitments. A separate **Safety Retention**
  setting governs whether providers may keep even unflagged content for abuse
  prevention. [OpenRouter's policy](https://openrouter.ai/docs/guides/features/zdr)
  also allows retention of suspected child sexual abuse material for review,
  reporting and legal preservation, even under ZDR.
  OpenRouter receives model, token-count, and timing metadata. For keyed API
  users it also receives the email in each request for rate limiting, but does
  not retain that field under ZDR.
- [Tinfoil](https://tinfoil.sh/): confidential LLM inference for the API's
  optional Sealed route. Prompt and completion bodies are encrypted directly to
  an attested secure enclave. When the client verifies that attestation, the
  route is designed to make the content inaccessible to BayLeaf, Tinfoil, and
  their infrastructure operators. Tinfoil receives operational metadata
  including the user's email, request timing, model, and token counts; see its
  [privacy policy](https://tinfoil.sh/privacy). Encryption protects content,
  not delivery: because BayLeaf relays the traffic and holds the Tinfoil
  credential used for it, BayLeaf could still replay, cut short, or withhold
  a Sealed exchange, and observes message sizes and timing. The content
  guarantee also depends on Tinfoil's attested service keeping no
  per-account content that a later request could read back. BayLeaf's
  [source review](api/fv/evidence/2026-11-29-tinfoil-state-audit.md) covered
  the versions reviewed at the time. With [V3 verification](api/README.md#sealed-v3-migration),
  your client asks BayLeaf for evidence about the router and enclave and
  checks it locally. BayLeaf sees those checks' timing, random challenges
  and server names. They carry no prompts or replies. Finally, confidentiality
  depends on the code on your computer that encrypts each request. In
  OpenChamber, you pin an encryption plugin in your own settings, so you trust
  that exact version, which you can check against its public source; BayLeaf
  cannot swap it. If you use the BayLeaf OpenChamber extension, it still runs
  on your computer with access to your chats. See the
  [security assessment](politics/SECURITY.md) for what you are trusting, and
  for the fact that BayLeaf's operator maintains that encryption code.
- [DigitalOcean](https://www.digitalocean.com/): hosts BayLeaf Chat (the Open
  WebUI application and its encrypted PostgreSQL database).
- [Cloudflare](https://www.cloudflare.com/): hosts BayLeaf API (the Worker and
  its D1 edge database), including the protected preview gateway on
  `bayleaf-proxies.dev`, and hosts the private operational
  telemetry Worker/D1 collector described above, plus Inboxes Email Routing,
  receiving Worker, private R2 payload storage and separate D1 metadata/search,
  the Rooms Worker with per-room Durable Object storage and its D1 owner index,
  and R2 storage of approved public model artifacts (no user data).
- [Daytona](https://www.daytona.io/): sandboxed Linux execution environments
  for the Code Sandbox feature (opt-in).
- [Tavily](https://tavily.com/): web search and page content extraction. No
  conversation data is stored by Tavily.
- [CILogon](https://www.cilogon.org/faq): research-and-education identity
  broker that mediates sign-in via your CruzID Google Account (OIDC). BayLeaf
  does not see your password.

### Provider incidents reported by OpenRouter

*Disclosed 2026-12-10.* In November 2026
[OpenRouter reported](https://openrouter.ai/blog/announcements/data-processing-incidents-on-inference-providers/)
incidents at ZDR-labeled providers. BayLeaf's request metadata shows these
reached BayLeaf traffic:

- **MiniMax M2 and M3, June 12 to October 28, 2026:** about 1,860 API and
  Campus Pass requests. MiniMax
  [says](https://www.minimax.io/blog/update-on-url-access-in-forwarded-api-requests-20261124)
  it kept only IP addresses and URLs from them, not prompts or responses, and
  that automated tools visited some of those URLs.
- **Together, GLM 5.2, June 24, 2026:** 7 Chat and API requests on a day
  Together [says](https://www.together.ai/blog/security-event-prompt-leakage-for-requests-in-june-and-july-of-2026)
  some prompts were stolen. Together has not said whether BayLeaf's were among
  them.
- **Prime Intellect, DeepSeek V4.1 Flash, November 10, 2026:** 2 API requests
  during a [model substitution](https://www.primeintellect.ai/security/advisories/deepseek-v4-1-flash-model-substitution)
  that removed refusals. BayLeaf's records cannot show whether they reached the
  replaced deployment.

If you used these models on these dates, rotate any API key, password, token or
signed URL you put in a prompt, and review DeepSeek answers if you relied on its
refusals.

## What BayLeaf does not do

- BayLeaf does not sell or share your data with third parties for advertising
  or marketing.
- BayLeaf does not train models on your conversations.
- BayLeaf does not retain LLM prompts or completions on its own infrastructure.
- When you configure a local agent to use Google Workspace or Canvas directly,
  BayLeaf does not proxy those service API calls or receive the service token.
  The agent may still send selected service-derived context to BayLeaf for
  inference; see [`DIRECT-INTEGRATIONS.md`](DIRECT-INTEGRATIONS.md).
- BayLeaf does not use cookies for tracking. Session cookies expire in 24
  hours (API login, Sandboxes, and protected previews), or are managed by
  Open WebUI (Chat). Sandboxes sign-in stores short-lived login transactions
  and session metadata (email, name, credential digests, and expiry), not
  workspace content. Sessions expire after 24 hours; expired records are
  cleaned up hourly. Signing out of Sandboxes revokes that session. Signing in
  starts waking an existing sandbox and refreshes its recorded activity;
  dashboard reloads and status checks do not.

## Changes and questions

Material changes to this notice are announced via the BayLeaf source repository
and (for changes that meaningfully affect existing data) by email to affected
users. The full revision history of this notice and of the retention policies
is public in this repository ([commit history](https://github.com/bayleaf-ucsc/bayleaf/commits/main/PRIVACY.md)).

### Changelog

- **2026-12-12:** BayLeaf no longer removes Tinfoil's cached and uncached
  prompt-token counts from Campus Pass Sealed usage headers; everyone using
  Sealed now gets the header as Tinfoil reports it, with its cost. The notice now
  says plainly that the Campus Pass Tinfoil key and its prompt cache are shared,
  and how to avoid sharing cached prompt beginnings with other people (issue
  [#194](https://github.com/bayleaf-ucsc/bayleaf/issues/194)). No change to what
  BayLeaf stores. This change was recorded here and not announced by email.
- **2026-12-11:** added API allowance meters and allowance resets (issue
  [#194](https://github.com/bayleaf-ucsc/bayleaf/issues/194)): what the per-account
  and Campus Pass meters store, how long they last, the per-request cost reading
  and cache-count removal on Campus Pass, and the reset ledger and its retention
  (kept while the account exists; for an email with no account, deleted 30 days
  after the reset expires unredeemed).
  No change to how prompts and completions are handled. This change was recorded
  here and not announced by email.

Questions about your data, this notice, or BayLeaf's privacy posture are best
routed through [SUPPORT.md](SUPPORT.md): file a public GitHub issue if it is a
general question, or email
[amsmith@ucsc.edu](mailto:amsmith@ucsc.edu) if it concerns your specific
account.
