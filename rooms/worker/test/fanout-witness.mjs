// A second client process for prod-fanout.mjs's appends phase: a few listener sockets
// and one slow writer. Its entries, deliveries and acks are judged by the same gate as
// the main process's (append-stalls.mjs). All times are this process's monotonic clock. Ticket URLs arrive on stdin, never on the
// command line (a process listing would show them).
//   stdin line 1: JSON array of wss URLs  -> prints {"ready": n} when all are open (or after 20 s)
//   stdin "go"      the first socket appends one entry a second
//   stdin "quiet"   no more entries (what is in flight can then drain)
//   stdin "stop"    prints one JSON line and exits:
//     { sockets, ready, closes: [[socket, code]], errors,
//       sent: [[id, at], ...],  acks: [[id, ackedAt], ...],
//       obs:  [[writer 0 main | 1 this process, id, t sent, ts room, received, socket], ...],
//       lag:  [[at, lateMs], ...] }
const mono = () => performance.timeOrigin + performance.now();
const obs = [], socks = [], closes = [], errors = [], acks = [], lag = [], sent = [];
let ready = 0, probe = null, probes = 0, said = false, buf = "";
// Event-loop samples that ran late, printed beside a stall as information.
let tick = mono(); setInterval(() => { const now = mono(), late = now - tick - 20; if (late > 20) lag.push([now, late]); tick = now; }, 20);
const sayReady = () => { if (!said) { said = true; console.log(JSON.stringify({ ready })); } };
function start(urls) {
  urls.forEach((url, i) => {
    const ws = new WebSocket(url); socks.push(ws);
    ws.onmessage = (m) => {
      const f = JSON.parse(m.data), now = mono();
      if (f.type === "ready" && ++ready === urls.length) sayReady();
      if (f.type === "ack") acks.push([Number(String(f.idem).slice(1)), now]);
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
    else if (line === "go") probe = setInterval(() => { if (socks[0]?.readyState === 1) { const idem = `w${++probes}`, t = mono(); sent.push([probes, t]); socks[0].send(JSON.stringify({ type: "append", idem, data: { t, w: probes } })); } }, 1000);
    else if (line === "quiet") clearInterval(probe);
    else if (line === "stop") {
      clearInterval(probe);
      for (const ws of socks) ws.onclose = null, ws.close();
      // Exit only once the record is written: over ssh stdout is a socket, and a large record is still in flight after 200 ms.
      process.stdout.write(JSON.stringify({ sockets: socks.length, ready, closes, errors, sent, obs, acks, lag }) + "\n", () => setTimeout(() => process.exit(0), 200));
    }
  }
});
