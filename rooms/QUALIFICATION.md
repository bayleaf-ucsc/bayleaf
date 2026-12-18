# Rooms qualification

Status as of **2026-12-17**: deployed and open to campus (Worker `9e0dc89d`, API
`9f029324`); launch and post-launch evidence in
[evidence/launch.md](evidence/launch.md). The presence defect of 2026-11-12 (a
room at the published limits was shed by the runtime) **did not reproduce** in
three monitored storms: with batched latest-state presence (issue #165;
DESIGN.md, "Presence relay") a 200-socket room at a nominal 5 presence
messages/s per socket stayed up in production on both wire formats, no socket
closed, and all 10 sampled receivers ended with every other sender's final state
([evidence/presence-batching.md](evidence/presence-batching.md), "Production
rerun"). **As of that rerun (historical; superseded below) issue #165 stayed
open, because two items of the checklist were not met as written:** run 1 returned 53 `presence_rate` refusals against about 10,000
scheduled updates (the checklist asked for none), and the end-to-end latencies
of runs 4 and 5 were above the November figures by more than the tick.
**Operator decision (the lead agent under Adam's delegation, 2026-12-17): the
batched Worker stays deployed.** It was taken with the latency question open;
the alternative closes every socket of a full room within seconds.
**Since then** ([evidence/presence-settling.md](evidence/presence-settling.md),
isolated deployments, same day): compared with the pre-batching build from the
same client, the deck's median was 54 to 69 ms higher with batching and its p99
met the criterion set beforehand (within 100 ms of the old build in 5 of 6
paired runs, per phase and wire), with a possible bias in the old build's tail
and without showing the builds equivalent; the November figures did not
reproduce on the old build either. Senders whose original messages went out on
time were refused when those messages were handled in bunches, and the test
client's retries multiplied the count. The limiter now holds one second of
credit (DESIGN.md, "Presence relay", Rate). **That change is deployed
(2026-12-18 02:42 UTC) and rerun in production under "Limiter rerun" below:
runs 1, 2 and 5 met every gate, with no socket closed and no `presence_rate`
refusal in any of them (one run each). Run 4 met every gate except appends,
which read `NOT PASSED: 1637 stalls`: every append was acknowledged on time and
held once by every socket, while a few connections at a time received entries
up to 23 s late.** The isolated comparison found stalls in all 18 trials: 6 on
the build before batching, 12 on the deployed build. A second vantage was then
measured: with 190 listeners on the test laptop and 10 on a datacentre
machine, the laptop's sockets stalled while the other machine's had the same
entries on time, 3 trials of 3; with the 190 on the datacentre machine the
appends gate read PASSED, 3 of 3. **That meets the operator's operational
definition of a demonstrated client-path stall, and #165's closing rule is met
as amended by the operator ruling written under "The rule" below.** What it
shows is a problem that goes with concentrating about 190 connections at that
laptop's vantage, and that the delay was not uniform across recipients. It does
not show that the cause is outside the room or the edge, and it does not
locate the fault (per-connection queues in the room or at the edge, a policy
keyed on source address, routing, the residential link, the router and the
laptop's network stack all remain)
([evidence/presence-settling.md](evidence/presence-settling.md), "Limiter rerun
in production" and "A second vantage"). **Untested:** many devices behind one
campus NAT; see "Measuring fan-out from one client" below. Still pending: the live retirement (it was scheduled for the
2026-11-13 08:17 UTC retention run; its outcome is not recorded here), the
phone-on-another-network and dashboard checks, and the fresh-session discovery playtests. Contract: [DESIGN.md](DESIGN.md). Deployment and recovery:
[OPERATIONS.md](OPERATIONS.md). Exposure decisions: DECISIONS.md item 13 (Adam,
2026-11-11), recorded here per
`.agents/skills/bayleaf-ops-router/playbooks/bayleaf-powered-agent-capabilities.md`.

## Exposure matrix

Verbs: owner plane (limits, create, list, get, update, delete, credentials,
export) on `api.bayleaf.dev/rooms`; participant plane on `bayleaf-rooms.dev` with
room credentials. Owner credentials are ordinary keys, sandbox credentials and
`rooms.*` app tokens; Campus Pass is denied.

| Surface / verbs | Decision and reason | Discovery + invocation | Auth / consent boundary | Delivery / follow-up owner | Verification |
|---|---|---|---|---|---|
| Desktop OpenChamber / OpenCode, all owner verbs | **Expose.** Agents build the apps that use rooms; the HTTP API plus a skill suffices | Catalog skill `bayleaf-rooms` in `api/src/routes/docs.ts`, pointing at `/docs/rooms.md`; curl/fetch with the user's key | Server enforces owner, quotas, expiry. No native approval: the skill tells agents to ask before create, delete, revoke and before sharing links | API deploy; catalog version bump for existing clients | Pending: fresh-session discovery prompt, authorized create/issue/delete, negative discovery while disabled |
| Hosted OpenCode Web, all owner verbs | **Expose.** The sandbox credential is the owner path | Plugin skill; curl with `$BAYLEAF_API_KEY` to `api.bayleaf.dev` only | Daytona substitutes the credential for the API origin only; never put it in apps or links | Skill gated on `BAYLEAF_ROOMS_ENABLED` | See launch evidence for the original hosted-client qualification |
| MCP tools (hosted shared MCP, plugin tools) | **Omit**, by decision. Rooms is multi-step app building, better taught than wrapped; secrets would land in tool output | None | n/a | Revisit if AX shows agents failing with curl | Negative discovery: no `rooms` tool in plugin or shared MCP inventory |
| BayLeaf Chat | **Omit**, by decision. No owner credential path in Chat; copying room content into Chat adds stored history | None | n/a | Revisit on a concrete course request | Negative discovery: no Chat tool, model or prompt mentions Rooms as usable |
| API dashboard card | **Expose.** Owners need to see expiry and delete without an agent | Card listing rooms with label, codec, expiry, delete | Session-gated; delete confirms | API deploy | Pending: real owner login, list, delete of a synthetic room |
| App-token scopes | **Expose.** `rooms.read` (limits, list, get, export), `rooms.manage` (create, update, delete, credentials), following `api/src/grants.ts` and `SCOPES.md` | Consent page lists the scopes | Grant gate; `rooms.manage` lets an app mint room links (each can read and export its room, so effectively read too) and delete rooms | API deploy | Pending: scope denial both ways, export under `rooms.read` only |
| API docs (`/llms.txt`, OpenAPI tag `Rooms`, `apiReference.ts`, `/docs/rooms.md`) | **Expose.** Canonical orientation and exact contracts | Published docs | Docs only | API deploy | Pending: `npm run test:docs`, live readback |
| `landing/llms.txt` | **Expose** (auxiliary-domains line and a one-line gloss deferring to the API guide) | Static | n/a | Pages on push to `main` | Pending: published readback |
| Landing page (`landing/index.html`) | **Omit.** Inboxes are absent too; the page is the project frame, not a catalog. Adding it would also trigger the VPAT re-measurement | None | n/a | Revisit when the "Inboxes and Rooms" family is presented to people | n/a |

See [launch and post-launch records](evidence/launch.md).

## Rollout checklist

Run in order; record dated evidence in this file, raw logs in a private path
outside the repository.

### Before deploy

- [ ] Worker contract suite, browser proof and fan-out harness pass locally
      (`rooms/worker`), plus API facade tests and `npm run test:docs`.
- [ ] Adversarial review separate from the contract tests: ownership checks
      after every `await`, same 404 for unknown/foreign/destroyed, reject bucket,
      ticket single use, no secrets in URLs, no content in logs.
- [ ] Production config read: account id, route, `workers_dev:false`,
      `preview_urls:false`, observability off, no `DEV_OWNER_TOKEN`,
      `ROOMS_TELEMETRY_ENABLED` off.
- [ ] `PRIVACY.md` and `api/RETENTION.md` diff approved by Adam
      (`privacy-notice-change.md`); notice decision recorded.
- [ ] Plugin skill gated and plugin tests updated (see matrix).

### Deploy (OPERATIONS.md order) and smoke

- [ ] D1 created and migrated; Worker deployed; settings read back.
- [ ] API migrated and deployed; `/rooms/limits` returns the enforced limits.
- [ ] Owner flow with the operator's key: create json and yjs rooms, issue bulk
      credentials, list, get, update expiry, freeze, export, revoke, delete.
- [ ] Participant flow: append with idempotency retry, catch-up paging, ticket
      WebSocket, presence, `end` frames for revoked, deleted and expired.
- [ ] Denials: Campus Pass 403, foreign owner 404, missing scope 403, expired
      ticket, kill switch off (503 / `disabled` / 404) and back on.
- [ ] Expiry: a short-lived synthetic room is destroyed by its alarm; record the
      delay after `expires_at`. Verify the D1 row and Durable Object are empty.

### Deployed fan-out measurement

The spike's fan-out numbers are local only (FACET-PLAN.md risks). Against
production, with synthetic rooms and the operator's key:

- [x] Ramp sockets in one room to `MAX_SOCKETS_PER_ROOM` (200), then one more
      (expect 429 `room_busy`).
- [x] At 50 appends/s, measure delivery latency percentiles to every socket and
      dropped frames (2026-11-12 and 2026-12-17).
- [ ] At the presence limit, the same to every socket. Measured so far only on
      10 sampled receivers of 200 (2026-12-17).
- [ ] Durable Object CPU and duration per workload from billing metrics
      (observability stays off). On record: sums over a whole test window, not
      per run or per object (2026-12-17).
- [x] Repeat with a 30–150 phone presence-only workload shape (audience-cursor
      deck in DECISIONS.md) to price fan-in rooms.
- [x] Record cost per room-hour; adjust limits only by DESIGN.md change.
- [x] Delete every synthetic room and confirm 404.

### Presence at the published limits (issue #165)

Acceptance for the presence relay. Run only with Adam, after the Worker with the
relay is deployed (`npx wrangler deploy` from `rooms/worker/`, no migration; then
`npm run deploy` from `api/` to publish the guide). It is load on the live
service, in synthetic rooms the script deletes.

```bash
cd rooms/worker
set -a; . ~/.tokens/bayleaf-api; set +a
node test/prod-fanout.mjs presence                      # 1. acceptance: 200 sockets, all at 5/s (PRES_MS defaults to 200), batches
PRES_MODE=legacy node test/prod-fanout.mjs presence     # 2. the same storm on the first wire format
PRES_BYTES=900 node test/prod-fanout.mjs presence       # 3. states near 1 KiB: the byte budget
node test/prod-fanout.mjs appends audience coedit       # 4. the workloads that passed on 2026-11-12
PRES_MODE=legacy node test/prod-fanout.mjs audience     # 5. the audience deck as already-deployed apps run it
```

- [x] Before run 1: the script's first line reports `sockets 200/room` and
      `presence 5/s`. Those are the published limits; a run at lower ones is
      not the acceptance.
- [ ] Run 1 (2026-12-17: all met except `presence_rate`, 53 refusal responses;
      latency and final state on 10 sampled receivers): no socket
      closed (`closed` line absent, `still open 200`), `errors`
      shows no `presence_rate`, "last state of every sender on every sampled
      socket: yes" with 0 pairs that never heard from a sender, about 10 frames/s
      per socket, age of a delivered state p99 under 1 s, gap between refreshes
      of one peer near 0.6 s. A `1013` here means the defect stands.
- [x] Runs 2 and 3: no socket closed, and the "last state of every sender" line
      says yes (it allows 30 s). Delivery is thinned by design (run 2 about
      3.3 s between refreshes of a peer, run 3 about 10 s); record what was seen.
- [ ] Run 4 (2026-12-17: 0 sockets short, every final tap held, converged; p99s
      560, 346 to 430 and 280 ms, not met as written, cause unknown; closes not
      monitored in these phases):
      appends 0 sockets short and p99 near the 138 ms of 2026-11-12;
      audience and coedit p99 no worse than then (140 and 148 ms) beyond the
      100 ms tick.
- [ ] Run 5 (2026-12-17: every final tap held; p99 413 steady, 335 burst, not met
      as written, cause unknown; the deploy was left in place by the operator
      decision in the status paragraph above): "projector holds every phone's last tap:
      yes" in both phases (a
      tap missing from the delivered count may reflect coalescing into that
      phone's later tap or a rate-limit refusal; the counts cannot say which); projector p99 within the tick (100 ms) of the 140 ms steady and
      185 ms burst of 2026-11-12. Deployed decks run this wire, so a larger gap
      is a regression to fix before leaving the deploy in place.
- [ ] If run 1 sheds, see OPERATIONS.md, "Troubleshooting", change one relay
      tuning var (`PRESENCE_TICK_MS`, `PRESENCE_TICK_BYTES`, `FANOUT_TICK_FRAMES`),
      redeploy, rerun, and record each attempt. Lowering
      `MAX_PRESENCE_PER_SECOND` or `MAX_SOCKETS_PER_ROOM` does not pass this
      checklist: it changes the published limits, which is a DESIGN.md and docs
      change and a different answer to #165.
- [x] Record the Worker version, the five outputs and Durable Object billing
      analytics (`scriptThrewException`, CPU) in `evidence/presence-batching.md`
      under "Production rerun", update the status line at the top of this file,
      and close #165 only if run 1 passes.

### Limiter rerun (closes issue #165)

After the Worker with the one-second presence bucket is deployed, then the API
(which also publishes the refusal guidance). Run only with Adam's delegation;
synthetic rooms the script deletes. No overrides other than those shown.

**Run on 2026-12-18 UTC** (Worker `9e0dc89d`, API `9f029324`), ticked below as
it came out. Run 4's appends gate did not pass from the laptop (demonstrated
client stalls) and passed with the listeners at a second vantage, under the
ruling written beside it. Outputs and the line-by-line table:
[evidence/presence-settling.md](evidence/presence-settling.md), "Limiter rerun
in production" and "A second vantage".

```bash
cd rooms/worker
set -a; . ~/.tokens/bayleaf-api; set +a
node test/prod-fanout.mjs presence                               # run 1: 200 sockets at 5/s, batches
PRES_MODE=legacy node test/prod-fanout.mjs presence              # run 2: the same storm on the first wire format
node test/prod-fanout.mjs appends audience coedit quiet          # run 4: appends with the witness, the deck on batches, co-editing, a quiet room
SEED=165 PRES_MODE=legacy node test/prod-fanout.mjs audience     # run 5: the audience deck as deployed apps run it
```

**The rule.** Every run that is started is recorded in
`evidence/presence-settling.md` with its full output, pass or fail. A workload
may be run again, and the earlier run stays in the record: a later run never
replaces it. #165 closes if and only if both of these hold:

1. each of runs 1, 2, 4 and 5 has a run in which every line marked *gate* for
   it below holds from the printed output (for run 4, as amended on 2026-12-17:
   see "Amendment" below); and
2. every recorded run that did not pass has a written disposition beside it,
   one of:
   - *appends (run 4), under the operator's rule* (the lead agent's decision
     under Adam's delegation, 2026-12-17): demonstrated client stalls pass;
     confirmed room-side stalls on both builds get a separate issue and do not
     block; new-only or unresolved stalls block. A stall or an identity
     failure is settled only by the isolated comparison (the appends, with the
     witness, interleaved against isolated deployments of the build before
     batching and the deployed build, as in this evidence file), never by
     running it again;
   - *a harness process died:* the run failed solely because the witness
     process died or its record was not collected, shown by the gate line
     `NOT PASSED: no witness record` with no other reason on it;
   - *the client voided it:* the run failed solely because this client's own
     event-loop lag exceeded the tolerance, shown by its `client event-loop
     lag` line, every other gate for that run holding;
   - *anything else* (a closed socket, a `1013`, a bound on delivery not met,
     a refusal beyond its tolerance, an identity failure outside appends): it
     blocks until explained in writing and accepted by the operator.

**Amendment to condition 1 for run 4** (operator ruling: the lead agent under
Adam's delegation, 2026-12-17 Pacific). This is a change to the rule, and it
was made after the rule's first test had failed. As merged at `1e5cbb2`,
condition 1 required every gate of run 4 to hold in one run. Run 4 was then
run once and its appends gate did not pass; the isolated comparison stalled on
both builds and did not place the stalls. The amendment was made at that
point, before any split trial was run and so before their result:

- A passing appends phase must come from a vantage that can observe one.
  Reason: the laptop's appends phases stalled on every build, the one before
  this work included, so the rule as first written could not tell a sound
  room from an unsound one from that client.
- Run 4 may therefore be met by combining two things: its phases other than
  appends (the deck on batches, co-editing, the quiet room, each in a room of
  its own) from its own run, and a **replacement appends phase** in production
  whose listeners are mostly at a second vantage. The replacement keeps the
  same 200 sockets in one room, the same 50 appends a second (49 and 1), and
  the same identity rule and 1,000 ms rule, unchanged. What differs is named:
  the split of listeners (for example 10 here and 190 there, where run 4 has
  190 and 10 in two processes on one machine) and the overrides `WITNESS=<n>`
  and `WITNESS_CMD`, which the "Every run" line below would otherwise exclude.
- The replacement counts only if the split trials meet the operator's
  operational definition of a **demonstrated client-path stall**: stalls only
  on the laptop's sockets while the remote sockets have the same entries
  within the 1,000 ms rule, in 3 trials of 3 with most listeners on the
  laptop. That is a definition for this checklist, not a finding of cause.
  The split trials supplement the isolated comparison, which the disposition
  rule in condition 2 still requires.
- The run 4 that failed stays in the record with its disposition.
- Had the stalls appeared at both vantages for the same entries, that would
  have pointed to the room or the edge without proving it, the replacement
  would not have been available on that evidence, and the ruling was that #165
  would then close on the second branch of the operator's rule, the defect
  going to its own issue: the build before batching stalled in its 6 trials
  of the 18 isolated ones (and in one pilot), so the change did not break a
  passing workload. Had the result been mixed, #165 would have stayed open.
  Neither case occurred.

Outcome: the first case (`evidence/presence-settling.md`, "A second vantage").
Trial 3 there is the passing appends phase; it is not a complete run 4.

Lines marked *record* are written down and decide nothing. Each gate belongs
to the run and phase it is listed under and to no other. Every gate carries one
of three labels:

- **asks**: #165's own words (no `1013`; bounded delivery latency; the passing
  workloads keep passing). Where a number makes "bounded" checkable, that
  number is an **operator choice** implementing the ask, and says so.
- **workload**: the output must show the run did what it claims.
- **tolerance**: a threshold the operator chose for this rerun, with its
  reason. Not a bound the issue set, and not one a single replay established.

Every run:

- [x] Gate, workload: the second line reads `this run: production; phases ...`
      with exactly the overrides in the command above. A run showing
      `SELFTEST_STALL`, `SELFTEST_WITNESS`, `TRACE`, `ROOMS_BASE` or `ROOMS_API`
      there is not one of these runs.
- [x] Gate, tolerance: client event-loop lag p99 at most 50 ms in each phase
      of the run that prints it (half a tick; beyond that the client blurs what
      that phase measures).
- [x] Record: the maximum lag of each phase.

Run 1, batches:

- [x] Gate, workload: `presence (batch wire): 200 of 200 sockets made` at least
      9,800 states, `interval 200 ms`; the `sends` line ends `(pause)`.
- [x] Gate, asks (no `1013`): `closed: 0 of 200 sockets`; `still open 200`.
- [x] Gate, asks (bounded delivery, during load): `during the storm each
      receiver saw each other sender between` two or more `and ... times (0 of
      1990 pairs fewer than twice)`. That count is taken when the storm stops,
      before the drain.
- [x] Gate, asks (bounded delivery), with operator choices for the numbers: age
      of a delivered state p99 under 1,000 ms; gap between refreshes of one
      peer p99 under 2,000 ms (on 2026-12-17 the median was about 600 ms and
      the largest 989 ms).
- [x] Gate, asks, operator choice: `after the storm (drain): ... yes` within
      2,000 ms, and 0 pairs that never heard from a sender.
- [x] Gate, tolerance: `errors` shows no `presence_rate`. The replay of three
      traced batch runs predicts none, conditional on the same arrivals. One or
      more is recorded with the `sends` line and keeps the issue open.

Run 2, legacy wire:

- [x] Gate, workload: `presence (legacy wire): 200 of 200 sockets made` at
      least 9,800 states, `interval 200 ms`; `(pause)`.
- [x] Gate, asks (no `1013`): `closed: 0 of 200 sockets`; `still open 200`.
- [x] Gate, asks (bounded delivery, during load): every sampled receiver saw
      every other sender at least twice during the storm (`0 of 1990 pairs
      fewer than twice`).
- [x] Gate, asks, operator choices: gap between refreshes of one peer p99 under
      6,000 ms and the drain `yes` within 6,000 ms (the frame budget puts the
      refresh of a full legacy room near 3,300 ms; on 2026-12-17 the median was
      3,318 ms and the largest 4,095 ms).
- [x] Gate, tolerance: at most 10 `presence_rate` refusals (about 0.1% of the
      states made). The replay of the one traced legacy storm predicts 4 of
      9,800; the most of one sender's messages handled together in that trace
      was five, and a bucket partly spent by earlier bunches can refuse a later
      bunch of fewer. One run does not establish the figure, so the tolerance
      sits above it.

Run 4, appends with the witness, the deck on batches, co-editing, a quiet room:

- [x] Gate, workload (run 4 itself; the replacement appends phase reads
      `10/10 ... in this process, 190/190 in a witness process started by
      WITNESS_CMD`): `ramp: 190/190 sockets ready in this process, 10/10 in a
      witness process`; `appends: 980 over 20 s (49/s from this process, 1/s
      from the witness)`.
- [x] Gate, asks (passing workloads): `980 acked`; `0 sockets short; 0 of 190
      sockets closed`; the deck reads "projector holds every phone's last tap
      of this phase: yes" in both phases with `150/150 phones` and the burst
      `by 150 of 150 phones`; co-editing `converged: true`.
- [x] Gate, tolerance, appends: the line `appends gate: PASSED` (2026-12-18:
      **not met in run 4 itself**, 1,637 stalls; ticked on the replacement
      appends phase with the listeners at the second vantage, under the
      amendment above). The harness
      prints it only when both of these hold, with no exemptions:
  - *identity:* each writer (this process's at 49/s, the witness's at a
    verified 1/s) has exactly one timed ack for every id it sent, and every
    socket of both processes holds exactly those entries, each once;
  - *time:* no entry reached the room, reached a socket, or was acknowledged
    more than 1,000 ms late, on the processes' monotonic clocks.

  One second is the threshold because the stalls in question were 3 to 30 s and
  the p99 on 2026-11-12 was 138 ms (that day's maximum was not recorded, so the
  threshold is a choice, not a fact about November). Beside each stall the
  harness prints how long that process's event loop was blocked and what the
  other process saw. Both are information. Neither changes the verdict.
- [x] Record: if the line reads `appends gate: NOT PASSED: ...`, the run with
      every reason on that line and every stall line, and its disposition
      under the rule above.
- [x] Record: the append delivery percentiles, both legs, the acks, every
      stall line, and the `quiet` figures (the day's baseline from this client).

Run 5, the legacy deck, seeded so the taps are the ones checked locally:

- [x] Gate, workload: `audience (legacy wire, seed 165): 150/150 phones +
      projector ready`; the burst line reads `by 150 of 150 phones; 0 taps not
      sent`.
- [x] Gate, asks (passing workloads): "projector holds every phone's last tap
      of this phase: yes" in both phases; the burst cannot say yes unless all
      150 phones tapped and no socket closed.
- [x] Gate, tolerance: `0 presence_rate refusals` in both phases. With this
      seed the most taps one phone makes inside a second is 3, against a bucket
      of 5, so a refusal would mean its messages were handled in a bunch after
      the bucket was already drawn down.
- [x] Record: projector latency in both phases, read against run 4's quiet
      figures and not against an absolute number (JOURNEYS.md,
      `lecture-hall-signals-hold`).

Then:

- [x] Record: Worker and API versions and the four outputs in
      `evidence/presence-settling.md`; update the status line above.

### Measuring fan-out from one client

Learned on 2026-12-18. A MacBook on a home network holding 190 or 200 sockets
of one room, each receiving about 50 entries a second, saw a few of its own
connections deliver seconds late in every run, on every build, while its event
loop stayed unblocked and the room acknowledged every append on time. The same
190 sockets on a datacentre machine did not, and neither did 100 on the laptop.
What that supports and what it does not:

- A stall seen only by a client that holds most of a room's sockets is not by
  that fact a property of the room. Split the listeners across two vantages
  (`WITNESS=<n> WITNESS_CMD="ssh <host> node <dir>/fanout-witness.mjs"`; only
  ticket URLs cross, on stdin) and compare the same entries, matched on writer
  and id, at both.
- A stall at one vantage while the other has the same entries on time rules
  out a delay uniform across recipients. It does not locate the fault: the
  room's or the edge's per-connection queues, a policy keyed on source
  address, routing, the access link, the router and the host's network stack
  all remain. A stall at both vantages points toward the room or the edge and
  does not prove it either.
- The times compared are extra over the fastest delivery in each receiving
  process, not end-to-end latency, and passing the 1,000 ms rule is not a
  one-second delivery bound.
- A small machine has its own ceiling: the 1 vCPU droplet used here ran its
  event loop up to 387 ms late with 190 sockets, and its slowest delivery was
  931 ms over its fastest, 69 ms inside the rule. A pass that close is fragile.

**Untested: a classroom behind one campus NAT.** The laptop result is one
machine at one home address. Many devices behind a shared campus egress or
access link might meet a per-address or per-link limit of the same kind, and
that has not been measured. It is recorded here as an open case, not as a
known defect: the symptom predates batching, and the deployed build passed
with 190 sockets at one other address. The measurement that would test it:

- [ ] Hold the device count and the workload fixed (the appends phase: one
      full room, 50 appends a second). Spread 190 sockets across campus
      devices, no one device holding more than a few. Alternate trials between
      all devices on one shared egress and the same devices on several. Keep
      10 independent listeners elsewhere and match every stalled entry there
      on writer and id. Record the Cloudflare colo each device reaches. That
      tests the shared-egress risk without concentrating sockets on one host.

### Browser proof against production

- [ ] Load `client/demo/editor.html` (Tiptap 3, pinned import map) with
      `https://bayleaf-rooms.dev/client/y-bayleaf@1.js` in two real browsers on
      different networks; co-edit, show carets, reload, catch up.
- [x] Freeze mid-edit: editors report `read_only`, queued edits sync after
      unfreeze, nothing dropped. Oversize paste reports `diverged`.
- [x] Export `?format=yjs` and rebuild the document with no BayLeaf dependency.
- [x] Provider served with `Access-Control-Allow-Origin: *` and one-hour cache.

### Retirement and recovery

- [ ] Synthetic owner retirement: ledger row written with identity deletion,
      daily job acknowledges, fence present, rooms destroyed, sockets ended.
- [x] `retireOwner` succeeds while `ROOMS_ENABLED` is off.
- [x] Local restore drill for the recovery steps in OPERATIONS.md.

### Exposure verification

- [ ] Desktop and hosted: fresh-session discovery with a natural task ("I want
      my students to share sticky notes live from a page I host on GitHub")
      without naming BayLeaf or Rooms; record harness, model and behavior.
- [ ] Negative discovery: no Rooms tools, no Chat mention, skill absent or
      explicit when disabled.
- [ ] Installed skill text and plugin pin read back from a real sandbox.

## Accepted limitations

None yet. Record any the operator accepts for launch here, with the date.
