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

- The batched relay adds to the deck's median: +69 ms on the legacy wire and
  +54 ms on batches, in every block. That is the tick, a designed cost.
- At p95 and p99 the new build was not slower than the old one on the same
  day: the median difference is at or below zero, and the new build was within
  +100 ms of the old in 5 of 6 blocks on each wire. The spread is wide (a single
  trial reached 1,230 ms), so this is "no worse", not "better".
- **A caveat that cuts against the old build's tail.** The old build refused 21
  to 30 taps per steady phase (its limiter refused any two taps of one phone
  inside 200 ms); the new build refused 0 or 1. The harness sends a refused
  phone's state again about 220 ms later with its original timestamp, so each
  refusal on the old build adds a late sample that the November harness, which
  did not resend, never had. About 4% of the old build's taps are affected:
  its p99 and part of its p95 are inflated by this, its p50 is not.
- The November figures (deck p99 140 and 185 ms) did not reproduce on the
  **old** build either: its steady p99 was 363 to 1,029 ms. Whatever made
  2026-12-17 slower than 2026-11-12, it is not the batched relay.
- Appends say nothing about the relay. Medians agree across arms (95 / 90 /
  106 ms), and every arm, the old one included, had delivery stalls of 3 to 30
  seconds in most trials. By the letter of the rule set beforehand ("within
  the old arm's own spread") the new build on the legacy wire fails once: its
  12,812 ms in block 6 is above the old arm's largest p99, 9,729 ms, in that
  same block. What stalls a 200-socket client at 10,000 frames/s on every build
  was not investigated; it is the client, the network path or the platform, and
  it is the largest unexplained thing in this record.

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

- **The sender did not bunch.** Gaps between sends were 199 to 220 ms in the
  200 ms runs and 249 to 253 ms in the 250 ms run; no three sends fell inside one interval; the replay over send times
  refuses nothing. The harness's timers are not the cause.
- **Arrivals at the Worker were compressed.** On batches, 4 to 6 times per run
  three originals of one connection arrived inside 200 ms (arrival gaps ranged
  from 0 to 744 ms; extra transit over a connection's fastest was p99 181 to
  212 ms). That alone accounts for 8 to 11 refusals in about 10,000 attempts.
- **Most refusals were made by the resend.** After a refusal the harness sends
  the current state again while keeping its 200 ms cadence, which puts that
  connection above 5/s; the limiter then refuses it again and again. That is
  58, 189 and 169 of the refusals on batches, and why they sit on 8 or 9
  connections. A client that pauses its regular sends until the resend, as the
  guide now says, would not do this; the harness did not pause in these runs
  (it does now, unless `PRES_RESEND=cadence`).
- **At 250 ms there were none**, and no three arrivals inside an interval.
- **On the legacy wire the compression is the room's own.** Refusals came on
  all 200 connections, in steps of about 200 per second of the run; median extra
  transit was 338 ms and 1,654 arrival gaps were under 100 ms, while the client's
  event loop lagged at most 16 ms. A room spending its time on 12,700 outbound
  frames/s handles inbound messages late and in bunches, and the limiter, which
  reads the time a message is handled, then refuses senders who sent on time.
- Where the compression on batches arises (network or the Worker) the trace
  cannot say: it has send time and handling time, nothing between.

## Reading against the decision table set beforehand

- **Latency.** The deck criterion is met (new on the legacy wire within 100 ms
  of old at p99, in the median and in 5 of 6 blocks; likewise on batches). The
  appends criterion is not informative and fails by its letter once, for a
  reason shared by all three builds.
- **Refusals.** Neither row fits cleanly. They are not sender bunching (that
  row is excluded). Arrival compression exists, which an honest client sending
  at exactly 5/s would meet: about 0.1% of attempts on batches, and far more in
  a room saturated with legacy frames, where the room's own backlog causes it.
  Most of what was counted, here and by implication in production, is the
  harness's resend amplifying that seed.

Not run, by decision: the check of whether a deploy reaches a room whose sockets
stay open.

## The limiter change, checked locally (2026-12-17)

Following the trace, the presence rate limiter was changed from "two back to
back" to a bucket holding one second of the rate (5 messages), refilled at 5/s,
full on a new socket (DESIGN.md, "Presence relay", Rate), and the harness now
pauses its regular sends after a refusal until it resends
(`PRES_RESEND=cadence` restores the behaviour the tables above were made with).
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

A replay assumes the same arrivals would have occurred, which is not certain:
fewer refusals mean fewer error frames and resends on the wire. The row for a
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

**A synchronized burst**, the new worst case: 200 batch sockets each sending 5
messages in the same instant (1,000 at once), three times, locally. None
refused, no socket closed, and a listener held all 199 final states about
0.55 s later each time. The instantaneous case has not been measured in
production; sustained 1,000 messages/s has.

**Contract suite:** all phases pass, with new checks that five at once pass and
the sixth is refused, that a refusal changes nothing, that a late message (the
arrivals 0, 350, 400, 600 ms) and stalls delivering three and then four messages
together are not refused at 5/s, that a sender at twice the rate is refused once
its credit is spent (6 of 20), and that a new socket starts full.
