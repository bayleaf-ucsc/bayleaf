# Privacy

> [BayLeaf](https://bayleaf.dev): a situated counterplatform for Generative AI at UC Santa Cruz

Last updated: December 2026.

<a name="what-gets-collected"></a>

**[Chat](#who-can-read-my-chats) saves your conversations** so you can return
to them on another device. You and BayLeaf's administrator can read them.
Chat normally deletes a conversation after 30 days of inactivity.

**[The API](#who-can-read-my-api-requests) keeps no copy of your prompts or
answers.** BayLeaf and OpenRouter can read Standard requests in transit.
With [Sealed](#what-does-sealed-protect), your client encrypts the content
before BayLeaf receives it. BayLeaf can still see message sizes and timing.

<a name="what-bayleaf-does-not-do"></a>

BayLeaf does not train models on your conversations or sell or share your data
with third parties for advertising or marketing. For ordinary Chat and API
requests, [zero data retention](https://openrouter.ai/docs/guides/features/zdr)
(ZDR) prohibits routine storage of prompts and answers and their use for
training. That rule covers model processing. Chat history is separate. Read
[OpenRouter's exceptions](#subprocessors) and the
[provider incidents and advice for affected users](#provider-incidents-reported-by-openrouter).

Jump to [your controls](#your-controls), [API allowances and Campus Pass](#how-does-bayleaf-measure-my-api-use),
[app permissions](#what-can-an-app-do-with-my-permission),
[search and downloads](#where-do-searches-and-model-downloads-go),
[OpenChamber and Pouch](#what-stays-on-my-device), [Sandboxes](#who-can-access-my-sandbox),
[Inboxes](#what-happens-to-mail-and-webhooks-in-inboxes), [Rooms](#who-can-see-a-shared-room),
[logs and telemetry](#what-does-bayleaf-count-or-log) or [help](#changes-and-questions).

<a name="what-bayleaf-is-for-privacy-purposes"></a>

## What can I put in BayLeaf?

**Never enter P4 data**, including health information, payment card data or
personally identifiable information classified at P4. After a review by UCSC
Information Technology Services (ITS), the campus Chief Information Security
Officer (CISO) and his team cleared BayLeaf on technical security grounds for data up to
[**Protection Level 3 (P3)**](https://its.ucsc.edu/get-support/it-guides/data-and-it-resource-classification/data-protection-levels/)
under UCSC's classification policy. Restrictions on regulated records still
apply to particular uses. You are responsible for complying with FERPA and
other rules when using student education records. No separate platform-wide
Registrar approval is pending.

[Adam Smith](mailto:amsmith@ucsc.edu), a faculty member in Computational Media,
runs BayLeaf alone for the UC Santa Cruz community. The review did not constitute
institutional adoption. ITS neither runs nor supports BayLeaf.

BayLeaf is not a system of record. Before data expires, copy anything you need
to keep to an appropriate destination such as Google Drive, email, Canvas or
GitHub. The full retention policies linked here live alongside the code that
enforces them in BayLeaf's public repository.

## Your controls

- **Chat:** In *Settings → Data Controls*, choose *Export Chats* for a JSON
  copy. You can also delete individual conversations or all of them from the
  live database. [Uploads and recovery copies](#when-are-chats-uploads-and-profiles-deleted)
  have their own deadlines.
- **API:** Revoke your key or destroy your sandbox in the API dashboard.
  After [sandbox migration](#does-revoking-my-api-key-cut-off-sandbox-access),
  revoke managed sandbox access separately.
- **Rooms:** Anyone with a room link can export the room. Owners can revoke
  links or delete the room through the API.
- **Records hold.** If you are subject to a litigation hold, audit, or CPRA
  request, contact the operator to place a hold on your conversations and accounts
  until it is lifted (see [Chat retention policy §3](chat/RETENTION.md#3-records-hold)
  and [API account retention](api/RETENTION.md#account-retirement-mechanism-migration-0018-enabled)).
- **Account closure.** Email [amsmith@ucsc.edu](mailto:amsmith@ucsc.edu) to
  request your account and all associated data be deleted.

## What does signing in tell BayLeaf?

When you sign in to Chat or the API, CILogon gives BayLeaf your CruzID, email
and display name. BayLeaf uses your email to identify your account, assign
groups and tag API requests so providers can limit each user's request rate.

BayLeaf uses no tracking cookies. Open WebUI manages Chat session cookies.
Session cookies for API login, Sandboxes and protected previews expire in 24 hours.

## Who can read my chats?

Only you and the administrator can open your saved conversations. Chat keeps
messages and metadata in an encrypted PostgreSQL database at DigitalOcean and
stores attachments separately in DigitalOcean Spaces.

The administrator may occasionally [study how people use Chat](chat/analysis/clio-gist/README.md).
A language model, reached only through ZDR endpoints, writes a de-identified
summary of each conversation. The administrator reads descriptions of groups of
similar conversations. The export and intermediate files are deleted within 30 days.

When you explicitly connect and select a personal model endpoint in Chat,
that endpoint is not a BayLeaf-selected subprocessor. It receives the model
request, which can include prior conversation context. BayLeaf does not verify
its retention policy, and BayLeaf's inference ZDR promise does not cover it.
Use only endpoints you trust and are authorized to send that data to.

<a name="how-long-things-stick-around"></a>

### When are chats, uploads and profiles deleted?

Under the [Chat retention policy](chat/RETENTION.md), Chat automatically deletes
conversations **30 days after their last activity**, subject to records holds.
On November 14, 2026, BayLeaf shortened this period from 90 days. The change
took effect the day BayLeaf announced it, without a grace period.

Deleting a conversation leaves its attachments in place. A daily cleanup removes
uploads once nothing refers to them and they're at least **24 hours** old.
That usually happens within about 48 hours of deleting the conversation.

DigitalOcean database recovery copies can retain deleted rows for up to
[**seven days**](https://docs.digitalocean.com/products/databases/postgresql/how-to/restore-from-backups/)
after removal from the live database.

Chat schedules your account, profile and settings for deletion after
**18 calendar months** without activity, measured
from the later of account creation and last authenticated activity. Temporary
chats count as activity; a connected browser can also keep an account active.
Admin and held accounts are exempt from account deletion.

Your bio, gender, date of birth, status message and personal system prompt
stay as long as your account unless you clear them yourself. Open WebUI gives
the administrator no way to clear just those fields.

Chat account deletion doesn't erase every associated resource. It leaves
separate API accounts and sandboxes alone. Cleanup logs contain aggregate
counts and content-free diagnostics, never identifiers.

## Who can read my API requests?

The [BayLeaf API](https://api.bayleaf.dev) streams Standard requests through
OpenRouter to model providers. Chat saves conversations. The API keeps no
copy of prompts or replies. It disables request
tracing and gives the operator no interface to read content in transit. This
design draws on [zero operator access](https://aws.amazon.com/blogs/machine-learning/exploring-the-zero-operator-access-design-of-mantle/).
The operator could still change the code that handles plaintext requests.

If you choose **Sealed**, your client encrypts the request directly to a
verified Tinfoil secure enclave. BayLeaf relays encrypted messages and cannot
read the prompt or answer. [What does Sealed protect?](#what-does-sealed-protect)

**Typed decision requests** send state, questions and criteria through OpenRouter under the same
ZDR and published-weight eligibility policy. BayLeaf retains no request or answer
content. Upstream model, usage and timing metadata remain observable. Embedded
media requests are rejected until transport and ZDR are qualified; no media upload
store is introduced. See [qualification and exposure scope](api/DECISIONS.md).

### When does my API account expire?

Under the [API retention policy](api/RETENTION.md), accounts and their keys
become eligible for daily cleanup after **18
calendar months** without activity, measured from the later of account creation
and last authenticated activity. API requests and authenticated visits to the
API or Sandboxes dashboard update your activity date once per UTC
day. Anonymous Campus Pass use does not refresh an identified account.

Revoking an API key leaves your account, sandbox and inactivity clock intact.

Held and explicitly exempt accounts are preserved, as are accounts with unknown,
invalid or future timestamps. Cleanup waits for sandbox resources and other
access dependencies to clear; persistent sandboxes have their separate **30-day**
inactivity policy.

When BayLeaf retires your account, it deletes local account, key, authorization
and session records. If a provider is unavailable, BayLeaf retries revoking
the key there.

Account retirement also deletes the account's allowance-reset
records and erases its allowance meter record (retried until confirmed); while an
account exists, its reset records are kept as an audit log. Resets granted to an
email that has no account (it never signed in) are deleted once they have
expired unredeemed for more than 30 days. Campus Pass
meters are erased an hour after each week ends. Cloudflare keeps recovery
history for up to **30 days** after either kind of meter is erased, and for
deleted reset records.

Permanent preview-name reservations remain to prevent origin
reassignment; provider billing history and backups are not erased by this job.
There is no extra rollout grace period or automated advance-warning email.

## Subprocessors

These companies and organizations handle data on BayLeaf's behalf. BayLeaf
considers privacy when choosing them. Infrastructure vendors are bound by
their own data protection terms.

### What can OpenRouter and model providers keep?

[OpenRouter](https://openrouter.ai/) routes ordinary Chat and Standard API
requests. It can read prompts and answers in transit and sees the model, token
counts and timing. Each request with an API key also includes your email for
rate limiting. Under ZDR, OpenRouter does not retain that field.

BayLeaf enables [Verified ZDR Only](https://openrouter.ai/blog/announcements/verified-zdr/)
across its OpenRouter account. Verification concerns the evidence behind a
provider's commitments. Providers qualify through a quarterly independent
audit or Stripe's vendor security assessment.

BayLeaf switches off every **Safety Retention** exception. These exceptions
would let providers keep even unflagged content for abuse prevention.
BayLeaf also disables all Data Training options, including prompt publication
and discounts for sharing data.

Even under ZDR, [OpenRouter's policy](https://openrouter.ai/docs/guides/features/zdr)
allows retention of suspected child sexual abuse material for review, reporting
and legal preservation.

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

### What does Sealed protect?

Sealed bypasses OpenRouter. Your client checks evidence about the secure
enclave running the model at [Tinfoil](https://tinfoil.sh/) and encrypts the
exchange directly to that enclave. With this check (attestation), the design
keeps prompts and answers inaccessible to BayLeaf, Tinfoil and their
infrastructure operators. Tinfoil receives operational metadata including
your email, request timing, model and token counts. See its
[privacy policy](https://tinfoil.sh/privacy).

BayLeaf sees message sizes and timing. For non-streaming requests the usage
header can reveal which model ran and the token counts. Because BayLeaf relays the traffic and holds
the Tinfoil credential, it could replay, cut short or withhold a Sealed exchange.

Confidentiality also depends on Tinfoil's attested service keeping no
per-account content that a later request could read back. BayLeaf's
[source review](api/fv/evidence/2026-11-29-tinfoil-state-audit.md) covered
the versions reviewed at the time.

With [V3 verification](api/README.md#sealed-v3-migration),
your client asks BayLeaf for evidence about the router and enclave and
checks it locally. BayLeaf sees those checks' timing, random challenges
and server names. They carry no prompts or replies.

You also trust the code that encrypts requests on your computer. BayLeaf's
operator maintains that code. In OpenChamber, you pin a specific encryption
plugin version in your settings. You can check it against its public source,
and BayLeaf cannot swap that pin remotely. A manual provider configuration
can load an unpinned version if the pin is missing. The optional OpenChamber
extension and other plugins, including those added through Standard's remote
configuration, can read chats before encryption. The extension also downloads
instructions called skills from BayLeaf automatically. Those instructions
can influence what your agent does with your data. See the
[security assessment](politics/SECURITY.md).

### Who hosts the services and handles sign-in?

- [DigitalOcean](https://www.digitalocean.com/): hosts BayLeaf Chat (the Open
  WebUI application and its encrypted PostgreSQL database).
- [Cloudflare](https://www.cloudflare.com/): hosts BayLeaf API (the Worker and
  its D1 edge database), including the protected preview gateway on
  `bayleaf-proxies.dev`, and hosts the private operational
  telemetry Worker/D1 collector, plus Inboxes Email Routing,
  receiving Worker, private R2 payload storage and separate D1 metadata/search,
  the Rooms Worker with per-room Durable Object storage and its D1 owner index,
  and R2 storage of approved public model artifacts (no user data).
- [Daytona](https://www.daytona.io/): sandboxed Linux execution environments
  for the Code Sandbox feature (opt-in).
- [Tavily](https://tavily.com/): web search and page content extraction. No
  conversation data is stored by Tavily.
- [CILogon](https://www.cilogon.org/faq): nonprofit research-and-education identity
  broker that mediates sign-in via your CruzID Google Account (OIDC). BayLeaf
  does not see your password.

## How does BayLeaf measure my API use?

BayLeaf reads billing counters to measure your current five-hour session
and week. It stores account and key identifiers, spend and reset records.
Operators can see your email and any reason given for a reset. The meter
keeps no history of earlier windows. [Account retirement](#when-does-my-api-account-expire)
removes the meter and reset history.

Campus Pass users share provider keys. BayLeaf measures individual requests
using response metadata and estimates missing Sealed costs. It groups usage
by a weekly keyed hash of your network address. The operator can link weeks
using a secret. Each meter expires an hour after its week ends.
See [billing records, retries and reset access](PRIVACY-DETAILS.md#api-usage-and-resets).

### Can another Campus Pass user tell how my prompt started?

Possibly. BayLeaf passes Tinfoil's cost and token counts through unchanged to
everyone, including Campus Pass users.

Because Campus Pass users share one Tinfoil key, they also share
Tinfoil's short-term prompt cache (which speeds up prompts that start the same
way), unless their app separates it with a cache secret (`user_cache_secret`)
of its own for each person.

V3 clients can share a default secret within a running program or browser page.
An app that serves many
people needs a different secret for each of them. Without one, the
count of cached tokens can show that another campus user recently sent the
same opening text. To avoid this, use an app that gives you your own cache
secret, or vary the start of your prompts. None of this stores or logs prompt or
completion content: zero data retention and the API's no-standing-access posture
are unchanged.

## What can an app do with my permission?

When API app tokens are enabled, you can choose to give an app a temporary
bearer token. The consent page lists the permissions (scopes) it grants.
The app may handle or keep what you enter.

**Inference** uses your existing allowance. **Web search and fetch** use
BayLeaf's shared web-search account, which has no per-user budget.

**Identity** gives the app your BayLeaf email address (a token
you issue yourself with that scope reveals it to anyone holding the token).

**Inbox read** (when available) lets the app read everything the
inboxes you choose have stored or will receive, until the token expires or you
revoke it. The separate archive scope alone lets it archive or unarchive messages
whose handles it already knows, seeing each one's sender and subject (or HTTP
method and path) but never its body.

**Sandbox file read** (when available) lets the app read every file in the
named folders under `/home/daytona/bayleaf-apps/` in your BayLeaf Sandbox,
whoever wrote it. **Write** lets it create or overwrite files there.
The app chooses the folder names, and
another app using the same name shares that folder. Using such a token wakes your
sandbox and creates one if you have none.

BayLeaf keeps short-lived authorization transactions and a record of the grant:
owner, token name, permitted scopes, models, inboxes, sandbox folder names,
expiry and optional app name and callback. There is no permanent app registration.
While the feature is enabled, hourly cleanup removes expired records. D1 backups
can retain copies. See the [grant retention schedule](api/RETENTION.md#app-tokens).

## Where do searches and model downloads go?

For [campus directory lookups](api/RETENTION.md#campus-directory-lookups-directorycruzid),
UCSC receives the lookup. BayLeaf keeps a daily count keyed by a hash of your
email and the date for 36 hours.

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

## What stays on my device?

The optional
[BayLeaf extension](https://github.com/bayleaf-ucsc/openchamber-bayleaf) for the
OpenChamber desktop app keeps your BayLeaf key in OpenCode's credential store on
the machine running OpenCode (your computer, for the desktop app; the server, if
you use OpenChamber's web version), alongside your session history.

It sends the key only to `api.bayleaf.dev` to fetch the curated
model list (at startup, at sign-in, and about every 10 minutes while signed in),
to show your usage, and for its setup check. Like any request with your key,
these update your account's single last-active date; BayLeaf does not log them.

OpenChamber downloads the extension from GitHub, and the setup check asks GitHub
for the latest version, so GitHub sees your network address but not your key or
identity.

The extension sends no telemetry. Its setup check reports to the agent
as a tool result, so your account email and usage figures go to whichever model
that chat uses, like any tool result (never your key). The install page and walkthrough
video at `api.bayleaf.dev/openchamber` load no tracking script.

### Where does Pouch keep my work?

Pouch keeps sessions, files and settings in your browser. BayLeaf has no
copy. They remain until you erase them or the browser clears its
storage. A mounted folder or export is a separate copy on your device.
Transformers.js runs inference in the browser; Localhost sends plaintext to
your local model server, whose storage settings you control. BayLeaf Sealed
sends encrypted inference to Tinfoil and exposes request metadata to BayLeaf.
An approved `bayleaf` command can send content outside Pouch, where the
destination’s retention applies. See [what Pouch stores and sends](pouch/README.md).

### What if my agent connects to Google Workspace or Canvas?

When you configure a local agent to use Google Workspace or Canvas directly,
BayLeaf does not proxy those service API calls or receive the service token.
The agent may still send selected service-derived context to BayLeaf for
inference; see [`DIRECT-INTEGRATIONS.md`](DIRECT-INTEGRATIONS.md).

## Who can access my sandbox?

If you opt into Code Sandbox in Chat or the API, your files live inside your
Daytona sandbox. No persistent volume backs them. **Deleting the sandbox is final.**

If you use managed agents in a browser sandbox, the platform operator and
programs running as you can access your saved agent conversations, configuration
and files. They remain after browser access expires. Agents use Standard
inference through OpenRouter. Sandbox storage offers neither ZDR nor zero
operator access.

Signing in to Sandboxes starts waking an existing sandbox and refreshes its
activity date. Reloading the dashboard or checking status does neither.
Sandboxes keeps short-lived login transactions and session details (email,
name, credential digests and expiry), with no workspace content in those
records. Signing out revokes that session. Sessions expire after 24 hours,
and hourly cleanup removes expired records.

### Does revoking my API key cut off sandbox access?

**Daytona v2 uses [separate sandbox credentials](api/SANDBOX-CREDENTIALS.md).** Existing
installations keep managed copies of your API key until their apps migrate.
After migration, revoking your API key leaves sandbox access in place. Use
the separate sandbox control to revoke it. Revocation or deletion invalidates
access immediately at BayLeaf. Cleanup retries deleting the associated Daytona
secrets.

The separate credential gives the sandbox the same broad keyed API access and
shares your allowances. Daytona's encrypted organization Secrets service holds
the credential. The sandbox holds an opaque placeholder. Daytona substitutes
the credential in HTTPS headers only for `api.bayleaf.dev`. Daytona can access
the credential and traffic its proxy handles. Sealed content keeps its
application-level encryption and attestation.

### What happens when I open a preview?

Transient previews are experimental and optional in Chat and the API. Opening
a public or private sandbox URL sends application traffic through Cloudflare
to Daytona. The gateway stores an encrypted temporary upstream access URL
and, when configured, application headers, access policy, owner and internal
slot metadata and short-lived login transactions. It stores no HTTP bodies.
Owner-name reservations and installation identity mappings persist to prevent
name reassignment.

Configured application credentials may already appear in tool
arguments/history and may be reflected or stored by applications. Public
visitors can exercise credentials injected into public previews. Browser
application state can survive preview expiry. See the
[preview retention schedule](api/RETENTION.md#transient-previews-bounded-poc).

### Can anyone still use an old CollabMD link?

Old managed room URLs stopped granting access when BayLeaf retired CollabMD
as a managed app on November 4, 2026 (Pacific time). All remaining managed
apps use private gateways that authenticate the owner. Retirement does not delete
existing documents, comments or collaboration sidecars from the sandbox, change
their ordinary retention policy, or recall collaborators' copies. It also leaves existing local
app processes and separately created previews running. See the
[historical qualification record](api/COLLABMD.md).

## What happens to mail and webhooks in Inboxes?

Signed-in campus users can opt into BayLeaf Inboxes on `bayleaf-inboxes.dev`.
**The administrator and Cloudflare can access stored messages.** Inboxes stores
email and webhook content in a dedicated Cloudflare R2 bucket and limited
metadata and search text in a separate D1 database. Neither ZDR nor zero
operator access applies to this storage.

Raw mail includes mail-server and sender headers such as `Received`. Inboxes
redacts or drops selected HTTP authentication, cookie and network headers.
Paths, queries, bodies and other headers can still contain personal data or secrets.

Write credentials are hashed, shown once and revocable. New email
inboxes can require a verified DKIM signature from an allowed domain, optionally
pinned to a selector. This verifies domain signing authority; the individual
sender’s identity remains unverified.

Receiving a message never triggers inference, forwarding, replies or agent
execution. Authenticated campus owners have had access since
October 21, 2026; the remaining qualification tests are accepted limitations
(see [Inboxes qualification](inbox/QUALIFICATION.md)). See
[the Inboxes contract](inbox/DESIGN.md).

Messages expire **90 days after receipt**. You can delete messages sooner,
destroy the inbox or set an inbox lifetime of one minute to 30 days.
Destroying an inbox stops access and reception immediately. Physical cleanup
can lag. Database recovery copies can include indexed text for another 30 days.

After account closure, reception can continue until Inboxes acknowledges
retirement. BayLeaf permanently keeps opaque cleanup identifiers and linkable
retirement records. Cleanup and recovery testing remains incomplete.
See [deletion, retirement and recovery](PRIVACY-DETAILS.md#inbox-cleanup).

## Who can see a shared Room?

**Anyone with a link can read and export the whole room.** Every participant
can see credential labels, so use pseudonyms. Keep grades, rosters and
real-name mappings out of Rooms. In ordinary rooms the server labels each
entry with the credential used to write it. Co-editing rooms omit this stamp.

Signed-in campus users can opt into BayLeaf Rooms on `bayleaf-rooms.dev`.
Rooms stores JSON entries or, for co-editing, Yjs document updates. The
administrator and Cloudflare can access stored content. Neither ZDR nor
zero operator access applies.

Each room's Cloudflare Durable Object holds its entries and label, credential
labels, scopes and expiry, and a SHA-256 digest of each credential secret.
Rooms shows the secret once and never stores it. A separate D1 database indexes
the owner (an opaque account generation, never an email), room label, codec,
creation time and expiry.

Rooms relays presence (cursors, names and "ready" signals) live to connected
participants. It holds these signals only in memory during relay and never saves them.

Apps, including BayLeaf's own client library, save links in each participant's browser.
Rooms set no cookies and never run inference, code or agents.

The Rooms Worker has observability disabled and logs no IP addresses, content, labels or
credentials; Cloudflare processes connection metadata as for every BayLeaf
Worker (see edge logs below).

Rooms are for live activities. Keep official records elsewhere. See
[the Rooms contract](rooms/docs/rooms-v2.md) and
[design](rooms/DESIGN.md).

### When does a room close?

Each room has a fixed expiry, by default **30 days** after creation
and never more than **90 days** ahead. Use never extends it. The owner can move
it earlier or later, each time at most 90 days ahead, so a room lasts beyond 90
days only through deliberate owner extensions.

Revoked link labels and digests remain until the room closes. After account
closure, participants may still have access until Rooms acknowledges retirement.
BayLeaf permanently keeps a linkable account identifier and retirement time.
The operator can recover deleted room data for up to 30 days. Participants
can keep copies indefinitely. See [room deletion](PRIVACY-DETAILS.md#room-deletion).

## What does BayLeaf count or log?

Cloudflare and DigitalOcean keep standard edge logs (IP addresses, status
codes and timestamps) for their default periods, about 72 hours at Cloudflare.

BayLeaf's operator can read public page arrival records, aggregate service
metrics and reports from deletion jobs and synthetic monitoring. Each arrival
records the service, time, referring hostname and broad network category.
BayLeaf uses the IP address briefly to determine that category. The collector
keeps no IP addresses, visitor IDs, private URLs or message content.

Live access ends within **90 days of observation**. The same deadline applies
to exports and reports. Physical deletion can take longer, and Cloudflare can
retain recovery copies for up to 30 days after deletion. See [what each service
reports and how cleanup works](PRIVACY-DETAILS.md#operational-telemetry).

## Changes and questions

For questions about your account or data, email
[amsmith@ucsc.edu](mailto:amsmith@ucsc.edu). For general privacy questions,
you can [open a public GitHub issue](SUPPORT.md).

BayLeaf announces material changes in the source repository and emails
affected users when changes meaningfully affect existing data. The repository
keeps the full public history of the retention policies and
[this notice](https://github.com/bayleaf-ucsc/bayleaf/commits/main/PRIVACY.md).

### Changelog

- **2026-12-22:** BayLeaf enabled Verified ZDR Only for all OpenRouter models
  and confirmed all Safety Retention exceptions and Data Training options are
  off. This revision clarifies sandbox credential migration and moves detailed
  schedules to [Privacy details](PRIVACY-DETAILS.md).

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
