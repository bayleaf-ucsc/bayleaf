# Rooms qualification

Status as of **2026-11-12**: deployed and open to campus (Worker `4f3ad454`);
evidence under "Launch evidence" and "Post-launch qualification" below. **Known
defect:** presence at the published limits gets a room shed by the runtime (see
the fan-out results); batched presence is the proposed fix, a wire-format change
not yet designed. Still pending: the live retirement (armed, fires at the
2026-11-13 08:17 UTC retention run), the phone-on-another-network and dashboard
checks, and the fresh-session discovery playtests. Contract: [DESIGN.md](DESIGN.md). Deployment and recovery:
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
- [ ] At 50 appends/s and at the presence limit, measure delivery latency
      percentiles to every socket, dropped or delayed frames, and Durable Object
      CPU/duration from billing metrics (observability stays off).
- [x] Repeat with a 30–150 phone presence-only workload shape (audience-cursor
      deck in DECISIONS.md) to price fan-in rooms.
- [x] Record cost per room-hour; adjust limits only by DESIGN.md change.
- [x] Delete every synthetic room and confirm 404.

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
