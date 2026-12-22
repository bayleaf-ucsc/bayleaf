// Operator-only verification. No credentials, content, or raw errors in output.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Verifier } from '@tinfoilsh/verifier';
import { verifiedRouter } from './index.mjs';

export async function qualifySealedAttestation() {
  const signal = AbortSignal.timeout(25000);
  let copy, nonce;
  const router = await verifiedRouter(signal, () => assert.fail('unexpected inference'), async (input, init) => {
    const response = await fetch(input, init);
    const url = new URL(input);
    if (url.pathname.endsWith('/router-attestation') && response.status === 200) {
      copy = response.clone();
      nonce = Buffer.from(url.searchParams.get('nonce'), 'hex');
    }
    return response;
  });
  await router.close();
  const bytes = new Uint8Array(await copy.arrayBuffer());
  const verifier = await Verifier.create();
  const name = 'tinfoilsh/confidential-model-router';
  const pin = { repo: name, project: name };
  await verifier.verifyV3(bytes, nonce, pin);
  console.log(JSON.stringify({ sealed_attestation: 'verified' }));
  const wrong = Uint8Array.from(nonce);
  wrong[0] ^= 1;
  await assert.rejects(verifier.verifyV3(bytes, wrong, pin));
  console.log(JSON.stringify({ mutation: 'nonce', rejected: true }));
  const doc = JSON.parse(new TextDecoder().decode(bytes));
  const encode = value => new TextEncoder().encode(JSON.stringify(value));
  await verifier.verifyV3(encode(doc), nonce, pin);
  for (const field of ['challenge', 'cpu_evidence', 'crypto_material', 'collateral']) {
    assert.ok(Object.hasOwn(doc, field));
    const changed = { ...doc };
    delete changed[field];
    await assert.rejects(verifier.verifyV3(encode(changed), nonce, pin));
    console.log(JSON.stringify({ mutation: field, rejected: true }));
  }
}

/** Local workerd or deployed endpoint; fresh GET and HEAD, with anonymous denial. */
export async function qualifySealedHTTP(target = 'https://probe.bayleaf.dev', password) {
  if (!password) {
    const secrets = JSON.parse(await readFile(new URL('worker.secrets.json', import.meta.url), 'utf8'));
    password = secrets.PROBE_PASSWORD;
  }
  assert.ok(password);
  for (const method of ['GET', 'HEAD']) {
    const denied = await fetch(`${target}/api/sealed`, { method, redirect: 'manual', signal: AbortSignal.timeout(10000) });
    assert.equal(denied.status, 401);
    assert.equal(denied.headers.get('server-timing'), null);
    await denied.body?.cancel();
    const start = performance.now();
    const response = await fetch(`${target}/api/sealed`, {
      method, redirect: 'manual', signal: AbortSignal.timeout(35000),
      headers: { Authorization: `Basic ${btoa(`probe:${password}`)}` },
    });
    const result = response.headers.get('x-bayleaf-probe-result');
    console.log(JSON.stringify({ layer: 'sealed', method, status: response.status, result,
      elapsed_ms: Math.round(performance.now() - start),
      timing: response.headers.get('server-timing'), events: response.headers.get('x-bayleaf-probe-events') }));
    assert.equal(response.status, 200);
    assert.equal(result, 'ok');
    assert.equal(response.headers.get('x-bayleaf-probe-metrics-version'), '2');
    assert.equal(response.headers.get('cache-control'), 'no-store');
    if (method === 'HEAD') assert.equal(await response.text(), '');
    else {
      const body = await response.json();
      assert.equal(body.layer, 'sealed');
      assert.equal(body.result, 'ok');
      assert.equal(body.version, 2);
      assert.ok(body.metrics.phases.attestation_verify >= 0);
      assert.ok(body.metrics.phases.response_decrypt >= 0);
      assert.ok(body.metrics.events.eof >= body.metrics.events.done);
      assert.ok(Math.abs(body.metrics.total - body.metrics.accounted - body.metrics.unaccounted) < 0.1);
      assert.equal(Object.hasOwn(body, 'content'), false);
    }
  }
}
