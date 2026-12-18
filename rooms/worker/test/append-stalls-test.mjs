// The appends gate on synthetic records (no server). Run by `npm test`.
// Only the first case may pass: every other one is a way the gate was, or could be, fooled.
import { analyze } from "./append-stalls.mjs";
let failures = 0;
const check = (ok, msg) => { console.log(`${ok ? "ok  " : "FAIL"} ${msg}`); if (!ok) failures++; };
// A clean record: 190 sockets here, 10 in the witness, 100 main entries over 20 s and a witness
// entry every second, 5 ms each leg. The room's clock runs 3,000 ms ahead of the clients'.
function record({ mainN = 190, W = 10, entries = 100, span = 20_000 } = {}) {
  const T = 1_780_000_000_000, OFF = 3000, main = { sockets: mainN, closed: 0, sent: [], acks: [], obs: [], lag: [] }, witness = { sockets: W, ready: W, closes: [], errors: [], sent: [], acks: [], obs: [], lag: [] };
  const add = (wr, id, t) => { for (let s = 0; s < mainN; s++) main.obs.push([wr, id, t, t + OFF + 5, t + 10, s]); for (let s = 0; s < W; s++) witness.obs.push([wr, id, t, t + OFF + 5, t + 10, s]); };
  for (let k = 0; k < entries; k++) { const t = T + k * (span / entries); main.sent.push([k, t]); main.acks.push([k, t + 8]); add(0, k, t); }
  for (let p = 1; p * 1000 < span; p++) { const t = T + p * 1000; witness.sent.push([p, t]); witness.acks.push([p, t + 8]); add(1, p, t); }
  return { STALL: 1000, W, span, main, witness, T };
}
const both = (r) => [...r.main.obs, ...r.witness.obs];
let n = 0;
function run(name, r, want) {
  const out = analyze(r);
  console.log(`\n--- ${++n}. ${name}`);
  for (const l of out.lines.filter((l) => /stall|identity|appends gate/.test(l))) console.log(`    ${l}`);
  check(out.verdict === want, `${name}: ${out.verdict}`);
  return out;
}
let r;
run("nothing late, everything accounted for", record(), "passed");

// --- stalls: none is excused, whatever the lag samples or the other process say
r = record(); for (const o of both(r)) if (o[0] === 1 && o[1] === 2) { o[3] += 2100; o[4] += 2100; } r.witness.acks[1][1] += 2100;
run("complete witness, its writer's entry 2,100 ms late to the room (review)", r, "stalled");
r = record(); for (const o of r.main.obs) if (o[0] === 0 && o[1] === 20) o[4] += 2500; r.main.acks[20][1] += 2500; r.main.lag.push([r.main.sent[20][1] + 2500, 2490]);
const frozen = run("this process frozen 2.5 s, its own lag sample covering the stall", r, "stalled");
check(/blocked for 24\d\d ms of it/.test(frozen.lines.join("\n")), "   the lag is printed beside the stall, as information");
r = record(); for (const o of r.main.obs) if (o[0] === 0 && o[1] === 20) o[4] += 1500; r.main.lag.push([r.main.sent[20][1] - 10, 1500]);
run("a 1,500 ms stall with 1,500 ms of lag that ended before the send (review)", r, "stalled");
r = record(); for (const o of r.main.obs) if (o[0] === 0 && o[1] === 20) o[4] += 1500; r.main.lag.push([r.main.sent[20][1] + 100, 1500]);
run("a 1,500 ms stall with 1,500 ms of lag overlapping it by 100 ms (review)", r, "stalled");
r = record(); for (const o of r.main.obs) if (o[0] === 0 && o[1] === 20) o[4] += 2500;
const seenElsewhere = run("a 2.5 s delay here with no lag, on time in the witness", r, "stalled");
check(/the witness process had it within 1000 ms on 10 of 10 sockets/.test(seenElsewhere.lines.join("\n")), "   the witness's view is printed, as information");
r = record(); for (const o of r.witness.obs) if (o[0] === 0 && o[1] === 12) o[4] += 1800;
run("a delay only the witness saw", r, "stalled");
r = record(); for (const o of both(r)) if (o[0] === 0 && o[1] === 30) o[4] += 4000;
run("an entry 4 s late on every socket of both processes", r, "stalled");
r = record(); for (const o of both(r)) if (o[0] === 0 && o[1] === 5) { o[3] += 3000; o[4] += 3000; }
run("the main writer's entry 3 s late to the room", r, "stalled");
r = record(); r.main.acks[9][1] += 1500;
run("an ack 1.5 s late", r, "stalled");

// --- identity
r = record(); { const i = r.witness.obs.findIndex((o) => o[0] === 0 && o[1] === 7 && o[5] === 3); r.witness.obs[i] = [...r.witness.obs.find((o) => o[0] === 0 && o[1] === 8 && o[5] === 3)]; }
run("a duplicate replacing a missing entry on one witness socket (review)", r, "identity");
r = record(); r.witness.closes.push([4, 1006]); for (const o of r.witness.obs) if (o[0] === 0 && o[1] === 12) o[4] += 1800;
run("a witness socket closed, and a delay only the witness saw (review)", r, "identity");
r = record(); r.main.acks[40] = [...r.main.acks[41]];
run("a duplicate ack replacing a missing one (review)", r, "identity");
r = record(); for (const o of r.main.obs) if (o[0] === 0 && o[1] === 33 && o[5] === 50) o[1] = 9999;
run("an unrelated id delivered in place of an expected one (review)", r, "identity");
r = record(); r.main.acks.splice(60, 1);
run("an ack missing, with nothing else adjusted (review)", r, "identity");
r = record(); r.main.acks.splice(60, 1); r.main.obs = r.main.obs.filter((o) => !(o[0] === 0 && o[1] === 60)); r.witness.obs = r.witness.obs.filter((o) => !(o[0] === 0 && o[1] === 60));
run("an entry sent and never acked or delivered anywhere", r, "identity");
r = record(); r.witness.sent = r.witness.sent.slice(0, 1); r.witness.acks = r.witness.acks.slice(0, 1); for (const p of [r.main, r.witness]) p.obs = p.obs.filter((o) => o[0] === 0 || o[1] === 1);
run("a single witness entry standing for 1/s over 20 s (review)", r, "identity");
r = record(); r.witness.sent[5][1] += 2600; r.witness.acks[5][1] += 2600; for (const o of both(r)) if (o[0] === 1 && o[1] === 6) { o[2] += 2600; o[3] += 2600; o[4] += 2600; }
run("the witness's writer pausing for 3.6 s", r, "identity");
r = record(); r.main.acks[3][1] = NaN;
run("an ack with no time", r, "identity");
r = record(); r.main.acks[3][1] = r.main.sent[3][1] - 5;
run("an ack timed before its send", r, "identity");
r = record(); r.main.obs.push([0, 12345, r.T, r.T + 3005, r.T + 10, 4]);
run("an extra entry nobody sent, on one socket", r, "identity");
r = record(); r.main.obs.push([...r.main.obs[0]]);
run("an entry delivered twice on one socket", r, "identity");
r = record(); r.main.obs = r.main.obs.filter((o) => !(o[0] === 1 && o[1] === 2 && o[5] === 7));
run("one socket here missing one of the witness writer's entries", r, "identity");
r = record(); r.witness.acks.pop();
run("a witness entry never acked", r, "identity");
r = record(); r.main.closed = 1;
run("a socket here closed", r, "identity");

r = record(); r.main.sent[3][1] = NaN;
run("a send with no time", r, "identity");
r = record(); r.witness.sent = r.witness.sent.slice(0, 10); r.witness.acks = r.witness.acks.slice(0, 10); for (const p of [r.main, r.witness]) p.obs = p.obs.filter((o) => o[0] === 0 || o[1] <= 10);
run("the witness's writer at 1/s for the first half only", r, "identity");

// --- no witness record: every reason is still named, and what this process saw must agree with itself
r = record(); r.witness = null;
const alone = run("the witness's record was not collected, nothing else wrong", r, "harness");
check(/appends gate: NOT PASSED: no witness record/.test(alone.lines.join("\n")) && !/repeat/i.test(alone.lines.join("\n")) && !/not among them/.test(alone.lines.join("\n")),
  "   not passed, nothing about repeating, and the witness writer's entries seen here are not counted as extras");
r = record({ W: 0 }); r.witness = null; run("no witness at all, nothing else wrong", r, "harness");
r = record(); r.witness = null; r.main.acks[50][1] += 2200;
const hidden = run("no witness record and a main ack 2,208 ms late (review)", r, "stalled");
check(/NOT PASSED: 1 stalls; no witness record/.test(hidden.lines.join("\n")), "   both reasons are named");
r = record(); r.witness = null; r.main.acks.splice(60, 1);
run("no witness record and a missing main ack (review)", r, "identity");
r = record(); r.witness = null; for (const o of r.main.obs) if (o[0] === 1 && o[1] === 4) o[4] += 3000;
run("no witness record and one of its entries 3 s late to the sockets here", r, "stalled");
r = record(); r.witness = null; r.main.obs.push([...r.main.obs.find((o) => o[0] === 1 && o[1] === 6 && o[5] === 42)]);
const dup = run("no witness record and one of its entries delivered twice on one socket here (review)", r, "identity");
check(/disagree about the witness writer's entries/.test(dup.lines.join("\n")), "   established from this process's record alone");
r = record(); r.witness = null; r.main.obs = r.main.obs.filter((o) => !(o[0] === 1 && o[1] === 6 && o[5] === 42));
run("no witness record and one of its entries missing on one socket here while 189 had it (review)", r, "identity");
r = record(); r.main.acks.splice(60, 1); r.main.acks[10][1] += 1800;
const two = run("a missing ack and a late ack together", r, "identity");
check(/identity not met; 1 stalls/.test(two.lines.join("\n")), "   both are named in the gate line");
console.log(failures ? `\n${failures} failed` : `\nappends gate: all ${n} cases as expected (1 passes, ${n - 1} do not)`);
process.exit(failures ? 1 : 0);
