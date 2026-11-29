// -*- mode: Bluespec; -*-
//
// BayLeaf Inboxes: storage / quota / cleanup state machine (formal-methods spike).
//
// Source of truth modelled: inbox/src/worker.js (line numbers below refer to the
// revision at commit 414df4a) and inbox/migrations/*.sql. Contract: inbox/DESIGN.md.
//
// Atomicity mapping (the whole point of this model):
//   * One D1 `DB.batch([...])` or one `prepare().run()/.first()/.all()` = ONE atomic
//     Quint action. D1 batches are SQLite transactions; statements inside a batch see
//     the effects of earlier statements in the same batch.
//   * Every R2 call (`BLOBS.put`, `BLOBS.delete`, `BLOBS.list`) is its own action.
//     An R2 put is split into "issue" and "land": the Worker can be cancelled after
//     issuing it, and the write can still land later (DESIGN.md "Late-write
//     reconciliation"). A put that the Worker saw fail may still land later.
//   * Any Worker invocation can be cancelled between awaits: every multi-step
//     process has a Crash action that drops its program counter.
//   * Two clocks: SQL `unixepoch()` is the global variable `now` (monotone).
//     JS `nowSeconds()` / `Date.now()` is read as `now + skew`, skew chosen
//     nondeterministically in [-SKEW, SKEW] at EACH read. This also covers the
//     gap between computing a JS timestamp and the batch executing.
//
// Abstracted away: content, meta_json, search text, DKIM verification (an
// immutable-policy equality conjunct in reserve, line 224), HTTP auth and
// credentials (another reserve conjunct), rate limiting (ACCEPT_LIMIT /
// REJECT_LIMIT are approximate pre-filters before reserve), the initial reception
// lookup (reserve rechecks everything it checks), telemetry, export, event
// streams, and batching of up to 50 ids (removeMessages is modelled per id, which
// only ADDS interleavings). Both inboxes belong to one owner.

module inbox {
  // ---------------------------------------------------------------- parameters
  const SKEW: int   // max |JS clock - SQL clock| per read, model seconds
  const MAXB: int   // MAX_INBOX_BYTES
  const MAXM: int   // MAX_INBOX_MESSAGES
  const MAXO: int   // MAX_OWNER_BYTES
  const MAXD: int   // MAX_DAILY_RECEIPTS
  // false: the code as built at 414df4a (hazards H1-H3). true: the fix on branch
  // fix/inbox-sweep-race (state-guarded removal, storage_failed for a live inbox,
  // daily key from the SQL clock, moving only forward).
  const FIXED: bool
  const MSGS: Set[str]      // each id is one delivery attempt (fresh nonce, line 218)
  const SIZE: str -> int    // byte size per delivery
  const TMAX: int           // clock bound for finite exploration

  pure val INBOXES = Set("A", "B")
  // Who called removeMessages (lines 296-330). One remover process per (cause, msg).
  pure val CAUSES = Set("recv", "owner", "stale", "expired", "retry", "destroy")
  pure val Q = 3                 // DESTROY_QUIESCE_SECONDS
  pure val ABORT = Q / 3         // receiver abort threshold, line 258
  pure val RET = 5               // RETENTION_SECONDS
  pure val DAY = 4               // length of a "UTC day", for utcDay (line 70)
  pure val NOEXP = 100           // stands for expires_at IS NULL (never expires)
  pure val ROW = Set("pending", "stored", "deleting")   // a messages row exists
  pure val SKEWS = (0 - SKEW).to(SKEW)

  // -------------------------------------------------------------------- state
  // st: "active" | "destroying" | "gone" (row deleted by tryFinalize)
  type Inbox = { st: str, exp: int, dra: int, bytes: int, cnt: int, day: int, dcnt: int, seq: int }
  // st: "none" (never inserted) | "pending" | "stored" | "deleting" | "gone" (row deleted).
  // ibx is kept after deletion so history invariants can find the owner inbox.
  type Msg = { st: str, ibx: str, size: int, rcv: int, exp: int }
  // The D1 database. events: msg -> seq (0 = no event row).
  type D1 = { inboxes: str -> Inbox, retired: bool, prefixes: Set[str],
              msgs: str -> Msg, events: str -> int }
  // Receiver (email() or fetch()) program counter per delivery.
  type Recv = { pc: str, ibx: str, started: int, won: bool }   // won: stored mark changed a row
  type Procs = { recv: str -> Recv,
                 rem: (str, str) -> str,        // remover pc: idle | b1 | r2 | b2
                 fin: str -> str,               // tryFinalize pc: idle | list | relist | batch
                 finNow: str -> int,            // tryFinalize's JS `now` (line 369)
                 orph: str -> Set[str] }        // reconcilePrefixes: orphans chosen, not yet deleted
  // History / ghost variables, never read by code-derived guards.
  type Ghost = { acked: Set[str],      // sender got 200 / SMTP accept
                 legit: Set[str],      // stored row removed for a sanctioned reason
                 cidx: str -> int,     // seq allocated at commit (commit order)
                 rday: str -> int,     // JS utcDay used at reservation
                 dead: Set[str],       // inbox has ever been non-live
                 falseNF: bool,        // not_found answered while inbox live (beyond clock skew)
                 badStore: bool,       // pending/stored row created in a dead inbox
                 staleOnStored: bool } // stale-pending sweep marked a STORED row deleting

  var now: int            // SQL unixepoch(), the reference clock
  var d1: D1
  var r2: Set[str]        // objects m/{inbox}/{msg}; msg determines inbox
  var inflight: Set[str]  // issued R2 puts that have not landed yet
  var landed: Set[str]    // puts that have landed (whether or not later deleted)
  var procs: Procs
  var ghost: Ghost

  // ------------------------------------------------------------------ helpers
  pure def js(t: int, sk: int): int = if (t + sk < 0) 0 else t + sk

  // LIVE predicate, line 67, evaluated with SQL unixepoch().
  pure def live(d: D1, i: str, t: int): bool = and {
    d.inboxes.get(i).st == "active",
    d.inboxes.get(i).exp > t,
    not(d.retired),
  }
  pure def rowsOf(d: D1, i: str): Set[str] =
    MSGS.filter(m => d.msgs.get(m).ibx == i and d.msgs.get(m).st.in(ROW))
  pure def objsOf(d: D1, objs: Set[str], i: str): Set[str] =
    objs.filter(m => d.msgs.get(m).ibx == i)
  // Owner sum, line 231 (destroying inboxes still count; gone rows do not exist).
  pure def ownerBytes(d: D1): int =
    INBOXES.fold(0, (a, i) => if (d.inboxes.get(i).st == "gone") a else a + d.inboxes.get(i).bytes)
  pure def deadIn(d: D1, t: int): Set[str] = INBOXES.filter(i => not(live(d, i, t)))
  pure def spawn(p: Procs, c: str, m: str): Procs = { ...p, rem: p.rem.set((c, m), "b1") }
  // FIXED: the state each sweep step selected its rows in ("" = any state).
  pure def expectedFor(c: str): str =
    if (c == "stale") "pending" else if (c == "expired") "stored" else if (c == "retry") "deleting" else ""
  // beginDestroy, lines 337-356 (one batch): prefix INSERT OR IGNORE, state change,
  // destroy_requested_at = MIN(now, COALESCE(expires_at, now)); credentials not modelled.
  pure def beginDestroy(d: D1, i: str, t: int): D1 = {
    val ib = d.inboxes.get(i)
    { ...d, prefixes: d.prefixes.union(Set(i)),
            inboxes: d.inboxes.set(i, { ...ib, st: "destroying", dra: if (ib.exp < t) ib.exp else t }) }
  }

  // --------------------------------------------------------------------- init
  action init = all {
    now' = 0,
    d1' = {
      // A has an endpoint lifetime (expires at 6); B has none.
      inboxes: INBOXES.mapBy(i => { st: "active", exp: if (i == "A") 6 else NOEXP, dra: 0,
                                    bytes: 0, cnt: 0, day: -1, dcnt: 0, seq: 0 }),
      retired: false,
      prefixes: Set(),
      msgs: MSGS.mapBy(m => { st: "none", ibx: "", size: SIZE.get(m), rcv: 0, exp: 0 }),
      events: MSGS.mapBy(m => 0),
    },
    r2' = Set(),
    inflight' = Set(),
    landed' = Set(),
    procs' = { recv: MSGS.mapBy(m => { pc: "idle", ibx: "", started: 0, won: false }),
               rem: tuples(CAUSES, MSGS).mapBy(k => "idle"),
               fin: INBOXES.mapBy(i => "idle"),
               finNow: INBOXES.mapBy(i => 0),
               orph: INBOXES.mapBy(i => Set()) },
    ghost' = { acked: Set(), legit: Set(), cidx: MSGS.mapBy(m => 0), rday: MSGS.mapBy(m => -1),
               dead: Set(), falseNF: false, badStore: false, staleOnStored: false },
  }

  // -------------------------------------------------------------------- clock
  action Tick = all {
    now < TMAX,
    now' = now + 1,
    d1' = d1, r2' = r2, inflight' = inflight, landed' = landed, procs' = procs,
    ghost' = { ...ghost, dead: ghost.dead.union(deadIn(d1, now + 1)) },
  }

  // ---------------------------------------------------------------- receivers
  // receiveHttp line 467 / handleEmail line 705: startedMs = Date.now().
  action Start(m: str, i: str, sk: int): bool = all {
    procs.recv.get(m).pc == "idle",
    procs' = { ...procs, recv: procs.recv.set(m, { pc: "reserve", ibx: i, started: js(now, sk), won: false }) },
    now' = now, d1' = d1, r2' = r2, inflight' = inflight, landed' = landed, ghost' = ghost,
  }

  // reserve(), lines 214-250: ONE batch. INSERT ... SELECT guarded by LIVE and all
  // quotas (lines 220-233); UPDATE counters only if the inserted row exists (234-238).
  // `now`/`today` are JS (lines 216-217); LIVE uses SQL unixepoch().
  action Reserve(m: str, sk: int): bool = {
    val r = procs.recv.get(m)
    val i = r.ibx
    val ib = d1.inboxes.get(i)
    val t = js(now, sk)
    // as built: JS day (line 217); FIXED: SQL day (SQL_DAY), never moving backwards
    val today = if (FIXED) now / DAY else t / DAY
    val sz = SIZE.get(m)
    val ok = and {
      live(d1, i, now),
      ib.bytes + sz <= MAXB,                       // line 228
      ib.cnt + 1 <= MAXM,                            // line 229
      if (FIXED) or { ib.day < today, ib.dcnt < MAXD }
      else or { ib.day != today, ib.dcnt < MAXD },   // line 230
      ownerBytes(d1) + sz <= MAXO,                 // line 231
    }
    val ib2 = if (FIXED) { ...ib, bytes: ib.bytes + sz, cnt: ib.cnt + 1,
                           dcnt: if (ib.day < today) 1 else ib.dcnt + 1,
                           day: if (ib.day < today) today else ib.day }
              else { ...ib, bytes: ib.bytes + sz, cnt: ib.cnt + 1,
                     dcnt: if (ib.day == today) ib.dcnt + 1 else 1, day: today }   // line 236
    all {
      r.pc == "reserve",
      d1' = if (ok) { ...d1, inboxes: d1.inboxes.set(i, ib2),
                       msgs: d1.msgs.set(m, { st: "pending", ibx: i, size: sz, rcv: t, exp: t + RET }) }
            else d1,
      procs' = { ...procs, recv: procs.recv.set(m, { ...r, pc: if (ok) "check" else "rejected" }) },
      ghost' = if (ok) { ...ghost, rday: ghost.rday.set(m, today),
                         badStore: ghost.badStore or i.in(ghost.dead) }
               else ghost,
      now' = now, r2' = r2, inflight' = inflight, landed' = landed,
    }
  }

  // commit(), lines 256-261: elapsed-time abort before the put (JS clock).
  action Check(m: str, sk: int): bool = {
    val r = procs.recv.get(m)
    val abort = js(now, sk) - r.started > ABORT
    all {
      r.pc == "check",
      procs' = if (abort) { ...spawn(procs, "recv", m), recv: procs.recv.set(m, { ...r, pc: "sfail" }) }
               else { ...procs, recv: procs.recv.set(m, { ...r, pc: "put" }) },
      now' = now, d1' = d1, r2' = r2, inflight' = inflight, landed' = landed, ghost' = ghost,
    }
  }

  // line 264: BLOBS.put issued.
  action PutIssue(m: str): bool = all {
    procs.recv.get(m).pc == "put",
    inflight' = inflight.union(Set(m)),
    procs' = { ...procs, recv: procs.recv.set(m, { ...procs.recv.get(m), pc: "putting" }) },
    now' = now, d1' = d1, r2' = r2, landed' = landed, ghost' = ghost,
  }

  // The provider makes the write durable, at any later time, even if the Worker
  // was cancelled or saw the call fail.
  action Land(m: str): bool = all {
    m.in(inflight),
    inflight' = inflight.exclude(Set(m)),
    r2' = r2.union(Set(m)),
    landed' = landed.union(Set(m)),
    now' = now, d1' = d1, procs' = procs, ghost' = ghost,
  }

  // line 264 resolves.
  action PutOk(m: str): bool = all {
    procs.recv.get(m).pc == "putting",
    m.in(landed),
    procs' = { ...procs, recv: procs.recv.set(m, { ...procs.recv.get(m), pc: "commit" }) },
    now' = now, d1' = d1, r2' = r2, inflight' = inflight, landed' = landed, ghost' = ghost,
  }

  // lines 265-268: put threw (the write may still land later), removeMessages.
  action PutFail(m: str): bool = all {
    procs.recv.get(m).pc == "putting",
    procs' = { ...spawn(procs, "recv", m),
               recv: procs.recv.set(m, { ...procs.recv.get(m), pc: "sfail" }) },
    now' = now, d1' = d1, r2' = r2, inflight' = inflight, landed' = landed, ghost' = ghost,
  }

  // lines 270-279: ONE batch. Stored mark guarded by state='pending' AND LIVE;
  // event_seq bump and event insert guarded by `fresh` (stored, no event yet).
  action Commit(m: str): bool = {
    val r = procs.recv.get(m)
    val i = r.ibx
    val mm = d1.msgs.get(m)
    val ib = d1.inboxes.get(i)
    val ok1 = mm.st == "pending" and live(d1, i, now)                      // line 273-274
    val msgs1 = if (ok1) d1.msgs.set(m, { ...mm, st: "stored" }) else d1.msgs
    val fresh = msgs1.get(m).st == "stored" and d1.events.get(m) == 0     // lines 270-271
    val seq1 = ib.seq + 1
    all {
      r.pc == "commit",
      d1' = if (fresh) { ...d1, msgs: msgs1, inboxes: d1.inboxes.set(i, { ...ib, seq: seq1 }),
                         events: d1.events.set(m, seq1) }
            else { ...d1, msgs: msgs1 },
      // as built: done.meta.changes === 1 (line 280) else lines 288-290.
      // FIXED: the live read always follows; LiveCheck decides the answer.
      procs' = if (ok1 or FIXED) { ...procs, recv: procs.recv.set(m, { ...r, pc: "livecheck", won: ok1 }) }
               else { ...spawn(procs, "recv", m), recv: procs.recv.set(m, { ...r, pc: "nfdel", won: false }) },
      ghost' = { ...ghost,
                 cidx: if (fresh) ghost.cidx.set(m, seq1) else ghost.cidx,
                 badStore: ghost.badStore or (ok1 and i.in(ghost.dead)),
                 // the sender will be told not_found although the inbox is live right now
                 falseNF: ghost.falseNF or (not(ok1) and not(FIXED) and live(d1, i, now + SKEW)) },
      now' = now, r2' = r2, inflight' = inflight, landed' = landed,
    }
  }

  // lines 281-283: one SELECT with LIVE (SQL clock) + JS expiry recheck. Note it
  // checks the INBOX only, not that this message row is still 'stored'.
  action LiveCheck(m: str, sk: int): bool = {
    val r = procs.recv.get(m)
    val i = r.ibx
    val isLive = live(d1, i, now) and d1.inboxes.get(i).exp > js(now, sk)
    val ok = r.won and isLive
    // FIXED: lost the stored mark but the inbox is live -> storage_failed (503 / throw)
    val failPc = if (FIXED and isLive) "sfdel" else "nfdel"
    all {
      r.pc == "livecheck",
      procs' = if (ok) { ...procs, recv: procs.recv.set(m, { ...r, pc: "acked" }) }
               else { ...spawn(procs, "recv", m), recv: procs.recv.set(m, { ...r, pc: failPc }) },
      ghost' = if (ok) { ...ghost, acked: ghost.acked.union(Set(m)) }
               else { ...ghost, falseNF: ghost.falseNF or (failPc == "nfdel" and live(d1, i, now + SKEW)) },
      now' = now, d1' = d1, r2' = r2, inflight' = inflight, landed' = landed,
    }
  }

  // line 289: after removeMessages (awaited, line 288) delete our own object.
  action NfDel(m: str): bool = all {
    procs.recv.get(m).pc.in(Set("nfdel", "sfdel")),
    procs.rem.get(("recv", m)) == "idle",
    r2' = r2.exclude(Set(m)),
    procs' = { ...procs, recv: procs.recv.set(m, { ...procs.recv.get(m),
               pc: if (procs.recv.get(m).pc == "nfdel") "notfound" else "sfail" }) },
    now' = now, d1' = d1, inflight' = inflight, landed' = landed, ghost' = ghost,
  }

  // Worker cancelled / isolate evicted mid-flight. Issued puts keep going.
  action CrashRecv(m: str): bool = all {
    procs.recv.get(m).pc.in(Set("reserve", "check", "put", "putting", "commit", "livecheck", "nfdel", "sfdel")),
    procs' = { ...procs, recv: procs.recv.set(m, { ...procs.recv.get(m), pc: "crashed" }) },
    now' = now, d1' = d1, r2' = r2, inflight' = inflight, landed' = landed, ghost' = ghost,
  }

  // ------------------------------------------------------ removeMessages 296-330
  // Batch 1, lines 299-304: cleanup_prefixes for PENDING rows, then
  // `UPDATE messages SET state='deleting' WHERE id IN (...)` with NO state predicate.
  // FIXED: both statements carry `AND state = ?` with the caller's selection state.
  action RemB1(c: str, m: str): bool = {
    val mm = d1.msgs.get(m)
    val marked = mm.st.in(ROW) and (not(FIXED) or expectedFor(c) == "" or mm.st == expectedFor(c))
    all {
      procs.rem.get((c, m)) == "b1",
      d1' = { ...d1,
              prefixes: if (marked and mm.st == "pending") d1.prefixes.union(Set(mm.ibx)) else d1.prefixes,
              msgs: if (marked) d1.msgs.set(m, { ...mm, st: "deleting" }) else d1.msgs },
      procs' = { ...procs, rem: procs.rem.set((c, m), "r2") },
      ghost' = { ...ghost,
                 legit: if (marked and mm.st == "stored" and c.in(Set("owner", "expired", "destroy")))
                          ghost.legit.union(Set(m)) else ghost.legit,
                 staleOnStored: ghost.staleOnStored or (marked and mm.st == "stored" and c == "stale") },
      now' = now, r2' = r2, inflight' = inflight, landed' = landed,
    }
  }

  // lines 305-312: SELECT deleting rows (merged with the R2 delete: R2 delete is
  // idempotent so the gap adds no behaviour we care about), then BLOBS.delete.
  action RemR2(c: str, m: str): bool = {
    val del = d1.msgs.get(m).st == "deleting"
    all {
      procs.rem.get((c, m)) == "r2",
      r2' = if (del) r2.exclude(Set(m)) else r2,
      procs' = { ...procs, rem: procs.rem.set((c, m), if (del) "b2" else "idle") },
      now' = now, d1' = d1, inflight' = inflight, landed' = landed, ghost' = ghost,
    }
  }

  // Batch 2, lines 319-326: decrement counters by the rows that are STILL deleting,
  // delete those rows and their events, in one transaction.
  action RemB2(c: str, m: str): bool = {
    val mm = d1.msgs.get(m)
    val ib = d1.inboxes.get(mm.ibx)
    val del = mm.st == "deleting"
    all {
      procs.rem.get((c, m)) == "b2",
      d1' = if (del) { ...d1,
                       inboxes: d1.inboxes.set(mm.ibx, { ...ib, bytes: ib.bytes - mm.size, cnt: ib.cnt - 1 }),
                       msgs: d1.msgs.set(m, { ...mm, st: "gone" }),
                       events: d1.events.set(m, 0) }
            else d1,
      procs' = { ...procs, rem: procs.rem.set((c, m), "idle") },
      now' = now, r2' = r2, inflight' = inflight, landed' = landed, ghost' = ghost,
    }
  }

  action RemCrash(c: str, m: str): bool = all {
    procs.rem.get((c, m)) != "idle",
    procs' = { ...procs, rem: procs.rem.set((c, m), "idle") },
    now' = now, d1' = d1, r2' = r2, inflight' = inflight, landed' = landed, ghost' = ghost,
  }

  // A SELECT that picks an id, after which removeMessages is called (separate step).
  action spawnOnly(c: str, m: str): bool = all {
    procs.rem.get((c, m)) == "idle",
    procs' = spawn(procs, c, m),
    now' = now, d1' = d1, r2' = r2, inflight' = inflight, landed' = landed, ghost' = ghost,
  }

  // ------------------------------------------------------------ sweep 801-855
  // line 826: stored rows past retention (JS now from line 802).
  action SelExpired(m: str, sk: int): bool = all {
    d1.msgs.get(m).st == "stored", d1.msgs.get(m).exp <= js(now, sk), spawnOnly("expired", m) }
  // line 827: pending rows with received_at < now - quiesce.
  action SelStale(m: str, sk: int): bool = all {
    d1.msgs.get(m).st == "pending", d1.msgs.get(m).rcv < js(now, sk) - Q, spawnOnly("stale", m) }
  // line 828.
  action SelRetry(m: str): bool = all { d1.msgs.get(m).st == "deleting", spawnOnly("retry", m) }
  // destroyStep, lines 359-363 (from sweep 829-835 or destroyInbox 1285).
  action SelDestroy(m: str): bool = all {
    d1.msgs.get(m).st.in(ROW),
    d1.inboxes.get(d1.msgs.get(m).ibx).st == "destroying",
    spawnOnly("destroy", m),
  }

  // tryFinalize, lines 368-393.
  action FinCheck(i: str, sk: int): bool = all {           // lines 369-375
    procs.fin.get(i) == "idle",
    d1.inboxes.get(i).st == "destroying",
    rowsOf(d1, i) == Set(),
    js(now, sk) >= d1.inboxes.get(i).dra + Q,
    procs' = { ...procs, fin: procs.fin.set(i, "list"), finNow: procs.finNow.set(i, js(now, sk)) },
    now' = now, d1' = d1, r2' = r2, inflight' = inflight, landed' = landed, ghost' = ghost,
  }
  action FinList(i: str): bool = all {                     // lines 377-379 (list + delete)
    procs.fin.get(i) == "list",
    r2' = r2.exclude(objsOf(d1, r2, i)),
    procs' = { ...procs, fin: procs.fin.set(i, "relist") },
    now' = now, d1' = d1, inflight' = inflight, landed' = landed, ghost' = ghost,
  }
  action FinRelist(i: str): bool = all {                   // lines 380-381
    procs.fin.get(i) == "relist",
    procs' = { ...procs, fin: procs.fin.set(i, if (objsOf(d1, r2, i) == Set()) "batch" else "idle") },
    now' = now, d1' = d1, r2' = r2, inflight' = inflight, landed' = landed, ghost' = ghost,
  }
  action FinBatch(i: str): bool = {                        // lines 383-390, one batch
    val ib = d1.inboxes.get(i)
    val ok = ib.st == "destroying" and ib.dra <= procs.finNow.get(i) - Q and rowsOf(d1, i) == Set()
    all {
      procs.fin.get(i) == "batch",
      d1' = if (ok) { ...d1, inboxes: d1.inboxes.set(i, { ...ib, st: "gone" }),
                      events: MSGS.mapBy(m => if (d1.msgs.get(m).ibx == i) 0 else d1.events.get(m)) }
            else d1,
      procs' = { ...procs, fin: procs.fin.set(i, "idle") },
      now' = now, r2' = r2, inflight' = inflight, landed' = landed, ghost' = ghost,
    }
  }
  action FinCrash(i: str): bool = all {
    procs.fin.get(i) != "idle",
    procs' = { ...procs, fin: procs.fin.set(i, "idle") },
    now' = now, d1' = d1, r2' = r2, inflight' = inflight, landed' = landed, ghost' = ghost,
  }

  // reconcilePrefixes, lines 767-799. List + row check merged (an object can only
  // exist after its row was inserted, and ids never come back), delete separate.
  action RecIdentify(i: str): bool = all {
    i.in(d1.prefixes),
    procs.orph.get(i) == Set(),
    procs' = { ...procs, orph: procs.orph.set(i,
      objsOf(d1, r2, i).filter(m => not(d1.msgs.get(m).st.in(Set("pending", "stored"))))) },
    now' = now, d1' = d1, r2' = r2, inflight' = inflight, landed' = landed, ghost' = ghost,
  }
  action RecDelete(i: str): bool = all {                   // line 787
    procs.orph.get(i) != Set(),
    r2' = r2.exclude(procs.orph.get(i)),
    procs' = { ...procs, orph: procs.orph.set(i, Set()) },
    now' = now, d1' = d1, inflight' = inflight, landed' = landed, ghost' = ghost,
  }
  action RecCrash(i: str): bool = all {
    procs.orph.get(i) != Set(),
    procs' = { ...procs, orph: procs.orph.set(i, Set()) },
    now' = now, d1' = d1, r2' = r2, inflight' = inflight, landed' = landed, ghost' = ghost,
  }

  // lines 845-852: admit expired active inboxes into beginDestroy (JS now).
  action Admit(i: str, sk: int): bool = {
    val d = beginDestroy(d1, i, js(now, sk))
    all {
      d1.inboxes.get(i).st == "active",
      d1.inboxes.get(i).exp <= js(now, sk),
      d1' = d,
      ghost' = { ...ghost, dead: ghost.dead.union(deadIn(d, now)) },
      now' = now, r2' = r2, inflight' = inflight, landed' = landed, procs' = procs,
    }
  }

  // ------------------------------------------------------------ owner RPCs
  // destroyInbox, lines 1280-1288: beginDestroy (owner scope); destroyStep is SelDestroy.
  action OwnerDestroy(i: str, sk: int): bool = {
    val d = beginDestroy(d1, i, js(now, sk))
    all {
      d1.inboxes.get(i).st == "active",
      d1' = d,
      ghost' = { ...ghost, dead: ghost.dead.union(deadIn(d, now)) },
      now' = now, r2' = r2, inflight' = inflight, landed' = landed, procs' = procs,
    }
  }
  // deleteMessage, lines 1409-1414: visibleMessage (stored, unexpired, inbox LIVE),
  // then removeMessages as a separate step.
  action OwnerDel(m: str): bool = all {
    d1.msgs.get(m).st == "stored",
    d1.msgs.get(m).exp > now,
    live(d1, d1.msgs.get(m).ibx, now),
    spawnOnly("owner", m),
  }
  // updateInbox, lines 1267-1278: shorten only (single statement with LIVE).
  action Shorten(i: str, sk: int, ttl: int): bool = {
    val e = js(now, sk) + ttl
    val d = { ...d1, inboxes: d1.inboxes.set(i, { ...d1.inboxes.get(i), exp: e }) }
    all {
      live(d1, i, now),
      d1.inboxes.get(i).exp >= e,
      d1' = d,
      ghost' = { ...ghost, dead: ghost.dead.union(deadIn(d, now)) },
      now' = now, r2' = r2, inflight' = inflight, landed' = landed, procs' = procs,
    }
  }
  // retireOwner, lines 1214-1225: one batch; destroy_requested_at = now (no MIN).
  action Retire(sk: int): bool = {
    val t = js(now, sk)
    val d = { ...d1, retired: true,
              prefixes: d1.prefixes.union(INBOXES.filter(i => d1.inboxes.get(i).st != "gone")),
              inboxes: INBOXES.mapBy(i => if (d1.inboxes.get(i).st == "active")
                                             { ...d1.inboxes.get(i), st: "destroying", dra: t }
                                           else d1.inboxes.get(i)) }
    all {
      not(d1.retired),
      d1' = d,
      ghost' = { ...ghost, dead: ghost.dead.union(deadIn(d, now)) },
      now' = now, r2' = r2, inflight' = inflight, landed' = landed, procs' = procs,
    }
  }

  // --------------------------------------------------------------------- step
  action step = {
    nondet m = MSGS.oneOf()
    nondet i = INBOXES.oneOf()
    nondet c = CAUSES.oneOf()
    nondet sk = SKEWS.oneOf()
    nondet ttl = Set(1, 2).oneOf()
    any {
      Tick,
      Start(m, i, sk), Reserve(m, sk), Check(m, sk), PutIssue(m), Land(m), PutOk(m), PutFail(m),
      Commit(m), LiveCheck(m, sk), NfDel(m), CrashRecv(m),
      RemB1(c, m), RemR2(c, m), RemB2(c, m), RemCrash(c, m),
      SelExpired(m, sk), SelStale(m, sk), SelRetry(m), SelDestroy(m),
      FinCheck(i, sk), FinList(i), FinRelist(i), FinBatch(i), FinCrash(i),
      RecIdentify(i), RecDelete(i), RecCrash(i), Admit(i, sk),
      OwnerDestroy(i, sk), OwnerDel(m), Shorten(i, sk, ttl), Retire(sk),
    }
  }

  // Restricted step relations for simulation coverage. Uniform random choice
  // over `step` fires one-shot destructive actions (Retire, OwnerDestroy) early,
  // after which nothing is ever delivered (coverage witness C1 never fails).
  // Each family is a SUBSET of `step`, so any violation it finds is a real
  // behaviour of the full model; absence of violations is weaker evidence.
  //
  // stepDeliver: deliveries, crashes, late puts, all sweeps and owner deletes,
  // but no inbox destruction/retirement/shortening (A still expires at t=6).
  action stepDeliver = {
    nondet m = MSGS.oneOf()
    nondet i = INBOXES.oneOf()
    nondet c = CAUSES.oneOf()
    nondet sk = SKEWS.oneOf()
    any {
      Tick,
      Start(m, i, sk), Reserve(m, sk), Check(m, sk), PutIssue(m), Land(m), PutOk(m), PutFail(m),
      Commit(m), LiveCheck(m, sk), NfDel(m), CrashRecv(m),
      RemB1(c, m), RemR2(c, m), RemB2(c, m), RemCrash(c, m),
      SelExpired(m, sk), SelStale(m, sk), SelRetry(m), SelDestroy(m),
      FinCheck(i, sk), FinList(i), FinRelist(i), FinBatch(i), FinCrash(i),
      RecIdentify(i), RecDelete(i), RecCrash(i), Admit(i, sk), OwnerDel(m),
    }
  }
  // stepLifecycle: as stepDeliver plus owner destroy of A only (B survives so
  // deliveries keep happening) and lifetime shortening; no retirement.
  action stepLifecycle = {
    nondet sk = SKEWS.oneOf()
    nondet ttl = Set(1, 2).oneOf()
    any { stepDeliver, OwnerDestroy("A", sk), Shorten("A", sk, ttl) }
  }

  // --------------------------------------------------------------- invariants
  // I1: counters equal the sum over existing rows (pending + stored + deleting),
  // DESIGN.md "includes pending reservations".
  val I1_CountersMatch = INBOXES.forall(i => d1.inboxes.get(i).st == "gone" or and {
    d1.inboxes.get(i).bytes == rowsOf(d1, i).fold(0, (a, m) => a + d1.msgs.get(m).size),
    d1.inboxes.get(i).cnt == rowsOf(d1, i).size(),
  })
  // I2: quotas.
  val I2_InboxQuota = INBOXES.forall(i => d1.inboxes.get(i).bytes <= MAXB and d1.inboxes.get(i).cnt <= MAXM)
  val I2_OwnerQuota = ownerBytes(d1) <= MAXO
  // I2d: at most MAXD successful reservations per inbox per (JS) UTC day.
  val I2_DailyCap = MSGS.forall(x => ghost.rday.get(x) < 0 or
    MSGS.filter(y => ghost.rday.get(y) == ghost.rday.get(x) and d1.msgs.get(y).ibx == d1.msgs.get(x).ibx).size() <= MAXD)
  // I3 (safety form): every R2 object or in-flight put is findable by cleanup:
  // it has a row, or its inbox has a durable cleanup_prefixes record.
  val I3_TrackedBlobs = r2.union(inflight).forall(m =>
    d1.msgs.get(m).st.in(ROW) or d1.msgs.get(m).ibx.in(d1.prefixes))
  // I3b: every stored row has its object.
  val I3_StoredHasBlob = MSGS.forall(m => d1.msgs.get(m).st == "stored" implies m.in(r2))
  // I4: per-inbox seq allocation is gap-free and in commit order; an event, while
  // present, carries the seq allocated at its commit and points at a stored or
  // deleting row (never pending).
  val I4_EventSeq = and {
    INBOXES.forall(i => {
      val alloc = MSGS.filter(m => d1.msgs.get(m).ibx == i and ghost.cidx.get(m) > 0)
      and { alloc.map(m => ghost.cidx.get(m)) == 1.to(d1.inboxes.get(i).seq),
            alloc.size() == d1.inboxes.get(i).seq }
    }),
    MSGS.forall(m => d1.events.get(m) == 0 or and {
      d1.events.get(m) == ghost.cidx.get(m),
      d1.msgs.get(m).st.in(Set("stored", "deleting")),
    }),
  }
  // I5: no pending or stored row is ever created in an inbox that has been dead.
  val I5_NoStoreAfterDeath = not(ghost.badStore)
  // I6: an acknowledged delivery stays stored unless removed for a sanctioned
  // reason (owner delete, retention expiry, inbox destruction).
  val I6_AckDurable = ghost.acked.forall(m => d1.msgs.get(m).st == "stored" or m.in(ghost.legit))
  // I6b: the stale-PENDING sweep only ever removes pending rows.
  val I6b_StaleOnlyPending = not(ghost.staleOnStored)
  // I7: not_found ("5.1.1 Address not found", HTTP 404) is answered only when the
  // inbox really is not live at the decision point (or within clock skew of expiry).
  val I7_NoFalseNotFound = not(ghost.falseNF)

  // Expected to FAIL (documented windows), used as witnesses that the window exists.
  // W1: no R2 object for a finalized (gone) inbox. DESIGN.md: late puts can land
  // after finalization; prefix reconciliation is the backstop.
  val W1_NoBlobAfterFinalize = r2.forall(m => d1.inboxes.get(d1.msgs.get(m).ibx).st != "gone")
  // W2: visible events are gap-free. DESIGN.md: deletion leaves gaps by design.
  val W2_VisibleGapFree = INBOXES.forall(i => {
    val vis = MSGS.filter(m => d1.msgs.get(m).ibx == i and d1.events.get(m) > 0).map(m => d1.events.get(m))
    vis == 1.to(vis.size())
  })

  // Coverage witnesses: each SHOULD be violated by simulation, proving the
  // simulator reaches acknowledged deliveries, finalization and reconciliation.
  val C1_NoAck = ghost.acked == Set()
  val C2_NoFinalize = INBOXES.forall(i => d1.inboxes.get(i).st != "gone")
  val C3_NoStaleSweep = CAUSES.exclude(Set("stale")).size() >= 0 and
    MSGS.forall(m => procs.rem.get(("stale", m)) == "idle")

  val Safety = and { I1_CountersMatch, I2_InboxQuota, I2_OwnerQuota, I3_TrackedBlobs,
                     I3_StoredHasBlob, I4_EventSeq, I5_NoStoreAfterDeath }
}

// Parameterizations. `main` is the general configuration.
module main {
  import inbox(SKEW = 1, MAXB = 2, MAXM = 2, MAXO = 3, MAXD = 2, FIXED = false,
                MSGS = Set("m1", "m2", "m3"), SIZE = Map("m1" -> 1, "m2" -> 1, "m3" -> 2), TMAX = 12).*
}
// Daily-cap study: storage quotas out of the way, MAX_DAILY_RECEIPTS = 1.
// Small configuration for EXHAUSTIVE explicit-state checking (TLC): two
// deliveries, clock bound 7 (enough for quiescence, stale sweep, A's expiry at 6).
// m1 + m2 = 3 bytes exceeds both the inbox (2) and owner (2) byte quotas.
module small {
  import inbox(SKEW = 1, MAXB = 2, MAXM = 2, MAXO = 2, MAXD = 1, FIXED = false,
               MSGS = Set("m1", "m2"), SIZE = Map("m1" -> 1, "m2" -> 2), TMAX = 7).*
}
module daily_skew1 {
  import inbox(SKEW = 1, MAXB = 9, MAXM = 9, MAXO = 9, MAXD = 1, FIXED = false,
                MSGS = Set("m1", "m2", "m3"), SIZE = Map("m1" -> 1, "m2" -> 1, "m3" -> 2), TMAX = 12).*
}
module daily_skew0 {
  import inbox(SKEW = 0, MAXB = 9, MAXM = 9, MAXO = 9, MAXD = 1, FIXED = false,
                MSGS = Set("m1", "m2", "m3"), SIZE = Map("m1" -> 1, "m2" -> 1, "m3" -> 2), TMAX = 12).*
}

// Deterministic scenarios (`quint test`). Each replays a specific interleaving
// against the same actions the model checker explores. SKEW = 0 for clarity:
// none of these hazards needs clock skew.
module scenarios {
  import inbox(SKEW = 0, MAXB = 2, MAXM = 2, MAXO = 3, MAXD = 2, FIXED = false,
                MSGS = Set("m1", "m2", "m3"), SIZE = Map("m1" -> 1, "m2" -> 1, "m3" -> 2), TMAX = 12).*

  // Shared prefix: m1 is delivered to B (no lifetime), reserved and put at t=0.
  action deliverUpToCommit(m: str, i: str): bool =
    Start(m, i, 0).then(Reserve(m, 0)).then(Check(m, 0)).then(PutIssue(m)).then(Land(m)).then(PutOk(m))

  // Mechanics sanity: the happy path stores, allocates seq 1, acknowledges.
  run happyPathTest =
    init.then(deliverUpToCommit("m1", "B")).then(Commit("m1")).then(LiveCheck("m1", 0))
      .expect(and { ghost.acked == Set("m1"), d1.msgs.get("m1").st == "stored",
                    d1.events.get("m1") == 1, Safety, I6_AckDurable })

  // Owner delete of an acknowledged message is sanctioned and decrements counters.
  run ownerDeleteTest =
    init.then(deliverUpToCommit("m1", "B")).then(Commit("m1")).then(LiveCheck("m1", 0))
      .then(OwnerDel("m1")).then(RemB1("owner", "m1")).then(RemR2("owner", "m1")).then(RemB2("owner", "m1"))
      .expect(and { d1.msgs.get("m1").st == "gone", d1.inboxes.get("B").bytes == 0,
                    r2 == Set(), Safety, I6_AckDurable })

  // HAZARD H1 (ack, then silent deletion). The put is slow: the stale-pending
  // sweep SELECTs m1 (line 827) while it is still pending, then the receiver's
  // commit batch marks it stored and allocates its event, then the sweep's
  // removeMessages batch 1 (line 303, no state predicate) marks the STORED row
  // deleting. The receiver's post-commit check (line 281) looks only at the
  // inbox, so it answers 200 / accepts the mail; the sweep then deletes it.
  run h1AckThenStaleDeleteTest =
    init.then(deliverUpToCommit("m1", "B"))
      .then(4.reps(_ => Tick))                      // put + batch took > quiesce
      .then(SelStale("m1", 0))                      // sweep picks pending m1
      .then(Commit("m1"))                           // receiver wins the race to 'stored'
      .then(RemB1("stale", "m1"))                   // sweep marks the stored row deleting
      .then(LiveCheck("m1", 0))                     // inbox is live -> 'stored' -> 200
      .then(RemR2("stale", "m1")).then(RemB2("stale", "m1"))
      .expect(and { ghost.acked == Set("m1"), d1.msgs.get("m1").st == "gone", r2 == Set(),
                    not(I6_AckDurable), not(I6b_StaleOnlyPending), Safety })

  // HAZARD H2 (false permanent not_found). Same slow put, but the sweep's batch 1
  // runs before the receiver's commit batch: the commit finds the row not
  // pending and the receiver answers "5.1.1 Address not found" / HTTP 404 for a
  // live inbox (lines 285-290, 757), a permanent SMTP rejection.
  run h2FalseNotFoundTest =
    init.then(deliverUpToCommit("m1", "B"))
      .then(4.reps(_ => Tick))
      .then(SelStale("m1", 0)).then(RemB1("stale", "m1"))
      .then(Commit("m1"))
      .expect(and { procs.recv.get("m1").pc == "nfdel", live(d1, "B", now),
                    not(I7_NoFalseNotFound), Safety })

  // WITNESS W1 (documented window): a put issued before destroy lands after
  // finalization. The object outlives the inbox row, but the durable
  // cleanup_prefixes record keeps it findable, and reconciliation removes it.
  run w1LateWriteAfterFinalizeTest =
    init.then(Start("m1", "B", 0)).then(Reserve("m1", 0)).then(Check("m1", 0)).then(PutIssue("m1"))
      .then(OwnerDestroy("B", 0))
      .then(SelDestroy("m1")).then(RemB1("destroy", "m1")).then(RemR2("destroy", "m1")).then(RemB2("destroy", "m1"))
      .then(CrashRecv("m1"))
      .then(3.reps(_ => Tick))
      .then(FinCheck("B", 0)).then(FinList("B")).then(FinRelist("B")).then(FinBatch("B"))
      .then(Land("m1"))
      .expect(and { d1.inboxes.get("B").st == "gone", r2 == Set("m1"),
                    not(W1_NoBlobAfterFinalize), I3_TrackedBlobs, Safety })
      .then(RecIdentify("B")).then(RecDelete("B"))
      .expect(and { r2 == Set(), W1_NoBlobAfterFinalize, Safety })

  // WITNESS W2 (documented): deleting the first of two events leaves a visible gap.
  run w2EventGapTest =
    init.then(deliverUpToCommit("m1", "B")).then(Commit("m1")).then(LiveCheck("m1", 0))
      .then(deliverUpToCommit("m2", "B")).then(Commit("m2")).then(LiveCheck("m2", 0))
      .then(OwnerDel("m1")).then(RemB1("owner", "m1")).then(RemR2("owner", "m1")).then(RemB2("owner", "m1"))
      .expect(and { d1.events.get("m2") == 2, d1.inboxes.get("B").seq == 2,
                    not(W2_VisibleGapFree), I4_EventSeq, Safety })

  // Expiry race: A expires at 6. A reservation at t=5 commits at t=6: denied by
  // the SQL LIVE predicate inside the commit batch; correct not_found.
  run expiryDuringCommitTest =
    init.then(5.reps(_ => Tick)).then(deliverUpToCommit("m1", "A")).then(Tick).then(Commit("m1"))
      .expect(and { procs.recv.get("m1").pc == "nfdel", d1.msgs.get("m1").st == "pending",
                    I7_NoFalseNotFound, I5_NoStoreAfterDeath, Safety })
}

// HAZARD H3 (daily cap): reserve() computes `today` from the JS clock (line 217)
// and line 236 sets `day = today` unconditionally, so a request carrying an
// OLDER day (JS clock behind, or timestamp computed before a delayed batch)
// resets the counter, and the next new-day request resets it again.
module scenarios_daily {
  import inbox(SKEW = 1, MAXB = 9, MAXM = 9, MAXO = 9, MAXD = 1, FIXED = false,
               MSGS = Set("m1", "m2", "m3"), SIZE = Map("m1" -> 1, "m2" -> 1, "m3" -> 2), TMAX = 12).*

  run h3DailyResetTest =
    init.then(4.reps(_ => Tick))                         // SQL time 4 = start of day 1
      .then(Start("m1", "B", 0)).then(Reserve("m1", 0))  // JS 4: day 1, count 1
      .then(Start("m2", "B", 0)).then(Reserve("m2", -1)) // JS 3: day 0 <> 1, so allowed; day := 0
      .then(Start("m3", "B", 0)).then(Reserve("m3", 0))  // JS 4: day 1 <> 0, so allowed; count := 1
      .expect(and { ghost.rday.get("m1") == 1, ghost.rday.get("m3") == 1,
                    not(I2_DailyCap), Safety })
}

// ------------------------------------------------------------ the fix (FIXED)
module fixed {
  import inbox(SKEW = 1, MAXB = 2, MAXM = 2, MAXO = 3, MAXD = 2, FIXED = true,
               MSGS = Set("m1", "m2", "m3"), SIZE = Map("m1" -> 1, "m2" -> 1, "m3" -> 2), TMAX = 12).*
}
module fixed_daily {
  import inbox(SKEW = 1, MAXB = 9, MAXM = 9, MAXO = 9, MAXD = 1, FIXED = true,
               MSGS = Set("m1", "m2", "m3"), SIZE = Map("m1" -> 1, "m2" -> 1, "m3" -> 2), TMAX = 12).*
}

// The same interleavings as H1-H3 above, against the fixed code.
module scenarios_fixed {
  import inbox(SKEW = 0, MAXB = 2, MAXM = 2, MAXO = 3, MAXD = 2, FIXED = true,
               MSGS = Set("m1", "m2", "m3"), SIZE = Map("m1" -> 1, "m2" -> 1, "m3" -> 2), TMAX = 12).*

  action deliverUpToCommit(m: str, i: str): bool =
    Start(m, i, 0).then(Reserve(m, 0)).then(Check(m, 0)).then(PutIssue(m)).then(Land(m)).then(PutOk(m))

  run happyPathFixedTest =
    init.then(deliverUpToCommit("m1", "B")).then(Commit("m1")).then(LiveCheck("m1", 0))
      .expect(and { ghost.acked == Set("m1"), d1.msgs.get("m1").st == "stored", Safety, I6_AckDurable })

  // H1 fixed: the sweep's guarded mark (state = 'pending') skips the stored row.
  run h1FixedTest =
    init.then(deliverUpToCommit("m1", "B")).then(4.reps(_ => Tick))
      .then(SelStale("m1", 0)).then(Commit("m1")).then(RemB1("stale", "m1"))
      .then(LiveCheck("m1", 0)).then(RemR2("stale", "m1"))
      .expect(and { ghost.acked == Set("m1"), d1.msgs.get("m1").st == "stored", r2 == Set("m1"),
                    procs.rem.get(("stale", "m1")) == "idle",
                    I6_AckDurable, I6b_StaleOnlyPending, Safety })

  // H2 fixed: the sweep legitimately removes the pending row first; the receiver
  // sees a live inbox and answers storage_failed (503 / throw), cleaning its object.
  run h2FixedTest =
    init.then(deliverUpToCommit("m1", "B")).then(4.reps(_ => Tick))
      .then(SelStale("m1", 0)).then(RemB1("stale", "m1"))
      .then(Commit("m1")).then(LiveCheck("m1", 0))
      .then(RemB1("recv", "m1")).then(RemR2("recv", "m1")).then(RemB2("recv", "m1")).then(NfDel("m1"))
      .expect(and { procs.recv.get("m1").pc == "sfail", r2 == Set(), I7_NoFalseNotFound, Safety })

  // A dead inbox still answers not_found (A expires at 6).
  run expiryDuringCommitFixedTest =
    init.then(5.reps(_ => Tick)).then(deliverUpToCommit("m1", "A")).then(Tick).then(Commit("m1"))
      .then(LiveCheck("m1", 0))
      .expect(and { procs.recv.get("m1").pc == "nfdel", I7_NoFalseNotFound, I5_NoStoreAfterDeath, Safety })
}

module scenarios_fixed_daily {
  import inbox(SKEW = 1, MAXB = 9, MAXM = 9, MAXO = 9, MAXD = 1, FIXED = true,
               MSGS = Set("m1", "m2", "m3"), SIZE = Map("m1" -> 1, "m2" -> 1, "m3" -> 2), TMAX = 12).*

  // H3 fixed: the day comes from the SQL clock, so the skewed second request counts
  // against day 1 and is refused, as is the third.
  run h3DailyFixedTest =
    init.then(4.reps(_ => Tick))
      .then(Start("m1", "B", 0)).then(Reserve("m1", 0))
      .then(Start("m2", "B", 0)).then(Reserve("m2", -1))
      .then(Start("m3", "B", 0)).then(Reserve("m3", 0))
      .expect(and { procs.recv.get("m2").pc == "rejected", procs.recv.get("m3").pc == "rejected",
                    I2_DailyCap, Safety })
}
