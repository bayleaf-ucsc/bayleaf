// The appends gate of prod-fanout.mjs, apart from the harness so it can be fed
// synthetic observations (test/append-stalls-test.mjs).
//
// The gate: no entry reaches the room, reaches a socket, or is acknowledged more than
// STALL ms late, for the main writer's entries and the witness writer's alike, on the
// sockets of both processes. Every late one is listed by writer, entry and leg.
//
// One exemption, and it needs positive evidence recorded by the stalled process itself:
// that process's event loop was held up, during the stall, for at least as long as the
// stall. Then the stall is the client's. What the other process saw is printed beside
// each stall as information and never changes the verdict: an entry arriving on time
// elsewhere shows the delay was not common to every recipient, not where it happened.
//
// Legs. Entries carry the writer's send time (t) and the room's timestamp (ts), taken
// when the room accepts the append, before it writes and broadcasts: so "room to socket"
// includes that work and is not a departure time. Both legs are measured as extra time
// over the fastest sample seen, which removes the constant difference between clocks
// (both processes run on one machine and share a clock). Acks are a round trip on one
// clock and are judged as they are.
//
// Input:
//   { STALL, W, acked,                       acked: main writer's entries the room acknowledged
//     main:    { sockets, closed, obs, acks, lag },
//     witness: null | { sockets, ready, closes, errors, probes, obs, acks, lag } }
//   obs:  [[writer 0 main | 1 witness, id, t, ts, received, socket], ...]
//   acks: [[id, sentAt, ackedAt], ...]       that process's own writer
//   lag:  [[at, lateMs], ...]                event-loop samples that ran late
// Output: { verdict, lines, stalls }  verdict: "passed" | "passed-client" | "unplaced" | "incomplete"
const SLOP = 50;                                  // ms: sampler period and timestamp jitter
const least = (xs) => xs.reduce((m, x) => (x < m ? x : m), Infinity);
const pct = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };
const summary = (xs) => `n=${xs.length} p50=${Math.round(pct(xs, 0.5))} p95=${Math.round(pct(xs, 0.95))} p99=${Math.round(pct(xs, 0.99))} max=${Math.round(pct(xs, 1))} ms`;
const NAME = ["main writer", "witness writer"], PROC = ["this process", "the witness process"];

export function analyze({ STALL = 1000, W, acked, main, witness }) {
  const lines = [], faults = [], procs = [main, witness];
  const all = [...main.obs.map((o) => [...o, 0]), ...(witness?.obs ?? []).map((o) => [...o, 1])];       // + process
  const probesAcked = witness?.acks.length ?? 0;

  // --- is the record complete? Distinct entry ids per socket, never totals.
  const perSock = [new Map(), new Map()];        // process -> socket -> [Set of main ids, Set of probe ids]
  for (const [wr, id, , , , sock, proc] of all) { const m = perSock[proc]; if (!m.has(sock)) m.set(sock, [new Set(), new Set()]); m.get(sock)[wr].add(id); }
  const short = (proc, n, wr, want) => { let k = 0; for (let s = 0; s < n; s++) if ((perSock[proc].get(s)?.[wr].size ?? 0) < want) k++; return k; };
  const mainShort = short(0, main.sockets, 0, acked);
  if (mainShort) faults.push(`${mainShort} of ${main.sockets} sockets here are short of the ${acked} acked entries`);
  if (main.closed) faults.push(`${main.closed} sockets here closed`);
  if (main.acks.length < acked) faults.push(`${acked - main.acks.length} acks were not timed`);
  if (!W) faults.push("no witness process ran");
  else if (!witness) faults.push("the witness's record was not collected");
  else {
    if (witness.ready !== W || witness.sockets !== W) faults.push(`${witness.ready}/${W} witness sockets became ready`);
    if (witness.closes.length) faults.push(`${witness.closes.length} witness sockets closed`);
    if (witness.errors.length) faults.push(`witness sockets got errors ${JSON.stringify([...new Set(witness.errors)])}`);
    const ws = short(1, W, 0, acked); if (ws) faults.push(`${ws} of ${W} witness sockets are short of the ${acked} acked entries (distinct ids)`);
    if (!witness.probes || probesAcked < witness.probes) faults.push(`the witness's writer sent ${witness.probes} entries and ${probesAcked} were acked`);
    const pm = short(0, main.sockets, 1, probesAcked), pw = short(1, W, 1, probesAcked);
    if (pm || pw) faults.push(`the witness writer's ${probesAcked} acked entries are missing on ${pm} sockets here and ${pw} witness sockets`);
  }
  if (W) lines.push(`witness: ${witness ? `${witness.ready}/${W} sockets ready, ${witness.closes.length} closed; its writer sent ${witness.probes}, ${probesAcked} acked` : "no record"}; ${faults.length ? `INCOMPLETE: ${faults.join("; ")}` : `complete: every socket of both processes has all ${acked} + ${probesAcked} entries`}`);
  else if (faults.length) lines.push(`record INCOMPLETE: ${faults.join("; ")}`);

  // --- the two legs, as extra over the fastest sample
  const upOf = new Map();                         // "writer id" -> [writer, id, t, ts - t]
  for (const [wr, id, t, ts] of all) upOf.set(`${wr} ${id}`, [wr, id, t, ts - t]);
  const upMin = least([...upOf.values()].map((u) => u[3])), downMin = least(all.map((o) => o[4] - o[3]));
  for (const wr of [0, 1]) { const xs = [...upOf.values()].filter((u) => u[0] === wr).map((u) => u[3] - upMin); if (xs.length) lines.push(`writer to room, extra over the fastest, ${NAME[wr]}: ${summary(xs)}`); }
  for (const proc of [0, 1]) { const xs = all.filter((o) => o[6] === proc).map((o) => o[4] - o[3] - downMin); if (xs.length) lines.push(`room to socket, extra over the fastest (the room's write and broadcast included), ${PROC[proc]}: ${summary(xs)}`); }
  for (const proc of [0, 1]) { const xs = (procs[proc]?.acks ?? []).map((a) => a[2] - a[1]); if (xs.length) lines.push(`ack round trip, ${NAME[proc]}: ${summary(xs)}`); }

  // --- every stall, by writer, entry and leg
  const stalls = [];
  for (const [wr, id, t, up] of upOf.values()) if (up - upMin > STALL) stalls.push({ writer: wr, id, leg: "writer to room", ms: up - upMin, proc: wr, from: t, to: t + (up - upMin) });
  const down = new Map();                         // "writer id process" -> { ms, n, to }
  for (const [wr, id, , ts, recv, , proc] of all) { const x = recv - ts - downMin; if (x > STALL) { const k = `${wr} ${id} ${proc}`, d = down.get(k) ?? { wr, id, proc, ms: 0, n: 0, to: 0 }; d.n++; if (x > d.ms) d.ms = x, d.to = recv; down.set(k, d); } }
  for (const d of down.values()) stalls.push({ writer: d.wr, id: d.id, leg: `room to socket, ${d.n} sockets of ${PROC[d.proc]}`, ms: d.ms, proc: d.proc, from: d.to - d.ms, to: d.to, down: true });
  for (const proc of [0, 1]) for (const [id, sentAt, ackedAt] of procs[proc]?.acks ?? []) if (ackedAt - sentAt > STALL) stalls.push({ writer: proc, id, leg: "ack", ms: ackedAt - sentAt, proc, from: sentAt, to: ackedAt });

  // --- place each: client side only if that process's own event loop was held up that long, then
  for (const s of stalls) {
    const lag = Math.max(0, ...(procs[s.proc]?.lag ?? []).filter(([at]) => at >= s.from - SLOP && at <= s.to + SLOP).map(([, late]) => late));
    s.lag = lag; s.client = lag + SLOP >= s.ms;
    // Information only: what the other process saw of the same entry.
    const other = 1 - s.proc, n = other ? W : main.sockets;
    if (s.down) { const late = down.get(`${s.writer} ${s.id} ${other}`)?.n ?? 0, saw = [...(perSock[other]?.values() ?? [])].filter((sets) => sets[s.writer].has(s.id)).length;
      s.info = !procs[other] ? "the other process left no record" : `${PROC[other]} had it on time on ${saw - late} of ${n} sockets, late on ${late}${saw < n ? `, did not see it on ${n - saw}` : ""}`; }
    else s.info = "";
  }
  stalls.sort((a, b) => a.from - b.from);
  for (const s of stalls) lines.push(`  stall: ${NAME[s.writer]} entry ${s.id}, ${s.leg}, ${Math.round(s.ms)} ms: ${s.client ? `client side (the event loop of ${PROC[s.proc]} was held up ${Math.round(s.lag)} ms during it)` : `unplaced (the event loop of ${PROC[s.proc]} was held up at most ${Math.round(s.lag)} ms during it)`}${s.info ? `; ${s.info}` : ""}`);

  const unplaced = stalls.filter((s) => !s.client).length, checked = `${acked} entries of the main writer and ${probesAcked} of the witness writer, on ${main.sockets} sockets here and ${witness?.sockets ?? 0} in the witness`;
  const verdict = faults.length ? "incomplete" : unplaced ? "unplaced" : stalls.length ? "passed-client" : "passed";
  lines.push(`stalls: ${stalls.length ? `${stalls.length} over ${STALL} ms, ${stalls.length - unplaced} client side, ${unplaced} unplaced` : `none over ${STALL} ms on either leg or in any ack`} (${checked})`);
  lines.push(`appends gate: ${{ passed: "PASSED, no stall", "passed-client": "PASSED, every stall shown to be this client's", unplaced: `NOT PASSED, ${unplaced} stalls unplaced`, incomplete: "NOT PASSED, the record is incomplete" }[verdict]}`);
  return { verdict, lines, stalls };
}
