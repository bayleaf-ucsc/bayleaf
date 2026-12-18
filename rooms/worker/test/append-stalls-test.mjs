// The appends gate on synthetic observations (no server). Run by `npm test`.
import { analyze } from "./append-stalls.mjs";
let failures = 0;
const check = (ok, msg) => { console.log(`${ok ? "ok  " : "FAIL"} ${msg}`); if (!ok) failures++; };
// A clean record: 190 sockets here, 10 in the witness, 40 main entries and 4 probes, 5 ms each leg.
// The room's clock runs 3,000 ms ahead of the client's, as a real one may.
function record({ mainN = 190, W = 10, entries = 40, probes = 4 } = {}) {
  const T = 1_780_000_000_000, OFF = 3000, main = { sockets: mainN, closed: 0, obs: [], acks: [], lag: [] }, witness = { sockets: W, ready: W, closes: [], errors: [], probes, obs: [], acks: [], lag: [] };
  const add = (wr, id, t) => { for (let s = 0; s < mainN; s++) main.obs.push([wr, id, t, t + OFF + 5, t + 10, s]); for (let s = 0; s < W; s++) witness.obs.push([wr, id, t, t + OFF + 5, t + 10, s]); };
  for (let k = 0; k < entries; k++) { add(0, k, T + k * 20); main.acks.push([k, T + k * 20, T + k * 20 + 8]); }
  for (let p = 1; p <= probes; p++) { add(1, p, T + p * 200); witness.acks.push([p, T + p * 200, T + p * 200 + 8]); }
  return { STALL: 1000, W, acked: entries, main, witness, T, OFF };
}
const run = (name, r, want) => { const out = analyze(r); console.log(`\n--- ${name}`); for (const l of out.lines.filter((l) => /stall|witness:|appends gate|INCOMPLETE/.test(l))) console.log(`    ${l}`); check(out.verdict === want, `${name}: ${out.verdict}`); return out; };

run("1. nothing late", record(), "passed");

// The reviewer's first case: a complete witness whose own writer reached the room 2,100 ms late.
let r = record(); for (const o of [...r.main.obs, ...r.witness.obs]) if (o[0] === 1 && o[1] === 2) { o[3] += 2100; o[4] += 2100; }
r.witness.acks[1][2] += 2100;
run("2. complete witness, its writer's entry 2,100 ms late to the room", r, "unplaced");

// The reviewer's second case: on one witness socket a duplicate stands in for a missing entry (totals unchanged).
r = record(); { const i = r.witness.obs.findIndex((o) => o[0] === 0 && o[1] === 7 && o[5] === 3); r.witness.obs[i] = [...r.witness.obs.find((o) => o[0] === 0 && o[1] === 8 && o[5] === 3)]; }
run("3. a duplicate replacing a missing entry on one witness socket", r, "incomplete");

// The reviewer's third case: an incomplete witness (one socket closed) and a delay only it saw.
r = record(); r.witness.closes.push([4, 1006]); for (const o of r.witness.obs) if (o[0] === 0 && o[1] === 12) o[4] += 1800;
const three = run("4. incomplete witness with a witness-only delay", r, "incomplete");
check(three.stalls.length === 1 && !three.stalls[0].client, "   and its stall is listed, unplaced");

// A stall in this process with its own event loop held up for as long: the client's.
r = record(); for (const o of r.main.obs) if (o[0] === 0 && o[1] === 20) o[4] += 2500;
r.main.acks[20][2] += 2500; r.main.lag.push([r.T + 20 * 20 + 2500, 2490]);
const five = run("5. this process frozen 2.5 s (its own lag sample says so)", r, "passed-client");
check(five.stalls.length === 2 && five.stalls.every((s) => s.client), "   the delivery and the ack are both placed client side");

// The same delay with no lag recorded: the witness had it on time, and that does not place it.
r = record(); for (const o of r.main.obs) if (o[0] === 0 && o[1] === 20) o[4] += 2500;
const six = run("6. the same delay here with no lag recorded, on time in the witness", r, "unplaced");
check(/had it on time on 10 of 10/.test(six.lines.join("\n")), "   the witness's view is printed as information");

// A lag sample too short, or at another time, is not evidence.
r = record(); for (const o of r.main.obs) if (o[0] === 0 && o[1] === 20) o[4] += 2500; r.main.lag.push([r.T + 20 * 20 + 2500, 900], [r.T + 60_000, 5000]);
run("7. a stall of 2.5 s with 0.9 s of lag during it and 5 s of lag a minute later", r, "unplaced");

// Late on every socket of both processes.
r = record(); for (const o of [...r.main.obs, ...r.witness.obs]) if (o[0] === 0 && o[1] === 30) o[4] += 4000;
run("8. an entry 4 s late on every socket of both processes", r, "unplaced");

// A writer's entries late to the room, and a late ack.
r = record(); for (const o of [...r.main.obs, ...r.witness.obs]) if (o[0] === 0 && o[1] === 5) { o[3] += 3000; o[4] += 3000; }
run("9. the main writer's entry 3 s late to the room", r, "unplaced");
r = record(); r.main.acks[9][2] += 1500;
run("10. an ack 1.5 s late", r, "unplaced");

// Missing pieces.
r = record(); r.witness = null; run("11. the witness's record was not collected", r, "incomplete");
r = record({ W: 0 }); r.witness = null; run("12. no witness at all", r, "incomplete");
r = record(); r.witness.acks.pop(); run("13. a witness entry never acked", r, "incomplete");
r = record(); r.main.obs = r.main.obs.filter((o) => !(o[0] === 0 && o[1] === 3 && o[5] === 100)); run("14. one socket here missing one entry", r, "incomplete");
r = record(); r.main.obs = r.main.obs.filter((o) => !(o[0] === 1 && o[1] === 2 && o[5] === 7)); run("15. one socket here missing one of the witness writer's entries", r, "incomplete");
console.log(failures ? `\n${failures} failed` : "\nappend stalls: all passed");
process.exit(failures ? 1 : 0);
