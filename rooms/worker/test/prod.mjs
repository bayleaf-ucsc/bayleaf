// Production checks (DESIGN.md) against wrangler dev on :8791, through the dev
// owner shim, which calls the same call() as the RoomManagement RPC.
//   node test/prod.mjs main   default limits, enabled
//   node test/prod.mjs low    MAX_SOCKETS_PER_ROOM=3, MAX_ROOM_BYTES=4096, telemetry on
//   node test/prod.mjs off    ROOMS_ENABLED=false (run after main: it retires main's owner)
// test/run.mjs starts wrangler with the right vars for each phase; see there.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import * as Y from "yjs";

const BASE = process.env.ROOMS_BASE ?? "http://localhost:8791";
const TOKEN = process.env.DEV_OWNER_TOKEN ?? "dev-owner";
const PERSIST = process.env.ROOMS_PERSIST ?? "/tmp/rooms-prod-state";
const STATE = "/tmp/bayleaf-rooms-prod.json";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (ok, msg) => { console.log(`${ok ? "ok  " : "FAIL"} ${msg}`); if (!ok) failures++; };
async function until(pred, ms = 10_000) { const t = Date.now(); while (Date.now() - t < ms) { if (await pred()) return true; await sleep(50); } return false; }
const acct = (name) => `acct-${name}-${Math.random().toString(36).slice(2, 12)}`;   // OWNER shape: 16-128 [A-Za-z0-9-]

// The owner shim always answers JSON. Anything else comes from wrangler dev itself and is named.
async function owner(who, path, method = "GET", body) {
  const r = await fetch(`${BASE}/owner${path}`, { method, headers: { Authorization: `Bearer ${TOKEN}`, "X-Dev-Owner": who, "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
  const text = await r.text();
  try { return { status: r.status, body: JSON.parse(text) }; }
  catch { console.log(`NONJSON ${method} ${path} -> ${r.status} ${JSON.stringify(text.slice(0, 300))}`); return { status: r.status, body: null, text }; }
}
const part = (room, key, path = "", method = "GET", body, headers = {}) => fetch(`${BASE}/${room}${path}`, {
  method, headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...headers },
  body: body && JSON.stringify(body) });
const d1 = (sql) => JSON.parse(execFileSync("npx", ["wrangler", "d1", "execute", "bayleaf-rooms", "--local",
  "--persist-to", PERSIST, "--json", "--command", sql], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }))[0].results;
const rows = (roomId) => d1(`SELECT * FROM rooms WHERE room_id = '${roomId}'`);

async function room(who, opts = {}, cred = { role: "write", label: "w" }) {
  let made = await owner(who, "/rooms", "POST", opts);
  // One answer from the dev server is replayed, in the one place it has been seen: in the
  // low-limits phase, a create answered 500 with miniflare's own "Network connection lost"
  // (a stack in entry.worker.js), on the request after one whose body the Worker did not
  // read. The create may have happened with only the response lost, so look first.
  if (phase === "low" && made.body === null && made.status === 500 && /^Error: Network connection lost\./.test(made.text) && made.text.includes("entry.worker.js")) {
    await sleep(300);
    // Replay only on a list that answered and settles it: none of this owner's rooms is new (send
    // once more) or exactly one is (use it). A failed list or two candidates stops here.
    const list = await owner(who, "/rooms");
    if (list.status !== 200 || !Array.isArray(list.body?.rooms)) throw new Error(`room create lost and the owner's rooms could not be listed (status ${list.status}): not sending it again`);
    const fresh = list.body.rooms.filter((x) => !known.has(x.room_id));
    if (fresh.length > 1) throw new Error(`room create lost and ${fresh.length} rooms of this owner are new: cannot tell which it made`);
    console.log(`  the dev server lost that create's connection; ${fresh.length ? "the room exists, using it" : "no room was created, sending it once more"}`);
    made = fresh.length ? { status: 201, body: fresh[0] } : await owner(who, "/rooms", "POST", opts);
  }
  // No credentials for a room that was not made: a refused or lost create stops here, by name.
  if (made.status !== 201 || typeof made.body?.room_id !== "string" || !made.body.room_id)
    throw new Error(`room create failed: status ${made.status}, ${made.body ? JSON.stringify(made.body).slice(0, 200) : "no JSON body"}`);
  const r = made.body;
  known.add(r.room_id);
  const c = (await owner(who, `/rooms/${r.room_id}/credentials`, "POST", cred)).body.credentials[0];
  return { id: r.room_id, key: c.secret, cred: c, ownerId: who };
}
const known = new Set();     // rooms this helper has made
// `presence: "batch"` asks for batch frames; without it the socket gets the legacy wire.
async function sock(id, key, presence) {
  const { url } = await (await part(id, key, "/tickets", "POST", { after: 0, presence })).json();
  const ws = new WebSocket(url), frames = [];
  ws.onmessage = (m) => frames.push(JSON.parse(m.data));
  await until(() => frames.some((f) => f.type === "ready"));
  return { ws, frames, ended: () => frames.find((f) => f.type === "end")?.reason };
}
// Status of a WebSocket upgrade, without a client library that hides it.
async function upgradeStatus(id, key) {
  const { url } = await (await part(id, key, "/tickets", "POST", { after: 0 })).json();
  return new Promise((resolve) => {
    const req = http.get(url.replace(/^ws/, "http"), { headers: { Connection: "Upgrade", Upgrade: "websocket",
      "Sec-WebSocket-Version": "13", "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==" } });
    req.on("upgrade", (res, socket) => { socket.destroy(); resolve({ status: 101, socket }); });
    req.on("response", (res) => { let b = ""; res.on("data", (d) => (b += d)); res.on("end", () => resolve({ status: res.statusCode, body: b })); });
  });
}
const cron = () => fetch(`${BASE}/__scheduled?cron=*/15+*+*+*+*`).then((r) => r.status);

const phase = process.argv[2] ?? "main";

if (phase === "main") {
  // --- Public surfaces -------------------------------------------------------
  const root = await fetch(`${BASE}/`);
  check(root.status === 200 && root.headers.get("content-type").startsWith("text/plain") && !root.headers.has("set-cookie")
    && /api\.bayleaf\.dev\/docs\/rooms\.md/.test(await root.text()), "GET / is a plain-text pointer with no Set-Cookie");
  const src = readFileSync(new URL("../client/y-bayleaf.js", import.meta.url), "utf8");
  for (const p of ["y-bayleaf.js", "y-bayleaf@1.js"]) {
    const r = await fetch(`${BASE}/client/${p}`);
    check(r.status === 200 && r.headers.get("content-type").startsWith("text/javascript") &&
      r.headers.get("access-control-allow-origin") === "*" && /max-age=3600/.test(r.headers.get("cache-control")) &&
      (await r.text()) === src, `/client/${p} serves the provider bytes as JavaScript, CORS open, cached 1 h`);
  }
  check((await fetch(`${BASE}/owner/rooms`)).status === 401, "dev shim still requires DEV_OWNER_TOKEN");

  // --- call() guards and validation -----------------------------------------
  check((await owner("short", "/rooms/limits")).body?.error === "invalid", "malformed owner is invalid");
  const v = acct("valid");
  check((await owner(v, "/rooms", "POST", { codec: "xml" })).body?.error === "invalid", "unknown codec is invalid");
  check((await owner(v, "/rooms", "POST", { colour: "red" })).body?.error === "invalid", "unknown option is invalid");
  check((await owner(v, "/rooms", "POST", { expires_at: new Date(Date.now() + 91 * 86400_000).toISOString() })).body?.error === "invalid",
    "expires_at beyond 90 days is invalid");
  check((await owner(v, "/rooms/r_doesnotexist0000")).body?.error === "not_found", "unknown room is not_found");

  // --- Quota: the 21st room is refused ---------------------------------------
  const q = acct("quota");
  const made = [];
  for (let i = 0; i < 20; i++) made.push(await owner(q, "/rooms", "POST", { label: `q${i}` }));
  const over = await owner(q, "/rooms", "POST", { label: "q20" });
  check(made.every((r) => r.status === 201) && over.body?.error === "limit", "20 rooms created, the 21st returns limit");
  const lim = (await owner(q, "/rooms/limits")).body;
  // pin: deployed defaults before the lowered-limit verification.
  check(lim.rooms_used === 20 && lim.max_rooms === 20 && lim.max_appends_per_second === 50 && lim.max_sockets_per_room === 200,
    `getLimits reports usage and enforced limits (${lim.rooms_used}/${lim.max_rooms})`);
  const listed = (await owner(q, "/rooms")).body.rooms;
  check(listed.length === 20 && listed.every((r) => r.mode === "open" && r.head === 0 && r.codec === "json"), "listRooms returns live rooms with mode and head");
  check(d1(`SELECT COUNT(*) AS n FROM rooms WHERE owner = '${q}'`)[0].n === 20, "D1 holds exactly 20 index rows (no orphan from the refused one)");

  // --- Foreign owner sees nothing -----------------------------------------------
  const f = acct("foreign"), target = made[0].body.room_id;
  const foreign = await Promise.all([owner(f, `/rooms/${target}`), owner(f, `/rooms/${target}`, "DELETE"),
    owner(f, `/rooms/${target}/credentials`, "POST", { role: "read", label: "x" }), owner(f, `/rooms/${target}/export`),
    owner(f, `/rooms/${target}`, "PATCH", { mode: "read_only" })]);
  check(foreign.every((r) => r.body?.error === "not_found"), "foreign owner gets not_found on get, delete, issue, export, update");
  check((await owner(q, `/rooms/${target}`)).body?.mode === "open", "the owner's room is untouched");

  // --- Owner operations through the shim --------------------------------------
  const o = acct("ops");
  const r1 = await room(o, { label: "ops", codec: "json" }, { role: "write", labels: ["a"] });
  const many = Array.from({ length: 99 }, (_, i) => `s${i}`);
  check((await owner(o, `/rooms/${r1.id}/credentials`, "POST", { role: "read", labels: many })).status === 201, "issue up to the credential cap (100)");
  const cap = await owner(o, `/rooms/${r1.id}/credentials`, "POST", { role: "read", label: "one-more" });
  check(cap.body?.error === "credential_limit", "the 101st credential returns credential_limit");
  check((await owner(o, `/rooms/${r1.id}/credentials/c_nonexistent0`, "DELETE")).body?.error === "not_found", "revoking an unknown credential is not_found");
  check((await owner(o, `/rooms/${r1.id}/credentials`)).body.credentials.every((c) => !("secret" in c)), "listCredentials shows no secrets");
  const later = new Date(Date.now() + 60 * 86400_000).toISOString();
  const up = await owner(o, `/rooms/${r1.id}`, "PATCH", { label: "renamed", expires_at: later });
  check(up.body?.label === "renamed" && up.body.expires_at === later && rows(r1.id)[0].expires_at === Date.parse(later),
    "updateRoom moves expiry in D1 and the room");

  const r2 = await room(o);
  const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
  const ap = await (await part(r2.id, r2.key, "/log", "POST", { data: { hi: 1 } }, { "Idempotency-Key": "k1" })).json();
  const lg = await (await part(r2.id, r2.key, "/log?after=0")).json();
  const who = await (await part(r2.id, r2.key)).json();
  const exp = new Date(Date.now() + 86400_000).toISOString();
  const ic = (await owner(o, `/rooms/${r2.id}/credentials`, "POST", { role: "read", labels: ["tmp-a", "tmp-b"], expires_at: exp })).body;
  const lc = (await owner(o, `/rooms/${r2.id}/credentials`)).body.credentials.find((c) => c.label === "tmp-a");
  check(ISO.test(ap.ts) && ISO.test(lg.entries[0].ts) && ISO.test(who.expires_at) && ic.credentials?.[0]?.expires_at === exp &&
    lc?.expires_at === exp, "timestamps are ISO 8601 in append, log, whoami and credential results");
  const taken = (await owner(o, `/rooms/${r2.id}/credentials`, "POST", { role: "read", label: "w" })).body;
  check(taken?.error === "label_taken" && taken.label === "w",
    "label_taken names the label");
  await part(r1.id, r1.key, "/log", "POST", { data: { hi: 1 } }, { "Idempotency-Key": "k1" });
  const ex = await fetch(`${BASE}/owner/rooms/${r1.id}/export`, { headers: { Authorization: `Bearer ${TOKEN}`, "X-Dev-Owner": o } });
  check(ex.headers.get("content-type") === "application/x-ndjson" && JSON.parse((await ex.text()).trim()).data.hi === 1, "exportRoom returns JSON lines");
  // The spike forwarded /{room}/_owner/... to the object's owner handlers; owner
  // operations are now RPC methods with no HTTP route at all.
  const sneak = await Promise.all([part(r2.id, r2.key, "/_owner/credentials", "POST", { role: "manage", label: "sneak" }),
    part(r2.id, r2.key, "/_owner/", "DELETE"), part(r2.id, r2.key, "/teardown", "POST")]);
  check(sneak.every((r) => r.status === 404) && (await part(r2.id, r2.key)).status === 200 &&
    !(await owner(o, `/rooms/${r2.id}/credentials`)).body.credentials.some((c) => c.label === "sneak"),
    "participant paths cannot reach owner operations");
  check((await owner(o, `/rooms/${r1.id}`, "DELETE")).body?.deleted === true, "deleteRoom");
  check(rows(r1.id).length === 0 && (await part(r1.id, r1.key)).status === 404, "deleted room: D1 row removed, participant 404");

  // --- Append rate limit (50/s token bucket) -----------------------------------
  const rl = await room(o);
  const burst = await Promise.all(Array.from({ length: 120 }, (_, i) =>
    part(rl.id, rl.key, "/log", "POST", { data: i }, { "Idempotency-Key": `b${i}` })));
  const okN = burst.filter((r) => r.status === 200).length, limitedR = burst.filter((r) => r.status === 429);
  const lb = limitedR[0] && await limitedR[0].json();
  check(okN >= 45 && okN <= 90 && limitedR.length + okN === 120 && lb?.error === "rate_limited" && lb.retry_after > 0 &&
    limitedR[0].headers.get("retry-after") === "1", `120 concurrent appends: ${okN} accepted, ${limitedR.length} refused 429 with retry_after`);
  await sleep(1100);
  check((await part(rl.id, rl.key, "/log", "POST", { data: "again" }, { "Idempotency-Key": "after" })).status === 200, "bucket refills after a second");

  // --- REJECT_LIMIT: failed auth has its own bucket, keyed by room --------------
  const bad = [];
  for (let i = 0; i < 34; i++) bad.push((await part(rl.id, "rk_wrong")).status);
  check(bad.slice(0, 30).every((s) => s === 401) && bad.slice(30).every((s) => s === 429), "failed auth: 30 x 401, then 429");
  check((await part(rl.id, rl.key)).status === 200, "a valid credential still works while the reject bucket is empty");
  const badTicket = await new Promise((resolve) => {
    http.get(`${BASE.replace(/^http/, "http")}/${rl.id}/live?ticket=t_forged`, { headers: { Connection: "Upgrade",
      Upgrade: "websocket", "Sec-WebSocket-Version": "13", "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==" } })
      .on("response", (res) => resolve(res.statusCode)).on("upgrade", () => resolve(101));
  });
  check(badTicket === 429, `a forged ticket also spends the reject bucket (${badTicket})`);

  // --- Retirement: fence first, rooms destroyed, sockets ended -----------------
  const ret = acct("retire");
  const ra = await room(ret, { codec: "yjs" }), rb = await room(ret);
  const rs = await sock(ra.id, ra.key);
  const retired = await owner(ret, "/retire", "POST");
  check(retired.body?.retired === true && retired.body.rooms === 2, "retireOwner destroys both rooms");
  check(await until(() => rs.ended() === "deleted"), "retirement ends sockets with reason 'deleted'");
  check(d1(`SELECT COUNT(*) AS n FROM rooms WHERE owner = '${ret}'`)[0].n === 0 &&
    d1(`SELECT COUNT(*) AS n FROM retired_owners WHERE owner = '${ret}'`)[0].n === 1, "D1: rows gone, fence written");
  check((await part(ra.id, ra.key)).status === 404 && (await part(rb.id, rb.key)).status === 404, "retired rooms 404 for participants");
  const fenced = await Promise.all([owner(ret, "/rooms/limits"), owner(ret, "/rooms", "POST", {}), owner(ret, "/rooms")]);
  check(fenced.every((r) => r.body?.error === "not_found"), "retired owner is fenced: not_found on limits, create, list");
  check((await owner(ret, "/retire", "POST")).body?.rooms === 0, "retireOwner is idempotent");

  // --- No resurrection (issue #183, from the Alloy model in rooms/fv/alloy) -----
  // A5/A3c ordering: teardown reaches the object before a late create.
  const z = acct("resurrect");
  const za = await room(z);
  check((await owner(z, `/rooms/${za.id}`, "DELETE")).status === 200, "resurrection: room deleted first");
  const late = (await owner(z, "/_materialize", "POST", { room_id: za.id })).body;
  check(late?.created === false && late.view === null, "a late create cannot resurrect a torn-down room");
  check(rows(za.id).length === 0 && (await part(za.id, za.key)).status === 404, "no D1 row, and the old link stays dead");
  // P6 ordering: the create call throws after the object already holds the room,
  // so the failure path must destroy the object, not just drop the D1 row.
  const zb = await room(z), zs = await sock(zb.id, zb.key);
  const failed = (await owner(z, "/_materialize", "POST", { room_id: zb.id })).body;
  check(failed?.created === false && failed.view === null, "a failed create tears the object down through destroy");
  check(await until(() => zs.ended() === "deleted"), "the failed create ends sockets with 'deleted'");
  check(rows(zb.id).length === 0 && (await part(zb.id, zb.key)).status === 404, "no orphan: no D1 row and no live link");

  // --- Expiry by alarm, with no participant request to trigger it --------------
  const e = acct("expiry");
  const er = await room(e, { expires_at: new Date(Date.now() + 3000).toISOString() });
  const es = await sock(er.id, er.key);
  check(await until(() => es.ended() === "expired", 15_000), "the alarm ends sockets with 'expired' at expires_at");
  check(await until(() => rows(er.id).length === 0, 5000), "expired room's D1 row is removed");
  check((await part(er.id, er.key)).status === 404, "expired room 404s");

  // --- Cron backstop: rows past expiry whose alarm never fired, stuck destroying -
  const b = acct("backstop");
  const bx = await room(b), by = await room(b);
  const bs = await sock(bx.id, bx.key);
  d1(`UPDATE rooms SET expires_at = ${Date.now() - 1000} WHERE room_id = '${bx.id}'`);    // alarm still 30 days out
  d1(`UPDATE rooms SET state = 'destroying' WHERE room_id = '${by.id}'`);
  check(await cron() === 200, "cron trigger runs");
  check(await until(() => bs.ended() === "expired", 5000), "backstop ends the overdue room's sockets with 'expired'");
  check(rows(bx.id).length === 0 && rows(by.id).length === 0, "backstop removes the overdue and the stuck rows");
  check((await part(bx.id, bx.key)).status === 404 && (await part(by.id, by.key)).status === 404, "both rooms 404");

  check(d1("SELECT COUNT(*) AS n FROM metric_windows")[0].n === 0, "telemetry off: nothing accumulates in metric_windows");

  // --- Yjs appends must be updates, not just base64 ----------------------------
  const yv = acct("yjsvalid");
  const yr = await room(yv, { codec: "yjs" });
  const garbage = Buffer.from([255, 255, 255, 255, 1, 2, 3]).toString("base64");
  const gh = await part(yr.id, yr.key, "/log", "POST", { data: garbage }, { "Idempotency-Key": "g1" });
  check(gh.status === 400 && (await gh.json()).error === "yjs_update_invalid", "HTTP append of a malformed Yjs update: 400 yjs_update_invalid");
  const ys = await sock(yr.id, yr.key);
  ys.ws.send(JSON.stringify({ type: "append", idem: "g2", data: garbage }));
  check(await until(() => ys.frames.some((f) => f.type === "error" && f.idem === "g2" && f.error === "yjs_update_invalid")),
    "WebSocket append of a malformed Yjs update: error yjs_update_invalid");
  const yd = new Y.Doc(); yd.getText("t").insert(0, "still fine");
  const good = Buffer.from(Y.encodeStateAsUpdate(yd)).toString("base64");
  const gok = await part(yr.id, yr.key, "/log", "POST", { data: good }, { "Idempotency-Key": "g3" });
  const yexp = new Uint8Array(await (await part(yr.id, yr.key, "/export?format=yjs")).arrayBuffer());
  const yback = new Y.Doc(); Y.applyUpdate(yback, yexp);
  check(gok.status === 200 && (await gok.json()).seq === 1 && yback.getText("t").toString() === "still fine",
    "the refused update was never stored: a valid one is seq 1 and export rebuilds it");
  ys.ws.close();

  // --- Revalidate before mutate: a revoke or delete while the body is in flight -
  // The handler authenticates, then awaits the body; the owner acts meanwhile.
  const slow = (id, key, path, body, headers = {}) => {
    const buf = Buffer.from(JSON.stringify(body));
    let finish;
    const done = new Promise((resolve) => {
      const req = http.request(`${BASE}/${id}${path}`, { method: "POST", headers: { Authorization: `Bearer ${key}`,
        "Content-Type": "application/json", "Content-Length": buf.length, ...headers } },
        (res) => { let b = ""; res.on("data", (d) => (b += d)); res.on("end", () => resolve({ status: res.statusCode, body: b })); });
      req.write(buf.subarray(0, 1));
      finish = () => req.end(buf.subarray(1));
    });
    return { done, finish: () => finish() };
  };
  const tr = await room(acct("toctou"));
  const own = (await owner(tr.ownerId, `/rooms/${tr.id}`)).body;
  const sa = slow(tr.id, tr.key, "/log", { data: "raced" }, { "Idempotency-Key": "race" });
  await sleep(500);
  await owner(tr.ownerId, `/rooms/${tr.id}/credentials/${tr.cred.credential_id}`, "DELETE");
  sa.finish();
  const sar = await sa.done;
  const others = (await owner(tr.ownerId, `/rooms/${tr.id}/credentials`, "POST", { role: "read", label: "check" })).body.credentials[0];
  const trlog = await (await part(tr.id, others.secret, "/log?after=0")).json();
  check(own?.head === 0 && sar.status === 401 && trlog.head === 0 && trlog.entries.length === 0,
    `an append whose credential is revoked mid-request does not land (${sar.status}, head ${trlog.head})`);
  const td = await room(acct("toctou-del"));
  const st = slow(td.id, td.key, "/tickets", { after: 0 });
  await sleep(500);
  await owner(td.ownerId, `/rooms/${td.id}`, "DELETE");
  st.finish();
  const str = await st.done;
  check(str.status === 404 && rows(td.id).length === 0, `a ticket requested across a room delete is refused (${str.status})`);

  // --- Silent sockets end when their credential expires -------------------------
  const ce = await room(acct("credexp"));
  const short = (await owner(ce.ownerId, `/rooms/${ce.id}/credentials`, "POST", { role: "write", label: "short",
    expires_at: new Date(Date.now() + 2500).toISOString() })).body.credentials[0];
  const cs = await sock(ce.id, short.secret), keep = await sock(ce.id, ce.key);
  check(await until(() => cs.ended() === "expired", 10_000), "a silent socket gets end 'expired' when its credential expires");
  check(!keep.ended(), "a socket on a live credential stays open");
  keep.ws.close();

  // --- Concurrent issues cannot overrun the cap or interleave -------------------
  const ci = await room(acct("issue"));
  const batch = (p) => owner(ci.ownerId, `/rooms/${ci.id}/credentials`, "POST", { role: "read",
    labels: Array.from({ length: 60 }, (_, i) => `${p}${i}`) });
  const both = await Promise.all([batch("a"), batch("b")]);
  const cl = (await owner(ci.ownerId, `/rooms/${ci.id}/credentials`)).body.credentials;
  check(both.filter((r) => r.status === 201).length === 1 && both.some((r) => r.body?.error === "credential_limit") && cl.length === 61,
    `two concurrent 60-credential issues: one lands whole, one is refused (${cl.length} credentials)`);
  const dup = await Promise.all([0, 1].map(() => owner(ci.ownerId, `/rooms/${ci.id}/credentials`, "POST", { role: "read", labels: ["same", "twin"] })));
  const cl2 = (await owner(ci.ownerId, `/rooms/${ci.id}/credentials`)).body.credentials;
  check(dup.filter((r) => r.status === 201).length === 1 && dup.some((r) => r.body?.error === "label_taken") && cl2.length === 63,
    "two concurrent issues of the same labels: one lands, one is label_taken");

  // --- Byte caps are UTF-8 bytes -----------------------------------------------
  const u = await room(acct("utf8"));
  const wide = await part(u.id, u.key, "/log", "POST", { data: "中".repeat(30_000) }, { "Idempotency-Key": "wide" });
  check(wide.status === 413, "a JSON entry of 30,000 CJK characters (90 KB UTF-8) exceeds the 64 KiB entry cap");
  const p1 = await sock(u.id, u.key), p2 = await sock(u.id, u.key);
  p1.ws.send(JSON.stringify({ type: "presence", state: "中".repeat(1000) }));
  check(await until(() => p1.frames.some((f) => f.error === "presence_too_large")), "non-ASCII presence over 1 KiB UTF-8 is 413 presence_too_large");
  await sleep(250);
  p1.ws.send(JSON.stringify({ type: "presence", state: "中".repeat(300) }));
  check(await until(() => p2.frames.some((f) => f.type === "presence" && f.peer.state?.length === 300)) && !p1.ended(),
    "presence under the cap still relays, and the socket survives");
  p1.ws.close(); p2.ws.close();

  // --- Presence relay: batches, the legacy wire, coalescing (issue #165) ---------
  {
    const b = await room(acct("batch"));
    check((await part(b.id, b.key, "/tickets", "POST", { presence: "each" })).status === 400, "an unknown ticket presence option is 400");
    const l1 = await sock(b.id, b.key), b1 = await sock(b.id, b.key, "batch"), b2 = await sock(b.id, b.key, "batch");
    const conn = (s) => s.frames.find((f) => f.type === "ready").conn;
    // What a client believes about its peers, rebuilt from every frame it received, either wire.
    const view = (s) => {
      const m = new Map();
      for (const f of s.frames) {
        if (f.type === "ready") for (const p of f.peers) m.set(p.conn, p.state);
        if (f.type === "presence") { for (const p of f.peers ?? [f.peer]) m.set(p.conn, p.state); for (const c of f.left ?? []) m.delete(c); }
        if (f.type === "left") m.delete(f.conn);
      }
      return m;
    };
    const pres = (s) => s.frames.filter((f) => f.type === "presence" || f.type === "left");
    b1.ws.send(JSON.stringify({ type: "presence", state: { n: 1 } }));
    check(await until(() => b2.frames.some((f) => f.type === "presence" && Array.isArray(f.left) && f.peers?.some((p) => p.conn === conn(b1) && p.cred === "w" && p.state?.n === 1))),
      "a batch socket gets {type: presence, peers: [{conn, cred, state}], left: []}");
    check(await until(() => l1.frames.some((f) => f.type === "presence" && f.peer?.conn === conn(b1) && f.peer.state?.n === 1)) &&
      !pres(l1).some((f) => f.peers), "a socket that did not ask keeps the legacy wire: one peer per frame");
    await sleep(300);
    check(!pres(b1).some((f) => (f.peers ?? [f.peer]).some((p) => p.conn === conn(b1))), "a batch never carries the receiver's own change");

    // Rate: a bucket holding one second of the rate (5 messages), refilled at 5/s.
    const refused = () => b1.frames.filter((f) => f.error === "presence_rate").length;
    const say = (n) => b1.ws.send(JSON.stringify({ type: "presence", state: { n } }));
    await sleep(1200);
    for (const n of [2, 3, 4, 5, 6, 7]) say(n);
    check(await until(() => refused() === 1) && b1.frames.find((f) => f.error === "presence_rate").retry_after > 0,
      "five presence messages at once pass; the sixth is 429 presence_rate with retry_after");
    await sleep(300);
    check(refused() === 1 && view(b2).get(conn(b1))?.n === 6 && view(l1).get(conn(b1))?.n === 6, "a refused message changes nothing: peers hold the last accepted one");
    // Arrivals an honest 5/s sender can produce when its messages are delayed and bunched.
    // (1) One message 150 ms late: 0, 350, 400, 600 ms. (2) A stall that delivers three
    // together, then four together, inside an otherwise steady 200 ms cadence.
    await sleep(1200);
    let at = Date.now();
    for (const ms of [0, 350, 400, 600]) { await sleep(Math.max(0, at + ms - Date.now())); say(10 + ms); }
    await sleep(1200); at = Date.now();
    for (const [ms, k] of [[0, 1], [200, 1], [800, 3], [1000, 1], [1800, 4], [2000, 1], [2200, 1]]) {
      await sleep(Math.max(0, at + ms - Date.now())); for (let j = 0; j < k; j++) say(100 + ms + j);
    }
    await sleep(300);
    check(refused() === 1 && view(b2).get(conn(b1))?.n === 2300, "a late message, and stalls that deliver three and then four messages together, are not refused at 5/s");
    // The average still holds: 20 messages at 10/s get about half refused once the bucket is spent.
    await sleep(1200); at = Date.now();
    for (let k = 0; k < 20; k++) { await sleep(Math.max(0, at + k * 100 - Date.now())); say(3000 + k); }
    await sleep(300);
    const over = refused() - 1;
    check(over >= 4 && over <= 9, `a sender at twice the rate is refused once its second of credit is spent (${over} of 20)`);
    // JSON that is not an object with a string type used to throw inside the room or be
    // silently ignored. Each gets a 400 json error; the socket stays open.
    const seen = b1.frames.filter((f) => f.error === "json").length;
    const bad = ["null", "5", "\"x\"", "true", "[]", "[{\"type\":\"presence\"}]", "{}", "{\"type\":5}", "{\"type\":null}", "{"];
    for (const raw of bad) b1.ws.send(raw);
    check(await until(() => b1.frames.filter((f) => f.error === "json").length === seen + bad.length) && b1.ws.readyState === 1,
      `null, primitives, arrays, an object without a string type and broken JSON each get a 400 json error (${bad.length}), and the socket stays open`);
    // An append's idem: a nonempty string, or a nonzero finite number (accepted before, still accepted).
    // Booleans, objects and arrays are refused on purpose: SQLite used to coerce them into keys.
    const refusedIdem = [true, false, {}, [], [1], { a: 1 }, "", null, 0];
    for (const idem of refusedIdem) b1.ws.send(JSON.stringify({ type: "append", idem, data: 1 }));
    check(await until(() => b1.frames.filter((f) => f.error === "idem_required").length === refusedIdem.length),
      `an append whose idem is a boolean, an object, an array, empty, null or zero is 400 idem_required (${refusedIdem.length} forms)`);
    for (const idem of ["k-string", 7, 1.5, -3]) { b1.ws.send(JSON.stringify({ type: "append", idem, data: String(idem) })); b1.ws.send(JSON.stringify({ type: "append", idem, data: String(idem) })); }
    const acksOf = (idem) => b1.frames.filter((f) => f.type === "ack" && f.idem === idem);
    check(await until(() => ["k-string", 7, 1.5, -3].every((idem) => acksOf(idem).length === 2)) && ["k-string", 7, 1.5, -3].every((idem) => new Set(acksOf(idem).map((f) => f.seq)).size === 1)
      && new Set(["k-string", 7, 1.5, -3].map((idem) => acksOf(idem)[0].seq)).size === 4,
      "a string idem and nonzero numeric idems (7, 1.5, -3) are accepted, each idempotent, each its own key, and the ack echoes the idem as sent");
    // The same over HTTP: a JSON body that is not an object.
    const http = async (path, body) => (await fetch(`${BASE}/${b.id}${path}`, { method: "POST", body, headers: { Authorization: `Bearer ${b.key}`, "Content-Type": "application/json", "Idempotency-Key": `h${Math.random()}` } }));
    const logs = await Promise.all(["5", "\"x\"", "null", "[1]", "true"].map((body) => http("/log", body)));
    check(logs.every((r) => r.status === 400), `POST /log with a non-object JSON body is 400 data_required (${logs.map((r) => r.status).join(",")})`);
    const tix = await Promise.all(["null", "5", "[]", "\"x\""].map((body) => http("/tickets", body)));
    check(tix.every((r) => r.status === 200), `POST /tickets with a non-object JSON body mints a default ticket (${tix.map((r) => r.status).join(",")})`);
    const mg = (await owner(b.ownerId, `/rooms/${b.id}/credentials`, "POST", { role: "manage", label: "m-json" })).body.credentials[0];
    const redact = async (body) => { const r = await fetch(`${BASE}/${b.id}/redact`, { method: "POST", body, headers: { Authorization: `Bearer ${mg.secret}`, "Content-Type": "application/json" } }); return { status: r.status, body: await r.json().catch(() => null) }; };
    // seq: an integer or a string of plain digits (leading zeros allowed). Other strings that
    // SQLite used to coerce into a match ("1.0", "1e0") are refused on purpose.
    const seven = acksOf(7)[0].seq;
    const noRow = await Promise.all(["null", "5", "[]", "{\"seq\":{}}", "{\"seq\":1.5}", "{\"seq\":\"x\"}", "{\"seq\":\"999\"}", "{\"seq\":999}", "{\"seq\":true}",
      JSON.stringify({ seq: `${seven}.0` }), JSON.stringify({ seq: `${seven}e0` }), JSON.stringify({ seq: ` ${seven}` }), JSON.stringify({ seq: `-${seven}` })].map(redact));
    check(noRow.every((r) => r.status === 404), `POST /redact with a non-object body, a seq that is not a whole number or plain digits ("${seven}.0", "${seven}e0"), or no such entry is 404 no_such_entry (${noRow.map((r) => r.status).join(",")})`);
    const asNumber = await redact(JSON.stringify({ seq: seven })), asDigits = await redact(JSON.stringify({ seq: String(seven) })), padded = await redact(JSON.stringify({ seq: String(seven).padStart(16, "0") }));
    check(asNumber.status === 200 && asNumber.body.seq === seven && asDigits.status === 200 && asDigits.body.seq === String(seven) && padded.status === 200 && padded.body.seq === String(seven).padStart(16, "0"),
      "a seq given as an integer, as digits or as zero-padded digits redacts, and the reply echoes it as sent");
    const long33 = String(seven).padStart(33, "0"), long5k = String(seven).padStart(5000, "0"), r33 = await redact(JSON.stringify({ seq: long33 })), r5k = await redact(JSON.stringify({ seq: long5k }));
    check(r33.status === 200 && r33.body.seq === long33 && r5k.status === 200 && r5k.body.seq === long5k, "a seq padded to 33 digits, and to 5,000, still redacts and is echoed exactly (no length cap, as before)");
    const huge = await redact(JSON.stringify({ seq: "9".repeat(40) }));
    check(huge.status === 404, "a digit string too large to be an entry number is 404, not an error");
    check(b1.ws.readyState === 1 && (await part(b.id, b.key)).status === 200, "the room still answers after all of that");
    // A new socket starts with a full bucket (a partly empty one never refills at exactly 5/s).
    const fresh = await sock(b.id, b.key, "batch");
    for (let n = 0; n < 6; n++) fresh.ws.send(JSON.stringify({ type: "presence", state: { fresh: n } }));
    await sleep(400);
    check(fresh.frames.filter((f) => f.error === "presence_rate").length === 1, "a new socket may send five at once; the sixth is refused");
    fresh.ws.close();
    await sleep(1200);

    // Coalescing: 12 sockets on both wires each send 12 changes, a third leave. Every
    // remaining socket must end with exactly the latest state of every remaining peer.
    const crowd = [l1, b1, b2];
    for (let i = 3; i < 12; i++) crowd.push(await sock(b.id, b.key, i % 2 ? "batch" : undefined));
    for (const s of crowd) s.frames.splice(0, s.frames.length, s.frames.find((f) => f.type === "ready"));   // views restart below
    const truth = new Map(), t0 = Date.now();
    await Promise.all(crowd.map(async (s, i) => {
      for (let k = 1; k <= 12; k++) {
        await sleep(210 + Math.random() * 30);
        s.ws.send(JSON.stringify({ type: "presence", state: { i, k } }));
        truth.set(conn(s), k);
      }
    }));
    const storm = Date.now() - t0;
    const gone = crowd.filter((_, i) => i % 3 === 2), stay = crowd.filter((_, i) => i % 3 !== 2);
    for (const s of gone) { s.ws.close(); truth.delete(conn(s)); }
    // Late joiners learn of peers from ready; everyone else from frames. Compare what each can know.
    const agrees = (s) => { const v = view(s); return stay.every((o) => o === s || v.get(conn(o))?.k === truth.get(conn(o))) && gone.every((o) => !v.has(conn(o))); };
    check(await until(() => stay.every(agrees), 5000), "after a storm and departures, every socket on either wire holds each remaining peer's latest state and no departed peer");
    const most = Math.max(...stay.filter((s) => pres(s).some((f) => f.peers)).map((s) => pres(s).length));
    check(most <= storm / 100 + 8 && most < 11 * 12, `a batch socket got at most one presence frame per tick (${most} frames in ${storm} ms; one per change would be ${11 * 12})`);
    check(!crowd.some((s) => s.frames.some((f) => f.error === "presence_rate")), "senders at 4 to 5/s are never rate limited");
    for (const s of stay) s.ws.close();
  }

  // --- Leave a room for the kill-switch phase ----------------------------------
  const k = acct("killswitch");
  const kr = await room(k);
  writeFileSync(STATE, JSON.stringify({ owner: k, room: kr.id, key: kr.key }));
}

if (phase === "low") {
  // Telemetry collector stand-in: records what the cron would POST. Another process
  // on its port takes the Worker's POSTs without an error here, so look first.
  check(await fetch("http://localhost:8799/").then(() => false, () => true), "port 8799 is free for the collector stand-in (if not, the export checks below fail)");
  const received = [];
  const stubServer = http.createServer((req, res) => {
    let b = ""; req.on("data", (d) => (b += d));
    req.on("end", () => { received.push({ auth: req.headers.authorization, body: JSON.parse(b) }); res.writeHead(202).end(); });
  }).listen(8799);

  const w = acct("low");
  const lim = (await owner(w, "/rooms/limits")).body;
  check(lim.max_sockets_per_room === 3 && lim.max_room_bytes === 4096, "getLimits reports the lowered, enforced limits");

  // room_busy: the fourth socket is refused at upgrade.
  const r = await room(w, { codec: "yjs" });
  const socks = [await sock(r.id, r.key), await sock(r.id, r.key), await sock(r.id, r.key)];
  const fourth = await upgradeStatus(r.id, r.key);
  check(socks.every((s) => s.frames.some((f) => f.type === "ready")) && fourth.status === 429 &&
    JSON.parse(fourth.body).error === "room_busy", "the socket past MAX_SOCKETS_PER_ROOM gets 429 room_busy");
  socks[0].ws.close();
  await sleep(300);
  check((await upgradeStatus(r.id, r.key)).status === 101, "a slot frees when a socket closes");

  // room_full: stored bytes are capped; the over-cap append gets 507.
  const j = await room(w);
  const statuses = [];
  for (let i = 0; i < 6; i++)
    statuses.push((await part(j.id, j.key, "/log", "POST", { data: "x".repeat(1000) }, { "Idempotency-Key": `f${i}` })).status);
  const full = await part(j.id, j.key, "/log", "POST", { data: "y" }, { "Idempotency-Key": "small" });
  check(statuses.slice(0, 4).every((s) => s === 200) && statuses[4] === 507 && full.status === 200,
    `appends past MAX_ROOM_BYTES get 507 room_full; a small one still fits (${statuses.join(",")})`);
  const body = await (await part(j.id, j.key, "/log", "POST", { data: "z".repeat(1000) }, { "Idempotency-Key": "f9" })).json();
  check(body.error === "room_full", "the refusal names room_full");
  const info = (await owner(w, `/rooms/${j.id}`)).body;
  check(info.bytes <= 4096 && info.bytes > 4000, `getRoom reports stored bytes (${info.bytes})`);

  // Presence budgets (this phase: 600 bytes and 2 frames per tick for the room): what does not fit waits for a later tick, latest state only, nothing lost.
  {
    const pb = await room(w), big = "x".repeat(250);
    const [s1, s2, s3] = [await sock(pb.id, pb.key, "batch"), await sock(pb.id, pb.key, "batch"), await sock(pb.id, pb.key, "batch")];
    await sleep(300);
    s1.ws.send(JSON.stringify({ type: "presence", state: { a: 1, big } }));   // leading edge: goes out alone
    s1.ws.send(JSON.stringify({ type: "presence", state: { a: 2, big } }));   // these two queue for the next tick,
    s2.ws.send(JSON.stringify({ type: "presence", state: { b: 1, big } }));   // and the per-socket budget (200 B) holds one
    const got = () => s3.frames.filter((f) => f.type === "presence" && f.peers.some((p) => p.state));
    check(await until(() => got().some((f) => f.peers[0].state.a === 2) && got().some((f) => f.peers[0].state.b === 1), 3000) &&
      got().every((f) => f.peers.length === 1), `over the byte budget, changes arrive one batch per tick, none lost (${got().length} frames)`);
    for (const s of [s1, s2, s3]) s.ws.close();
    await sleep(300);
    const q1 = await sock(pb.id, pb.key), q2 = await sock(pb.id, pb.key), q3 = await sock(pb.id, pb.key);
    await sleep(300);
    q1.ws.send(JSON.stringify({ type: "presence", state: { a: 1 } }));
    q1.ws.send(JSON.stringify({ type: "presence", state: { a: 2 } }));
    q2.ws.send(JSON.stringify({ type: "presence", state: { b: 1 } }));
    const seen = () => q3.frames.filter((f) => f.type === "presence" && f.peer.state);
    check(await until(() => seen().some((f) => f.peer.state.a === 2) && seen().some((f) => f.peer.state.b === 1), 3000),
      "legacy sockets under the frame budget still converge on the latest states");
    for (const s of [q1, q2, q3]) s.ws.close();
    await sleep(500);

    // A backlog legacy sockets cannot drain (here: one change per tick, while a third
    // connection comes and goes 30 times) is dropped, and they are told to reconnect.
    const k1 = await sock(pb.id, pb.key), k2 = await sock(pb.id, pb.key);
    for (let i = 0; i < 30 && !k1.ended(); i++) (await sock(pb.id, pb.key)).ws.close();
    check(await until(() => k1.ended() === "resync" && k2.ended() === "resync", 3000),
      `a legacy presence backlog past twice the socket limit ends legacy sockets with 'resync', which clients treat as reconnect (${k1.ended()}, ${k2.ended()})`);
    k1.ws.close(); k2.ws.close();
    await sleep(500);
    const k3 = await sock(pb.id, pb.key);
    check(k3.frames.find((f) => f.type === "ready").peers.length === 0, "after the resync a new socket's ready snapshot is right");
    k3.ws.close();
    // A batch socket is never closed for it: departures ride along in its batches.
    const g1 = await sock(pb.id, pb.key, "batch");
    let shut = false; g1.ws.addEventListener("close", () => (shut = true));
    for (let i = 0; i < 30; i++) (await sock(pb.id, pb.key)).ws.close();
    await sleep(500);
    check(!shut, "a batch socket stays open through the same churn");
    g1.ws.close();
  }

  // Telemetry: counts reach metric_windows within ~10 s, closed vocabulary only.
  const p = await sock(j.id, j.key), q = await sock(j.id, j.key);
  p.ws.send(JSON.stringify({ type: "presence", state: { nick: "Owl" } }));
  await sleep(11_500);
  const m = d1("SELECT * FROM metric_windows");
  const names = new Set(m.map((x) => x.name));
  for (const n of ["room.lifecycle", "room.appends", "room.append.bytes", "room.connections", "room.presence", "room.fanout.frames"])
    check(names.has(n), `metric_windows has ${n}`);
  const blob = JSON.stringify(m);
  check(![w, r.id, j.id, j.key, "Owl"].some((s) => blob.includes(s)), "no owner, room id, secret or presence state in telemetry");
  const full507 = m.find((x) => x.name === "room.appends" && JSON.parse(x.attrs).outcome === "room_full");
  check(full507?.value === 3, `room_full appends counted (${full507?.value})`);
  const busy = m.find((x) => x.name === "room.connections" && JSON.parse(x.attrs).outcome === "room_busy");
  check(busy?.value >= 1, "room_busy connections counted");

  // Export: age the windows so the cron sees them complete, then check the POST.
  d1("UPDATE metric_windows SET window_start = window_start - 3600000");
  await cron();
  const sent = received.flatMap((x) => x.body.points);
  check(received.length >= 1 && received.every((x) => x.auth === "Bearer local-test-writer-not-a-secret" &&
    x.body.source === "rooms" && x.body.schema_version === 1 && /^[0-9a-f-]{36}$/.test(x.body.batch_id)),
    `cron exports to the collector (${received.length} batch, ${sent.length} points)`);
  check(sent.every((pt) => pt.kind === "sum" && pt.temporality === "delta" && typeof pt.attributes === "object"), "points are delta sums with attribute objects");
  check(d1("SELECT COUNT(*) AS n FROM metric_windows WHERE window_start < " + (Date.now() - 1800000))[0].n === 0, "exported windows are deleted");
  // The room cap counts UTF-8 bytes: 1500 "é" is 1502 UTF-16 units but 3002 bytes.
  const u = await room(w);
  const u1 = await part(u.id, u.key, "/log", "POST", { data: "é".repeat(1500) }, { "Idempotency-Key": "u1" });
  const u2 = await part(u.id, u.key, "/log", "POST", { data: "é".repeat(1500) }, { "Idempotency-Key": "u2" });
  check(u1.status === 200 && u2.status === 507 && (await owner(w, `/rooms/${u.id}`)).body.bytes === 3002,
    "room bytes are UTF-8: a second 3 KB non-ASCII entry is room_full under a 4 KiB cap");
  const noScope = await part(u.id, u.key, "/redact", "POST", { seq: 1 });
  check(noScope.status === 403 && (await noScope.json()).need === "manage", "redact with a write link is 403, need: manage");

  // A full yjs room that is already one merged entry is not recompacted on every refusal.
  const yf = await room(w, { codec: "yjs" });
  const ydoc = new Y.Doc(), noise = () => Array.from({ length: 900 }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join("");
  const upd = () => { const sv = Y.encodeStateVector(ydoc); ydoc.getText("t").insert(0, noise()); return Buffer.from(Y.encodeStateAsUpdate(ydoc, sv)).toString("base64"); };
  const ys = [];
  for (let i = 0; i < 5; i++) ys.push((await part(yf.id, yf.key, "/log", "POST", { data: upd() }, { "Idempotency-Key": `y${i}` })).status);
  const first = (await (await part(yf.id, yf.key, "/log?after=0")).json()).entries;
  await sleep(50);
  const again = (await part(yf.id, yf.key, "/log", "POST", { data: upd() }, { "Idempotency-Key": "y9" })).status;
  const second = (await (await part(yf.id, yf.key, "/log?after=0")).json()).entries;
  check(ys.includes(507) && again === 507 && first.length === 1 && second.length === 1 && first[0].ts === second[0].ts,
    `a full, compacted yjs room refuses without recompacting (${ys.join(",")}; merged entry ts unchanged)`);

  for (const s of [p, q, ...socks]) s.ws.close();
  stubServer.close();
}

if (phase === "off") {
  const s = JSON.parse(readFileSync(STATE, "utf8"));
  check((await part(s.room, s.key)).status === 503, "kill switch: participant request gets 503");
  check((await fetch(`${BASE}/${s.room}/tickets`, { method: "OPTIONS" })).status === 503, "kill switch: preflight gets 503 too");
  const rpcs = await Promise.all([owner(s.owner, "/rooms/limits"), owner(s.owner, "/rooms", "POST", {}), owner(s.owner, `/rooms/${s.room}`)]);
  check(rpcs.every((r) => r.body?.error === "disabled"), "kill switch: RPC returns disabled");
  check((await fetch(`${BASE}/`)).status === 200, "GET / still answers");
  const r = await owner(s.owner, "/retire", "POST");
  check(r.body?.retired === true && r.body.rooms === 1, "retireOwner works while disabled");
  check(rows(s.room).length === 0, "and removes the D1 row");
}

console.log(failures ? `\n${failures} failed` : `\n${phase}: all passed`);
process.exit(failures ? 1 : 0);
