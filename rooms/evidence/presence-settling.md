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

## Limiter rerun in production (2026-12-17 Pacific; 2026-12-18 02:42 to 03:05 UTC)

The checklist is QUALIFICATION.md, "Limiter rerun". Every run that was started
is here with its output; none replaces another. **Result: runs 1, 2 and 5 met
every gate. Run 4 met every gate but one: `appends gate: NOT PASSED: 1637
stalls`.** As first written this section ended with #165's closing rule not
met; the next section ("A second vantage") records the split trials and how
the rule, as amended by the operator, is then met. Synthetic rooms only, all deleted
(`rooms left: 0` after each run).

### Deploy record

From a clean checkout of `origin/main` at `1e5cbb2` (`git status` empty,
submodule `api/sandbox-plugin` at `eccfe7d`, `npm ci` in both).

| | Before | After | Deployed (UTC) |
|---|---|---|---|
| Rooms Worker | `a6acbaed` | `9e0dc89d-392b-4711-953a-8078ffe0003a` | 02:42:58 |
| API | `1e82ddfb` | `9f029324-2565-4e7b-a4e6-4b347adcf447` | 02:44:17 |

Accounted for before deploying: against the builds then live (both from
`6a6166b`), the Worker's deployable files differ in `src/index.js` and the new
`src/presence-rate.js` only; the API differs in `src/routes/docs.ts` and
`scripts/test-docs.mjs` only. Live plain variables equalled the source's on both
(16 and 54, none differing); no D1 migration pending for Rooms; the sandbox
plugin pin and recommended model read the same before and after the API deploy.
Read back after the Worker deploy: the 16 variables as in `wrangler.jsonc`
(`MAX_PRESENCE_PER_SECOND` 5, `MAX_SOCKETS_PER_ROOM` 200, `ROOMS_ENABLED`
true), bindings `ACCEPT_LIMIT`, `REJECT_LIMIT`, `DB`, `ROOM` and the telemetry
secret, no `DEV_OWNER_TOKEN`; root 200; the dev owner shim 404; the provider at
`/client/y-bayleaf@1.js` byte-identical to source. `prod-smoke.mjs` passed. A
three-socket room held open across the Worker deploy logged one `ready` per
client and no close or reconnect, and went on relaying presence (about 400
peer states each over 200 s). After the API
deploy `/docs/rooms.md` served the refusal guidance ("When presence is
refused"), the bucket wording, "nonzero finite number" and "a string of plain
digits, echoed"; `/llms.txt` and `/v1/models` 200; `/rooms/limits` 200 sockets,
presence 5/s.

### First minutes (02:43 UTC, one synthetic room)

Fourteen functional checks, then the room's deletion and a closing line.

```text
ok   fresh sockets open on both wires
ok   presence crosses between the legacy wire and batches
ok   each append and its retry are acked, the idem echoed as sent (a string, a number)
ok   a retry reuses its sequence number and the two keys are distinct (seq 1 and 2)
ok   an HTTP append and its retry return one sequence number, the next in the log (3)
ok   the other socket received exactly three entries
ok   a refused request (redact without the scope, 403) is followed by a normal answer (200)
ok   a zero-padded seq of 33 digits redacts and is echoed as sent
ok   a seq of "n.0" is 404
ok   null and an array on a socket each get a 400 json error frame; the socket stays open
ok   POST /log with body 5 is 400 and POST /tickets with body null is 200 (400, 200)
ok   six presence messages at once: five accepted (peers hold the fifth), the sixth refused
ok   after the refusal a normal presence message is relayed
ok   the room still relays appends and neither socket closed
ok   delete synthetic room (200, then 404)
rooms left: 1; all first-minutes checks passed
```

`rooms left: 1` there is the three-socket room of the deploy watch, still open
at that moment; it was deleted when the watch ended and every later run starts
at `rooms 0/20`.

### Run 1, batches: every gate met

```text
2026-12-18T02:46:01.696Z limits: sockets 200/room, appends 50/s, presence 5/s, rooms 0/20
  this run: production; phases presence; no overrides

ramp: 200/200 sockets ready in this process, 6080 ms
  socket 201: refused (close 1006)
  raw upgrade at capacity: 429 {"error":"room_busy","retry_after":5}
  client event-loop lag during ramp: p50=5.7 p99=12.6 max=27.2 ms

presence (batch wire): 200 of 200 sockets made 9800 states in 10 s (4.90/s each, interval 200 ms)
  sends: 9800 as made, 0 late after a wait, 0 retries after a refusal; 0 states were made during a wait (pause)
  closed: 0 of 200 sockets
  frames received, errors included: 20199 in 10.5 s with the drain (1925/s, 9.6/s per socket); one frame per state to every other socket would be ~1950200
  10 receivers sampled across the join order (sockets 0, 20, 40, 60, 80, 100, 120, 140, 160, 180): 31589 states observed in all; during the storm each receiver saw each other sender between 12 and 17 times (0 of 1990 pairs fewer than twice)
  age of a delivered state n=31589 p50=203 p95=399 p99=536 max=641 ms
  gap between refreshes of one peer n=29599 p50=616 p95=827 p99=918 max=1089 ms
  after the storm (drain): last state of every sender on every sampled socket: yes, 493 ms after it stopped; pairs that never heard from a sender, drain included: 0
  client event-loop lag during presence: p50=5.5 p99=7.6 max=18.9 ms
  errors (all sockets): {}; still open 200
ok   delete synthetic room (200, then 404)
2026-12-18T02:46:21.265Z rooms left: 0
```

### Run 2, legacy wire: every gate met

```text
2026-12-18T02:46:27.258Z limits: sockets 200/room, appends 50/s, presence 5/s, rooms 0/20
  this run: production; phases presence; overrides PRES_MODE=legacy

ramp: 200/200 sockets ready in this process, 5720 ms
  socket 201: refused (close 1006)
  raw upgrade at capacity: 429 {"error":"room_busy","retry_after":5}
  client event-loop lag during ramp: p50=5.7 p99=12.8 max=33.4 ms

presence (legacy wire): 200 of 200 sockets made 9800 states in 10 s (4.90/s each, interval 200 ms)
  sends: 9800 as made, 0 late after a wait, 0 retries after a refusal; 0 states were made during a wait (pause)
  closed: 0 of 200 sockets
  frames received, errors included: 158603 in 13.5 s with the drain (11748/s, 58.7/s per socket); one frame per state to every other socket would be ~1950200
  10 receivers sampled across the join order (sockets 0, 20, 40, 60, 80, 100, 120, 140, 160, 180): 7931 states observed in all; during the storm each receiver saw each other sender between 2 and 4 times (0 of 1990 pairs fewer than twice)
  age of a delivered state n=7931 p50=244 p95=2626 p99=3166 max=3624 ms
  gap between refreshes of one peer n=5941 p50=3289 p95=3528 p99=3590 max=3775 ms
  after the storm (drain): last state of every sender on every sampled socket: yes, 3501 ms after it stopped; pairs that never heard from a sender, drain included: 0
  client event-loop lag during presence: p50=5.5 p99=7.7 max=34.7 ms
  errors (all sockets): {}; still open 200
ok   delete synthetic room (200, then 404)
2026-12-18T02:46:49.397Z rooms left: 0
```

### Run 4: every gate met except the appends gate

Shown without its 1,637 stall lines, which are in
[`limiter-rerun/run4.txt`](limiter-rerun/run4.txt) with the rest of the output.

```text
2026-12-18T02:46:54.355Z limits: sockets 200/room, appends 50/s, presence 5/s, rooms 0/20
  this run: production; phases appends audience coedit quiet; no overrides

ramp: 190/190 sockets ready in this process, 10/10 in a witness process, 5737 ms
  socket 201: refused (close 1006)
  raw upgrade at capacity: 429 {"error":"room_busy","retry_after":5}
  client event-loop lag during ramp: p50=5.7 p99=13.4 max=29.4 ms

appends: 980 over 20 s (49/s from this process, 1/s from the witness), 980 acked, errors {}
  delivery, send to receive, this process n=186200 p50=103.595703125 p95=556.411376953125 p99=6023.81982421875 max=23236.81494140625 ms
  per socket: min 980 max 980 of 980 acked; 0 sockets short; 0 of 190 sockets closed
  entry deliveries 186200 (9310/s in total)
  identity: main writer sent 980, 980 acked once each; witness writer sent 19, 19 acked once each; 10/10 witness sockets ready, 0 closed; met: every socket of both processes holds exactly those 980 + 19 entries, each once
  writer to room, extra over the fastest, main writer: n=980 p50=103 p95=181 p99=211 max=272 ms
  writer to room, extra over the fastest, witness writer: n=19 p50=26 p95=82 p99=82 max=82 ms
  room to socket, extra over the fastest (the room's write and broadcast included), this process: n=189810 p50=74 p95=532 p99=6000 max=23106 ms
  room to socket, extra over the fastest (the room's write and broadcast included), the witness process: n=9990 p50=68 p95=6659 p99=14568 max=16613 ms
  ack round trip, main writer: n=980 p50=98 p95=256 p99=295 max=349 ms
  ack round trip, witness writer: n=19 p50=72 p95=227 p99=227 max=227 ms
  stalls: 1637 over 1000 ms
  appends gate: NOT PASSED: 1637 stalls
  client event-loop lag during appends: p50=5.5 p99=7.9 max=18.2 ms

audience (batch wire): 150/150 phones + projector ready in 4020 ms
  steady: 651 taps scheduled in 20 s by 148 of 150 phones; 0 taps not sent (socket closed)
    sends: 651 as made, 0 late after a wait, 0 retries after a refusal; 0 states were made during a wait (pause); 0 presence_rate refusals
    projector n=645 p50=131 p95=276 p99=381 max=447 ms (645 tap states received)
    projector holds every phone's last tap of this phase: yes (148 phones tapped, 0 stale, 0 taps not sent, 0 of 151 sockets closed)
    phones (10 sampled) n=6373 p50=144 p95=614 p99=1549 max=2550 ms
    frames received, errors included: 29694 total, 1485/s
  client event-loop lag during audience steady: p50=5.6 p99=8.3 max=21.9 ms
  burst: 150 taps scheduled in 2 s by 150 of 150 phones; 0 taps not sent (socket closed)
    sends: 150 as made, 0 late after a wait, 0 retries after a refusal; 0 states were made during a wait (pause); 0 presence_rate refusals
    projector n=150 p50=126 p95=213 p99=293 max=301 ms (150 tap states received)
    projector holds every phone's last tap of this phase: yes (150 phones tapped, 0 stale, 0 taps not sent, 0 of 151 sockets closed)
    phones (10 sampled) n=1499 p50=137 p95=524 p99=1248 max=1659 ms
    frames received, errors included: 3291 total, 1646/s
  client event-loop lag during audience burst: p50=5.6 p99=7.9 max=30.5 ms

quiet: two sockets, 30 appends and 30 presence changes at 2/s
  append ack round trip n=30 p50=88 p95=166 p99=335 max=335 ms
  entry to the other socket n=30 p50=87 p95=165 p99=638 max=638 ms
  presence to the other socket n=30 p50=60 p95=140 p99=387 max=387 ms
  client event-loop lag during quiet: p50=5.7 p99=6.1 max=8.2 ms

coedit: 12 writers, one keystroke each per 500 ms for 15 s, provider batching
  peer arrival n=3828 p50=76 p95=166 p99=297 max=659 ms
  converged: true (348 chars)
  client event-loop lag during coedit: p50=5.7 p99=6.3 max=17.1 ms
ok   delete synthetic room (200, then 404)
ok   delete synthetic room (200, then 404)
ok   delete synthetic room (200, then 404)
ok   delete synthetic room (200, then 404)
2026-12-18T02:48:38.284Z rooms left: 0
```

The first three stall lines, for their form:

```text
    stall: main writer entry 23, room to socket, 2 sockets of this process, 23100 ms (for information: the event loop of this process was blocked for 0 ms of it; the witness process had it within 1000 ms on 10 of 10 sockets, later on 0)
    stall: main writer entry 24, room to socket, 2 sockets of this process, 23101 ms (for information: the event loop of this process was blocked for 0 ms of it; the witness process had it within 1000 ms on 10 of 10 sockets, later on 0)
    stall: main writer entry 25, room to socket, 2 sockets of this process, 23106 ms (for information: the event loop of this process was blocked for 0 ms of it; the witness process had it within 1000 ms on 10 of 10 sockets, later on 0)
```

What the record shows, as counted: all 980 + 19 appends were acked once each
and every socket of both processes holds exactly those entries once (identity
met); no socket closed; no ack took more than 349 ms and no entry took more
than 272 ms over the fastest to reach the room. All 1,637 stall lines are on
one leg, room to socket. They cover 976 of the 999 entries, yet for any one
entry at most 15 of this process's 190 sockets and 2 of the witness's 10 were late;
the others had it on time (median 74 ms). The longest was 23,106 ms. This
process's event loop was never blocked for more than 18 ms during the phase.
So the room took in, stored and acknowledged every append on time and relayed
it on time to most sockets, while a few connections at a time received a run of
entries seconds late and then all at once. The record does not show where on
those connections the delay arose: the room's writes to them, Cloudflare's
edge, the network path, or this machine's network stack below the event loop.

### Run 5, the legacy deck: every gate met

```text
2026-12-18T02:48:46.002Z limits: sockets 200/room, appends 50/s, presence 5/s, rooms 0/20
  this run: production; phases audience; overrides PRES_MODE=legacy SEED=165

audience (legacy wire, seed 165): 150/150 phones + projector ready in 4967 ms
  steady: 602 taps scheduled in 20 s by 145 of 150 phones; 0 taps not sent (socket closed)
    sends: 602 as made, 0 late after a wait, 0 retries after a refusal; 0 states were made during a wait (pause); 0 presence_rate refusals
    projector n=593 p50=149 p95=260 p99=288 max=392 ms (593 tap states received)
    projector holds every phone's last tap of this phase: yes (145 phones tapped, 0 stale, 0 taps not sent, 0 of 151 sockets closed)
    phones (10 sampled) n=5878 p50=151 p95=275 p99=316 max=495 ms
    frames received, errors included: 88968 total, 4448/s
  client event-loop lag during audience steady: p50=5.4 p99=7.4 max=23.3 ms
  burst: 150 taps scheduled in 2 s by 150 of 150 phones; 0 taps not sent (socket closed)
    sends: 150 as made, 0 late after a wait, 0 retries after a refusal; 0 states were made during a wait (pause); 0 presence_rate refusals
    projector n=150 p50=182 p95=275 p99=296 max=304 ms (150 tap states received)
    projector holds every phone's last tap of this phase: yes (150 phones tapped, 0 stale, 0 taps not sent, 0 of 151 sockets closed)
    phones (10 sampled) n=1489 p50=186 p95=292 p99=359 max=476 ms
    frames received, errors included: 22359 total, 11180/s
  client event-loop lag during audience burst: p50=5.3 p99=7.2 max=9.2 ms
ok   delete synthetic room (200, then 404)
2026-12-18T02:49:15.870Z rooms left: 0
```

### Run 4's disposition: the isolated comparison

The checklist settles a stall only by the appends, with the witness,
interleaved against isolated deployments of the build before batching and the
deployed build. Done at 02:51 to 03:04 UTC from the same client: two temporary
Workers, `bayleaf-rooms-cmp-old` (source of `f8042e6`, byte-compared) and
`bayleaf-rooms-cmp-new` (source of `1e5cbb2`, production's variables with
telemetry off), each with its own Durable Object namespace, D1 database,
rate-limit namespaces and `workers.dev` address, nothing bound to production,
owner plane the dev shim behind a random token. Six blocks, each of the six
orders of three arms once, 5 s between trials; per trial `ROOMS_LOCAL=1
ROOMS_BASE=<deployment> DEV_OWNER_TOKEN=<token> PRES_MODE=<legacy|batch> node
test/prod-fanout.mjs appends` with the harness of `1e5cbb2`. Full outputs of the
18 trials, in the order run: [`limiter-rerun/comparison-trials.tar.gz`](limiter-rerun/comparison-trials.tar.gz).
One pilot trial on the old build before the blocks: 731 stalls, room to socket
only, largest 8,919 ms. Its output was not kept beyond those lines and it is
not in the archive, so it is a report, not a retained record.

| Block, arm (in the order run) | Stall lines | Entries with a stall, of 999 | Most sockets late for one entry (main, witness) | Room to socket, this process: p50 / p99 / max ms | Witness process: p50 / p99 / max ms | Writer to room, max ms | Ack, max ms | Client loop lag p99 / max ms |
|---|---|---|---|---|---|---|---|---|
| 1, before batching, legacy wire | 597 | 597 | 4 of 190, 0 of 10 | 121 / 571 / 5,800 | 123 / 321 / 919 | 198 | 246 | 7.3 / 60.7 |
| 1, `1e5cbb2`, legacy wire | 389 | 381 | 4 of 190, 1 of 10 | 66 / 384 / 8,600 | 64 / 341 / 1,066 | 157 | 323 | 7.1 / 23.9 |
| 1, `1e5cbb2`, batch tickets | 373 | 373 | 2 of 190, 1 of 10 | 81 / 442 / 3,942 | 79 / 416 / 1,193 | 187 | 581 | 7.7 / 24.9 |
| 2, `1e5cbb2`, legacy wire | 1,700 | 969 | 20 of 190, 1 of 10 | 156 / 9,897 / 25,783 | 153 / 14,242 / 16,306 | 274 | 259 | 7.4 / 37.9 |
| 2, `1e5cbb2`, batch tickets | 504 | 459 | 4 of 190, 1 of 10 | 85 / 450 / 4,200 | 86 / 707 / 1,791 | 175 | 345 | 8.2 / 125.1 |
| 2, before batching, legacy wire | 827 | 827 | 6 of 190, 0 of 10 | 134 / 764 / 7,750 | 124 / 387 / 807 | 218 | 389 | 7.2 / 19.2 |
| 3, `1e5cbb2`, batch tickets | 685 | 685 | 4 of 190, 0 of 10 | 57 / 665 / 3,815 | 58 / 285 / 780 | 181 | 254 | 7.7 / 18.8 |
| 3, before batching, legacy wire | 868 | 799 | 7 of 190, 1 of 10 | 204 / 921 / 8,064 | 197 / 2,322 / 4,198 | 330 | 245 | 8.1 / 19.7 |
| 3, `1e5cbb2`, legacy wire | 824 | 824 | 4 of 190, 0 of 10 | 134 / 872 / 5,681 | 130 / 490 / 925 | 206 | 271 | 7.6 / 32.4 |
| 4, `1e5cbb2`, batch tickets | 686 | 686 | 5 of 190, 0 of 10 | 87 / 547 / 8,655 | 80 / 346 / 429 | 348 | 445 | 6.8 / 19.1 |
| 4, `1e5cbb2`, legacy wire | 1,159 | 985 | 25 of 190, 1 of 10 | 48 / 10,830 / 35,895 | 35 / 1,770 / 3,806 | 132 | 299 | 6.5 / 19.3 |
| 4, before batching, legacy wire | 1,017 | 984 | 6 of 190, 1 of 10 | 130 / 1,409 / 17,413 | 122 / 623 / 1,268 | 274 | 348 | 7.0 / 16.4 |
| 5, before batching, legacy wire | 1,297 | 968 | 14 of 190, 2 of 10 | 78 / 5,708 / 18,396 | 76 / 2,774 / 3,795 | 158 | 332 | 6.4 / 14.8 |
| 5, `1e5cbb2`, batch tickets | 318 | 279 | 2 of 190, 1 of 10 | 161 / 408 / 2,419 | 168 / 491 / 2,242 | 275 | 550 | 6.6 / 15.7 |
| 5, `1e5cbb2`, legacy wire | 389 | 389 | 4 of 190, 0 of 10 | 126 / 384 / 4,256 | 109 / 334 / 669 | 204 | 316 | 6.9 / 15.9 |
| 6, `1e5cbb2`, legacy wire | 848 | 848 | 5 of 190, 0 of 10 | 82 / 927 / 17,270 | 78 / 326 / 794 | 137 | 342 | 7.0 / 20.4 |
| 6, before batching, legacy wire | 1,203 | 982 | 9 of 190, 1 of 10 | 164 / 2,068 / 16,999 | 167 / 3,444 / 5,380 | 265 | 470 | 6.4 / 13.7 |
| 6, `1e5cbb2`, batch tickets | 964 | 960 | 16 of 190, 1 of 10 | 82 / 5,395 / 21,630 | 70 / 307 / 1,084 | 153 | 385 | 6.4 / 20.0 |

In all 18 trials: `appends gate: NOT PASSED` with stalls as the only reason;
identity met; 980 acked; 0 sockets closed; every stall line on the room-to-socket
leg and none on writer-to-room or an ack.

Per arm, six trials each, sorted:

| Arm | Stall lines | Room to socket p99, ms | Room to socket max, ms |
|---|---|---|---|
| Before batching, legacy wire | 597, 827, 868, 1,017, 1,203, 1,297 (median 942) | 571, 764, 921, 1,409, 2,068, 5,708 | 5,800 to 18,396 |
| `1e5cbb2`, legacy wire | 389, 389, 824, 848, 1,159, 1,700 (median 836) | 384, 384, 872, 927, 9,897, 10,830 | 4,256 to 35,895 |
| `1e5cbb2`, batch tickets | 318, 373, 504, 685, 686, 964 (median 594) | 408, 442, 450, 547, 665, 5,395 | 2,419 to 21,630 |

**Reading, against the operator's rule.**

- *New-only?* No. The build before batching stalled in its 6 trials of the 18
  and in the pilot, with as many stall lines as the deployed build or more by
  the median. That shows the symptom predates the change, not that the tails
  are equal. The two largest single stalls (25,783 and 35,895 ms) and the two
  largest p99s were on the deployed build's legacy arm, in 2 of its 6 trials;
  six trials an arm cannot tell that from chance, and it is not shown to be
  chance either.
- *A demonstrated client stall?* No. The event loop of the measuring process
  was not blocked (at most 52 ms beside any stall), which excludes this
  process's JavaScript and nothing below it. Both processes ran on one machine
  and one network, so the witness is not a second vantage. No measurement from
  another machine or network was made.
- *Confirmed room-side on both builds?* On both builds, yes. Room-side, not
  confirmed: the room acknowledged every append on time and most sockets had
  every entry on time, which places the delay on individual connections after
  the room handled the append, and no further.

So the stalls are **unresolved** under the rule, and unresolved stalls block.
Separately, the closing rule's first condition asks for a run 4 in which the
line reads `appends gate: PASSED`, and none of the 20 appends runs of this
session (production, pilot, 18 trials) printed it.

**What would settle it.** The same appends run from a second machine on another
network (a wired host or a datacentre), against production and, for the pair,
against the two isolated builds. No stalls there would count as a client
stall of this laptop's path under the operator's rule. Stalls there too would
point to the room's side (the Durable Object or the edge) without proving it,
which the rule sends to a separate issue without blocking #165. Either way the operator has to say what the first
condition means for run 4 if this client cannot print PASSED on any build.

**Gone.** Each temporary Worker's D1 reported 0 rooms before deletion. After
`wrangler delete` and `wrangler d1 delete`: both report "does not exist on your
account", both addresses return 404, the only D1 database with "rooms" in its
name is production's, the tokens were deleted, and production's Rooms Worker
was still `9e0dc89d`. Up for about 15 minutes; about 19,000 appends and 3.8
million entry deliveries in all; cost not read from billing, estimated well
under $1.

### The checklist, line by line

| Line | Run 1 | Run 2 | Run 4 | Run 5 |
|---|---|---|---|---|
| Second line: production, exactly the command's overrides | met (none) | met (`PRES_MODE=legacy`) | met (none) | met (`PRES_MODE=legacy SEED=165`) |
| Client loop lag p99 at most 50 ms in each phase | met (12.6, 7.6) | met (12.8, 7.7) | met (13.4, 7.9, 8.3, 7.9, 6.1, 6.3) | met (7.4, 7.2) |
| Record: maximum lag of each phase, ms | 27.2, 18.9 | 33.4, 34.7 | 29.4, 18.2, 21.9, 30.5, 8.2, 17.1 | 23.3, 9.2 |
| Workload lines | met: 200 of 200, 9,800 states, 200 ms, `(pause)` | met: the same on the legacy wire | met: 190/190 and 10/10; 980 over 20 s, 49/s and 1/s | met: 150/150 phones; burst by 150 of 150, 0 not sent |
| No `1013`, no closed socket | met: 0 of 200 closed, 200 still open | met: 0 of 200 closed, 200 still open | met: 0 of 190 closed, 0 of 151 in the deck | met: 0 of 151 closed |
| Delivery during load | met: each pair 12 to 17 times, 0 of 1,990 fewer than twice | met: 2 to 4 times, 0 of 1,990 fewer than twice | n/a | n/a |
| Bounds (operator choices) | met: age p99 536 ms (under 1,000); gap p99 918 ms (under 2,000); drain yes at 493 ms, 0 pairs unheard | met: gap p99 3,590 ms (under 6,000); drain yes at 3,501 ms | n/a | n/a |
| Passing workloads | n/a | n/a | met: 980 acked, 0 sockets short; projector holds every last tap in both phases (148 and 150 of 150 phones); `converged: true` | met: projector holds every last tap in both phases |
| `presence_rate` refusals | met: none (`errors {}`; tolerance none) | met: none (tolerance 10) | record: none in the deck | met: 0 in both phases |
| Appends gate | n/a | n/a | **not met: `NOT PASSED: 1637 stalls`** | n/a |
| Record: latencies | above | above | appends legs and acks above; quiet: ack p50 88 / max 335 ms, entry p50 87 / max 638 ms, presence p50 60 / max 387 ms | projector steady p50 149 / p99 288 ms, burst p50 182 / p99 296 ms, against the same hour's quiet presence p50 60 / p99 387 ms |

On what the limiter change was for: 53 `presence_rate` refusals in run 1 on
2026-12-17 with the earlier limiter, none in runs 1, 2 and 5 here. One run each.

## A second vantage for run 4's appends (2026-12-18 03:15 to 03:24 UTC)

Operator decision (the lead agent under Adam's delegation, 2026-12-17 Pacific),
taken before any of these runs: measure the same appends in production with
listeners at a second machine on another network, no API key leaving the
laptop, and read the result by rules fixed beforehand:

- stalls only on the laptop's sockets while the remote sockets have the same
  entries on time, in at least 3 of 3 trials: a demonstrated client-path stall
  of this laptop;
- stalls at both vantages for the same entries: the room's or the edge's side
  (as the decision was worded; stalls at two sites at once would point there
  without proving it, since two paths can fail together);
- anything else: unresolved.

**Result: the first reading, 3 of 3, which is the operator's operational
definition of a "demonstrated client-path stall" and not a located cause (see
"What this does and does not show").** With 190 listeners on the laptop and 10
on the second machine, the laptop's sockets stalled in all three trials and the
second machine's sockets had every one of those entries within 1,000 ms. With
the 190 on the second machine and 10 on the laptop, in the same production
rooms at the same rate, `appends gate: PASSED` in all three trials. With 100 at
each, PASSED in all three trials whose record was collected.

**Setup.** The second vantage was Adam's DigitalOcean droplet (SFO1, 1 vCPU,
Node 24), reached over ssh; like the laptop it reported reaching Cloudflare at
SJC (each machine's own `cdn-cgi/trace`, read once before the runs). The
laptop created each synthetic room through the API, minted the tickets and ran
the writer at 49/s; the droplet ran `test/fanout-witness.mjs`, unmodified in
what it measures, from a temporary directory, received only single-use ticket
URLs for that room on stdin, and wrote one entry a second. No key and no other
file went there; the directory was removed afterwards and verified gone. The
harness gained `WITNESS_CMD`, which starts the witness with another command,
and a line for the witness's loop lag. The BayLeaf Sandbox was tried first and
not used: from `/sandbox/exec` its outbound TLS passes through an intercepting
proxy whose CA file the exec user cannot read, so `curl` and Node HTTPS both
failed there, and working around that would have changed its configuration (it
was woken for the check and paused again). Per trial, from `rooms/worker`:
`WITNESS=<10|100|190> WITNESS_CMD="ssh <host> node <dir>/fanout-witness.mjs"
node test/prod-fanout.mjs appends`. Ten runs, about 5 minutes of load, every
room deleted, no socket closed, no `1013`. All ten outputs, in the order run:
[`limiter-rerun/second-vantage-trials.tar.gz`](limiter-rerun/second-vantage-trials.tar.gz).

| Trial | Start (UTC) | Listeners, laptop / droplet | Gate | Stall lines, laptop / droplet sockets | Room to socket, laptop: p50 / p99 / max ms | Droplet: p50 / p99 / max ms | Ack round trip, max ms: laptop writer / droplet writer | Laptop loop lag max, ms | Droplet loop lag |
|---|---|---|---|---|---|---|---|---|---|
| pilot | 03:15:13 | 100 / 100 | `NOT PASSED: no witness record` | 0 / unknown | 129 / 315 / 527 | unknown (not collected) | 210 / unknown | 16.6 ms | not collected |
| 1 | 03:17:27 | 100 / 100 | `PASSED` | 0 / 0 | 156 / 444 / 636 | 153 / 408 / 553 | 419 / 168 | 13.6 ms | worst 225 ms |
| 2 | 03:18:12 | 100 / 100 | `PASSED` | 0 / 0 | 158 / 335 / 436 | 155 / 249 / 319 | 271 / 336 | 13.3 ms | worst 199 ms |
| 3 | 03:18:50 | 10 / 190 | `PASSED` | 0 / 0 | 103 / 229 / 373 | 254 / 658 / 832 | 182 / 746 | 9.6 ms | worst 326 ms |
| 4 | 03:19:26 | 190 / 10 | `NOT PASSED: 981 stalls` | 981 / 0 | 68 / 12915 / 33860 | 52 / 89 / 114 | 299 / 88 | 17.8 ms | worst 73 ms |
| 5 | 03:20:27 | 100 / 100 | `PASSED` | 0 / 0 | 42 / 213 / 749 | 43 / 128 / 370 | 252 / 348 | 16.3 ms | worst 243 ms |
| 6 | 03:21:06 | 10 / 190 | `PASSED` | 0 / 0 | 35 / 180 / 670 | 96 / 296 / 552 | 265 / 328 | 13.7 ms | worst 359 ms |
| 7 | 03:21:42 | 190 / 10 | `NOT PASSED: 987 stalls` | 987 / 0 | 237 / 5365 / 17246 | 211 / 300 / 374 | 393 / 106 | 14.0 ms | worst 85 ms |
| 8 | 03:22:29 | 10 / 190 | `PASSED` | 0 / 0 | 18 / 106 / 245 | 187 / 800 / 931 | 243 / 803 | 7.7 ms | worst 387 ms |
| 9 | 03:23:05 | 190 / 10 | `NOT PASSED: 981 stalls` | 981 / 0 | 199 / 2260 / 11125 | 175 / 224 / 260 | 289 / 97 | 13.3 ms | worst 77 ms |

In trials 4, 7 and 9 every stall line is on the room-to-socket leg to laptop
sockets (981, 987 and 981 lines, the longest 33,860 ms, at most 22 of the 190
late for one entry), and each of those lines ends "the witness process had it
within 1000 ms on 10 of 10 sockets, later on 0", the 19 entries written from
the droplet included; the harness matches on writer and id. Those are the
harness's printed per-entry cross-checks, not socket timestamps processed a
second time. The droplet's slowest delivery in those three trials was 374 ms
over its fastest. Identity was met in all nine trials with a record (the
droplet's writer made 20 entries in trial 2 and 19 in the others). The pilot's
droplet half is unknown: its stalls, closes and acks were not collected. Every
figure in the two "room to socket" columns is extra time over the fastest
delivery in that receiving process, not end-to-end latency. No ack of either
writer reached 1,000 ms; the largest was 803 ms, the droplet's writer in
trial 8.

**Every run that did not pass, and its disposition.**

- *The pilot:* `NOT PASSED: no witness record (the witness's record was not
  collected)`, with no other reason on the line: a harness fault. The witness
  exited 200 ms after starting to print its record, which over ssh (stdout a
  socket) cut a 100-socket record short. It now exits when the write completes.
  The laptop's 100 sockets showed no stall in that run.
- *Trials 4, 7 and 9, and run 4 of the rerun above (1,637 stalls):* demonstrated
  client stalls under the operator's rule, by the reading fixed beforehand:
  that phrase is the operator's operational definition (laptop-only stalls
  while the remote sockets have the same entries on time, 3 of 3), not a
  finding of where the fault lies. Run 4 and the 18 isolated trials differ
  from trials 4, 7 and 9 in one respect: there the witness's 10 sockets were a
  second process on the laptop, so the laptop held all 200 sockets, not 190.
  They are read the same way by likeness, not by a remote cross-check of their
  own. Of the 18, six were on the build before batching, six on the deployed
  build's legacy wire and six on its batch tickets; the pilot before them, on
  the old build, is reported from its gate lines only and its full output was
  not kept, so "every run with its full output" does not hold for that one.

**What this does and does not show.** Shown: a problem that goes with
concentrating about 190 connections of one room at this laptop's vantage at
that rate. It appeared in 3 of 3 such trials and in none of the 6 where the
laptop held 100 or 10, while 190 sockets at the droplet's one address took the
same 9,300 deliveries a second without a stall. Ruled out for the stalled
entries: a delay uniform across recipients, since the droplet's sockets had
each of them on time. Not shown: that the cause is "not the room's", or where
it is. Everything specific to those connections remains possible: the room's
or the edge's per-connection queues, a policy keyed on the source address,
routing, the residential link (its uplink for acknowledgements included), the
home router, and the laptop's network stack below its event loop, which stayed
unblocked. Both machines reported reaching Cloudflare at SJC, which weakens a
different-colo explanation and does not establish the same path or the same
edge handling. At 100 sockets the laptop did not stall in four runs. The
droplet is not a fast vantage: with 190 sockets its own event loop ran up to
387 ms late (a maximum; no percentile was taken there) and its slowest delivery
was 931 ms over the fastest delivery in that process, 69 ms inside the rule.
That is a fragile pass, and no one-second delivery bound is claimed from it.
The earlier reading in this file, "unresolved", is superseded by this section
under the operator's ruling; the words stay as they were written.

**Run 4's passing appends phase** (operator ruling, QUALIFICATION.md): trial
3, the first with the listeners at the second vantage. It is an appends phase
with the same 200 sockets, rate, identity rule and 1,000 ms rule, and with a
different split (10 and 190) and overrides (`WITNESS=190`, `WITNESS_CMD`); it
is not a complete run 4. Its full output:

```text
2026-12-18T03:18:50.078Z limits: sockets 200/room, appends 50/s, presence 5/s, rooms 0/20
  this run: production; phases appends; overrides WITNESS=190 WITNESS_CMD set

ramp: 10/10 sockets ready in this process, 190/190 in a witness process started by WITNESS_CMD, 4047 ms
  socket 201: refused (close 1006)
  raw upgrade at capacity: 429 {"error":"room_busy","retry_after":5}
  client event-loop lag during ramp: p50=6.3 p99=11.5 max=36.1 ms

appends: 980 over 20 s (49/s from this process, 1/s from the witness), 980 acked, errors {}
  delivery, send to receive, this process n=9800 p50=71.044189453125 p95=141.785888671875 p99=167.676025390625 max=297.665283203125 ms
  per socket: min 980 max 980 of 980 acked; 0 sockets short; 0 of 10 sockets closed
  entry deliveries 9800 (490/s in total)
  identity: main writer sent 980, 980 acked once each; witness writer sent 19, 19 acked once each; 190/190 witness sockets ready, 0 closed; met: every socket of both processes holds exactly those 980 + 19 entries, each once
  writer to room, extra over the fastest, main writer: n=980 p50=123 p95=195 p99=223 max=261 ms
  writer to room, extra over the fastest, witness writer: n=19 p50=44 p95=97 p99=97 max=97 ms
  room to socket, extra over the fastest (the room's write and broadcast included), this process: n=9990 p50=103 p95=180 p99=229 max=373 ms
  room to socket, extra over the fastest (the room's write and broadcast included), the witness process: n=189810 p50=254 p95=567 p99=658 max=832 ms
  ack round trip, main writer: n=980 p50=58 p95=128 p99=145 max=182 ms
  ack round trip, witness writer: n=19 p50=255 p95=746 p99=746 max=746 ms
  stalls: none over 1000 ms on either leg or in any ack
  appends gate: PASSED
  witness event-loop lag during its whole run: 25 samples more than 20 ms late, the worst 326 ms
  client event-loop lag during appends: p50=5.5 p99=6.8 max=9.6 ms
ok   delete synthetic room (200, then 404)
2026-12-18T03:19:20.805Z rooms left: 0
```

Trials 6 and 8 passed likewise. Run 4's other phases (the deck on batches,
co-editing, the quiet room) use rooms of their own and held in run 4 as
recorded above; run 4 itself stays recorded as not passed, with its
disposition.

**#165's closing rule, as amended by that ruling, is met.** As first written
(at `1e5cbb2`) every gate of run 4 had to hold in one run, and that did not
happen. Under the amendment: runs 1, 2 and 5 each passed as run; run 4's gates
other than appends held in its own run and are combined with a replacement
appends phase that printed PASSED at the remote vantage; the split trials
supplement the isolated comparison, which alone did not place the stalls; and
every recorded run that did not pass has its disposition above.
