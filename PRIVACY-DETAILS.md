# Privacy details

Part of the [BayLeaf privacy notice](PRIVACY.md). These schedules cover optional services and operational records.

## API usage and resets

BayLeaf enforces your inference allowance. For a keyed account it reads the
provider's billing counters after a request ends, without using your prompts
or answers. Your meter is one record in a Cloudflare Durable Object. It holds:

- Dollars spent in the current 5-hour session and week, the session start time
  and short-lived markers for requests in progress.
- A SHA-256 hash of each provider key (never the key itself) and the last
  lifetime spending total for that key.
- The same random account ID as BayLeaf's database. A later account with the
  same email gets a different record.
- A random ID for each reset you redeem, so it can't apply twice. BayLeaf
  removes that ID on your first request after 35 days or when it erases the meter.

BayLeaf waits about 90 seconds for OpenRouter to post a Standard request's cost.
While waiting, BayLeaf notes your email, the key hash and when to check the
cost. It deletes the note after reading the cost or, if it can't get a reading,
after at most about 30 more minutes.

BayLeaf counts, per day, how many such cost readings ran late, were retried,
were skipped or failed, with no email, key or request attached, and keeps
those counts for 90 days.

BayLeaf keeps no history of past sessions or weeks. The last readings stay
until the next request overwrites them or BayLeaf retires your account.

### Who sees my allowance resets?

When an operator grants you an allowance reset,
BayLeaf records your email, who granted it, an optional reason, and when it was
granted, expires, is redeemed or is marked expired. You see only how many resets
you have and when they expire; the grantor and reason stay with operators.

### What changes with Campus Pass?

Campus Pass meters usage per network address. The meter stores no raw IP
address. A keyed hash of the address names the record and changes weekly.
Linking two weeks' records requires BayLeaf's secret. BayLeaf erases each
record an hour after the week ends.

People using Campus Pass share a key at each provider, so BayLeaf needs the
cost of each request:

- **Standard:** The Worker scans the OpenRouter response in transit. It keeps
  only `usage.cost` and the generation ID, which lets it look up the cost if a
  stream ends early.
- **Sealed:** BayLeaf reads `cost_usd` in Tinfoil's plaintext usage header.
  If a successful response shows no cost (as with streams), BayLeaf charges a
  cautious estimate based on request size, response bytes and elapsed time.
  The body stays encrypted.

## Inbox cleanup

### When do messages disappear?

You lose access to messages **90 days after receipt**, even if you read or
archive them. If you delete a message early, cleanup removes the original
bytes and indexed content, retrying as needed. Destroying the inbox stops
reception and access immediately. Final cleanup waits at least 15 minutes
and requires a scheduled sweep.

An owner may give an inbox an explicit lifetime (one minute to 30 days); when it
ends, reception and access checks deny the expired inbox before cleanup, and the
same destruction path follows.

After any wait, Inboxes rechecks access before releasing content. It cannot
recall bytes already sent. If a write finishes late, a persistent cleanup
process finds and removes it. Backlogs and outages can delay physical cleanup,
which hasn't completed campus qualification.

Opaque inbox identifiers and cleanup cursors remain **indefinitely** to reconcile
storage writes that finish late; these records contain no owner, address or
message content. D1 Paid recovery history may retain deleted database metadata
and indexed text for **30 days**. Senders and downloading clients have their own
copies. Account retirement and recovery still have qualification gaps;
this is verified live-store cleanup, not literal erasure of every trace.

### What if I close my account?

An inbox can still receive messages after the API deletes your identity.
Reception stops when Inboxes acknowledges the block on your retired account.

The API and Inboxes each keep a permanent record of the account generation
(an opaque ID) and the times of retirement, retries and acknowledgement.
These records can be linked to an account but contain no email, address or
message content. They prevent retired accounts from regaining access and let
BayLeaf repeat cleanup after a restore.

Recovery must stay disabled until the operator reconciles and verifies these
blocks. If both records roll back and no complete independent deletion history
exists, Inboxes stays closed pending the operator's decision. Enough restored
history can preserve access for surviving accounts. Standard backups don't
guarantee that history. Destructively resetting old account generations and
endpoints requires explicit later authorization from the operator.

BayLeaf deployed these safeguards for community inboxes and accepted the
remaining limits on live retirement and recovery testing.

## Room deletion

When a room expires, its owner deletes it or the owner's account retires,
Rooms disconnects participants, deletes the Durable Object storage in one
atomic operation and removes the index row. A sweep retries unfinished
deletions every 15 minutes.

Revoked credentials keep their label and digest in the room until it ends.
Records that prevent duplicate writes (idempotency records) older
than 24 hours are pruned on the room's next append; otherwise they are deleted
when the room ends.

Cloudflare keeps
[point-in-time recovery history for Durable Object SQLite storage for 30 days](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/#pitr-point-in-time-recovery-api),
so a deleted room's content remains technically recoverable by the operator
for up to **30 days** after deletion; D1 Paid recovery history can likewise
retain deleted index rows for **30 days**. Participants' exports and the copies
their browsers hold are outside BayLeaf's reach.

Link holders can keep using a room between API identity deletion and Rooms'
acknowledgement. The API records retirement in the same transaction that
deletes the identity and retries daily until Rooms acknowledges it. Rooms then
destroys every room the account owned. It permanently keeps the opaque account
generation and a timestamp, both linkable account metadata, to prevent that
account from ever owning rooms again.

## Operational telemetry

BayLeaf runs a private telemetry collector on Cloudflare
Workers and D1. It covers public page visits, aggregate Open WebUI metrics,
deletion job summaries, existing automated monitoring tests and aggregate
sandbox state changes. It also measures organization-wide sandbox resource
use and limits.

### Which visits count?

Each recorded arrival counts, even if you visit repeatedly. BayLeaf doesn't
identify unique visitors or combine visits by the same client. It uses no
visitor IDs, tracking cookies or stable pseudonyms.

An arrival records only the destination service, the time assigned by the
collector, the referring hostname (or unknown) and a network category
(campus-network, other-network or unknown). The collector briefly compares
the connecting IP supplied by Cloudflare with campus ranges. It never saves
the IP, its hash or prefix, forwarded headers, or referrer paths, queries or
fragments. VPNs, visitors and off-campus access make network location an
unreliable guide to campus affiliation.

This same identifier-free counting is enabled on the main Proxies domain
(`/` and `/unavailable`) and Inboxes domain (`/`). When a preview is
unavailable, the browser goes to a generic page without passing along the
preview hostname, path or query. Counting excludes preview apps, inbox
receipt URLs, authenticated diagnostics and plaintext `/llms.txt` requests.
The browser discards referrers from hosts whose names grant access, and the
collector rejects them too.

### What goes into operational reports?

**Chat.** Open WebUI reports aggregate HTTP counts, duration histograms and
user counts in fixed categories for method, sanitized route, status and
instance. It sends no individual request history to the collector.

**Deletion jobs and monitoring probes.** Summaries retain run IDs and times,
aggregate counts, outcomes, fixed result codes, durations, phase and event
timings and cleanup status where supplied. They exclude raw logs and errors.

**Sandboxes.** BayLeaf counts creations and state changes in 15-minute UTC
intervals, recording the old and new state categories. One person or sandbox
can account for many transitions. Resource gauges retain only reviewed
region and sandbox-class categories, without sandbox or organization IDs.

Raw webhook payloads are verified transiently and discarded; keyed delivery
receipts identify event retries, not sandboxes.

Daytona's shared OpenTelemetry exporter can send individual sandbox metrics,
logs and traces to the collector. The collector filters out those metrics and
cancels log and trace bodies without reading or storing them in the application.
Cloudflare can still receive those bodies transiently. Daytona's own retention
rules still apply.

**Inboxes.** Counts over fixed intervals cover email and webhook acceptance
and rejection, inbox lifecycle and cleanup outcomes. Records
contain no inbox/account identifiers, addresses, sender IPs, headers, paths,
subjects, filenames, credentials or payloads. Reads require the separate
operator capability. Retention is at most **90 days**, including local export
buffers; retry and recovery limits mean these are operational observations, not
authoritative billing or guaranteed delivery counts.

**Rooms.** Counts in fixed 15-minute windows cover room lifecycle events, entries
appended and their byte counts, connections, presence relays and fan-out frames.
The only breakdowns are by room format and fixed outcome. Counts exclude room
and credential identifiers, labels, owners, IP addresses, paths, content and
presence state. BayLeaf keeps them for at most 90 days and never publishes
them. Counting is best-effort and stops entirely when Rooms telemetry is off.

### Who can read these records?

BayLeaf's operator can read the telemetry. It contains no prompts,
completions, identities, IP addresses,
user agents, private URLs, credentials or arbitrary model strings. Sealed is
represented **only by synthetic probe summaries**, not user-request inference
metadata.

Network and platform providers can still see connection metadata in transit.

Approval to deploy and collect on October 20, 2026, doesn't establish which
sources are live. See the [rollout and retention record](telemetry/README.md#retention-and-rollout-gates).

### How long does telemetry last?

Live telemetry expires **within 90 days of observation** across all five
categories. Receipt or download doesn't restart the clock. Expired rows
immediately disappear from private queries. Physical deletion runs in limited
batches every minute and can fall behind during backlogs or outages.

Cloudflare D1's paid-plan Time Travel can retain deleted rows for **up to 30 additional days
after physical deletion**, so recovery copies can outlive day 90 plus purge
delay. Restores must reapply retention and remove expired rows before use.

No automatic exports or long-term archive are created. Operator-created
reports, exports and derived artifacts must be deleted by their underlying
observations' expiry (the earliest expiry when several are included); copying
or aggregation does not restart the clock or justify indefinite retention.

Lifecycle expiry starts at the beginning of its 15-minute bucket, never later
than the event.

Five content-free policy rows persist to prevent retention increases or
resurrection of retired observations. These telemetry rules do not change
the separate conversation, account, sandbox, provider-billing or platform-log
retention schedules.
