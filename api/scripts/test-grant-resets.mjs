#!/usr/bin/env node
/** Credential-free checks of grant-resets.mjs: an in-memory SQLite database with the real migrations, no wrangler. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const { run, parseArgs, parseExpiry, normalizeEmails, readRoster, allowedDomain, UsageError } = await import('./grant-resets.mjs');
const check = (label, body) => Promise.resolve(body()).then(() => console.log('PASS ' + label));
const migrations = fileURLToPath(new URL('../migrations/', import.meta.url));

function database() {
  const db = new DatabaseSync(':memory:');
  for (const file of readdirSync(migrations).filter(f => f.endsWith('.sql')).sort()) db.exec(readFileSync(migrations + file, 'utf8'));
  db.prepare('INSERT INTO users(email, created_at, last_active_at) VALUES (?, ?, ?)').run('known@ucsc.edu', 1, 1);
  const calls = [];
  return { db, calls, d1: {
    query: sql => { calls.push(['query', sql]); return db.prepare(sql).all(); },
    execute: sql => { calls.push(['execute', sql]); db.exec(sql); },
  } };
}
const now = Date.parse('2027-06-01T19:00:00Z'); // Tuesday noon Pacific
const quiet = { now, domain: 'ucsc.edu', log: () => {} };

await check('the sign-in domain is read from wrangler.jsonc', () => assert.equal(allowedDomain(), 'ucsc.edu'));

await check('a dry run reads which emails have accounts and writes nothing', async () => {
  const { db, calls, d1 } = database(); const lines = [];
  const result = await run(['--email=Known@UCSC.edu', '--email=new@ucsc.edu', '--expires-in=7d', '--by=agent:test', '--count=2'],
    { ...quiet, d1, log: line => lines.push(line) });
  assert.equal(result.applied, false); assert.equal(result.total, 4);
  assert.deepEqual(calls.map(c => c[0]), ['query']);
  assert.equal(db.prepare('SELECT count(*) AS n FROM quota_resets').get().n, 0);
  const out = lines.join('\n');
  assert.match(out, /Mode: DRY RUN/);
  assert.match(out, /new@ucsc\.edu {2}\(no account yet/);
  assert.doesNotMatch(out, /known@ucsc\.edu {2}\(no account/);
  assert.match(out, /2 people, 4 resets; 1 without an account yet/);
});

await check('--apply writes one row per reset, lowercased, with expiry, grantor and operator-only reason', async () => {
  const { db, calls, d1 } = database();
  const roster = '# CMPM 121\nKnown@ucsc.edu\n\nnew@ucsc.edu\nnew@ucsc.edu\n';
  const lines = [];
  const result = await run(['--roster=roster.txt', '--expires-at=2027-06-14', '--by=amsmith', "--reason=Final week; it's fine", '--apply'],
    { ...quiet, d1, log: line => lines.push(line), readFile: path => { assert.equal(path, 'roster.txt'); return roster; } });
  assert.equal(result.applied, true);
  assert.match(lines.join('\n'), /By: amsmith; a reason is recorded \(operator-only, not printed\)/);
  assert.doesNotMatch(lines.join('\n'), /Final week/, 'the free-text reason stays out of routine output');
  assert.deepEqual(calls.map(c => c[0]), ['query', 'execute']);
  const rows = db.prepare('SELECT * FROM quota_resets ORDER BY email').all();
  assert.deepEqual(rows.map(r => r.email), ['known@ucsc.edu', 'new@ucsc.edu'], 'duplicates collapse');
  for (const row of rows) {
    assert.match(row.id, /^[0-9a-f-]{36}$/);
    assert.equal(row.granted_by, 'amsmith'); assert.equal(row.reason, "Final week; it's fine");
    assert.equal(row.granted_at, now / 1000);
    // The end of Monday 2027-06-14, Pacific: 2027-06-15 00:00 PDT.
    assert.equal(new Date(row.expires_at * 1000).toISOString(), '2027-06-15T07:00:00.000Z');
    assert.equal(row.redeemed_at, null); assert.equal(row.expired_at, null);
  }
});

await check('expiry forms: relative, zoned ISO, a date across the DST change; past, too far or zoneless refused', () => {
  const at = (flag, value) => parseExpiry({ expiresIn: flag === 'in' ? value : null, expiresAt: flag === 'at' ? value : null }, now);
  assert.equal(at('in', '36h'), now / 1000 + 36 * 3600);
  assert.equal(at('in', '2w'), now / 1000 + 14 * 86400);
  assert.equal(at('at', '2027-06-14T23:59:00-07:00'), Date.parse('2027-06-15T06:59:00Z') / 1000);
  assert.equal(new Date(at('at', '2027-11-07') * 1000).toISOString(), '2027-11-08T08:00:00.000Z', 'PST after fall back');
  for (const [flag, value, pattern] of [['in', '0d', /look like/], ['in', '7', /look like/], ['in', '367d', /at most 366 days/],
    ['at', '2027-05-01', /future/], ['at', '2027-06-14T23:59:00', /with a zone/], ['at', '2027-02-30', /real date/],
    ['at', '2027-02-30T12:00:00Z', /not a valid time/], ['at', '2027-06-01T19:00:00.500Z', /future/]])
    assert.throws(() => at(flag, value), pattern);
});

await check('arguments: exactly one target and one expiry, --by required, bounded count and reason', () => {
  const base = ['--email=a@ucsc.edu', '--expires-in=7d', '--by=amsmith'];
  assert.equal(parseArgs(base).count, 1);
  assert.equal(parseArgs(base).apply, false, 'dry run by default');
  for (const [argv, pattern] of [
    [['--expires-in=7d', '--by=x'], /--email/], [[...base, '--roster=r.txt'], /not both/],
    [['--email=a@ucsc.edu', '--by=x'], /exactly one of --expires-in/], [[...base, '--expires-at=2027-06-14'], /exactly one/],
    [['--email=a@ucsc.edu', '--expires-in=7d'], /--by/], [[...base, '--count=0'], /1 to 20/], [[...base, '--count=21'], /1 to 20/],
    [[...base, '--reason=' + 'x'.repeat(501)], /at most 500/], [[...base, '--reason=a\nb'], /one line/], [[...base, '--force'], /Unknown/],
  ]) assert.throws(() => parseArgs(argv), e => e instanceof UsageError && pattern.test(e.message), argv.join(' '));
});

await check('emails outside the sign-in domain or malformed stop the whole run; rosters skip comments', () => {
  assert.deepEqual(readRoster('# x\n a@ucsc.edu \n\n#b@ucsc.edu\n'), ['a@ucsc.edu']);
  assert.throws(() => normalizeEmails(['a@ucsc.edu', 'b@gmail.com'], 'ucsc.edu'), /outside the sign-in domain/);
  assert.throws(() => normalizeEmails(["x'@ucsc.edu"], 'ucsc.edu'), /Not an email/);
  assert.throws(() => normalizeEmails(['a@ucsc.edu.evil.test'], 'ucsc.edu'), /outside/);
});

await check('without a readable sign-in domain, nothing is granted', async () => {
  const { calls, d1 } = database();
  await assert.rejects(run(['--email=a@ucsc.edu', '--expires-in=7d', '--by=x'], { ...quiet, d1, domain: null }), /ALLOWED_EMAIL_DOMAIN/);
  assert.equal(calls.length, 0);
});

await check('a large roster is read in chunks', async () => {
  const { calls, d1 } = database();
  const roster = Array.from({ length: 250 }, (_, i) => `s${i}@ucsc.edu`).join('\n');
  await run(['--roster=r', '--expires-in=7d', '--by=x'], { ...quiet, d1, readFile: () => roster });
  assert.equal(calls.filter(c => c[0] === 'query').length, 3);
});

await check('as a CLI, a usage error exits 2 before touching D1', () => {
  const script = fileURLToPath(new URL('./grant-resets.mjs', import.meta.url));
  const cli = spawnSync(process.execPath, [script, '--email=a@ucsc.edu', '--expires-in=7d'], { encoding: 'utf8' });
  assert.equal(cli.status, 2); assert.match(cli.stderr, /--by/); assert.equal(cli.stdout, '');
});

console.log('All grant-resets checks passed; in-memory SQLite, no wrangler or production access.');
