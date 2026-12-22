# BayLeaf Rooms: production design contract (issue #159)

Status: binding for the production build. The public behavior is
`docs/rooms-v2.md` and `docs/rooms-v2-yjs.md`; this file fixes what they leave
to implementers: the Worker's shape, the owner RPC, storage, limits,
retirement and telemetry. Decisions cite `DECISIONS.md`; the Inboxes precedent
is summarized in `FACET-PLAN.md`.

Principle: BayLeaf relays, it does not arbitrate (DECISIONS.md item 2). Rooms
store participant content, outside the API's ZDR/ZOA posture, like Inboxes.

## Components

| Component | Where | Role |
|---|---|---|
| Worker `bayleaf-rooms` | `rooms/worker/`, account BayLeaf `1a49fb69291d42e23c4ed4dcffce5bbc` | Participant plane on `https://bayleaf-rooms.dev`, the `RoomManagement` RPC entrypoint, the static provider, cron |
| Durable Object `Room` | same Worker | One per room: log, credentials, sockets (from the spike) |
| D1 `bayleaf-rooms` | binding `DB` | Owner index, retirement fence, telemetry windows |
| API facade | `api/src/routes/rooms.ts` | Owner plane at `https://api.bayleaf.dev/rooms`, auth, OpenAPI; calls the `ROOMS` service binding |

Worker config: `workers_dev: false`, `preview_urls: false`, observability off,
Workers Custom Domain `bayleaf-rooms.dev` (zone active in the BayLeaf account;
the custom domain creates its own DNS record and certificate, which a zone route
plus Wrangler's OAuth scope could not). No HTTP owner plane in production: the spike's `/owner/*` routes exist
only when `DEV_OWNER_TOKEN` is set (local tests); production config never sets it.

## Participant plane (HTTP and WebSocket on bayleaf-rooms.dev)

As in `rooms-v2.md`, plus:

- `GET /` returns a short plain-text pointer to the docs (no HTML, no cookies, ever).
- `GET /client/y-bayleaf.js` and `GET /client/y-bayleaf@1.js` serve the provider
  (same bytes; `@1` is the pinned major), `Content-Type: text/javascript`,
  `Access-Control-Allow-Origin: *`, cache one hour.
- Unknown, foreign, expired and destroyed rooms all return the same 404.
- Failed `rk_`/ticket authentication counts against a separate `REJECT_LIMIT`
  rate-limit binding keyed by room id, so a leaked URL cannot drain the
  legitimate budget. A missing binding fails closed (503).
- A yjs append is validated by applying it to a scratch `Y.Doc` before it is
  stored; an update that does not apply is 400 `yjs_update_invalid`, so the log
  never holds bytes that would break compaction or catch-up.
- Every handler revalidates the room (still live) and its credential (not
  revoked, not expired) after its last `await` and before mutating, so a
  revoke, delete or expiry that lands mid-request is never outrun.
- A socket ends when its credential expires, not only on revoke: the Durable
  Object alarm is set to the earlier of `expires_at` and the earliest live
  credential expiry, and on firing sends `end` `expired` to those sockets.
  Every broadcast and every presence flush also ends the sockets of revoked or
  expired credentials before sending, in case the alarm lags. It finds them by
  querying the stale credentials and their socket tags, never by reading every
  socket's attachment.
- The provider stores `{room, key, base}` together under one page-stable
  `storageKey`, so a page reloaded without a fragment finds its link, and a
  stored key is always read back with the room and base it was issued for.
- The Yjs provider keeps each batch buffered until it enters the outbox with
  a stable idempotency key. If `crypto.randomUUID()` is unavailable or throws,
  use 16 bytes from `crypto.getRandomValues()`. If neither works or the key
  would overwrite a pending batch, report `diverged` (`idem_unavailable`)
  and stop appending. A missing update would stall later edits on every peer.

## Presence relay (issue #165; DECISIONS.md item 15)

Presence is relayed latest-state, never as a stream of every change. Sending one
frame per change to every other socket costs N² frames: at the published limits
(200 sockets, 5/s each) that is about 200,000 frames/s against the 16,000 to
20,000 a Durable Object sustained in production, and the runtime closed every
socket with `1013` (2026-11-12, `evidence/launch.md`). The relay now costs N
frames per tick.

**Queue.** A presence message is validated (scope, 1 KiB, rate), written to the
socket attachment (so `ready` snapshots stay right after hibernation) and put in
an in-memory queue keyed by `conn`. A later change from the same `conn` replaces
the queued one and keeps its place. A join queues `state: null`; a close queues
a departure, replacing any queued state. The queue is memory only: presence is
relayed, never stored.

**Tick.** The queue is flushed at most once per `PRESENCE_TICK_MS` (100 ms). The
edge is leading: a change in a quiet room goes out at once, and the timer runs
only while something is queued, so an idle room still hibernates. Each flush
ends stale-credential sockets once, then sends each socket at most one batch.

**Batch frame.** `{"type":"presence","peers":[{conn,cred,state},...],"left":[conn,...]}`.
Both arrays are always present. A socket never receives its own change. A socket
asks for batches when it mints its ticket: `POST /{room}/tickets`
`{"after":n,"presence":"batch"}` (any other value is 400 `presence_option`); the
ticket URL then carries `&presence=batch` and the socket is tagged at accept.

**Byte budget.** Frames now scale with N, bytes still scale with N². Each flush
spends at most `PRESENCE_TICK_BYTES` (512 KiB) across the room: each socket, on
either wire, is sent at most `PRESENCE_TICK_BYTES / sockets` bytes of peer
entries per tick (always at least one entry). What does not fit stays queued,
oldest first, still coalescing. Worst case presence egress is therefore about
5 MiB/s per room whatever N is, batch and legacy sockets together. The effect on delivery, with every socket sending at 5/s:

| Sockets | Budget per batch | Cursor-sized states (under 100 B) | States near 1 KiB |
|---|---|---|---|
| 30 | 17 KiB | every change, within one tick | every change, within one tick |
| 100 | 5.2 KiB | every change, within one tick | each peer refreshed about every 2 s |
| 200 | 2.6 KiB | each peer refreshed about every 0.6 s | each peer refreshed about every 10 s |

The bound on staleness is (queued bytes / budget per batch) ticks. A delivered
state is always the sender's latest. A state the room accepted stays queued
until a flush sends it, unless the same connection replaces it first, with a
newer state or by leaving (a departure replaces its queued state), or the room
ends. A state the rate limit refused (429 `presence_rate`) was never queued:
the client must send its latest state again after `retry_after`. The audience deck (150 phones, a tap every 5 s) never reaches the budget.

**Legacy frames.** A socket that did not ask for batches (every client written
before this change) keeps the original wire: `{"type":"presence","peer":{...}}`
and `{"type":"left","conn"}`, one frame per change, never its own. They are fed
from a second queue by the same tick, under the room's frame budget: a token
bucket of outbound frames that refills at `FANOUT_TICK_FRAMES` (1,200 per tick,
12,000 frames/s, inside what production carried cleanly) and holds five ticks'
worth (6,000). Every frame the room sends spends it: entries, batches, legacy
presence. Entries and batches are never delayed by it. A legacy change costs one
frame per legacy socket and goes out while the bucket covers it; otherwise it
waits, never less than one change per tick, and within the same byte budget per
socket as a batch. So legacy presence is thinned only while the room is actually
over budget, and before the room can be shed. The
workloads that passed before stay under it: the audience deck (150 legacy
phones) spends about 470 frames per tick steady and 1,125 in its burst, and the
bucket absorbs its join storm, so the only change such a room sees is the tick.
A full room of legacy sockets in a storm sees each peer refreshed every 3 s or
so, slower still while appends run at the limit. Legacy frames stay for as long
as apps written from the first month's docs may be in use; the docs teach
batches only.

**Backlog.** A queue holds at most one entry per connection, but departed
connections leave entries too, so connections that come and go faster than the
legacy queue drains (one change per tick when appends hold the frame budget)
could grow it without bound and leave legacy peers ever staler. Past twice
`MAX_SOCKETS_PER_ROOM` entries the room drops the legacy queue and sends its
legacy sockets `end` with reason `resync`, then closes them (`1013`). Clients
have always reconnected on an `end` that is not `revoked`, `deleted` or
`expired`, and `ready` hands them a fresh snapshot. The batch queue cannot grow
this way: departures cost a few bytes each and ride in the next batch.

**Expiry.** A flush sends nothing once the room is past `expires_at` or being
torn down, so a timer that fires while the alarm is still asking D1 relays no
presence from an expired room.

**Rate.** `MAX_PRESENCE_PER_SECOND` (5) per connection, as a token bucket that
holds one second of the rate (5 messages) and refills at the rate
(`src/presence-rate.js`). It is kept as one whole number of milliseconds in the
socket attachment (`pts`, when the next message is due; a message may run ahead
of it by the bucket less one message), so it survives hibernation with the rest
of the attachment and needs no storage of its own. The interval is rounded to a
whole millisecond: fractions drifted (at 6/s the sixth of six at once was
refused), so a rate that does not divide 1,000 runs a hair off (6/s is one per
167 ms) and never drifts.

- *Why a second.* The limiter reads the time a message is handled, not the time
  it was sent, and messages sent on time can be handled in bunches. Traced on
  2026-12-17 (`evidence/presence-settling.md`): a sender at exactly 5/s had
  three or four messages handled inside one interval a few times in ten
  thousand, and in a room saturated with legacy frames every connection did, up
  to five inside one interval. Where the bunching arises (the network, or the
  room handling its inbox late) the trace cannot say. The earlier limiter
  allowed two back to back and so refused senders who had sent on time.
  Replayed over those traces, a one-second bucket would refuse none of the
  batch runs' original messages and 4 of 9,800 in the legacy storm; that is a
  prediction under the same arrivals, not a measurement.
- *What it bounds, and what it does not.* It bounds accepted updates: 5 at
  once, 5/s on average, per connection. It does not bound attempts. Every
  message, accepted or not, costs a credential lookup and a parse, and a
  refused one costs an error reply that no budget covers; an accepted one also
  rewrites the attachment and the queues. The published rate is still 5/s on
  average, and a sender above it is refused once its second of credit is spent.
- *What a burst costs peers.* The relay's budgets are unchanged and are what
  protects peers: accepted states of one connection replace each other in the
  queue, each socket is sent at most one batch per tick within its share of the
  byte budget, and legacy frames spend the frame budget. A burst of five can
  still reach peers as more than one entry: a change in a quiet room is flushed
  at once, so the first of the five goes out alone and the last on the next
  tick. A burst does not bring back one frame per message to every peer; CPU
  and inbox backlog from many attempts, and the unbudgeted error replies,
  remain ways to load a room.
- *A new socket starts full.* A bucket that starts partly empty never fills for
  a sender at exactly the rate (replayed: 603 refusals instead of 4 in the
  legacy storm with a two-message start).
- *Reconnecting to mint credit.* Each new socket brings five messages of
  credit, where it used to bring two, and nothing ties a socket's credit to the
  one before it. What limits minting is the ticket: creating one spends the
  room's `ACCEPT_LIMIT` (1,000 authenticated requests a minute, shared by the
  whole room); redeeming one at `/live` does not, and a ticket is good once,
  for 60 s. So if every one of those requests minted a ticket, fresh credit
  would arrive at about 83 messages/s for the room in steady state, about 50/s
  more than under two credits. That is a nominal sustained figure, not a hard
  bound: tickets issued earlier can be redeemed together, and the rate limit is
  not an exact sliding window. No per-credential bucket: 150 phones on one
  projected link share a credential.
- *Worst case.* 200 sockets may each spend 5 at once: 1,000 accepted updates in
  an instant, and again after every second they stay idle. For a fixed set of
  200 sockets over T seconds, accepted updates are at most 1,000 of initial
  credit plus 1,000 × T of refill; every new socket adds its own five on top
  (see reconnecting, above). Production has been
  sent a nominal 1,000 messages/s for ten seconds without shedding
  (2026-12-17; that is what clients sent, not a count of accepted updates). The
  instantaneous case is measured only on local workerd, batch wire, one
  listener (three bursts of 1,000: none refused, no socket closed, every final
  state at that listener about 0.55 s later).

**The whole room at the limits**, in frames/s out: entries 50 × 200 = 10,000 and
batches 200 × 10 = 2,000, which together are the frame budget; legacy presence
only adds its one change per tick on top (at most 2,000 more, in a room where
legacy sockets replace batch ones). The bucket lets one burst of 6,000 frames
through on top of the rate, so 18,000 frames in a second is the frame bucket's
nominal allowance for budgeted traffic (entries, batches, legacy presence). It
is not an enforced ceiling. Entries are never held back: a broadcast spends the
budget after it has sent and the budget stops at zero, so entries alone can
exceed it (the append bucket allows 50 at once and 49 more in the next 980 ms,
19,800 entry frames to 200 listeners), and only legacy presence waits. Error
replies, acks and `ready` replays are outside the budget and come on top. Inbound, 200 × 5 = 1,000 presence messages/s,
which production was sent for ten seconds on 2026-12-17 without shedding; the
reruns in `QUALIFICATION.md` are the acceptance tests, and `MAX_PRESENCE_PER_SECOND`,
`PRESENCE_TICK_MS`, `PRESENCE_TICK_BYTES` and `FANOUT_TICK_FRAMES` are env vars
so the operator can move them without a code change.

**Provider.** `y-bayleaf` keeps the `@1` major: its JavaScript interface is
unchanged. Its presence pacing is unchanged too: one send per 250 ms at most,
always the latest state, and after a refusal it folds the retry into that same
timer, so it never sends above its cadence. It asks for batches and reads both wire forms, so a new provider
works against an old Worker version during a deploy and a cached old provider
gets legacy frames from the new Worker.

**Not done:** send-only (fan-in) subscriptions stay deferred (DECISIONS.md item
14). Batching removes the frame cost that motivated them; the remaining cost is
bytes a phone receives and ignores, which the budget bounds. The ticket's
`presence` option is where a `"none"` value would go if a second app asks.

## Owner RPC: `class RoomManagement extends WorkerEntrypoint`

`owner` is the API's `user_keys.account_generation` string, never an email.
Every method runs through `call(env, name, owner, args)`, in this order:
1. Kill switch: anything but `retireOwner` returns `{error:"disabled"}` unless
   `ROOMS_ENABLED === "true"`.
2. Owner shape: a non-matching owner returns `invalid`.
3. Retired fence: a retired owner gets `not_found`.
4. The operation. A thrown error becomes `invalid` or `unavailable`; nothing
   ever throws to the caller.

Results are plain JSON objects, or `{error: code}`. Error codes: `invalid`,
`not_found`, `disabled`, `limit` (room quota), `credential_limit`, `label_taken`
(with `label`), `unavailable`.

| Method | Args | Returns |
|---|---|---|
| `getLimits(owner)` | | `{rooms_used, max_rooms, max_credentials_per_room, max_entry_bytes:{json,yjs}, max_room_bytes, max_sockets_per_room, max_appends_per_second, presence:{max_bytes, per_second}, default_life_days, max_life_days}`, from the limits actually enforced (env vars) |
| `createRoom(owner, {label?, codec?, expires_at?})` | codec `json`/`yjs`, fixed once created | `{room_id, label, codec, mode, expires_at, created_at}`; index row reserved first, quota checked atomically in D1 |
| `listRooms(owner)` | | `{rooms:[...same shape, head?]}` from D1, live rows only |
| `getRoom(owner, roomId)` | | room plus `head`, `bytes`, `sockets`, `credentials:[{credential_id, label, scopes, expires_at, revoked}]` (no secrets) |
| `updateRoom(owner, roomId, {label?, expires_at?, mode?})` | `mode` `open`/`read_only`; `expires_at` in (now, now+90d] | room |
| `deleteRoom(owner, roomId)` | | `{deleted:true}`; sockets get `end` `deleted` |
| `issueCredentials(owner, roomId, {scopes?\|role?, label?\|labels?, expires_at?})` | as in `rooms-v2.md` | `{credentials:[{credential_id, label, scopes, secret, link_fragment, expires_at}]}` |
| `listCredentials(owner, roomId)` | | `{credentials:[...]}` |
| `revokeCredential(owner, roomId, credentialId)` | | `{credential_id, revoked:true}`; that credential's sockets get `end` `revoked` |
| `exportRoom(owner, roomId, {format?})` | `format` `jsonl` (default) or `yjs` (yjs rooms) | `{content_type, body}`; `body` is a string (jsonl) or a `Uint8Array` (yjs) |
| `retireOwner(owner)` | | `{retired:true, rooms:n}`; works while disabled; writes the fence first, then destroys every room (sockets get `end` `deleted`) |

Ownership is checked in D1 (`rooms.owner = ?`) before any Durable Object is
touched. The Durable Object trusts only internal requests from its own Worker.

## Storage

D1 (`rooms/worker/migrations/`):

- `rooms(room_id TEXT PRIMARY KEY, owner TEXT NOT NULL, label TEXT, codec TEXT,
  created_at INTEGER, expires_at INTEGER, state TEXT CHECK(state IN ('live','destroying')))`,
  indexed on `(owner, state)` and `expires_at`.
- `retired_owners(owner TEXT PRIMARY KEY, retired_at INTEGER)`.
- `metric_windows(window_start INTEGER, name TEXT, attrs TEXT, value INTEGER,
  PRIMARY KEY (window_start, name, attrs))`, with telemetry windows only.

Durable Object SQLite: as in the spike (meta, creds with `scopes`, entries,
chunks, idem, tickets), plus `bytes` in meta for the room cap. Idempotency rows
older than 24 hours are pruned on the next append after that; otherwise they are
removed when the room ends.

Lifecycle (DECISIONS.md item 11): a fixed `expires_at` (default 30 days, at most
90 days ahead). Use never renews it. There is one destruction path, `destroy(reason)`:
mark the D1 row `destroying` → `end` to sockets → `deleteAll` → write a tombstone →
delete the D1 row. The tombstone is one content-free meta row (`tombstone`, no id,
label or owner) that makes a late `create` refuse, so a torn-down object can never
be resurrected without a D1 row; room ids are never reused, so it costs one tiny
row per destroyed room. `createRoom` reserves the D1 row, then creates the object;
if the create call fails it may still have written meta, so the failure goes
through `destroy`, never a bare row delete (issue #183).
The DO alarm fires at `expires_at` (or earlier, to end sockets of an expiring
credential, then re-arms). A cron every 15 minutes is the backstop: it
destroys index rows past expiry or stuck in `destroying`, at most 20 per run.

## Limits (env vars, read by `getLimits`)

`MAX_ROOMS_PER_OWNER=20`, `MAX_CREDENTIALS_PER_ROOM=100`,
`MAX_ENTRY_BYTES_JSON=65536`, `MAX_ENTRY_BYTES_YJS=1048576`,
`MAX_ROOM_BYTES=10485760` (sum of stored entry bytes; yjs counts post-compaction
size; an over-cap append returns 507 `room_full`), `MAX_SOCKETS_PER_ROOM=200`
(the next upgrade gets 429 `room_busy`), `MAX_APPENDS_PER_SECOND=50` (per room,
in-memory token bucket; 429 with `retry_after`), presence 1 KiB (fixed: it
shares the 2 KiB socket attachment) and `MAX_PRESENCE_PER_SECOND=5` per
connection, `DEFAULT_LIFE_DAYS=30`, `MAX_LIFE_DAYS=90`, `COMPACT_ENTRIES=500`.
Relay tuning, not participant limits, so not in `getLimits`:
`PRESENCE_TICK_MS=100`, `PRESENCE_TICK_BYTES=524288`,
`FANOUT_TICK_FRAMES=1200` (see "Presence relay").

## Retirement (account deletion)

As with Inboxes:
- API migration `0023_room_retirements.sql` adds a `room_retirements` ledger,
  written in the same transaction as identity deletion
  (`api/src/userRetention.ts`). Its columns match the inbox ledger
  (`generation, retired_at, fenced_at, checked_at`), so one retry routine serves
  both services.
- A daily API job retries `ROOMS.retireOwner` until it succeeds. Each call is
  bounded to 8 seconds; a timeout leaves `fenced_at` NULL and ends that ledger's
  pass for the run, so a hung binding never blocks the rest of the job.
- `retireOwner` keeps working while `ROOMS_ENABLED` is off.

## Telemetry (approved 2026-11-11; DECISIONS.md item 13)

These are aggregate counts in fixed 15-minute windows, written to the existing
collector by a dedicated writer key, `ROOMS_TELEMETRY_WRITE_SECRET`, behind the
switch `ROOMS_TELEMETRY_ENABLED`. Never included: room or credential ids, labels,
owners, IPs, paths, content or presence state.

| Name | Unit | Attributes (closed vocabularies) |
|---|---|---|
| `room.lifecycle` | `1` | `codec` json\|yjs; `outcome` created\|expired\|deleted\|retired |
| `room.appends` | `1` | `codec`; `outcome` accepted\|frozen\|too_large\|room_full\|scope\|rate_limited |
| `room.append.bytes` | `By` | `codec`; `outcome` accepted |
| `room.connections` | `1` | `outcome` opened\|auth_failed\|room_busy |
| `room.presence` | `1` | `outcome` relayed\|rate_limited\|too_large |
| `room.fanout.frames` | `1` | `kind` entry\|presence (frames sent: the cost signal) |

`room.presence` `relayed` counts presence messages accepted, and
`room.fanout.frames` `presence` counts frames sent (batches and legacy frames
alike), so their ratio shows coalescing. The vocabulary is unchanged.

Counting is best-effort. A Durable Object keeps counters in memory and adds them
to `metric_windows` at most every 10 s and when it hibernates or is destroyed;
counts since the last write are lost if the object is evicted. The 15-minute cron
exports completed windows and deletes them. Adam approved the proposal on
2026-11-11 with two changes: `room.connections` carries no `codec`, and
`room.compactions` is dropped. That leaves 6 names and 30 fixed series (policy 5),
never published (`telemetry/qualification/rooms.md`).

## Kill switches and deploy order

- `ROOMS_ENABLED` must be exactly `"true"` on both the API and the Worker. Off on
  the API means `/rooms` returns 404. Off on the Worker means participant
  requests and new WebSocket upgrades get 503 and RPC returns `disabled`
  (`retireOwner` still works). Sockets already open are not gated: their
  messages are checked against the credential and the room's lifetime only, so
  they may continue, subject to the normal checks and disconnects (credential
  or room expiry, retirement, a legacy `resync`; OPERATIONS.md, "Kill switch").
- No pilot-owner stage: the service opens to campus at launch (DECISIONS.md
  item 13).
- Deploy order:
  1. telemetry vocabulary (once approved)
  2. Rooms D1 migrations
  3. Rooms Worker
  4. API migrations
  5. API

## Exposure (DECISIONS.md item 13)

- **Skills, not tools:**
  - a desktop catalog skill `bayleaf-rooms` (`api/src/routes/docs.ts`)
    pointing at `/docs/rooms.md`;
  - a hosted OpenCode (Sandboxes) skill in `api/sandbox-plugin/skills/bayleaf-rooms`.
  - No MCP tools.
- **API docs:** OpenAPI tag `Rooms`, `apiReference.ts`, `llms.ts`, and
  `landing/llms.txt` (auxiliary-domains line).
- **App-token scopes** for the owner plane, following `api/src/grants.ts` and
  `SCOPES.md`. Proposed:
  - `rooms.read`: limits, list, get, export
  - `rooms.manage`: create, update, delete, credentials. Every participant link
    can read and export its room, so `rooms.manage` effectively grants read of
    every room too.
- App tokens cover the whole account, not single rooms: `rooms.manage`
  creates rooms and `rooms.read` lists them, which a room-bound token couldn't
  do. To share one room, use its capability link.
- **A dashboard card** listing the owner's rooms, with "End in 90 days" and
  "Delete room". It calls session-only `/dashboard/rooms` endpoints, so `/rooms`
  stays Bearer-only. It never shows `rk_` secrets; creating rooms and links stays
  an agent or API action.
- **No Chat coverage.** Record all of this in `rooms/QUALIFICATION.md`.
