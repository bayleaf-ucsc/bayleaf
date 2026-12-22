// Real V3 discovery and verifier, local responses only. A failed router
// lookup still has to verify the fallback host through BayLeaf.
import assert from 'node:assert/strict';
import { BASE_URL, createSealedClient, sealedFetch } from '../src/sealed.ts';

const requests = [];
const original = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const req = new Request(input, init);
  requests.push(req);
  return new Response('invalid attestation', { status: requests.length === 1 ? 503 : 200 });
};
try {
  const client = createSealedClient({ bearerToken: 'campus', cacheSecret: 'test-device' });
  await assert.rejects(client.ready(), { name: 'AttestationError' });
  const send = sealedFetch(async () => client, () => assert.fail('unverified request counted'));
  await assert.rejects(send(BASE_URL + 'chat/completions', { method: 'POST', body: '{}' }), { name: 'AttestationError' });
  assert.ok(requests.length >= 2);
  const nonces = new Set();
  for (const [i, req] of requests.entries()) {
    const url = new URL(req.url);
    assert.equal(url.origin, 'https://api.bayleaf.dev');
    assert.equal(url.pathname, i ? '/sealed/.well-known/tinfoil-attestation' : '/sealed/router-attestation');
    if (i) assert.equal(url.searchParams.get('enclave'), 'inference.tinfoil.sh');
    const nonce = url.searchParams.get('nonce');
    assert.match(nonce, /^[a-f0-9]{64}$/);
    nonces.add(nonce);
    assert.equal(req.method, 'GET');
    assert.equal(req.redirect, 'error');
    assert.equal(req.headers.has('authorization'), false);
    assert.equal(req.headers.get('Tinfoil-SDK-Version'), '2.1.0');
  }
  assert.equal(nonces.size, requests.length);
} finally { globalThis.fetch = original; }

// Inspect the SDK options and the input to its encrypting fetch in isolation.
import { RouterHTTPClient } from 'tinfoil';
const create = RouterHTTPClient.create;
let verified = true, sent = 0;
RouterHTTPClient.create = async (options) => {
  assert.equal(options.userCacheSecret, 'test-device');
  assert.equal(options.transport.kind, 'ehbp');
  assert.equal(options.transport.proxyURL, 'https://api.bayleaf.dev/sealed');
  return {
    async ensureVerified() {
      return { verifiedFacts: verified ? { codeDigest: 'digest' } : undefined,
        metadata: { verifiedAt: new Date(0) }, steps: [{ layer: 'policy', status: 'passed', message: '' }] };
    },
    async fetch(url, init) {
      assert.equal(url, BASE_URL + 'chat/completions');
      assert.equal(init.headers.get('authorization'), 'Bearer campus');
      sent++;
      return new Response('ok');
    },
  };
};
try {
  const client = createSealedClient({ bearerToken: 'campus', cacheSecret: 'test-device' });
  assert.equal((await client.getVerificationDocument()).releaseDigest, 'digest');
  const send = sealedFetch(async () => client);
  const url = BASE_URL + 'chat/completions';
  await send(url, { method: 'POST', headers: { authorization: 'Bearer placeholder' } });
  for (const target of ['https://other.invalid/', 'https://api.bayleaf.dev/v1/chat/completions'])
    await assert.rejects(send(target), /Refusing/);
  await assert.rejects(send(url, { signal: AbortSignal.abort() }), { name: 'AbortError' });
  verified = false;
  await assert.rejects(send(url), /not verified/);
  assert.equal(sent, 1);
} finally { RouterHTTPClient.create = create; }
console.log('ok V3 relay isolation, failed verification, cache scope, bearer and request guards');
