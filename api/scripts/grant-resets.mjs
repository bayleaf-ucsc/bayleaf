#!/usr/bin/env node
/**
 * Operator tool: grant allowance resets (issue #194, part 4).
 *
 * A reset lets a person empty both of their dollar meters (the 5-hour session
 * and the week) once, before it expires. Only the person can redeem it, on the
 * API dashboard; this script only writes `quota_resets` rows in D1. Operators
 * and their agents use it, for one person or a course roster, before or after
 * those people first sign in.
 *
 * ── Who (exactly one) ─────────────────────────────────────────────
 *
 *   --email=<addr>    One person; repeat the flag for a few.
 *   --roster=<file>   One email per line; blank lines and #-comments ignored.
 *
 * ── Until when (exactly one) ──────────────────────────────────────
 *
 *   --expires-in=<n>h|d|w      From now, e.g. 36h, 7d, 2w (at most 366 days).
 *   --expires-at=<when>        An ISO time with a zone (2027-06-14T23:59:00-07:00
 *                              or ...Z), or a date (2027-06-14): the end of that
 *                              day, Pacific time.
 *
 * ── Recorded with each grant ──────────────────────────────────────
 *
 *   --by=<label>      Required: who is granting, e.g. amsmith or agent:claude.
 *   --reason=<text>   Optional. Operator-only: never shown to the person, on the
 *                     dashboard or in /usage, and not printed by this script
 *                     (read it from D1 when needed). Do not put secrets in it.
 *   --count=<n>       Resets per person, 1 to 20 (default 1), each its own row.
 *
 * ── Where ─────────────────────────────────────────────────────────
 *
 *   Production D1 (bayleaf-keys, --remote) by default; --local for wrangler dev.
 *   Dry run unless --apply. The dry run reads which emails already have an
 *   account (`users`), to catch typos; unknown emails are still granted, so a
 *   roster can be granted before the term starts.
 *
 *   node scripts/grant-resets.mjs --email=slug@ucsc.edu --expires-in=7d --by=amsmith
 *   node scripts/grant-resets.mjs --roster=cmpm121.txt --expires-at=2027-06-14 \
 *     --by=amsmith --reason="CMPM 121 final project week" --apply
 *
 * Rows are kept as the audit log (granted, redeemed, expired) while the account
 * exists; account retirement deletes them.
 */

import { readFileSync, realpathSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const API_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const D1_DATABASE = 'bayleaf-keys';
const MAX_DAYS = 366, MAX_COUNT = 20, MAX_REASON = 500, MAX_BY = 100;
const DAY = 86400;
const QUERY_CHUNK = 100;

export class UsageError extends Error {}
const usage = message => { throw new UsageError(message); };

/** The deployment's sign-in domain, so a grant can only reach a possible account. */
export function allowedDomain() {
  const match = readFileSync(join(API_DIR, 'wrangler.jsonc'), 'utf8').match(/"ALLOWED_EMAIL_DOMAIN":\s*"([^"]+)"/);
  return match ? match[1].toLowerCase() : null;
}

const CONTROL = /[\u0000-\u001f\u007f]/;

/** Midnight at the start of a calendar day in America/Los_Angeles, as epoch ms. */
function pacificMidnight(y, m, d) {
  const zone = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const target = Date.UTC(y, m - 1, d);
  let t = target;
  for (let i = 0; i < 3; i++) {
    const p = Object.fromEntries(zone.formatToParts(t).map(x => [x.type, +x.value]));
    const next = target - (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - t);
    if (next === t) break;
    t = next;
  }
  return t;
}

/** Expiry in epoch seconds from --expires-in or --expires-at. */
export function parseExpiry({ expiresIn, expiresAt }, now) {
  let ms;
  if (expiresIn !== null) {
    const m = /^([1-9]\d*)([hdw])$/.exec(expiresIn);
    if (!m) usage(`--expires-in must look like 36h, 7d or 2w, got ${expiresIn}`);
    ms = now + Number(m[1]) * { h: 3600, d: DAY, w: 7 * DAY }[m[2]] * 1000;
  } else {
    const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(expiresAt);
    if (date) {
      const [y, mo, d] = date.slice(1).map(Number);
      if (new Date(Date.UTC(y, mo - 1, d)).toISOString().slice(0, 10) !== expiresAt) usage(`--expires-at is not a real date: ${expiresAt}`);
      ms = pacificMidnight(y, mo, d + 1); // the end of that day, Pacific
    } else {
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(expiresAt))
        usage(`--expires-at needs a date (2027-06-14) or an ISO time with a zone (2027-06-14T23:59:00-07:00), got ${expiresAt}`);
      ms = Date.parse(expiresAt);
      const day = expiresAt.slice(0, 10), [y, mo, d] = day.split('-').map(Number);
      if (!Number.isFinite(ms) || new Date(Date.UTC(y, mo - 1, d)).toISOString().slice(0, 10) !== day)
        usage(`--expires-at is not a valid time: ${expiresAt}`);
    }
  }
  if (Math.floor(ms / 1000) <= Math.floor(now / 1000)) usage('The expiry must be in the future.');
  if (ms > now + MAX_DAYS * DAY * 1000) usage(`The expiry must be at most ${MAX_DAYS} days away.`);
  return Math.floor(ms / 1000);
}

export function parseArgs(argv) {
  const args = { emails: [], roster: null, expiresIn: null, expiresAt: null, by: null, reason: null, count: 1, local: false, apply: false };
  for (const arg of argv) {
    const [flag, ...rest] = arg.split('='), value = rest.join('=');
    if (arg === '--apply') args.apply = true;
    else if (arg === '--local') args.local = true;
    else if (flag === '--email' && rest.length) args.emails.push(value);
    else if (flag === '--roster' && rest.length) args.roster = value;
    else if (flag === '--expires-in' && rest.length) args.expiresIn = value;
    else if (flag === '--expires-at' && rest.length) args.expiresAt = value;
    else if (flag === '--by' && rest.length) args.by = value.trim();
    else if (flag === '--reason' && rest.length) args.reason = value.trim() || null;
    else if (flag === '--count' && rest.length) args.count = /^\d+$/.test(value) ? Number(value) : NaN;
    else usage(`Unknown argument: ${arg}`);
  }
  if ((args.emails.length > 0) === (args.roster !== null)) usage('Required: --email=<addr> (repeatable) or --roster=<file>, not both');
  if ((args.expiresIn === null) === (args.expiresAt === null)) usage('Required: exactly one of --expires-in=<7d> or --expires-at=<date or time>');
  if (!args.by || args.by.length > MAX_BY || CONTROL.test(args.by)) usage(`Required: --by=<who is granting>, at most ${MAX_BY} characters`);
  if (args.reason !== null && (args.reason.length > MAX_REASON || CONTROL.test(args.reason)))
    usage(`--reason must be one line of at most ${MAX_REASON} characters`);
  if (!Number.isInteger(args.count) || args.count < 1 || args.count > MAX_COUNT) usage(`--count must be 1 to ${MAX_COUNT}`);
  return args;
}

/** Roster text to emails: blank lines and #-comments ignored. */
export const readRoster = text => text.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));

/** Normalize, validate against the sign-in domain, and de-duplicate. Any bad line stops the run. */
export function normalizeEmails(raw, domain) {
  const seen = new Set();
  for (const line of raw) {
    const email = line.toLowerCase();
    if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+$/.test(email)) usage(`Not an email address: ${line}`);
    if (domain && !email.endsWith('@' + domain)) usage(`${line} is outside the sign-in domain ${domain}`);
    seen.add(email);
  }
  if (seen.size === 0) usage('No emails to grant.');
  return [...seen].sort();
}

const sqlQuote = s => s === null ? 'NULL' : `'${String(s).replace(/'/g, "''")}'`;

/** One INSERT per reset, in one file: wrangler runs a file as one batch. */
export function insertSql(emails, args, grantedAt, expiresAt, id = randomUUID) {
  const rows = [];
  for (const email of emails) for (let i = 0; i < args.count; i++)
    rows.push(`INSERT INTO quota_resets (id, email, granted_by, reason, granted_at, expires_at) VALUES (${
      [id(), email, args.by, args.reason].map(sqlQuote).join(', ')}, ${grantedAt}, ${expiresAt});`);
  return rows.join('\n') + '\n';
}

/** D1 through wrangler. `query` reads; `execute` runs a SQL file's statements. */
export function wranglerD1(local) {
  const base = ['wrangler', 'd1', 'execute', D1_DATABASE, local ? '--local' : '--remote'];
  const run = extra => execFileSync('npx', [...base, ...extra], { cwd: API_DIR, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  return {
    query: sql => JSON.parse(run(['--json', '--command', sql]))[0].results,
    execute: sql => {
      // A file keeps the inserts within argument limits and out of `ps` output.
      const path = join(tmpdir(), `bayleaf-resets-${randomUUID()}.sql`);
      writeFileSync(path, sql, { mode: 0o600 });
      try { run(['--yes', `--file=${path}`]); } finally { unlinkSync(path); }
    },
  };
}

/** The whole CLI, with D1, clock and output injectable for credential-free tests. */
export async function run(argv, { d1 = null, now = Date.now(), log = console.log, domain = allowedDomain(), readFile = p => readFileSync(p, 'utf8') } = {}) {
  const args = parseArgs(argv);
  if (!domain) usage('Could not read ALLOWED_EMAIL_DOMAIN from wrangler.jsonc; refusing to grant to unchecked emails.');
  const expiresAt = parseExpiry(args, now);
  const emails = normalizeEmails(args.roster !== null ? readRoster(readFile(args.roster)) : args.emails, domain);
  const db = d1 ?? wranglerD1(args.local);
  // Validated above (letters, digits and ._%+-@ only), so quoting is safe here.
  // In chunks, to stay within command-line and statement limits for a large roster.
  const known = new Set();
  for (let i = 0; i < emails.length; i += QUERY_CHUNK)
    for (const r of db.query(`SELECT email FROM users WHERE email IN (${emails.slice(i, i + QUERY_CHUNK).map(sqlQuote).join(', ')})`)) known.add(r.email);
  const expiry = new Date(expiresAt * 1000);
  log(`Target: ${args.local ? 'local' : 'production'} D1 (${D1_DATABASE})`);
  log(`Expires: ${expiry.toISOString()} (${expiry.toLocaleString('en-US', { timeZone: 'America/Los_Angeles', dateStyle: 'medium', timeStyle: 'short' })} Pacific)`);
  // The reason is stored for operators but never printed: this output is often
  // pasted into chats, issues and agent transcripts alongside a roster.
  log(`By: ${args.by}${args.reason ? '; a reason is recorded (operator-only, not printed)' : ''}`);
  log(args.apply ? 'Mode: APPLY\n' : 'Mode: DRY RUN (pass --apply to write)\n');
  for (const email of emails)
    log(`  ${args.count} reset${args.count === 1 ? '' : 's'}  ${email}${known.has(email) ? '' : '  (no account yet: granted for their first sign-in)'}`);
  const total = emails.length * args.count;
  log(`\n${emails.length} ${emails.length === 1 ? 'person' : 'people'}, ${total} reset${total === 1 ? '' : 's'}; ${emails.length - known.size} without an account yet.`);
  if (!args.apply) { log('Dry run complete. Nothing was written.'); return { applied: false, emails, total, expiresAt }; }
  db.execute(insertSql(emails, args, Math.floor(now / 1000), expiresAt));
  log(`Granted ${total} reset${total === 1 ? '' : 's'}.`);
  return { applied: true, emails, total, expiresAt };
}

// Importable for credential-free checks (scripts/test-grant-resets.mjs); runs only as a CLI.
const realPath = path => { try { return realpathSync(path); } catch { return path; } };
if (process.argv[1] && realPath(fileURLToPath(import.meta.url)) === realPath(process.argv[1])) {
  run(process.argv.slice(2)).catch(e => {
    console.error(e instanceof UsageError ? e.message : e);
    process.exit(e instanceof UsageError ? 2 : 1);
  });
}
