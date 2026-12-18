// Deployed fan-out measurement (QUALIFICATION.md, "Deployed fan-out measurement").
//   set -a; . ~/.tokens/bayleaf-api; set +a; node test/prod-fanout.mjs [phase...]
// Phases (default: ramp appends presence audience coedit; quiet only when named):
//   ramp      fill one json room to MAX_SOCKETS_PER_ROOM, then one more (expect 429 room_busy)
//   appends   one writer at MAX_APPENDS_PER_SECOND over its socket, every socket listening
//   presence  every socket at the presence limit (5/s); a sample of sockets checks latency and that nothing is lost
//   audience  the audience-cursor deck: 150 presence-only phones + a read-only projector
//   coedit    12 y-bayleaf providers, one keystroke each per 500 ms
//   quiet     two sockets in an otherwise idle room, 30 appends and 30 presence changes at 2/s:
//             what this client and network cost on their own, to read the other phases against
// Synthetic rooms labelled "fanout test" with a one-day expiry, all deleted at the end.
// Latency is send-to-receive in one process (one clock) over the real network:
// laptop -> Cloudflare edge -> Durable Object -> edge -> laptop. One Node event
// loop parses every sampled frame, so the heaviest phases also measure the harness.
// Appends go over the socket: HTTP appends would spend the room's ACCEPT_LIMIT
// (1000 requests/minute) in 20 s at 50/s.
//
// Knobs (env): PRES_SOCKETS senders and PRES_MS send interval shrink the presence
// storm; PRES_MODE=legacy asks for one frame per peer change instead of batches;
// PRES_BYTES pads each state; SOCKETS fills the shared room below the socket limit.
// ROOMS_LOCAL=1 runs the same phases against `npm run dev` (:8791) through the dev
// owner shim: a measurement of frame counts and of the harness, never deployed
// evidence. Local workerd has no runtime overload shedding (no 1013). With
// ROOMS_BASE it reaches any deployment that has the shim (never production).
//
// For comparing two builds: SEED=n replays the same audience tap schedule. Every
// phase prints the client's event-loop lag, so a slow client is not read as a slow
// room. TRACE=file records every presence attempt of the storm (socket index,
// sequence number, resend flag, send time, buffered bytes) and sends index, number
// and flag beside the state as `trace`, which a Worker ignores unless it was built
// to time arrivals; if the deployment serves /owner/_trace/{room}, its arrival
// records are saved in the same file.
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { monitorEventLoopDelay } from "node:perf_hooks";
import http from "node:http";
import https from "node:https";
import * as Y from "yjs";
import { BayLeafRoomProvider } from "../client/y-bayleaf.js";
import { Pacer } from "./presence-pacer.mjs";

const LOCAL = process.env.ROOMS_LOCAL === "1";
const BASE = process.env.ROOMS_BASE ?? (LOCAL ? "http://localhost:8791" : "https://bayleaf-rooms.dev");
const API = LOCAL ? `${BASE}/owner` : process.env.ROOMS_API ?? "https://api.bayleaf.dev";
const KEY = LOCAL ? process.env.DEV_OWNER_TOKEN ?? "dev-owner" : process.env.BAYLEAF_API_KEY;
if (!KEY) throw new Error("BAYLEAF_API_KEY is not set");
const MODE = process.env.PRES_MODE === "legacy" ? undefined : "batch";   // ticket option; legacy sockets send none
const PHASES = process.argv.slice(2).length ? process.argv.slice(2) : ["ramp", "appends", "presence", "audience", "coedit"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(pred, ms) { const t = Date.now(); while (Date.now() - t < ms) { if (pred()) return true; await sleep(20); } return false; }
const pct = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };
const summary = (xs) => `n=${xs.length} p50=${pct(xs, 0.5)} p95=${pct(xs, 0.95)} p99=${pct(xs, 0.99)} max=${pct(xs, 1)} ms`;
const stamp = () => new Date().toISOString();
// Seeded schedule (mulberry32), so two builds can be given the same taps.
const SEED = process.env.SEED ? Number(process.env.SEED) : null;
let seedState = SEED ?? 0;
const rnd = SEED === null ? Math.random : () => { let z = (seedState += 0x6D2B79F5); z = Math.imul(z ^ (z >>> 15), z | 1); z ^= z + Math.imul(z ^ (z >>> 7), z | 61); return ((z ^ (z >>> 14)) >>> 0) / 4294967296; };
const loop = monitorEventLoopDelay({ resolution: 5 }); loop.enable();
const lag = (phase) => { console.log(`  client event-loop lag during ${phase}: p50=${(loop.percentile(50) / 1e6).toFixed(1)} p99=${(loop.percentile(99) / 1e6).toFixed(1)} max=${(loop.max / 1e6).toFixed(1)} ms`); loop.reset(); };
const TRACE = process.env.TRACE, attempts = [];      // [socket, number, resend 0|1, Date.now(), bufferedAmount]
const PAUSE = process.env.PRES_RESEND !== "cadence";
const GAP = Number(process.env.PRES_MS ?? 200);      // once refused, a socket's sends stay at least this far apart
// One presence state for socket c. Each socket has a Pacer (presence-pacer.mjs), which
// does after a `presence_rate` refusal what the guide tells builders: nothing until
// retry_after, then the newest state once, then a full interval before the next send.
// Sends are counted by kind: 0 as the state was made, 1 a retry after a refusal, 2 a
// state sent late after a wait. `waited` counts states made during a wait; all but the
// newest are superseded. PRES_RESEND=cadence restores the behaviour of the 2026-12-17
// records: a retry goes out and the regular sends never pause.
const sends = [0, 0, 0]; let waited = 0;
function pacer(c) {
  return (c.pacer ??= new Pacer({ gap: GAP, pause: PAUSE, send: (kind) => {
    const state = c.state;
    if (!state || c.ws.readyState !== 1) return;
    sends[kind]++;
    const trace = TRACE && c.index !== null ? { s: c.index, n: state.n, r: kind } : null;
    if (trace) attempts.push([c.index, state.n, kind, Date.now(), c.ws.bufferedAmount]);
    c.ws.send(JSON.stringify({ type: "presence", state, ...(trace && { trace }) }));
  } }));
}
function present(c, state) {
  c.state = state;
  if (c.ws.readyState !== 1) return false;
  const p = pacer(c), before = p.waited;
  p.made(); waited += p.waited - before;
  return true;
}
const sendsLine = () => `${sends[0]} as made, ${sends[2]} late after a wait, ${sends[1]} retries after a refusal; ${waited} states were made during a wait (${PAUSE ? "pause" : "PRES_RESEND=cadence: no pause"})`;

const owner = async (path, method = "GET", body) => {
  const r = await fetch(`${API}/rooms${path}`, { method, body: body && JSON.stringify(body),
    headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" } });
  return { status: r.status, body: await r.json().catch(() => null) };
};
const expires_at = new Date(Date.now() + 86400_000).toISOString();
const made = [];
async function room(codec = "json") {
  const r = await owner("", "POST", { label: "fanout test", codec, expires_at });
  if (r.status !== 201 && r.status !== 200) throw new Error(`create ${codec} room: ${r.status} ${r.body?.error}`);
  made.push(r.body.room_id);
  return r.body.room_id;
}
const creds = async (id, body) => (await owner(`/${id}/credentials`, "POST", body)).body.credentials;
const ticket = async (id, secret) => {
  const r = await fetch(`${BASE}/${id}/tickets`, { method: "POST", body: JSON.stringify({ presence: MODE }),
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" } });
  if (r.status !== 200 && r.status !== 201) throw Object.assign(new Error(`ticket ${r.status}`), { status: r.status });
  return (await r.json()).url;
};

// A socket that counts every frame and parses only when `parse` is set (the sample),
// except errors, which every socket counts and answers (see `present`).
function connect(url, parse, onFrame) {
  return new Promise((resolve) => {
    const ws = new WebSocket(url), c = { ws, frames: 0, ready: false, errors: {}, closed: null, state: null, index: null };
    ws.onmessage = (m) => {
      c.frames++;
      if (!parse && c.ready && !m.data.startsWith('{"type":"error"')) return;
      const f = JSON.parse(m.data);
      if (f.type === "ready") { c.ready = true; resolve(c); }
      else if (f.type === "error") {
        c.errors[f.error] = (c.errors[f.error] ?? 0) + 1;
        if (f.error === "presence_rate") pacer(c).refused(1000 * (f.retry_after ?? 0.2) + 20);
      }
      else onFrame?.(f, c);
    };
    ws.onclose = (e) => { c.closed = e.code; c.closedAt = Date.now(); c.reason = e.reason; resolve(c); };
    ws.onerror = () => resolve(c);
  });
}
async function fill(id, secret, n, { sample = n, onFrame } = {}) {
  const out = [];
  for (let i = 0; i < n; i += 20)                 // batches of 20: realistic join, gentle on ticket issuance
    out.push(...await Promise.all(Array.from({ length: Math.min(20, n - i) }, async (_, j) =>
      connect(await ticket(id, secret), i + j < sample, onFrame))));
  return out;
}
// Status and body of a WebSocket upgrade, without a client library that hides the 429.
const upgradeStatus = (url) => new Promise((resolve) => {
  const req = (url.startsWith("wss") ? https : http).get(url.replace(/^ws/, "http"), { headers: { Connection: "Upgrade", Upgrade: "websocket",
    "Sec-WebSocket-Version": "13", "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==" } });
  req.on("upgrade", (res, socket) => { socket.destroy(); resolve("101 (accepted, unexpected)"); });
  req.on("response", (res) => { let b = ""; res.on("data", (d) => (b += d)); res.on("end", () => resolve(`${res.statusCode} ${b}`)); });
  req.on("error", (e) => resolve(`error ${e.code}`));
});
const closeAll = (cs) => { for (const c of cs) try { c.ws.close(); } catch {} };
// Peer changes in a presence frame: a batch carries `peers`, a legacy frame one `peer`.
const changed = (f) => (f.type === "presence" ? f.peers ?? [f.peer] : []);

const limits = (await owner("/limits")).body;
const MAX = limits.max_sockets_per_room, RATE = limits.max_appends_per_second;
const FILL = Math.min(MAX, Number(process.env.SOCKETS ?? MAX));
console.log(`${stamp()} limits: sockets ${MAX}/room, appends ${RATE}/s, presence ${limits.presence.per_second}/s, rooms ${limits.rooms_used}/${limits.max_rooms}`);
// The limits above are the room's. What this run actually does is printed with each phase.
// Values are printed for the knobs; for anything that names a host, a file or a credential only the fact that it is set.
const overrides = ["SOCKETS", "PRES_SOCKETS", "PRES_MS", "PRES_BYTES", "PRES_MODE", "PRES_RESEND", "SEED", "WITNESS", "SELFTEST_STALL", "SELFTEST_WITNESS"].filter((k) => process.env[k] !== undefined).map((k) => `${k}=${process.env[k]}`)
  .concat(["TRACE", "ROOMS_BASE", "ROOMS_API"].filter((k) => process.env[k] !== undefined).map((k) => `${k} set`));
console.log(`  this run: ${LOCAL ? "a deployment with the dev owner shim (ROOMS_LOCAL), not production" : "production"}; phases ${PHASES.join(" ")}; ${overrides.length ? `overrides ${overrides.join(" ")}` : "no overrides"}`);

try {
  // --- ramp + appends + presence share one full room ------------------------------
  let full, id, w;
  if (PHASES.some((p) => ["ramp", "appends", "presence"].includes(p))) {
    id = await room();
    [w] = await creds(id, { role: "write", label: "fanout-w" });
    // Appends carry the writer's send time (t) and come back stamped by the room (ts),
    // so each delivery splits in two legs: writer to room (ts - t) and room to socket
    // (received - ts). The clocks differ by a constant, removed by taking each leg's
    // fastest sample as zero. `ts` is taken when the room accepts the append, before it
    // writes the entry and broadcasts it, so the second leg includes that work: it is
    // not a departure time. A witness process (WITNESS sockets, default 10 when appends
    // run in a full room) listens from outside this process and writes one entry a
    // second. A stall is called client side only on positive evidence from the witness;
    // without it, or without a complete witness record, it is unplaced.
    const entryLat = [], perSocket = new Map(), up = new Map(), sentAt = new Map(), probeSeen = [], downAll = [], downMax = new Map(), downSock = new Map();
    const onEntry = (f, c) => {
      const d = f.entry?.data; if (f.type !== "entry" || !d?.t) return;
      const now = Date.now(), ts = Date.parse(f.entry.ts);
      if (d.w) { if (c === full?.[0]) probeSeen.push([d.t, ts - d.t]); return; }
      entryLat.push(now - d.t); perSocket.set(c, (perSocket.get(c) ?? 0) + 1);
      up.set(d.k, ts - d.t); sentAt.set(d.k, d.t); downAll.push(now - ts);
      downMax.set(d.k, Math.max(downMax.get(d.k) ?? -Infinity, now - ts)); downSock.set(c, Math.max(downSock.get(c) ?? -Infinity, now - ts));
    };
    const W = PHASES.includes("appends") ? Math.max(0, Math.min(Number(process.env.WITNESS ?? 10), FILL - 1)) : 0;
    let t = Date.now();
    // Every socket parses entries (they're the subject); presence sampling happens later by count only.
    full = await fill(id, w.secret, FILL - W, { onFrame: onEntry });
    let witness = null, witnessOut = "", witnessReady = 0;
    const witnessLine = (after) => { const lines = witnessOut.slice(after).split("\n").filter((l) => l.trim().startsWith("{")); try { return JSON.parse(lines[lines.length - 1]); } catch { return null; } };
    if (W) {
      witness = spawn(process.execPath, [new URL("./fanout-witness.mjs", import.meta.url).pathname], { stdio: ["pipe", "pipe", "inherit"] });
      witness.stdout.setEncoding("utf8").on("data", (d) => (witnessOut += d));
      witness.stdin.write(JSON.stringify(await Promise.all(Array.from({ length: W }, () => ticket(id, w.secret)))) + "\n");   // tickets by stdin, never argv
      await until(() => witnessLine(0), 25_000);
      witnessReady = witnessLine(0)?.ready ?? 0;
    }
    const ready = full.filter((c) => c.ready).length;
    console.log(`\nramp: ${ready}/${FILL - W} sockets ready in this process${W ? `, ${witnessReady}/${W} in a witness process` : ""}, ${Date.now() - t} ms`);
    if (FILL === MAX) {
      const extra = await connect(await ticket(id, w.secret), true).catch(() => null);
      // The 429 arrives as an upgrade failure; Node's WebSocket reports it as an abnormal close.
      console.log(`  socket ${MAX + 1}: ${extra?.ready ? "ACCEPTED (unexpected)" : `refused (close ${extra?.closed})`}`);
      if (extra?.ready) extra.ws.close();
      console.log(`  raw upgrade at capacity: ${await upgradeStatus(await ticket(id, w.secret))}`);
    }

    lag("ramp");
    if (PHASES.includes("appends")) {
      // The witness writes one entry a second, so this writer takes the rest of the room's rate.
      const writer = full[0], acks = { ack: 0 }, SECONDS = 20, rate = RATE - (W ? 1 : 0), STALL = 1000;
      writer.ws.addEventListener("message", (m) => { const f = JSON.parse(m.data); if (f.type === "ack") acks.ack++; });
      const sent = rate * SECONDS; t = Date.now();
      witness?.stdin.write("go\n");
      // SELFTEST_WITNESS=dead kills the witness as the appends start: its record must then count for nothing.
      if (process.env.SELFTEST_WITNESS === "dead") witness?.kill();
      for (let k = 0; k < sent; k++) {
        writer.ws.send(JSON.stringify({ type: "append", idem: `f${k}`, data: { t: Date.now(), k } }));
        // SELFTEST_STALL=ms freezes this process once, halfway: a stall known to be the client's, to check the placing below.
        if (process.env.SELFTEST_STALL && k === sent >> 1) { const until = Date.now() + Number(process.env.SELFTEST_STALL); while (Date.now() < until); }
        await sleep(Math.max(0, t + ((k + 1) * 1000) / rate - Date.now()));
      }
      // Drain: every socket here has every acked entry, or 30 s; then the witness is given a moment and asked for its record.
      await until(() => acks.ack >= sent && full.every((c) => (perSocket.get(c) ?? 0) >= acks.ack), 30_000);
      let rec = null;
      if (witness) { await sleep(1500); const from = witnessOut.length; witness.stdin.write("stop\n"); await until(() => witnessLine(from)?.seen, 8000); rec = witnessLine(from); }
      const counts = full.filter((c) => c.ready).map((c) => perSocket.get(c) ?? 0);
      const errs = full.reduce((e, c) => { for (const [k, v] of Object.entries(c.errors)) e[k] = (e[k] ?? 0) + v; return e; }, {});
      const closedA = full.filter((c) => c.closed != null).length;
      console.log(`\nappends: ${sent} over ${SECONDS} s (${rate}/s from this process${W ? ", 1/s from the witness" : ""}), ${acks.ack} acked, errors ${JSON.stringify(errs)}`);
      console.log(`  delivery, send to receive, this process ${summary(entryLat)}`);
      console.log(`  per socket: min ${Math.min(...counts)} max ${Math.max(...counts)} of ${acks.ack} acked; ${counts.filter((n) => n < acks.ack).length} sockets short; ${closedA} of ${full.length} sockets closed`);
      console.log(`  entry deliveries ${entryLat.length} (${Math.round(entryLat.length / SECONDS)}/s in total)`);
      // The witness's record, checked before it is used: all its sockets ready and open, every
      // acked entry on every one of them, and its own writer's entries acked and seen here.
      const least = (xs) => xs.reduce((m, x) => (x < m ? x : m), Infinity);      // Math.min(...xs) overflows the stack at this size
      const wMain = rec?.seen?.filter((r) => r[0] === 0) ?? [], wPer = Array.from({ length: W }, () => 0), wDown = new Map(), wCount = new Map();
      const wDownMin = least(wMain.map((r) => r[4] - r[3]));
      for (const r of wMain) { wPer[r[5]]++; wDown.set(r[1], Math.max(wDown.get(r[1]) ?? -Infinity, r[4] - r[3] - wDownMin)); wCount.set(r[1], (wCount.get(r[1]) ?? 0) + 1); }
      const faults = [];
      if (W) {
        if (!rec) faults.push("its record was not collected");
        else {
          if (witnessReady !== W || rec.ready !== W) faults.push(`${rec.ready}/${W} of its sockets became ready`);
          if (rec.closes.length) faults.push(`${rec.closes.length} of its sockets closed`);
          if (wPer.some((n) => n < acks.ack)) faults.push(`${wPer.filter((n) => n < acks.ack).length} of its sockets are short of the ${acks.ack} acked entries (fewest ${Math.min(...wPer)})`);
          if (!rec.probes || rec.acks < rec.probes || probeSeen.length < rec.probes) faults.push(`its writer sent ${rec.probes} entries, ${rec.acks} acked, ${probeSeen.length} seen here`);
          if (rec.errors.length) faults.push(`its sockets got errors ${JSON.stringify([...new Set(rec.errors)])}`);
        }
        console.log(`  witness: ${rec ? `${rec.ready}/${W} sockets ready, ${rec.closes.length} closed, entries per socket min ${Math.min(...wPer)} max ${Math.max(...wPer)} of ${acks.ack}; its writer sent ${rec.probes}, ${rec.acks} acked, ${probeSeen.length} seen here` : "no record"}${faults.length ? `; INCOMPLETE: ${faults.join("; ")}` : "; complete"}`);
      }
      const usable = W > 0 && faults.length === 0;
      // Each leg, as extra time over that leg's fastest sample.
      const ups = [...up.values()], upMin = least(ups), downMin = least(downAll), probeMin = least(probeSeen.map((r) => r[1]));
      console.log(`  writer to room, extra over the fastest: this process ${summary(ups.map((x) => x - upMin))}${probeSeen.length ? `; the witness's writer ${summary(probeSeen.map((r) => r[1] - probeMin))}` : ""}`);
      console.log(`  room to socket, extra over the fastest (the room's own write and broadcast included): this process ${summary(downAll.map((x) => x - downMin))}${wMain.length ? `; the witness process ${summary(wMain.map((r) => r[4] - r[3] - wDownMin))}` : ""}`);
      // Every stalled entry, by leg, with where the evidence puts it.
      const stalls = [];
      for (const [k, v] of up) if (v - upMin > STALL) {
        // Positive evidence: an entry the witness's writer sent while this one was stuck, which reached the room on time.
        const during = probeSeen.filter(([pt]) => pt >= sentAt.get(k) && pt <= sentAt.get(k) + (v - upMin));
        stalls.push([k, "writer to room", v - upMin, !usable ? "unplaced (no complete witness)" : !during.length ? "unplaced (the witness's writer sent nothing during it)"
          : during.every(([, d]) => d - probeMin <= STALL) ? "client side (the witness's writer reached the room on time during it)" : "both writers (network path or room; not placed between them)"]);
      }
      for (const [k, v] of downMax) if (v - downMin > STALL) stalls.push([k, "room to socket, this process", v - downMin, !usable ? "unplaced (no complete witness)"
        : wCount.get(k) !== W ? "unplaced (the witness did not see this entry on all its sockets)" : wDown.get(k) <= STALL ? `client side (all ${W} witness sockets had it on time)` : "both processes (network path or room; not placed between them)"]);
      for (const [k, v] of wDown) if (v > STALL && !((downMax.get(k) ?? -Infinity) - downMin > STALL)) stalls.push([k, "room to socket, witness only", v, "the witness process or its connection; this process had it on time"]);
      const slowSocks = [...downSock.values()].filter((v) => v - downMin > STALL).length;
      if (!stalls.length) console.log(`  stalls: none over ${STALL} ms in either leg (${up.size} entries on ${full.length} sockets here${usable ? ` and ${W} in the witness` : "; NO COMPLETE WITNESS, so this covers this process only"})`);
      else {
        const by = stalls.reduce((m, [, , , where]) => (m[where] = (m[where] ?? 0) + 1, m), {});
        console.log(`  stalls: ${stalls.length} over ${STALL} ms (${slowSocks} sockets here affected); ${Object.entries(by).map(([where, n]) => `${n} ${where}`).join("; ")}`);
        for (const [k, leg, ms, where] of stalls.sort((a, b) => b[2] - a[2]).slice(0, 12)) console.log(`    entry ${k}: ${leg}, ${Math.round(ms)} ms extra: ${where}`);
        if (stalls.length > 12) console.log(`    and ${stalls.length - 12} more`);
        console.log(`  stalls placed: ${stalls.every(([, , , where]) => where.startsWith("client side") || where.startsWith("the witness process")) ? "all client side" : "NOT all client side"}`);
      }
      lag("appends");
    }
    witness?.kill();
    // The witness's sockets are gone; if presence follows in this room, fill it back to the limit.
    if (W && PHASES.includes("presence")) { await sleep(500); full.push(...await fill(id, w.secret, W, { onFrame: onEntry })); }

    if (PHASES.includes("presence")) {
      // Every socket sends at 5/s for 10 s. Ten sampled sockets parse frames; the rest only
      // count them. The room coalesces: a batch carries each peer's latest state, so under
      // load fewer changes arrive than were sent. That is the design, not loss; what must
      // stay bounded is the age of a delivered state and the gap between a peer's refreshes.
      // Loss is checked apart from that: every sender numbers its states, and after the
      // storm each sampled socket must hold every other sender's last one.
      const live = full.filter((c) => c.ready && c.ws.readyState === 1), SAMPLE = Math.min(10, live.length), SECONDS = 10, presLat = [], gaps = [], last = new Map(), N = Number(process.env.PRES_SOCKETS ?? FILL), EVERY = Number(process.env.PRES_MS ?? 200);
      const pad = "x".repeat(Number(process.env.PRES_BYTES ?? 0));
      let changes = 0;
      const sentN = [], got = Array.from({ length: SAMPLE }, () => new Map());   // sender → last number sent; per sampled socket, sender → last number held
      for (const c of full) c.frames = 0, c.errors = {};
      // Sampled receivers are spread evenly through the join order; sampleIdx[r] is receiver r's
      // index in `live`, and so its index as a sender. seenN counts what each receiver saw of each sender.
      const sampleIdx = Array.from({ length: SAMPLE }, (_, r) => Math.floor((r * live.length) / SAMPLE)), seenN = Array.from({ length: SAMPLE }, () => new Map());
      sampleIdx.forEach((li, i) => live[li].ws.addEventListener("message", (m) => {
        const now = Date.now();
        for (const p of changed(JSON.parse(m.data))) {
          if (!p.state?.t) continue;
          changes++; presLat.push(now - p.state.t); got[i].set(p.state.x, p.state.n); seenN[i].set(p.state.x, (seenN[i].get(p.state.x) ?? 0) + 1);
          const k = `${i} ${p.conn}`; if (last.has(k)) gaps.push(now - last.get(k)); last.set(k, now);
        } }));
      const senders = live.slice(0, N);
      t = Date.now();
      loop.reset(); sends.fill(0); waited = 0;
      const timers = senders.map((c, i) => { c.index = i; return setInterval(() => {
        if (c.ws.readyState !== 1) return;
        present(c, { x: i, n: (sentN[i] = (sentN[i] ?? 0) + 1), t: Date.now(), ...(pad && { pad }) });
      }, EVERY); });
      await sleep(SECONDS * 1000); timers.forEach(clearInterval);
      // What each sampled receiver had seen of each other sender when the storm stopped: during load, before any drain.
      const duringStorm = seenN.flatMap((m, r) => senders.map((_, i) => (i === sampleIdx[r] ? null : m.get(i) ?? 0)).filter((x) => x !== null));
      // Drain: up to 30 s for every sampled socket to hold every other sender's last state.
      const missing = () => got.reduce((n, g, r) => n + senders.filter((_, i) => i !== sampleIdx[r] && sentN[i] && g.get(i) !== sentN[i]).length, 0);
      const stopped = Date.now(), drained = await until(() => missing() === 0, 30_000), drainMs = Date.now() - stopped;
      await sleep(500);
      const made = sentN.reduce((n, x) => n + (x ?? 0), 0), active = sentN.filter((x) => x > 0).length;
      const out = live.reduce((n, c) => n + c.frames, 0);
      console.log(`\npresence (${MODE ?? "legacy"} wire): ${active} of ${live.length} sockets made ${made} states in ${SECONDS} s (${(made / Math.max(1, active) / SECONDS).toFixed(2)}/s each, interval ${EVERY} ms)${pad ? `, ${pad.length} B padding` : ""}`);
      console.log(`  sends: ${sendsLine()}`);
      const closes = live.filter((c) => c.closed != null);
      console.log(`  closed: ${closes.length} of ${live.length} sockets${closes.length ? `; codes ${JSON.stringify(closes.reduce((m, c) => (m[c.closed] = (m[c.closed] ?? 0) + 1, m), {}))}, first at +${Math.min(...closes.map((c) => c.closedAt)) - t} ms, last at +${Math.max(...closes.map((c) => c.closedAt)) - t} ms, reasons ${JSON.stringify([...new Set(closes.map((c) => c.reason))])}` : ""}`);
      const span = SECONDS + drainMs / 1000;
      console.log(`  frames received, errors included: ${out} in ${span.toFixed(1)} s with the drain (${Math.round(out / span)}/s, ${(out / live.length / span).toFixed(1)}/s per socket); one frame per state to every other socket would be ~${made * (live.length - 1)}`);
      const pairs = SAMPLE * senders.length - sampleIdx.filter((li) => li < senders.length).length;
      const seenCounts = seenN.flatMap((m, r) => senders.map((_, i) => (i === sampleIdx[r] ? null : m.get(i) ?? 0)).filter((x) => x !== null));
      console.log(`  ${SAMPLE} receivers sampled across the join order (sockets ${sampleIdx.join(", ")}): ${changes} states observed in all; during the storm each receiver saw each other sender between ${Math.min(...duringStorm)} and ${Math.max(...duringStorm)} times (${duringStorm.filter((x) => x < 2).length} of ${pairs} pairs fewer than twice)`);
      console.log(`  age of a delivered state ${summary(presLat)}`);
      console.log(`  gap between refreshes of one peer ${summary(gaps)}`);
      const never = seenCounts.filter((x) => x === 0).length;
      console.log(`  after the storm (drain): last state of every sender on every sampled socket: ${drained ? `yes, ${drainMs} ms after it stopped` : `NO, ${missing()} of ${pairs} sender-socket pairs still stale after 30 s`}; pairs that never heard from a sender, drain included: ${never}`);
      const errs = live.reduce((e, c) => { for (const [k, v] of Object.entries(c.errors)) e[k] = (e[k] ?? 0) + v; return e; }, {});
      lag("presence");
      if (TRACE) {
        const server = await fetch(`${API}/_trace/${id}`, { headers: { Authorization: `Bearer ${KEY}` } }).then((r) => (r.ok ? r.json() : null), () => null);
        writeFileSync(TRACE, JSON.stringify({ at: stamp(), mode: MODE ?? "legacy", sockets: senders.length, every: EVERY, seconds: SECONDS, client: attempts, server }));
        console.log(`  trace: ${attempts.length} attempts recorded${server ? `, ${server.length} arrivals from the deployment` : ", the deployment keeps no arrival record"} -> ${TRACE}`);
      }
      console.log(`  errors (all sockets): ${JSON.stringify(errs)}; still open ${live.filter((c) => c.ws.readyState === 1).length}`);
    }
    closeAll(full);
  }

  // --- audience-cursor deck --------------------------------------------------------
  if (PHASES.includes("audience")) {
    const PHONES = Math.min(150, FILL - 1), aid = await room();
    const [phone] = await creds(aid, { scopes: ["presence"], label: "audience" });
    const [proj] = await creds(aid, { role: "read", label: "projector" });
    const projLat = [], phoneLat = [];
    const lat = (sink) => (f) => { for (const p of changed(f)) if (p.state?.t) sink.push(Date.now() - p.state.t); };
    let t = Date.now();
    const projector = await connect(await ticket(aid, proj.secret), true, lat(projLat));
    const phones = await fill(aid, phone.secret, PHONES, { sample: 10, onFrame: lat(phoneLat) });
    const readyPhones = phones.filter((p) => p.ready).length;
    console.log(`\naudience (${MODE ?? "legacy"} wire${SEED === null ? "" : `, seed ${SEED}`}): ${readyPhones}/${PHONES} phones + projector ${projector.ready ? "ready" : "NOT READY"} in ${Date.now() - t} ms`);
    // Each phone numbers its taps. The projector must end each phase on the last tap that
    // phone made in that phase, received in that phase: a phone that could not send, or a
    // value left over from the phase before, does not count.
    const tapN = [], held = new Map(), phaseLast = new Map(); let skippedTaps = 0;
    const reset = () => { projLat.length = phoneLat.length = 0; held.clear(); phaseLast.clear(); skippedTaps = 0; sends.fill(0); waited = 0; loop.reset(); for (const c of [projector, ...phones]) c.frames = 0, c.errors = {}; };
    projector.ws.addEventListener("message", (m) => { for (const p of changed(JSON.parse(m.data))) if (p.state?.t) held.set(p.state.k, p.state.n); });
    const tap = (p, i) => { const n = (tapN[i] = (tapN[i] ?? 0) + 1); if (present(p, { x: Math.random(), y: Math.random(), k: i, n, t: Date.now() })) phaseLast.set(i, n); else skippedTaps++; };
    const stale = () => [...phaseLast].filter(([i, n]) => held.get(i) !== n).length;
    async function run(name, ms, schedule, everyPhone = false) {
      reset();
      const timers = phones.flatMap((p, i) => schedule(i).map((at) => setTimeout(() => tap(p, i), at)));
      await sleep(ms); await until(() => stale() === 0, 10_000);
      const out = projector.frames + phones.reduce((n, p) => n + p.frames, 0);
      const limited = [projector, ...phones].reduce((n, c) => n + (c.errors.presence_rate ?? 0), 0);
      const closedNow = [projector, ...phones].filter((c) => c.closed != null).length;
      console.log(`  ${name}: ${timers.length} taps scheduled in ${ms / 1000} s by ${phaseLast.size + 0} of ${PHONES} phones; ${skippedTaps} taps not sent (socket closed)`);
      console.log(`    sends: ${sendsLine()}; ${limited} presence_rate refusals`);
      console.log(`    projector ${summary(projLat)} (${projLat.length} tap states received)`);
      const ok = stale() === 0 && skippedTaps === 0 && closedNow === 0 && readyPhones === PHONES && projector.ready && (!everyPhone || phaseLast.size === PHONES);
      console.log(`    projector holds every phone's last tap of this phase: ${ok ? "yes" : "NO"} (${phaseLast.size} phones tapped, ${stale()} stale, ${skippedTaps} taps not sent, ${closedNow} of ${PHONES + 1} sockets closed)`);
      console.log(`    phones (10 sampled) ${summary(phoneLat)}`);
      console.log(`    frames received, errors included: ${out} total, ${Math.round(out / (ms / 1000))}/s`);
      lag(`audience ${name}`);
    }
    await run("steady", 20_000, () => { const at = []; for (let s = -Math.log(1 - rnd()) * 5000; s < 20_000; s += -Math.log(1 - rnd()) * 5000) at.push(s); return at; });
    await run("burst", 2_000, () => [rnd() * 2000], true);       // every phone taps once, so every phone must be among those checked
    closeAll([projector, ...phones]);
  }

  // --- quiet room: the client and network on their own -------------------------------
  if (PHASES.includes("quiet")) {
    const qid = await room(), [q] = await creds(qid, { role: "write", label: "quiet" });
    const ack = [], entry = [], pres = [], sent = new Map();
    const a = await connect(await ticket(qid, q.secret), true), b = await connect(await ticket(qid, q.secret), true,
      (f) => { if (f.type === "entry" && f.entry.data?.t) entry.push(Date.now() - f.entry.data.t); for (const p of changed(f)) if (p.state?.t) pres.push(Date.now() - p.state.t); });
    a.ws.addEventListener("message", (m) => { const f = JSON.parse(m.data); if (f.type === "ack") ack.push(Date.now() - sent.get(f.idem)); });
    loop.reset();
    for (let k = 0; k < 30; k++) {
      sent.set(`q${k}`, Date.now()); a.ws.send(JSON.stringify({ type: "append", idem: `q${k}`, data: { t: Date.now() } })); await sleep(250);
      a.ws.send(JSON.stringify({ type: "presence", state: { t: Date.now() } })); await sleep(250);
    }
    await sleep(1000);
    console.log(`\nquiet: two sockets, 30 appends and 30 presence changes at 2/s`);
    console.log(`  append ack round trip ${summary(ack)}`);
    console.log(`  entry to the other socket ${summary(entry)}`);
    console.log(`  presence to the other socket ${summary(pres)}`);
    lag("quiet");
    closeAll([a, b]);
  }

  // --- co-editing --------------------------------------------------------------------
  if (PHASES.includes("coedit")) {
    const yid = await room("yjs");
    const cs = await creds(yid, { role: "write", labels: Array.from({ length: 12 }, (_, i) => `w${i}`) });
    const editLat = [];
    const writers = cs.map((cr, i) => {
      const doc = new Y.Doc(), p = new BayLeafRoomProvider(Y, doc, { base: BASE, link: "#" + cr.link_fragment, storage: null });
      doc.getMap("stamps").observe((e) => { if (!e.transaction.local) for (const k of e.keysChanged) editLat.push(Date.now() - e.target.get(k)); });
      return { doc, p, i };
    });
    await until(() => writers.every((w) => w.p.synced), 20_000);
    loop.reset();
    const typing = writers.map((w) => setInterval(() => w.doc.transact(() => {
      w.doc.getText("t").insert(0, "x"); w.doc.getMap("stamps").set(`w${w.i}`, Date.now()); }), 500));
    await sleep(15_000); typing.forEach(clearInterval);
    await until(() => writers.every((w) => w.p.pending === 0), 10_000); await sleep(1500);
    const lens = writers.map((w) => w.doc.getText("t").length);
    console.log(`\ncoedit: 12 writers, one keystroke each per 500 ms for 15 s, provider batching`);
    console.log(`  peer arrival ${summary(editLat)}`);
    console.log(`  converged: ${lens.every((n) => n === lens[0])} (${lens[0]} chars)`);
    lag("coedit");
    for (const w of writers) w.p.destroy();
  }
} finally {
  await sleep(500);
  for (const id of made) {
    try {
      const d = await owner(`/${id}`, "DELETE");
      const gone = (await fetch(`${BASE}/${id}`)).status;
      console.log(`${d.status === 200 && gone === 404 ? "ok  " : "FAIL"} delete synthetic room (${d.status}, then ${gone})`);
    } catch (e) { console.log(`FAIL delete synthetic room: ${e.name}`); }
  }
  console.log(`${stamp()} rooms left: ${(await owner("/limits")).body.rooms_used}`);
}
process.exit(0);
