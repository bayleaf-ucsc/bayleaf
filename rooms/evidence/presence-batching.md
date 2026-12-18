# Presence relay: evidence (issue #165)

Dated evidence for batched latest-state presence. Procedure lives in
[`QUALIFICATION.md`](../QUALIFICATION.md) ("Presence at the published limits");
the contract in [`DESIGN.md`](../DESIGN.md) ("Presence relay"). Rooms store
participant content outside the inference API's zero-data-retention and
zero-operator-access posture; these runs used synthetic rooms and states.

## Local measurement (2026-12-17, Pacific)

**What this is and is not.** `ROOMS_LOCAL=1 SOCKETS=n node test/prod-fanout.mjs
presence` against `wrangler dev --local` (wrangler 4.123.0, workerd on a MacBook
Pro M3 Max), one Node process holding every socket, loopback, one clock. It
proves frame counts and convergence. It does **not** prove the production
ceiling: local workerd has no runtime overload shedding, so no local run can
show a `1013` or its absence. Latencies include the harness (every socket parses
every frame in one event loop). The production rerun below is the acceptance.

Every socket sends a ~40 byte state about 4.8 times a second for 10 s; a 3 s
drain follows, which the per-second figures leave out of the divisor.

**Before** (commit `f8042e6`, one frame per change to every other socket):

| Sockets | Frames received | Frames/s | Per socket | Changes delivered | Age of state p50 / p99 |
|---|---|---|---|---|---|
| 25 | 28,201 | 2,820 | 113/s | 96% | 11 / 20 ms |
| 50 | 114,335 | 11,434 | 229/s | 97% | 35 / 54 ms |
| 100 | 409,051 | 40,905 | 409/s | 87% | 79 / 176 ms |
| 200 | 496,084 | 49,608 | 248/s | 26% | 738 / 962 ms |

Frames grow with N² until the object and harness saturate near 50,000/s; at 200
sockets 6,942 honest messages were also refused as `presence_rate` (574 at 100),
because the fixed 200 ms gap punished bunched arrivals.

**After, batch sockets** (`"presence":"batch"`):

| Sockets | Frames received | Frames/s | Per socket | Changes delivered | Age of state p50 / p99 | Gap between refreshes of a peer p50 / max |
|---|---|---|---|---|---|---|
| 25 | 2,328 | 233 | 9.3/s | 96% | 103 / 108 ms | 211 / 219 ms |
| 50 | 4,703 | 470 | 9.4/s | 98% | 104 / 110 ms | 211 / 218 ms |
| 100 | 9,799 | 980 | 9.8/s | 99% | 87 / 207 ms | 203 / 342 ms |
| 200 | 19,999 | 2,000 | 10.0/s | 36% | 153 / 488 ms | 616 / 892 ms |

Frames double when N doubles: linear, at most one per socket per 100 ms tick.
At 200 sockets the frame count is 1% of the 1,870,600 that one frame per change
would need. The 36% at 200 is the byte budget (2.6 KiB per batch) thinning to
latest state: every peer is still refreshed about every 0.6 s. No
`presence_rate` refusals at any size; no socket closed.

With 900 byte states at 200 sockets: 25,199 frames, 2.6% of changes delivered,
each peer refreshed every 10.3 s. Bounded, slow, and what the guide now says.

**After, legacy sockets** (no ticket option, the first wire format; frame budget
as a token bucket, the form that ships):

| Sockets | Frames/s | Changes delivered | Gap between refreshes of a peer p50 / max |
|---|---|---|---|
| 25 | 2,878 | 96% | 211 / 236 ms |
| 50 | 11,579 | 98% | 211 / 226 ms |
| 100 | 13,157 | 28% | 820 / 1,027 ms |
| 200 | 15,602 (12,000 over the 13 s the frames actually spanned) | 8.1% | 3,299 / 3,502 ms |

Unchanged up to 50 sockets, held at the 12,000 frames/s budget above that.
Before, the same 200-socket storm demanded 187,000 frames/s.

**Workloads that passed on 2026-11-12**, same script, local:

| Workload | Batch sockets | Legacy sockets |
|---|---|---|
| 50 appends/s, 200 listeners, 20 s | 200,000 frames, 0 short, p99 8 ms | 200,000 frames, 0 short, p99 10 ms |
| Audience deck steady (150 phones, ~31 taps/s) | projector p50 60, p99 118 ms; 1,478 frames/s | two runs: p50 67 and 72, p95 110 and 112, p99 129 and 320, max 251 and 424 ms; about 4,800 frames/s |
| Audience deck burst (150 taps in 2 s) | 150/150, p99 118 ms; 1,510 frames/s | 150/150, p99 114 ms both runs; 11,250 frames/s |
| 12 y-bayleaf writers | p99 40 ms, converged | p99 40 ms, converged |

In the deck's steady phase a few taps are coalesced on either wire (637 of 640
delivered on batches, 595 of 600 and 628 of 636 on legacy frames): two taps by
one phone inside a tick become the later one. Appends were not delayed by
presence in either mode.

**The legacy budget was first a flat cap** (commit `5b720f0`: at most
1,200 / sockets changes per tick). With it the legacy deck measured steady p99
853 ms, max 1,137 ms, and burst p99 356 ms, because its 150 joins and then its
taps queued behind a 7-changes-per-tick limit while the room was far under
budget on average. Production measured 140 ms (steady) and 185 ms (burst) on
2026-11-12, so deployed decks would have noticed. The token bucket removes the
effect: what remains against the old numbers is the tick (up to 100 ms) and, in
this harness, a short tail when all 150 phones join inside half a second.

**Suite stability, before and after.** The first full runs of the suite on this
change failed twice in six, so both commits were run ten times each,
interleaved, from clean `git archive` copies, with the tests instrumented to
print any non-JSON owner response and to keep the wrangler log:

| Commit | Passed | Failed | Every failure |
|---|---|---|---|
| `f8042e6` (before) | 8 of 10 (141 checks) | 2 | phase main, at "participant paths cannot reach owner operations" |
| `5b720f0` (after) | 8 of 10 (152 checks) | 2 | the same step |

All four failures are one event: `wrangler dev` 4.123.0 exits with code 1
(`Error in ProxyController: Error inside ProxyWorker`, cause `Network connection
lost`, after `Uncaught TypeError: Can't read from request stream after response
has been sent`), the next request fails with `fetch failed` / `ECONNRESET`, and
the runner's process-group kill then throws `EPERM`. That is the dev server's
proxy, not the Worker, and it predates this change at the same rate. The same
`Uncaught TypeError` is logged three times in every run of both commits,
normally without harm. One earlier failure, a room create that returned a
non-JSON body in the low-limits phase, did not recur in these 20 runs, so its
body was never captured; `prod.mjs` now prints the status and body if it does.
`run.mjs` now reports the wrangler exit instead of dying on the kill.

Ten more runs on `9969e7f` (the token bucket): 5 passed, 2 failed with the same
wrangler exit, and 3 consecutive runs failed two telemetry checks ("cron exports
to the collector (0 batch, 0 points)", "exported windows are deleted"). Cause:
another program on the same machine (an unrelated `mock_llm.py 8799`) was
listening on port 8799, the port of the suite's collector stand-in, and took the
Worker's POSTs. Reproduced: with that process up the same two checks failed in 2
of 2 runs, and the suite passed as soon as it was gone. `prod.mjs` now checks the
port first and says so.

**Suites:** `npm test` (contract suite, three phases) all passed, 152 checks,
including the new ones: batch frame shape, legacy wire kept, no self echo, the
rate limiter's burst of two, convergence of 12 sockets on both wires after a
storm with departures (25 presence frames in 2.7 s where one per change would be
132), and both budgets under low limits. `node test/browser.mjs` all passed
(Tiptap carets through the provider on batches). `api`: `npm run test:docs` and
`npm run test:rooms` pass.

## Local measurement after review (2026-12-17, the code as merged)

Review of PR #216 changed four things that the tables above predate: the
harness now sends at exactly 5/s (200 ms, it was 210 ms), it numbers every state
and checks that each sampled socket ends on every sender's last one (so loss can
be told from coalescing), after a rate-limit refusal it sends the socket's
current state once more, and the byte budget now covers legacy frames too. Same machine and method.

| Run | Frames/s, per socket | Changes delivered | Gap between refreshes p50 / max | Last state of every sender arrived | `presence_rate` | Closed |
|---|---|---|---|---|---|---|
| Batch, 25 sockets | 227, 9.1 | 94% | 203 / 322 ms | yes, at once | 0 | 0 |
| Batch, 50 | 469, 9.4 | 96% | 205 / 315 ms | yes, 66 ms | 0 | 0 |
| Batch, 100 | 971, 9.7 | 97% | 205 / 310 ms | yes, 88 ms | 0 | 0 |
| Batch, 200 (run 1) | 1,921, 9.6 | 31.5% | 621 / 886 ms | yes, 619 ms | 0 | 0 |
| Legacy, 200 (run 2) | 11,986, 59.9 | 7.8% | 3,304 / 3,502 ms | yes, 3.3 s | 0 | 0 |
| Batch, 200, 900 B states (run 3) | 1,920, 9.6 | 3.9% | 10,419 / 10,503 ms | yes, 10.4 s | 0 | 0 |

No sampled socket ever went without hearing from a sender. Run 4 (batches): 50
appends/s to 200 listeners, 200,000 frames, 0 sockets short, p99 11 ms; audience
deck steady p99 133 ms and burst p99 134 ms, the projector ending on every
phone's last tap in both (one `presence_rate` refusal was returned in the steady
phase; which tap it was and whether that tap was delivered later were not
traced); co-editing converged,
p99 52 ms. Run 5 (the deck on legacy frames): steady p50 80, p99 157, max 359
ms; burst p99 127 ms; the projector ended on every phone's last tap in both.

A legacy storm with 900 B states, which the byte budget now also bounds:
about 8,000 frames/s, each peer refreshed every 10.4 s, every last state
arrived, no socket closed (measured before the harness resend was added).

Contract suite on this code: all phases passed (once the unrelated process had
left port 8799), with new checks for the legacy backlog resync and for a batch
socket staying open through the same churn.

## Production rerun (2026-12-17, Pacific)

Deployed from a clean checkout of `main` at `6a6166b` (PR #216), by an agent under
Adam's delegation. One laptop client, one clock, real network, the operator's key,
synthetic rooms only, every one deleted and confirmed 404 (`rooms_used` 0 after
each run). Raw outputs are kept outside the repository.

**Before deploying.** The live API version (`2212d5e5`, 2026-12-16) had the same
54 plain variables as `main`, the same plugin pin (`eccfe7d`) and the same
recommended model, and `api/` differed from it only by the Rooms guide, so the
API deploy shipped nothing else. The live Rooms Worker was `94f5ba63` (the #184
fix); no D1 migration was pending.

| Step | Time (UTC) | Result |
|---|---|---|
| Rooms Worker | 20:19:15 | version `a6acbaed`; variables, bindings and flags read back as in source, no `DEV_OWNER_TOKEN`, dev shim 404, provider `@1` byte-identical to source once the new version served (one request 5 s after the deploy still got the old one) |
| Smoke | 20:19 to 20:20 | `prod-smoke.mjs` 19/19, three times |
| API | 20:22:01 | version `1e82ddfb`; `/docs/rooms.md` serves the batch guide; plugin pin and recommended model unchanged |

**What connected clients experienced.** Three old-wire sockets in a synthetic
room, opened 23 s before the Worker deploy and sending presence once a second,
were **not** disconnected: none closed in the 133 s they stayed after the deploy,
and each received every one of its peers' changes (298 to 300 frames). So a
Worker deploy did not close open room sockets, contrary to what OPERATIONS.md
said. Not determined: whether that room's object went on running the old code
for as long as its sockets stayed open. If it does, a room that is open across
a deploy keeps the old relay until it empties.

**The five runs** (`prod-fanout.mjs`, limits reported as 200 sockets, 5/s).
What each column can and cannot show: "closed" is reported only by the presence
storm (runs 1 to 3), which lists every socket that closed and how many are still
open; the other phases do not report closes. For the storms and the audience
deck, frames/s counts every frame a socket received, error frames included; for
appends it counts timestamped entry frames only, not acks or errors. Latency and final-state checks in the
storm cover the first 10 sockets as receivers, not all 200. The count of updates
is the schedule (sockets × sends), not a count of attempts: it leaves out the
harness's resends.

| Run | Sockets closed | Frames received per second, per socket | Final state | Latency | `presence_rate` refusal responses |
|---|---|---|---|---|---|
| 1. Batches, 200 sockets at a nominal 5/s | 0, 200 still open | 1,952, 9.8 | all 10 sampled receivers ended with every other sender's final state, 581 ms after the storm; no sampled pair never heard from a sender | age of a delivered state p50 220, p95 389, p99 583, max 681 ms; gap between refreshes p50 615, max 989 ms | 53, against about 10,000 scheduled updates |
| 2. Legacy wire, same storm | 0, 200 still open | 12,518, 62.6 | same check passed, 3.2 s after the storm | gap p50 3,318, max 4,095 ms | 6,308 |
| 3. Batches, 900 B states | 0, 200 still open | 2,167, 10.8 (the 4,188 error frames are about 1.05 of that) | same check passed, 9.9 s after the storm | gap p50 9,597, max 10,552 ms | 4,188 |
| 4. 50 appends/s to 200 listeners | not reported | entry deliveries: 10,000/s in total, 50 per socket | all 200 sockets received all 1,000 entries | p50 91, p95 261, p99 560, max 6,356 ms | none seen |
| 4. Audience deck on batches | not reported | about 1,500 in total | the projector ended on every phone's final tap, steady and burst | projector steady p50 154, p99 346, max 593 ms; burst p99 430 ms | 0 |
| 4. 12 y-bayleaf writers | not reported | | converged (equal text lengths on all 12) | p50 80, p99 280, max 486 ms | |
| 5. Audience deck on legacy frames | not reported | 4,411 steady, 10,690 burst, in total | the projector ended on every phone's final tap, steady and burst | projector steady p50 150, p99 413 ms; burst p99 335 ms | 1 |

**`1013` in the three monitored storms: none.** A room at the published socket
limit and a nominal 5/s per socket stayed up on both wires and with near-1 KiB
states, where on 2026-11-12 every socket was closed within 1.3 to 3 s. Runs 4
and 5 did not monitor closes, so they neither show nor exclude one.

**Billing analytics** (Cloudflare GraphQL, 20:15 to 20:32 UTC, read 3 minutes
after the last run, so possibly incomplete). Worker invocations on `a6acbaed`:
2,186 `success` and 196 `responseStreamDisconnected`, no `scriptThrewException`
(the signal of the November failure). Durable Object invocations for the script:
46,220 `success`, 205 `responseStreamDisconnected`, 1 `clientDisconnected`.
Durable Object periodic figures cannot be filtered by script; these are for the
one namespace in the account that reached 200 connections in the window, taken
to be Rooms: `exceededCpuErrors` 0, `exceededMemoryErrors` 0, 627,250 outbound
WebSocket messages, CPU 16.8 s, active time 124.7 s, 254,466 rows read, 15,492
written. All are sums over the whole window (smoke, watcher and every run), not
per run, and not per object.

**What does not meet the checklist as written.**

1. *Refusals at a nominal 5/s.* Run 1 returned 53 `presence_rate` refusals; the
   checklist asked for none, and local runs had none. What was counted is refusal
   responses, not which states were refused or how many sends were attempted:
   on a refusal the harness sends its *current* state once after `retry_after`,
   and the 200 ms interval keeps replacing that state, so the refused state
   itself may never have been resent. The cause of the refusals and the share
   of attempts refused are **unknown**. The 6,308 and 4,188 of runs 2 and 3 are
   unexplained too; harness load and its own resends may contribute, which this
   run cannot separate. A change missing at a receiver may reflect refusal or
   coalescing; a refused attempt can also be a duplicate of a state that was
   delivered, so the counts alone cannot say which versions went missing.
2. *Latency against 2026-11-12.* The checklist asked for run 4 and 5 p99s within
   the 100 ms tick of the November figures (appends 138, deck 140 steady and
   185 burst, co-editing 148 ms). Measured: 560; 346 to 430; 280. End-to-end
   timings were slower, the 200-socket ramp too (5.7 to 7.3 s against 3.1 s),
   and the **cause is unknown**. Appends, which do not pass through the presence
   relay, were slower as well, which points away from the relay but does not
   clear it. A quiet two-socket room on the new Worker measured, right after, a
   round trip of p50 61 to 88 ms and p99 174 to 236 ms (60 samples each); that
   includes client and Worker time, has no November counterpart (November's 34
   and 50 ms medians were under load), and percentiles do not add, so it does
   not explain the gap. There was no same-day run of the pre-batching Worker.
   `QUALIFICATION.md` calls a miss on run 5 "a regression to fix before leaving
   the deploy in place": whether to leave it is recorded there as an operator
   decision, not as something this comparison settled.
3. *One measurement beyond the five commands:* the quiet two-socket room above
   (60 appends and 60 presence changes at 2/s), run once.

**A local experiment on the rate limiter** (2026-12-17, local workerd, not
production evidence, and not a finding about what happened in run 1). One
sender at exactly 5/s, 30 messages, whose transport stalls once so that the
messages due during the stall arrive together and in order:

| Stall | Refused, limiter as deployed (one interval of slack) | Refused with two intervals of slack |
|---|---|---|
| none | 0 | 0 |
| 150 ms | 1 | 0 |
| 250 to 450 ms | 2 | 1 to 2 |
| 650 ms | 4 | 3 |
| 1,050 ms | 5 | 5 |

At 4/s (the provider's rate) the same setup refused 1, 2 and 4 messages (350,
650, 1,050 ms). These are observed local counts and no more. The setup does not
explain them and supports no general rule: it holds a message until the next
scheduled send, so a "150 ms" stall is in fact a delay of a whole interval, and
the outcome then sits on the limiter's boundary (`due - now` of exactly 200 ms
passes, 201 ms is refused), where a millisecond of timer jitter decides. Arrival
times at the Worker were not recorded. Worked through the limiter's arithmetic,
a single message delayed by 150 ms with the others on time is not refused
(arrivals at 0, 350, 400 and 600 ms all pass). What arrival pattern produces
refusals in practice is for the per-attempt trace below to show.

**Found while writing this up: the kill switch does not stop established
sockets.** `ROOMS_ENABLED` is checked where requests and upgrades enter the
Worker; the room's message handler checks the credential and the room's
lifetime, not the switch, and a deploy was just seen not to close sockets. So
`OPERATIONS.md`'s "participants stop at once" was untrue for anyone already
connected, and with the switch off the owner plane cannot delete or revoke
either. Documented as it is; a switch that really ends established sockets
would be a separate change. Not exercised in production.

**Late review findings on PR #216:** none. CodeRabbit's full re-review of the fix
commits was rate limited and had not run by the merge; no new comment arrived
after it.
