# Rooms design decisions (spike branch, issue #159)

Provisional decisions from the AX playtests in `ax/`. Each cites its evidence.

1. **Family name for humans, separate contracts for agents.** People meet
   "Inboxes and Rooms: places data accumulates while your agent is away".
   Agents read separate docs. Evidence: run 03 (Inboxes framing produced four
   contradictions, with no gain in discovery).
2. **Principle: BayLeaf relays, it does not arbitrate.** No locks, turn-taking or
   ownership of parts of the data. The authority that remains (quotas, credentials,
   redact on non-CRDT rooms, delete) is named in the docs. Any read holder can
   export, so the commons does not depend on the owner. (Adam, 2026-11-11.)
3. **Opaque log by default, opt-in `codec: "yjs"`** with server-side compaction
   and an official provider. Evidence: runs 04a and 04b (about 525 vs 90 lines of
   self-written plumbing). The workload in run 04 needs a CRDT even when the
   agent isn't offered one.
4. **The commons wins over attribution in CRDT rooms.** Yjs rooms carry no `cred`
   on entries and keep no `clientID → cred` sidecar. Authorship is an in-document
   convention, treated as a claim. (Adam, 2026-11-11.) Credentials still gate
   access, and presence still shows `cred`.
5. **Redact is codec-aware.** Allowed on opaque logs of self-contained entries;
   absent in yjs rooms. Evidence: run 04a.
7. **Rooms host live activities, not gradeable records.** Use a room the way you'd
   use a live discussion. Anything graded is submitted elsewhere (Canvas, etc.).
   Authorship inside a room is ephemera for the exercise, so the provider ships
   no attribution helper: a nickname in presence and a `by` field by convention
   are enough. (Adam, 2026-11-11.)
8. **Entry cap is per codec: 64 KiB for JSON, 1 MiB for yjs.** A Yjs update can't be
   split meaningfully, so a large paste needs a large entry. The cap guards against
   abuse; it is not a document-size limit. Evidence: SPIKE.md finding 3.
   (Adam, 2026-11-11.)
9. **The provider never drops an update.** A gap in one client's Yjs updates
   silently stalls all its later edits on every peer. A freeze (409) queues edits
   and reports `read_only`. An edit that can never sync (413, 403) reports
   `diverged`, and the app reloads from the room. Evidence: SPIKE.md finding 4.
   (Adam, 2026-11-11.)
10. **Mechanism, not policy.** Add general mechanisms that many apps compose, not
    features shaped to one brief. Evidence: run 05 asked for a `present` role,
    send-only tickets, `not_before`, rotation and per-credential socket caps.
    Each fits the deck; most are policy. (Adam, 2026-11-11.)
11. **Fixed expiry, owner can extend.** Use never renews a room (as with
    Inboxes): default 30 days, at most 90 days ahead, extended by `PATCH`. The
    Durable Object alarm is the only reaper. (Adam, 2026-11-11.)
12. **Participant host is `bayleaf-rooms.dev`,** chosen for elegance and symmetry
    with `bayleaf-inboxes.dev`, not for technical reasons. The domain is in the
    BayLeaf Cloudflare account. (Adam, 2026-11-11.)
13. **Production rollout:**
    - Open to campus at launch, with no pilot-owner stage. The `ROOMS_ENABLED`
      kill switch stays.
    - Propose a telemetry vocabulary now (for policy review).
    - Agents discover Rooms through skills (desktop and hosted OpenChamber)
      that teach the HTTP API, not through agent tools.
    - Full API docs, app-token scopes, and a dashboard card; no Chat coverage.
    (Adam, 2026-11-11.)
14. **Scopes, not ranked roles.** Every credential reads the log, exports and
    receives presence. Three independent scopes add powers: `presence`, `append`
    and `manage`. `read`, `write` and `manage` remain as shorthands. A freeze
    stops `append` only; presence keeps flowing, because it was never part of the
    record. This is the mechanism behind run 05's wishes. Deferred as policy until
    a second app asks: `not_before`, `rotate`, per-credential socket caps,
    send-only subscriptions. (Adam, 2026-11-11.)
15. **Presence is latest-state, batched per tick, and the old wire stays**
    (issue #165). One frame per change to every peer cost N² frames and got a
    full room shed by the runtime inside the published limits. The room now
    coalesces each connection's latest state and sends one batch per socket per
    100 ms tick, under a room-wide byte budget. Choices and reasons:
    - *Opt in at the ticket (`"presence":"batch"`), legacy frames otherwise.*
      Apps written from the first month's docs are static pages nobody will
      redeploy. A new frame shape under the old type would throw in their
      handlers; a new type would leave them silently stale. Legacy sockets keep
      their wire under a frame budget, so they degrade under a storm instead of
      breaking on deploy, and they can no longer sink the room for others.
    - *The legacy frame budget is a token bucket, not a per-tick cap.* A flat
      cap of changes per tick thinned a 150-phone deck while its joins drained
      (steady p99 853 ms locally, against about 110 ms on batches), though the
      room was far under budget on average. Deployed decks are legacy clients,
      so that would have been a visible regression on deploy. The bucket holds
      half a second of budget: rooms under the rate are never thinned, storms
      still are.
    - *The presence rate limiter holds a second of credit.* Two messages back
      to back was not enough: the trace of 2026-12-17 showed on-time senders
      refused when their messages were handled in bunches,
      far more often in a room saturated with legacy frames (where the bunching
      arises was not determined). The relay's budgets, not the limiter, are
      what protect peers from a burst, so the limiter now tolerates one second
      of it and keeps the 5/s average (DESIGN.md, "Presence relay", Rate). (Lead agent's decision under
      Adam's delegation, 2026-12-17.)
    - *`y-bayleaf` stays `@1`.* The major names the provider's JavaScript
      interface, which did not change. Pages importing `@1` get batches within
      the one-hour cache window, with no edit.
    - *Limits stay at 200 sockets and 5/s.* Lowering them would have made the
      published numbers true by making the service smaller; batching makes them
      true as written. They are env vars if production disagrees.
    - *A byte budget instead of a bigger promise.* 200 peers at 1 KiB is 200 KB
      per frame per socket. Relaying is not arbitrating, but it is also not
      unbounded: the room thins to latest state, round-robin, and says so.
    - *No fan-in subscription yet* (item 14 stands): batching removed its
      evidence. (Agent decision under Adam's delegation, 2026-12-17; local
      evidence only until the production rerun in QUALIFICATION.md.)
6. **Pre-issued credentials (#159 decision 2, option A) suffice** for the class
   workloads tested. Bulk issue and freeze-to-read-only are in; runtime
   issuance is out.

Open: multi-room kits and links (runs 04a and 04b), provider packaging with Yjs
as a peer dependency (run 04b), checkpoint semantics on opaque logs (run 04a).

Candidate workload (Adam, 2026-11-11), not yet playtested: an **audience-cursor
slide deck**. An audience of 30–150 joins from phones via a projected QR code.
Each person taps a spot on the slide to park a cursor ("question here",
"ready"), which works as informal real-time polling. It is presence-only (nothing
needs to be stored) and fan-in shaped (one projector reads, many phones write).
It raises two questions: a presence-only role, since a projected link is
effectively public, and a send-only subscription, so 150 phones don't each
receive 150 cursors.
