#!/usr/bin/env node
/**
 * Allowance resets (issue #194, part 4): real workerd, D1 and Durable Object,
 * the full API app, synthetic accounts and seeded meters. Covers redemption
 * (session only, soonest expiry first, both meters emptied, leases and cursors
 * kept, refused at $0, undone when the meters are unavailable), `/usage`
 * `resets`, the dashboard card and the daily expiry sweep. No credentials, no
 * live traffic.
 */
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';

const root = fileURLToPath(new URL('../', import.meta.url));
const api = 'http://localhost:8790';
const model = 'test/open-model';
const secret = 'synthetic-resets-harness-secret';
const bundle = await build({ absWorkingDir: root, stdin: { resolveDir: root, contents: `
  import app from './src/index.ts';
  import worker from './src/index.ts';
  import { AccountAllowance as MeterObject } from './src/allowances.ts';
  import * as resets from './src/resets.ts';
  export { PreviewConnections } from './src/index.ts';
  export class AccountAllowance extends MeterObject {
    async fetch(request) {
      const path = new URL(request.url).pathname;
      if (path === '/__harness-state') return Response.json(await this.state.storage.get('state') ?? null);
      if (path === '/__harness-seed') { await this.state.storage.put('state', await request.json()); return new Response('ok'); }
      // An ordinary operation, such as a reset arriving late under an old claim.
      if (path === '/__harness-op') return super.fetch(new Request('https://allowance/', { method: 'POST', body: await request.text() }));
      return super.fetch(request);
    }
  }
  const realNow = Date.now; let frozen = null;
  Date.now = () => frozen ?? realNow();
  export default {
    async fetch(request, env, ctx) {
      const url = new URL(request.url);
      // Miniflare refuses a foreign Origin header on the way in; restore it here.
      if (request.headers.has('X-Test-Origin')) {
        const headers = new Headers(request.headers);
        headers.set('Origin', headers.get('X-Test-Origin')); headers.delete('X-Test-Origin');
        request = new Request(request, { headers });
      }
      if (url.pathname === '/__harness-clock') { frozen = Number(url.searchParams.get('at')); return new Response('ok'); }
      if (url.pathname === '/__harness-reconcile') return Response.json(await resets.reconcileResetClaims?.(env, Date.now()) ?? null);
      if (url.pathname === '/__harness-meter') {
        const ns = env.ACCOUNT_ALLOWANCES, op = url.searchParams.get('op');
        return ns.get(ns.idFromName(url.searchParams.get('email'))).fetch('https://allowance/__harness-' + op,
          { method: 'POST', body: request.body });
      }
      const mode = request.headers.get('X-Harness-Allowances');
      // D1 faults: 'claimthrow' commits the redemption claim, then reports an
      // error (an ambiguous outcome); 'undofail' (with the meters unavailable)
      // fails every undo of a claim.
      const faulty = (match, fault) => ({ prepare: sql => {
        const stmt = env.DB.prepare(sql);
        return sql.startsWith(match) ? { bind: (...args) => fault(stmt.bind(...args)) } : stmt;
      }, batch: statements => env.DB.batch(statements) });
      const effective = mode === 'off' ? { ...env, ALLOWANCES_ENABLED: 'false' }
        : mode === 'unbound' ? { ...env, ACCOUNT_ALLOWANCES: undefined }
        : mode === 'claimthrow' ? { ...env, DB: faulty('UPDATE quota_resets SET redeemed_at = ?',
            bound => ({ first: async () => { await bound.first(); throw new Error('D1 timeout after commit'); } })) }
        : mode === 'undofail' ? { ...env, ACCOUNT_ALLOWANCES: undefined, DB: faulty('UPDATE quota_resets SET redeemed_at = NULL',
            () => ({ run: async () => { throw new Error('D1 unavailable'); } })) }
        // The meters apply a reset, but its reply is lost on the way back.
        : mode === 'lostreply' ? { ...env, ACCOUNT_ALLOWANCES: { idFromName: name => env.ACCOUNT_ALLOWANCES.idFromName(name),
            get: id => ({ fetch: async (url, init) => {
              const res = await env.ACCOUNT_ALLOWANCES.get(id).fetch(url, init);
              return JSON.parse(init.body).op === 'reset' ? new Response('lost', { status: 502 }) : res;
            } }) } }
        : env;
      return app.fetch(request, effective, ctx);
    },
    scheduled: (event, env, ctx) => worker.scheduled(event, env, ctx),
  };
` }, bundle: true, write: false, format: 'esm', platform: 'browser', target: 'es2022', keepNames: true, // as Wrangler bundles
  external: ['cloudflare:workers'], loader: { '.py': 'text', '.md': 'text' } });

const mf = new Miniflare(convertV4MiniflareOptions({ port: 0, workers: [{ name: 'resets-harness',
  modules: true, script: bundle.outputFiles[0].text, compatibilityDate: '2025-01-31', compatibilityFlags: ['nodejs_compat'],
  bindings: { GRANTS_ENABLED: 'true', GRANTS_MAX_SECONDS: '3600', OIDC_CLIENT_SECRET: secret,
    OPENROUTER_PROVISIONING_KEY: 'synthetic-management-key', KEY_NAME_TEMPLATE: 'Synthetic {email}',
    ALLOWED_EMAIL_DOMAIN: 'example.test', RECOMMENDED_MODEL: model, CAMPUS_IP_RANGES: '', CAMPUS_RPD_LIMIT: '100',
    SEALED_ENABLED: 'false', SEALED_RPD_LIMIT: '500', VERTEX_ENABLED: 'false', BEDROCK_ENABLED: 'false',
    SPENDING_LIMIT_DOLLARS: '5', SPENDING_LIMIT_RESET: 'daily', OPENCODE_CURATED_MODELS: '', SEALED_CURATED_MODELS: '',
    SEALED_RECOMMENDED_MODEL: '', SANDBOX_MIGRATION_READONLY: 'true',
    ALLOWANCES_ENABLED: 'true', ACCOUNT_SESSION_USD: '3', ACCOUNT_WEEKLY_USD: '5', INFERENCE_CONCURRENCY: '2' },
  d1Databases: ['DB'], kvNamespaces: ['MODEL_STATUS', 'CAMPUS_RPD'],
  durableObjects: { PREVIEW_CONNECTIONS: { className: 'PreviewConnections', useSQLite: true },
    ACCOUNT_ALLOWANCES: { className: 'AccountAllowance', useSQLite: true } },
  outboundService: async req => {
    const url = new URL(req.url);
    if (url.hostname === 'huggingface.co') return new Response('weights');
    assert.equal(url.hostname, 'openrouter.ai', 'only synthetic OpenRouter metadata is reachable');
    if (url.pathname === '/api/v1/models') return Response.json({ data: [{ id: model, hugging_face_id: model, architecture: { output_modalities: ['text'] } }] });
    if (url.pathname === '/api/v1/auth/key') return Response.json({ data: { usage: 0, limit: 5, limit_remaining: 5, usage_daily: 0, limit_reset: 'daily' } });
    if (url.pathname.startsWith('/api/v1/keys/')) return Response.json({ data: { hash: 'owner-hash', name: 'Synthetic owner', limit: 5, limit_remaining: 5, limit_reset: 'daily', usage: 0, usage_daily: 0, usage_weekly: 0, usage_monthly: 0, disabled: false } });
    assert.fail('unexpected OpenRouter call ' + url.pathname);
  },
}] }));

const db = await mf.getD1Database('DB');
const worker = await mf.getWorker();
const jwt = email => {
  const value = [{ alg: 'HS256', typ: 'JWT' }, { email, name: 'Synthetic User', exp: Date.parse('2030-01-01T00:00:00Z') / 1000 }]
    .map(x => Buffer.from(JSON.stringify(x)).toString('base64url')).join('.');
  return 'bayleaf_session=' + value + '.' + createHmac('sha256', secret).update(value).digest('base64url');
};
const OWNER = 'owner@example.test', OWNER_KEY = 'sk-bayleaf-owner', OWNER_COOKIE = jwt(OWNER);
async function request(path, { key, cookie, json, headers = {}, ...init } = {}) {
  const h = new Headers(headers);
  if (key) h.set('Authorization', 'Bearer ' + key);
  if (cookie) h.set('Cookie', cookie);
  if (json) { h.set('Content-Type', 'application/json'); init.body = JSON.stringify(json); init.method ??= 'POST'; }
  return worker.fetch(new URL(path, api).href, { ...init, headers: h, redirect: 'manual' });
}
const REDEEM = { 'X-Test-Origin': api, 'X-BayLeaf-Action': 'allowance-reset' };
const redeem = ({ cookie = OWNER_COOKIE, headers = REDEEM, key } = {}) =>
  request('/dashboard/resets/redeem', { method: 'POST', cookie, key, headers });
const setClock = iso => request('/__harness-clock?at=' + Date.parse(iso));
const at = iso => Date.parse(iso) / 1000;
const meterState = async email => (await request(`/__harness-meter?op=state&email=${encodeURIComponent(email)}`, { method: 'POST' })).json();
const meterOp = async (email, op) => (await request(`/__harness-meter?op=op&email=${encodeURIComponent(email)}`,
  { method: 'POST', body: JSON.stringify(op) })).json();
const withoutReceipts = ({ receipts, ...state }) => state;
const seedMeter = (email, state) => request(`/__harness-meter?op=seed&email=${encodeURIComponent(email)}`, { method: 'POST', body: JSON.stringify(state) });
const usage = async (key, headers) => (await request('/usage', { key, headers })).json();
async function grant(id, email, expires, { redeemed = null, expired = null } = {}) {
  await db.prepare(`INSERT INTO quota_resets(id,email,granted_by,reason,granted_at,expires_at,redeemed_at,expired_at)
    VALUES (?,?,?,?,?,?,?,?)`).bind(id, email, 'operator', 'SECRET-OPERATOR-NOTE', at('2027-03-01T00:00:00Z'), at(expires), redeemed, expired).run();
}
const row = id => db.prepare('SELECT * FROM quota_resets WHERE id = ?').bind(id).first();
const active = async email => (await db.prepare(`SELECT count(*) AS n FROM quota_resets
  WHERE email = ? AND redeemed_at IS NULL AND expired_at IS NULL AND expires_at > ?`).bind(email, at('2027-03-10T20:00:00Z')).first()).n;
async function expectError(res, status, error) {
  assert.equal(res.status, status, await res.clone().text());
  if (error) assert.equal((await res.json()).error, error); else await res.text();
}
// KEEP_GOING=1 reports every check instead of stopping at the first failure
// (later checks may then fail for knock-on reasons); the exit status still fails.
async function check(label, run) {
  try { await run(); console.log('PASS ' + label); }
  catch (error) { if (!process.env.KEEP_GOING) throw error; process.exitCode = 1; console.log('FAIL ' + label + ': ' + String(error.message).split('\n')[0]); }
}
// Wednesday noon Pacific; the session opened at 10:00 Pacific and holds $2, the week $4.
const SPENT = { session: { start: Date.parse('2027-03-10T18:00:00Z'), usd: 2 }, week: { id: '2027-03-08', usd: 4 },
  leases: { 'in-flight': Date.parse('2027-03-10T20:10:00Z') }, cursors: { 'key-hash': 12.5 } };

try {
  for (const file of (await readdir(root + 'migrations')).filter(f => f.endsWith('.sql')).sort()) {
    const sql = (await readFile(root + 'migrations/' + file, 'utf8')).replace(/^\s*--.*$/gm, '');
    const statements = file === '0009_preview_origin_invalidation.sql' ? sql.split(/;\s*(?=CREATE|$)/) : sql.split(';');
    for (const statement of statements.map(s => s.trim()).filter(Boolean)) await db.prepare(statement).run();
  }
  await db.prepare('INSERT INTO user_keys(email,bayleaf_token,or_key_secret,or_key_hash) VALUES (?,?,?,?)')
    .bind(OWNER, OWNER_KEY, 'owner-provider-key', 'owner-hash').run();
  await setClock('2027-03-10T20:00:00Z');

  await check('flag off: no redemption route and no resets in /usage', async () => {
    await grant('off', OWNER, '2027-03-20T00:00:00Z');
    await expectError(await request('/dashboard/resets/redeem', { method: 'POST', cookie: OWNER_COOKIE,
      headers: { ...REDEEM, 'X-Harness-Allowances': 'off' } }), 404);
    assert.ok(!('resets' in await usage(OWNER_KEY, { 'X-Harness-Allowances': 'off' })));
    await db.prepare("DELETE FROM quota_resets WHERE id = 'off'").run();
  });

  await check('/usage resets: 0 and null without any; expired, redeemed and other people\'s resets do not count', async () => {
    assert.deepEqual((await usage(OWNER_KEY)).resets, { available: 0, next_expiry: null });
    await grant('later', OWNER, '2027-04-01T07:00:00Z');
    await grant('sooner', OWNER, '2027-03-20T07:00:00Z');
    await grant('lapsed', OWNER, '2027-03-10T19:59:59Z');                 // past expiry, not yet swept
    await grant('used', OWNER, '2027-03-15T00:00:00Z', { redeemed: at('2027-03-09T00:00:00Z') });
    await grant('swept', OWNER, '2027-03-09T00:00:00Z', { expired: at('2027-03-09T08:17:00Z') });
    await grant('other', 'other@example.test', '2027-03-12T00:00:00Z');
    const body = await usage(OWNER_KEY);
    assert.deepEqual(body.resets, { available: 2, next_expiry: '2027-03-20T07:00:00.000Z' });
    assert.ok(!JSON.stringify(body).includes('SECRET-OPERATOR-NOTE') && !JSON.stringify(body).includes('operator'));
  });

  await check('an app token with usage.read sees the same resets count', async () => {
    const res = await request('/grants', { key: OWNER_KEY, json: { model, scopes: ['inference.chat', 'usage.read'], expires_in: 3600 } });
    assert.equal(res.status, 200, await res.clone().text());
    const token = (await res.json()).key;
    assert.deepEqual((await usage(token)).resets, { available: 2, next_expiry: '2027-03-20T07:00:00.000Z' });
    globalThis.APP_TOKEN = token;
  });

  await check('only a browser session redeems: API keys, app tokens, other origins and plain forms are refused', async () => {
    await seedMeter(OWNER, SPENT);
    await expectError(await redeem({ key: OWNER_KEY }), 403, 'browser_session_required');
    await expectError(await redeem({ key: OWNER_KEY, cookie: null }), 403, 'browser_session_required');
    assert.equal((await redeem({ key: globalThis.APP_TOKEN })).status, 403, 'app tokens are refused');
    await expectError(await redeem({ cookie: null }), 401, 'login_required');
    await expectError(await redeem({ headers: { ...REDEEM, 'X-Test-Origin': 'https://chat.bayleaf.dev' } }), 403, 'invalid_origin');
    await expectError(await redeem({ headers: { 'X-Test-Origin': api } }), 403, 'invalid_origin');
    await expectError(await redeem({ headers: { 'X-BayLeaf-Action': 'allowance-reset' } }), 403, 'invalid_origin');
    await expectError(await request('/dashboard/resets/redeem', { cookie: OWNER_COOKIE, headers: REDEEM }), 404);
    assert.equal(await active(OWNER), 2, 'no refused attempt used a reset');
    assert.deepEqual(await meterState(OWNER), SPENT, 'nor touched the meters');
  });

  await check('redeeming empties both meters, uses the soonest-expiring reset, and keeps leases and cursors', async () => {
    const res = await redeem();
    assert.equal(res.status, 200, await res.clone().text());
    const body = await res.json();
    assert.equal(body.redeemed.expires_at, '2027-03-20T07:00:00.000Z');
    assert.deepEqual([body.meters.session.used, body.meters.session.started_at, body.meters.weekly.used], [0, null, 0]);
    assert.deepEqual(body.resets, { available: 1, next_expiry: '2027-04-01T07:00:00.000Z' });
    assert.equal((await row('sooner')).redeemed_at, at('2027-03-10T20:00:00Z'));
    assert.equal((await row('later')).redeemed_at, null);
    assert.equal((await row('lapsed')).redeemed_at, null, 'an expired reset is never redeemed');
    const state = await meterState(OWNER);
    assert.deepEqual(withoutReceipts(state), { ...SPENT, session: { start: null, usd: 0 }, week: { id: '2027-03-08', usd: 0 } });
    const { claim_id, applied_at } = await row('sooner');
    assert.deepEqual(Object.keys(state.receipts), [claim_id], 'the reset is receipted under its claim id');
    assert.equal(state.receipts[claim_id].applied, true);
    assert.equal(applied_at, at('2027-03-10T20:00:00Z'), 'and marked applied');
    const m = (await usage(OWNER_KEY)).meters;
    assert.deepEqual([m.session.used, m.weekly.used], [0, 0]);
  });

  await check('a second redemption moments later is refused as in progress, and uses nothing', async () => {
    await expectError(await redeem(), 409, 'redemption_in_progress');
    assert.equal(await active(OWNER), 1);
  });

  await check('refused while both meters are $0: the reset is kept', async () => {
    await setClock('2027-03-10T20:01:00Z'); // past the gap between redemptions
    await expectError(await redeem(), 409, 'meters_empty');
    assert.equal((await row('later')).redeemed_at, null);
    assert.equal(await active(OWNER), 1);
  });

  await check('a lapsed session and week count as $0: nothing to empty, nothing written', async () => {
    await seedMeter(OWNER, { ...SPENT, week: { id: '2027-03-01', usd: 4 }, session: { start: Date.parse('2027-03-10T14:00:00Z'), usd: 2 } });
    await expectError(await redeem(), 409, 'meters_empty');
    assert.equal((await meterState(OWNER)).week.id, '2027-03-01', 'the refused reset stored nothing');
  });

  await check('with the meters unavailable the claim is undone (503), and the reset is still there', async () => {
    await seedMeter(OWNER, SPENT);
    await expectError(await request('/dashboard/resets/redeem', { method: 'POST', cookie: OWNER_COOKIE,
      headers: { ...REDEEM, 'X-Harness-Allowances': 'unbound' } }), 503, 'allowances_unavailable');
    assert.equal((await row('later')).redeemed_at, null);
    assert.equal(await active(OWNER), 1);
  });

  await check('a claim D1 committed but reported as failed is undone: 503, and the reset is still there', async () => {
    await expectError(await request('/dashboard/resets/redeem', { method: 'POST', cookie: OWNER_COOKIE,
      headers: { ...REDEEM, 'X-Harness-Allowances': 'claimthrow' } }), 503, 'allowances_unavailable');
    assert.equal((await row('later')).redeemed_at, null);
    assert.equal(await active(OWNER), 1);
    assert.deepEqual(await meterState(OWNER), SPENT);
  });

  await check('when an undo cannot be confirmed, the response says the reset may be spent, never that it was kept', async () => {
    const STUCK = 'stuck@example.test';
    await grant('stuck', STUCK, '2027-03-20T07:00:00Z');
    await seedMeter(STUCK, SPENT);
    const res = await request('/dashboard/resets/redeem', { method: 'POST', cookie: jwt(STUCK),
      headers: { ...REDEEM, 'X-Harness-Allowances': 'undofail' } });
    assert.equal(res.status, 503);
    const body = await res.json();
    assert.equal(body.error, 'reset_state_unknown');
    assert.doesNotMatch(body.message, /not used|kept/);
    assert.notEqual((await row('stuck')).redeemed_at, null, 'state and message agree: the claim stands');
  });

  await check('a failed claim\'s compensation releases only its own claim, never another made the same second', async () => {
    const PAIR = 'pair@example.test';
    await grant('p1', PAIR, '2027-03-25T07:00:00Z'); await grant('p2', PAIR, '2027-03-26T07:00:00Z');
    await seedMeter(PAIR, SPENT);
    await setClock('2027-03-10T20:02:00Z');
    const first = await redeem({ cookie: jwt(PAIR) });
    assert.equal(first.status, 200, await first.clone().text()); await first.text();
    // The same second: the gap refuses this claim, then D1 reports an error.
    await expectError(await request('/dashboard/resets/redeem', { method: 'POST', cookie: jwt(PAIR),
      headers: { ...REDEEM, 'X-Harness-Allowances': 'claimthrow' } }), 503, 'allowances_unavailable');
    assert.equal((await row('p1')).redeemed_at, at('2027-03-10T20:02:00Z'), 'the first claim stands');
    assert.notEqual((await row('p1')).applied_at, null);
    assert.equal((await row('p2')).redeemed_at, null);
  });

  await check('an unconfirmed claim younger than reconciliation blocks another redemption, even past the 30-second gap', async () => {
    const WAIT = 'wait@example.test';
    await grant('w1', WAIT, '2027-03-25T07:00:00Z', { redeemed: at('2027-03-10T20:01:15Z') });
    await grant('w2', WAIT, '2027-03-26T07:00:00Z');
    await db.prepare("UPDATE quota_resets SET claim_id = 'claim-wait' WHERE id = 'w1'").run();
    await seedMeter(WAIT, SPENT);
    await expectError(await redeem({ cookie: jwt(WAIT) }), 409, 'redemption_in_progress'); // 45 s later
    assert.equal((await row('w2')).redeemed_at, null, 'the later reset is not spent while the sooner is unsettled');
  });

  await check('a reset whose reply was lost is confirmed at the meters: redeemed, not handed back', async () => {
    const LOSTREPLY = 'lostreply@example.test';
    await grant('lr', LOSTREPLY, '2027-03-25T07:00:00Z');
    await seedMeter(LOSTREPLY, SPENT);
    const res = await request('/dashboard/resets/redeem', { method: 'POST', cookie: jwt(LOSTREPLY),
      headers: { ...REDEEM, 'X-Harness-Allowances': 'lostreply' } });
    assert.equal(res.status, 200, await res.clone().text());
    assert.deepEqual([(await res.json()).meters.weekly.used], [0]);
    assert.notEqual((await row('lr')).applied_at, null, 'the reset was used, and the ledger says so');
  });

  await check('a claim interrupted before reaching the meters is released by reconciliation, and its reset can never apply later', async () => {
    const LOST = 'lost@example.test';
    await grant('lost', LOST, '2027-03-25T07:00:00Z', { redeemed: at('2027-03-10T20:00:00Z') });
    await db.prepare("UPDATE quota_resets SET claim_id = 'claim-lost' WHERE id = 'lost'").run();
    await seedMeter(LOST, SPENT);
    // Also released: the unconfirmed 'stuck' claim above, whose reset comes
    // back as its message promised. 'used', redeemed by a Worker from before
    // claim ids, was already marked applied when its owner next redeemed.
    assert.deepEqual(await (await request('/__harness-reconcile')).json(), { applied: 0, released: 2, pending: 0 });
    assert.deepEqual([(await row('lost')).redeemed_at, (await row('lost')).claim_id], [null, null], 'the reset is back');
    assert.equal((await row('stuck')).redeemed_at, null);
    assert.equal((await row('used')).applied_at, at('2027-03-09T00:00:00Z'));
    assert.deepEqual(await meterOp(LOST, { op: 'reset', now: Date.now(), receipt: 'claim-lost' }), { voided: true });
    assert.deepEqual(withoutReceipts(await meterState(LOST)), SPENT, 'a reset arriving late under the released claim changes nothing');
  });

  await check('a claim interrupted after its reset applied is marked applied by reconciliation, and a repeat applies nothing', async () => {
    const DONE = 'done@example.test';
    await grant('done', DONE, '2027-03-25T07:00:00Z', { redeemed: at('2027-03-10T20:00:00Z') });
    await db.prepare("UPDATE quota_resets SET claim_id = 'claim-done' WHERE id = 'done'").run();
    await seedMeter(DONE, SPENT);
    const applied = await meterOp(DONE, { op: 'reset', now: Date.now(), receipt: 'claim-done' }); // then the Worker stopped
    assert.equal(applied.week.usd, 0);
    assert.deepEqual(await (await request('/__harness-reconcile')).json(), { applied: 1, released: 0, pending: 0 });
    assert.deepEqual([(await row('done')).redeemed_at, (await row('done')).applied_at],
      [at('2027-03-10T20:00:00Z'), at('2027-03-10T20:00:00Z')], 'still spent, now marked applied');
    const state = await meterState(DONE);
    await seedMeter(DONE, { ...state, week: { ...state.week, usd: 1 } }); // spend since
    await meterOp(DONE, { op: 'reset', now: Date.now(), receipt: 'claim-done' });
    assert.equal((await meterState(DONE)).week.usd, 1, 'the same receipt never empties the meters twice');
  });

  await check('a claim older than its receipt can be trusted stays spent: reconciliation never hands it back unchecked', async () => {
    const OLD = 'old@example.test';
    await grant('old', OLD, '2027-03-25T07:00:00Z', { redeemed: at('2027-02-05T20:00:00Z') }); // 33 days ago
    await db.prepare("UPDATE quota_resets SET claim_id = 'claim-old' WHERE id = 'old'").run();
    await seedMeter(OLD, SPENT); // its receipt is long gone
    assert.deepEqual(await (await request('/__harness-reconcile')).json(), { applied: 1, released: 0, pending: 0 });
    assert.equal((await row('old')).applied_at, at('2027-02-05T20:00:00Z'));
  });

  await check('the dashboard card shows counts and dates, never reasons, and only to someone holding a reset', async () => {
    const page = await (await request('/dashboard', { cookie: OWNER_COOKIE })).text();
    assert.match(page, /<h2>Allowance resets<\/h2>/);
    assert.match(page, /You have 1 allowance reset\./);
    assert.match(page, /datetime="2027-04-01T07:00:00.000Z"/);
    assert.match(page, /session \$2\.00 of \$3\.00/);
    assert.ok(!page.includes('SECRET-OPERATOR-NOTE') && !page.includes('granted_by'));
    const none = await (await request('/dashboard', { cookie: jwt('other-none@example.test') })).text();
    assert.ok(!none.includes('Allowance resets'));
    const off = await (await request('/dashboard', { cookie: OWNER_COOKIE, headers: { 'X-Harness-Allowances': 'off' } })).text();
    assert.ok(!off.includes('Allowance resets'));
  });

  await check('the dashboard shows every keyed account its meters, never the retired daily limits as its limit', async () => {
    const page = await (await request('/dashboard', { cookie: OWNER_COOKIE })).text();
    assert.match(page, /<h2>Your Inference Allowance<\/h2>/);
    assert.match(page, /\$2\.00 of \$3\.00/);
    assert.match(page, /Monday 00:00 Pacific/);
    // Targets the reset card's script updates after a redemption (week reset date, an unreadable card).
    assert.match(page, /id="allowanceWeekResets"/);
    assert.match(page, /getElementById\('allowanceWeekResets'\)/);
    assert.ok(!page.includes('Sealed is limited by requests') && !page.includes('Daily Request Limit') && !page.includes('Remaining Today'));
    const unknown = await (await request('/dashboard', { cookie: OWNER_COOKIE, headers: { 'X-Harness-Allowances': 'unbound' } })).text();
    assert.match(unknown, /<p id="allowanceUnavailable">Your meters cannot be read right now\. That does not mean your allowance is used up/);
    const off = await (await request('/dashboard', { cookie: OWNER_COOKIE, headers: { 'X-Harness-Allowances': 'off' } })).text();
    assert.ok(!off.includes('Your Inference Allowance'));
  });

  await check('sub-cent meters never read as $0.00, on the page or in the update after a redemption', async () => {
    const before = await meterState(OWNER);
    await seedMeter(OWNER, { ...before, session: { ...before.session, usd: 0.00031 }, week: { ...before.week, usd: 0.00004 } });
    const page = await (await request('/dashboard', { cookie: OWNER_COOKIE })).text();
    assert.match(page, /id="allowanceSessionValue">\$0\.0003 of \$3\.00/);
    assert.match(page, /id="allowanceWeekValue">&lt;\$0\.0001 of \$5\.00/);
    assert.doesNotMatch(page, /id="reset-redeem" disabled/, 'sub-cent use is not empty: the reset stays redeemable');
    assert.match(page, /session \$0\.0003 of \$3\.00/, 'the reset card agrees');
    // The redemption script formats with the server's own function.
    const source = page.match(/const money = (.+);\n/)[1];
    const money = new Function('return ' + source)();
    assert.deepEqual([0, 0.00004, 0.00031, 0.0099, 0.00996, 0.01, 2, 4.996].map(money),
      ['$0.00', '<$0.0001', '$0.0003', '$0.0099', '$0.01', '$0.01', '$2.00', '$5.00']);
    await seedMeter(OWNER, before);
  });

  await check('two redemptions at once never use the same reset; the loser finds the meters empty and keeps its reset', async () => {
    const RACE = 'race@example.test';
    await grant('r1', RACE, '2027-03-25T07:00:00Z');
    await grant('r2', RACE, '2027-03-26T07:00:00Z');
    await seedMeter(RACE, SPENT);
    const results = await Promise.all([redeem({ cookie: jwt(RACE) }), redeem({ cookie: jwt(RACE) })]);
    assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
    const bodies = await Promise.all(results.map(r => r.json()));
    assert.ok(bodies.some(b => b.error === 'redemption_in_progress'));
    assert.deepEqual(bodies.find(b => b.redeemed).expiries, ['2027-03-26T07:00:00.000Z']);
    assert.notEqual((await row('r1')).redeemed_at, null, 'the soonest-expiring reset is the one used');
    assert.equal((await row('r2')).redeemed_at, null, 'the other is kept');
  });

  await check('a reset that expired before redemption cannot be redeemed', async () => {
    await setClock('2027-04-01T07:00:00Z'); // exactly when 'later' expires
    await seedMeter(OWNER, { ...SPENT, week: { id: '2027-03-29', usd: 4 }, session: { start: Date.parse('2027-04-01T06:00:00Z'), usd: 2 } });
    await expectError(await redeem(), 409, 'no_reset_available');
    assert.deepEqual((await usage(OWNER_KEY)).resets, { available: 0, next_expiry: null });
  });

  await check('the daily 08:17 UTC cron marks unredeemed past-expiry resets, and nothing else', async () => {
    await worker.scheduled({ cron: '17 8 * * *', scheduledTime: new Date('2027-04-02T08:17:00Z') });
    const rows = Object.fromEntries((await db.prepare('SELECT id, redeemed_at, expired_at FROM quota_resets').all()).results.map(r => [r.id, r]));
    const swept = at('2027-04-02T08:17:00Z');
    for (const id of ['later', 'lapsed', 'other']) assert.equal(rows[id].expired_at, swept, id);
    for (const id of ['sooner', 'used']) assert.equal(rows[id].expired_at, null, 'redeemed rows stay redeemed: ' + id);
    assert.equal(rows.swept.expired_at, at('2027-03-09T08:17:00Z'), 'already-marked rows keep their date');
    assert.deepEqual([rows.r1, rows.r2].map(r => r.redeemed_at === null ? r.expired_at : 'redeemed').sort(), [swept, 'redeemed']);
    assert.equal(Object.keys(rows).length, 17, 'the ledger keeps every row');
    // The hourly cron leaves resets alone.
    await worker.scheduled({ cron: '0 * * * *', scheduledTime: new Date('2027-04-02T09:00:00Z') });
  });

  await check('the sweep deletes resets of emails without an account 30 days after they expire, and only those', async () => {
    await grant('orphan-recent', 'nobody@example.test', '2027-04-01T00:00:00Z'); // never signed in
    for (const email of [OWNER, 'race@example.test'])
      assert.ok(await db.prepare('SELECT 1 FROM users WHERE email = ?').bind(email).first(), email + ' has an account');
    assert.equal(await db.prepare("SELECT 1 FROM users WHERE email IN ('other@example.test','nobody@example.test')").first(), null);
    const ids = async () => (await db.prepare('SELECT id FROM quota_resets ORDER BY id').all()).results.map(r => r.id);
    // 'other' (no account) expired 2027-03-12 00:00Z: 30 days later is 2027-04-11 00:00Z.
    await worker.scheduled({ cron: '17 8 * * *', scheduledTime: new Date('2027-04-10T08:17:00Z') });
    assert.ok((await ids()).includes('other'), 'not yet 30 days after expiry');
    await worker.scheduled({ cron: '17 8 * * *', scheduledTime: new Date('2027-04-11T08:17:00Z') });
    const left = await ids();
    assert.ok(!left.includes('other'), 'deleted 30 days after expiry');
    assert.ok(left.includes('orphan-recent'), 'marked expired, kept until its own 30 days pass');
    for (const id of ['later', 'lapsed', 'swept', 'sooner', 'used', 'r1', 'r2'])
      assert.ok(left.includes(id), 'an account keeps its ledger until retirement: ' + id);
    await worker.scheduled({ cron: '17 8 * * *', scheduledTime: new Date('2027-05-02T08:17:00Z') });
    assert.ok(!(await ids()).includes('orphan-recent'));
    assert.equal((await ids()).length, 15); // 'lost' (released, unredeemed, no account) is gone; 'wait' signed in, so it keeps its rows
  });

  if (!process.exitCode) console.log('All allowance reset checks passed; synthetic accounts and meters, no live traffic.');
} finally { await mf.dispose(); }
