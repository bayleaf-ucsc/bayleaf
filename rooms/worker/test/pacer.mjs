// The harness's presence pacing on a hand-set clock (no server). Run by `npm test`.
import { Pacer } from "./presence-pacer.mjs";
let failures = 0;
const check = (ok, msg) => { console.log(`${ok ? "ok  " : "FAIL"} ${msg}`); if (!ok) failures++; };
// A clock with timers: advance(ms) fires what falls due, in order.
function world(opts) {
  let t = 0, id = 0; const timers = new Map(), sent = [];
  const p = new Pacer({ ...opts, send: (kind) => sent.push([t, kind]), now: () => t,
    setTimer: (fn, ms) => { timers.set(++id, [t + Math.max(0, ms), fn]); return id; }, clearTimer: (i) => timers.delete(i) });
  const advance = (ms) => { const end = t + ms; for (;;) { const due = [...timers].filter(([, [at]]) => at <= end).sort((a, b) => a[1][0] - b[1][0])[0]; if (!due) break; timers.delete(due[0]); t = due[1][0]; due[1][1](); } t = end; };
  return { p, sent, advance, timers, get t() { return t; } };
}
const show = (sent) => sent.map(([t, k]) => `${t}:${k}`).join(" ");

let w = world({ gap: 200 });
w.p.made(); w.advance(200); w.p.made();
check(show(w.sent) === "0:0 200:0", "with no refusal, states go out as they are made");

w = world({ gap: 200 });
w.p.made(); w.p.refused(220); w.advance(100); w.p.made(); w.advance(100); w.p.made(); w.advance(400);
check(show(w.sent) === "0:0 220:1" && w.p.waited === 2, `after a refusal nothing is sent until retry_after, then one retry (${show(w.sent)})`);

w = world({ gap: 200 });
w.p.made(); w.p.refused(220); w.advance(220); w.advance(50); w.p.made(); w.advance(100); w.p.made(); w.advance(400);
check(show(w.sent) === "0:0 220:1 420:2", `a state made right after the retry waits a full interval, and only one goes out (${show(w.sent)})`);

w = world({ gap: 200 });
w.p.made(); w.p.refused(220); w.advance(100); w.p.refused(400); w.advance(600);
check(show(w.sent) === "0:0 500:1" && w.timers.size === 0, `a second refusal while waiting moves the one retry to the later deadline (${show(w.sent)})`);

w = world({ gap: 200 });
w.p.made(); w.p.refused(220); w.advance(100); w.p.refused(50); w.advance(600);
check(show(w.sent) === "0:0 220:1", `a second refusal with an earlier deadline does not bring the retry forward (${show(w.sent)})`);

w = world({ gap: 200 });
w.p.made(); w.p.refused(220); w.advance(220); w.advance(50); w.p.made(); w.advance(20); w.p.refused(300); w.advance(1000);
check(show(w.sent) === "0:0 220:1 590:1", `a refusal while a late state is pending turns it into one retry at the later deadline, not two sends (${show(w.sent)})`);

w = world({ gap: 200 });
w.p.made(); w.p.refused(220); w.advance(220); w.p.refused(220); w.advance(1000);
const gaps = w.sent.slice(1).map(([t], i) => t - w.sent[i][0]);
check(show(w.sent) === "0:0 220:1 440:1" && gaps.every((g) => g >= 200), `a retry that is itself refused is retried once, never closer than the interval (${show(w.sent)})`);

w = world({ gap: 200 });
for (let k = 0; k < 50; k++) { w.p.made(); if (k % 7 === 3) w.p.refused(220); if (k % 11 === 5) w.p.refused(90); w.advance(100); }
w.advance(2000);
const after = w.sent.map(([t], i) => (i ? t - w.sent[i - 1][0] : Infinity)), late = w.sent.map(([, k], i) => (k ? after[i] : Infinity));
check(Math.min(...late) >= 200 && w.timers.size === 0, `under a mix of states and refusals no retry or late send ever follows another send by less than the interval (least ${Math.min(...late)} ms)`);

w = world({ gap: 200, pause: false });
w.p.made(); w.p.refused(220); w.advance(100); w.p.made(); w.p.refused(220); w.advance(100); w.p.made(); w.advance(400);
check(show(w.sent) === "0:0 100:0 200:0 220:1", `pause off (the 2026-12-17 behaviour): the cadence continues and one retry rides on top (${show(w.sent)})`);
console.log(failures ? `\n${failures} failed` : "\npacer: all passed");
process.exit(failures ? 1 : 0);
