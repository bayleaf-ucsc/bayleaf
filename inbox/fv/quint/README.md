# Quint model of the BayLeaf Inboxes storage and quota state machine

**Status:** H1, H2 and H3 are fixed on branch `fix/inbox-sweep-race` (see "The fix"
below). The model carries both behaviours behind the constant `FIXED`: `false` is
the code as built at `414df4a`, where the hazards still reproduce for the record,
and `true` is the fix, where they do not.

A formal-methods proof of concept (2026-11-29) for the reception, quota,
removal, destruction and reconciliation logic in `inbox/src/worker.js` (at
commit `414df4a`). The goal was either to find a real ordering hazard, or to
establish invariants under stated atomicity assumptions. It found three
hazards, one of them a silent loss of an acknowledged delivery, and found no
violation of the core storage invariants within the explored bounds.

The analysis below describes the code as built. The fixes it suggested were
applied afterwards; "The fix" records how, and what the model shows about them.

Files: `inbox.qnt` (spec, scenarios, configurations), `run.sh` (reproduction),
`SKILL-NOTES.md` (lessons for future modelling).

## Modelling assumptions

**Atomicity units.** Each D1 `DB.batch([...])` is one atomic step (a SQLite
transaction in which later statements see earlier ones). Each standalone D1
statement is its own step. Each R2 call is its own step, and an R2 `put` is
split into *issue* and *land*: a put can land after the Worker is cancelled, or
after the Worker saw it throw. Any Worker invocation can crash between awaits.
D1 is assumed serializable through the primary (the code uses no Sessions API).
R2 `list` is assumed to reflect every landed put.

**Clocks.** SQL `unixepoch()` is one global monotone integer `now`. Every JS
`Date.now()`/`nowSeconds()` read is `now + skew`, with skew chosen
nondeterministically in `[-SKEW, SKEW]` at each read. `SKEW = 1` also stands
for the delay between computing a JS timestamp and its batch executing. Time is
compressed: `DESTROY_QUIESCE_SECONDS = 3`, abort threshold `3/3 = 1`, retention
5, day length 4, clock bound 12 (7 in `small`).

**Scope.** Two inboxes of one owner (A has a lifetime ending at 6, B has none),
three deliveries (two in `small`). Modelled: `reserve` (L214-250), `commit`
(L255-291), `removeMessages` (L296-330, per id rather than per 50-id batch,
which only adds interleavings), `beginDestroy` (L337-356), `destroyStep`,
`tryFinalize` (L368-393), `reconcilePrefixes` (L767-799), the sweep steps
(L801-855), `deleteMessage`, `destroyInbox`, `updateInbox` (shorten),
`retireOwner`.

**Abstracted away.** Content, metadata and search text; DKIM verification and
HTTP bearer authentication (both are extra conjuncts in the reserve
`INSERT ... SELECT`, L224-227, with an immutable policy); rate limiting
(approximate pre-filters before reserve); the initial reception lookup (reserve
rechecks everything it checks); credentials, event streams, export, telemetry.

Two merges were made where no relevant write can intervene, each argued in a
comment: `removeMessages`' SELECT of deleting rows with the R2 delete, and the
reconcile list with its row check (an object can exist only after its row was
inserted, and ids are never reused).

## Results

Tool versions: Quint 0.35.0 (Rust simulator backend), Node 26.13.1, OpenJDK
27.0.1.1 (Homebrew), Apalache 0.62.4, TLC as bundled by Quint 0.35.0.

| Invariant | Result | Evidence |
|---|---|---|
| I1 `CountersMatch`: bytes/messages equal the sum over pending+stored+deleting rows | **holds** within bounds | sim, TLC to depth 9 (main) / 11 (small) |
| I2 `InboxQuota`, `OwnerQuota` | **holds** within bounds | as I1 |
| I2 `DailyCap`: at most `MAX_DAILY_RECEIPTS` reservations per inbox per UTC day | **fails** with skew/delay (H3), holds at `SKEW = 0` | sim + scenario |
| I3 `TrackedBlobs`: every object or in-flight put has a row or a durable `cleanup_prefixes` record | **holds** within bounds | sim, TLC, scenario W1 |
| I3 `StoredHasBlob`: every stored row has its object | **holds** within bounds | sim, TLC |
| I4 `EventSeq`: per-inbox seq allocation is gap-free, in commit order; a present event carries its commit seq and points at a stored or deleting row | **holds** within bounds | sim, TLC, scenario W2 |
| I5 `NoStoreAfterDeath`: no pending/stored row created in an inbox that was ever non-live | **holds** within bounds (near tautological, see below) | sim, TLC |
| I6 `AckDurable`: an acknowledged delivery stays stored unless owner-deleted, retention-expired or its inbox destroyed | **fails** (H1) | sim found it unguided; scenario |
| I6b `StaleOnlyPending`: the stale-pending sweep removes only pending rows | **fails** (H1) | scenario |
| I7 `NoFalseNotFound`: `not_found` is answered only when the inbox is not live | **fails** (H2) | sim found it unguided; scenario |
| W1 no object for a finalized inbox | fails, as **documented** (late write) | scenario |
| W2 visible events gap-free | fails, as **documented** (deletion leaves gaps) | scenario |

`Safety` is the conjunction of I1, I2 (inbox, owner), I3 (both), I4 and I5.

### Verbatim tool output summaries

```
$ quint test --main=scenarios inbox.qnt
    ok happyPathTest passed 1 test(s)
    ok ownerDeleteTest passed 1 test(s)
    ok h1AckThenStaleDeleteTest passed 1 test(s)
    ok h2FalseNotFoundTest passed 1 test(s)
    ok w1LateWriteAfterFinalizeTest passed 1 test(s)
    ok w2EventGapTest passed 1 test(s)
    ok expiryDuringCommitTest passed 1 test(s)
  7 passing (277ms)
$ quint test --main=scenarios_daily inbox.qnt
    ok h3DailyResetTest passed 1 test(s)

# quint run --main=main --step=<S> --invariant=<I> --max-steps=200 (or 300)
step          Safety              [ok] No violation found (53565ms at 1867 traces/second).   100000 samples
stepDeliver   Safety              [ok] No violation found (427600ms at 234 traces/second).   100000 samples
stepLifecycle Safety              [ok] No violation found (396767ms at 252 traces/second).   100000 samples
step          C1_NoAck            [ok] No violation found (50827ms at 1967 traces/second).   (coverage FAILURE, see below)
stepDeliver   C1_NoAck            [violation] Found an issue (66190ms at 190 traces/second).
stepDeliver   I6_AckDurable       [violation] Found an issue (94555ms at 463 traces/second).
stepDeliver   I7_NoFalseNotFound  [violation] Found an issue (100140ms at 486 traces/second).
stepLifecycle I6_AckDurable       [violation] Found an issue (76160ms at 570 traces/second).
stepLifecycle I7_NoFalseNotFound  [violation] Found an issue (75920ms at 586 traces/second).
stepDeliver   W1, W2 witnesses    [ok] No violation found  (never reached: depth limit of random walks)
daily_skew1   I2_DailyCap         [violation] Found an issue (77107ms at 38 traces/second).
daily_skew0   I2_DailyCap         [ok] No violation found (116517ms at 858 traces/second).  100000 samples

# quint verify --backend=tlc --invariant=Safety, killed at the time cap (not exhaustive)
main : Progress(10) ... 1,329,113,932 states generated, 7,945,055 distinct states found, 6,641,462 states left on queue.
small: Progress(12) ... 2,783,377,739 states generated, 14,757,199 distinct states found, 10,529,018 states left on queue.

# quint verify (Apalache 0.62.4) --main=main --invariant=I1_CountersMatch --max-steps=3
[ok] No violation found (73949ms).
```

Notes on reading these:

- **The first simulations were worthless and are reported as such.** With the
  full `step` relation, the coverage witness `C1_NoAck` (`acked == Set()`) was
  never violated in 100,000 traces: uniform random choice fires one-shot
  destructive actions (`Retire`, `OwnerDestroy`) early and no delivery ever
  completes. Every "ok" for `step` is therefore weak. The restricted relations
  `stepDeliver` (no destroy/retire/shorten) and `stepLifecycle` (adds destroy
  and shorten of A only) are subsets of `step`, so their violations are real
  behaviours of the full model; they do reach acknowledged deliveries.
- The documented-window witnesses W1/W2 were never reached by random walks.
  They are reached by the deterministic scenarios, which is also how H1-H3 are
  presented. Deep behaviours are covered only sparsely.
- TLC did not finish. BFS had fully expanded levels below 10 (main) and 12
  (small) when stopped, with no `Safety` violation. That covers every
  interleaving of up to roughly ten steps, which is too shallow to reach the
  stale-sweep or finalization paths (H1 needs 14 steps, W1 about 20). The
  Safety results for deep states rest on sampling plus the scenarios.
- Apalache ran on OpenJDK 27 but needed about 75 s for 3 steps, so it was used
  only as a smoke test.

## Counterexample readings

### H1: an acknowledged delivery can be silently deleted (code bug, low likelihood)

`scenarios::h1AckThenStaleDeleteTest`, also found unguided by simulation.

1. A delivery to a live inbox reserves its pending row at time 0 (L219-239),
   passes the abort check (L258) and issues its R2 put (L264).
2. The put (or the commit batch behind it) is slow. By time 4, more than
   `DESTROY_QUIESCE_SECONDS` after `received_at`, the scheduled sweep's stale
   step SELECTs this row as stale pending (L827, via `ids()` L807-816).
3. Between that SELECT and `removeMessages`' first batch there are awaits (the
   `cleanup_progress` write at L814). The receiver's commit batch runs there: the
   row is still pending and the inbox live, so it becomes `stored` and gets
   event seq 1 (L272-279).
4. The sweep's batch 1 runs `UPDATE messages SET state = 'deleting' WHERE id IN
   (...)` with **no state predicate** (L303). The stored row becomes deleting. No
   cleanup prefix is added (the row was not pending), which is fine because the
   put had landed.
5. The receiver's post-commit check (L281-283) checks only that the *inbox* is
   live, not that the *message* is still stored. It returns `'stored'`: HTTP
   200 `{"ok":true}`, or SMTP acceptance.
6. The sweep deletes the object, the row and the event (L309, L319-326).

The sender was told the message was stored; the owner may never see it (the
event is deleted too). No sanctioned cause (owner delete, retention, inbox
destruction) applies. **Precondition:** the time from the abort check to the
commit batch must exceed about two-thirds of `DESTROY_QUIESCE_SECONDS` (more than
600 s by default), and a sweep must hit that window. That is improbable, and
there is no evidence it has happened in production. It is still an ordering
hazard in the code: the abort threshold reduces but does not fence this race,
just as L252-254 already says about delayed puts.

Suggested fix: make the stale removal state-scoped, e.g. let `removeMessages`
take the expected prior state so the stale step marks only `WHERE state =
'pending' AND received_at < ?`. Optionally also make L281 check `m.state =
'stored'` for this message (by itself that only narrows the window).

### H2: a live inbox can answer a permanent "Address not found" (code bug, low likelihood)

`scenarios::h2FalseNotFoundTest`, also found unguided. Same slow-put setup,
but the sweep's batch 1 wins: the commit batch finds the row not pending
(L273), `done.meta.changes` is 0, and `commit` returns `'not_found'` (L285-290).
HTTP answers 404, email answers `5.1.1 Address not found` (L757), which is a
permanent SMTP rejection, for an inbox that is live. DESIGN.md
("Clarifications") sanctions `not_found` only when the row vanished *because the
inbox was destroyed*. Suggested fix: when the stored mark fails but the inbox
is still live, return `'storage_failed'` (HTTP 503, or a throw for email, which
the platform may treat as temporary).

### H3: the daily receipt cap can be exceeded around UTC midnight (minor)

`scenarios_daily::h3DailyResetTest`; simulation finds it at `SKEW = 1` and not
at `SKEW = 0`. `today` comes from the receiver's JS clock (L216-217), and the
counter update sets `day = today` unconditionally (L236). A request carrying the
previous day (its timestamp computed before a delayed batch, or a JS clock
slightly behind) arriving after the new day has started resets
`day`/`day_count` backwards. The next new-day request then sees `day <> today`
and resets the count to 1 again. With `MAX_DAILY_RECEIPTS = 1`, day 1 accepts
two receipts. The excess is bounded by the number of requests straddling
midnight. The byte, message and owner quotas are unaffected (I2 inbox/owner
hold). Suggested fix: never move `day` backwards (ISO dates compare
lexicographically), and count an older-day request against the current day.

### Documented windows (not bugs)

- **W1, late write after finalization** (`w1LateWriteAfterFinalizeTest`). A put
  issued before `destroyInbox` lands after `tryFinalize` deleted the inbox
  row. The object briefly outlives the inbox, but the durable
  `cleanup_prefixes` record (inserted by `beginDestroy`, L341-343, and by
  `removeMessages` for pending rows, L300-302) keeps it findable, and the
  scenario continues to show `reconcilePrefixes` removing it. This is the
  window DESIGN.md "Late-write reconciliation" accepts, and I3 holds throughout.
- **W2, visible event gaps** (`w2EventGapTest`). Deleting an earlier message
  removes its event and leaves seq 2 visible without seq 1. DESIGN.md: "Deletion
  does not decrement the high-water mark." Allocation stays gap-free (I4).

### The prior reviewer's notes, checked

- *The counter UPDATE runs only if the inserted row exists, so counters move
  exactly with the insert:* confirmed (L234-238). With decrements also computed
  from the rows still `deleting` in the same batch as their deletion (L319-326),
  I1 holds, including under overlapping removers and crashes.
- *Commit orders events by commit, not reservation:* confirmed (L269-279). I4
  holds.
- *JS `nowSeconds()` and SQL `unixepoch()` are mixed:* confirmed. LIVE uses SQL
  time; received_at, retention, the daily key, sweep thresholds,
  `destroy_requested_at` and finalization use JS time. The only consequence the
  model found is H3. JS checks that recheck SQL liveness (L246, L283, L930) err
  toward denial.
- *R2 writes are outside the transaction (L252-254):* confirmed. That is W1,
  covered by I3, and the slow-put precondition behind H1 and H2.

## The fix

Applied in `inbox/src/worker.js`, with the contract change first in
`inbox/DESIGN.md` (Atomic reservation, Lifecycle and cleanup, HTTP step 7, email
step 6, Clarifications, Limits):

- **H1:** `removeMessages(env, ids, state)` adds `AND state = ?` to both
  statements of its first batch (the `deleting` mark and the `cleanup_prefixes`
  insert). The sweep passes each step's selection state: expired `stored`, stale
  `pending`, retried `deleting`. Owner deletion, destruction and the receiver's
  cleanup of its own row pass none and keep marking in any state. It is still the
  single removal path.
- **H2:** `commit` always reads inbox liveness after the stored-mark batch. A lost
  stored mark in a still-live inbox returns `storage_failed` (HTTP 503
  `{"error":"unavailable"}`; email throws `storage unavailable`, the existing
  temporary path). A dead inbox still answers `not_found`.
- **H3:** the daily key is `date(unixepoch(), 'unixepoch')` (D1's clock, like
  LIVE), and the update never moves `day` backwards: `day_count = CASE WHEN day <
  today THEN 1 ELSE day_count + 1 END, day = MAX(day, today)`. The admission
  condition is `day < today OR day_count < MAX`.

In the model (`FIXED = true`): `RemB1` marks only rows in `expectedFor(cause)`;
`Commit` always proceeds to `LiveCheck`, which answers `sfdel`/`sfail` (storage
failure) when it lost the mark but the inbox is live; `Reserve` uses the SQL day
monotonically. I7 now ignores `not_found` answers within `SKEW` of expiry (the
JS recheck), uniformly for both behaviours.

Regression tests in `inbox/test/inbox.test.mjs` ("sweep and commit races") drive
the H1 and H2 orderings with the existing SQL latches and H3 with a per-request
skewed Worker clock. Mutation check: reverting each fix alone fails exactly its
own test and no other.

```
$ quint test --main=scenarios_fixed inbox.qnt
    ok happyPathFixedTest passed 1 test(s)
    ok h1FixedTest passed 1 test(s)
    ok h2FixedTest passed 1 test(s)
    ok expiryDuringCommitFixedTest passed 1 test(s)
$ quint test --main=scenarios_fixed_daily inbox.qnt
    ok h3DailyFixedTest passed 1 test(s)

# quint run --step=<S> --invariant=<I> --max-samples=50000 --max-steps=200
fixed        stepDeliver    C1_NoAck               [violation] Found an issue (41440ms at 324 traces/second).
main         stepDeliver    I6_AckDurable          [violation] Found an issue (86575ms at 444 traces/second).
fixed        stepDeliver    I6_AckDurable          [ok] No violation found (76508ms at 654 traces/second).
main         stepDeliver    I7_NoFalseNotFound     [violation] Found an issue (86760ms at 477 traces/second).
fixed        stepDeliver    I7_NoFalseNotFound     [ok] No violation found (76071ms at 657 traces/second).
fixed        stepLifecycle  I6_AckDurable          [ok] No violation found (75447ms at 663 traces/second).
fixed        stepLifecycle  I7_NoFalseNotFound     [ok] No violation found (75671ms at 661 traces/second).
fixed        stepLifecycle  Safety                 [ok] No violation found (83029ms at 602 traces/second).
daily_skew1  stepDeliver    I2_DailyCap            [violation] Found an issue (56208ms at 334 traces/second).
fixed_daily  stepDeliver    I2_DailyCap            [ok] No violation found (83790ms at 597 traces/second).
```

Read this modestly. At the same 50,000-trace budget, the as-built model hit I6
and I7 only after about 38,000-41,000 traces, so a clean fixed run is real but
thin evidence. The scenarios, which replay the exact interleavings, carry most of
the weight. No TLC/Apalache run was repeated for the fixed model.

## What this does not show

- **No liveness.** "Every orphan is eventually removed after quiescence" was
  not model-checked. I3 is its safety half: an untracked object would be leaked
  forever, and none was found. The other half (stale pending rows get swept,
  deleting rows retried, prefixes visited round-robin) is argued from the code,
  not checked.
- **Bounded, not proven.** Exhaustive search reached only about ten steps;
  deeper states are sampled. Three deliveries, two inboxes, one owner and a
  compressed clock bound everything here.
- **I5 is close to tautological.** The LIVE conjunct sits inside the same batch
  as the insert and the stored mark, so the check mainly confirms that no other
  path creates pending/stored rows and that liveness never comes back (lifetimes
  only shorten, states never return to active).
- **Hand translation.** Correspondence to `worker.js` is by reading, with line
  citations. There is no trace validation against the Miniflare suite.
- **Not modelled:** DKIM, HTTP auth, rate limits, multiple owners, D1 batch size
  limits, R2 list pagination and cursors, CPU and wall-time limits that might
  make the H1 precondition impossible in practice, telemetry, export, SSE.

## Reproduce

```bash
npm i -g @informalsystems/quint      # 0.35.0 used
./inbox/fv/quint/run.sh              # typecheck, as-built and fixed scenarios, simulations (~10 min, no Java)
LONG=1 ./inbox/fv/quint/run.sh       # adds TLC/Apalache, capped at 25 min each, all cores
```

Single checks:

```bash
cd inbox/fv/quint
quint test --main=scenarios inbox.qnt
quint run --main=main --step=stepDeliver --invariant=I6_AckDurable --max-samples=50000 --max-steps=200 inbox.qnt
export JAVA_HOME=/opt/homebrew/opt/openjdk PATH=/opt/homebrew/opt/openjdk/bin:$PATH
timeout 1500 quint verify --backend=tlc --main=small --invariant=Safety inbox.qnt
```

The first `quint verify` downloads Apalache 0.62.4 into `~/.quint` (TLC is
bundled). TLC leaves multi-GB checkpoint directories under `$TMPDIR/quint-tlc-*`.
