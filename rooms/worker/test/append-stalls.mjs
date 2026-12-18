// The appends gate of prod-fanout.mjs, apart from the harness so it can be fed
// synthetic records (test/append-stalls-test.mjs). It has no exemptions.
//
// 1. Identity. For each writer (the main process's, and the witness process's at a
//    claimed 1/s): exactly one finite, timed ack for every id it sent, and on every
//    socket of both processes exactly the acked ids, each once: none missing, none
//    extra, none twice. The witness's send times must show its claimed cadence.
// 2. Time. No entry reaches the room, reaches a socket, or is acknowledged more than
//    STALL ms late. Every late one is listed by writer, entry and leg.
// Anything else is NOT PASSED. Beside each stall two things are printed as information
// and change nothing: how long that process's own event loop was blocked during the
// stall, and what the other process saw of the same entry. Neither places a stall:
// the harness has been wrong each time it tried, and the operator's rule says what
// follows a stall (QUALIFICATION.md, "Limiter rerun").
//
// Clocks. Every client time is that process's monotonic clock (performance.timeOrigin
// + performance.now()), so a wall-clock step cannot make or hide a stall. Entries carry
// the writer's send time (t) and the room's timestamp (ts), taken when the room accepts
// the append, before it writes and broadcasts: "room to socket" includes that work and
// is not a departure time. Each leg is extra time over the fastest sample of the same
// writer (to the room) or the same process (to a socket), which removes the constant
// differences between the three clocks. Acks are one process's own round trip.
//
// Input:
//   { STALL, W, span,                span: ms over which the main writer sent
//     main:    { sockets, closed, sent, acks, obs, lag },
//     witness: null | { sockets, ready, closes, errors, sent, acks, obs, lag } }
//   sent: [[id, at], ...]            acks: [[id, ackedAt], ...]   (that process's writer; the
//                                    round trip is ackedAt less that id's own sent time)
//   obs:  [[writer 0 main | 1 witness, id, t, ts, received, socket], ...]
//   lag:  [[at, lateMs], ...]        event-loop samples that ran late: blocked from at - lateMs to at
// Output: { verdict, lines, stalls, faults }
//   verdict: "passed" | "identity" | "stalled" | "harness"
// The gate line reads PASSED or NOT PASSED with every reason. Nothing here says whether a
// run may be run again: a later run never replaces this one (QUALIFICATION.md).
// With no witness record the witness writer's sends and acks are unknown, not empty. Its
// entries seen here are then judged by what this record alone can establish: every socket
// of this process must hold the same set of them, each once; and they are judged for time.
const least = (xs) => xs.reduce((m, x) => (x < m ? x : m), Infinity);
const pct = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };
const summary = (xs) => `n=${xs.length} p50=${Math.round(pct(xs, 0.5))} p95=${Math.round(pct(xs, 0.95))} p99=${Math.round(pct(xs, 0.99))} max=${Math.round(pct(xs, 1))} ms`;
const NAME = ["main writer", "witness writer"], PROC = ["this process", "the witness process"];
const fin = Number.isFinite;

export function analyze({ STALL = 1000, W, span, main, witness }) {
  const lines = [], harness = [], faults = [], procs = [main, witness];
  if (!W) harness.push("no witness process ran");
  else if (!witness) harness.push("the witness's record was not collected");

  // --- identity: one finite, timed ack per sent id, for each writer
  const acked = [new Set(), new Set()], trips = [[], []];      // trips: [id, sentAt, ackedAt] of acks that count
  for (const wr of [0, 1]) {
    const p = procs[wr]; if (!p) continue;
    const sent = new Map(p.sent), seen = new Map();
    if (sent.size !== p.sent.length) faults.push(`${NAME[wr]}: ${p.sent.length - sent.size} ids were sent twice`);
    if ([...sent.values()].some((at) => !fin(at))) faults.push(`${NAME[wr]}: a send has no valid time`);
    for (const [id, ackedAt] of p.acks) {
      if (!sent.has(id)) { faults.push(`${NAME[wr]}: an ack for id ${id}, which it did not send`); continue; }
      const sentAt = sent.get(id);                       // the round trip is measured from the send itself, never from a time the ack carries
      if (!fin(sentAt) || !fin(ackedAt) || ackedAt < sentAt) { faults.push(`${NAME[wr]}: the ack for id ${id} has no valid time`); continue; }
      seen.set(id, (seen.get(id) ?? 0) + 1); trips[wr].push([id, sentAt, ackedAt]);
    }
    const twice = [...seen].filter(([, n]) => n > 1).length, none = [...sent.keys()].filter((id) => !seen.has(id)).length;
    if (twice) faults.push(`${NAME[wr]}: ${twice} ids were acked more than once`);
    if (none) faults.push(`${NAME[wr]}: ${none} of ${sent.size} sent ids have no ack`);
    for (const id of sent.keys()) if (seen.get(id) === 1) acked[wr].add(id);
  }
  // --- identity: on every socket of both processes, exactly the acked ids of each writer, each once
  const perSock = [new Map(), new Map()];        // process -> socket -> [Map id -> count, Map id -> count]
  const rows = [...main.obs.map((o) => [...o, 0]), ...(witness?.obs ?? []).map((o) => [...o, 1])];
  for (const [wr, id, t, ts, recv, sock, proc] of rows) {
    if (!fin(t) || !fin(ts) || !fin(recv)) { faults.push(`a delivery of ${NAME[wr]} id ${id} has no valid time`); continue; }
    const m = perSock[proc]; if (!m.has(sock)) m.set(sock, [new Map(), new Map()]);
    const c = m.get(sock)[wr]; c.set(id, (c.get(id) ?? 0) + 1);
  }
  for (const proc of [0, 1]) {
    const p = procs[proc]; if (!p) continue;
    for (const wr of [0, 1]) {
      if (!procs[wr]) {
        // No record of that writer, so no acked set to compare with. What this process saw must
        // still agree with itself: every socket holds the same ids of that writer, each once.
        const union = new Set(); for (let s = 0; s < p.sockets; s++) for (const id of perSock[proc].get(s)?.[wr].keys() ?? []) union.add(id);
        let lack = 0, twice = 0, bad = 0;
        for (let s = 0; s < p.sockets; s++) { const got = perSock[proc].get(s)?.[wr] ?? new Map(); let b = false; for (const id of union) if (!got.has(id)) lack++, b = true; for (const n of got.values()) if (n > 1) twice++, b = true; if (b) bad++; }
        if (bad) faults.push(`${bad} of ${p.sockets} sockets of ${PROC[proc]} disagree about the ${NAME[wr]}'s entries (${union.size} seen in all; ${lack} missing somewhere, ${twice} delivered twice)`);
        continue;
      }
      let missing = 0, extra = 0, twice = 0, bad = 0;
      for (let s = 0; s < p.sockets; s++) {
        const got = perSock[proc].get(s)?.[wr] ?? new Map(); let b = false;
        for (const id of acked[wr]) if (!got.has(id)) missing++, b = true;
        for (const [id, n] of got) { if (!acked[wr].has(id)) extra++, b = true; if (n > 1) twice++, b = true; }
        if (b) bad++;
      }
      if (bad) faults.push(`${bad} of ${p.sockets} sockets of ${PROC[proc]} do not hold exactly the ${acked[wr].size} acked entries of the ${NAME[wr]} (${missing} missing, ${extra} not among them, ${twice} delivered twice)`);
    }
    for (const s of perSock[proc].keys()) if (!(s >= 0 && s < p.sockets)) faults.push(`a delivery on socket ${s} of ${PROC[proc]}, which has ${p.sockets}`);
  }
  if (main.closed) faults.push(`${main.closed} sockets here closed`);
  if (witness) {
    if (witness.ready !== W || witness.sockets !== W) faults.push(`${witness.ready}/${W} witness sockets became ready`);
    if (witness.closes.length) faults.push(`${witness.closes.length} witness sockets closed`);
    if (witness.errors.length) faults.push(`witness sockets got errors ${JSON.stringify([...new Set(witness.errors)])}`);
    // The claimed cadence, from its own send times: about one a second for as long as the main writer sent.
    const at = witness.sent.map(([, a]) => a).sort((a, b) => a - b), gaps = at.slice(1).map((a, i) => a - at[i]), want = Math.floor(span / 1000) - 1;
    const covered = at.length ? at[at.length - 1] - at[0] : 0;          // from its first send to its last, against how long the main writer sent
    if (at.length < want || covered < span - 2500 || gaps.some((g) => !(g >= 500 && g <= 1500))) faults.push(`the witness's writer did not keep 1/s for the ${Math.round(span / 1000)} s the main writer sent: ${at.length} sends spanning ${Math.round(covered / 1000)} s${gaps.length ? `, gaps ${Math.round(Math.min(...gaps))} to ${Math.round(Math.max(...gaps))} ms` : ""}`);
  }
  lines.push(`identity: main writer sent ${main.sent.length}, ${acked[0].size} acked once each${witness ? `; witness writer sent ${witness.sent.length}, ${acked[1].size} acked once each; ${witness.ready}/${W} witness sockets ready, ${witness.closes.length} closed` : ""}; ${harness.length || faults.length ? `NOT MET: ${[...harness, ...faults].join("; ")}` : `met: every socket of both processes holds exactly those ${acked[0].size} + ${acked[1].size} entries, each once`}`);

  // --- time: each leg as extra over the fastest sample of the same writer or the same receiving process
  const good = rows.filter(([, , t, ts, recv]) => fin(t) && fin(ts) && fin(recv));
  const upOf = new Map();                         // "writer id" -> [writer, id, t, ts - t]
  for (const [wr, id, t, ts] of good) upOf.set(`${wr} ${id}`, [wr, id, t, ts - t]);
  const upMin = [0, 1].map((wr) => least([...upOf.values()].filter((u) => u[0] === wr).map((u) => u[3])));
  const downMin = [0, 1].map((proc) => least(good.filter((o) => o[6] === proc).map((o) => o[4] - o[3])));
  for (const wr of [0, 1]) { const xs = [...upOf.values()].filter((u) => u[0] === wr).map((u) => u[3] - upMin[wr]); if (xs.length) lines.push(`writer to room, extra over the fastest, ${NAME[wr]}: ${summary(xs)}`); }
  for (const proc of [0, 1]) { const xs = good.filter((o) => o[6] === proc).map((o) => o[4] - o[3] - downMin[proc]); if (xs.length) lines.push(`room to socket, extra over the fastest (the room's write and broadcast included), ${PROC[proc]}: ${summary(xs)}`); }
  for (const proc of [0, 1]) { const xs = trips[proc].map((a) => a[2] - a[1]); if (xs.length) lines.push(`ack round trip, ${NAME[proc]}: ${summary(xs)}`); }

  const stalls = [];
  for (const [wr, id, t, up] of upOf.values()) if (up - upMin[wr] > STALL) stalls.push({ writer: wr, id, leg: "writer to room", ms: up - upMin[wr], proc: wr, from: t, to: t + (up - upMin[wr]) });
  const down = new Map();                         // "writer id process" -> { ms, n, to }
  for (const [wr, id, , ts, recv, , proc] of good) { const x = recv - ts - downMin[proc]; if (x > STALL) { const k = `${wr} ${id} ${proc}`, d = down.get(k) ?? { wr, id, proc, ms: 0, n: 0, to: 0 }; d.n++; if (x > d.ms) d.ms = x, d.to = recv; down.set(k, d); } }
  for (const d of down.values()) stalls.push({ writer: d.wr, id: d.id, leg: `room to socket, ${d.n} sockets of ${PROC[d.proc]}`, ms: d.ms, proc: d.proc, from: d.to - d.ms, to: d.to, down: true });
  for (const proc of [0, 1]) for (const [id, sentAt, ackedAt] of trips[proc]) if (ackedAt - sentAt > STALL) stalls.push({ writer: proc, id, leg: "ack", ms: ackedAt - sentAt, proc, from: sentAt, to: ackedAt });
  stalls.sort((a, b) => a.from - b.from);
  for (const s of stalls) {
    // Information only. The longest stretch for which that process's event loop was blocked inside the stall's window.
    const blocked = Math.max(0, ...(procs[s.proc]?.lag ?? []).map(([at, late]) => Math.min(at, s.to) - Math.max(at - late, s.from)));
    const other = 1 - s.proc, n = other ? W : main.sockets;
    let saw = "";
    if (s.down && procs[other]) { const late = down.get(`${s.writer} ${s.id} ${other}`)?.n ?? 0, had = [...perSock[other].values()].filter((sets) => sets[s.writer].has(s.id)).length; saw = `; ${PROC[other]} had it within ${STALL} ms on ${had - late} of ${n} sockets, later on ${late}`; }
    lines.push(`  stall: ${NAME[s.writer]} entry ${s.id}, ${s.leg}, ${Math.round(s.ms)} ms (for information: the event loop of ${PROC[s.proc]} was blocked for ${Math.round(blocked)} ms of it${saw})`);
  }
  // Every reason is named. The verdict word is the first that applies: identity, then stalls, then the missing record.
  const verdict = faults.length ? "identity" : stalls.length ? "stalled" : harness.length ? "harness" : "passed";
  const said = [faults.length && "identity not met", stalls.length && `${stalls.length} stalls`, harness.length && `no witness record (${harness.join("; ")})`].filter(Boolean);
  lines.push(`stalls: ${stalls.length ? `${stalls.length} over ${STALL} ms` : `none over ${STALL} ms on either leg or in any ack`}`);
  lines.push(`appends gate: ${verdict === "passed" ? "PASSED" : `NOT PASSED: ${said.join("; ")}`}`);
  return { verdict, lines, stalls, faults: [...harness, ...faults] };
}
