#!/usr/bin/env node
/** Credential-free checks of spend-limits.mjs: stubbed fetch, no OpenRouter or D1 calls. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const sent = [];
globalThis.fetch = async (url, init = {}) => {
  sent.push({ url, method: init.method ?? 'GET', body: init.body ? JSON.parse(init.body) : null });
  return Response.json({ data: { hash: 'synthetic-hash' }, key: 'synthetic-secret' });
};
const { parseArgs, buildPlan, isCurrent, patchKeyLimit, createKeyAtLimit } = await import('./spend-limits.mjs');
const check = (label, run) => Promise.resolve(run()).then(() => console.log('PASS ' + label));

await check('importing runs nothing', () => assert.equal(sent.length, 0));

await check('--reset defaults to daily and accepts weekly and monthly', () => {
  assert.equal(parseArgs(['--from=5', '--limit=10']).reset, 'daily');
  assert.equal(parseArgs(['--from=5', '--limit=50', '--reset=weekly']).reset, 'weekly');
  assert.equal(parseArgs(['--roster=r.txt', '--limit=50', '--reset=monthly']).reset, 'monthly');
});

await check('an invalid --reset exits 2 before any network call', () => {
  const script = fileURLToPath(new URL('./spend-limits.mjs', import.meta.url));
  const run = spawnSync(process.execPath, [script, '--from=5', '--limit=50', '--reset=hourly'], { encoding: 'utf8' });
  assert.equal(run.status, 2);
  assert.match(run.stderr, /--reset must be one of daily, weekly, monthly, got hourly/);
  assert.equal(run.stdout, '');
});

await check('invoked through a symlink, the CLI still runs (and still refuses a bad --reset)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'spend-limits-'));
  try {
    const link = join(dir, 'spend-limits.mjs');
    symlinkSync(fileURLToPath(new URL('./spend-limits.mjs', import.meta.url)), link);
    const run = spawnSync(process.execPath, [link, '--from=5', '--limit=50', '--reset=hourly'], { encoding: 'utf8' });
    assert.equal(run.status, 2, 'main() ran; a skipped main() would exit 0');
    assert.match(run.stderr, /--reset must be one of/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

await check('PATCH and create send the chosen limit_reset', async () => {
  await patchKeyLimit('synthetic-auth', 'abc', 50, 'weekly');
  await createKeyAtLimit('synthetic-auth', 'BayLeaf API for a@example.test', 50, 'weekly');
  assert.deepEqual(sent.map(r => [r.method, r.url.replace('https://openrouter.ai/api/v1', ''), r.body]), [
    ['PATCH', '/keys/abc', { limit: 50, limit_reset: 'weekly' }],
    ['POST', '/keys', { name: 'BayLeaf API for a@example.test', limit: 50, limit_reset: 'weekly' }],
  ]);
});

await check('PATCH retries an OpenRouter 429 and then succeeds; create never retries', async () => {
  const real = globalThis.fetch, calls = [];
  let throttle = 2;
  globalThis.fetch = async (url, init = {}) => {
    calls.push(init.method ?? 'GET');
    if (throttle-- > 0) return Response.json({ error: { code: 429 } }, { status: 429 });
    return Response.json({ data: { hash: 'h' }, key: 'k' });
  };
  try {
    await patchKeyLimit('synthetic-auth', 'abc', 50, 'weekly', { baseMs: 1 });
    assert.deepEqual(calls, ['PATCH', 'PATCH', 'PATCH']);
    throttle = 1; calls.length = 0;
    await assert.rejects(createKeyAtLimit('synthetic-auth', 'BayLeaf API for a@example.test', 50, 'weekly'), /429/);
    assert.deepEqual(calls, ['POST']);
  } finally { globalThis.fetch = real; }
});

await check('a key at the target dollars but another period still needs a change', () => {
  const args = parseArgs(['--from=50', '--limit=50', '--reset=weekly']);
  assert.equal(isCurrent({ limit: 50, limit_reset: 'daily' }, args), false);
  assert.equal(isCurrent({ limit: 50, limit_reset: 'weekly' }, args), true);
  assert.equal(isCurrent({ limit: 25, limit_reset: 'weekly' }, args), false);
});

await check('--from selects active per-user keys by dollars, whatever their period', () => {
  const key = (email, limit, limit_reset, hash) => ({ name: `BayLeaf API for ${email}`, limit, limit_reset, hash, disabled: false });
  const keys = [key('a@example.test', 5, 'daily', 'ha'), key('b@example.test', 5, 'weekly', 'hb'), key('c@example.test', 10, 'daily', 'hc'),
    { name: 'BayLeaf OWUI', limit: 5, limit_reset: 'daily', hash: 'hs', disabled: false }];
  const byName = new Map(keys.map(k => [k.name, [k]]));
  const d1 = new Map(['a', 'b', 'c'].map(x => [`${x}@example.test`, { revoked: 0, or_key_hash: 'h' + x }]));
  const plan = buildPlan(parseArgs(['--from=5', '--limit=50', '--reset=weekly']), byName, d1);
  assert.deepEqual(plan.map(p => [p.email, p.action]),
    [['a@example.test', 'BUMP'], ['b@example.test', 'BUMP'], ['BayLeaf OWUI', 'SKIP']]);
});

console.log(`All spend-limits checks passed; ${sent.length} stubbed requests, no live traffic.`);
