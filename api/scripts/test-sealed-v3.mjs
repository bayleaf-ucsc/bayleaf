/** From api/: node scripts/test-sealed-v3.mjs
 * Optional: install tinfoil@2.1.0 in a scratch directory, then append
 * --public-sdk /absolute/path/to/scratch. Only public attestation GETs
 * may leave the machine. All inference is intercepted inside Miniflare.
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';

const bundle = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    import worker from './src/index';
    export default { fetch(req, env, ctx) {
      return worker.fetch(req, req.headers.has('X-Test-Disabled') ? { ...env, SEALED_ENABLED: 'false' } : env, ctx);
    } };
  ` }, bundle: true, write: false, format: 'esm', platform: 'browser',
  external: ['cloudflare:workers'], loader: { '.py': 'text', '.md': 'text' },
});
const proxyURL = 'https://local.test/sealed';
const host = 'router-0.tinfoil.sh';
const router = '/router-attestation';
const enclave = '/.well-known/tinfoil-attestation';
const nonce = 'ab'.repeat(32);
const payload = Uint8Array.of(0, 255, 252, 71);
const publicFetch = globalThis.fetch;
const calls = [];
let reply = () => new Response(payload, { headers: { 'Tinfoil-Router-Host': host, 'Set-Cookie': 'private=yes' } });
const mf = new Miniflare(convertV4MiniflareOptions({
  port: 0, workers: [{
    name: 'sealed', modules: true, script: bundle.outputFiles[0].text,
    compatibilityDate: '2025-01-31', compatibilityFlags: ['nodejs_compat'],
    kvNamespaces: ['CAMPUS_RPD'],
    bindings: {
      SEALED_ENABLED: 'true', CAMPUS_IP_RANGES: '192.0.2.0/24', CAMPUS_POOL_KEY: 'synthetic',
      CAMPUS_SEALED_KEY: 'synthetic-sealed', CAMPUS_RPD_LIMIT: '100',
    },
    outboundService: async req => {
      calls.push({ url: req.url, headers: req.headers, body: Buffer.from(await req.arrayBuffer()) });
      return reply(req);
    },
  }],
}));
const request = (path, init = {}) => mf.dispatchFetch(proxyURL + path, { ...init, redirect: 'manual' });
const headers = {
  'CF-Connecting-IP': '192.0.2.1', Authorization: 'Bearer campus', 'X-Tinfoil-Enclave-Url': `https://${host}`,
  'Ehbp-Encapsulated-Key': nonce, 'X-Stainless-Lang': 'js',
};
const post = (key, body = payload) => request('/v1/chat/completions', {
  method: 'POST', headers: { ...headers, 'Ehbp-Encapsulated-Key': key }, body,
});

async function checkOffline() {
  for (const path of [router, enclave, '/health']) {
    assert.equal((await request(path, { headers: { 'X-Test-Disabled': '1' } })).status, 503);
  }
  for (const path of [router, enclave, '/v1/chat/completions']) {
    const requested = path.startsWith('/v1') ? 'authorization,ehbp-encapsulated-key,x-tinfoil-enclave-url,x-stainless-lang' : 'tinfoil-sdk,tinfoil-sdk-version';
    const res = await request(path, { method: 'OPTIONS', headers: {
      Origin: 'https://example.test', 'Access-Control-Request-Headers': requested,
      'Access-Control-Request-Method': path.startsWith('/v1') ? 'POST' : 'GET',
    } });
    assert.equal(res.status, 204);
    for (const name of requested.split(',')) assert.ok(res.headers.get('Access-Control-Allow-Headers').toLowerCase().includes(name));
  }
  for (const path of [router, `${router}?nonce=${nonce}&nonce=${nonce}`, `${router}?nonce=${nonce}&extra=1`,
    `${router}?nonce=00`, `${router}?nonce=${nonce}&exclude=a.example`,
    ...['user@router.tinfoil.sh', 'router.tinfoil.sh:8080', 'evil.test', `${host}/other`, `${host}?x`, `https://${host}`]
      .map(h => `${enclave}?nonce=${nonce}&enclave=${encodeURIComponent(h)}`)]) {
    assert.equal((await request(path)).status, 400, path);
  }
  assert.equal(calls.length, 0);
  const discovery = `${router}?nonce=${nonce}&exclude=one.tinfoil.sh%2Ctwo.tinfoil.sh`;
  const res = await request(discovery, { headers: { Authorization: 'Bearer synthetic', Cookie: 'private=yes' } });
  assert.equal(calls.at(-1).url, `https://atc.tinfoil.sh${discovery}`);
  for (const name of ['authorization', 'cookie']) assert.ok(!calls.at(-1).headers.has(name));
  assert.equal(res.headers.get('Tinfoil-Router-Host'), host);
  assert.match(res.headers.get('Access-Control-Expose-Headers'), /tinfoil-router-host/i);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  assert.ok(!res.headers.has('set-cookie'));
  assert.deepEqual(new Uint8Array(await res.arrayBuffer()), payload);
  const refresh = `${enclave}?nonce=${nonce}&enclave=${host}`;
  assert.equal((await request(refresh)).status, 200);
  assert.equal(calls.at(-1).url, `https://${host}${enclave}?nonce=${nonce}`);
  assert.equal((await (await request('/health')).json()).attestation_reachable, true);
  assert.match(calls.at(-1).url, /^https:\/\/atc\.tinfoil\.sh\/router-attestation\?nonce=[a-f0-9]{64}$/);
  for (const method of ['GET', 'POST']) {
    assert.equal((await request('/attestation', { method })).status, 200);
    assert.equal(calls.at(-1).url, 'https://atc.tinfoil.sh/attestation');
  }
  reply = () => new Response(payload, { status: 429 });
  assert.equal((await request(discovery)).status, 429);
  assert.equal((await (await request('/health')).json()).attestation_reachable, false);
  reply = () => Response.redirect('https://example.test');
  for (const path of [discovery, refresh]) assert.equal((await request(path)).status, 502);
  reply = () => new Response(payload, { headers: { 'Ehbp-Response-Nonce': nonce } });
  for (const size of [64, 2240]) {
    const key = 'e'.repeat(size);
    const response = await post(key);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('Access-Control-Expose-Headers'), /ehbp-response-nonce/i);
    assert.equal(response.headers.get('Ehbp-Response-Nonce'), nonce);
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), payload);
    const sent = calls.at(-1);
    assert.equal(sent.headers.get('Ehbp-Encapsulated-Key'), key);
    assert.equal(sent.headers.get('Authorization'), 'Bearer synthetic-sealed');
    assert.ok(!sent.headers.has('X-Stainless-Lang'));
    assert.deepEqual(new Uint8Array(sent.body), payload);
  }
  const count = calls.length;
  for (const key of ['', 'x'.repeat(64), 'a'.repeat(2239), 'a'.repeat(2241)]) assert.equal((await post(key)).status, 400);
  assert.equal((await post(nonce, null)).status, 400);
  assert.equal(calls.length, count);
  reply = () => new Response(payload, { headers: { 'Ehbp-Response-Nonce': 'a'.repeat(2240) } });
  assert.equal((await post(nonce)).status, 502);
  console.log('PASS: V3 discovery, refresh, CORS, health, redirects, host checks, both EHBP lengths and fail-closed errors');
}

async function checkSDK(dir) {
  const require = createRequire(resolve(dir, 'package.json'));
  const paths = [];
  let candidate;
  globalThis.fetch = async (input, init) => {
    const req = new Request(input, init);
    assert.ok(req.url.startsWith(proxyURL + '/'));
    paths.push(new URL(req.url).pathname);
    req.headers.set('CF-Connecting-IP', '192.0.2.1');
    return request(req.url.slice(proxyURL.length), {
      method: req.method, headers: req.headers, body: req.body && await req.arrayBuffer(),
    });
  };
  reply = async req => {
    const url = new URL(req.url);
    if (req.method === 'GET' && url.protocol === 'https:' && url.hostname.endsWith('.tinfoil.sh') &&
        [router, enclave].includes(url.pathname)) {
      const response = await publicFetch(req.url, { redirect: 'error', signal: AbortSignal.timeout(15000) });
      if (url.pathname === router) candidate = response.headers.get('Tinfoil-Router-Host');
      return response;
    }
    return new Response('synthetic stop before inference', { status: 400 });
  };
  const { RouterHTTPClient, attestationRelay, routerAttestationRelay } = await import(require.resolve('tinfoil'));
  const client = await RouterHTTPClient.create({
    transport: { kind: 'ehbp', proxyURL },
    fetchAttestation: attestationRelay(proxyURL), fetchRouterAttestation: routerAttestationRelay(proxyURL),
  });
  try {
    assert.equal(client.baseURL, proxyURL + '/');
    assert.equal(client.enclave, candidate);
    assert.deepEqual(paths, ['/sealed' + router]);
    await client.reverify();
    assert.deepEqual(paths, ['/sealed' + router, '/sealed' + enclave]);
    const marker = 'synthetic sealed SDK request';
    const response = await client.fetch(new URL('v1/chat/completions', client.baseURL), {
      method: 'POST', headers: { Authorization: 'Bearer campus', 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'synthetic', messages: [{ role: 'user', content: marker }] }),
    });
    assert.equal(response.status, 400);
    const sent = calls.at(-1);
    assert.equal(sent.url, `https://${client.enclave}/v1/chat/completions`);
    assert.equal(sent.headers.get('Authorization'), 'Bearer synthetic-sealed');
    assert.ok(sent.body.length && !sent.body.includes(marker));
    console.log(`PASS: SDK verified ${client.enclave} twice, intercepted ${sent.headers.get('Ehbp-Encapsulated-Key').length} hex digits, no live inference`);
  } finally { await client.close(); }
}

try {
  await checkOffline();
  if (process.argv[2] === '--public-sdk') await checkSDK(process.argv[3]);
} finally {
  globalThis.fetch = publicFetch;
  await mf.dispose();
}
