# BayLeaf Rooms: durable shared state for apps you build

Status: reference contract for the deployed JSON Rooms protocol (issue #159).
The reader-facing [guide](https://api.bayleaf.dev/docs/rooms.md) is maintained
separately in `api/src/routes/docs.ts`; update both when the public contract changes.

A room is a durable log of JSON entries that credentialed participants append
to and read, with live delivery over WebSocket and catch-up over HTTP. It keeps
its state while every browser, sandbox and agent is offline. It never runs your
code, runs inference, or wakes an agent.

**Principle: BayLeaf relays, it does not arbitrate.** The room stores, relays and
stamps who sent what. It does not lock, take turns, assign ownership of parts of
your data, or decide whose edit wins. Design your app so participants converge
without an arbiter. Every participant with read access can export the full
room, so the commons does not depend on the owner. The authority that remains
is named here: owners set quotas, issue and revoke credentials, may redact an
entry, and may delete the room (ending the relay, not participants' exports).

Rooms are one of the BayLeaf places where data accumulates while your agent is
away (see also Inboxes); they are a separate service with their own contract.

## Recognize the need

Several people (or people and agents) need to see each other's contributions,
live or later, and nobody wants to run a server: class activities, shared boards,
multi-user documents, co-editing, polls. The app is static HTML/JS hosted anywhere
(GitHub Pages, a preview, a file). Use a room the way you'd use a live
discussion: for the activity itself. Anything that will be graded or kept as a
record is submitted elsewhere (Canvas, a form, a repo). Authorship inside a room
is ephemeral convention, not evidence. Not for: rosters, grades, official
records, private per-user storage, or server-side validation.

## Two planes

| Plane | Host | Who | Credential |
|---|---|---|---|
| Owner | `https://api.bayleaf.dev/rooms` | Owner's agent or script | Ordinary key or sandbox credential |
| Participant | `https://bayleaf-rooms.dev/{room_id}` | Browsers, scripts, agents | Room credential `rk_...` (CORS open) |

Who can own rooms: authenticated BayLeaf campus owners. In hosted OpenCode
(Sandboxes), calling the owner plane with `curl` and the sandbox credential is the
sanctioned path. Never put an owner key or sandbox credential in an app, page,
repo or link.

## Owner plane

1. `GET /rooms/limits`: quotas and usage. Call it first.
2. `POST /rooms` `{"label":"...","expires_at":"<ISO time>"}` → `{room_id, label, expires_at}`.
   The room ends at `expires_at`: default 30 days, at most 90 days ahead. Use never
   extends it; you do, with `PATCH`. Leave a buffer past your last use for export.
3. `POST /rooms/{id}/credentials` — one credential `{"scopes":["presence","append"],"label":"students"}`
   or many `{"scopes":[...],"labels":["s01","s02",...]}` →
   `{credentials:[{credential_id, scopes, label, secret:"rk_...", link_fragment}]}`.
   Every credential can read the log, export, and receive presence. Scopes add:
   `presence` (send presence), `append` (write to the log), `manage` (redact). Give each link only what its holder needs: a link shown on a
   projector, which a recording or a passer-by can capture, might carry only
   `presence`. Shorthands: `"role":"read"` = no scopes, `"write"` = presence and
   append, `"manage"` = all three. Labels are unique per room and **visible to
   every participant**: use pseudonyms, never real names. Max 100 credentials per
   room. Secrets are shown once. Optional `expires_at` per credential.
4. `GET /rooms`, `GET /rooms/{id}`, `GET /rooms/{id}/credentials`,
   `DELETE /rooms/{id}/credentials/{cid}`.
5. `PATCH /rooms/{id}` `{"label"?, "expires_at"?, "mode"?}`. `expires_at` may move
   either way, up to 90 days ahead. `"mode":"read_only"` freezes the log: appends
   are refused, reads and presence continue (freezing ends the record, not the
   conversation). `"mode":"open"` unfreezes.
6. `GET /rooms/{id}/export` (also available to participants, see below).
7. `DELETE /rooms/{id}`: ends the relay for everyone. Participants keep only what
   they exported or what their clients hold. Warn them first.

## Sharing: capability links

The secret lives in the URL fragment, which browsers never send to the page host:
`https://you.github.io/app/#room=r_7Hk2...&key=rk_9fQ...`. `link_fragment` is
exactly `room=...&key=...`. Page source holds no secrets, so it is safe in a
public repo. Anyone holding a link has its scopes until it expires or is revoked.
A page that holds two links to one room (a projector and a student view, say)
must store them under different keys.

App code should read the fragment, store `{room, key}` in `localStorage` (so
people can return across days), replace the URL with `history.replaceState`, and
offer a visible "forget this room on this device" control.

## Participant plane

All requests: `Authorization: Bearer rk_...`.

- `GET /{room}` → `{scopes, room_label, cred_label, mode, head, expires_at, limits}`.
  `head` is the highest `seq` stored. A missing scope returns 403 `{error:"scope", need}`.
- `POST /{room}/log` (append) body `{"data": <JSON>}`, header `Idempotency-Key: <uuid>`
  (required) → `{seq, ts}`. Durable before the response. Same key on retry
  returns the original result and never duplicates. 409 `read_only` when frozen.
  In yjs rooms, an update that does not apply is 400 `yjs_update_invalid`.
- `GET /{room}/log?after=<seq>&limit=500` → `{entries:[{seq, ts, cred, data}], head}`.
  Page until `entries` is empty.
- `GET /{room}/export` → JSON lines of every retained entry.
- `POST /{room}/tickets` `{"after": <seq>, "presence": "batch"}` → `{url}`: a
  complete `wss://` URL with a single-use 60-second ticket. Never put `rk_` in a
  URL. `presence` is optional and `"batch"` is its only value (see below); another
  value is 400 `presence_option`.
- `POST /{room}/redact` `{"seq": n}` (manage; `n` is an integer; a string of
  plain digits is also taken and echoed back as sent, other strings are 404) → the entry keeps `seq`, `ts`, `cred`;
  `data` becomes `null` with `redacted: true`. Readers see the tombstone.
  Only for self-contained entries: if your entries depend on each other (CRDT
  updates), redacting one corrupts the state for everyone. Use a yjs room for
  co-editing; it has no redact.

### Live WebSocket

The server replays every entry after `after`, then sends `ready`, then streams.
Every accepted append, including your own, arrives as an `entry` frame. A
message is a JSON object with a string `type` (anything else gets `error` 400
`json`); an append's `idem` is a nonempty string, a UUID for instance. A nonzero finite number
is still accepted, for apps written before the type was stated; a boolean,
object or array is refused with 400 `idem_required` (earlier they were coerced
into keys, which could make two different appends look like one retry): use a
string.

```js
const { url } = await (await fetch(`${BASE}/${room}/tickets`, { method: "POST",
  headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ after: lastSeq, presence: "batch" }) })).json();
const ws = new WebSocket(url);
ws.onmessage = (m) => {
  const f = JSON.parse(m.data);
  if (f.type === "entry") apply(f.entry);      // {seq, ts, cred, data, redacted?}; dedupe by seq
  if (f.type === "ready") { live = true; me = f.conn; peers = new Map(f.peers.map((p) => [p.conn, p])); }
  if (f.type === "presence") {                 // a batch: everyone who changed or left since the last one
    for (const p of f.peers ?? [f.peer]) peers.set(p.conn, p); // {conn, cred, state}; f.peer: the older wire
    for (const conn of f.left ?? []) peers.delete(conn);
  }
  if (f.type === "left") peers.delete(f.conn); // the older wire
  if (f.type === "ack") settle(f.idem, f.seq);
  if (f.type === "error" && f.error?.startsWith("presence")) presenceRefused(f);    // no idem: see below
  else if (f.type === "error") retryOrFail(f.idem, f.status, f.retry_after);         // 400, 409 read_only, 413, 429
  if (f.type === "end") onEnd(f.reason);       // revoked | deleted | expired: stop; otherwise reconnect
};
ws.onopen = () => {                           // sending while CONNECTING throws
  ws.send(JSON.stringify({ type: "append", idem: crypto.randomUUID(), data: {} }));  // append scope
  ws.send(JSON.stringify({ type: "presence", state: { nick: "Owl" } }));            // presence scope, not stored
};
```

Presence is ephemeral and never stored. `ready` carries a snapshot of everyone else
(`peers`, including those who have sent no state yet: `state: null`) and your own
`conn`. After that the room sends at most one presence frame per 100 ms tick:
`{"type":"presence","peers":[{conn, cred, state}, ...],"left":[conn, ...]}`, with
every peer that joined or changed and every connection that left since the last
one, both arrays always present, never your own change. A room
used only for presence, with an empty log, is fine: live signals such as cursors,
hands up or "ready" need nothing stored. Each peer's `cred` is stamped by the
server, so an app can trust it where `state` is only a claim: e.g. follow slide
changes only from the credential labelled `projector`. `state` is any JSON up to 1 KiB, at most 5 updates/s per
connection on average (429 `presence_rate` with `retry_after` otherwise): send
the latest state, not every change. The limit is a bucket of 5 messages refilled
at 5/s: when it is full, up to a second's worth may arrive together without
being refused (several of your messages can be handled at once even though you
sent them on time), and a sender faster than 5/s is refused once that credit is
spent. A new socket starts
with the bucket full.

**When presence is refused.** A `presence_rate` error carries no `idem` and the
refused state was dropped, not queued. Stop sending presence, keep only your
newest state, and send it once `retry_after` seconds later, even if the person
has stopped moving: otherwise peers are left on an older state. Do not keep
sending on your usual schedule while you wait: the extra message can cause
another refusal. Sending every 250 ms (the provider's cadence; it does not wait
for `retry_after`, it simply never sends faster than that) leaves credit to
spare; every 200 ms uses the whole rate. `presence_too_large` (413)
is not retried: send less.

**Presence is latest-state, not a stream.** Between batches the room keeps only
each connection's newest state. Anything that must not be missed belongs in the
log. A batch also has a byte budget, shared by the room (512 KiB per tick divided
by its sockets), so keep state small: in a large room what does not fit waits for
a later batch, oldest waiting first, newest state only. With cursor-sized states
(under 100 bytes) every change arrives within a tick up to about 100 sockets; at
200 sockets each peer is refreshed about every 0.6 s when all move at once.
States near 1 KiB take about 2 s per peer at 100 sockets and 10 s at 200. A
state the room accepted waits in its queue until a batch carries it, unless you
replace it first (with a newer state, or by disconnecting: peers then get your
departure instead) or the room ends. For a refused state, see "When presence is
refused" above.

**Older wire.** A ticket minted without `"presence":"batch"` gets the frames every
client used before December 2026: `{"type":"presence","peer":{conn, cred, state}}`
for one change and `{"type":"left","conn"}` for one departure. They still work and
are still latest-state, but each change is its own frame, so the room paces them
under a frame budget (12,000 frames/s, with half a second saved up for bursts).
A room under that rate sees no pacing; a full room in a sustained storm
refreshes each peer about every 3 s with small states, about every 10 s near
1 KiB. If such a room falls too far behind, it sends these
sockets `end` with reason `resync` and closes them: reconnect, as for any `end`
that is not `revoked`, `deleted` or `expired`, and `ready` brings a fresh
snapshot. New code should ask for batches and still handle the older frames, as
the example does: a room that does not know the ticket option (an older
deployment, or a rollback) answers with them.

Reconnect with a new ticket and the highest `seq` applied, using bounded backoff.
An open socket does not keep a room alive.

### Attribution

The server stamps each entry with the label of the credential that wrote it
(`cred`). That is the only server-verified authorship; everything in `data` is a
claim. One credential per person gives per-person attribution.

### State design

Design `data` as events, generate ids client-side, and rebuild by replaying.
When several people may edit the same thing at once (a shared text, an outline),
use a CRDT so edits merge without locks: create a `yjs` room and use BayLeaf's
provider (`rooms-v2-yjs.md`), which compacts the log for you. A JSON log is never
compacted: it grows until the room's size cap, so design events to be small.

## Limits (draft defaults; read `/rooms/limits`)

Entry `data` ≤ 64 KiB serialized (≤ 1 MiB base64 in yjs rooms). Room ≤ 10 MiB retained. 20 rooms per owner. 100
credentials per room. 200 sockets per room. 50 appends/s per room; presence
≤ 1 KiB and ≤ 5/s per connection. 413 or 429 with `Retry-After`.

## Lifecycle

A room lives until `expires_at`, whatever its activity; extend it with `PATCH`
before then. At expiry or deletion sockets get `end`, then requests 404.

## Privacy

Rooms store content outside BayLeaf API's zero-data-retention posture: operators
can technically read them. Use pseudonyms in labels, data and presence; keep
real-name mappings, grades and rosters out; export what matters before teardown.
