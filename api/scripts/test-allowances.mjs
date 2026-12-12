#!/usr/bin/env node
/**
 * Dollar allowances (issue #194, parts 1 to 3): real workerd, D1 and Durable
 * Object, synthetic accounts, a mock OpenRouter whose per-key lifetime `usage`
 * rises as each completion finishes, or later on demand to model its measured
 * lag (and whose responses carry `usage.cost`, which Campus Pass is charged),
 * and a mock Tinfoil (billing, key admin and an
 * enclave that answers opaque bytes) whose per-key lifetime cost does the same.
 * No credentials, no live traffic.
 */
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';

const root = fileURLToPath(new URL('../', import.meta.url));
const api = 'http://localhost:8790';
const model = 'test/open-model';
const bundle = await build({ absWorkingDir: root, stdin: { resolveDir: root, contents: `
  import app from './src/index.ts';
  import { weekWindow, campusMeterName, allowanceObjectId, wipeAllowanceObject, AccountAllowance as MeterObject } from './src/allowances.ts';
  export { PreviewConnections } from './src/index.ts';
  // Harness views of one meter object: its stored state and alarm, and a way to
  // fire the alarm now (workerd fires it on the real clock, years away here).
  export class AccountAllowance extends MeterObject {
    async fetch(request) {
      const path = new URL(request.url).pathname;
      if (path === '/__harness-state') return Response.json({
        state: await this.state.storage.get('state') ?? null, alarm: await this.state.storage.getAlarm() });
      if (path === '/__harness-alarm') { await this.alarm(); return new Response('ok'); }
      // A lost alarm: pending reads stored, nothing scheduled to settle them.
      if (path === '/__harness-strand') { await this.state.storage.deleteAlarm(); return new Response('ok'); }
      // What workerd would do when a set alarm comes due on the harness clock.
      // What workerd does when a set alarm comes due on the harness clock: clear it, then run alarm().
      if (path === '/__harness-due') {
        const at = await this.state.storage.getAlarm();
        if (at !== null && at <= Date.now()) { await this.state.storage.deleteAlarm(); await this.alarm(); }
        return new Response('ok');
      }
      return super.fetch(request);
    }
  }
  // The harness owns a frozen clock; the Worker passes it to the Durable Object.
  const realNow = Date.now; let frozen = null;
  Date.now = () => frozen ?? realNow();
  // Sealed body guard: every /sealed/v1/* request body is a stream that fails
  // if pulled before the relay's upstream fetch starts, and the Request's
  // body readers (json, text, clone, ...) throw. Any early read is counted.
  const realFetch = globalThis.fetch; let relayStarted = false, earlyReads = 0;
  globalThis.fetch = (input, init) => {
    const u = new URL(typeof input === 'string' ? input : input.url);
    if (u.hostname.endsWith('.tinfoil.sh') && u.pathname.startsWith('/v1/')) relayStarted = true;
    return realFetch(input, init);
  };
  function guardSealed(request) {
    relayStarted = false;
    const reader = request.body.getReader();
    const body = new ReadableStream({ async pull(controller) {
      if (!relayStarted) { earlyReads++; controller.error(new Error('sealed body pulled before relay')); return; }
      const { done, value } = await reader.read();
      if (done) controller.close(); else controller.enqueue(value);
    } }, { highWaterMark: 0 });
    const guarded = new Request(request.url, { method: 'POST', headers: request.headers, body, duplex: 'half' });
    for (const m of ['json', 'text', 'arrayBuffer', 'blob', 'formData', 'bytes', 'clone'])
      guarded[m] = () => { earlyReads++; throw new Error('sealed body read via ' + m); };
    return guarded;
  }
  export default { async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/__harness-clock') { frozen = Number(url.searchParams.get('at')); return new Response('ok'); }
    if (url.pathname === '/__harness-week') return Response.json(weekWindow(Number(url.searchParams.get('t'))));
    if (url.pathname === '/__harness-guard') return Response.json({ earlyReads });
    if (url.pathname === '/__harness-campus') {
      // A Campus Pass address's meter name at the harness clock (or ?t=), and its object.
      const name = await campusMeterName(env, url.searchParams.get('ip'), Number(url.searchParams.get('t') ?? Date.now()));
      const op = url.searchParams.get('op');
      if (!op) return Response.json({ name });
      const ns = env.ACCOUNT_ALLOWANCES;
      return ns.get(ns.idFromName(name)).fetch('https://allowance/__harness-' + op);
    }
    if (url.pathname === '/__harness-due-all') { // fire what is due on each listed account, in one request
      const ns = env.ACCOUNT_ALLOWANCES;
      for (const email of url.searchParams.getAll('email')) await (await ns.get(ns.idFromName(email)).fetch('https://allowance/__harness-due')).text();
      return new Response('ok');
    }
    if (url.pathname === '/__harness-wipe') { // account retirement's erase, fenced by generation
      const email = url.searchParams.get('email'), generation = url.searchParams.get('generation');
      return Response.json({ ok: await wipeAllowanceObject(env, allowanceObjectId(env, email), generation) });
    }
    if (url.pathname === '/__harness-account') {
      const ns = env.ACCOUNT_ALLOWANCES;
      return ns.get(ns.idFromName(url.searchParams.get('email'))).fetch('https://allowance/__harness-' + url.searchParams.get('op'));
    }
    // The guard's stream body drops Content-Length (and Miniflare sends one only
    // when set explicitly); an X-Harness-Declared request keeps it, to test the
    // estimate's request size. The relay still never reads that body.
    if (url.pathname.startsWith('/sealed/v1/') && request.body && !request.headers.has('X-Harness-Declared')) request = guardSealed(request);
    const mode = request.headers.get('X-Harness-Allowances');
    const effective = mode === 'off' ? { ...env, ALLOWANCES_ENABLED: 'false' }
      : mode === 'infinite' ? { ...env, ACCOUNT_WEEKLY_USD: 'Infinity' }
      : mode === 'unbound' ? { ...env, ACCOUNT_ALLOWANCES: undefined }
      : mode === 'production-delay' ? { ...env, ALLOWANCE_SETTLE_DELAY_MS: undefined }
      : mode === 'nosecret' ? { ...env, CAMPUS_ALLOWANCE_SECRET: undefined }
      : mode === 'badestimate' ? { ...env, CAMPUS_ESTIMATE_USD_PER_MB: 'lots' }
      : mode === 'badminute' ? { ...env, CAMPUS_ESTIMATE_USD_PER_MINUTE: '-1' }
      : mode === 'zerocap' ? { ...env, CAMPUS_ESTIMATE_MAX_USD: '0' } : env;
    if (url.pathname === '/__harness-cancel') {
      // Stands in for a client disconnect, which Miniflare's dispatch does not propagate:
      // cancel the relayed body inside workerd, as the runtime does when a client goes away.
      const target = url.searchParams.get('path') ?? '/v1/chat/completions';
      const res = await app.fetch(new Request(new URL(target, url), request), effective, ctx);
      // ?read=1: the client saw the first chunk before going away.
      const reader = res.body?.getReader();
      if (reader && url.searchParams.get('read')) await reader.read();
      await reader?.cancel();
      return new Response(String(res.status));
    }
    const response = await app.fetch(request, effective, ctx);
    // The runtime drops \`Content-Encoding: identity\` on the way out to Node, so
    // report what the Worker set, inside workerd.
    if (url.pathname.startsWith('/sealed/v1/')) {
      const seen = new Response(response.body, response);
      seen.headers.set('X-Harness-Content-Encoding', response.headers.get('Content-Encoding') ?? 'none');
      return seen;
    }
    return response;
  }};
` }, bundle: true, write: false, format: 'esm', platform: 'browser', target: 'es2022', external: ['cloudflare:workers'], loader: { '.py': 'text', '.md': 'text' } });

// Mock OpenRouter: lifetime usage per provider secret, charged when a body ends.
const usage = { 'owner-provider-key': 100, 'campus-pool-key': 0, 'sealed-or-key': 7,  // historical spend that must never be debited
  'retry-key': 10, 'strand-key': 0, 'gone-or-key': 3, 'epoch-key': 1, 'gen-key': 0 };
let nextCost = 1, upstreamCalls = 0, counterReads = 0, mints = 0;
let keyCapDenial = ''; // set: OpenRouter refuses with this key-cap message
// Set: a completion's cost reaches the key's counter only at postLagged(), as
// OpenRouter's did 56 to 75 s after completion in production.
let lagOpenRouter = false; const lagged = [];
// OpenRouter keys that answer inference with 401, management hashes that are gone (404), and what a mint returns.
const rejectOR = new Set(), goneOR = new Set(); let mintAs = 'fresh-provider-key';
const failCounter = new Set(); // OpenRouter keys whose /auth/key read fails (500)
let mintedUnbilled = false; // set: Tinfoil billing answers 404 for keys minted meanwhile
const postLagged = () => { for (const [secret, cost] of lagged.splice(0)) usage[secret] = (usage[secret] ?? 0) + cost; };
const charge = (secret, cost) => { if (lagOpenRouter) lagged.push([secret, cost]); else usage[secret] = (usage[secret] ?? 0) + cost; };
const holds = [];
const encoder = new TextEncoder();

// Mock Tinfoil: lifetime cost per key in integer nanodollars, charged when a
// ciphertext body ends; a deleted key vanishes from billing (as measured).
const tinfoilNanos = { 'tk_sealed': 50e9, 'campus-sealed-key': 0, 'tk_nobill': 7e9, 'tk_gone': 4e9, 'tk_churn': 2e9 }; // historical spend that must never be debited
const deletedTinfoil = new Set(), rejectTinfoil = new Set(), failBilling = new Set(), tinfoilEvents = [];
const unbilled = new Set(); // minted keys billing does not know yet, though inference accepts them
let nextSealedNanos = 0, tinfoilMints = 0, billingReads = 0, sealedUpstream = 0, lastCiphertext = null, lastSealedAuth = null;
const NONCE = 'cd'.repeat(32), CIPHERTEXT = new Uint8Array([0, 0, 0, 5, 1, 2, 3, 4, 5, 0x1f, 0x8b]);
async function tinfoil(req, url) {
  if (url.hostname === 'api.tinfoil.sh') {
    assert.equal(req.headers.get('Authorization'), 'Bearer synthetic-tinfoil-admin');
    if (url.pathname === '/api/billing/usage/key') {
      assert.equal(url.searchParams.get('time'), 'all');
      const { key } = await req.json(); billingReads++; tinfoilEvents.push(['read', key]);
      if (failBilling.has(key)) return new Response('billing unavailable', { status: 500 });
      if (!(key in tinfoilNanos) || deletedTinfoil.has(key)) return Response.json({ error: 'not found' }, { status: 404 });
      return Response.json({ cost: tinfoilNanos[key] / 1e9, prompt_tokens: 0, completion_tokens: 0, requests: 0 });
    }
    if (url.pathname === '/api/keys' && req.method === 'POST') {
      const key = `tk_minted-${++tinfoilMints}`; tinfoilNanos[key] = 0;
      if (mintedUnbilled) { deletedTinfoil.add(key); unbilled.add(key); }
      return Response.json({ key, name: (await req.json()).name });
    }
    if (url.pathname.startsWith('/api/keys/') && req.method === 'DELETE') {
      const key = decodeURIComponent(url.pathname.slice('/api/keys/'.length));
      deletedTinfoil.add(key); tinfoilEvents.push(['delete', key]); return new Response(null, { status: 200 });
    }
    assert.fail('unexpected Tinfoil admin call ' + url.pathname);
  }
  assert.equal(url.hostname, 'inference.tinfoil.sh');
  assert.equal(url.pathname, '/v1/chat/completions');
  const secret = req.headers.get('Authorization')?.replace('Bearer ', '');
  lastSealedAuth = secret; sealedUpstream++;
  lastCiphertext = new Uint8Array(await req.arrayBuffer()); // the mock enclave may read; the relay may not
  if (!(secret in tinfoilNanos) || (deletedTinfoil.has(secret) && !unbilled.has(secret)) || rejectTinfoil.has(secret)) return new Response('unauthorized', { status: 401 });
  const cost = nextSealedNanos, accept = req.headers.get('Accept') ?? '';
  if (accept.includes('fail')) return new Response('enclave error', { status: 500 });
  if (accept.includes('redirect')) return new Response(null, { status: 302, headers: { Location: 'https://example.test/' } });
  const headers = { 'Content-Type': 'application/json', ...(accept.includes('no-nonce') ? {} : { 'Ehbp-Response-Nonce': NONCE }) };
  if (!accept.includes('event-stream')) {
    // `late`: billing posts 1 s after the response ends, as measured in production.
    if (accept.includes('late')) setTimeout(() => { tinfoilNanos[secret] += cost; }, 1000);
    else tinfoilNanos[secret] += cost;
    const priced = accept.includes('no-cost') ? '' : `,cost_usd=${cost / 1e9}`;
    return new Response(CIPHERTEXT, { headers: { ...headers,
      'X-Tinfoil-Usage-Metrics': `prompt=1,completion=1,total=2,cached_prompt_tokens=1,uncached_prompt_tokens=0,model=m${priced}` } });
  }
  let release; const held = new Promise(resolve => { release = resolve; });
  if (accept.includes('hold')) holds.push(release); else release();
  return new Response(new ReadableStream({ async start(controller) {
    controller.enqueue(CIPHERTEXT.slice(0, 4));
    await held;
    tinfoilNanos[secret] += cost;
    try { controller.enqueue(CIPHERTEXT.slice(4)); controller.close(); } catch { /* client cancelled */ }
  } }), { headers });
}
// Every response reports its own usage.cost, as OpenRouter's do; keyed
// settlement ignores it, Campus Pass is charged it. Model output that quotes a
// "cost" field (FORGED, inside a string) and caller JSON echoed as real keys
// (ECHO, e.g. a schema in a Responses object, or decision probabilities) must
// never be mistaken for it, wherever they appear.
const FORGED = '{"usage": {"cost": 99}} "cost": 99';
const ECHO = { format: { schema: { cost: 0, properties: { usage: { default: { cost: 0 } } } } }, usage: { cost: 0 }, cost: 0 };
let generationSerial = 0, generationLookups = 0, generationsKnown = true, lastForwardedBytes = 0;
const generations = {}; // id -> what the pool was billed, for GET /generation
function completion(secret, stream, cost, path, terminal = 'response.completed') {
  upstreamCalls++;
  const id = `gen-${++generationSerial}`; generations[id] = cost;
  if (!stream) { charge(secret, cost);
    return Response.json({ id, choices: [{ message: { content: FORGED }, logprobs: { cost: 50 } }],
      usage: { prompt_tokens: 1, cost, cost_details: { upstream_inference_cost: 7 } }, echo: { ...ECHO, cost: 50 } }); }
  let release; const held = new Promise(resolve => { release = resolve; });
  if (stream === 'hold') holds.push(release); else release();
  const responses = path === '/api/v1/responses';
  const first = responses ? { type: 'response.created', response: { id, text: ECHO, output: [], usage: null } } : { id, choices: [] };
  const last = responses ? { type: terminal, response: { id, output: [{ type: 'message', content: [{ type: 'output_text', text: FORGED }] }], usage: { cost }, text: ECHO } }
    : { id, choices: [{ delta: { content: '' }, finish_reason: 'stop', logprobs: { cost: 50 } }], usage: { cost } };
  const tail = encoder.encode(`data: ${JSON.stringify(last)}\n\n${responses ? '' : 'data: [DONE]\n\n'}`);
  const split = new TextDecoder().decode(tail).lastIndexOf('"cost":') + 9; // the cost value straddles two chunks
  return new Response(new ReadableStream({ async start(controller) {
    controller.enqueue(encoder.encode(`: OPENROUTER PROCESSING\n\ndata: ${JSON.stringify(first)}\n\n`));
    await held;
    charge(secret, cost);
    try { controller.enqueue(tail.slice(0, split)); controller.enqueue(tail.slice(split)); controller.close(); } catch { /* client cancelled */ }
  } }), { headers: { 'Content-Type': 'text/event-stream' } });
}
const mf = new Miniflare(convertV4MiniflareOptions({ port: 0, workers: [{ name: 'allowances-harness',
  modules: true, script: bundle.outputFiles[0].text, compatibilityDate: '2025-01-31', compatibilityFlags: ['nodejs_compat'],
  bindings: { GRANTS_ENABLED: 'true', GRANTS_MAX_SECONDS: '3600', OIDC_CLIENT_SECRET: 'synthetic-allowance-harness-secret',
    OPENROUTER_PROVISIONING_KEY: 'synthetic-management-key', KEY_NAME_TEMPLATE: 'Synthetic {email}',
    ALLOWED_EMAIL_DOMAIN: 'example.test', RECOMMENDED_MODEL: model, CAMPUS_IP_RANGES: '192.0.2.0/24,2001:db8::/32',
    CAMPUS_POOL_KEY: 'campus-pool-key', CAMPUS_RPD_LIMIT: '100', SEALED_ENABLED: 'true', SEALED_RPD_LIMIT: '500',
    // Estimate rates far above production's, so a few synthetic bytes make legible cents.
    CAMPUS_SESSION_USD: '2', CAMPUS_WEEKLY_USD: '4', CAMPUS_ESTIMATE_USD_PER_MB: '100', CAMPUS_ESTIMATE_USD_PER_MINUTE: '0.06', CAMPUS_ESTIMATE_MAX_USD: '1',
    CAMPUS_ALLOWANCE_SECRET: 'synthetic-campus-allowance-secret',
    TINFOIL_ADMIN_KEY: 'synthetic-tinfoil-admin', CAMPUS_SEALED_KEY: 'campus-sealed-key',
    VERTEX_ENABLED: 'false', BEDROCK_ENABLED: 'false', SPENDING_LIMIT_DOLLARS: '5', SPENDING_LIMIT_RESET: 'daily',
    OPENCODE_CURATED_MODELS: '', SEALED_CURATED_MODELS: '', SEALED_RECOMMENDED_MODEL: '',
    ALLOWANCES_ENABLED: 'true', ACCOUNT_SESSION_USD: '3', ACCOUNT_WEEKLY_USD: '5', INFERENCE_CONCURRENCY: '2',
    ALLOWANCE_SETTLE_DELAY_MS: '0' },
  d1Databases: ['DB'], kvNamespaces: ['MODEL_STATUS', 'CAMPUS_RPD'],
  durableObjects: { PREVIEW_CONNECTIONS: { className: 'PreviewConnections', useSQLite: true },
    ACCOUNT_ALLOWANCES: { className: 'AccountAllowance', useSQLite: true } },
  outboundService: async req => {
    const url = new URL(req.url);
    if (url.hostname === 'huggingface.co') return new Response('weights');
    if (url.hostname.endsWith('tinfoil.sh')) return tinfoil(req, url);
    assert.equal(url.hostname, 'openrouter.ai');
    if (url.pathname === '/api/v1/models') return Response.json({ data: [
      { id: model, hugging_face_id: model, architecture: { output_modalities: ['text'] } },
      { id: 'test/decision', hugging_face_id: 'test/decision', architecture: { output_modalities: ['decisions'], input_modalities: ['text'] } },
    ] });
    const secret = req.headers.get('Authorization')?.replace('Bearer ', '');
    if (url.pathname === '/api/v1/auth/key') {
      counterReads++;
      if (failCounter.has(secret)) return new Response('unavailable', { status: 500 });
      if (rejectOR.has(secret)) return Response.json({ error: { code: 401, message: 'User not found.' } }, { status: 401 });
      return Response.json({ data: { usage: usage[secret] ?? 0, limit: 5, limit_remaining: 5, usage_daily: 0, limit_reset: 'daily' } });
    }
    if (url.pathname === '/api/v1/key') return Response.json({ data: { limit: null, limit_remaining: null } }); // /campus-pass
    if (url.pathname === '/api/v1/credits') return Response.json({ data: { total_credits: 100, total_usage: 0 } });
    if (url.pathname === '/api/v1/generation') {
      assert.equal(secret, 'campus-pool-key'); generationLookups++;
      const id = url.searchParams.get('id');
      return generationsKnown && id in generations ? Response.json({ data: { id, total_cost: generations[id] } })
        : Response.json({ error: { message: 'not found' } }, { status: 404 });
    }
    if (url.pathname === '/api/v1/keys' && req.method === 'POST') {
      assert.equal(secret, 'synthetic-management-key'); mints++;
      usage[mintAs] = 42; // a minted key is baselined whatever it reads
      return Response.json({ data: { hash: mintAs + '-hash', name: (await req.json()).name }, key: mintAs });
    }
    if (url.pathname.startsWith('/api/v1/keys/')) { // management: presence check and delete during a heal
      assert.equal(secret, 'synthetic-management-key');
      const hash = url.pathname.slice('/api/v1/keys/'.length);
      if (req.method === 'DELETE') return Response.json({ data: { success: true } });
      return goneOR.has(hash) ? Response.json({ error: { message: 'not found' } }, { status: 404 })
        : Response.json({ data: { hash, disabled: false } });
    }
    assert.ok(secret in usage, 'Inference uses a known provider key');
    if (url.pathname === '/api/alpha/decisions') {
      await req.json(); upstreamCalls++; usage[secret] += nextCost;
      return Response.json({ model: 'test/decision', answers: { yes: { type: 'noul', noul: .9, probabilities: { cost: 0.87 } } },
        usage: { input_tokens: 1, output_tokens: 0, cost: nextCost }, echo: { probabilities: { cost: 0.5 }, usage: { cost: 50 } } });
    }
    assert.ok(['/api/v1/chat/completions', '/api/v1/responses', '/api/v1/completions'].includes(url.pathname), url.pathname);
    const raw = await req.text(), body = JSON.parse(raw);
    lastForwardedBytes = encoder.encode(raw).length;
    assert.equal(body.provider?.zdr, true);
    if (rejectOR.has(secret)) return Response.json({ error: { code: 401, message: 'User not found.' } }, { status: 401 });
    // OpenRouter's refusal when a key's own cap is spent (see utils/backend.ts).
    if (keyCapDenial) { upstreamCalls++; return Response.json({ error: { code: 403, message: keyCapDenial,
      metadata: { limit_source: 'openrouter_key_limit' } } }, { status: 403 }); }
    return completion(secret, body.max_tokens === 4242 ? 'hold' : body.stream, nextCost, url.pathname,
      body.max_output_tokens === 1 ? 'response.incomplete' : 'response.completed');
  },
}] }));

const db = await mf.getD1Database('DB');
const worker = await mf.getWorker();
async function request(path, { key, json, headers = {}, ...init } = {}) {
  const h = new Headers(headers);
  if (key) h.set('Authorization', 'Bearer ' + key);
  if (json) { h.set('Content-Type', 'application/json'); init.body = JSON.stringify(json); init.method ??= 'POST'; }
  return worker.fetch(new URL(path, api).href, { ...init, headers: h, redirect: 'manual' });
}
const HOLD = { stream: true, max_tokens: 4242 }; // the mock holds this stream open until released
const chat = (key, extra = {}, headers) => request('/v1/chat/completions', { key, headers,
  json: { model, messages: [{ role: 'user', content: 'synthetic only' }], ...extra } });
const setClock = iso => request('/__harness-clock?at=' + Date.parse(iso));
let usageCalls = 0; // each /usage also reads the counter for its legacy budgets entry
const meters = async key => { usageCalls++; return (await (await request('/usage', { key })).json()).meters; };
// Keyed OpenRouter reads run from the account's alarm, which workerd would
// fire on the real clock; the harness fires whatever is due on its own clock.
const ACCOUNTS = ['owner@example.test', 'fresh@example.test', 'sealed@example.test', 'nobill@example.test',
  'retry@example.test', 'strand@example.test', 'gone@example.test', 'epoch@example.test', 'gen@example.test'];
const account = (email, op) => request(`/__harness-account?email=${encodeURIComponent(email)}&op=${op}`);
async function fireDue() { await (await request('/__harness-due-all?' + ACCOUNTS.map(e => 'email=' + encodeURIComponent(e)).join('&'))).text(); }
async function waitFor(predicate, label, { due = true } = {}) {
  for (let i = 0; i < 100; i++) { if (due) await fireDue(); if (await predicate()) return; await sleep(30); }
  assert.fail('Timed out waiting for ' + label);
}
const weeklyUsed = (key, used) => waitFor(async () => (await meters(key))?.weekly.used === used, `weekly used ${used}`);
async function ok(res) { assert.equal(res.status, 200, await res.clone().text()); await res.text(); }
async function rejected(res, pattern) {
  assert.equal(res.status, 429, await res.clone().text());
  const { error } = await res.json(); assert.match(error.message, pattern); return { error, res };
}
// KEEP_GOING=1 reports every check instead of stopping at the first failure
// (later checks may then fail for knock-on reasons); the exit status still fails.
async function check(label, run) {
  try { await run(); console.log('PASS ' + label); }
  catch (error) { if (!process.env.KEEP_GOING) throw error; process.exitCode = 1; console.log('FAIL ' + label + ': ' + String(error.message).split('\n')[0]); }
}
const OWNER = 'sk-bayleaf-owner';

try {
  await check('week boundary is Monday 00:00 Pacific across both 2027 DST transitions', async () => {
    const week = async t => (await request('/__harness-week?t=' + Date.parse(t))).json();
    const iso = w => ({ id: w.id, start: new Date(w.start).toISOString(), end: new Date(w.end).toISOString() });
    // Spring forward: Sunday 2027-03-14 02:00 PST becomes 03:00 PDT; that week lasts 167 hours.
    assert.deepEqual(iso(await week('2027-03-08T08:00:00Z')), { id: '2027-03-08', start: '2027-03-08T08:00:00.000Z', end: '2027-03-15T07:00:00.000Z' });
    assert.deepEqual(iso(await week('2027-03-08T07:59:59Z')), { id: '2027-03-01', start: '2027-03-01T08:00:00.000Z', end: '2027-03-08T08:00:00.000Z' });
    assert.equal((await week('2027-03-14T09:59:59Z')).id, '2027-03-08'); // 01:59 PST, just before the jump
    assert.equal((await week('2027-03-15T06:59:59Z')).id, '2027-03-08'); // Sunday 23:59:59 PDT
    assert.deepEqual(iso(await week('2027-03-15T07:00:00Z')), { id: '2027-03-15', start: '2027-03-15T07:00:00.000Z', end: '2027-03-22T07:00:00.000Z' });
    // Fall back: Sunday 2027-11-07 02:00 PDT becomes 01:00 PST; that week lasts 169 hours.
    assert.deepEqual(iso(await week('2027-11-03T12:00:00Z')), { id: '2027-11-01', start: '2027-11-01T07:00:00.000Z', end: '2027-11-08T08:00:00.000Z' });
    assert.equal((await week('2027-11-07T09:30:00Z')).id, '2027-11-01'); // repeated 01:30 hour, second pass
    assert.equal((await week('2027-11-08T07:59:59Z')).id, '2027-11-01'); // Sunday 23:59:59 PST
    assert.deepEqual(iso(await week('2027-11-08T08:00:00Z')), { id: '2027-11-08', start: '2027-11-08T08:00:00.000Z', end: '2027-11-15T08:00:00.000Z' });
    // Year boundary: Friday 2027-12-31 belongs to the week of Monday 2027-12-27.
    assert.equal((await week('2028-01-01T07:00:00Z')).id, '2027-12-27');
  });

  for (const file of (await readdir(root + 'migrations')).filter(f => f.endsWith('.sql')).sort()) {
    const sql = (await readFile(root + 'migrations/' + file, 'utf8')).replace(/^\s*--.*$/gm, '');
    const statements = file === '0009_preview_origin_invalidation.sql' ? sql.split(/;\s*(?=CREATE|$)/) : sql.split(';');
    for (const statement of statements.map(s => s.trim()).filter(Boolean)) await db.prepare(statement).run();
  }
  await db.batch([
    db.prepare('INSERT INTO user_keys(email,bayleaf_token,or_key_secret,or_key_hash) VALUES (?,?,?,?)')
      .bind('owner@example.test', OWNER, 'owner-provider-key', 'owner-hash'),
    db.prepare('INSERT INTO user_keys(email,bayleaf_token) VALUES (?,?)').bind('fresh@example.test', 'sk-bayleaf-fresh'),
    db.prepare('INSERT INTO user_keys(email,bayleaf_token,or_key_secret,or_key_hash,tinfoil_key,tinfoil_key_name) VALUES (?,?,?,?,?,?)')
      .bind('sealed@example.test', 'sk-bayleaf-sealed', 'sealed-or-key', 'sealed-or-hash', 'tk_sealed', 'Synthetic sealed_example.test'),
    db.prepare('INSERT INTO user_keys(email,bayleaf_token,tinfoil_key,tinfoil_key_name) VALUES (?,?,?,?)')
      .bind('nobill@example.test', 'sk-bayleaf-nobill', 'tk_nobill', 'Synthetic nobill_example.test'),
    ...['retry', 'strand', 'gone', 'epoch', 'gen'].map(name => db.prepare(
      'INSERT INTO user_keys(email,bayleaf_token,or_key_secret,or_key_hash,account_generation) VALUES (?,?,?,?,?)')
      .bind(`${name}@example.test`, `sk-bayleaf-${name}`, name === 'gone' ? 'gone-or-key' : `${name}-key`, `${name}-or-hash`,
        name === 'gen' ? 'generation-one-000001' : '')),
    ...['gone', 'churn'].map(name => db.prepare('INSERT INTO user_keys(email,bayleaf_token,tinfoil_key,tinfoil_key_name) VALUES (?,?,?,?)')
      .bind(`t${name}@example.test`, `sk-bayleaf-t${name}`, `tk_${name}`, `Synthetic t${name}_example.test`)),
  ]);
  await setClock('2027-03-10T20:00:00Z'); // Wednesday noon Pacific

  await check('flag off keeps legacy behavior: no meter, no counter reads, no meters in /usage', async () => {
    const before = counterReads;
    await ok(await chat(OWNER, {}, { 'X-Harness-Allowances': 'off' }));
    assert.equal(counterReads, before);
    const body = await (await request('/usage', { key: OWNER, headers: { 'X-Harness-Allowances': 'off' } })).json();
    assert.ok(!('meters' in body)); assert.ok(Array.isArray(body.budgets));
    assert.ok(body.budgets.every(b => !('enforced' in b)), 'enforced appears only when allowances are on');
    assert.equal(usage['owner-provider-key'], 101);
  });

  await check('/usage meters shape before any metered request, and inspection opens nothing', async () => {
    for (let i = 0; i < 2; i++) assert.deepEqual(await meters(OWNER), {
      session: { unit: 'usd', used: 0, limit: 3, status: 'ok', started_at: null, resets_at: null },
      weekly: { unit: 'usd', used: 0, limit: 5, status: 'ok', resets_at: '2027-03-15T07:00:00.000Z' },
    });
  });

  await check('first metered request baselines the counter: historical $101 is not debited', async () => {
    nextCost = 1;
    const before = counterReads - usageCalls;
    await ok(await chat(OWNER));
    await weeklyUsed(OWNER, 1);
    assert.equal(counterReads - usageCalls - before, 2, 'one baseline read before forwarding, one settlement read');
    const m = await meters(OWNER);
    assert.deepEqual(m.session, { unit: 'usd', used: 1, limit: 3, status: 'ok',
      started_at: '2027-03-10T20:00:00.000Z', resets_at: '2027-03-11T01:00:00.000Z' });
  });

  await check('streaming completion is debited after the stream ends', async () => {
    nextCost = 0.5;
    await ok(await chat(OWNER, { stream: true }));
    await weeklyUsed(OWNER, 1.5);
  });

  await check('responses, decisions and the POST /v1/* catch-all are metered', async () => {
    nextCost = 0.25;
    await ok(await request('/v1/responses', { key: OWNER, json: { model, input: 'synthetic' } }));
    await weeklyUsed(OWNER, 1.75);
    await ok(await request('/v1/decisions', { key: OWNER, json: { model: 'openrouter:test/decision', state: 's',
      questions: { yes: { type: 'noul', instructions: 'Yes?' } } } }));
    await weeklyUsed(OWNER, 2);
    await ok(await request('/v1/completions', { key: OWNER, json: { model, prompt: 'synthetic' } }));
    await weeklyUsed(OWNER, 2.25);
  });

  let token;
  await check('an app token draws from its owner\'s meters and is refused in the owner\'s name', async () => {
    const res = await request('/grants', { key: OWNER, json: { model, scopes: ['inference.chat', 'usage.read'], expires_in: 3600 } });
    assert.equal(res.status, 200, await res.clone().text()); token = (await res.json()).key;
    nextCost = 0.75;
    await ok(await chat(token));
    await weeklyUsed(OWNER, 3);
    assert.equal((await meters(token)).session.used, 3);
    assert.equal((await meters(token)).session.status, 'exhausted');
  });

  await check('session exhaustion refuses with 429 before any upstream call', async () => {
    const calls = upstreamCalls;
    const owner = await rejected(await chat(OWNER), /^Your API account’s 5-hour session allowance \(\$3\.00 of standard and Sealed inference\) is used up\. It resets at 2027-03-11T01:00:00\.000Z\./);
    assert.equal(owner.res.headers.get('Retry-After'), String(5 * 3600));
    await rejected(await chat(token), /^The app token creator’s 5-hour session allowance/);
    await rejected(await request('/v1/decisions', { key: OWNER, json: { model: 'openrouter:test/decision', state: 's',
      questions: { yes: { type: 'noul', instructions: 'Yes?' } } } }), /session allowance/);
    assert.equal(upstreamCalls, calls);
  });

  await check('flag off ignores an exhausted meter', async () => {
    // Owner spend while off would be debited at the next metered settlement
    // (the cursor catches up), so it costs nothing here.
    const reads = counterReads, before = await meters(OWNER);
    nextCost = 0; await ok(await chat(OWNER, {}, { 'X-Harness-Allowances': 'off' }));
    await sleep(200); // a wrongly scheduled settlement would have run by now
    assert.equal(counterReads - reads, 1, 'only the meters() read below');
    assert.deepEqual(await meters(OWNER), before);
  });

  await check('enabled but misconfigured fails closed with 503 before any upstream call', async () => {
    const calls = upstreamCalls;
    for (const mode of ['infinite', 'unbound'])
      assert.equal((await chat(OWNER, {}, { 'X-Harness-Allowances': mode })).status, 503);
    assert.equal(upstreamCalls, calls);
  });

  await check('a new session opens after the 5-hour window', async () => {
    await setClock('2027-03-11T01:00:00Z');
    nextCost = 2.5;
    await ok(await chat(OWNER));
    await weeklyUsed(OWNER, 5.5);
    const m = await meters(OWNER);
    assert.equal(m.session.used, 2.5); assert.equal(m.session.started_at, '2027-03-11T01:00:00.000Z');
    assert.equal(m.weekly.status, 'exhausted');
  });

  await check('weekly exhaustion refuses until Monday 00:00 Pacific', async () => {
    await rejected(await chat(OWNER), /weekly allowance \(\$5\.00 of standard and Sealed inference\) is used up\. It resets Monday 00:00 Pacific time \(2027-03-15T07:00:00\.000Z\)/);
    await setClock('2027-03-15T06:59:59Z'); // Sunday 23:59:59 PDT, and a fresh session would be allowed
    await rejected(await chat(OWNER), /weekly allowance/);
    await setClock('2027-03-15T07:00:00Z');
    nextCost = 0.5;
    await ok(await chat(OWNER));
    await weeklyUsed(OWNER, 0.5);
    const m = await meters(OWNER);
    assert.equal(m.weekly.resets_at, '2027-03-22T07:00:00.000Z');
    assert.equal(m.session.started_at, '2027-03-15T07:00:00.000Z');
    // An inspection whose clock still says Sunday reports the stored (new) week's reset.
    await setClock('2027-03-15T06:59:00Z');
    assert.deepEqual([(await meters(OWNER)).weekly.used, (await meters(OWNER)).weekly.resets_at], [0.5, '2027-03-22T07:00:00.000Z']);
    await setClock('2027-03-15T07:00:00Z');
  });

  await check('a settlement after the session closed charges the week but never opens a session', async () => {
    nextCost = 0.25;
    const res = await chat(OWNER, HOLD);
    assert.equal(res.status, 200);
    await sleep(100);
    assert.equal((await meters(OWNER)).weekly.used, 0.5, 'nothing is debited while the stream is open');
    await setClock('2027-03-15T12:00:01Z'); // the session that admitted it has ended
    holds.shift()();
    await res.text();
    await weeklyUsed(OWNER, 0.75);
    const m = await meters(OWNER);
    assert.equal(m.session.started_at, null); assert.equal(m.session.used, 0);
  });

  await check('concurrency limit refuses a third request in flight and frees slots on completion', async () => {
    nextCost = 0;
    const a = await chat(OWNER, HOLD), aBody = a.text(), b = await chat(OWNER, HOLD), bBody = b.text();
    assert.equal(a.status, 200); assert.equal(b.status, 200);
    const calls = upstreamCalls;
    await rejected(await chat(OWNER), /^Your API account’s limit of 2 inference requests at once is reached/);
    assert.equal(upstreamCalls, calls);
    holds.shift()(); await aBody;
    await waitFor(async () => { const r = await chat(OWNER); await r.text(); return r.status === 200; }, 'a slot to free');
    holds.shift()(); await bBody;
  });

  await check('a cancelled stream frees its slot', async () => {
    const hold = () => request('/v1/chat/completions', { key: OWNER, json: { model, messages: [{ role: 'user', content: 'synthetic' }], ...HOLD } });
    await waitFor(async () => { const r = await hold(); if (r.status === 200) { holds.shift()(); await r.text(); return true; }
      await r.text(); return false; }, 'free slots');
    const cancelled = await request('/__harness-cancel', { key: OWNER, json: { model, messages: [{ role: 'user', content: 'synthetic' }], ...HOLD } });
    assert.equal(await cancelled.text(), '200');
    const b = await hold(), bBody = b.text(); assert.equal(b.status, 200);
    // Both slots would be taken if the cancelled stream still held one.
    await waitFor(async () => { const r = await chat(OWNER); await r.text(); return r.status === 200; }, 'the cancelled slot');
    holds.splice(0).forEach(release => release()); await bBody;
  });

  await check('expired leases cannot lock an account after a lost settlement', async () => {
    for (const label of ['first', 'second'])
      await waitFor(async () => { const r = await chat(OWNER, HOLD); if (r.status !== 200) { await r.text(); return false; }
        return true; }, label + ' held slot');
    await rejected(await chat(OWNER), /inference requests at once/);
    await setClock('2027-03-15T12:16:30Z'); // past the 15-minute lease
    await ok(await chat(OWNER));
    while (holds.length) holds.shift()();
  });

  await check('a freshly minted key is baselined: its starting counter is not debited', async () => {
    nextCost = 1;
    await ok(await chat('sk-bayleaf-fresh'));
    assert.equal(mints, 1);
    await weeklyUsed('sk-bayleaf-fresh', 1);
    assert.equal(usage['fresh-provider-key'], 43);
  });

  // ── Deferred OpenRouter reads: the counter lags, one read 90 s later ──
  const PROD = { 'X-Harness-Allowances': 'production-delay' };
  const reads = () => counterReads - usageCalls;
  const stored = async email => (await account(email, 'state')).json();
  const pendingReads = (email, n) => waitFor(async () => Object.keys((await stored(email)).state.pending ?? {}).length === n, `${n} pending read(s)`);
  async function due() { await fireDue(); await sleep(30); } // let any background settle finish

  await check('a lagging OpenRouter counter: the cost lands from the read 90 s after completion, with no further request', async () => {
    await pendingReads('owner@example.test', 0); // earlier checks' reads (delay 0) are done
    await setClock('2027-03-15T12:30:00Z');
    lagOpenRouter = true; nextCost = 0.125;
    const before = (await meters(OWNER)).weekly.used, calls = upstreamCalls;
    await ok(await chat(OWNER, {}, PROD));
    await waitFor(async () => Object.keys((await stored('owner@example.test')).state.pending ?? {}).length === 1, 'a pending read');
    const { state, alarm } = await stored('owner@example.test');
    const [entry] = Object.values(state.pending);
    assert.equal(entry.at, Date.parse('2027-03-15T12:31:30Z')); assert.equal(alarm, entry.at);
    assert.deepEqual(entry.admitted, { week: '2027-03-15', sessionStart: Date.parse('2027-03-15T12:00:01Z') });
    assert.ok(!JSON.stringify(state).includes('owner-provider-key'), 'no provider secret is stored');
    assert.deepEqual(Object.keys(entry).sort(), ['admitted', 'at', 'deadline', 'email', 'first', 'keyHash', 'tries']);
    assert.equal(entry.deadline, entry.at + 30 * 60_000, 'a failing read is retried for at most 30 minutes');
    assert.equal(Object.keys(state.leases).length, 0, 'the slot freed when the body ended');
    const r = reads();
    await due(); assert.equal(reads(), r, 'nothing read before it is due');
    await setClock('2027-03-15T12:31:15Z'); postLagged(); // the counter catches up 75 s after completion
    await due(); assert.equal(reads(), r);
    assert.equal((await meters(OWNER)).weekly.used, before, 'not debited before the read');
    await setClock('2027-03-15T12:31:30Z');
    await due();
    assert.equal(reads(), r + 1, 'exactly one read');
    assert.equal((await meters(OWNER)).weekly.used, before + 0.125);
    assert.equal(upstreamCalls, calls + 1, 'no further request was needed');
    const after = await stored('owner@example.test');
    assert.deepEqual(after.state.pending, {}); assert.equal(after.alarm, null);
  });

  await check('a burst ending within 10 s shares one read; a cost posting after its read lands at the next request\'s read', async () => {
    const before = (await meters(OWNER)).weekly.used;
    nextCost = 0.0625;
    await ok(await chat(OWNER, {}, PROD)); await pendingReads('owner@example.test', 1);
    await setClock('2027-03-15T12:31:35Z');
    await ok(await chat(OWNER, {}, PROD));
    await waitFor(async () => Object.values((await stored('owner@example.test')).state.pending)[0]?.at === Date.parse('2027-03-15T12:33:05Z'), 'the merged read');
    assert.equal(Object.keys((await stored('owner@example.test')).state.pending).length, 1);
    assert.equal((await stored('owner@example.test')).alarm, Date.parse('2027-03-15T12:33:05Z'), 'the alarm follows the merged read');
    postLagged();
    await setClock('2027-03-15T12:33:05Z');
    const r = reads();
    await due();
    assert.equal(reads(), r + 1);
    assert.equal((await meters(OWNER)).weekly.used, before + 0.125);
    // A straggler: this cost posts only after its own read.
    nextCost = 0.25;
    await ok(await chat(OWNER, {}, PROD)); await pendingReads('owner@example.test', 1);
    await setClock('2027-03-15T12:34:35Z'); await due();
    assert.equal((await meters(OWNER)).weekly.used, before + 0.125, 'its read found nothing yet');
    postLagged();
    nextCost = 0;
    await ok(await chat(OWNER, {}, PROD)); await pendingReads('owner@example.test', 1);
    await setClock('2027-03-15T12:36:05Z'); await due();
    assert.equal((await meters(OWNER)).weekly.used, before + 0.375, 'the cursor caught it at the next read');
    lagOpenRouter = false;
  });

  const FRESH = 'sk-bayleaf-fresh';
  await check('a read due after Monday 00:00 with no request since lands in the request\'s own (ended) week', async () => {
    await setClock('2027-03-22T06:59:00Z'); // Sunday 23:59 PDT
    lagOpenRouter = true; nextCost = 0.25;
    const before = (await stored('fresh@example.test')).state.week;
    await ok(await chat(FRESH, {}, PROD));
    await waitFor(async () => (await stored('fresh@example.test')).alarm !== null, 'the pending read');
    postLagged();
    await setClock('2027-03-22T07:00:30Z'); // Monday 00:00:30: the read comes due
    await due();
    const { state } = await stored('fresh@example.test');
    assert.deepEqual(state.week, { id: before.id, usd: before.usd + 0.25 }, 'charged to the week it was admitted in');
    const m = await meters(FRESH);
    assert.equal(m.weekly.used, 0, 'the new week starts empty');
    assert.equal(m.weekly.resets_at, '2027-03-29T07:00:00.000Z');
    assert.deepEqual([m.session.used, m.session.started_at], [0.25, '2027-03-22T06:59:00.000Z'], 'the session outlives Monday and is charged');
  });

  await check('a read due after a request already rolled the week charges the session but never the new week', async () => {
    await setClock('2027-03-29T06:59:00Z'); // Sunday 23:59 PDT, a new session
    nextCost = 0.5;
    await ok(await chat(FRESH, {}, PROD));
    await waitFor(async () => Object.keys((await stored('fresh@example.test')).state.pending).length === 1, 'the first pending read');
    postLagged();
    await setClock('2027-03-29T07:00:10Z'); // Monday 00:00:10: this request rolls the account into the new week
    nextCost = 0;
    await ok(await chat(FRESH, {}, PROD));
    await waitFor(async () => Object.keys((await stored('fresh@example.test')).state.pending).length === 2, 'two pending reads');
    await setClock('2027-03-29T07:00:30Z'); await due();
    assert.equal((await stored('fresh@example.test')).alarm, Date.parse('2027-03-29T07:01:40Z'), 'the alarm moves to the next read');
    let m = await meters(FRESH);
    assert.equal(m.weekly.used, 0, 'the earlier week\'s cost is not charged to the new week');
    assert.equal(m.session.used, 0.5, 'its session, still open, is charged');
    await setClock('2027-03-29T07:01:40Z'); await due();
    m = await meters(FRESH);
    assert.deepEqual([m.weekly.used, m.session.used], [0, 0.5], 'the later read finds nothing more (the cursor moved)');
    assert.deepEqual((await stored('fresh@example.test')).state.pending, {});
  });

  await check('a key replaced before its read is not read: the pending read is dropped', async () => {
    nextCost = 0.25;
    await ok(await chat(FRESH, {}, PROD));
    await pendingReads('fresh@example.test', 1);
    postLagged();
    usage['replacement-key'] = 9;
    await db.prepare('UPDATE user_keys SET or_key_secret=? WHERE email=?').bind('replacement-key', 'fresh@example.test').run();
    const r = reads(), before = (await meters(FRESH)).weekly.used;
    await setClock('2027-03-29T07:03:10Z'); await due();
    assert.equal(reads(), r, 'no read of a key the account no longer uses');
    assert.deepEqual((await stored('fresh@example.test')).state.pending, {});
    assert.equal((await meters(FRESH)).weekly.used, before);
    await db.prepare('UPDATE user_keys SET or_key_secret=? WHERE email=?').bind('fresh-provider-key', 'fresh@example.test').run();
  });

  await check('a heal\'s replacement key is baselined before its retry, so the deferred read charges the retry', async () => {
    rejectOR.add('fresh-provider-key'); goneOR.add('fresh-provider-key-hash'); mintAs = 'healed-provider-key';
    const before = (await meters(FRESH)).weekly.used, mintsBefore = mints;
    nextCost = 0.5;
    await ok(await chat(FRESH, {}, PROD)); // 401, heal, retry on the new key
    assert.equal(mints, mintsBefore + 1);
    await pendingReads('fresh@example.test', 1);
    postLagged(); // the retry's cost posts on the new key before its read
    await setClock('2027-03-29T07:04:40Z'); await due();
    assert.equal((await meters(FRESH)).weekly.used, before + 0.5, 'the new key\'s starting $42 is not debited, its retry is');
    lagOpenRouter = false; mintAs = 'fresh-provider-key';
    await setClock('2027-03-15T12:16:30Z'); // where Part 2 expects the clock
  });

  // ── Part 2: keyed Sealed draws on the same meters ────────────────
  const SEALED = 'sk-bayleaf-sealed';
  const sealed = (key, { accept, headers = {} } = {}) => {
    const h = { 'Ehbp-Encapsulated-Key': 'ab'.repeat(32), 'X-Tinfoil-Enclave-Url': 'https://inference.tinfoil.sh',
      'Content-Type': 'application/json', ...headers };
    if (accept) h.Accept = accept;
    return request('/sealed/v1/chat/completions', { key, method: 'POST', headers: h, body: CIPHERTEXT.slice().reverse() });
  };
  const sealedRow = () => db.prepare('SELECT tinfoil_key, sealed_rpd_count, sealed_rpd_date FROM user_keys WHERE email=?')
    .bind('sealed@example.test').first();
  async function relayed(res) {
    assert.equal(res.status, 200, await res.clone().text());
    assert.equal(res.headers.get('Ehbp-Response-Nonce'), NONCE);
    assert.equal(res.headers.get('X-Bayleaf-Sealed-Relay'), 'ciphertext');
    assert.equal(res.headers.get('X-Harness-Content-Encoding'), 'identity', 'Content-Encoding: identity survives settlement wrapping');
    assert.deepEqual(new Uint8Array(await res.arrayBuffer()), CIPHERTEXT, 'ciphertext relayed byte-exact');
    assert.deepEqual(lastCiphertext, CIPHERTEXT.slice().reverse(), 'request ciphertext reached the enclave unchanged');
  }

  await check('flag off: keyed Sealed keeps SEALED_RPD_LIMIT and reads no billing', async () => {
    const reads = billingReads; nextSealedNanos = 0.25e9;
    await relayed(await sealed(SEALED, { headers: { 'X-Harness-Allowances': 'off' } }));
    const row = await sealedRow();
    assert.equal(row.sealed_rpd_count, 1);
    await db.prepare('UPDATE user_keys SET sealed_rpd_count=500 WHERE email=?').bind('sealed@example.test').run();
    const calls = sealedUpstream;
    const res = await sealed(SEALED, { headers: { 'X-Harness-Allowances': 'off' } });
    assert.equal(res.status, 429);
    assert.match((await res.json()).error.message, /Sealed daily allowance is used up \(500 requests\)/);
    assert.equal(sealedUpstream, calls); assert.equal(billingReads, reads);
    const budget = (await (await request('/usage', { key: SEALED, headers: { 'X-Harness-Allowances': 'off' } })).json())
      .budgets.find(b => b.provider === 'sealed');
    assert.equal(budget.used, 500); assert.ok(!('enforced' in budget));
  });

  await check('flag on: Sealed ignores the request limit, baselines the key (historical $50.25 not debited) and settles exact nanodollars', async () => {
    const reads = billingReads; nextSealedNanos = 163050; // $0.00016305, the measured cost of one small request
    await relayed(await sealed(SEALED));
    await weeklyUsed(SEALED, 0.00016305);
    assert.equal(billingReads - reads, 2, 'one baseline read before relaying, one settlement read');
    assert.equal((await sealedRow()).sealed_rpd_count, 500, 'the D1 request counter is neither checked nor written');
    const body = await (await request('/usage', { key: SEALED })).json();
    assert.equal(body.budgets.find(b => b.provider === 'sealed').enforced, false);
    assert.equal(body.meters.session.started_at, '2027-03-15T12:16:30.000Z');
  });

  await check('streaming Sealed is debited only after the ciphertext stream ends', async () => {
    nextSealedNanos = 0.25e9;
    const res = await sealed(SEALED, { accept: 'text/event-stream; hold' });
    assert.equal(res.status, 200);
    await sleep(100);
    assert.equal((await meters(SEALED)).weekly.used, 0.00016305, 'nothing is debited while the stream is open');
    holds.shift()();
    assert.deepEqual(new Uint8Array(await res.arrayBuffer()), CIPHERTEXT);
    await weeklyUsed(SEALED, 0.25016305);
  });

  await check('one pool: Sealed spend refuses standard inference, and standard spend refuses Sealed', async () => {
    nextSealedNanos = 2749836950; // brings the session to exactly $3.00
    await relayed(await sealed(SEALED));
    await weeklyUsed(SEALED, 3);
    const calls = upstreamCalls;
    await rejected(await chat(SEALED), /5-hour session allowance \(\$3\.00 of standard and Sealed inference\) is used up/);
    assert.equal(upstreamCalls, calls);
    await setClock('2027-03-15T17:16:30Z'); // that session has closed; the week holds $3
    nextCost = 2;
    await ok(await chat(SEALED));
    await weeklyUsed(SEALED, 5);
    const before = sealedUpstream, reads = billingReads;
    const { error } = await rejected(await sealed(SEALED), /^Your API account’s weekly allowance \(\$5\.00 of standard and Sealed inference\) is used up/);
    assert.equal(error.lane, 'sealed');
    assert.equal(sealedUpstream, before, 'refused before any relay'); assert.equal(billingReads, reads);
    await setClock('2027-03-22T07:00:00Z'); // next campus week
  });

  const kv = await mf.getKVNamespace('CAMPUS_RPD');
  const kvCount = async ip => { const { keys } = await kv.list();
    const hit = keys.find(k => k.name.startsWith(`campus-rpd:${ip}:`)); return hit ? (await kv.get(hit.name, 'json')).count : 0; };

  await check('flag off: Campus Pass Sealed stays on CAMPUS_RPD_LIMIT, is not metered, and relays its usage header unchanged', async () => {
    const before = await kvCount('192.0.2.9'), reads = billingReads, m = await meters(SEALED);
    nextSealedNanos = 0.125e9;
    const res = await sealed(undefined, { headers: { 'CF-Connecting-IP': '192.0.2.9', 'X-Harness-Allowances': 'off' } });
    assert.equal(res.headers.get('X-Tinfoil-Usage-Metrics'), 'prompt=1,completion=1,total=2,cached_prompt_tokens=1,uncached_prompt_tokens=0,model=m,cost_usd=0.125');
    await relayed(res);
    assert.equal(lastSealedAuth, 'campus-sealed-key');
    assert.equal(await kvCount('192.0.2.9'), before + 1);
    await sleep(100);
    assert.equal(billingReads, reads); assert.deepEqual(await meters(SEALED), m);
  });

  await check('concurrency is shared across lanes: a held Sealed stream and a held standard stream fill both slots', async () => {
    nextSealedNanos = 0; nextCost = 0;
    const a = await sealed(SEALED, { accept: 'text/event-stream; hold' });
    const b = await chat(SEALED, HOLD);
    assert.equal(a.status, 200); assert.equal(b.status, 200);
    const { error } = await rejected(await sealed(SEALED), /limit of 2 inference requests at once/);
    assert.equal(error.lane, 'sealed');
    const billing = billingReads, counter = counterReads - usageCalls;
    while (holds.length) holds.shift()();
    await a.arrayBuffer(); await b.text();
    // Both settlements (release, then read) must finish before the next check counts events.
    await waitFor(async () => billingReads > billing && counterReads - usageCalls > counter, 'both lanes settled');
  });

  await check('enabled but misconfigured fails closed on Sealed with 503 before any relay', async () => {
    const calls = sealedUpstream;
    for (const mode of ['infinite', 'unbound']) {
      const res = await sealed(SEALED, { headers: { 'X-Harness-Allowances': mode } });
      assert.equal(res.status, 503);
      assert.equal((await res.json()).error.lane, 'sealed');
    }
    assert.equal(sealedUpstream, calls);
  });

  await check('a key whose baseline cannot be read is refused with 503, not relayed unmetered, and frees its slot', async () => {
    failBilling.add('tk_nobill');
    const calls = sealedUpstream;
    for (let i = 0; i < 3; i++) { // three in a row: a leaked slot would refuse the third with 429
      const res = await sealed('sk-bayleaf-nobill');
      assert.equal(res.status, 503, await res.clone().text());
      assert.equal((await res.json()).error.lane, 'sealed');
    }
    assert.equal(sealedUpstream, calls, 'nothing relayed without a baseline');
    failBilling.delete('tk_nobill');
    nextSealedNanos = 0.5e9;
    await relayed(await sealed('sk-bayleaf-nobill'));
    await weeklyUsed('sk-bayleaf-nobill', 0.5); // the historical $7 is not debited
  });

  await check('a 2xx without Ehbp-Response-Nonce fails closed with 502, is still settled and frees its slot', async () => {
    nextSealedNanos = 0.0625e9;
    for (let i = 0; i < 3; i++) { // three in a row: a leaked slot would refuse the third
      const res = await sealed(SEALED, { accept: 'application/json; no-nonce' });
      assert.equal(res.status, 502, await res.clone().text()); await res.text();
      await weeklyUsed(SEALED, 0.0625 * (i + 1));
    }
  });

  await check('a heal settles the superseded Tinfoil key before deleting it', async () => {
    tinfoilNanos['tk_sealed'] += 0.5e9; // spend that posted after the last settlement read
    rejectTinfoil.add('tk_sealed');
    tinfoilEvents.length = 0;
    const res = await sealed(SEALED);
    assert.equal(res.status, 503);
    assert.match((await res.json()).error.message, /has been replaced/);
    const readAt = tinfoilEvents.findIndex(([e, k]) => e === 'read' && k === 'tk_sealed');
    const deleteAt = tinfoilEvents.findIndex(([e, k]) => e === 'delete' && k === 'tk_sealed');
    assert.ok(readAt >= 0 && deleteAt > readAt, 'read before delete: ' + JSON.stringify(tinfoilEvents));
    assert.equal(tinfoilEvents.filter(([e, k]) => e === 'read' && k === 'tk_sealed').length, 1, 'no post-delete read');
    await weeklyUsed(SEALED, 0.6875);
    const { tinfoil_key } = await sealedRow();
    assert.match(tinfoil_key, /^tk_minted-/);
    // The heal's lease was freed, and the replacement key is baselined before use.
    nextSealedNanos = 0.125e9;
    tinfoilNanos[tinfoil_key] = 3e9;
    await relayed(await sealed(SEALED));
    assert.equal(lastSealedAuth, tinfoil_key);
    await weeklyUsed(SEALED, 0.8125);
    nextSealedNanos = 0;
    const x = await sealed(SEALED, { accept: 'text/event-stream; hold' }), xBody = x.arrayBuffer();
    const y = await sealed(SEALED, { accept: 'text/event-stream; hold' }), yBody = y.arrayBuffer();
    assert.equal(x.status, 200); assert.equal(y.status, 200);
    while (holds.length) holds.shift()();
    await xBody; await yBody;
  });

  await check('a heal whose settlement read fails (Tinfoil already lost the key) still replaces the key', async () => {
    const { tinfoil_key: old } = await sealedRow();
    tinfoilNanos[old] += 0.25e9; failBilling.add(old); rejectTinfoil.add(old);
    const res = await sealed(SEALED);
    assert.equal(res.status, 503); await res.text();
    assert.ok(deletedTinfoil.has(old));
    const { tinfoil_key } = await sealedRow();
    assert.notEqual(tinfoil_key, old);
    await sleep(100);
    assert.equal((await meters(SEALED)).weekly.used, 0.8125, 'the unreadable spend is lost, never guessed');
    nextSealedNanos = 0.0625e9;
    await relayed(await sealed(SEALED)); // slot freed, new key baselined
    await weeklyUsed(SEALED, 0.875);
  });

  await check('with the production 4 s delay, a charge that posts 1 s after the response is settled without another request', async () => {
    nextSealedNanos = 0.125e9;
    await relayed(await sealed(SEALED, { accept: 'application/json; late', headers: { 'X-Harness-Allowances': 'production-delay' } }));
    await sleep(2000);
    assert.equal((await meters(SEALED)).weekly.used, 0.875, 'not settled before the delay elapses');
    for (let i = 0; i < 60 && (await meters(SEALED)).weekly.used !== 1; i++) await sleep(100);
    assert.equal((await meters(SEALED)).weekly.used, 1);
  });

  await check('Tinfoil key churn cannot evict the cursor of an OpenRouter stream still in flight', async () => {
    nextCost = 0.5;
    const held = await chat(SEALED, HOLD); // admitted with an existing OpenRouter cursor
    assert.equal(held.status, 200);
    const heldBody = held.text(); // keep draining while the stream is held open
    nextSealedNanos = 0;
    for (let i = 0; i < 9; i++) { // more Tinfoil keys than cursors kept per backend
      const { tinfoil_key } = await sealedRow();
      rejectTinfoil.add(tinfoil_key);
      const healed = await sealed(SEALED); assert.equal(healed.status, 503); await healed.text();
      await relayed(await sealed(SEALED)); // baselines the replacement key
    }
    holds.shift()(); await heldBody;
    await weeklyUsed(SEALED, 1.5);
  });

  await check('settle-before-delete is a no-op with the flag off', async () => {
    const { tinfoil_key } = await sealedRow();
    await db.prepare('UPDATE user_keys SET sealed_rpd_count=0 WHERE email=?').bind('sealed@example.test').run();
    rejectTinfoil.add(tinfoil_key); tinfoilEvents.length = 0;
    assert.equal((await sealed(SEALED, { headers: { 'X-Harness-Allowances': 'off' } })).status, 503);
    assert.deepEqual(tinfoilEvents, [['delete', tinfoil_key]]);
  });

  // ── Part 3: Campus Pass on per-address dollar meters ─────────────
  // Clock: Monday 2027-03-22 00:00 Pacific. Campus limits: $2 session, $4 week.
  const at = ip => ({ 'CF-Connecting-IP': ip });
  const OFF = { 'X-Harness-Allowances': 'off' };
  const campusReport = async (ip, headers = {}) => {
    const res = await request('/campus-pass', { headers: { ...at(ip), ...headers } });
    assert.equal(res.status, 200); return res.json();
  };
  const campusUsed = (ip, used) => waitFor(async () => (await campusReport(ip)).meters?.weekly.used === used, `${ip} weekly used ${used}`, { due: false });
  const campusChat = (ip, extra = {}, headers = {}) => chat(undefined, extra, { ...at(ip), ...headers });
  const harnessCampus = (ip, op, t) => request(`/__harness-campus?ip=${encodeURIComponent(ip)}${op ? '&op=' + op : ''}${t ? '&t=' + Date.parse(t) : ''}`);
  const meterName = async (ip, t) => (await (await harnessCampus(ip, null, t)).json()).name;
  const meterObject = async (ip, t) => (await harnessCampus(ip, 'state', t)).json();
  const A = '192.0.2.20';

  await check('Campus Pass meters start empty, inspecting them stores nothing, and no raw address names them', async () => {
    const report = await campusReport(A);
    assert.deepEqual(report.meters, {
      session: { unit: 'usd', used: 0, limit: 2, status: 'ok', started_at: null, resets_at: null },
      weekly: { unit: 'usd', used: 0, limit: 4, status: 'ok', resets_at: '2027-03-29T07:00:00.000Z' },
    });
    assert.equal(report.estimated_usd, 0);
    assert.equal(report.inference.status, 'available', JSON.stringify(report.inference));
    assert.equal(report.quota.scope, 'network_address', 'the request counter field stays (additive change)');
    const name = await meterName(A);
    assert.match(name, /^campus:[0-9a-f]{64}$/); assert.ok(!name.includes(A));
    assert.deepEqual(await meterObject(A), { state: null, alarm: null });
  });

  await check('Campus Pass OpenRouter non-streaming is charged its own usage.cost, never a quoted or upstream cost', async () => {
    nextCost = 0.25;
    const reads = counterReads, kvBefore = await kvCount(A);
    await ok(await campusChat(A));
    await campusUsed(A, 0.25);
    assert.equal(counterReads, reads, 'no key counter is read for the shared pool key');
    assert.equal(await kvCount(A), kvBefore, 'the request counter no longer moves');
    const report = await campusReport(A);
    assert.equal(report.meters.session.started_at, '2027-03-22T07:00:00.000Z');
    const { state, alarm } = await meterObject(A);
    assert.equal(alarm, Date.parse('2027-03-29T07:00:00Z') + 3600e3, 'erased an hour after its week ends');
    assert.ok(!JSON.stringify(state).includes('192.0.2'), 'no address is stored');
  });

  await check('a streaming chat completion is charged from its final chunk, even split across reads', async () => {
    nextCost = 0.125;
    await ok(await campusChat(A, { stream: true }));
    await campusUsed(A, 0.375);
  });

  await check('a Responses stream is charged from response.completed and from response.incomplete', async () => {
    nextCost = 0.0625;
    await ok(await request('/v1/responses', { headers: at(A), json: { model, input: 'synthetic', stream: true } }));
    await campusUsed(A, 0.4375);
    await ok(await request('/v1/responses', { headers: at(A), json: { model, input: 'synthetic', stream: true, max_output_tokens: 1 } }));
    await campusUsed(A, 0.5);
  });

  await check('decisions and the POST /v1/* catch-all are charged (the catch-all used to skip Campus Pass)', async () => {
    nextCost = 0.25;
    await ok(await request('/v1/decisions', { headers: at(A), json: { model: 'openrouter:test/decision', state: 's',
      questions: { yes: { type: 'noul', instructions: 'Yes?' } } } }));
    await campusUsed(A, 0.75);
    await ok(await request('/v1/completions', { headers: at(A), json: { model, prompt: 'synthetic' } }));
    await campusUsed(A, 1);
  });

  await check('two addresses are independent; an IPv6 /64 is one address', async () => {
    nextCost = 0.5;
    await ok(await campusChat('192.0.2.21'));
    await campusUsed('192.0.2.21', 0.5);
    assert.equal((await campusReport(A)).meters.weekly.used, 1);
    assert.notEqual(await meterName('192.0.2.21'), await meterName(A));
    nextCost = 0.25;
    await ok(await campusChat('2001:db8:0:1::5'));
    await campusUsed('2001:db8:0:1::99', 0.25);
    assert.equal(await meterName('2001:db8:0:1::5'), await meterName('2001:db8:0:1::99'));
    assert.equal((await campusReport('2001:db8:0:2::5')).meters.weekly.used, 0);
  });

  await check('a disconnect before the final chunk is charged from GET /generation; still unknown, a cautious estimate by size', async () => {
    const ip = '192.0.2.22', hold = { model, messages: [{ role: 'user', content: 'synthetic' }], ...HOLD };
    nextCost = 0.375;
    let lookups = generationLookups;
    assert.equal(await (await request('/__harness-cancel?read=1', { headers: at(ip), json: hold })).text(), '200');
    await campusUsed(ip, 0.375);
    assert.equal(generationLookups - lookups, 1);
    generationsKnown = false; lookups = generationLookups;
    assert.equal(await (await request('/__harness-cancel?read=1', { headers: at(ip), json: hold })).text(), '200');
    await waitFor(async () => generationLookups - lookups === 2, 'two generation lookups');
    // The JSON body forwarded and the response bytes that passed (its first event), at $100 per MB.
    const sent = lastForwardedBytes;
    const seen = encoder.encode(`: OPENROUTER PROCESSING\n\ndata: ${JSON.stringify({ id: 'gen-' + generationSerial, choices: [] })}\n\n`).length;
    const estimate = Math.round(Math.max(0.02, (sent + seen) * 1e-4) * 1e8) / 1e8;
    await campusUsed(ip, Math.round((0.375 + estimate) * 1e8) / 1e8);
    assert.equal((await campusReport(ip)).estimated_usd, estimate, 'an unknown cost is charged cautiously, marked estimated');
    generationsKnown = true;
    holds.splice(0).forEach(release => release());
    // Both cancelled requests freed their slots: the address can hold two again.
    const a = await campusChat(ip, HOLD), b = await campusChat(ip, HOLD);
    assert.equal(a.status, 200); assert.equal(b.status, 200);
    holds.splice(0).forEach(release => release()); await a.text(); await b.text();
  });

  await check('session exhaustion and the per-address concurrency limit refuse before any upstream call', async () => {
    nextCost = 1;
    await ok(await campusChat(A));
    await campusUsed(A, 2);
    const calls = upstreamCalls, relays = sealedUpstream;
    const { res } = await rejected(await campusChat(A), /^The Campus Pass 5-hour session allowance shared on this network address \(\$2\.00 of standard and Sealed inference\) is used up\. It resets at 2027-03-22T12:00:00\.000Z\. Campus Pass web tools still work\. Sign in with UCSC/);
    assert.equal(res.headers.get('Retry-After'), String(5 * 3600));
    const sealedRefusal = await sealed(undefined, { headers: at(A) });
    assert.equal(sealedRefusal.status, 429);
    assert.equal((await sealedRefusal.json()).error.lane, 'sealed');
    assert.equal(upstreamCalls, calls); assert.equal(sealedUpstream, relays);
    const report = await campusReport(A);
    assert.equal(report.inference.status, 'unavailable'); assert.ok(report.inference.reasons.includes('quota_exhausted'));
    const ip = '192.0.2.23'; nextCost = 0;
    const a = await campusChat(ip, HOLD), b = await campusChat(ip, HOLD);
    assert.equal(a.status, 200); assert.equal(b.status, 200);
    await rejected(await campusChat(ip), /^This network address’s Campus Pass limit of 2 inference requests at once is reached/);
    holds.splice(0).forEach(release => release()); await a.text(); await b.text();
  });

  const S = '192.0.2.24';
  await check('Campus Pass Sealed is charged cost_usd exactly and relays its cache counts, like keyed Sealed', async () => {
    nextSealedNanos = 0.125e9;
    const reads = billingReads;
    const res = await sealed(undefined, { headers: at(S) });
    assert.equal(res.headers.get('X-Tinfoil-Usage-Metrics'), 'prompt=1,completion=1,total=2,cached_prompt_tokens=1,uncached_prompt_tokens=0,model=m,cost_usd=0.125');
    await relayed(res);
    assert.equal(lastSealedAuth, 'campus-sealed-key');
    await campusUsed(S, 0.125);
    assert.equal(billingReads, reads, 'no billing read for the shared pool key');
    assert.equal((await campusReport(S)).estimated_usd, 0);
    nextSealedNanos = 0;
    const keyed = await sealed(SEALED);
    assert.match(keyed.headers.get('X-Tinfoil-Usage-Metrics'), /cached_prompt_tokens=1,uncached_prompt_tokens=0/);
    await relayed(keyed);
  });

  await check('a Campus Pass Sealed stream, or a response without cost_usd, is charged a cautious estimate by size, marked estimated', async () => {
    nextSealedNanos = 0.5e9;
    const res = await sealed(undefined, { accept: 'text/event-stream', headers: at(S) });
    assert.equal(res.status, 200); assert.equal(res.headers.get('X-Tinfoil-Usage-Metrics'), null);
    assert.deepEqual(new Uint8Array(await res.arrayBuffer()), CIPHERTEXT);
    await campusUsed(S, 0.145); // 11 bytes sent (chunked, counted as relayed) and 11 relayed: under the $0.02 floor
    const unpriced = await sealed(undefined, { accept: 'application/json; no-cost', headers: at(S) });
    assert.equal(unpriced.headers.get('X-Tinfoil-Usage-Metrics'), 'prompt=1,completion=1,total=2,cached_prompt_tokens=1,uncached_prompt_tokens=0,model=m');
    await relayed(unpriced);
    await campusUsed(S, 0.165);
    assert.equal((await campusReport(S)).estimated_usd, 0.04);
    const calls = sealedUpstream, relays = upstreamCalls;
    const bad = await sealed(undefined, { headers: { ...at(S), 'X-Harness-Allowances': 'badestimate' } });
    assert.equal(bad.status, 503); assert.equal((await bad.json()).error.lane, 'sealed');
    const badChat = await campusChat(S, {}, { 'X-Harness-Allowances': 'badestimate' });
    assert.equal(badChat.status, 503); await badChat.text();
    for (const mode of ['badminute', 'zerocap']) { // a zero rate would silently stop estimating
      const res = await campusChat(S, {}, { 'X-Harness-Allowances': mode });
      assert.equal(res.status, 503, mode); await res.text();
    }
    assert.deepEqual([sealedUpstream, upstreamCalls], [calls, relays], 'a misconfigured estimate fails closed before relaying, on both lanes');
    assert.equal((await campusReport(S, { 'X-Harness-Allowances': 'badestimate' })).meters, null, 'and /campus-pass reports no meters');
  });

  await check('the estimate scales with the bytes a request sends and with how long its stream runs', async () => {
    const ip = '192.0.2.31', h = { 'Ehbp-Encapsulated-Key': 'ab'.repeat(32), 'X-Tinfoil-Enclave-Url': 'https://inference.tinfoil.sh',
      'Content-Type': 'application/json', Accept: 'text/event-stream', 'X-Harness-Declared': '1', 'Content-Length': '4000', ...at(ip) };
    const big = await request('/sealed/v1/chat/completions', { method: 'POST', headers: h, body: new Uint8Array(4000) });
    assert.equal(big.status, 200); await big.arrayBuffer();
    assert.equal(lastCiphertext.length, 4000, 'relayed whole');
    await campusUsed(ip, 0.4011); // 4000 bytes declared, 11 relayed: by size
    const long = await sealed(undefined, { accept: 'text/event-stream; hold', headers: at(ip) });
    assert.equal(long.status, 200);
    const body = long.arrayBuffer();
    await setClock('2027-03-22T07:05:00Z'); // the stream runs five minutes
    holds.shift()(); await body;
    await campusUsed(ip, 0.7011); // 5 minutes at $0.06 a minute outweighs 22 bytes
    assert.equal((await campusReport(ip)).estimated_usd, 0.7011);
    await setClock('2027-03-22T07:00:00Z');
    // A large attachment cannot use up a session alone: one estimate is capped (here $1).
    const huge = await request('/sealed/v1/chat/completions', { method: 'POST', headers: { ...h, 'Content-Length': '20000' }, body: new Uint8Array(20000) });
    assert.equal(huge.status, 200); await huge.arrayBuffer();
    await campusUsed(ip, 1.7011);
  });

  await check('/v1/auth/key adds the address meters beside the request counter', async () => {
    const res = await request('/v1/auth/key', { headers: at(S) });
    assert.equal(res.status, 200);
    const { campus } = (await res.json()).data.bayleaf;
    assert.equal(typeof campus.requests_today, 'number'); assert.equal(campus.limit, 100);
    assert.equal(campus.meters.weekly.used, 0.165); assert.equal(campus.estimated_usd, 0.04);
  });

  await check('without CAMPUS_ALLOWANCE_SECRET, Campus Pass fails closed: 503 on both lanes, quota_unknown', async () => {
    const calls = upstreamCalls, relays = sealedUpstream, mode = { 'X-Harness-Allowances': 'nosecret' };
    const res = await campusChat('192.0.2.26', {}, mode);
    assert.equal(res.status, 503, await res.clone().text()); await res.text();
    const s = await sealed(undefined, { headers: { ...at('192.0.2.26'), ...mode } });
    assert.equal(s.status, 503); assert.equal((await s.json()).error.lane, 'sealed');
    assert.equal(upstreamCalls, calls); assert.equal(sealedUpstream, relays);
    const report = await campusReport('192.0.2.26', mode);
    assert.equal(report.meters, null); assert.ok(report.inference.reasons.includes('quota_unknown'));
    await ok(await chat(OWNER, {}, mode)); // keyed callers need no such secret
  });

  await check('a new campus week gets a new, empty meter, and the old week\'s object erases itself', async () => {
    const oldWeek = '2027-03-28T12:00:00Z', old = await meterName(A, oldWeek);
    assert.notEqual((await meterObject(A, oldWeek)).state, null);
    await setClock('2027-03-29T07:00:00Z'); // Monday 00:00 Pacific
    assert.notEqual(await meterName(A), old, 'the weekly salt rotates the name');
    const report = await campusReport(A);
    assert.equal(report.meters.weekly.used, 0); assert.equal(report.meters.session.started_at, null);
    assert.ok(!report.inference.reasons.includes('quota_exhausted'));
    assert.equal(await (await harnessCampus(A, 'alarm', oldWeek)).text(), 'ok');
    assert.deepEqual(await meterObject(A, oldWeek), { state: null, alarm: null });
    nextCost = 0.25;
    await ok(await campusChat(A));
    await campusUsed(A, 0.25);
  });

  await check('a Responses stream cut after response.created echoed "cost": 0 is priced by GET /generation, not as free', async () => {
    const ip = '192.0.2.30', lookups = generationLookups;
    nextCost = 0.375;
    const res = await request('/__harness-cancel?read=1&path=/v1/responses', { headers: at(ip),
      json: { model, input: 'synthetic', stream: true, max_tokens: 4242 } });
    assert.equal(await res.text(), '200');
    await campusUsed(ip, 0.375);
    assert.equal(generationLookups - lookups, 1);
    holds.splice(0).forEach(release => release());
  });

  await check('Campus Pass Sealed failure paths free the slot and charge only what the enclave may have billed', async () => {
    const ip = '192.0.2.27';
    nextSealedNanos = 0.25e9;
    const noNonce = await sealed(undefined, { accept: 'application/json; no-nonce', headers: at(ip) });
    assert.equal(noNonce.status, 502); await noNonce.text();
    await campusUsed(ip, 0.25); // the enclave answered and reported its cost
    const failed = await sealed(undefined, { accept: 'application/json; fail', headers: at(ip) });
    assert.equal(failed.status, 500); await failed.text();
    const redirected = await sealed(undefined, { accept: 'application/json; redirect', headers: at(ip) });
    assert.equal(redirected.status, 502); await redirected.text();
    const cut = await request('/__harness-cancel?read=1&path=/sealed/v1/chat/completions', { method: 'POST', body: CIPHERTEXT,
      headers: { ...at(ip), 'Ehbp-Encapsulated-Key': 'ab'.repeat(32), 'X-Tinfoil-Enclave-Url': 'https://inference.tinfoil.sh',
        'Content-Type': 'application/json', Accept: 'text/event-stream; hold' } });
    assert.equal(await cut.text(), '200');
    await campusUsed(ip, 0.27); // a cancelled stream is still estimated: 15 bytes, so the $0.02 floor
    assert.equal((await campusReport(ip)).estimated_usd, 0.02);
    holds.splice(0).forEach(release => release());
    // Every failure freed its slot: two streams can still be held at once.
    nextSealedNanos = 0;
    const a = await sealed(undefined, { accept: 'text/event-stream; hold', headers: at(ip) });
    const b = await sealed(undefined, { accept: 'text/event-stream; hold', headers: at(ip) });
    assert.equal(a.status, 200); assert.equal(b.status, 200);
    holds.splice(0).forEach(release => release()); await a.arrayBuffer(); await b.arrayBuffer();
  });

  await check('a request ending after Monday 00:00 charges its admission week; one ending in a later session spares it', async () => {
    const ip = '192.0.2.28', oldWeek = '2027-04-04T12:00:00Z';
    await setClock('2027-04-05T06:59:00Z'); // Sunday 23:59 PDT
    nextCost = 0.5;
    const held = await campusChat(ip, HOLD);
    assert.equal(held.status, 200);
    await setClock('2027-04-05T07:00:01Z'); // the next campus week
    holds.shift()(); await held.text();
    await waitFor(async () => (await meterObject(ip, oldWeek)).state?.week.usd === 0.5, 'the admission week charged');
    assert.equal((await meterObject(ip, oldWeek)).state.week.id, '2027-03-29', 'never rolled into the new week');
    assert.equal((await campusReport(ip)).meters.weekly.used, 0);
    // Session: admitted in one, finishing in the next.
    const ip2 = '192.0.2.29';
    nextCost = 0.5;
    const late = await campusChat(ip2, HOLD); // opens a session at 07:00:01
    assert.equal(late.status, 200);
    await setClock('2027-04-05T12:00:02Z'); // that session has closed
    nextCost = 0.25;
    await ok(await campusChat(ip2)); // opens the next one
    await campusUsed(ip2, 0.25);
    holds.shift()(); await late.text();
    await campusUsed(ip2, 0.75);
    assert.equal((await campusReport(ip2)).meters.session.used, 0.25, 'the later session is not charged');
  });

  await check('flag off: Campus Pass keeps CAMPUS_RPD_LIMIT, now on the catch-all too, and touches no meter', async () => {
    const ip = '192.0.2.25', before = await kvCount(ip);
    nextCost = 1;
    await ok(await campusChat(ip, {}, OFF));
    await ok(await request('/v1/completions', { headers: { ...at(ip), ...OFF }, json: { model, prompt: 'synthetic' } }));
    assert.equal(await kvCount(ip), before + 2);
    await sleep(100);
    assert.equal((await campusReport(ip)).meters.weekly.used, 0);
    const legacy = await campusReport(ip, OFF);
    assert.ok(!('meters' in legacy) && !('estimated_usd' in legacy)); assert.equal(legacy.quota.remaining, 98);
    const { keys } = await kv.list();
    await kv.put(keys.find(k => k.name.startsWith(`campus-rpd:${ip}:`)).name, JSON.stringify({ count: 100 }));
    await rejected(await campusChat(ip, {}, OFF), /Campus Pass daily request allowance shared on this network address is used up \(100 requests\)/);
  });

  await check('a late keyed settlement charges only its admission windows: never a session or week opened since', async () => {
    await setClock('2027-04-12T16:00:00Z'); // Monday 09:00 PDT, a fresh week for the account
    nextCost = 0.5;
    const early = await chat(OWNER, HOLD); // opens a session at 16:00:00
    assert.equal(early.status, 200);
    await setClock('2027-04-12T21:00:01Z'); // that session has closed
    nextCost = 0.25;
    await ok(await chat(OWNER)); // opens a new session, settles first
    await weeklyUsed(OWNER, 0.25);
    holds.shift()(); await early.text();
    await weeklyUsed(OWNER, 0.75);
    let m = await meters(OWNER);
    assert.equal(m.session.started_at, '2027-04-12T21:00:01.000Z');
    assert.equal(m.session.used, 0.25, 'the later session is not charged the earlier request');

    await setClock('2027-04-19T06:59:00Z'); // Sunday 23:59 PDT
    nextCost = 2;
    const sunday = await chat(OWNER, HOLD); // admitted in the old week, opens a session
    assert.equal(sunday.status, 200);
    await setClock('2027-04-19T07:00:01Z'); // the next week, same session
    nextCost = 0.5;
    await ok(await chat(OWNER));
    await weeklyUsed(OWNER, 0.5);
    holds.shift()(); await sunday.text();
    await waitFor(async () => (await meters(OWNER)).session.used === 2.5, 'the Sunday request settled');
    m = await meters(OWNER);
    // The admitting session is still open across Monday 00:00, so it is charged; the new week is not.
    assert.deepEqual([m.weekly.used, m.session.used], [0.5, 2.5], 'the new week is not charged the old week\'s request');
    // The cursor still moved: the next settlement debits only its own cost.
    nextCost = 0.125;
    await ok(await chat(OWNER));
    await weeklyUsed(OWNER, 0.625);
  });

  await check('an OpenRouter key-cap refusal is explained: a safety ceiling with the meters on, the allowance with them off', async () => {
    await setClock('2027-04-26T19:00:00Z'); // Monday noon PDT, a fresh week and no open session
    try {
      for (const [period, resets] of [['daily', /resets at midnight UTC/], ['weekly', /resets Monday 00:00 UTC/],
        ['monthly', /resets on the 1st of the month, 00:00 UTC/]]) {
        keyCapDenial = `Key limit exceeded (${period} limit). Manage it using https://openrouter.ai/settings/keys`;
        for (const [key, owner, headers] of [[OWNER, /^Your API account’s/, {}], [undefined, /^The shared Campus Pass pool’s/, at('192.0.2.40')]]) {
          const on = await chat(key, {}, headers);
          assert.equal(on.status, 403);
          const { error } = await on.json();
          assert.match(error.message, owner);
          assert.match(error.message, new RegExp(`BayLeaf’s ${period} safety ceiling.*not your allowance`));
          assert.match(error.message, resets); assert.match(error.message, /web tools still work/i);
          const off = await chat(key, {}, { ...headers, 'X-Harness-Allowances': 'off' });
          assert.equal(off.status, 403);
          const legacy = (await off.json()).error.message;
          assert.match(legacy, new RegExp(`Standard ${period} spending allowance is used up`)); assert.match(legacy, resets);
          assert.doesNotMatch(legacy, /OpenRouter/);
        }
      }
      await sleep(100);
      assert.equal((await campusReport('192.0.2.40')).estimated_usd, 0, 'a refused response of unknown cost is never estimated');
      // A lifetime cap and other 403s pass through untouched.
      for (const message of ['Key limit exceeded (total limit).', 'Model is not allowed for this key']) {
        keyCapDenial = message;
        const res = await chat(OWNER);
        assert.equal(res.status, 403); assert.equal((await res.json()).error.message, message);
      }
    } finally { keyCapDenial = ''; }
  });

  // ── Crash safety: retried and counted reads, rearmed alarms, healing before
  // baseline, the flag-off epoch and account generations ─────────────────
  const settlementCounts = async () => Object.fromEntries((await db.prepare(
    'SELECT outcome, SUM(n) AS n FROM allowance_settlements GROUP BY outcome').all()).results.map(r => [r.outcome, r.n]));
  const RETRY = 'sk-bayleaf-retry', STRAND = 'sk-bayleaf-strand', GONE = 'sk-bayleaf-gone', EPOCH = 'sk-bayleaf-epoch', GEN = 'sk-bayleaf-gen';

  await check('a deferred read that fails is retried until it lands, and counted, never dropped', async () => {
    await setClock('2027-05-05T19:00:00Z'); // Wednesday noon PDT
    nextCost = 0.5;
    await ok(await chat(RETRY, {}, PROD)); // baselines the historical $10, then costs $0.50
    await pendingReads('retry@example.test', 1);
    const counts = await settlementCounts();
    failCounter.add('retry-key');
    await setClock('2027-05-05T19:01:30Z'); await due();
    const { state, alarm } = await stored('retry@example.test');
    const [entry] = Object.values(state.pending);
    assert.ok(entry, 'the failed read is kept');
    assert.deepEqual([entry.tries, entry.at, alarm], [1, Date.parse('2027-05-05T19:02:00Z'), Date.parse('2027-05-05T19:02:00Z')]);
    assert.equal((await meters(RETRY)).weekly.used, 0);
    assert.equal((await settlementCounts()).retried, (counts.retried ?? 0) + 1);
    failCounter.delete('retry-key');
    await setClock('2027-05-05T19:02:00Z'); await due();
    assert.equal((await meters(RETRY)).weekly.used, 0.5, 'the retry charged it without another request');
    assert.deepEqual((await stored('retry@example.test')).state.pending, {});
  });

  await check('a read that keeps failing gives up at its 30-minute deadline, counted as failed; the next read catches its cost', async () => {
    nextCost = 0.25;
    await ok(await chat(RETRY, {}, PROD)); await pendingReads('retry@example.test', 1); // due 19:03:30
    const counts = await settlementCounts();
    failCounter.add('retry-key');
    let attempts = 0;
    for (; attempts < 12; attempts++) {
      const { state, alarm } = await stored('retry@example.test');
      if (!Object.keys(state.pending).length) break;
      await request('/__harness-clock?at=' + alarm); await due();
    }
    // 19:03:30, then 30 s, 1, 2, 4 and 8 min later; the next (16 min) would pass 19:33:30.
    assert.equal(attempts, 6);
    const after = await settlementCounts();
    assert.deepEqual([after.retried - (counts.retried ?? 0), (after.failed ?? 0) - (counts.failed ?? 0)], [5, 1]);
    assert.equal((await meters(RETRY)).weekly.used, 0.5);
    failCounter.delete('retry-key');
    nextCost = 0;
    await ok(await chat(RETRY, {}, PROD)); await pendingReads('retry@example.test', 1);
    await setClock('2027-05-05T19:20:30Z'); await due();
    assert.equal((await meters(RETRY)).weekly.used, 0.75, 'the next read on the key caught the dropped cost');
    const counted = await db.prepare('SELECT * FROM allowance_settlements').all();
    assert.ok(counted.results.every(r => Object.keys(r).sort().join() === 'day,n,outcome'), 'counts name no account, key or request');
  });

  await check('a pending read whose alarm was lost is rearmed by the account\'s next write and lands, counted overdue', async () => {
    await setClock('2027-05-05T20:00:00Z');
    nextCost = 0.5;
    await ok(await chat(STRAND, {}, PROD)); await pendingReads('strand@example.test', 1);
    await (await account('strand@example.test', 'strand')).text();
    assert.equal((await stored('strand@example.test')).alarm, null);
    await setClock('2027-05-05T20:05:00Z'); await due();
    assert.equal((await meters(STRAND)).weekly.used, 0, 'nothing settles it without an alarm');
    const counts = await settlementCounts();
    nextCost = 0;
    const held = await chat(STRAND, HOLD), heldBody = held.text(); // its admission is the account's next write
    assert.equal(held.status, 200);
    assert.equal((await stored('strand@example.test')).alarm, Date.parse('2027-05-05T20:01:30Z'), 'rearmed at the stranded read');
    await due();
    assert.equal((await meters(STRAND)).weekly.used, 0.5);
    assert.equal((await settlementCounts()).overdue, (counts.overdue ?? 0) + 1);
    holds.shift()(); await heldBody;
  });

  await check('an OpenRouter key deleted upstream before its first metered use is healed before baselining', async () => {
    rejectOR.add('gone-or-key');
    const mintsBefore = mints;
    let res = await chat(GONE); // the management API still lists it: no heal, fail closed
    assert.equal(res.status, 503, await res.clone().text()); await res.text();
    assert.equal(mints, mintsBefore);
    goneOR.add('gone-or-hash'); mintAs = 'gone-replacement-key'; nextCost = 0.5;
    await ok(await chat(GONE)); // confirmed gone: healed, the replacement baselined, then forwarded
    assert.equal(mints, mintsBefore + 1);
    await weeklyUsed(GONE, 0.5); // not the replacement's starting $42
    const row = await db.prepare('SELECT or_key_secret FROM user_keys WHERE email=?').bind('gone@example.test').first();
    assert.equal(row.or_key_secret, 'gone-replacement-key');
    mintAs = 'fresh-provider-key';
  });

  await check('a Tinfoil key deleted upstream before its first metered use is healed before baselining; a replacement billing does not know fails closed without churning', async () => {
    deletedTinfoil.add('tk_gone');
    const mintsBefore = tinfoilMints; nextSealedNanos = 0.25e9;
    await relayed(await sealed('sk-bayleaf-tgone'));
    assert.equal(tinfoilMints, mintsBefore + 1);
    assert.match(lastSealedAuth, /^tk_minted-/);
    await weeklyUsed('sk-bayleaf-tgone', 0.25);
    deletedTinfoil.add('tk_churn'); mintedUnbilled = true;
    const churn = tinfoilMints;
    for (let i = 0; i < 3; i++) {
      const res = await sealed('sk-bayleaf-tchurn');
      assert.equal(res.status, 503, await res.clone().text()); await res.text();
    }
    assert.equal(tinfoilMints, churn + 1, 'one heal, then fail closed without minting again');
    mintedUnbilled = false; for (const key of unbilled) deletedTinfoil.delete(key); unbilled.clear();
    await relayed(await sealed('sk-bayleaf-tchurn')); // billing knows the replacement now: baselined and relayed
    assert.equal(tinfoilMints, churn + 1);
  });

  await check('after allowances go off and back on, the first reading is a fresh starting point: flag-off spend is never charged', async () => {
    await setClock('2027-05-05T21:00:00Z');
    nextCost = 0.5;
    await ok(await chat(EPOCH)); await weeklyUsed(EPOCH, 0.5);
    nextCost = 2;
    await ok(await chat(EPOCH, {}, { 'X-Harness-Allowances': 'off' })); // unmetered: $2 on the key
    await waitFor(async () => (await db.prepare('SELECT disabled_seen_at AS t FROM allowance_epoch').first())?.t === Date.parse('2027-05-05T21:00:00Z'),
      'the flag-off epoch', { due: false });
    await setClock('2027-05-05T21:10:00Z');
    nextCost = 0.25;
    await ok(await chat(EPOCH)); await weeklyUsed(EPOCH, 0.75);
    await sleep(100);
    assert.equal((await meters(EPOCH)).weekly.used, 0.75, 'the $2 spent while metering was off is not charged');
  });

  await check('meters belong to an account generation: a re-created account neither inherits them nor loses its own to the old erase', async () => {
    nextCost = 0.5;
    await ok(await chat(GEN)); await weeklyUsed(GEN, 0.5);
    // Retired, then created again at the same email before the erase ran.
    await db.prepare('UPDATE user_keys SET account_generation=? WHERE email=?').bind('generation-two-000002', 'gen@example.test').run();
    assert.equal((await meters(GEN)).weekly.used, 0, 'the new account reads no old meters');
    nextCost = 0.25;
    await ok(await chat(GEN)); await weeklyUsed(GEN, 0.25);
    const wipe = async generation => (await request(`/__harness-wipe?email=gen%40example.test&generation=${generation}`)).json();
    assert.deepEqual(await wipe('generation-one-000001'), { ok: true });
    assert.equal((await meters(GEN)).weekly.used, 0.25, 'the old account\'s erase spares the new account\'s meters');
    assert.deepEqual(await wipe('generation-two-000002'), { ok: true });
    assert.equal((await meters(GEN)).weekly.used, 0, 'its own erase empties them');
  });

  await check('the Sealed relay never read a request body before relaying it', async () => {
    assert.deepEqual(await (await request('/__harness-guard')).json(), { earlyReads: 0 });
  });

  if (!process.exitCode) console.log(`All allowance checks passed; ${upstreamCalls} synthetic inference requests, ${sealedUpstream} synthetic Sealed relays, ${counterReads + billingReads} counter reads, no live traffic.`);
} finally { while (holds.length) holds.shift()(); await mf.dispose(); }
