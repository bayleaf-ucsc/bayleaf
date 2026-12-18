// The presence rate limiter, with a hand-set clock (no wrangler). Run by `npm test`.
import { gate } from "../src/presence-rate.js";
let failures = 0;
const check = (ok, msg) => { console.log(`${ok ? "ok  " : "FAIL"} ${msg}`); if (!ok) failures++; };
// Feed arrival times (ms); returns which were refused. A new socket's pts is 0.
function run(times, rate = 5, pts = 0) { const out = []; for (const now of times) { const g = gate(pts, now, rate); out.push(g.ok ? 0 : 1); if (g.ok) pts = g.pts; } return { out, pts }; }
const T = 1_780_000_000_000;
const at = (...ms) => ms.map((m) => T + m);

check(run(at(0, 0, 0, 0, 0)).out.join("") === "00000", "a new socket: five at once pass");
check(run(at(0, 0, 0, 0, 0, 0)).out.join("") === "000001", "the sixth at once is refused");
const full = run(at(0, 0, 0, 0, 0));
const refused = gate(full.pts, T, 5);
check(!refused.ok && refused.retry_after === 0.2 && gate(full.pts, T, 5).retry_after === 0.2, "a refusal says retry_after 0.2 s and leaves pts unchanged (asking twice gives the same answer)");
check(!gate(full.pts, T + 199, 5).ok && gate(full.pts, T + 200, 5).ok, "after the bucket is spent, 199 ms later is refused and 200 ms later is accepted");
check(run(at(0, 350, 400, 600)).out.join("") === "0000", "one message 150 ms late (arrivals 0, 350, 400, 600 ms) is not refused");
check(run(at(0, 200, 400, 600, 800, 1000, 1200, 1400, 1600, 1800, 2000)).out.every((r) => !r), "a steady 5/s is never refused");
check(run(at(0, 200, 800, 800, 800, 1000, 1800, 1800, 1800, 1800, 2000, 2200)).out.every((r) => !r), "a steady 5/s with three and then four arriving together is not refused");
check(run(at(0, 200, 1200, 1200, 1200, 1200, 1200, 1400)).out.every((r) => !r), "five arriving together after a one-second stall, then the next on time, are not refused");
const fast = run(Array.from({ length: 50 }, (_, k) => T + k * 100)).out;
check(fast.slice(0, 9).every((r) => !r) && fast.reduce((n, r) => n + r, 0) === 21, `at twice the rate the credit runs out and then about half are refused (${fast.reduce((n, r) => n + r, 0)} of 50)`);
check(run(at(0, 0, 0, 0, 0, 1000, 1000, 1000, 1000, 1000, 1000)).out.join("") === "00000000001", "a second idle refills the whole bucket, no more");
check(run(at(0, 0, 0, 0, 0), 5, T - 86_400_000).out.every((r) => !r) && run(at(0, 0, 0, 0, 0, 0), 5, T - 86_400_000).out[5] === 1, "an attachment restored after a long idle (an old pts) holds exactly one bucket");
check(run(at(0, 0, 0, 0, 0, 0), 5, T + 60_000).out.every((r) => r), "a pts ahead of the clock (the clock stepped back) refuses until the clock catches up, and never grants extra");
for (const rate of [1, 2, 3, 4, 5, 6, 7, 8, 10]) {
  const every = Math.round(1000 / rate), cap = Math.round(1000 / every), r = run(Array(cap + 1).fill(T), rate);
  check(r.out.slice(0, cap).every((x) => !x) && r.out[cap] === 1 && Number.isInteger(r.pts), `at ${rate}/s: ${cap} at once pass, the next is refused, and pts stays a whole number`);
}
const long = run(Array.from({ length: 100_000 }, (_, k) => T + k * 167), 6);
check(long.out.every((r) => !r) && long.pts === T + 100_000 * 167, "100,000 messages at the 6/s interval (167 ms): none refused, no drift");
console.log(failures ? `\n${failures} failed` : "\nlimiter: all passed");
process.exit(failures ? 1 : 0);
