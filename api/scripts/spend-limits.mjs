#!/usr/bin/env node
/**
 * Operator tool for BayLeaf API spend limits.
 *
 * OpenRouter is the system of record for a key's cap: the worker stamps
 * the global `SPENDING_LIMIT_DOLLARS` at creation time (openrouter.ts
 * createKey) and never mirrors the limit into D1. Adjusting an individual or a
 * cohort's cap is therefore an OR-side operation, which is what this script
 * does. It is the only tool that should be doing it.
 *
 * Corollary worth internalizing before you use this: limits set here are not
 * durable across key re-creation. If a user's OR key is ever self-healed, the
 * new key carries the global default again. Dashboard revoke/re-provision does
 * not recreate the provider key: it rotates only the BayLeaf token and retains
 * provider-side spend state. Re-run this script after a genuine self-heal;
 * nothing will alert you.
 *
 * ── Selecting who to act on (exactly one required) ────────────────
 *
 *   --roster=<file>   One email per line; blank lines and #-comments ignored.
 *                     Targets a known cohort, e.g. a course roster.
 *   --from=<n>        Every active key currently capped at $n (any reset
 *                     period). Use this to sweep the whole platform after
 *                     changing the global default in wrangler.jsonc.
 *
 * ── Reset period ──────────────────────────────────────────────────
 *
 *   --reset=daily|weekly|monthly   OpenRouter `limit_reset` to set (default
 *                     daily, as before). A key at the target dollars but a
 *                     different period is changed, not reported "ok". With
 *                     BayLeaf allowances on (issue #194), OpenRouter caps become
 *                     a weekly circuit breaker, e.g. --from=5 --limit=50
 *                     --reset=weekly.
 *
 * ── What happens per target ───────────────────────────────────────
 *
 *   BUMP      The user has both an OR key and an active D1 row. PATCH the cap.
 *   PROVISION (roster mode only) Neither exists. Create the OR key at the
 *             target cap, mint a sk-bayleaf- token, and emit a D1 INSERT. This
 *             is the "budget before first login" path: on the user's first
 *             sign-in, GET /dashboard finds the row and renders the key card
 *             with their token already waiting.
 *   SKIP      A half-state this script refuses to guess at (OR key with no D1
 *             row, a revoked row, or a row whose OR key is gone). Reported so
 *             you can decide; a missing OR key heals itself next dashboard load.
 *
 * ── Usage ─────────────────────────────────────────────────────────
 *
 *   node scripts/spend-limits.mjs --roster=roster.txt --limit=10
 *   node scripts/spend-limits.mjs --from=5 --limit=10 --apply
 *   node scripts/spend-limits.mjs --from=5 --limit=50 --reset=weekly
 *
 * Dry run unless you pass --apply. Credentials come from
 * OPENROUTER_MAINTENANCE_KEY (api/.env or the environment).
 *
 * D1 writes are never executed here. Pending INSERTs go to a 0600 file and the
 * wrangler command is printed, so an OpenRouter key secret never lands in your
 * shell history or in `ps` output.
 */

import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const OPENROUTER_API = 'https://openrouter.ai/api/v1';
const API_DIR = join(dirname(new URL(import.meta.url).pathname), '..');
const KEY_NAME_TEMPLATE = 'BayLeaf API for $email'; // must match wrangler.jsonc
const D1_DATABASE = 'bayleaf-keys';

// ── env / args ───────────────────────────────────────────────────

function loadDotEnv() {
  try {
    for (const line of readFileSync(join(API_DIR, '.env'), 'utf-8').split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq < 0) continue;
      const key = trimmed.slice(0, eq).trim();
      if (!(key in process.env)) process.env[key] = trimmed.slice(eq + 1).trim();
    }
  } catch {}
}

function die(msg) {
  console.error(msg);
  process.exit(2);
}

export const RESETS = ['daily', 'weekly', 'monthly'];
const PER = { daily: 'day', weekly: 'week', monthly: 'month' };
/** "$5/day", or "$5 (no reset)" for a key without a period. */
const cap = (limit, reset) => `$${limit}${PER[reset] ? '/' + PER[reset] : ` (${reset ?? 'no'} reset)`}`;

export function parseArgs(argv) {
  const args = { roster: null, from: null, limit: null, reset: 'daily', apply: false };
  for (const arg of argv) {
    if (arg === '--apply') args.apply = true;
    else if (arg.startsWith('--reset=')) args.reset = arg.slice('--reset='.length);
    else if (arg.startsWith('--roster=')) args.roster = arg.slice('--roster='.length);
    else if (arg.startsWith('--from=')) args.from = parseFloat(arg.slice('--from='.length));
    else if (arg.startsWith('--limit=')) args.limit = parseFloat(arg.slice('--limit='.length));
    else die(`Unknown argument: ${arg}`);
  }
  if (!(args.limit > 0)) die('Required: --limit=<dollars>  (positive number)');
  if (!RESETS.includes(args.reset)) die(`--reset must be one of ${RESETS.join(', ')}, got ${args.reset}`);
  if ((args.roster === null) === (args.from === null)) {
    die('Required: exactly one of --roster=<file> or --from=<dollars>');
  }
  if (args.from !== null && !(args.from >= 0)) die(`--from must be a number, got ${args.from}`);
  return args;
}

const readRoster = (path) =>
  readFileSync(path, 'utf-8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));

// ── OpenRouter ───────────────────────────────────────────────────

const keyName = (email) => KEY_NAME_TEMPLATE.replace('$email', email);

/** Recover the email from a key name, or null if it doesn't match the template. */
function emailFromKeyName(name) {
  const [prefix, suffix] = KEY_NAME_TEMPLATE.split('$email');
  if (!name.startsWith(prefix) || !name.endsWith(suffix)) return null;
  return name.slice(prefix.length, name.length - suffix.length) || null;
}

async function listAllKeys(auth) {
  const keys = [];
  let offset = 0;
  const pageSize = 100;
  while (true) {
    const res = await fetchRetrying(`${OPENROUTER_API}/keys?offset=${offset}&limit=${pageSize}`, {
      headers: { Authorization: `Bearer ${auth}`, 'Content-Type': 'application/json' },
    });
    if (!res.ok) throw new Error(`list keys: ${res.status} ${await res.text()}`);
    const batch = (await res.json()).data ?? [];
    keys.push(...batch);
    if (batch.length < pageSize) break;
    offset += pageSize;
  }
  return keys;
}

/**
 * fetch, retried on 429 for idempotent calls (list, PATCH). A whole-platform
 * sweep trips OpenRouter's management rate limit after about 140 PATCHes.
 * Never used for key creation, which is not idempotent.
 */
export async function fetchRetrying(url, init, { attempts = 5, baseMs = 2000 } = {}) {
  for (let i = 1; ; i++) {
    const res = await fetch(url, init);
    if (res.status !== 429 || i >= attempts) return res;
    const after = Number(res.headers?.get?.('retry-after'));
    await new Promise((r) => setTimeout(r, Number.isFinite(after) && after > 0 ? after * 1000 : baseMs * 2 ** (i - 1)));
  }
}

export async function patchKeyLimit(auth, hash, newLimit, reset, retry) {
  const res = await fetchRetrying(`${OPENROUTER_API}/keys/${hash}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ limit: newLimit, limit_reset: reset }),
  }, retry);
  if (!res.ok) throw new Error(`patch ${hash}: ${res.status} ${await res.text()}`);
}

export async function createKeyAtLimit(auth, name, newLimit, reset) {
  const res = await fetch(`${OPENROUTER_API}/keys`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, limit: newLimit, limit_reset: reset }),
  });
  if (!res.ok) throw new Error(`create ${name}: ${res.status} ${await res.text()}`);
  const result = await res.json();
  const data = result.data ?? result;
  const secret = result.key ?? data.key;
  if (!secret) throw new Error(`create ${name}: response carried no key secret`);
  return { hash: data.hash, secret };
}

// ── D1 (read-only here; writes are emitted as SQL) ───────────────

/** email -> row status and current OpenRouter hash, for every user. */
function readD1Rows() {
  const out = execFileSync(
    'npx',
    ['wrangler', 'd1', 'execute', D1_DATABASE, '--remote', '--json',
      '--command', 'SELECT email, revoked, or_key_hash FROM user_keys'],
    { cwd: API_DIR, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] },
  );
  return new Map(JSON.parse(out)[0].results.map((r) => [r.email, r]));
}

/** sk-bayleaf- + 32 hex chars. Mirrors utils/token.ts generateBayleafToken(). */
const generateBayleafToken = () => 'sk-bayleaf-' + randomBytes(16).toString('hex');

const sqlQuote = (s) => `'${String(s).replace(/'/g, "''")}'`;

// ── planning ─────────────────────────────────────────────────────

/**
 * Decide what to do for each target. Roster mode drives from a list of emails
 * (so a missing key means PROVISION); --from mode drives from the keys that
 * already exist (so PROVISION can never arise).
 */
export function buildPlan(args, orKeysByName, d1) {
  if (args.roster !== null) {
    return readRoster(args.roster).map((email) => {
      const matches = orKeysByName.get(keyName(email)) ?? [];
      const row = d1.get(email);
      if (matches.length > 1) return { email, action: 'SKIP', why: `${matches.length} OR keys share this name; reconcile by hash first` };
      const or = matches[0];
      if (or && row?.revoked === 0 && row.or_key_hash === or.hash) return { email, action: 'BUMP', or };
      if (!or && !row) return { email, action: 'PROVISION' };
      const why = or
        ? (row?.revoked === 1 ? 'OR key exists but D1 row is revoked' : row ? 'OR hash does not match D1' : 'OR key exists but no D1 row')
        : 'D1 row exists but no OR key (heals on next dashboard load)';
      return { email, action: 'SKIP', why };
    });
  }

  const plan = [];
  for (const matches of orKeysByName.values()) for (const or of matches) {
    if (or.disabled || or.limit !== args.from) continue;
    const email = emailFromKeyName(or.name);
    if (!email) {
      // Service keys like "BayLeaf OWUI" don't map to a user; never touch them
      // implicitly. Change those by hand if you mean to.
      plan.push({ email: or.name, action: 'SKIP', why: 'not a per-user key' });
      continue;
    }
    const row = d1.get(email);
    plan.push(
      matches.length > 1
        ? { email, action: 'SKIP', why: `${matches.length} OR keys share this name; reconcile by hash first` }
        : row?.revoked === 0 && row.or_key_hash === or.hash
          ? { email, action: 'BUMP', or }
          : { email, action: 'SKIP', why: row ? 'OR hash does not match active D1 row' : 'no D1 row' },
    );
  }
  return plan.sort((a, b) => a.email.localeCompare(b.email));
}

/** A key needs no change only when both the dollars and the reset period match. */
export const isCurrent = (or, args) => or.limit === args.limit && or.limit_reset === args.reset;

// ── main ─────────────────────────────────────────────────────────

async function main() {
  loadDotEnv();
  const args = parseArgs(process.argv.slice(2));
  const auth = process.env.OPENROUTER_MAINTENANCE_KEY;
  if (!auth) die('Set OPENROUTER_MAINTENANCE_KEY or put it in api/.env');

  console.log(
    args.roster !== null
      ? `Targets: roster ${args.roster}`
      : `Targets: all active per-user keys currently capped at $${args.from}`,
  );
  console.log(`Target cap: ${cap(args.limit, args.reset)}`);
  console.log(args.apply ? 'Mode: APPLY\n' : 'Mode: DRY RUN (pass --apply to mutate)\n');

  const orKeysByName = new Map();
  for (const k of await listAllKeys(auth)) {
    if (!k.name || k.disabled) continue;
    const matches = orKeysByName.get(k.name) ?? [];
    matches.push(k);
    orKeysByName.set(k.name, matches);
  }
  const d1 = readD1Rows();
  console.log(`OpenRouter: ${orKeysByName.size} named key(s). D1: ${d1.size} row(s).\n`);

  const plan = buildPlan(args, orKeysByName, d1);
  if (plan.length === 0) {
    console.log('Nothing selected. Done.');
    return;
  }

  const inserts = [];
  for (const item of plan) {
    if (item.action === 'SKIP') {
      console.log(`  SKIP      ${item.email} — ${item.why}`);
    } else if (item.action === 'BUMP') {
      const cur = cap(item.or.limit, item.or.limit_reset), next = cap(args.limit, args.reset);
      if (isCurrent(item.or, args)) {
        console.log(`  ok        ${item.email} — already ${cur}`);
      } else if (!args.apply) {
        console.log(`  BUMP      ${item.email} — ${cur} → ${next}`);
      } else {
        try {
          await patchKeyLimit(auth, item.or.hash, args.limit, args.reset);
          console.log(`  BUMP    ✓ ${item.email} — ${cur} → ${next}`);
        } catch (e) {
          console.error(`  BUMP    ✗ ${item.email} — ${e.message}`);
        }
      }
    } else if (!args.apply) {
      console.log(`  PROVISION ${item.email} — create OR key at ${cap(args.limit, args.reset)} + D1 row`);
    } else {
      try {
        const { hash, secret } = await createKeyAtLimit(auth, keyName(item.email), args.limit, args.reset);
        inserts.push(
          'INSERT INTO user_keys (email, bayleaf_token, or_key_hash, or_key_secret) VALUES (' +
            [item.email, generateBayleafToken(), hash, secret].map(sqlQuote).join(', ') + ');',
        );
        console.log(`  PROVISION ✓ ${item.email} — OR key created at ${cap(args.limit, args.reset)} (D1 insert pending)`);
      } catch (e) {
        console.error(`  PROVISION ✗ ${item.email} — ${e.message}`);
      }
    }
  }

  const counts = plan.reduce((a, p) => ((a[p.action] = (a[p.action] ?? 0) + 1), a), {});
  console.log(`\nPlan: ${JSON.stringify(counts)}`);

  if (inserts.length === 0) {
    if (!args.apply) console.log('Dry run complete. Nothing was changed.');
    return;
  }

  const sqlPath = join(process.env.TMPDIR ?? '/tmp', `bayleaf-provision-${Date.now()}.sql`);
  writeFileSync(sqlPath, inserts.join('\n') + '\n', { mode: 0o600 });

  console.log(`\nOpenRouter keys are created but NOT yet mapped in D1.`);
  console.log(`${inserts.length} INSERT(s) written to:\n  ${sqlPath}\n`);
  console.log(`Finish the provision by running, from api/:`);
  console.log(`  npx wrangler d1 execute ${D1_DATABASE} --remote --file=${sqlPath}`);
  console.log(`\nThen delete it:\n  rm ${sqlPath}`);
}

// Importable for credential-free checks (scripts/test-spend-limits.mjs); runs only as a CLI.
// Real paths on both sides, so invoking through a symlink still runs main().
const realPath = (path) => { try { return realpathSync(path); } catch { return path; } };
if (process.argv[1] && realPath(fileURLToPath(import.meta.url)) === realPath(process.argv[1])) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
