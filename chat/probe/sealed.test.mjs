import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Verifier, KEY_X25519_HPKE_V1_FORMAT } from '@tinfoilsh/verifier';
import { Identity, extractSessionRecoveryToken, deriveResponseKeys, encryptChunk, hexToBytes } from 'ehbp';
import worker, { probeSealed, SEALED_MODEL, metrics } from './index.mjs';

const key = 'sk-bayleaf-synthetic';
const nonce = 'ab'.repeat(32);
const base = 'https://api.bayleaf.dev/sealed';
const host = 'router.tinfoil.sh';
const candidate = () => Response.json({ secret: 'must not escape' }, { headers: { 'Tinfoil-Router-Host': host } });
const signal = () => new AbortController().signal;
const frame = value => `data: ${JSON.stringify(value)}\n\n`;
const good = frame({ choices: [{ index: 0, delta: { content: 'Synthetic answer' }, finish_reason: null }] })
  + frame({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] }) + 'data: [DONE]\n\n';
const request = (method = 'GET', authorized = true, path = '/api/sealed') => new Request(`https://probe.example${path}`, {
  method, headers: authorized ? { Authorization: `Basic ${btoa('probe:password')}` } : {},
});
const env = { ENABLED: 'true', DEADLINE_MS: '1000', PROBE_PASSWORD: 'password', BAYLEAF_API_KEY: key,
  LIMITER: { async limit() { return { success: true }; } } };

test('V3 rejects invalid evidence, missing or invalid hosts, redirects and oversized documents without fallback', async () => {
  const chunk = new Uint8Array(1024 * 1024);
  for (const response of [candidate(), Response.redirect('https://evil.example/'), new Response('no host'),
    ...['evil.example', 'user@router.tinfoil.sh', 'router.tinfoil.sh/evil'].map(value =>
      new Response('{}', { headers: { 'Tinfoil-Router-Host': value } })),
    new Response(new ReadableStream({ pull(c) { c.enqueue(chunk); } }), { headers: { 'Tinfoil-Router-Host': host } })]) {
    let calls = 0;
    const result = await probeSealed(key, signal(), { fetcher: async () => { calls++; return response; } });
    assert.match(result, /^sealed_attestation_(fetch|verify)$/);
    assert.equal(calls, 1);
  }
  const controller = new AbortController();
  controller.abort();
  let called = false;
  assert.equal(await probeSealed(key, controller.signal, { fetcher: async () => { called = true; } }), 'sealed_attestation_fetch');
  assert.equal(called, false);
});

test('Sealed route gates auth, exact path/method, configuration, and independent admission', async () => {
  for (const method of ['GET', 'HEAD']) {
    assert.equal((await worker.fetch(request(method, false), env)).status, 401);
    assert.equal((await worker.fetch(request(method), { ...env, BAYLEAF_API_KEY: undefined })).status, 503);
    const response = await worker.fetch(request(method), { ...env, LIMITER: { async limit({ key }) {
      assert.equal(key, 'sealed'); return { success: false };
    } } });
    assert.equal(response.status, 429);
    assert.equal(response.headers.get('X-BayLeaf-Probe-Result'), 'rate_limited');
    if (method === 'HEAD') assert.equal(await response.text(), '');
  }
  assert.equal((await worker.fetch(request('POST'), env)).status, 405);
  assert.equal((await worker.fetch(request('GET', true, '/api/sealed?model=other'), env)).status, 404);
});

test('Sealed GET/HEAD wait for verification failure, redact raw errors, and abort stalled fetches', async () => {
  const original = globalThis.fetch;
  try {
    for (const method of ['GET', 'HEAD']) {
      let release, settled = false;
      globalThis.fetch = () => new Promise(resolve => { release = () => resolve(candidate()); });
      const pending = worker.fetch(request(method), env).then(r => { settled = true; return r; });
      await new Promise(resolve => setTimeout(resolve, 20));
      assert.equal(settled, false);
      release();
      const response = await pending;
      assert.equal(response.status, 503);
      assert.equal(response.headers.get('X-BayLeaf-Probe-Result'), 'sealed_attestation_verify');
      assert.ok(!(await response.text()).includes('must not escape'));
    }
    let upstreamSignal;
    globalThis.fetch = (_, options) => { upstreamSignal = options.signal; return new Promise(() => {}); };
    const response = await worker.fetch(request('HEAD'), env);
    assert.equal(response.headers.get('X-BayLeaf-Probe-Result'), 'deadline');
    assert.equal(upstreamSignal.aborted, true);
  } finally { globalThis.fetch = original; }
});

test('Sealed model tracks canonical recommendation', async () => {
  const config = await readFile(new URL('../../api/wrangler.jsonc', import.meta.url), 'utf8');
  assert.equal(SEALED_MODEL, config.match(/"SEALED_RECOMMENDED_MODEL"\s*:\s*"([^"]+)"/)[1]);
});

test('SDK uses two fresh BayLeaf challenges and one authenticated encrypted request', async t => {
  const serverIdentity = await Identity.generate();
  const hpkePublicKey = await serverIdentity.getPublicKeyHex();
  const hybridKey = await (await Identity.generate(0x647a)).getPublicKeyHex();
  let context, prompt, hpkePQPublicKey;
  // Stub only hardware evidence. The SDK does real discovery, key binding and EHBP.
  t.mock.method(Verifier.prototype, 'verifyV3At', async (doc, challenge, pin) => {
    assert.equal(new TextDecoder().decode(doc), Buffer.from(challenge).toString('hex'));
    assert.equal(pin.repo, 'tinfoilsh/confidential-model-router');
    assert.equal(pin.project, pin.repo);
    return { withHost() { return this; }, clone() { return this; },
      verifiedFacts: { hpkePublicKey, hpkePQPublicKey, tlsPublicKeyFP: nonce, cryptoMaterial: [],
        hpkePublicKeyFormat: KEY_X25519_HPKE_V1_FORMAT, freshnessExpiresAt: new Date(Date.now() + 60000) } };
  });
  const encrypt = Identity.prototype.encryptRequestWithContext;
  t.mock.method(Identity.prototype, 'encryptRequestWithContext', async function (req) {
    prompt = await req.clone().json();
    const sealed = await encrypt.call(this, req);
    context = sealed.context;
    return sealed;
  });
  for (const [{ status = 200, headers = {}, tamper, plaintext = good, badChallenge, hybrid }, expected] of [
    [{}, 'ok'], [{ hybrid: true }, 'ok'], [{ badChallenge: true }, 'sealed_attestation_verify'],
    [{ status: 302 }, 'sealed_http_302'], [{ status: 401 }, 'sealed_http_401'], [{ status: 503 }, 'sealed_http_503'],
    [{ headers: { 'Ehbp-Response-Nonce': '' } }, 'sealed_protocol'],
    [{ headers: { 'Ehbp-Response-Nonce': 'zz'.repeat(32) } }, 'sealed_protocol'],
    [{ headers: { 'X-BayLeaf-Sealed-Relay': '' } }, 'sealed_protocol'],
    [{ headers: { 'Content-Type': 'application/json' } }, 'sealed_protocol'],
    [{ tamper: 'first' }, 'sealed_response_decrypt'], [{ tamper: 'tail' }, 'sealed_stream'],
    [{ plaintext: 'data: [DONE]\n\n' }, 'sealed_stream_incomplete'],
    [{ plaintext: good.replace('"stop"', '"length"') }, 'sealed_stream'],
  ]) {
    const timing = metrics(), challenges = [];
    hpkePQPublicKey = hybrid ? hybridKey : undefined;
    let posts = 0;
    const fetcher = async (input, init) => {
      assert.equal(init.redirect, 'manual');
      if (init.method === 'GET') {
        const url = new URL(input);
        const challenge = url.searchParams.get('nonce');
        assert.match(challenge, /^[0-9a-f]{64}$/);
        assert.equal(challenges.includes(challenge), false);
        assert.equal(new Headers(init.headers).has('Authorization'), false);
        assert.equal(new Headers(init.headers).get('Tinfoil-SDK-Version'), '2.1.0');
        challenges.push(challenge);
        if (challenges.length === 1) {
          assert.equal(url.href, `${base}/router-attestation?nonce=${challenge}`);
          return new Response(challenge, { headers: { 'Tinfoil-Router-Host': host } });
        }
        assert.equal(url.origin + url.pathname, `${base}/.well-known/tinfoil-attestation`);
        assert.equal(url.searchParams.get('enclave'), host);
        return new Response(badChallenge ? challenges[0] : challenge);
      }
      posts++;
      assert.equal(input.url, `${base}/v1/chat/completions`);
      assert.equal(input.method, 'POST');
      assert.equal(input.headers.get('authorization'), `Bearer ${key}`);
      assert.equal(input.headers.get('X-Tinfoil-Enclave-Url'), `https://${host}`);
      assert.match(input.headers.get('Ehbp-Encapsulated-Key'), hybrid ? /^[a-f0-9]{2240}$/ : /^[a-f0-9]{64}$/);
      const requestBytes = new Uint8Array(await input.arrayBuffer());
      const raw = new TextDecoder().decode(requestBytes);
      assert.equal(raw.includes("What's BayLeaf?"), false);
      assert.equal(raw.includes('"model"'), false);
      const token = await extractSessionRecoveryToken(context);
      const km = await deriveResponseKeys(token.exportedSecret, token.requestEnc, hexToBytes(nonce));
      const first = await encryptChunk(km, 0, new TextEncoder().encode(plaintext));
      const second = await encryptChunk(km, 1, new TextEncoder().encode(': tail\n\n'));
      if (tamper === 'first') first[0] ^= 1;
      if (tamper === 'tail') second[0] ^= 1;
      const body = new Uint8Array(8 + first.length + second.length);
      new DataView(body.buffer).setUint32(0, first.length);
      body.set(first, 4);
      new DataView(body.buffer).setUint32(4 + first.length, second.length);
      body.set(second, 8 + first.length);
      return new Response(body, { status, headers: { 'Ehbp-Response-Nonce': nonce,
        'X-BayLeaf-Sealed-Relay': 'ciphertext', 'Content-Type': 'text/event-stream', ...headers } });
    };
    assert.equal(await probeSealed(key, signal(), { fetcher, timing }), expected);
    assert.equal(challenges.length, 2);
    assert.equal(posts, badChallenge ? 0 : 1);
    if (status !== 200) assert.equal(timing.snapshot().failed_phase, 'header_validation');
    if (expected === 'ok') {
      const { user_cache_secret, ...body } = prompt;
      assert.deepEqual(body, { model: SEALED_MODEL, messages: [{ role: 'user', content: "What's BayLeaf?" }],
        stream: true, max_tokens: 2048, chat_template_kwargs: { reasoning_effort: 'low' } });
      assert.ok(timing.snapshot().phases.attestation_verify >= 0);
    }
  }
});
