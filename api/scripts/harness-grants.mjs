#!/usr/bin/env node
/** Real workerd/D1, synthetic accounts and upstreams. No live credentials. */
import assert from 'node:assert/strict';
import { createHmac, createHash, randomBytes, generateKeyPairSync } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { Script } from 'node:vm';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { image, embedded } from './decision-fixtures.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const api = 'http://localhost:8789';
const secret = 'synthetic-grant-harness-secret-not-for-deployment';
const model = 'test/open-model';
const digest = value => createHash('sha256').update(value).digest('base64url');
const jwt = email => {
  const value = [{ alg: 'HS256', typ: 'JWT' }, { email, name: 'Synthetic User', exp: Math.floor(Date.now() / 1000) + 3600 }]
    .map(x => Buffer.from(JSON.stringify(x)).toString('base64url')).join('.');
  return value + '.' + createHmac('sha256', secret).update(value).digest('base64url');
};
const ownerCookie = 'bayleaf_session=' + jwt('owner@example.test');
const bundle = await build({ absWorkingDir: root, stdin: { resolveDir: root, contents: `
  import app from './src/index.ts';
  export { PreviewConnections } from './src/index.ts';
  export default { ...app, async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/__harness-login') return new Response(null, {status: 303, headers: {Location: '/grants/manage', 'Set-Cookie': ${JSON.stringify(ownerCookie + '; HttpOnly; SameSite=Lax; Path=/')}}});
    const headers = new Headers(request.headers);
    if (headers.has('X-Harness-Origin')) { headers.set('Origin', headers.get('X-Harness-Origin')); headers.delete('X-Harness-Origin'); }
    const disabled = headers.get('X-Harness-Disabled'); headers.delete('X-Harness-Disabled');
    const backends = headers.get('X-Harness-Backends'); headers.delete('X-Harness-Backends');
    const advance = Number(headers.get('X-Harness-Advance') || 0); headers.delete('X-Harness-Advance');
    const realNow = Date.now;
    if (advance) Date.now = () => realNow() + advance * 1000;
    const effectiveEnv = { ...env, ...(disabled ? {GRANTS_ENABLED: 'false'} : {}),
      ...(backends ? {BEDROCK_ENABLED: 'true', VERTEX_ENABLED: 'true'} : {}) };
    try { return await app.fetch(new Request(request, {headers}), effectiveEnv, ctx); }
    finally { Date.now = realNow; }
  }};
` }, bundle: true, write: false, format: 'esm', platform: 'browser', target: 'es2022', external: ['cloudflare:workers'], loader: { '.py': 'text', '.md': 'text' } });
let upstreamCalls = 0, decisionAuthMode = '', standardDenial = '', keyProvisionCalls = 0, userinfoIdp = 'urn:test:home-idp';
const bindings = { GRANTS_ENABLED: 'true', GRANTS_MAX_SECONDS: '3600', OIDC_CLIENT_SECRET: secret,
  OPENROUTER_PROVISIONING_KEY: 'synthetic-management-key',
  KEY_NAME_TEMPLATE: 'Synthetic {email}',
  BEDROCK_BEARER_TOKEN: 'synthetic-bedrock-key', GCP_PROJECT_ID: 'synthetic-project',
  GCP_SERVICE_ACCOUNT_EMAIL: 'synthetic@example.test',
  GCP_SERVICE_ACCOUNT_PRIVATE_KEY: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }),
  ALLOWED_EMAIL_DOMAIN: 'example.test', RECOMMENDED_MODEL: model, CAMPUS_IP_RANGES: '192.0.2.0/24',
  CAMPUS_POOL_KEY: 'synthetic-campus-key',
  CAMPUS_RPD_LIMIT: '100', SEALED_ENABLED: 'true', SEALED_RPD_LIMIT: '500',
  OIDC_ISSUER: 'https://identity.example.test', OIDC_CLIENT_ID: 'synthetic-client', OIDC_SCOPES: 'openid email', OIDC_REQUIRED_IDP: 'urn:test:home-idp',
  OIDC_LOGIN_BUTTON_TEXT: 'Synthetic login', SPENDING_LIMIT_DOLLARS: '1', SPENDING_LIMIT_RESET: 'daily',
  OPENCODE_CURATED_MODELS: '', SEALED_CURATED_MODELS: '', SEALED_RECOMMENDED_MODEL: '',
};
const decisionRequests = [];
const mf = new Miniflare(convertV4MiniflareOptions({ port: process.argv.includes('--serve') ? 8789 : 0, workers: [{ name: 'grants-harness',
  modules: true, script: bundle.outputFiles[0].text, compatibilityDate: '2025-01-31', compatibilityFlags: ['nodejs_compat'],
  bindings, d1Databases: ['DB'], kvNamespaces: ['MODEL_STATUS', 'CAMPUS_RPD'],
  durableObjects: { PREVIEW_CONNECTIONS: { className: 'PreviewConnections', useSQLite: true } },
  outboundService: async req => {
    const url = new URL(req.url);
    if (url.hostname === 'identity.example.test') {
      if (url.pathname.endsWith('/.well-known/openid-configuration')) return Response.json({ authorization_endpoint: 'https://identity.example.test/authorize', token_endpoint: 'https://identity.example.test/token', userinfo_endpoint: 'https://identity.example.test/userinfo' });
      if (url.pathname === '/token') return Response.json({ access_token: 'synthetic-oidc-token' });
      if (url.pathname === '/userinfo') return Response.json({ email: 'owner@example.test', name: 'Synthetic User', idp: userinfoIdp });
    }
    if (url.hostname === 'openrouter.ai' && url.pathname.endsWith('/models')) return Response.json({ data: [
      { id: model, name: 'Synthetic model', hugging_face_id: 'test/open-model', architecture: { output_modalities: ['text'] }, pricing: { prompt: '0', completion: '0' } },
      { id: 'test/uncurated-open', name: 'Uncurated model', hugging_face_id: 'test/uncurated-open', architecture: { output_modalities: ['text'] }, pricing: { prompt: '0', completion: '0' } },
      { id: 'test/closed', name: 'Closed', hugging_face_id: '' },
       { id: 'test/decision', name: 'Decision', hugging_face_id: 'test/decision', architecture: { output_modalities: ['decisions'] } },
       { id: 'cloudflare/clef-flash', name: 'Clef Flash', hugging_face_id: 'Cloudflare/clef-flash',
         architecture: { output_modalities: ['decisions'], input_modalities: ['text', 'image'] } },
      ...(url.searchParams.get('zdr') === 'true' ? [] : [{ id: 'test/non-zdr', hugging_face_id: 'test/non-zdr', architecture: { output_modalities: ['text'] } }]),
      { id: 'test/no-operation', hugging_face_id: 'test/no-operation', architecture: { output_modalities: [] } },
    ] });
    if (url.hostname === 'openrouter.ai' && url.pathname === '/api/v1/endpoints/zdr') return Response.json({ data: [
      { model_id: 'cloudflare/clef-flash', provider_name: 'Cloudflare', tag: 'cloudflare', status: 0, safety_retention: false },
    ] });
    if (url.hostname === 'huggingface.co') return new Response('weights');
    if (url.hostname === 'api.tavily.com') return Response.json(url.pathname === '/search'
      ? { results: [{ title: 'Synthetic', url: 'https://example.test/', content: 'Synthetic result.' }], answer: 'Synthetic.' }
      : { results: [{ url: 'https://example.test/', raw_content: 'Synthetic page.' }], failed_results: [] });
    if (url.hostname === 'openrouter.ai' && url.pathname.endsWith('/auth/key'))
      return Response.json({ data: { limit: 1, limit_remaining: 1, usage: 0, usage_daily: 0, limit_reset: 'daily' } });
    if (url.hostname === 'openrouter.ai' && url.pathname.endsWith('/keys/synthetic-key-hash')) return decisionAuthMode === 'heal'
      ? Response.json({ error: { code: 404, message: 'API key not found' } }, { status: 404 }) : Response.json({ data: {
      hash: 'synthetic-key-hash', disabled: false, limit: 5, limit_remaining: 5, usage: 0,
      usage_daily: 0, usage_weekly: 0, usage_monthly: 0, limit_reset: 'daily', created_at: new Date().toISOString(),
    } });
    if (url.hostname === 'bedrock-mantle.us-west-2.api.aws') {
      assert.equal(req.headers.get('Authorization'), 'Bearer synthetic-bedrock-key');
      if (url.pathname.endsWith('/models')) return Response.json({ data: [
        { id: 'test-model', name: 'Synthetic Bedrock', data_retention: { allowed_modes: ['none'] } },
        { id: 'retaining-model', data_retention: { allowed_modes: ['default'] } },
      ] });
      assert.equal((await req.json()).model, 'test-model'); upstreamCalls++;
      return Response.json({ choices: [{ message: { content: 'Synthetic Bedrock inference.' } }] });
    }
    if (url.hostname === 'oauth2.googleapis.com') return Response.json({ access_token: 'synthetic-gcp-access', expires_in: 3600 });
    if (url.hostname === 'aiplatform.googleapis.com') {
      assert.equal(req.headers.get('Authorization'), 'Bearer synthetic-gcp-access');
      assert.equal((await req.json()).model, 'google/gemini-2.5-flash'); upstreamCalls++;
      return Response.json({ choices: [{ message: { content: 'Synthetic Vertex inference.' } }] });
    }
    assert.equal(url.hostname, 'openrouter.ai');
    if (url.pathname === '/api/v1/keys' && req.method === 'POST' && ['heal', 'catchall'].includes(decisionAuthMode)) {
      // Like OpenRouter, reject a valid inference key on a management-only path.
      if (req.headers.get('Authorization') !== 'Bearer synthetic-management-key')
        return Response.json({ error: { code: 401, message: 'Invalid API key' } }, { status: 401 });
      keyProvisionCalls++;
      assert.equal(req.headers.get('Authorization'), 'Bearer synthetic-management-key');
      const body = await req.json(); assert.equal(body.limit, 1); assert.equal(body.limit_reset, 'daily');
      return Response.json({ data: { hash: 'synthetic-healed-hash', name: body.name }, key: 'synthetic-healed-provider-key' });
    }
    if (url.pathname === '/api/alpha/decisions') {
      const authorization = req.headers.get('Authorization');
      if (['heal', 'live401'].includes(decisionAuthMode) && authorization === 'Bearer synthetic-existing-provider-key')
        return Response.json({ error: { code: 401, message: 'Invalid synthetic provider key' } }, { status: 401 });
      assert.equal(authorization, decisionAuthMode === 'heal' ? 'Bearer synthetic-healed-provider-key' : 'Bearer synthetic-existing-provider-key');
      if (decisionAuthMode === 'budget') return Response.json({ error: { code: 403, message: 'Key limit exceeded (daily limit). Manage it using OpenRouter.' } }, { status: 403 });
      const body = await req.json(); assert.ok(['test/decision', 'cloudflare/clef-flash'].includes(body.model));
      if (body.model === 'cloudflare/clef-flash') {
        assert.deepEqual(body.provider.only, ['cloudflare']); assert.equal(body.provider.allow_fallbacks, false);
        assert.equal(body.state[1].type, 'image_url');
      }
      decisionRequests.push(body);
      assert.equal(body.provider.zdr, true); assert.equal(body.provider.data_collection, 'deny');
      upstreamCalls++;
      return Response.json({ model: body.model, answers: { yes: { type: 'noul', noul: .9 } },
        usage: { input_tokens: 100, output_tokens: 0, cost: .0000042 } });
    }
    assert.ok(url.pathname.endsWith('/chat/completions') || url.pathname.endsWith('/responses'), 'No provider-key provisioning or other upstream operation');
    assert.equal(req.headers.get('Authorization'), 'Bearer synthetic-existing-provider-key');
    const body = await req.json(); assert.ok([model, 'test/uncurated-open'].includes(body.model));
    assert.equal(body.provider?.zdr, true); assert.equal(body.provider?.data_collection, 'deny');
    assert.notEqual(body.user, 'spoof@example.test');
    if (standardDenial) return Response.json({ error: { code: 403, message: standardDenial } }, { status: 403 });
    upstreamCalls++;
    return body.stream ? new Response('data: {"choices":[]}\n\ndata: [DONE]\n\n', { headers: { 'Content-Type': 'text/event-stream' } })
      : Response.json({ choices: [{ message: { content: 'Synthetic inference succeeded.' } }], model: body.model });
  },
}] }));
const db = await mf.getD1Database('DB');
async function request(path, { key, cookie, json, origin, ...init } = {}) {
  const headers = new Headers(init.headers);
  if (key) headers.set('Authorization', 'Bearer ' + key);
  if (cookie) headers.set('Cookie', cookie);
  if (origin) headers.set('X-Harness-Origin', origin);
  if (json) { headers.set('Content-Type', 'application/json'); init.body = JSON.stringify(json); init.method ??= 'POST'; }
  return (await mf.getWorker()).fetch(new URL(path, api).href, { ...init, headers, redirect: 'manual' });
}
async function check(label, run) { await run(); console.log('PASS ' + label); }
async function expect(response, status, code) {
  assert.equal(response.status, status, await response.clone().text());
  const value = await response.json();
  if (code) assert.equal(value.error?.code, code);
  return value;
}
// Owners are needed before 0020 (backfill fixture) and after all migrations; idempotent.
const addOwners = () => db.batch([['owner@example.test', 'sk-bayleaf-owner'], ['other@example.test', 'sk-bayleaf-other']].map(([email, token]) =>
  db.prepare('INSERT OR IGNORE INTO user_keys(email, bayleaf_token, or_key_secret, or_key_hash) VALUES (?, ?, ?, ?)').bind(email, token, 'synthetic-existing-provider-key', 'synthetic-key-hash')));
const INFERENCE = ['inference.chat', 'inference.responses', 'inference.decisions'];
async function mint(lifetime = 3600, scopes) {
  return expect(await request('/grants', { key: 'sk-bayleaf-owner', json: { model, scopes, expires_in: lifetime } }), 200);
}
async function client(redirect_uri = 'http://127.0.0.1:5173/') {
  return expect(await request('/grants/clients', { json: { client_name: '<script>untrusted app</script>', redirect_uri } }), 200);
}
async function start(redirect_uri = 'http://127.0.0.1:5173/', selectedModel = model, headers = {}, scopes) {
  const { client_id } = await client(redirect_uri);
  const verifier = randomBytes(32).toString('base64url');
  const query = new URLSearchParams({ client_id, response_type: 'code', ...(Array.isArray(selectedModel) ? { models: JSON.stringify(selectedModel) } : selectedModel ? { model: selectedModel } : {}), ...(scopes ? { scopes: JSON.stringify(scopes) } : {}), expires_in: '3600', state: 'synthetic-random-state', code_challenge: digest(verifier), code_challenge_method: 'S256' });
  const res = await request('/grants/authorize?' + query, { headers });
  assert.equal(res.status, 303);
  const flowCookie = res.headers.getSetCookie().find(c => c.startsWith('bl_grant_flow=')).split(';')[0];
  const path = res.headers.get('Location');
  const cookie = ownerCookie + '; ' + flowCookie;
  const page = await request(path, { cookie, headers }); assert.equal(page.status, 200);
  const html = await page.text();
  assert.ok(html.includes('&lt;script&gt;untrusted app&lt;/script&gt;'));
  const approval = html.match(/name="approval" value="([^"]+)"/)[1];
  const id = new URL(path, api).searchParams.get('request');
  return { client_id, verifier, redirect_uri, cookie, flowCookie, path, id, approval, headers };
}
async function approve(flow, decision = 'approve', override = {}) {
  return request('/grants/authorize', { cookie: flow.cookie, origin: api, method: 'POST', headers: flow.headers,
    body: new URLSearchParams({ request: flow.id, approval: flow.approval, decision }), ...override });
}
async function code(flow) {
  const res = await approve(flow); assert.equal(res.status, 303, await res.clone().text());
  const url = new URL(res.headers.get('Location')); assert.equal(url.searchParams.get('state'), 'synthetic-random-state');
  return url.searchParams.get('code');
}
const exchange = (flow, code, overrides = {}) => request('/grants/token', { headers: flow.headers, json: {
  grant_type: 'authorization_code', code, client_id: flow.client_id, redirect_uri: flow.redirect_uri, code_verifier: flow.verifier, ...overrides,
} });
const infer = (key, extra = {}, path = '/v1/chat/completions', headers = {}) => request(path, {
  key, headers, json: { model, messages: [{ role: 'user', content: 'synthetic only' }], ...extra },
});

try {
  for (const file of (await readdir(root + 'migrations')).filter(f => f.endsWith('.sql')).sort()) {
    const sql = (await readFile(root + 'migrations/' + file, 'utf8')).replace(/^\s*--.*$/gm, '');
    const statements = file === '0009_preview_origin_invalidation.sql' ? sql.split(/;\s*(?=CREATE|$)/) : sql.split(';');
    const prepared = statements.map(s => s.trim()).filter(Boolean);
    if (file === '0016_grant_models.sql') {
      await check('model-set migration refuses either nonempty table and preserves old data atomically', async () => {
        await db.prepare('INSERT INTO user_keys(email,bayleaf_token) VALUES (?,?)').bind('migration@example.test', 'sk-bayleaf-migration-test').run();
        const oldGrant = db.prepare(`INSERT INTO inference_grants(id,owner_email,owner_token_hash,model,expires_at,created_at)
          VALUES ('migration-grant','migration@example.test','synthetic','test/old',0,0)`);
        const oldTransaction = db.prepare(`INSERT INTO grant_transactions(id,browser_hash,client_id,client_name,redirect_uri,model,lifetime,challenge,state,expires_at)
          VALUES ('migration-transaction','synthetic','synthetic','synthetic','https://example.test/','test/old',60,'synthetic','synthetic',0)`);
        for (const [table, insert] of [['inference_grants', oldGrant], ['grant_transactions', oldTransaction]]) {
          await insert.run();
          const before = (await db.prepare(`SELECT * FROM ${table}`).all()).results;
          await assert.rejects(db.batch(prepared.map(sql => db.prepare(sql))), /CHECK constraint failed/);
          assert.deepEqual((await db.prepare(`SELECT * FROM ${table}`).all()).results, before);
          assert.equal((await db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name='grant_models_empty_assertion'").first()).n, 0, 'Failed assertion table creation rolls back');
          for (const original of ['inference_grants', 'grant_transactions'])
            assert.ok((await db.prepare(`PRAGMA table_info(${original})`).all()).results.some(c => c.name === 'model'), 'Failed migration preserves both old tables');
          await db.prepare(`DELETE FROM ${table}`).run(); // Remove only this synthetic migration fixture.
        }
        await db.prepare("DELETE FROM user_keys WHERE email='migration@example.test'").run();
        await db.batch(prepared.map(sql => db.prepare(sql)));
        for (const table of ['inference_grants', 'grant_transactions']) {
          const columns = (await db.prepare(`PRAGMA table_info(${table})`).all()).results;
          assert.ok(!columns.some(c => c.name === 'model'));
          assert.equal(columns.find(c => c.name === 'models_json').notnull, 1);
        }
        assert.ok((await db.prepare('PRAGMA foreign_key_list(inference_grants)').all()).results.some(fk => fk.table === 'user_keys' && fk.from === 'owner_email'));
        const indexes = (await db.prepare("SELECT name FROM sqlite_master WHERE type='index'").all()).results.map(i => i.name);
        for (const name of ['inference_grants_owner', 'inference_grants_expiry', 'inference_grants_owner_name', 'grant_transactions_expiry']) assert.ok(indexes.includes(name));
      });
    } else if (file === '0020_grant_scopes.sql') {
      await check('scope migration backfills existing grants and pending authorizations with their implicit inference authority', async () => {
        await addOwners();
        const id = 'backfill-grant', name = 'calm-otter-back', exp = Math.floor(Date.now() / 1000) + 3600;
        const models = JSON.stringify(['openrouter:' + model, 'openrouter:test/decision']);
        await db.prepare(`INSERT INTO inference_grants(id,name,owner_email,owner_token_hash,models_json,expires_at,created_at)
          VALUES (?,?,?,?,?,?,?)`).bind(id, name, 'owner@example.test', digest('sk-bayleaf-owner'), models, exp, exp - 3600).run();
        await db.prepare(`INSERT INTO grant_transactions(id,browser_hash,client_id,client_name,redirect_uri,models_json,lifetime,challenge,state,expires_at)
          VALUES ('backfill-transaction','synthetic','synthetic','synthetic','https://example.test/',?,60,'synthetic','synthetic',?)`).bind(models, exp).run();
        for (const statement of prepared) await db.prepare(statement).run();
        for (const table of ['inference_grants', 'grant_transactions'])
          for (const row of (await db.prepare(`SELECT scopes_json FROM ${table}`).all()).results) assert.deepEqual(JSON.parse(row.scopes_json), INFERENCE);
        const data = Buffer.from(JSON.stringify({ id, name, exp })).toString('base64url');
        const key = 'sk-bayleaf-grant-' + name + '.' + data + '.' + createHmac('sha256', secret).update('bayleaf-grants:v1:access:' + data).digest('base64url');
        await expect(await infer(key), 200);
        await expect(await infer(key, { input: 'synthetic' }, '/v1/responses'), 200);
        await expect(await request('/v1/decisions', { key, json: { model: 'openrouter:test/decision', state: 's', questions: { yes: { type: 'noul', instructions: 'Yes?' } } } }), 200);
        await db.prepare("DELETE FROM grant_transactions WHERE id='backfill-transaction'").run();
        await db.prepare('DELETE FROM inference_grants WHERE id=?').bind(id).run();
      });
    } else for (const statement of prepared) await db.prepare(statement).run();
  }
  await addOwners();

  let direct;
  await check('direct issuance shares owner credential and supports both inference endpoints and streaming', async () => {
    direct = await mint(3600, INFERENCE); assert.equal(direct.key, direct.access_token); assert.equal(direct.model, 'openrouter:' + model);
    assert.match(direct.name, /^[a-z]+-[a-z]+-[0-9a-z]{4}$/);
    assert.ok(direct.key.startsWith('sk-bayleaf-grant-' + direct.name + '.'));
    assert.equal(direct.base_url, api + '/v1');
    assert.ok(direct.expires_at > Date.now() / 1000);
    await expect(await infer(direct.key), 200);
    await expect(await infer(direct.key, { input: 'synthetic only' }, '/v1/responses'), 200);
    // Callers cannot loosen retention; the upstream mock asserts zdr:true on every forward.
    await expect(await infer(direct.key, { provider: { zdr: false, data_collection: 'allow' }, user: 'spoof@example.test' }), 200);
    await expect(await infer(direct.key, { input: 'synthetic only', provider: { zdr: false } }, '/v1/responses'), 200);
    // OpenRouter server-side tools would leave the ZDR provider set: refused for every caller.
    const beforeTools = upstreamCalls;
    for (const [extra, path] of [[{ web_search_options: {} }, '/v1/chat/completions'],
      [{ input: 'synthetic', tools: [{ type: 'web_search_preview' }] }, '/v1/responses'],
      [{ tools: [{ type: 'openrouter:web_search' }] }, '/v1/chat/completions']])
      await expect(await infer('sk-bayleaf-owner', extra, path), 400);
    assert.equal(upstreamCalls, beforeTools);
    const stream = await infer(direct.key, { stream: true }); assert.equal(stream.status, 200); assert.match(await stream.text(), /DONE/);
  });
  await check('scope gate denies all other surfaces even with an owner cookie or campus address', async () => {
    for (const [method, path] of [['GET', '/v1/models'], ['GET', '/v1/auth/key'], ['POST', '/grants'], ['DELETE', '/key'], ['POST', '/sandbox/exec'], ['POST', '/web/search'], ['POST', '/sealed/v1/chat/completions'], ['GET', '/docs/gws-oauth-client.json'], ['GET', '/grants'], ['POST', '/v1/completions'], ['POST', '/api/v1/chat/completions'],
      // Declared scopes attach to a method and an exact route, not a path prefix.
      ['GET', '/v1/chat/completions'], ['POST', '/v1/chat/completions/'], ['POST', '/v1/decisions/x'],
      ['GET', '/whoami'], ['GET', '/usage'], ['GET', '/inboxes'], ['PUT', '/sandbox/files/home/daytona/bayleaf-apps/x/a']])
      await expect(await request(path, { key: direct.key, cookie: ownerCookie, method, headers: { 'CF-Connecting-IP': '192.0.2.1' } }), 403, 'insufficient_scope');
    await expect(await infer(direct.key, { model: 'other/model' }), 403, 'insufficient_scope');
    for (const extra of [{ models: [model] }, { route: 'fallback' }, { plugins: [] }]) await expect(await infer(direct.key, extra), 403, 'insufficient_scope');
  });
  await check('multi-model issuance stores canonical sets and authorizes each member without widening routing', async () => {
    const models = ['openrouter:' + model, 'openrouter:test/uncurated-open'];
    const issued = await expect(await request('/grants', { key: 'sk-bayleaf-owner', json: { models, scopes: INFERENCE, expires_in: 600 } }), 200);
    assert.deepEqual(issued.models, models); assert.equal(issued.model, models[0]);
    const stored = await db.prepare('SELECT models_json FROM inference_grants WHERE id=?').bind(issued.grant_id).first();
    assert.deepEqual(JSON.parse(stored.models_json), models);
    await assert.rejects(db.prepare('UPDATE inference_grants SET models_json=NULL WHERE id=?').bind(issued.grant_id).run(), /NOT NULL constraint failed/);
    for (const selected of models) await expect(await infer(issued.key, { model: selected }), 200);
    const decision = { model: models[0], state: 'Synthetic state', questions: { yes: { type: 'noul', instructions: 'Is this synthetic?' } } };
    // These fixtures do not advertise decision support: reaching the operation
    // check proves the global token gate admits Decisions without widening scope.
    await expect(await request('/v1/decisions', { key: issued.key, json: decision }), 400);
    await expect(await request('/v1/decisions', { key: issued.key, json: { ...decision, model: 'openrouter:test/closed' } }), 403, 'insufficient_scope');
    await expect(await infer(issued.key, { model: 'openrouter:test/closed' }), 403, 'insufficient_scope');
    for (const extra of [{ models }, { route: 'fallback' }, { plugins: [] }]) await expect(await infer(issued.key, extra), 403, 'insufficient_scope');
    const list = await expect(await request('/grants', { key: 'sk-bayleaf-owner' }), 200);
    const listed = list.grants.find(g => g.id === issued.grant_id);
    assert.deepEqual(listed.models, models); assert.equal(listed.model, models[0]); assert.ok(!('models_json' in listed));
    const duplicate = await expect(await request('/grants', { key: 'sk-bayleaf-owner', json: { models: [models[0], models[0]], expires_in: 60 } }), 200);
    assert.deepEqual(duplicate.models, [models[0]]);
    const boundary = await expect(await request('/grants', { key: 'sk-bayleaf-owner', json: { models: Array(16).fill(models[0]), expires_in: 60 } }), 200);
    assert.deepEqual(boundary.models, [models[0]]);
    for (const fields of [{}, { model, models }, { models: [] }, { models: Array(17).fill(models[0]) }, { models: [123] }])
      await expect(await request('/grants', { key: 'sk-bayleaf-owner', json: { ...fields, expires_in: 60 } }), 400, 'invalid_request');
    for (const selected of [[model], [models[0], 'openrouter:test/closed'], ['choice:openrouter:' + model], [models[0], 'bedrock:test-model']])
      await expect(await request('/grants', { key: 'sk-bayleaf-owner', json: { models: selected, expires_in: 60 } }), 403, 'model_not_allowed');
    // Corrupt model-set metadata never grants inference authority.
    await db.prepare('UPDATE inference_grants SET models_json=? WHERE id=?').bind('invalid-json', issued.grant_id).run();
    await expect(await infer(issued.key), 403, 'insufficient_scope');
  });

  await check('one token covers text and decisions using the same owner credential, without wrong-slot authority', async () => {
    const token = await expect(await request('/grants', { key: 'sk-bayleaf-owner', json: {
      models: ['openrouter:' + model, 'openrouter:test/decision'], scopes: INFERENCE, expires_in: 3600,
    } }), 200);
    const input = { model: 'openrouter:test/decision', state: { message: 'Synthetic' },
      questions: { yes: { type: 'noul', instructions: 'Yes?' } } };
    await expect(await request('/v1/decisions', { key: token.key, json: input }), 200);
    assert.deepEqual(decisionRequests.at(-1).state, { message: 'Synthetic' });
    assert.deepEqual(decisionRequests.at(-1).questions, { yes: { type: 'noul', instructions: 'Yes?' } });
    await expect(await infer(token.key), 200);
    await expect(await request('/v1/decisions', { key: token.key, json: { ...input, model } }), 400);
    await expect(await infer(token.key, { model: 'test/decision' }), 400);
    const singleton = await mint();
    await expect(await request('/v1/decisions', { key: singleton.key, json: input }), 403, 'insufficient_scope');
    await expect(await request('/v1/decisions', { key: token.key, json: { ...input,
      provider: { zdr: false, data_collection: 'allow' } } }), 200);
  });
  await check('scoped app tokens use validated media without widening model or provider authority', async () => {
    const token = await expect(await request('/grants', { key: 'sk-bayleaf-owner', json: {
      models: ['openrouter:cloudflare/clef-flash'], scopes: ['inference.decisions'], expires_in: 60,
    } }), 200);
    const input = { model: 'cloudflare/clef-flash', state: 'Synthetic', images: [embedded('image/png', await image('red'))],
      questions: { yes: { type: 'noul', instructions: 'Is it red?' } } };
    await expect(await request('/v1/decisions', { key: token.key, json: input }), 200);
    const before = upstreamCalls;
    await expect(await request('/v1/decisions', { key: token.key, json: { ...input, model: 'cloudflare/clef' } }), 403, 'insufficient_scope');
    await expect(await request('/v1/decisions', { key: token.key, json: { ...input, provider: { only: ['deepinfra'] } } }), 400);
    const chatOnly = await expect(await request('/grants', { key: 'sk-bayleaf-owner', json: {
      models: ['openrouter:cloudflare/clef-flash'], scopes: ['inference.chat'], expires_in: 60,
    } }), 200);
    await expect(await request('/v1/decisions', { key: chatOnly.key, json: input }), 403, 'insufficient_scope');
    assert.equal(upstreamCalls, before);
  });
  await check('grant issuance denies published weights without ZDR or a usable standard operation', async () => {
    for (const model of ['openrouter:test/non-zdr', 'openrouter:test/no-operation'])
      await expect(await request('/grants', { key: 'sk-bayleaf-owner', json: { models: [model], expires_in: 60 } }), 403, 'model_not_allowed');
  });
  await check('scope validation is exact and legacy requests carry the three inference scopes', async () => {
    const grant = json => request('/grants', { key: 'sk-bayleaf-owner', json: { expires_in: 60, ...json } });
    for (const scopes of [['web.crawl'], ['web.search', 'web.crawl']]) await expect(await grant({ scopes }), 400, 'invalid_scope');
    // Shape errors stop at schema validation, before scope vocabulary checks.
    for (const scopes of [[], 'web.search', ['web.search', 7]]) await expect(await grant({ scopes }), 400);
    await expect(await grant({ scopes: ['web.search', 'usage.read'], models: ['openrouter:' + model] }), 400, 'invalid_request');
    await expect(await grant({ scopes: ['web.search'], model }), 400, 'invalid_request');
    await expect(await grant({ scopes: ['inference.chat'] }), 400, 'invalid_request');
    await expect(await grant({ scopes: ['inference.chat'], models: ['openrouter:test/closed'] }), 403, 'model_not_allowed');
    // Omitted scopes mean chat only; Responses and Decisions must be requested.
    const narrow = await mint(60);
    assert.deepEqual(narrow.scopes, ['inference.chat']);
    await expect(await infer(narrow.key), 200);
    await expect(await infer(narrow.key, { input: 'synthetic' }, '/v1/responses'), 403, 'insufficient_scope');
    await expect(await request('/v1/decisions', { key: narrow.key, json: { model, state: 's', questions: { yes: { type: 'noul', instructions: 'Yes?' } } } }), 403, 'insufficient_scope');
  });
  await check('each route admits only its declared scope; NULL or malformed scopes fail closed', async () => {
    const scoped = async (scopes, models) => expect(await request('/grants', { key: 'sk-bayleaf-owner', json: { scopes, models, expires_in: 600 } }), 200);
    const decision = { model, state: 's', questions: { yes: { type: 'noul', instructions: 'Yes?' } } };
    const web = await scoped(['web.search']);
    assert.deepEqual(web.scopes, ['web.search']); assert.deepEqual(web.models, []); assert.ok(!('model' in web));
    assert.equal((await expect(await request('/web/search', { key: web.key, json: { query: 'synthetic' } }), 200)).results.length, 1);
    await expect(await request('/web/fetch', { key: web.key, json: { url: 'https://example.test/' } }), 403, 'insufficient_scope');
    await expect(await infer(web.key), 403, 'insufficient_scope');
    await expect(await request('/v1/decisions', { key: web.key, json: decision }), 403, 'insufficient_scope');
    for (const path of ['/whoami', '/usage']) await expect(await request(path, { key: web.key }), 403, 'insufficient_scope');
    const identity = await scoped(['identity.read']);
    assert.deepEqual(await expect(await request('/whoami', { key: identity.key }), 200), { credential: 'grant', email: 'owner@example.test' });
    await expect(await request('/usage', { key: identity.key }), 403, 'insufficient_scope');
    await expect(await request('/usage', { key: (await scoped(['usage.read'])).key }), 200);
    const mixed = await scoped(['web.search', 'inference.chat'], ['openrouter:' + model]);
    assert.deepEqual(mixed.scopes, ['inference.chat', 'web.search']); assert.equal(mixed.model, 'openrouter:' + model);
    await expect(await infer(mixed.key), 200);
    await expect(await infer(mixed.key, { input: 'synthetic' }, '/v1/responses'), 403, 'insufficient_scope');
    await expect(await request('/v1/decisions', { key: mixed.key, json: decision }), 403, 'insufficient_scope');
    // Migration 0020 backfills old rows; any NULL afterwards is fail-closed.
    const legacy = await mint(3600, INFERENCE);
    await expect(await infer(legacy.key), 200);
    await db.prepare('UPDATE inference_grants SET scopes_json=NULL WHERE id=?').bind(legacy.grant_id).run();
    await expect(await infer(legacy.key), 403, 'insufficient_scope');
    await expect(await infer(legacy.key, { input: 'synthetic' }, '/v1/responses'), 403, 'insufficient_scope');
    const listed = (await expect(await request('/grants', { key: 'sk-bayleaf-owner' }), 200)).grants;
    assert.deepEqual(listed.find(g => g.id === legacy.grant_id).scopes, []);
    assert.deepEqual(listed.find(g => g.id === mixed.grant_id).scopes, ['inference.chat', 'web.search']);
    const listedWeb = listed.find(g => g.id === web.grant_id);
    assert.deepEqual(listedWeb.scopes, ['web.search']); assert.deepEqual(listedWeb.models, []); assert.ok(!('model' in listedWeb));
    for (const malformed of ['"oops"', '["nope"]', '[]', 'not json']) {
      await db.prepare('UPDATE inference_grants SET scopes_json=? WHERE id=?').bind(malformed, legacy.grant_id).run();
      await expect(await infer(legacy.key), 403, 'insufficient_scope');
    }
  });
  await check('visitor consent names each scope, discloses identity, and lists models only for inference', async () => {
    const flow = await start('http://localhost:5173/', ['openrouter:' + model], {}, ['identity.read', 'inference.chat']);
    const html = await (await request(flow.path, { cookie: flow.cookie })).text();
    assert.ok(html.includes('Learn your BayLeaf account email address') && html.includes('Authorized models'));
    assert.match(html, /will learn that you are <strong>owner@example\.test<\/strong>/);
    assert.ok(!html.includes('inference.responses'));
    const issued = await expect(await exchange(flow, await code(flow)), 200);
    assert.deepEqual(issued.scopes, ['inference.chat', 'identity.read']);
    assert.equal((await expect(await request('/whoami', { key: issued.key }), 200)).email, 'owner@example.test');
    await expect(await infer(issued.key), 200);
    await expect(await request('/usage', { key: issued.key }), 403, 'insufficient_scope');
    const usage = await start('http://localhost:5173/', null, {}, ['usage.read']);
    const usageHtml = await (await request(usage.path, { cookie: usage.cookie })).text();
    assert.ok(usageHtml.includes('See your remaining inference allowances'));
    assert.ok(!usageHtml.includes('Authorized models') && !usageHtml.includes('will learn that you are'));
    const usageToken = await expect(await exchange(usage, await code(usage)), 200);
    assert.deepEqual(usageToken.scopes, ['usage.read']); assert.deepEqual(usageToken.models, []);
    await expect(await request('/usage', { key: usageToken.key }), 200);
  });
  await check('api:offcampus-reason-and-way-in: an off-campus API request explains how to get in', async () => {
    for (const path of ['/v1/chat/completions', '/v1/responses', '/sealed/v1/chat/completions']) {
      const denied = await infer(undefined, { input: 'Synthetic' }, path, { 'CF-Connecting-IP': '203.0.113.1' });
      const { error } = await expect(denied, 401);
      assert.match(error.message, /Campus Pass.*UCSC campus network/i);
      assert.match(error.message, /sign in.*https:\/\/api\.bayleaf\.dev\/.*free API key/i);
    }
  });
  await check('journey:allowance-visible: Campus Pass and Sealed explain their separate daily allowances', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const campus = await mf.getKVNamespace('CAMPUS_RPD');
    await campus.put(`campus-rpd:192.0.2.90:${today}`, JSON.stringify({ count: 100 }));
    const campusIP = { 'CF-Connecting-IP': '192.0.2.90' };
    const sealedHeaders = { 'Ehbp-Encapsulated-Key': '0'.repeat(64), 'X-Tinfoil-Enclave-Url': 'https://synthetic.tinfoil.sh' };
    const standard = await infer(undefined, {}, '/v1/chat/completions', campusIP);
    const sealed = await request('/sealed/v1/chat/completions', { method: 'POST', body: 'synthetic-ciphertext', headers: { ...campusIP, ...sealedHeaders } });
    for (const response of [standard, sealed]) {
      const { error } = await expect(response, 429);
      assert.match(error.message, /Campus Pass.*shared on this network address.*Resets at \d{4}-\d{2}-\d{2}T00:00.*web tools still work.*free API key/i);
    }
    await db.prepare('UPDATE user_keys SET sealed_rpd_date=?, sealed_rpd_count=500 WHERE email=?').bind(today, 'owner@example.test').run();
    const keyed = await request('/sealed/v1/chat/completions', { key: 'sk-bayleaf-owner', method: 'POST', body: 'synthetic-ciphertext', headers: sealedHeaders });
    const { error } = await expect(keyed, 429);
    assert.match(error.message, /your API account.*Sealed.*midnight UTC.*Standard.*web tools/i);
  });
  await check('api:exhaustion-explained: Standard names whose allowance ran out, reset and remaining access', async () => {
    const token = await mint(3600, INFERENCE);
    try {
      standardDenial = 'Key limit exceeded (daily limit). Manage it using OpenRouter.';
      for (const [key, owner] of [['sk-bayleaf-owner', /your API account/i], [token.key, /app token creator/i]]) {
        for (const path of ['/v1/chat/completions', '/v1/responses']) {
          const { error } = await expect(await infer(key, { input: 'Synthetic' }, path), 403);
          assert.match(error.message, owner);
          assert.match(error.message, /Standard.*resets at midnight UTC.*web tools still work/i);
          assert.doesNotMatch(error.message, /OpenRouter/);
        }
      }
      standardDenial = 'Model is not allowed for this key';
      const { error } = await expect(await infer(token.key), 403);
      assert.equal(error.message, standardDenial);
    } finally {
      standardDenial = '';
    }
  });
  await check('keyed decision 401 heals once only for a confirmed-deleted key; 403 and live-key 401 cannot mint credit', async () => {
    const original = await db.prepare('SELECT or_key_secret,or_key_hash FROM user_keys WHERE email=?').bind('owner@example.test').first();
    const input = { model: 'openrouter:test/decision', state: 'Synthetic', questions: { yes: { type: 'noul', instructions: 'Yes?' } } };
    const before = keyProvisionCalls;
    decisionAuthMode = 'budget';
    const { error } = await expect(await request('/v1/decisions', { key: 'sk-bayleaf-owner', json: input }), 403);
    assert.match(error.message, /your API account.*Standard.*midnight UTC.*web tools still work/i);
    assert.equal(keyProvisionCalls, before);
    // A 401 is only a hint: the management API still reports the key, so no mint.
    decisionAuthMode = 'live401';
    await expect(await request('/v1/decisions', { key: 'sk-bayleaf-owner', json: input }), 401);
    assert.equal(keyProvisionCalls, before);
    decisionAuthMode = 'heal';
    await expect(await request('/v1/decisions', { key: 'sk-bayleaf-owner', json: input }), 200);
    assert.equal(keyProvisionCalls, before + 1);
    const healed = await db.prepare('SELECT or_key_secret,bayleaf_token FROM user_keys WHERE email=?').bind('owner@example.test').first();
    assert.equal(healed.or_key_secret, 'synthetic-healed-provider-key'); assert.equal(healed.bayleaf_token, 'sk-bayleaf-owner');
    decisionAuthMode = '';
    await db.prepare('UPDATE user_keys SET or_key_secret=?,or_key_hash=? WHERE email=?')
      .bind(original.or_key_secret, original.or_key_hash, 'owner@example.test').run();
  });
  await check('catch-all POST to a caller-chosen path cannot turn a valid-key 401 into a fresh key', async () => {
    const original = await db.prepare('SELECT or_key_secret,or_key_hash FROM user_keys WHERE email=?').bind('owner@example.test').first();
    const before = keyProvisionCalls;
    decisionAuthMode = 'catchall';
    try {
      await expect(await request('/v1/keys', { key: 'sk-bayleaf-owner', json: { model, name: 'x' } }), 401);
      assert.equal(keyProvisionCalls, before);
      assert.deepEqual(await db.prepare('SELECT or_key_secret,or_key_hash FROM user_keys WHERE email=?').bind('owner@example.test').first(), original);
    } finally {
      decisionAuthMode = '';
      await db.prepare('UPDATE user_keys SET or_key_secret=?,or_key_hash=? WHERE email=?')
        .bind(original.or_key_secret, original.or_key_hash, 'owner@example.test').run();
    }
  });
  await check('browser multi-model consent and exchange preserve every model and recheck all backend gates', async () => {
    const headers = { 'X-Harness-Backends': 'true' };
    const models = ['openrouter:' + model, 'bedrock:test-model'];
    const flow = await start('http://localhost:5173/', models, headers, INFERENCE);
    const html = await (await request(flow.path, { cookie: flow.cookie, headers })).text();
    for (const selected of models) assert.ok(html.includes(selected));
    const tx = await db.prepare('SELECT models_json FROM grant_transactions WHERE id=?').bind(flow.id).first();
    assert.deepEqual(JSON.parse(tx.models_json), models);
    await assert.rejects(db.prepare('UPDATE grant_transactions SET models_json=NULL WHERE id=?').bind(flow.id).run(), /NOT NULL constraint failed/);
    await expect(await request(flow.path, { cookie: flow.cookie }), 403, 'model_not_allowed');
    await expect(await approve(flow, 'approve', { headers: {} }), 403, 'model_not_allowed');
    const value = await code(flow);
    const issued = await expect(await exchange(flow, value), 200);
    assert.deepEqual(issued.models, models);
    for (const selected of models) await expect(await infer(issued.key, { model: selected }, '/v1/chat/completions', headers), 200);
    await expect(await request('/v1/decisions', { key: issued.key, json: { model: models[1], state: 'synthetic', questions: { yes: { type: 'noul', instructions: 'Synthetic?' } } } }), 503, 'backend_disabled');
    const stopped = await start('http://localhost:5173/', models, headers, INFERENCE);
    const stoppedCode = await code(stopped); stopped.headers = {};
    await expect(await exchange(stopped, stoppedCode), 403, 'model_not_allowed');
    const { client_id } = await client();
    const query = new URLSearchParams({ client_id, response_type: 'code', expires_in: '60', state: 'random', code_challenge: digest(randomBytes(32).toString('base64url')), code_challenge_method: 'S256' });
    for (const selected of ['oops', '{}', '[]', JSON.stringify(Array(17).fill(models[0])), JSON.stringify([model])]) {
      query.set('models', selected); await expect(await request('/grants/authorize?' + query), 400, 'invalid_request');
    }
    query.set('models', JSON.stringify([models[0]])); query.set('model', model);
    await expect(await request('/grants/authorize?' + query), 400, 'invalid_request');
  });
  await check('full model catalog preserves prefixes, excludes Sealed, and exposes backend availability', async () => {
    const catalog = await expect(await request('/grants/models', { cookie: ownerCookie }), 200);
    assert.ok(catalog.models.some(m => m.id === 'openrouter:test/uncurated-open'));
    assert.ok(!catalog.models.some(m => m.id.includes('closed') || m.id.startsWith('sealed:')));
    assert.equal(catalog.backends.find(b => b.id === 'bedrock').enabled, false);
    assert.equal(catalog.backends.find(b => b.id === 'vertex').enabled, false);
    await expect(await request('/grants/models', { key: direct.key }), 403, 'insufficient_scope');
    const enabled = await expect(await request('/grants/models', { cookie: ownerCookie, headers: { 'X-Harness-Backends': 'true' } }), 200);
    assert.ok(enabled.models.some(m => m.id === 'bedrock:test-model'));
    assert.ok(enabled.models.some(m => m.id === 'vertex:gemini-2.5-flash'));
    assert.ok(!enabled.models.some(m => m.id === 'bedrock:retaining-model'));
  });
  await check('all enabled standard backends enforce qualified model scope and existing owner limits', async () => {
    const headers = { 'X-Harness-Backends': 'true' };
    for (const selectedModel of ['bedrock:test-model', 'vertex:gemini-2.5-flash']) {
      await expect(await request('/grants', { key: 'sk-bayleaf-owner', json: { model: selectedModel, expires_in: 600 } }), 403, 'model_not_allowed');
      const token = await expect(await request('/grants', { key: 'sk-bayleaf-owner', headers, json: { model: selectedModel, scopes: INFERENCE, expires_in: 600 } }), 200);
      assert.equal(token.model, selectedModel);
      await expect(await infer(token.key, { model: selectedModel }, '/v1/chat/completions', headers), 200);
      await expect(await infer(token.key, { model: selectedModel }), 503, 'backend_disabled');
      await expect(await infer(token.key, { model: selectedModel, input: 'synthetic' }, '/v1/responses', headers), 403, 'insufficient_scope');
      await expect(await infer(token.key, { model: 'openrouter:' + model }, '/v1/chat/completions', headers), 403, 'insufficient_scope');
      await expect(await infer(direct.key, { model: selectedModel }, '/v1/chat/completions', headers), 403, 'insufficient_scope');
      const backend = selectedModel.split(':')[0];
      const today = new Date().toISOString().slice(0, 10);
      await db.prepare(`UPDATE user_keys SET ${backend}_rpd_date=?, ${backend}_rpd_count=99 WHERE email=?`).bind(today, 'owner@example.test').run();
      // One remaining request, shared by the ordinary key and its temporary token.
      const race = await Promise.all([
        infer(token.key, { model: selectedModel }, '/v1/chat/completions', headers),
        infer('sk-bayleaf-owner', { model: selectedModel }, '/v1/chat/completions', headers),
      ]);
      assert.deepEqual(race.map(r => r.status).sort(), [200, 429]);
      const { error } = await race.find(r => r.status === 429).json();
      assert.match(error.message, /(?:app token creator|your API account).*request allowance.*midnight UTC.*web tools/i);
      assert.equal((await db.prepare(`SELECT ${backend}_rpd_count n FROM user_keys WHERE email=?`).bind('owner@example.test').first()).n, 100);
      await db.prepare(`UPDATE user_keys SET ${backend}_rpd_count=0 WHERE email=?`).bind('owner@example.test').run();
    }
    for (const selectedModel of ['sealed:some-model', 'unknown:test/model', 'bedrock:retaining-model', 'vertex:nonexistent'])
      await expect(await request('/grants', { key: 'sk-bayleaf-owner', headers, json: { model: selectedModel, expires_in: 600 } }), 403, 'model_not_allowed');
  });
  await check('visitor authorization preserves alternate-backend identity and rechecks enablement at exchange', async () => {
    const flow = await start('http://localhost:5173/', 'bedrock:test-model', { 'X-Harness-Backends': 'true' });
    const value = await code(flow);
    const token = await expect(await exchange(flow, value), 200);
    assert.equal(token.model, 'bedrock:test-model');
    await expect(await infer(token.key, { model: token.model }, '/v1/chat/completions', flow.headers), 200);
    const stopped = await start('http://localhost:5173/', 'bedrock:test-model', flow.headers);
    const stoppedCode = await code(stopped);
    stopped.headers = {};
    await expect(await exchange(stopped, stoppedCode), 403, 'model_not_allowed');
  });
  await check('token names are signed and cannot be changed, stripped, or substituted', async () => {
    const other = await mint();
    await expect(await infer(direct.key.replace(direct.name, 'forged-name-0000')), 401, 'invalid_token');
    await expect(await infer(direct.key.replace(direct.name + '.', '')), 401, 'invalid_token');
    await expect(await infer(direct.key.replace(direct.name, other.name)), 401, 'invalid_token');
    const issued = await Promise.all(Array.from({ length: 12 }, () => mint()));
    assert.equal(new Set(issued.map(t => t.name)).size, issued.length);
    const list = await expect(await request('/grants', { key: 'sk-bayleaf-owner' }), 200);
    assert.equal(list.grants.find(g => g.id === direct.grant_id).name, direct.name);
    assert.ok(list.grants.every(g => !('access_token' in g) && !('key' in g)));
    const insertName = (id, email) => db.prepare(`INSERT INTO inference_grants
      (id,name,owner_email,owner_token_hash,models_json,expires_at,created_at) VALUES (?,?,?,?,?,?,?)`)
      .bind(id, direct.name, email, digest('sk-bayleaf-other'), JSON.stringify(['openrouter:' + model]), direct.expires_at, direct.expires_at - 3600).run();
    await assert.rejects(insertName(crypto.randomUUID(), 'owner@example.test'), /UNIQUE constraint/);
    const otherId = crypto.randomUUID();
    await insertName(otherId, 'other@example.test');
    await db.prepare('DELETE FROM inference_grants WHERE id=?').bind(otherId).run();
  });
  await check('unnamed signed-token envelopes work only with canonical model-set authority until expiry or revocation', async () => {
    const id = crypto.randomUUID(), exp = Math.floor(Date.now() / 1000) + 600;
    await db.prepare(`INSERT INTO inference_grants(id,owner_email,owner_token_hash,models_json,scopes_json,expires_at,created_at)
      VALUES (?,?,?,?,?,?,?)`).bind(id, 'owner@example.test', digest('sk-bayleaf-owner'), JSON.stringify(['openrouter:' + model]), '["inference.chat"]', exp, exp - 600).run();
    const data = Buffer.from(JSON.stringify({id,exp})).toString('base64url');
    const sig = createHmac('sha256', secret).update('bayleaf-grants:v1:access:' + data).digest('base64url');
    const legacy = 'sk-bayleaf-grant-' + data + '.' + sig;
    await expect(await infer(legacy), 200);
    const listed = (await expect(await request('/grants', { key: 'sk-bayleaf-owner' }), 200)).grants.find(g => g.id === id);
    assert.deepEqual(listed.models, ['openrouter:' + model]); assert.equal(listed.model, 'openrouter:' + model);
    await expect(await infer(legacy, { model: 'openrouter:test/uncurated-open' }), 403, 'insufficient_scope');
    await expect(await infer('sk-bayleaf-grant-made-up-name.' + data + '.' + sig), 401, 'invalid_token');
    await db.prepare('DELETE FROM inference_grants WHERE id=?').bind(id).run();
    await expect(await infer(legacy), 401, 'invalid_token');
  });
  await check('invalid lifetimes, unknown models, cookies, and Campus Pass cannot bypass issuance policy', async () => {
    for (const expires_in of [0, -1, 1.5, 3601]) await expect(await request('/grants', { key: 'sk-bayleaf-owner', json: { model, expires_in } }), 400);
    await expect(await request('/grants', { key: 'sk-bayleaf-owner', json: { model: 'test/closed', expires_in: 60 } }), 403);
    await expect(await request('/grants', { key: 'campus', headers: { 'CF-Connecting-IP': '192.0.2.1' }, json: { model, expires_in: 60 } }), 403);
    await expect(await request('/grants', { cookie: ownerCookie, origin: 'https://evil.test', json: { model, expires_in: 60 } }), 403);
    await expect(await request('/grants', { cookie: ownerCookie, origin: api, json: { model, expires_in: 60 } }), 200);
  });
  await check('descriptors are stateless and callbacks reject normalization tricks and unsafe HTTP', async () => {
    const before = await db.prepare('SELECT count(*) AS n FROM grant_transactions').first();
    for (const callback of ['http://localhost:5173/', 'http://127.0.0.1:5173/', 'http://[::1]:5173/', 'https://app.example.test/callback']) await client(callback);
    for (const callback of ['http://localhost.evil.test/', 'http://127.1/', 'http://2130706433/', 'http://0.0.0.0:5173/', 'http://192.168.1.1/', 'http://foo.localhost/', 'https://user:pass@example.test/', 'https://example.test/#fragment', 'https://example.test/?code=old'])
      await expect(await request('/grants/clients', { json: { client_name: 'Test', redirect_uri: callback } }), 400);
    assert.deepEqual(await db.prepare('SELECT count(*) AS n FROM grant_transactions').first(), before);
  });
  await check('consent is browser/account bound, explicit, escaped, and requires same-origin submission', async () => {
    const flow = await start();
    await expect(await request(flow.path, { cookie: ownerCookie }), 400);
    await expect(await approve(flow, 'approve', { origin: 'https://evil.test' }), 403);
    await expect(await approve(flow, 'approve', { cookie: 'bayleaf_session=' + jwt('other@example.test') + '; ' + flow.flowCookie }), 400);
    const denied = await approve(flow, 'deny'); assert.equal(denied.status, 303);
    assert.equal(new URL(denied.headers.get('Location')).searchParams.get('error'), 'access_denied');
    await expect(await approve(flow), 400);
  });
  await check('existing campus login resumes the bound authorization transaction', async () => {
    const flow = await start();
    const loginRedirect = await request(flow.path, { cookie: flow.flowCookie }); assert.equal(loginRedirect.headers.get('Location'), '/login');
    const returnCookie = loginRedirect.headers.getSetCookie()[0].split(';')[0];
    const login = await request('/login'); const oauthCookie = login.headers.getSetCookie()[0].split(';')[0];
    const state = new URL(login.headers.get('Location')).searchParams.get('state');
    const callback = await request('/callback?code=synthetic&state=' + state, { cookie: [oauthCookie, returnCookie, flow.flowCookie].join('; ') });
    assert.equal(callback.headers.get('Location'), flow.path);
    assert.ok(callback.headers.getSetCookie().some(c => c.startsWith('bayleaf_session=')));
  });
  await check('session key routes require the BayLeaf Origin', async () => {
    const login = await request('/login'); const oauthCookie = login.headers.getSetCookie()[0].split(';')[0];
    const state = new URL(login.headers.get('Location')).searchParams.get('state');
    const callback = await request('/callback?code=synthetic&state=' + state, { cookie: oauthCookie });
    const session = callback.headers.getSetCookie().find(c => c.startsWith('bayleaf_session=')).split(';')[0];
    for (const method of ['POST', 'DELETE']) {
      assert.equal((await request('/key', { method, cookie: session })).status, 403);
      assert.equal((await request('/key', { method, cookie: session, headers: { Origin: 'https://evil.bayleaf.dev' } })).status, 403);
    }
    // Same-origin passes the gate (409: the owner already holds a key).
    assert.equal((await request('/key', { method: 'POST', cookie: session, headers: { Origin: new URL(api).origin } })).status, 409);
  });
  await check('login asserted by another IdP is refused even with an allowed email domain', async () => {
    userinfoIdp = 'urn:test:other-idp';
    try {
      const login = await request('/login'); const oauthCookie = login.headers.getSetCookie()[0].split(';')[0];
      const state = new URL(login.headers.get('Location')).searchParams.get('state');
      const callback = await request('/callback?code=synthetic&state=' + state, { cookie: oauthCookie });
      assert.equal(callback.status, 403);
      assert.ok(!callback.headers.getSetCookie().some(c => c.startsWith('bayleaf_session=')));
    } finally { userinfoIdp = 'urn:test:home-idp'; }
  });
  await check('PKCE, exact descriptor/callback binding, atomic single-use code exchange, same token powers', async () => {
    const flow = await start('http://localhost:5173/'); const value = await code(flow);
    await expect(await exchange(flow, value, { code_verifier: randomBytes(32).toString('base64url') }), 400, 'invalid_grant');
    await expect(await exchange(flow, value, { redirect_uri: 'http://127.0.0.1:5173/' }), 400, 'invalid_grant');
    await expect(await exchange(flow, value, { client_id: (await client()).client_id }), 400, 'invalid_grant');
    const concurrent = await Promise.all([exchange(flow, value), exchange(flow, value)]);
    assert.deepEqual(concurrent.map(r => r.status).sort(), [200, 400]);
    const issued = await concurrent.find(r => r.status === 200).json(); await expect(await infer(issued.key), 200);
    assert.deepEqual(issued.models, ['openrouter:' + model]);
    await expect(await request('/grants', { key: issued.key }), 403, 'insufficient_scope');
  });
  await check('list is owner-scoped; another owner cannot revoke; revocation is immediate', async () => {
    const other = await expect(await request('/grants', { key: 'sk-bayleaf-other' }), 200); assert.equal(other.grants.length, 0);
    await expect(await request('/grants/' + direct.grant_id, { key: 'sk-bayleaf-other', method: 'DELETE' }), 200);
    await expect(await infer(direct.key), 200);
    await expect(await request('/grants/' + direct.grant_id, { key: 'sk-bayleaf-owner', method: 'DELETE' }), 200);
    await expect(await infer(direct.key), 401, 'invalid_token');
  });
  await check('descriptor and authorization-code deadlines are enforced, and signed purposes cannot be swapped', async () => {
    const flow = await start();
    const query = new URLSearchParams({ client_id: flow.client_id, response_type: 'code', model, expires_in: '3600',
      state: 'test-state', code_challenge: digest(flow.verifier), code_challenge_method: 'S256' });
    await expect(await request('/grants/authorize?' + query, { headers: { 'X-Harness-Advance': '601' } }), 400);
    query.set('client_id', flow.client_id + 'x');
    await expect(await request('/grants/authorize?' + query), 400);
    await expect(await infer('sk-bayleaf-grant-' + flow.client_id), 401, 'invalid_token');
    const value = await code(flow);
    await expect(await request('/grants/token', { headers: { 'X-Harness-Advance': '121' }, json: {
      grant_type: 'authorization_code', code: value, client_id: flow.client_id, redirect_uri: flow.redirect_uri, code_verifier: flow.verifier,
    } }), 400, 'invalid_grant');
  });
  await check('signed expiry survives row cleanup, token forgery fails, and browser can read challenge header', async () => {
    const short = await mint(1);
    await db.prepare('DELETE FROM inference_grants WHERE id=?').bind(short.grant_id).run();
    const expired = await infer(short.key, {}, '/v1/chat/completions', { 'X-Harness-Advance': '3' });
    assert.equal(expired.headers.get('WWW-Authenticate'), 'Bearer error="invalid_token"');
    assert.match(expired.headers.get('Access-Control-Expose-Headers'), /WWW-Authenticate/i);
    await expect(expired, 401, 'token_expired');
    await expect(await infer(short.key + 'x'), 401, 'invalid_token');
    await expect(await infer((await mint()).key, {}, '/v1/chat/completions', { 'X-Harness-Disabled': 'true' }), 503);
  });
  await check('owner-key rotation cannot revive outstanding grants or approved transactions', async () => {
    const issued = await mint(); const flow = await start(); const value = await code(flow);
    await db.prepare("UPDATE user_keys SET bayleaf_token='sk-bayleaf-rotated' WHERE email='owner@example.test'").run();
    await expect(await infer(issued.key), 401, 'invalid_token');
    await expect(await exchange(flow, value), 400, 'invalid_grant');
    await db.prepare("UPDATE user_keys SET bayleaf_token='sk-bayleaf-owner' WHERE email='owner@example.test'").run();
  });
  await check('dashboard management and documentation SSR smoke checks', async () => {
    const redirect = await request('/grants/manage', { cookie: ownerCookie });
    assert.equal(redirect.status, 303); assert.equal(redirect.headers.get('Location'), '/dashboard#temporary-inference-tokens');
    const page = await request('/dashboard', { cookie: ownerCookie }); const html = await page.text();
    assert.equal(page.status, 200); assert.match(html, /App tokens/);
    assert.match(html, /name="scope" value="inference.chat" checked/); assert.match(html, /Copy token/);
    // Inline scripts live in template literals, where escapes are consumed: compile what ships.
    const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
    assert.ok(scripts.length, 'dashboard has inline scripts');
    for (const source of scripts) new Script(source);
    // SSR smoke checks establish presentation/headers, not runtime secrecy.
    assert.equal(page.headers.get('Cache-Control'), 'no-store');
    assert.equal(page.headers.get('X-Frame-Options'), 'DENY');
    const spec = await expect(await request('/docs/openapi.json'), 200);
    for (const path of ['/grants', '/grants/clients', '/grants/token', '/grants/{id}']) assert.ok(spec.paths[path], path);
    const text = await (await request('/llms.txt')).text();
    assert.ok(text.includes('docs#tag/grants') && text.includes('authorizeInferenceClient'), 'Agent guide points to the owned contract');
    const workflow = spec.tags.find(tag => tag.name === 'Grants').description;
    assert.ok(workflow.includes('token_expired'), 'Exact expiry contract belongs in the spec');
    const challenge = spec.paths['/grants/authorize'].get.parameters.find(param => param.name === 'code_challenge_method');
    assert.deepEqual(challenge.schema.enum, ['S256']);
  });
  await check('prefilled links return through login and issue labelled tokens that never appear in the page', async () => {
    const query = `label=${encodeURIComponent('<b>CI</b> bot')}&scopes=inference.chat,usage.read&models=openrouter:${model}&expires_in=600`;
    const anonymous = await request('/grants/new?' + query);
    assert.equal(anonymous.status, 303); assert.equal(anonymous.headers.get('Location'), '/login');
    const returnCookie = anonymous.headers.getSetCookie().find(c => c.startsWith('bl_grant_return=')).split(';')[0];
    const back = await request('/callback?code=synthetic&state=s', { cookie: 'oauth_state=s; ' + returnCookie });
    assert.equal(back.headers.get('Location'), '/grants/new?' + query);
    const page = await request('/grants/new?' + query, { cookie: ownerCookie }); const html = await page.text();
    assert.equal(page.status, 200, html);
    assert.ok(html.includes('&lt;b&gt;CI&lt;/b&gt; bot') && html.includes('usage.read') && html.includes('openrouter:' + model));
    assert.ok(!html.includes('sk-bayleaf-grant-'), 'No credential in the page');
    assert.equal(page.headers.get('Cache-Control'), 'no-store'); assert.equal(page.headers.get('X-Frame-Options'), 'DENY');
    for (const [, source] of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) new Script(source);
    await expect(await request('/grants/new', { cookie: ownerCookie, json: { link: query } }), 403, 'invalid_origin');
    const issued = await expect(await request('/grants/new', { cookie: ownerCookie, origin: api, json: { link: query } }), 200);
    assert.deepEqual(issued.scopes, ['inference.chat', 'usage.read']); assert.deepEqual(issued.models, ['openrouter:' + model]);
    assert.ok(issued.expires_in > 590 && issued.expires_in <= 600);
    const row = await db.prepare('SELECT client_name, redirect_uri FROM inference_grants WHERE id=?').bind(issued.grant_id).first();
    assert.deepEqual({ ...row }, { client_name: '<b>CI</b> bot', redirect_uri: null });
    await expect(await infer(issued.key), 200);
    // Broken links fail before sign-in, as a readable page rather than JSON.
    for (const [bad, text] of [[query + '&model=x', 'Unknown link parameters: model'], ['scopes=inboxes.messages.read&expires_in=60', 'inbox scopes'],
      [`models=openrouter:${model}&expires_in=999999`, 'no greater than 3600'], ['scopes=inference.chat&expires_in=60', 'Specify models'],
      [`scopes=usage.read&models=openrouter:${model}&expires_in=60`, 'models apply only'], ['scopes=usage.read,bogus&expires_in=60', 'comma-separated list of']]) {
      const res = await request('/grants/new?' + bad); assert.equal(res.status, 400, bad); assert.ok((await res.text()).includes(text), bad);
    }
    await expect(await request('/grants/new', { cookie: ownerCookie, origin: api, json: { link: 'scopes=inboxes.messages.read&expires_in=60' } }), 400, 'invalid_request');
  });
  await check('scheduled cleanup removes expired metadata and preserves active grants', async () => {
    const active = await mint();
    await db.prepare('UPDATE grant_transactions SET expires_at=0').run();
    await db.prepare('UPDATE inference_grants SET expires_at=0 WHERE id<>?').bind(active.grant_id).run();
    await (await mf.getWorker()).scheduled();
    assert.equal((await db.prepare('SELECT count(*) n FROM grant_transactions').first()).n, 0);
    assert.equal((await db.prepare('SELECT count(*) n FROM inference_grants').first()).n, 1);
    await expect(await infer(active.key), 200);
  });
  console.log(`All grant checks passed; ${upstreamCalls} synthetic inference requests, no live traffic.`);
  if (process.argv.includes('--serve')) {
    console.log('Synthetic browser preview: ' + api + '/__harness-login');
    await new Promise(resolve => process.once('SIGINT', resolve));
  }
} finally { await mf.dispose(); }
