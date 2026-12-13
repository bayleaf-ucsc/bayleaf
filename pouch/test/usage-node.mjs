// The allowance readers (story A6, issue #194): /usage and /campus-pass as
// BayLeaf reports them with dollar meters on (meters present, maybe null) and
// off (meters absent: the older request counts). Unknown is never zero or
// unlimited, a budget marked enforced: false is never a limit, and with meters
// OpenRouter's dollar budget is not the user's allowance.
// Run: node test/usage-node.mjs
import assert from 'node:assert/strict';
import { createUsage, fromUsage, fromCampusPass, binding, exhaustedText, allowanceText, meterText, usd, resetWhen, dateText, resetText, ledgerDay, requestsLeft, fraction, DASHBOARD } from '../src/usage.ts';
import { sealedCost, usd as dollars } from '../src/money.ts';

let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log('ok', name); }

const SESSION_END = '2026-12-11T22:00:00.000Z', WEEK_END = '2026-12-14T08:00:00.000Z';
const meters = (session = {}, weekly = {}) => ({
  session: { unit: 'usd', used: 0.5, limit: 2, status: 'ok', started_at: '2026-12-11T17:00:00.000Z', resets_at: SESSION_END, ...session },
  weekly: { unit: 'usd', used: 3, limit: 10, status: 'ok', resets_at: WEEK_END, ...weekly },
});
// What /usage carries with allowances on: the Sealed request budget is unenforced, OpenRouter's is a circuit breaker.
const budgets = [
  { provider: 'openrouter', unit: 'usd', status: 'ok', period: 'daily', used: 1, limit: 50, remaining: 49, resets_at: '2026-12-12T00:00:00.000Z' },
  { provider: 'sealed', unit: 'requests', status: 'ok', period: 'daily', used: 10, limit: 500, remaining: 490, resets_at: '2026-12-12T08:00:00.000Z', enforced: false },
];

await test('pouch:A6: keyed meters are read in dollars, the binding meter sets the badge', () => {
  const s = fromUsage({ budgets, meters: meters(), resets: { available: 0, next_expiry: null } });
  assert.equal(s.unit, 'usd');
  assert.equal(s.mode, 'key'); assert.equal(s.meters.session.used, 0.5); assert.equal(s.meters.weekly.limit, 10);
  assert.equal(binding(s.meters), 'weekly', 'the session has 75% left, the week 70%');
  assert.equal(s.resets.available, 0);
});

await test('binding: the meter with the smaller share left, an exhausted one first (the week before the session)', () => {
  assert.equal(binding(fromUsage({ meters: meters() }).meters), 'weekly'); // 0.7 < 0.75
  assert.equal(binding(fromUsage({ meters: meters({ used: 1.9 }) }).meters), 'session');
  assert.equal(binding(fromUsage({ meters: meters({ used: 2.1, status: 'exhausted' }) }).meters), 'session');
  assert.equal(binding(fromUsage({ meters: meters({ used: 2.1, status: 'exhausted' }, { used: 10.2, status: 'exhausted' }) }).meters), 'weekly');
  const s = fromUsage({ meters: meters() });
  assert.equal(s.remaining, 7); assert.equal(s.limit, 10); assert.equal(s.resetsAt.toISOString(), WEEK_END);
  assert.equal(fraction(s), 0.7);
});

await test('with meters, neither the unenforced Sealed budget nor OpenRouter\'s is shown as the allowance', () => {
  const s = fromUsage({ budgets, meters: meters() });
  assert.notEqual(s.limit, 500); assert.notEqual(s.limit, 50);
  const text = allowanceText(s);
  assert.match(text, /\$0\.50 of \$2\.00 used this session/);
  assert.match(text, /\$3\.00 of \$10\.00 used this week/);
  assert.doesNotMatch(text, /490|500|\$49|\$50/);
});

await test('fallback: without meters (allowances off) the Sealed request budget is read as before', () => {
  const s = fromUsage({ budgets: [{ ...budgets[0] }, { ...budgets[1], enforced: undefined }] });
  assert.equal(s.unit, 'requests'); assert.equal(s.meters, undefined);
  assert.equal(s.remaining, 490); assert.equal(s.limit, 500);
  assert.equal(requestsLeft(s), 490);
  assert.equal(ledgerDay(s), '2026-12-12T08:00:00.000Z');
  assert.match(allowanceText(s), /^490 of 500 BayLeaf Sealed requests left today/);
});

await test('enforced: false is never a limit, even with meters absent: unknown, with a reason', () => {
  const s = fromUsage({ budgets });
  assert.equal(s.remaining, null); assert.equal(s.limit, null);
  assert.match(s.error, /no Sealed allowance/);
  assert.equal(fraction(s), null);
});

await test('meters: null is unknown right now, not used up and not unlimited', () => {
  for (const s of [fromUsage({ budgets, meters: null, resets: null }), fromCampusPass({ campus_network: true, enabled: true, meters: null, estimated_usd: null, quota: { remaining: 0, limit: 200 } })]) {
    assert.equal(s.unit, 'usd'); assert.equal(s.meters, null);
    assert.equal(s.remaining, null); assert.equal(s.limit, null);
    assert.equal(fraction(s), null);
    assert.match(s.error, /could not read/);
    assert.match(allowanceText(s), /unknown right now \(not zero\)/);
    assert.match(exhaustedText(s), /cannot be checked right now \(unknown, not zero\)/);
  }
  // A half-reported pair is unknown too.
  assert.equal(fromUsage({ meters: { session: meters().session } }).meters, null);
});

await test('a session no request has opened yet says the next request starts one', () => {
  const s = fromUsage({ meters: meters({ used: 0, started_at: null, resets_at: null }) });
  assert.equal(s.meters.session.startedAt, null);
  assert.match(allowanceText(s), /no session open \(the next request starts a 5-hour session of \$2\.00\)/);
});

await test('exhausted meters name which one and when it resets; resets are redeemed on the dashboard, never by Pouch', () => {
  const session = fromUsage({ meters: meters({ used: 2.04, status: 'exhausted' }), resets: { available: 2, next_expiry: '2026-12-20T00:00:00.000Z' } });
  const m = exhaustedText(session);
  assert.match(m, /^Your BayLeaf allowance is used up for this 5-hour session\. It resets .* \(your time\)\./);
  assert.match(m, new RegExp(`2 allowance resets to redeem on the API dashboard \\(${DASHBOARD.replace(/[.]/g, '\\.')}\\)`));
  assert.match(m, /Pouch cannot redeem it/);
  assert.match(m, /still work with your files and use a local model/);
  const week = exhaustedText(fromUsage({ meters: meters({}, { used: 10.3, status: 'exhausted' }), resets: { available: 0, next_expiry: null } }));
  assert.match(week, /used up for this week/);
  assert.doesNotMatch(week, /dashboard/, 'no resets, no dashboard pointer');
  // Neither meter shows exhausted: the refusal was the concurrency limit or the meters trailing.
  assert.match(exhaustedText(fromUsage({ meters: meters() })), /too many requests at once, or the allowance ran out just now/);
  // How long the meters trail: keyed costs come from the key's counter, Campus Pass's from each response.
  assert.match(exhaustedText(fromUsage({ meters: meters() })), /Standard costs take about 90 seconds to post and Sealed a few seconds/);
  const campus = exhaustedText(fromCampusPass({ campus_network: true, enabled: true, meters: meters(), estimated_usd: 0 }));
  assert.match(campus, /each request is charged as its response ends/);
  assert.doesNotMatch(campus, /90 seconds/);
});

await test('a failed refresh after a refusal is unknown, never "used up for today"', () => {
  for (const mode of ['key', 'campus']) {
    const m = exhaustedText({ mode, remaining: null, limit: null, error: 'HTTP 503' });
    assert.match(m, /cannot be checked right now \(unknown, not zero\)/);
    assert.doesNotMatch(m, /used up|resets daily/);
  }
});

await test('a reset on another day reads "resets Mon 12:00 AM", today\'s "resets at 5:00 PM"', () => {
  const later = new Date(Date.now() + 3 * 86400e3), soon = new Date(); soon.setHours(23, 59, 0, 0);
  assert.doesNotMatch(resetWhen(later), /^at /);
  assert.match(resetWhen(soon), /^at /);
  const week = exhaustedText(fromUsage({ meters: meters({}, { used: 10.3, status: 'exhausted', resets_at: later.toISOString() }) }));
  assert.match(week, /It resets (?!at )\S+ .* \(your time\)/);
  assert.equal(resetWhen(null), null);
});

await test('a reset\'s expiry, months ahead, shows its full date; meter rollovers stay compact', () => {
  const far = new Date(Date.now() + 300 * 86400e3);
  assert.match(dateText(far), new RegExp(String(far.getFullYear())));
  assert.match(dateText(far), /\d{1,2}:\d{2}/);
  assert.doesNotMatch(resetText(new Date(Date.now() + 3 * 86400e3)), /\d{4}/);
  assert.equal(dateText(null), null);
});

await test('Campus Pass: per-address meters replace the request quota; estimates are carried; no resets', () => {
  const s = fromCampusPass({ campus_network: true, enabled: true, meters: meters(), estimated_usd: 0.42, quota: { remaining: 3, limit: 200, approximate: true } });
  assert.equal(s.mode, 'campus'); assert.equal(s.unit, 'usd');
  assert.equal(s.limit, 10, 'the meters, not the 200-request quota');
  assert.equal(s.estimatedUsd, 0.42);
  assert.equal(requestsLeft(s), null, 'dollars never feed the request ledger');
  assert.equal(ledgerDay(s), new Date().toDateString());
  assert.match(allowanceText(s), /\(shared on this network\)$/);
  const m = exhaustedText(fromCampusPass({ campus_network: true, meters: meters({ used: 2, status: 'exhausted' }) }));
  assert.match(m, /^This network's shared Campus Pass allowance is used up for this 5-hour session/);
  assert.match(m, /Signing in gives you your own allowance/);
  assert.doesNotMatch(m, /dashboard/);
});

await test('Campus Pass fallback and off campus are unchanged', () => {
  const s = fromCampusPass({ campus_network: true, enabled: true, quota: { remaining: 187, limit: 200, resets_at: '2026-12-12T08:00:00.000Z', approximate: true } });
  assert.equal(s.unit, 'requests'); assert.equal(s.remaining, 187); assert.equal(s.approximate, true);
  assert.match(exhaustedText(s), /used up for today/);
  const off = fromCampusPass({ campus_network: false, enabled: true, meters: null });
  assert.equal(off.offCampus, true); assert.equal(off.meters, undefined);
});

await test('createUsage reads /usage with a key and /campus-pass without, and a failed check is unknown', async () => {
  const real = globalThis.fetch;
  const seen = [];
  let reply = (url) => new Response(JSON.stringify(url.endsWith('/usage') ? { budgets, meters: meters(), resets: { available: 1, next_expiry: null } } : { campus_network: true, enabled: true, meters: meters(), estimated_usd: 0 }));
  globalThis.fetch = async (url, init) => { seen.push([String(url), init?.headers?.Authorization ?? null]); return reply(String(url)); };
  try {
    let key = 'sk-bayleaf-test';
    const u = createUsage({ getKey: () => key });
    const k = await u.refresh();
    assert.equal(k.mode, 'key'); assert.equal(k.unit, 'usd'); assert.equal(k.resets.available, 1);
    key = null;
    const c = await u.refresh();
    assert.equal(c.mode, 'campus'); assert.equal(c.estimatedUsd, 0);
    assert.deepEqual(seen, [['https://api.bayleaf.dev/usage', 'Bearer sk-bayleaf-test'], ['https://api.bayleaf.dev/campus-pass', null]]);
    reply = () => new Response('no', { status: 503 });
    const e = await u.refresh();
    assert.equal(e.remaining, null); assert.equal(e.error, 'HTTP 503');
  } finally { globalThis.fetch = real; }
});

await test('sub-cent amounts read as the API dashboard writes them (#208), never "$0.00"', async () => {
  // The same cases as api/src/templates/money.ts, against the dashboard's own formatter.
  const { usd: dashboard } = await import('../../api/src/templates/money.ts');
  for (const n of [0, 0.00004, 0.0001, 0.00015, 0.0042, 0.00994, 0.00995, 0.01, 1.2, 7.5, 25])
    assert.equal(dollars(n), dashboard(n), `Pouch and the dashboard agree on ${n}`);
  assert.equal(dollars(0), '$0.00', 'exactly zero stays $0.00');
  assert.equal(dollars(0.00004), '<$0.0001');
  assert.equal(dollars(0.0042), '$0.0042');
  assert.equal(dollars(0.00995), '$0.01', 'what rounds to a cent keeps two decimals');
  assert.equal(usd(null), '?', 'unknown stays "?"');
  const m = fromUsage({ meters: meters({ used: 0.0042, limit: 7.5 }, { used: 0.00003, limit: 25 }) }).meters;
  assert.equal(meterText('session', m.session).split(',')[0], '$0.0042 of $7.50 used this session');
  assert.equal(meterText('weekly', m.weekly).split(',')[0], '<$0.0001 of $25.00 used this week');
  assert.match(allowanceText(fromUsage({ meters: meters({ used: 0.0042, limit: 7.5 }, { used: 0.00003, limit: 25 }) })), /\$0\.0042 of \$7\.50 used this session.*<\$0\.0001 of \$25\.00 used this week/);
});

await test('Sealed prices: cached prompt tokens cost the cached rate, or the full input rate, an invalid price is no price', () => {
  assert.deepEqual(sealedCost({ inputTokenPricePer1M: 0.6, outputTokenPricePer1M: 2.2, cachedInputTokenPricePer1M: 0.11 }), { input: 0.6, output: 2.2, cacheRead: 0.11 });
  assert.deepEqual(sealedCost({ inputTokenPricePer1M: 0.6, outputTokenPricePer1M: 2.2 }), { input: 0.6, output: 2.2, cacheRead: 0.6 });
  assert.deepEqual(sealedCost({ inputTokenPricePer1M: 0.6, outputTokenPricePer1M: 2.2, cachedInputTokenPricePer1M: 0 }), { input: 0.6, output: 2.2, cacheRead: 0 }, 'an explicit zero is kept');
  for (const bad of [null, '0.1', -1, NaN, Infinity])
    assert.deepEqual(sealedCost({ inputTokenPricePer1M: 0.6, outputTokenPricePer1M: 2.2, cachedInputTokenPricePer1M: bad }), { input: 0.6, output: 2.2, cacheRead: 0.6 }, `an invalid cached rate (${bad}) falls back`);
  for (const bad of [undefined, null, '0.6', -1, NaN]) assert.equal(sealedCost({ inputTokenPricePer1M: bad, outputTokenPricePer1M: 2.2 }), undefined, `no estimate without a valid input rate (${bad})`);
  assert.equal(sealedCost({ inputTokenPricePer1M: 0.6 }), undefined, 'no estimate without an output rate');
});

console.log(`\n${passed} passed`);
