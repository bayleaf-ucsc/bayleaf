# Rooms qualification

Status as of **2026-12-17**: deployed and open to campus (Worker `a6acbaed`, API
`1e82ddfb`); launch and post-launch evidence in
[evidence/launch.md](evidence/launch.md). The presence defect of 2026-11-12 (a
room at the published limits was shed by the runtime) **did not reproduce** in
three monitored storms: with batched latest-state presence (issue #165;
DESIGN.md, "Presence relay") a 200-socket room at a nominal 5 presence
messages/s per socket stayed up in production on both wire formats, no socket
closed, and all 10 sampled receivers ended with every other sender's final state
([evidence/presence-batching.md](evidence/presence-batching.md), "Production
rerun"). **Issue #165 stays open. Two items of the checklist below were not met
as written:** run 1 returned 53 `presence_rate` refusals against about 10,000
scheduled updates (the checklist asked for none), and the end-to-end latencies
of runs 4 and 5 were above the November figures by more than the tick.
**Operator decision (the lead agent under Adam's delegation, 2026-12-17): the
batched Worker stays deployed.** It was taken with the latency question open;
the alternative closes every socket of a full room within seconds.
**Since then** ([evidence/presence-settling.md](evidence/presence-settling.md),
isolated deployments, same day): compared with the pre-batching build from the
same client, batching added 54 to 69 ms to the deck's median and its p95 and p99
were no worse, and the November figures did not reproduce on the old build
either; the refusals were on-time senders whose messages were handled in bunches,
multiplied by the test client's resend. The limiter now holds one second of
credit (DESIGN.md, "Presence relay", Rate). **That change is not deployed and
not rerun in production; #165 closes on the rerun under "Limiter rerun" below.**
Unexplained and not a Rooms finding so far: delivery stalls of 3 to 30 s in the
appends phase on every build that day, the old one included. Still pending: the live retirement (it was scheduled for the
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
synthetic rooms the script deletes.

```bash
cd rooms/worker
set -a; . ~/.tokens/bayleaf-api; set +a
node test/prod-fanout.mjs presence                      # run 1: 200 sockets at 5/s, batches
PRES_MODE=legacy node test/prod-fanout.mjs presence     # run 2: the same storm on the first wire format
PRES_MODE=legacy node test/prod-fanout.mjs audience     # run 5: the audience deck as deployed apps run it
```

#165 closes if and only if all of these hold; anything else is recorded and
the issue stays open.

- [ ] First line: `sockets 200/room` and `presence 5/s`.
- [ ] Run 1: no socket closed, `still open 200`; "last state of every sender on
      every sampled socket: yes" with 0 pairs that never heard from a sender;
      `errors` shows no `presence_rate` (replaying the limiter over the three
      traced batch runs of 2026-12-17 predicts none).
- [ ] Run 2: no socket closed, `still open 200`; the same final-state line says
      yes; `presence_rate` refusals at most 10 against about 10,000 scheduled
      updates (the replay over the traced legacy storm predicts 4 in 9,800:
      a saturated legacy room can still handle six of one sender's messages
      together).
- [ ] Run 5: "projector holds every phone's last tap: yes" in both phases; no
      `presence_rate` refusal in either. Latency is recorded, not judged
      against an absolute figure (JOURNEYS.md, `lecture-hall-signals-hold`).
- [ ] The harness's client event-loop lag is reported with each run; a p99
      above 50 ms voids that run as a measurement of the room.
- [ ] Record Worker and API versions and the three outputs in
      `evidence/presence-settling.md`, and update the status line above.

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
