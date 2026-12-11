#!/usr/bin/env node
/**
 * Dollar allowances (issue #194, part 1): real workerd, D1 and Durable Object,
 * synthetic accounts and a mock OpenRouter whose per-key lifetime `usage`
 * rises as each completion finishes. No credentials, no live traffic.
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
  export default { async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/__harness-clock') { frozen = Number(url.searchParams.get('at')); return new Response('ok'); }
    if (url.pathname === '/__harness-week') return Response.json(weekWindow(Number(url.searchParams.get('t'))));
    const mode = request.headers.get('X-Harness-Allowances');
    const effective = mode === 'off' ? { ...env, ALLOWANCES_ENABLED: 'false' }
      : mode === 'infinite' ? { ...env, ACCOUNT_WEEKLY_USD: 'Infinity' }
      : mode === 'unbound' ? { ...env, ACCOUNT_ALLOWANCES: undefined } : env;
    if (url.pathname === '/__harness-cancel') {
      // Stands in for a client disconnect, which Miniflare's dispatch does not propagate:
      // cancel the relayed body inside workerd, as the runtime does when a client goes away.
      const res = await app.fetch(new Request(new URL('/v1/chat/completions', url), request), effective, ctx);
      await res.body?.cancel();
      return new Response(String(res.status));
    }
    return app.fetch(request, effective, ctx);
  }};
` }, bundle: true, write: false, format: 'esm', platform: 'browser', target: 'es2022', external: ['cloudflare:workers'], loader: { '.py': 'text', '.md': 'text' } });

// Mock OpenRouter: lifetime usage per provider secret, charged when a body ends.
const usage = { 'owner-provider-key': 100, 'campus-pool-key': 0 };  // historical spend that must never be debited
let nextCost = 1, upstreamCalls = 0, counterReads = 0, mints = 0;
const holds = [];
const encoder = new TextEncoder();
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
    CAMPUS_POOL_KEY: 'campus-pool-key', CAMPUS_RPD_LIMIT: '100', SEALED_ENABLED: 'false', SEALED_RPD_LIMIT: '500',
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
  ]);
  await setClock('2027-03-10T20:00:00Z'); // Wednesday noon Pacific

  await check('flag off keeps legacy behavior: no meter, no counter reads, no meters in /usage', async () => {
    const before = counterReads;
    await ok(await chat(OWNER, {}, { 'X-Harness-Allowances': 'off' }));
    assert.equal(counterReads, before);
    const body = await (await request('/usage', { key: OWNER, headers: { 'X-Harness-Allowances': 'off' } })).json();
    assert.ok(!('meters' in body)); assert.ok(Array.isArray(body.budgets));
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
    const owner = await rejected(await chat(OWNER), /^Your API account’s 5-hour session allowance \(\$3\.00 of standard inference\) is used up\. It resets at 2027-03-11T01:00:00\.000Z\./);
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
    await rejected(await chat(OWNER), /weekly allowance \(\$5\.00 of standard inference\) is used up\. It resets Monday 00:00 Pacific time \(2027-03-15T07:00:00\.000Z\)/);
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

  console.log(`All allowance checks passed; ${upstreamCalls} synthetic inference requests, ${counterReads} counter reads, no live traffic.`);
} finally { while (holds.length) holds.shift()(); await mf.dispose(); }
