// A second client process for prod-fanout.mjs's appends phase: a few listener sockets
// and one slow writer. Its entries, deliveries and acks are judged by the same gate as
// the main process's (append-stalls.mjs); what it saw of the main writer's entries is
// printed beside any stall as information. Ticket URLs arrive on stdin, never on the
// command line (a process listing would show them).
//   stdin line 1: JSON array of wss URLs  -> prints {"ready": n} when all are open (or after 20 s)
//   stdin "go"      the first socket appends one entry a second
//   stdin "quiet"   no more entries (what is in flight can then drain)
//   stdin "stop"    prints one JSON line and exits:
//     { sockets, ready, closes: [[socket, code]], errors, probes,
//       obs:  [[writer 0 main | 1 this process, id, t sent, ts room, received, socket], ...],
//       acks: [[id, sentAt, ackedAt], ...],  lag: [[at, lateMs], ...] }
const obs = [], socks = [], closes = [], errors = [], acks = [], lag = [], sentAt = new Map();
let ready = 0, probe = null, probes = 0, said = false, buf = "";
// Event-loop samples that ran late: the only evidence that a stall here was this process's own.
let tick = Date.now(); setInterval(() => { const now = Date.now(), late = now - tick - 20; if (late > 20) lag.push([now, late]); tick = now; }, 20);
const sayReady = () => { if (!said) { said = true; console.log(JSON.stringify({ ready })); } };
function start(urls) {
  urls.forEach((url, i) => {
    const ws = new WebSocket(url); socks.push(ws);
    ws.onmessage = (m) => {
      const f = JSON.parse(m.data), now = Date.now();
      if (f.type === "ready" && ++ready === urls.length) sayReady();
      if (f.type === "ack") acks.push([Number(String(f.idem).slice(1)), sentAt.get(f.idem), now]);
      if (f.type === "error") errors.push(f.error);
      if (f.type === "entry" && f.entry.data?.t) obs.push([f.entry.data.w ? 1 : 0, f.entry.data.w ?? f.entry.data.k, f.entry.data.t, Date.parse(f.entry.ts), now, i]);
    };
    ws.onclose = (e) => closes.push([i, e.code]);
  });
  setTimeout(sayReady, 20_000);
}
process.stdin.setEncoding("utf8").on("data", (d) => {
  buf += d;
  for (let nl; (nl = buf.indexOf("\n")) >= 0; ) {
    const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1);
    if (line.startsWith("[")) start(JSON.parse(line));
    else if (line === "go") probe = setInterval(() => { if (socks[0]?.readyState === 1) { const idem = `w${++probes}`, t = Date.now(); sentAt.set(idem, t); socks[0].send(JSON.stringify({ type: "append", idem, data: { t, w: probes } })); } }, 1000);
    else if (line === "quiet") clearInterval(probe);
    else if (line === "stop") {
      clearInterval(probe);
      console.log(JSON.stringify({ sockets: socks.length, ready, closes, errors, probes, obs, acks, lag }));
      for (const ws of socks) ws.onclose = null, ws.close();
      setTimeout(() => process.exit(0), 200);
    }
  }
});
