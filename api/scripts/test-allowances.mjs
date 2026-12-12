#!/usr/bin/env node
/**
 * Dollar allowances (issue #194, parts 1 and 2): real workerd, D1 and Durable
 * Object, synthetic accounts, a mock OpenRouter whose per-key lifetime `usage`
 * rises as each completion finishes, and a mock Tinfoil (billing, key admin and
 * an enclave that answers opaque bytes) whose per-key lifetime cost does the
 * same. No credentials, no live traffic.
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
  import { weekWindow } from './src/allowances.ts';
  export { PreviewConnections, AccountAllowance } from './src/index.ts';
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
    if (url.pathname.startsWith('/sealed/v1/') && request.body) request = guardSealed(request);
    const mode = request.headers.get('X-Harness-Allowances');
    const effective = mode === 'off' ? { ...env, ALLOWANCES_ENABLED: 'false' }
      : mode === 'infinite' ? { ...env, ACCOUNT_WEEKLY_USD: 'Infinity' }
      : mode === 'unbound' ? { ...env, ACCOUNT_ALLOWANCES: undefined }
      : mode === 'production-delay' ? { ...env, ALLOWANCE_SETTLE_DELAY_MS: undefined } : env;
    if (url.pathname === '/__harness-cancel') {
      // Stands in for a client disconnect, which Miniflare's dispatch does not propagate:
      // cancel the relayed body inside workerd, as the runtime does when a client goes away.
      const res = await app.fetch(new Request(new URL('/v1/chat/completions', url), request), effective, ctx);
      await res.body?.cancel();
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
const usage = { 'owner-provider-key': 100, 'campus-pool-key': 0, 'sealed-or-key': 7 };  // historical spend that must never be debited
let nextCost = 1, upstreamCalls = 0, counterReads = 0, mints = 0;
const holds = [];
const encoder = new TextEncoder();

// Mock Tinfoil: lifetime cost per key in integer nanodollars, charged when a
// ciphertext body ends; a deleted key vanishes from billing (as measured).
const tinfoilNanos = { 'tk_sealed': 50e9, 'campus-sealed-key': 0, 'tk_nobill': 7e9 }; // historical spend that must never be debited
const deletedTinfoil = new Set(), rejectTinfoil = new Set(), failBilling = new Set(), tinfoilEvents = [];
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
  if (!(secret in tinfoilNanos) || deletedTinfoil.has(secret) || rejectTinfoil.has(secret)) return new Response('unauthorized', { status: 401 });
  const cost = nextSealedNanos, accept = req.headers.get('Accept') ?? '';
  const headers = { 'Content-Type': 'application/json', ...(accept.includes('no-nonce') ? {} : { 'Ehbp-Response-Nonce': NONCE }) };
  if (!accept.includes('event-stream')) {
    // `late`: billing posts 1 s after the response ends, as measured in production.
    if (accept.includes('late')) setTimeout(() => { tinfoilNanos[secret] += cost; }, 1000);
    else tinfoilNanos[secret] += cost;
    return new Response(CIPHERTEXT, { headers: { ...headers, 'X-Tinfoil-Usage-Metrics': `prompt=1,completion=1,total=2,model=m,cost_usd=${cost / 1e9}` } });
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
function completion(secret, stream, cost) {
  upstreamCalls++;
  if (!stream) { usage[secret] = (usage[secret] ?? 0) + cost; return Response.json({ choices: [{ message: { content: 'synthetic' } }] }); }
  let release; const held = new Promise(resolve => { release = resolve; });
  if (stream === 'hold') holds.push(release); else release();
  return new Response(new ReadableStream({ async start(controller) {
    controller.enqueue(encoder.encode('data: {"choices":[]}\n\n'));
    await held;
    usage[secret] = (usage[secret] ?? 0) + cost;
    try { controller.enqueue(encoder.encode('data: [DONE]\n\n')); controller.close(); } catch { /* client cancelled */ }
  } }), { headers: { 'Content-Type': 'text/event-stream' } });
}
const mf = new Miniflare(convertV4MiniflareOptions({ port: 0, workers: [{ name: 'allowances-harness',
  modules: true, script: bundle.outputFiles[0].text, compatibilityDate: '2025-01-31', compatibilityFlags: ['nodejs_compat'],
  bindings: { GRANTS_ENABLED: 'true', GRANTS_MAX_SECONDS: '3600', OIDC_CLIENT_SECRET: 'synthetic-allowance-harness-secret',
    OPENROUTER_PROVISIONING_KEY: 'synthetic-management-key', KEY_NAME_TEMPLATE: 'Synthetic {email}',
    ALLOWED_EMAIL_DOMAIN: 'example.test', RECOMMENDED_MODEL: model, CAMPUS_IP_RANGES: '192.0.2.0/24',
    CAMPUS_POOL_KEY: 'campus-pool-key', CAMPUS_RPD_LIMIT: '100', SEALED_ENABLED: 'true', SEALED_RPD_LIMIT: '500',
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
      return Response.json({ data: { usage: usage[secret] ?? 0, limit: 5, limit_remaining: 5, usage_daily: 0, limit_reset: 'daily' } });
    }
    if (url.pathname === '/api/v1/keys' && req.method === 'POST') {
      assert.equal(secret, 'synthetic-management-key'); mints++;
      usage['fresh-provider-key'] = 42; // a minted key is baselined whatever it reads
      return Response.json({ data: { hash: 'fresh-hash', name: (await req.json()).name }, key: 'fresh-provider-key' });
    }
    assert.ok(secret in usage, 'Inference uses a known provider key');
    if (url.pathname === '/api/alpha/decisions') {
      await req.json(); upstreamCalls++; usage[secret] += nextCost;
      return Response.json({ model: 'test/decision', answers: { yes: { type: 'noul', noul: .9 } }, usage: { input_tokens: 1, output_tokens: 0 } });
    }
    assert.ok(['/api/v1/chat/completions', '/api/v1/responses', '/api/v1/completions'].includes(url.pathname), url.pathname);
    const body = await req.json();
    assert.equal(body.provider?.zdr, true);
    return completion(secret, body.max_tokens === 4242 ? 'hold' : body.stream, nextCost);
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
async function waitFor(predicate, label) {
  for (let i = 0; i < 100; i++) { if (await predicate()) return; await sleep(30); }
  assert.fail('Timed out waiting for ' + label);
}
const weeklyUsed = (key, used) => waitFor(async () => (await meters(key))?.weekly.used === used, `weekly used ${used}`);
async function ok(res) { assert.equal(res.status, 200, await res.clone().text()); await res.text(); }
async function rejected(res, pattern) {
  assert.equal(res.status, 429, await res.clone().text());
  const { error } = await res.json(); assert.match(error.message, pattern); return { error, res };
}
async function check(label, run) { await run(); console.log('PASS ' + label); }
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

  await check('flag off ignores an exhausted meter; Campus Pass is not metered', async () => {
    // Owner spend while off would be debited at the next metered settlement
    // (the cursor catches up), so it costs nothing here; the pool key's does.
    const reads = counterReads, before = await meters(OWNER);
    nextCost = 0; await ok(await chat(OWNER, {}, { 'X-Harness-Allowances': 'off' }));
    nextCost = 1; await ok(await chat(undefined, {}, { 'CF-Connecting-IP': '192.0.2.7' }));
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
    const a = await chat(OWNER, HOLD), b = await chat(OWNER, HOLD);
    assert.equal(a.status, 200); assert.equal(b.status, 200);
    const calls = upstreamCalls;
    await rejected(await chat(OWNER), /^Your API account’s limit of 2 inference requests at once is reached/);
    assert.equal(upstreamCalls, calls);
    holds.shift()(); await a.text();
    await waitFor(async () => { const r = await chat(OWNER); await r.text(); return r.status === 200; }, 'a slot to free');
    holds.shift()(); await b.text();
  });

  await check('a cancelled stream frees its slot', async () => {
    const hold = () => request('/v1/chat/completions', { key: OWNER, json: { model, messages: [{ role: 'user', content: 'synthetic' }], ...HOLD } });
    await waitFor(async () => { const r = await hold(); if (r.status === 200) { holds.shift()(); await r.text(); return true; }
      await r.text(); return false; }, 'free slots');
    const cancelled = await request('/__harness-cancel', { key: OWNER, json: { model, messages: [{ role: 'user', content: 'synthetic' }], ...HOLD } });
    assert.equal(await cancelled.text(), '200');
    const b = await hold(); assert.equal(b.status, 200);
    // Both slots would be taken if the cancelled stream still held one.
    await waitFor(async () => { const r = await chat(OWNER); await r.text(); return r.status === 200; }, 'the cancelled slot');
    holds.splice(0).forEach(release => release()); await b.text();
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

  await check('Campus Pass Sealed stays on CAMPUS_RPD_LIMIT and is not metered', async () => {
    const kv = await mf.getKVNamespace('CAMPUS_RPD');
    const count = async () => { const { keys } = await kv.list();
      const hit = keys.find(k => k.name.includes('192.0.2.9')); return hit ? (await kv.get(hit.name, 'json')).count : 0; };
    const before = await count(), reads = billingReads, m = await meters(SEALED);
    await relayed(await sealed(undefined, { headers: { 'CF-Connecting-IP': '192.0.2.9' } }));
    assert.equal(lastSealedAuth, 'campus-sealed-key');
    assert.equal(await count(), before + 1);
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
    const x = await sealed(SEALED, { accept: 'text/event-stream; hold' }), y = await sealed(SEALED, { accept: 'text/event-stream; hold' });
    assert.equal(x.status, 200); assert.equal(y.status, 200);
    while (holds.length) holds.shift()();
    await x.arrayBuffer(); await y.arrayBuffer();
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

  await check('the Sealed relay never read a request body before relaying it', async () => {
    assert.deepEqual(await (await request('/__harness-guard')).json(), { earlyReads: 0 });
  });

  console.log(`All allowance checks passed; ${upstreamCalls} synthetic inference requests, ${sealedUpstream} synthetic Sealed relays, ${counterReads + billingReads} counter reads, no live traffic.`);
} finally { while (holds.length) holds.shift()(); await mf.dispose(); }
