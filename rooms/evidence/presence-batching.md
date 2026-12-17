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

**After, legacy sockets** (no ticket option, the first wire format):

| Sockets | Frames/s | Changes delivered | Gap between refreshes of a peer p50 / max |
|---|---|---|---|
| 25 | 2,878 | 96% | 211 / 228 ms |
| 50 | 11,275 | 95% | 204 / 418 ms |
| 100 | 12,553 | 26% | 827 / 1,035 ms |
| 200 | 15,044 (11,600 over the 13 s the frames actually spanned) | 7.9% | 3,444 / 3,651 ms |

Unchanged for small rooms, capped near the 12,000 frames/s budget above 50
sockets. Before, the same 200-socket storm demanded 187,000 frames/s.

**Workloads that passed on 2026-11-12**, same script, local:

| Workload | Batch sockets | Legacy sockets |
|---|---|---|
| 50 appends/s, 200 listeners, 20 s | 200,000 frames, 0 short, p99 10 ms | 200,000 frames, 0 short, p99 18 ms |
| Audience deck steady (150 phones, ~31 taps/s) | projector p50 57, p99 113 ms; 1,478 frames/s | p50 65, p95 116, p99 853 ms; 5,198 frames/s |
| Audience deck burst (150 taps in 2 s) | 150/150, p99 114 ms; 1,585 frames/s | 150/150, p99 356 ms; 11,250 frames/s |
| 12 y-bayleaf writers | p99 22 ms, converged | p99 30 ms, converged |

The deck's steady phase delivered 622 of 635 taps on batches and 623 of 631 on
legacy frames: two taps by one phone inside a tick coalesce into the later one.
The legacy p99 of 853 ms is the tail of 150 joins draining under the frame
budget as the phase starts. Appends were not delayed by presence in either mode.

**Suites:** `npm test` (contract suite, three phases) all passed, 152 checks,
including the new ones: batch frame shape, legacy wire kept, no self echo, the
rate limiter's burst of two, convergence of 12 sockets on both wires after a
storm with departures (25 presence frames in 2.7 s where one per change would be
132), and both budgets under low limits. `node test/browser.mjs` all passed
(Tiptap carets through the provider on batches). `api`: `npm run test:docs` and
`npm run test:rooms` pass.

## Production rerun

Not run. To fill in after the Worker is deployed, following QUALIFICATION.md:
Worker version, date, the five outputs, billing analytics, and the verdict on
`1013`.
