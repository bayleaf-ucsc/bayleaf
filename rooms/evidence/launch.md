# Rooms launch and post-launch qualification

Historical evidence moved from [`QUALIFICATION.md`](../QUALIFICATION.md).
Paths in the original notes are relative to that document.
Rooms store participant content outside the inference API’s zero-data-retention
and zero-operator-access posture.

## Launch evidence (2026-11-11, Pacific)

Opened to campus at launch (DECISIONS.md item 13). Deployed in order, each step
confirmed by Adam:

1. Telemetry collector `bayleaf-telemetry` version `a8d9859f` (policy 5, 30 Rooms
   series, `ROOMS_METRICS_ENABLED` true), then the merged `WRITE_KEYS_JSON` with a
   new `rooms` writer. All 8 writers verified to authenticate afterwards (empty
   body: 400 `invalid_payload`, never 401/503).
2. D1 `bayleaf-rooms` (`6f0017bc-c31f-4fb6-b9f6-6f992d8d8893`, WNAM), migration
   0001, `ROOMS_TELEMETRY_WRITE_SECRET`, Worker `bayleaf-rooms` version `3a399ca6`
   on the custom domain. Smoke: `GET /` plain text without `Set-Cookie`; provider
   `@1` byte-identical, `text/javascript`, CORS open; unknown room 404; dev owner
   shim 404.
3. Sandbox plugin `bayleaf-ucsc/opencode-sandbox` `c13babd` (gated skill).
4. API migration 0023, API version `70e0ea4b` (main's committed code plus Rooms;
   live variables matched source except the new `ROOMS_ENABLED`). Plugin pin
   `c13babd`.

End to end: `rooms/worker/test/prod-smoke.mjs` passed 19/19 with Adam's key
(owner plane via the API, participant HTTP and WebSocket, presence-only scope,
freeze with presence flowing, ndjson and yjs exports, two providers converging),
and left zero rooms (API `rooms_used` 0, D1 count 0). The desktop `bayleaf-rooms`
skill appeared in a live harness catalog right after the API deploy.

Review fixes from PR #164 (check-then-use revalidation, yjs update validation, expired-socket ending,
byte-accurate caps, provider storage and reconnect fixes, manage-scope consent wording) redeployed the
same day: Worker `57bca987`, API `c050152b`; `prod-smoke.mjs` 19/19 again, 0 rooms left. Round 2 (log range parsing, upgrade revalidation, paged export) redeployed
2026-11-12: Worker `5c59d23e`, smoke 19/19.

Telemetry: exported windows read back privately on 2026-11-12 (all six names, closed vocabulary only). Pending: deployed fan-out
measurement; browser proof against production; retirement exercised live.
Note: a client that looked up `bayleaf-rooms.dev` before the domain existed may
cache the negative answer for up to 30 minutes (zone SOA minimum 1800 s).

## Post-launch qualification (2026-11-12, Pacific)

Raw logs in `/tmp/rooms-prod-*.log` on the operator's machine, outside the
repository. Every synthetic room was deleted and confirmed 404.

**Deployed fan-out** (`rooms/worker/test/prod-fanout.mjs`, one laptop client, one
clock, real network; client CPU 2.7 s of 19.5 s wall, so not client-bound):

| Workload | Result |
|---|---|
| Ramp one room to 200 sockets, then one more | 200 ready in 3.1 s; the 201st gets 429 `room_busy` |
| 50 appends/s over the socket, 200 listeners, 20 s | 200,000 frames, 0 dropped, 0 errors; p50 50, p95 128, p99 138 ms |
| Audience deck: 150 presence-only phones + read-only projector, Poisson tap every ~5 s | projector p50 34, p99 140 ms; burst of 150 taps in 2 s: p99 185 ms, 11k frames/s |
| 12 y-bayleaf writers, one keystroke each per 500 ms | p50 54, p99 148 ms; converged |
| **Presence, 200 sockets at 1/s or 5/s** | **FAIL:** every socket closed by the runtime with `1013 Service overloaded` within 1.3–3 s; ~2–10% of frames delivered |
| Presence, 50 senders at 5/s to 200 sockets | sockets survive, but p50 415–700 ms and growing queues |

Diagnosis: a Durable Object sustains roughly 16–20k outbound frames/s, and
per-peer presence frames scale as N² (200 × 5/s demands ~200k/s). Billing
analytics show no `exceededCpuErrors`; the signal is Worker
`scriptThrewException` plus client `1013` closes. Worker `4f3ad454` replaced the
per-broadcast sweep of every socket attachment with a query of stale credentials
by socket tag (DESIGN.md), which is sound (135/135 local, smoke 19/19) but did
not raise the ceiling. Not an accepted limitation: the published limits let an
honest class kill its own room.

Cost (Durable Objects pricing, 2026-10-18; Cloudflare GraphQL analytics):
audience deck about $0.0025 per room-hour; a room saturated at 50 appends/s about
$1.44 per room-hour beyond the monthly row allowance, dominated by ~8 SQLite rows
written per append (worth reducing).

**Browser proof** (`rooms/worker/test/prod-browser.mjs`, the production provider
`@1` swapped in by route): two isolated contexts co-edit, show carets, reload and
catch up (611 ms); a mid-edit freeze locks both editors in 657 ms and queued edits
sync after unfreeze with nothing dropped; a 1.15 MB paste reports `diverged`
(caught client-side, so the server's own rejection was not exercised); the yjs
export rebuilds the text with plain `yjs`; the provider is served with
`Access-Control-Allow-Origin: *` and `max-age=3600`, byte-identical to source.
Two contexts on one machine; the different-networks check is pending.

**Scopes** (`rooms/worker/test/prod-scopes.mjs`, 49/49 twice): `rooms.read`
reads and exports, refused every write; `rooms.manage` creates, updates, issues,
revokes and deletes but is refused limits, list, get and export (it reads only
through links it mints, and it can delete any of the owner's rooms);
`identity.read` refused all nine verbs; Campus Pass 403; revoked grants 401.

**Restore drill** (`rooms/worker/test/restore-drill.mjs`, local, 37/37):
retirement erases Durable Object content and ends sockets; restoring the Rooms D1
alone does not resurrect content but removes the fence, so the retired owner
could create a new room and collect content until reconciliation, and ghost rows
count against quota. The OPERATIONS.md order (disable, replay ledger, verify,
reopen) cleared every case. `retireOwner` works while disabled. Not drilled: API
D1 restored alone; Durable Object point-in-time recovery.

**Exposure readbacks:** `npm run test:docs` passes; `/llms.txt`,
`/docs/rooms.md`, the OpenAPI `Rooms` tag (10 routes), the desktop skill catalog
and `bayleaf.dev/llms.txt` read back live; no Rooms tool in the plugin at the pin
or the shared MCP, none in Chat source; production serves plugin `c13babd`. A
local checkout of the submodule at an older commit would have rolled the hosted
skill back on the next API deploy: check `git submodule status` before deploying.

**Live retirement (armed):** a synthetic account on the `.invalid` domain with no
provider keys or sandbox, two rooms and a watcher socket, backdated 24 months;
the only eligible account. Driver: `rooms/worker/test/prod-retire.mjs`.
