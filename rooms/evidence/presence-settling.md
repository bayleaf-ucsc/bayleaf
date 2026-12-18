# Presence relay: two settling measurements (issue #165)

Dated evidence, 2026-12-17 Pacific (2026-12-18 00:26 to 01:01 UTC). The
production rerun of the same day (`presence-batching.md`, "Production rerun")
left two questions open: whether the slower audience-deck and append timings
were the batched relay or the day, and what produced the `presence_rate`
refusals at a nominal 5/s. These runs were made to answer them. Rooms store
participant content outside the inference API's zero-data-retention and
zero-operator-access posture; these runs used synthetic rooms and states only.

## What was created, and that it is gone

Three temporary Workers in the BayLeaf account, each with its own Durable Object
namespace, its own D1 database and a `workers.dev` address, with telemetry, cron
and observability off and nothing bound to the production API, domain, D1 or
rate-limit namespaces (checked in each `wrangler` config before deploying). The
owner plane was the dev shim behind a random token set as a secret.

| Worker | Build | Role |
|---|---|---|
| `bayleaf-rooms-cmp-old` | `f8042e6`, before batching | comparison, old relay |
| `bayleaf-rooms-cmp-new` | `6a6166b`, as deployed | comparison, batched relay |
| `bayleaf-rooms-trace` | `6a6166b` plus arrival timing | refusal trace |

The trace build recorded, per presence attempt and in memory only, the socket
index, sequence number and resend flag the harness sent beside the state, the
arrival time, the limiter's `pts - now` before its check, and the outcome. No
content, no identifier, no log. The production Worker was not touched.

Up for 35 minutes. Each Worker reported 0 rooms before deletion. After
`wrangler delete` and `wrangler d1 delete`: all three report "This Worker does
not exist on your account", all three addresses return 404, and the only D1
database with "rooms" in its name is production's. The owner tokens were
deleted with the scratch directory. Load, estimated from the runs: about 7
million frames and 170,000 SQLite rows written; cost not read from billing,
estimated under $1.

## 1. Same-day interleaved comparison of the two builds

**Method.** Seven blocks of three trials: the old build on the legacy wire, the
new build on the legacy wire (the like-for-like pair), the new build on
batches. A trial is `prod-fanout.mjs appends audience quiet` with a seeded,
identical tap schedule within a block, from one laptop. Blocks 1 to 6 used each
of the six orders of the three arms once. **Block 1 is set aside:** its first
trial overlapped local CPU work on the measuring machine. That was decided
before any later block was read, and block 7 repeats block 1's order and seed in
its place. All figures below are blocks 2 to 7; block 1's are in the table for
the record. The last trial of block 6 overlapped two `git` commands.

**Audience deck, projector latency in ms** (150 phones, about 600 Poisson taps
in 20 s, then 150 taps in 2 s):

| Block | Steady p50 old / new legacy / new batch | Steady p99 old / new legacy / new batch | Burst p99 old / new legacy / new batch |
|---|---|---|---|
| (1) | 55 / 157 / 156 | 606 / 969 / 341 | 215 / 403 / 315 |
| 2 | 131 / 154 / 139 | 521 / 654 / 292 | 810 / 551 / 240 |
| 3 | 73 / 150 / 159 | 431 / 486 / 1,230 | 235 / 487 / 1,428 |
| 4 | 89 / 161 / 143 | 455 / 373 / 304 | 458 / 354 / 305 |
| 5 | 64 / 162 / 146 | 1,029 / 317 / 299 | 204 / 301 / 266 |
| 6 | 73 / 138 / 127 | 475 / 310 / 317 | 271 / 317 / 247 |
| 7 | 70 / 136 / 124 | 363 / 205 / 187 | 656 / 210 / 194 |
| Median, 2 to 7 | 73 / 152 / 141 | 465 / 345 / 302 | 364 / 336 / 256 |
| Range, 2 to 7 | 64 to 131 / 136 to 162 / 124 to 159 | 363 to 1,029 / 205 to 654 / 187 to 1,230 | 204 to 810 / 210 to 551 / 194 to 1,428 |

Differences against the old build on the legacy wire, per block 2 to 7:

| Measure | New legacy minus old | New batch minus old |
|---|---|---|
| Steady p50 | +23, +77, +72, +98, +65, +66; median +69 | +8, +86, +54, +82, +54, +54; median +54 |
| Steady p95 | −3, +113, +41, −174, −13, +26; median +12 | −62, +762, +5, −192, −34, +14; median −14 |
| Steady p99 | +133, +55, −82, −712, −165, −158; median −120; within +100 ms in 5 of 6 | −229, +799, −151, −730, −158, −176; median −167; within +100 ms in 5 of 6 |
| Burst p99 | −259, +252, −104, +97, +46, −446; median −29; within +100 ms in 5 of 6 | −570, +1,193, −153, +62, −24, −462; median −88; within +100 ms in 5 of 6 |

In every trial the projector ended on every phone's final tap, steady and
burst, and no append listener was short.

**Appends, delivery to 200 listeners at 50/s, ms:**

| Block | p50 old / new legacy / new batch | p99 old / new legacy / new batch | Max old / new legacy / new batch |
|---|---|---|---|
| (1) | 79 / 112 / 89 | 14,165 / 472 / 6,944 | 24,172 / 15,120 / 36,942 |
| 2 | 99 / 88 / 159 | 9,214 / 3,949 / 6,956 | 29,869 / 12,728 / 17,658 |
| 3 | 84 / 67 / 125 | 426 / 10,269 / 357 | 9,171 / 23,164 / 3,141 |
| 4 | 114 / 149 / 66 | 364 / 354 / 7,852 | 4,497 / 7,261 / 20,774 |
| 5 | 91 / 129 / 122 | 438 / 466 / 5,403 | 3,551 / 2,122 / 29,395 |
| 6 | 116 / 91 / 91 | 9,729 / 12,812 / 401 | 25,811 / 30,887 / 9,460 |
| 7 | 54 / 79 / 74 | 96 / 124 / 556 | 411 / 366 / 825 |
| Median, 2 to 7 | 95 / 90 / 106 | 432 / 2,208 / 2,980 | |

**Quiet two-socket room after each trial** (30 samples each; medians over blocks
2 to 7 of the per-trial figure): presence to the other socket p50 48 / 49 / 54
ms and p99 128 / 124 / 143 ms; append acknowledgement p50 79 / 64 / 66 ms and
p99 141 / 160 / 154 ms. One quiet probe on the new build had a p99 of 3,927 ms.
The client's event-loop lag never exceeded 52 ms in any phase of any trial.

**What this shows and what it does not.**

The criterion set beforehand for the deck was: the new build's p99 within
100 ms of the old build's, in the median over blocks and in at least 5 of 6
blocks. It was applied to each phase (steady, burst) and each wire separately.

- **Median.** The paired steady p50 difference is +69 ms on the legacy wire and
  +54 ms on batches, positive in every block. That is consistent with the
  100 ms tick. It is not an isolated measurement of the tick: the two builds
  also differ in their rate limiter, and with it in how often the harness
  retried.
- **Tails, by the criterion.** Legacy wire: steady p99 within +100 ms in 5 of 6
  blocks (not block 2), burst p99 in 5 of 6 (not block 3), both in 4 of 6;
  median differences −120 and −29 ms. Batches: steady and burst each within
  +100 ms in 5 of 6, both missing in block 3, where a trial reached 1,230 ms
  steady and 1,428 ms burst (+799 and +1,193 ms over the old build); median
  differences −167 and −88 ms. At p95 the steady median difference is +12 ms
  on the legacy wire and −14 ms on batches. So the criterion is met per phase;
  it is not a ceiling of one tick on every trial, and it is not a showing that
  the builds are equivalent.
- **A possible bias in the old build's tail.** The old build returned 21 to 30
  `presence_rate` refusals per steady phase (its limiter refused any two taps of
  one phone inside 200 ms); the new build 0 or 1. On a refusal the harness sent
  the phone's current state again about 220 ms later, with that state's original
  timestamp. Where such a retry was accepted it would enter the old build's
  figures as a late sample, which the November harness (no retry) never had.
  How many did, and what they did to each percentile, was not measured, so
  this can have raised the old build's p95 and p99, possibly its p50, and the
  comparison cannot rule out that the relay adds to the tail by an amount this
  bias hides.
- The November figures (deck p99 140 and 185 ms) did not reproduce on the
  **old** build either: its steady p99 was 363 to 1,029 ms. So the batched
  relay is not needed to explain a slower day; that does not show it added
  nothing.
- **Appends: the criterion failed, and the stalls are unexplained.** Medians
  agree across arms (95 / 90 / 106 ms). Every arm, the old one included, had
  delivery stalls of 3 to 30 seconds in most trials. The rule set beforehand
  was "within the old arm's own spread": the new build on the legacy wire
  exceeded the old arm's largest p99 (9,729 ms) twice, in block 3 (10,269 ms)
  and block 6 (12,812 ms); on batches it did not (largest 7,852 ms). Paired p99
  differences against the old build: legacy −5,265, +9,843, −10, +28, +3,083,
  +28 (median +28); batches −2,258, −69, +7,488, +4,965, −9,328, +460 (median
  +196). The median trial p99 was 432 / 2,208 / 2,980 ms. Stalls on every build
  do not establish a common cause, and these runs neither show nor exclude a
  regression in appends. That leaves #165's "keep the passing workloads
  passing" unsettled for appends: the workload returns to the production rerun
  under a gate that excuses no stall (QUALIFICATION.md, "Limiter rerun", run 4).

**To reproduce.** Three deployments as in the table above (the old build needs
`PRES_MODE=legacy`). Per trial, from `rooms/worker`: `SEED=<1000 + block>
ROOMS_LOCAL=1 ROOMS_BASE=<deployment> DEV_OWNER_TOKEN=<token>
PRES_MODE=<legacy|batch> PRES_RESEND=cadence WITNESS=0 node test/prod-fanout.mjs
appends audience quiet`. `PRES_RESEND=cadence` and `WITNESS=0` give the harness
as it was for these runs (it has since learned to pause after a refusal and to
run a witness process). Arm orders, O for old on legacy, L for new on legacy, B
for new on batches: block 1 OLB, 2 LBO, 3 BOL, 4 BLO, 5 OBL, 6 LOB, 7 OLB with
block 1's seed (1001).

## 2. Per-attempt trace of `presence_rate`

**Method.** The presence storm of run 1 (200 sockets, all sending for 10 s) on
the trace build, three times at 200 ms, once at 250 ms, once on the legacy wire.
The harness recorded every attempt at send; the Worker recorded every arrival.
Every recorded arrival matched an attempt (9,866 of 9,866, and so on). The
deployed limiter was then replayed, per connection, over three inputs: the send
times of the original (not resent) attempts, the arrival times of the originals
alone, and all arrivals. The third reproduced the Worker's own count exactly in
all five runs.

| Run | Refusals recorded | Of originals / of resends | Connections refused | Replay over send times | Replay over arrivals of originals only | So: sender / arrival compression / resend amplification |
|---|---|---|---|---|---|---|
| Batches, 200 ms, a | 67 | 54 / 13 | 8 of 200 | 0 | 9 | 0 / 9 / 58 |
| Batches, 200 ms, b | 200 | 174 / 26 | 9 of 200 | 0 | 11 | 0 / 11 / 189 |
| Batches, 200 ms, c | 177 | 163 / 14 | 8 of 200 | 0 | 8 | 0 / 8 / 169 |
| Batches, 250 ms | 0 | | 0 of 200 | 0 | 0 | 0 / 0 / 0 |
| Legacy wire, 200 ms | 3,604 | 2,629 / 975 | 200 of 200 | 0 | 1,398 | 0 / 1,398 / 2,206 |

The last three columns are differences between replays over fixed inputs. They
say how many refusals each input produces through the limiter; they do not
identify the cause of any single refusal, and they are not a reading of the 53
refusals in production, which were not traced.

- **The sender did not bunch its original sends.** Gaps between original sends
  were 199 to 220 ms in the 200 ms runs and 249 to 253 ms in the 250 ms run; no
  three fell inside one interval; the replay over send times refuses nothing.
- **Arrivals were compressed between send and handling.** On batches, 4 to 6
  times per run three originals of one connection were handled inside 200 ms
  (handling gaps ranged from 0 to 744 ms; extra transit over a connection's
  fastest was p99 181 to 212 ms). Through the limiter those arrivals alone
  produce 8 to 11 refusals in about 10,000 attempts.
- **Retries multiplied the count.** After a refusal the harness sent the current
  state again while keeping its 200 ms cadence, which puts that connection
  above 5/s. The difference between the all-arrivals replay and the
  originals-only replay is 58, 189 and 169 on batches, on 8 or 9 connections.
- **At 250 ms there were none**, and no three arrivals inside an interval.
- **On the legacy wire the compression was far larger and on every
  connection.** Refusals came on all 200 connections, in steps of about 200 per
  second of the run; median extra transit was 338 ms; 1,654 handling gaps were
  under 100 ms; the most originals of one sender handled inside 200 ms was
  five. The client's event loop lagged at most 16 ms, which does not locate the
  delay. A hypothesis, not a finding: a room busy with 12,700 outbound frames/s
  handles its inbound messages late and together. The trace has the time of
  sending and the time of handling and nothing between, on either wire, so it
  cannot tell the network from the Worker.

## Reading against the decision table set beforehand

- **Latency.** The deck criterion is met per phase and per wire as described
  above (both phases together: 4 of 6 blocks on the legacy wire, 5 of 6 on
  batches). The appends criterion failed for the new build on the legacy wire
  in two blocks, with stalls on every build that these runs do not explain.
- **Refusals.** Neither row fits cleanly. The sender's original sends did not
  bunch (that row is excluded). Compressed arrivals exist, which a client
  sending at exactly 5/s could meet; where they arise is not known. Most of the
  refusals counted in these runs follow from the harness's retries.

Not run, by decision: the check of whether a deploy reaches a room whose sockets
stay open.

## The limiter change, checked locally (2026-12-17)

Following the trace, the presence rate limiter was changed from "two back to
back" to a bucket holding one second of the rate (5 messages), refilled at 5/s,
full on a new socket (DESIGN.md, "Presence relay", Rate), and the harness now
pauses its regular sends after a refusal until the latest `retry_after` it has been given, retries once, and then
waits a full interval before its next send (one timer per socket, tested on a
hand-set clock in `test/pacer.mjs`, overlapping refusals included)
(`PRES_RESEND=cadence` restores the behaviour the tables above were made with).
That keeps a retry from being an extra message on top of the cadence; it does
not stop a sender that is over the rate from being refused again (locally, 50
sockets at 10/s: 2,229 refusals with the pause, 4,462 without).
None of this is deployed or rerun in production.

**Replay of the five traced runs.** The limiter, with different capacities,
over the arrival times of the original attempts only (resends left out, since
they answered refusals the new limiter would not have made):

| Run | Originals | Capacity 2 (as traced) | Capacity 3 | Capacity 4 | Capacity 5, full start (as built) | Capacity 5, starting with 2 | Largest bunch of one sender inside 200 ms |
|---|---|---|---|---|---|---|---|
| Batches, 200 ms, a | 9,800 | 9 | 1 | 0 | 0 | 0 | 4 |
| Batches, 200 ms, b | 9,800 | 11 | 3 | 3 | 0 | 3 | 3 |
| Batches, 200 ms, c | 9,800 | 8 | 0 | 0 | 0 | 0 | 3 |
| Batches, 250 ms | 7,800 | 0 | 0 | 0 | 0 | 0 | 2 |
| Legacy wire, 200 ms | 9,800 | 1,398 | 797 | 605 | 4 | 603 | 5 |

These are conditional predictions, not measurements of the new limiter: a replay
assumes the same arrivals would have occurred and leaves out retries and the
change in load that fewer refusals bring. The 4 on the legacy wire are not six
messages together (five was the most recorded): a bucket partly spent by earlier
bunches can refuse a later bunch of fewer. The row for a
partly empty start is why a new socket starts full: at exactly the rate a
bucket never refills.

**Local runs of the built limiter** (local workerd, the harness pausing after a
refusal): the legacy storm (200 sockets at 5/s) and the batch storm each
returned no `presence_rate` refusal, closed no socket, and delivered every
sender's final state to the 10 sampled receivers (3.2 s and 0.5 s after the
storm); the legacy audience deck held every final tap with no refusal. Local
runs did not show refusals under the earlier limiter in most cases either, so
this shows the change does no harm locally, not that it cures the production
case; the replay above is the evidence for that, and the production rerun the
test.

**A synchronized burst**: 200 batch sockets each sending 5 messages in the same
instant (1,000 at once), three times, on local workerd, batch wire only, watched
by one listener. None refused, no socket closed, and that listener held all 199
final states about 0.55 s later each time. The instantaneous case has not been measured in
production; sustained 1,000 messages/s has.

**Tests.** The limiter is now a function of (stored time, clock, rate) with its
own test on a hand-set clock (`test/limiter.mjs`, 22 checks): five at once and
the sixth refused; a refusal leaves the stored time unchanged and says 0.2 s;
after depletion 199 ms is refused and 200 ms accepted; the arrivals 0, 350,
400, 600 ms; bunches of three, four and five inside a steady 5/s; twice the
rate (21 of 50 refused); a second idle refills one bucket and no more; an
attachment restored after a long idle holds one bucket; a clock stepped back
grants nothing extra; rates from 1/s to 10/s, including ones that do not divide
1,000 ms (the interval is rounded to a whole millisecond, since fractions drifted:
at 6/s the sixth of six at once was refused), and 100,000 messages at the 6/s
interval without drift. The contract suite against a running Worker passes all
phases with the same cases on real sockets.

**Malformed bodies and messages.** Found in review, reproduced against the
deployed build (`6a6166b`) on local workerd, and fixed here. Who can send each
differs:

- *On a socket (any link holder, since every credential may open one):* the
  message `null` threw inside the room's message handler: an uncaught error in
  the log and no reply, with the sender's socket still open, the other socket
  still receiving presence, and appends going on. An array, and an object
  without a string `type`, were silently ignored.
- *`POST /log` (a key with the `append` scope):* a body of `5` or `"x"`
  returned 500; `null` and `[1]` already returned 400.
- *`POST /tickets` (any key):* a body of `null` returned 500; `5` and `[]`
  already minted a ticket.
- *`POST /redact` (a key with the `manage` scope, JSON rooms):* a body of
  `null` returned 500.

In each case the room answered normally afterwards. What these do in production
was not tested. Now a socket message must be an object with a string `type`
(else 400 `json`), and a non-object HTTP body is treated as missing: `/log` 400
`data_required`, `/tickets` a default ticket, `/redact` 404 `no_such_entry`.

**Two intentional changes to what is accepted.** The published guide and
reference only ever showed `idem: crypto.randomUUID()` and `{"seq": n}` and
never stated a type, and the deployed build accepted more than that, through
SQLite's coercion:

- *A socket append's `idem`.* Still accepted: a nonempty string, and a nonzero
  finite number (it still dedupes, and the ack still echoes it as sent). **Now
  refused with 400 `idem_required`:** `true`, objects and arrays, which the
  deployed build inserted and deduped as keys (`false` was already refused,
  being empty to the old check). That acceptance was a defect:
  coercion can turn distinct values into one key, so two different appends
  could be taken for a retry of each other. Zero, the empty string and null
  were refused before and still are.
- *`seq` on `/redact`.* Still accepted: an integer, and a string of plain
  digits with any number of leading zeros (`"0000000000000001"`; there is no
  length cap, because the deployed build matched and echoed such a string at
  any length: 33 digits, and 2,000,000, both returned 200 locally). **Now 404
  `no_such_entry`:** other strings that used to match by coercion, such as
  `"1.0"` and `"1e0"`. The reply echoes `seq` as it was sent, as before.

An app that sent a boolean, object or array as `idem`, or a decimal or
exponent string as `seq`, changes behaviour on this deploy; none is known, and
none follows from the published examples. Migration: use a string key (a UUID)
for `idem` and an integer for `seq`, which both documents now state. Contract
checks cover every accepted and refused form above, and the echo.

**The appends gate.** `prod-fanout.mjs appends` keeps every id sent, every
delivery on every socket and every ack, with times on each process's monotonic
clock, and judges them in `test/append-stalls.mjs` with no exemptions. Identity:
each writer (this process's, and a second process's at a verified 1/s, which
also holds 10 listeners and is given its tickets on stdin) has exactly one timed
ack for every id it sent, and every socket of both processes holds exactly
those entries, each once. Time: nothing reaches the room, reaches a socket or
is acknowledged more than 1,000 ms late. Each leg is extra time over the fastest
sample of the same writer or the same receiving process; the room stamps an
entry when it accepts it, before it writes and broadcasts, so "room to socket"
includes that work and is not a departure time. The second process stops
writing before the drain. Every stall is listed by writer, entry and leg, with
two things beside it as information that cannot change the verdict: how long
that process's event loop was blocked during it, and what the other process saw
of the same entry.

Earlier forms of this gate tried to excuse a stall as the client's (from the
other process's view, then from event-loop lag), and each form was shown in
review to pass records it should not. It no longer tries: a stall is a stall,
and the operator's rule in QUALIFICATION.md says what follows one.

The gate line reads PASSED, or NOT PASSED with every reason: an identity
failure, the number of stalls, a missing witness record. It says nothing about
running again: a later run never replaces an earlier one, and what a failed run
means is decided in QUALIFICATION.md. With no witness record the witness
writer's sends and acks are unknown rather than empty, so its entries seen in
this process are judged by what this process's record alone establishes: every
socket here must hold the same set of them, each once, and none may be late.
Round trips are measured from the writer's own record of each send, never from
a time an ack carries, and the main writer is paced and timed on the monotonic
clock.

The gate is checked on synthetic records (`test/append-stalls-test.mjs`, 35
cases, in `npm test`): one clean record passes and 34 do not. Among the 34 are
a missing witness record together with a main ack 2,208 ms late, with a
missing main ack, with one of the witness writer's entries delivered twice on
one socket here, and with one missing on one socket while the other 189 had it,
and
every reproduction from review: a complete witness whose writer's entry reached
the room 2,100 ms late; a 1,500 ms stall with lag that ended before the send,
and with lag overlapping it by 100 ms; a duplicate entry standing in for a
missing one; a duplicate ack standing in for a missing one; an unrelated id
delivered in place of an expected one; a missing ack; a single witness entry
standing for 1/s; a closed witness socket with a delay only the witness saw.
On local workerd with real sockets: no stall, "appends gate: PASSED" (980 + 19
entries on 190 + 10 sockets); the main process frozen 2.5 s on purpose, four
stalls listed, each with about 2,500 ms of blocked event loop beside it, and
"NOT PASSED" (the freeze also made 74 appends go unacked); the witness killed,
or `WITNESS=0`, "NOT PASSED, no witness record".

**The suite's long-unexplained failure, captured.** While this change was being
tested the contract suite failed several times at one room create in the
low-limits phase, the same step as the single unexplained failure of
2026-12-17 (`presence-batching.md`). The instrumentation added then printed it:
status 500, body `Error: Network connection lost.` with a stack inside
miniflare's `entry.worker.js`. That is the local dev server's own text, not a
response of the Rooms Worker, on the request after one whose body the Worker did
not read (a `/redact` refused for scope). It came in 4 of 6 consecutive runs
and then in none of the next 4; how often it happens seems to depend on the
machine's load, which was not controlled. The suite now handles that one answer in
that one place (the low-limits phase's room create): it first looks whether the
room was created with only the response lost, and sends the create again only
if not, saying which. The refused `/redact` before it is now asserted (403) and
its body read. Whether production has an analogue was not tested.
