// A second client process for prod-fanout.mjs's appends phase: a few listener sockets
// and one slow writer, so a stall in the main process can be told from one both
// processes saw. Ticket URLs arrive on stdin, never on the command line (a process
// listing would show them).
//   stdin line 1: JSON array of wss URLs    -> prints {"ready": n} when all are open (or after 20 s)
//   stdin "go"                              -> the first socket appends one entry a second
//   stdin "stop"                            -> prints one JSON line and exits:
//     { seen: [[kind 0 main|1 probe, k, t sent, ts room, received, socket], ...],
//       sockets, ready, closes: [[socket, code]], probes, acks, errors: [error...] }
const seen = [], socks = [], closes = [], errors = [];
let ready = 0, probe = null, probes = 0, acks = 0, said = false, buf = "";
const sayReady = () => { if (!said) { said = true; console.log(JSON.stringify({ ready })); } };
function start(urls) {
  urls.forEach((url, i) => {
    const ws = new WebSocket(url); socks.push(ws);
    ws.onmessage = (m) => {
      const f = JSON.parse(m.data);
      if (f.type === "ready" && ++ready === urls.length) sayReady();
      if (f.type === "ack") acks++;
      if (f.type === "error") errors.push(f.error);
      if (f.type === "entry" && f.entry.data?.t) seen.push([f.entry.data.w ? 1 : 0, f.entry.data.w ?? f.entry.data.k, f.entry.data.t, Date.parse(f.entry.ts), Date.now(), i]);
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
    else if (line === "go") probe = setInterval(() => { if (socks[0]?.readyState === 1) { socks[0].send(JSON.stringify({ type: "append", idem: `w${++probes}`, data: { t: Date.now(), w: probes } })); } }, 1000);
    else if (line === "stop") {
      clearInterval(probe);
      console.log(JSON.stringify({ seen, sockets: socks.length, ready, closes, probes, acks, errors }));
      for (const ws of socks) ws.onclose = null, ws.close();
      setTimeout(() => process.exit(0), 200);
    }
  }
});
