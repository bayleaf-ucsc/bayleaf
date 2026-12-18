// A second client process for prod-fanout.mjs's appends phase: a few listener sockets
// and one slow writer, so a stall can be placed. If this process sees an entry on time
// that the main process saw late, the stall was in the main process, not the room.
//   node test/fanout-witness.mjs <wss url>...      then "go" and "stop" on stdin
// Prints "ready", and on "stop" one JSON line: [[kind 0 main|1 probe, k, t sent, ts room, received, socket], ...]
const urls = process.argv.slice(2), seen = [], socks = [];
let open = 0, probe = null, n = 0;
urls.forEach((url, i) => {
  const ws = new WebSocket(url); socks.push(ws);
  ws.onmessage = (m) => {
    const f = JSON.parse(m.data);
    if (f.type === "ready" && ++open === urls.length) console.log("ready");
    if (f.type === "entry" && f.entry.data?.t) seen.push([f.entry.data.w ? 1 : 0, f.entry.data.w ?? f.entry.data.k, f.entry.data.t, Date.parse(f.entry.ts), Date.now(), i]);
  };
});
process.stdin.setEncoding("utf8").on("data", (d) => {
  if (d.includes("go")) probe = setInterval(() => socks[0].readyState === 1 && socks[0].send(JSON.stringify({ type: "append", idem: `w${++n}`, data: { t: Date.now(), w: n } })), 1000);
  if (d.includes("stop")) { clearInterval(probe); console.log(JSON.stringify(seen)); for (const ws of socks) ws.close(); setTimeout(() => process.exit(0), 200); }
});
