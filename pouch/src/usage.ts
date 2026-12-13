// The BayLeaf allowance (story A6). Every model step Pouch takes is one Sealed
// request: each tool round, each compaction summary and each automatic title.
// BayLeaf measures the allowance in one of two ways (issue #194):
//
//   dollar meters   a 5-hour session meter, opened by the first request, and a
//                   weekly one that resets Monday 00:00 Pacific; real prices,
//                   charged after each response ends, shared by Standard and
//                   Sealed inference (unit 'usd', meters set)
//   request count   the older daily count of Sealed requests (unit 'requests',
//                   meters undefined), used while BayLeaf has the meters off
//
// With a key the allowance is the account's own; under Campus Pass it belongs
// to the campus network address, shared by everyone behind it. Checked on load,
// on sign-in and sign-out, and after each run settles; never polled. These
// calls carry the credential and nothing else: no prompt or file content.
//
// Unknown is never zero: a failed check, or meters BayLeaf reports as null
// (unavailable right now), leaves remaining null, shown as "?".
import { $, el } from './dom.ts';
import { campusPass, usageOf } from './bayleaf-api.ts';
import { usd as dollars } from './money.ts';
import type { Budget, CampusPassReply, MeterReading, MetersReply, UsageReply } from './trust.ts';

// One dollar meter as last read; used and limit are null when unknown.
// startedAt is null for a session meter no request has opened yet.
export interface Meter { used: number | null; limit: number | null; exhausted: boolean; startedAt: Date | null; resetsAt: Date | null }
export interface Meters { session: Meter; weekly: Meter }
// The allowance as last checked; remaining and limit are null when unknown.
// With meters, remaining, limit and resetsAt are the binding meter's, in dollars.
export interface Allowance {
  mode: 'unknown' | 'key' | 'campus'; remaining: number | null; limit: number | null; used?: number | null;
  resetsAt?: Date | null; approximate?: boolean; offCampus?: boolean; error?: string;
  unit?: 'requests' | 'usd';
  // undefined: BayLeaf counts requests (meters off); null: meters unavailable right now.
  meters?: Meters | null;
  // Allowance resets the person can redeem on the API dashboard (keyed only).
  resets?: { available: number; nextExpiry: Date | null } | null;
  // Campus Pass: the part of the week charged as a cautious estimate (requests whose cost BayLeaf cannot see: Sealed streams, responses without a reported cost, cut-off streams).
  estimatedUsd?: number | null;
}
// Today's request ledger (createLedger).
export interface Ledger {
  day: string; bySid: Record<string, number>; kinds: Record<string, number>;
  seen: { remaining: number; counted: number; at: number } | null; outside: { down: number; up: number; at: number | null }; carry: number;
}
// One row of the Usage panel's table.
export interface UsageRow { title: string; input?: number; output?: number; cost?: number; requests?: number; current?: boolean; subagents?: number }

export const DASHBOARD = 'https://api.bayleaf.dev/dashboard';
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const date = (v: string | null | undefined) => { const d = v ? new Date(v) : null; return d && !Number.isNaN(d.getTime()) ? d : null; };
const budget = (b: { remaining?: unknown; limit?: unknown; used?: unknown; resets_at?: string | null } | null | undefined) => ({ remaining: num(b?.remaining), limit: num(b?.limit), used: num(b?.used), resetsAt: date(b?.resets_at) });
const left = (m: Meter) => (m.used != null && m.limit != null ? Math.max(0, m.limit - m.used) : null);
function meter(r: MeterReading | undefined): Meter | null {
  if (!r) return null;
  const used = num(r.used), limit = num(r.limit);
  return { used, limit, exhausted: r.status === 'exhausted' || (used != null && limit != null && used >= limit), startedAt: date(r.started_at), resetsAt: date(r.resets_at) };
}
// undefined stays undefined (meters off); anything incomplete is unknown (null), never empty.
export function readMeters(m: MetersReply | null | undefined): Meters | null | undefined {
  if (m === undefined) return undefined;
  const session = meter(m?.session ?? undefined), weekly = meter(m?.weekly ?? undefined);
  return session && weekly ? { session, weekly } : null;
}
// The meter that limits the next request: an exhausted one (the week first,
// since it ends later), otherwise the one with the smaller share left.
export function binding(m: Meters): 'session' | 'weekly' {
  if (m.weekly.exhausted) return 'weekly';
  if (m.session.exhausted) return 'session';
  const share = (x: Meter) => { const l = left(x); return l != null && x.limit ? l / x.limit : 1; };
  return share(m.weekly) < share(m.session) ? 'weekly' : 'session';
}
// An Allowance from dollar meters (or null meters: unknown, not used up).
export function fromMeters(mode: 'key' | 'campus', m: Meters | null, extra: Partial<Allowance> = {}): Allowance {
  if (!m) return { mode, unit: 'usd', meters: null, remaining: null, limit: null, error: 'BayLeaf could not read the allowance meters just now', ...extra };
  const b = m[binding(m)];
  return { mode, unit: 'usd', meters: m, remaining: left(b), limit: b.limit, used: b.used, resetsAt: b.resetsAt, ...extra };
}
// What /usage reports for a key: the meters when BayLeaf has them on,
// otherwise the Sealed request budget, if it still limits anything.
export function fromUsage(j: UsageReply): Allowance {
  const meters = readMeters(j.meters);
  if (meters !== undefined) {
    const r = j.resets, available = num(r?.available);
    return fromMeters('key', meters, { resets: r && available != null ? { available, nextExpiry: date(r.next_expiry) } : null });
  }
  const sealed = j.budgets?.find((b: Budget) => b.provider === 'sealed' && b.enforced !== false);
  return sealed ? { mode: 'key', unit: 'requests', ...budget(sealed) } : { mode: 'key', remaining: null, limit: null, error: 'BayLeaf reported no Sealed allowance for this key' };
}
// What /campus-pass reports: per-address meters when on, otherwise the daily request count.
export function fromCampusPass(j: CampusPassReply): Allowance {
  if (!j.campus_network || j.enabled === false) return { mode: 'campus', offCampus: !j.campus_network, remaining: null, limit: null };
  const meters = readMeters(j.meters);
  if (meters !== undefined) return fromMeters('campus', meters, { estimatedUsd: num(j.estimated_usd) });
  return { mode: 'campus', unit: 'requests', approximate: j.quota?.approximate !== false, ...budget(j.quota) };
}

export function createUsage({ getKey }: { getKey(): string | null | undefined }) {
  let state: Allowance = { mode: 'unknown', remaining: null, limit: null };
  let gen = 0;
  const subs = new Set<(s: Allowance) => void>();
  async function refresh() {
    const g = ++gen, key = getKey();
    let next: Allowance;
    try {
      const r = key ? await usageOf(key) : await campusPass();
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j: UsageReply & CampusPassReply = await r.json();
      next = key ? fromUsage(j) : fromCampusPass(j);
    } catch (e) {
      next = { mode: key ? 'key' : 'campus', error: e instanceof Error ? e.message : String(e), remaining: null, limit: null };
    }
    if (g === gen) { state = next; for (const f of subs) f(state); }
    return state;
  }
  return {
    refresh,
    get state() { return state; },
    subscribe(fn: (s: Allowance) => void) { subs.add(fn); fn(state); return () => subs.delete(fn); },
  };
}

// The ledger's day: the request count's own (it ends at resetsAt); with dollar
// meters, which reset on their own clocks, the local calendar day.
export const ledgerDay = (s: Allowance) => (s.unit === 'usd' ? new Date().toDateString() : s.resetsAt?.toISOString() ?? null);
// Requests left, for the ledger's outside-this-browser note; null with dollar meters.
export const requestsLeft = (s: Allowance) => (s.unit === 'usd' ? null : s.remaining);

// A pasted line like BAYLEAF_API_KEY=sk-bayleaf-... still yields the key.
// Today's request ledger: every Sealed request Pouch sends, counted as it
// leaves and attributed to a session (turns, subagents, one-shots, titles,
// compactions, and requests a Stop cut short but BayLeaf had received). The
// transcript cannot say this: a revert folds turns away and a title is not
// in it.
//
// The allowance itself is outside state: the same key works in other tools
// and on other devices, a top-up or a daily reset raises it, so it can move
// either way under Pouch. The ledger never reconciles the two into an
// "Other" figure. It only notes, between two checks of the allowance, how
// far it moved beyond what this browser sent then (outside: { down, up, at }).
// dayOf(): the current allowance day (a string).
export function createLedger(storage: { get(): Promise<Ledger | null | undefined>; set(v: Ledger): Promise<void> | void }, dayOf: () => string | null | undefined) {
  let led: Ledger | null = null;
  // dayOf() is null while the allowance is unknown: keep counting into the current day.
  const fresh = (): Ledger => ({ day: dayOf() ?? new Date().toDateString(), bySid: {}, kinds: {}, seen: null, outside: { down: 0, up: 0, at: null }, carry: 0 });
  const total = (l: Ledger) => Object.values(l.bySid).reduce((a, b) => a + b, 0);
  async function load() {
    led ??= (await storage.get().catch(() => null)) ?? fresh();
    const d = dayOf();
    if (d && led.day !== d) led = fresh();
    return led;
  }
  let saving = Promise.resolve();
  return {
    async add(sid: unknown, kind = 'turn') {
      const l = await load();
      const k = String(sid ?? 'new');
      l.bySid[k] = (l.bySid[k] ?? 0) + 1;
      l.kinds[kind] = (l.kinds[kind] ?? 0) + 1;
      saving = saving.then(() => storage.set(l)).catch(() => {});
    },
    // A first message counts under 'new' until its session exists.
    async adopt(from: unknown, to: unknown) {
      const l = await load(), a = String(from), b = String(to);
      if (a === b || !l.bySid[a]) return;
      l.bySid[b] = (l.bySid[b] ?? 0) + l.bySid[a]; delete l.bySid[a];
      saving = saving.then(() => storage.set(l)).catch(() => {});
    },
    // A fresh allowance figure. The move since the last one, less what this
    // browser sent in between, happened outside it. A request still in flight
    // can be counted before BayLeaf books it, so a rise no larger than what
    // was sent in between is carried to the next check, not reported.
    async observe(remaining: number | null | undefined, at = Date.now()) {
      if (remaining == null) return;
      const l = await load();
      l.outside ??= { down: 0, up: 0, at: null }; l.carry ??= 0;
      const n = total(l);
      if (l.seen) {
        const sent = n - l.seen.counted;
        const d = l.seen.remaining - remaining - sent + l.carry;
        l.carry = 0;
        if (d < 0 && -d <= sent) l.carry = d;
        else if (d) { l.outside[d > 0 ? 'down' : 'up'] += Math.abs(d); l.outside.at = at; }
      }
      l.seen = { remaining, counted: n, at };
      saving = saving.then(() => storage.set(l)).catch(() => {});
    },
    snapshot: async () => structuredClone(await load()),
  };
}
export const counted = (led: Ledger | null | undefined) => Object.values(led?.bySid ?? {}).reduce((a, b) => a + b, 0);
// "down 3 and up 120", or null when nothing moved outside this browser.
export function outsideText(led: Ledger | null | undefined) {
  const o = led?.outside;
  const parts = [o?.down && `down ${fmt(o.down)}`, o?.up && `up ${fmt(o.up)}`].filter(Boolean);
  return parts.length ? parts.join(' and ') : null;
}

export const extractKey = (text: unknown) => /sk-bayleaf-[A-Za-z0-9_-]+/.exec(String(text ?? ''))?.[0] ?? null;
export const fraction = (s: Allowance) => (s.remaining != null && s.limit ? Math.max(0, Math.min(1, s.remaining / s.limit)) : null);
const isLow = (s: Allowance) => { const f = fraction(s); return f != null && f < 0.1; };

// "5:00 PM", or "Thu 5:00 PM" when the reset is not today, in the user's zone.
export function resetText(d: Date | null | undefined) {
  if (!d || Number.isNaN(d.getTime())) return null;
  const today = d.toDateString() === new Date().toDateString();
  return d.toLocaleString([], today ? { hour: 'numeric', minute: '2-digit' } : { weekday: 'short', hour: 'numeric', minute: '2-digit' });
}
// "Mar 3, 2027, 5:00 PM": a full date, for what can lie months ahead (a reset's expiry).
export function dateText(d: Date | null | undefined) {
  if (!d || Number.isNaN(d.getTime())) return null;
  return d.toLocaleString([], { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}
// "at 5:00 PM" today, "Thu 5:00 PM" on another day: the words after "resets".
export function resetWhen(d: Date | null | undefined) {
  const t = resetText(d);
  return t && d ? (d.toDateString() === new Date().toDateString() ? `at ${t}` : t) : null;
}

// "$1.20", "$0.0042" or "<$0.0001" under a cent (as the API dashboard writes them), "?" when unknown.
export const usd = (n: number | null | undefined) => (n == null ? '?' : dollars(n));
// One meter in words: "$1.20 of $5.00 used this session, resets at 5:00 PM" (or "resets Mon 12:00 AM").
export function meterText(which: 'session' | 'weekly', m: Meter) {
  if (which === 'session' && !m.startedAt) return `no session open (the next request starts a 5-hour session of ${usd(m.limit)})`;
  const at = resetWhen(m.resetsAt);
  return `${usd(m.used)} of ${usd(m.limit)} used this ${which === 'session' ? 'session' : 'week'}${m.exhausted ? ' (used up)' : ''}${at ? `, resets ${at}` : ''}`;
}
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const resetsLine = (s: Allowance) => (s.mode === 'key' && s.resets?.available
  ? `You have ${plural(s.resets.available, 'allowance reset')} to redeem on the API dashboard (${DASHBOARD}); one empties both meters. Pouch cannot redeem it for you.` : null);

// When a cost reaches the meters: with a key, BayLeaf reads the provider key's
// spend counter, and OpenRouter posts about a minute late, so Standard costs land
// about 90 s after a response (Sealed a few seconds). Under Campus Pass each
// request's own reported cost is charged as its response ends.
export function exhaustedText(s: Allowance) {
  const available = ' You can still work with your files and use a local model if one is set up.';
  // A failed check after the refusal (no unit, nothing remaining known): unknown stays unknown.
  if (s.unit !== 'usd' && s.remaining == null) return 'BayLeaf turned the request away, and the allowance cannot be checked right now (unknown, not zero).'
    + (s.mode === 'campus' ? ' Signing in gives you your own allowance.' : '') + available;
  if (s.unit === 'usd') {
    const m = s.meters, which = m?.weekly.exhausted ? 'weekly' : m?.session.exhausted ? 'session' : null;
    const whose = s.mode === 'campus' ? 'This network\'s shared Campus Pass allowance' : 'Your BayLeaf allowance';
    const at = which && m ? resetWhen(m[which].resetsAt) : null;
    const head = which ? `${whose} is used up for this ${which === 'weekly' ? 'week' : '5-hour session'}.${at ? ` It resets ${at} (your time).` : ''}`
      : m ? `BayLeaf turned the request away: too many requests at once, or the allowance ran out just now (${s.mode === 'campus'
        ? 'each request is charged as its response ends, so the meters can lag slightly'
        : 'Standard costs take about 90 seconds to post and Sealed a few seconds, so the meters can lag behind'}).`
      : 'BayLeaf turned the request away, and the allowance cannot be checked right now (unknown, not zero).';
    const reset = resetsLine(s);
    return head + (s.mode === 'campus' ? ' Signing in gives you your own allowance.' : reset ? ' ' + reset : '') + available;
  }
  const at = resetWhen(s.resetsAt);
  const when = at ? ` It resets ${at} (your time).` : ' It resets daily.';
  return s.mode === 'campus'
    ? `This network's shared Campus Pass allowance is used up for today.${when} Signing in gives you your own allowance.${available}`
    : `Your API account's BayLeaf Sealed allowance is used up for today.${when}${available}`;
}

// The allowance in one line, for tooltips, the status line and the agent's warnings.
export function allowanceText(s: Allowance) {
  const whose = s.mode === 'campus' ? ' (shared on this network)' : ' (for your account, wherever it is used)';
  if (s.unit === 'usd') return s.meters ? `${meterText('session', s.meters.session)}; ${meterText('weekly', s.meters.weekly)}${whose}` : 'unknown right now (not zero)';
  return s.remaining == null ? 'remaining requests unknown'
    : `${s.mode === 'campus' ? 'about ' : ''}${s.remaining} of ${s.limit} BayLeaf Sealed requests left today${s.mode === 'campus' ? ' (shared on this network)' : ' (for this key, wherever it is used)'}`;
}

// The rail's Usage icon (a small bar and what is left) and the
// composer's compact copy of it: requests left, or with dollar meters the
// binding meter's share left ("73%"), which fits where a dollar figure would not.
// led: today's ledger, for the tooltip's "this browser today" line.
export function renderMeter(s: Allowance, led: Ledger | null = null) {
  const f = fraction(s);
  // Off campus without a key: nothing can be sent, so 0, not "?" (or 100).
  const off = s.mode === 'campus' && s.offCampus;
  const out = s.unit === 'usd' ? null : outsideText(led);
  const label = off ? 'Off campus: Campus Pass does not work on this network. Sign in to send.' : `Allowance: ${allowanceText(s)}`
    + (led ? `. This browser today: ${fmt(counted(led))} sent` : '') + (out ? `. Changed outside this browser: ${out}` : '');
  // The composer's state sits on its allowance reading (the button also holds the context one).
  for (const [id, part, num] of [['rail-usage', 'rail-usage', 'usage-num'], ['composer-usage', 'composer-allow', 'composer-usage-num']]) {
    const b = $(id), r = $(part);
    if (!b || !r) continue;
    r.classList.toggle('low', isLow(s));
    r.classList.toggle('unknown', f == null && !off);
    r.style.setProperty('--fill', f == null ? '0%' : `${Math.round(f * 100)}%`);
    $(num).textContent = off ? '0' : s.remaining == null ? '?' : s.unit === 'usd' ? `${Math.round((f ?? 0) * 100)}%` : String(s.remaining);
    if (id === 'composer-usage') { b.dataset.allow = label; labelComposer(); } else { b.ariaLabel = label; b.title = label; }
  }
}

// The composer's one Usage button names both readings: the allowance (above) and
// the context, which src/interface/queues.ts renderCtx leaves in data-ctx (absent when hidden).
export function labelComposer() {
  const b = $('composer-usage');
  if (!b) return;
  const allow = b.dataset.allow ?? 'Allowance: remaining requests unknown', ctx = b.dataset.ctx;
  b.title = `${allow}.${ctx ? ' ' + ctx : ''}`;
  b.ariaLabel = `Usage. ${b.title} Opens Usage.`;
}

const fmt = (n: number | null | undefined) => (n ?? 0).toLocaleString();

// The dollar meters in the Usage panel: one bar each, what they share, resets.
function metersBox(box: HTMLElement, s: Allowance, m: Meters) {
  for (const which of ['session', 'weekly'] as const) {
    const x = m[which], l = left(x), f = l != null && x.limit ? Math.max(0, Math.min(1, l / x.limit)) : null;
    const bar = el('div', { className: 'bar' }, el('span'));
    bar.style.setProperty('--fill', `${Math.round((f ?? 0) * 100)}%`);
    bar.role = 'img'; bar.ariaLabel = f == null ? 'unknown' : `${Math.round(f * 100)}% left`;
    const title = which === 'session' ? 'This 5-hour session' : 'This week';
    const fig = which === 'session' && !x.startedAt
      ? el('div', { className: 'big' }, usd(x.limit), el('small', { textContent: ' when the next request starts a session' }))
      : el('div', { className: 'big' }, `${usd(l)}`, el('small', { textContent: ` of ${usd(x.limit)} left${x.exhausted ? ' (used up)' : ''}` }));
    const at = resetWhen(x.resetsAt);
    box.append(el('p', { className: 'muted', textContent: title }), fig, bar);
    if (at) box.append(el('p', { className: 'muted', textContent: `Resets ${at} (your time).` }));
  }
  box.append(el('p', { textContent: s.mode === 'campus'
    ? 'Campus Pass allowance, shared with everyone behind the same campus network address. Standard and Sealed models draw on it at their reported prices, or a cautious estimate where BayLeaf cannot see the cost.'
    : 'Your BayLeaf allowance, shared by Standard and Sealed models and by every tool and device that uses your key. Each request is charged at its real price.' }));
  box.append(el('p', { className: 'muted', textContent: (s.mode === 'campus'
    ? 'Each request is charged as its response ends, so the meters can lag slightly and go a little past their limit. Any 5-hour session still open at Monday 00:00 Pacific resets early when the new week starts.'
    : 'Costs post after each response ends (about 90 seconds later for Standard models, a few seconds for Sealed), so the meters can lag behind and go slightly past their limit. BayLeaf reads your key\'s running total rather than a separate cost for each request, so near a session\'s end or Monday 00:00 Pacific a small amount can count in the neighboring session or week, or in neither; it is never counted twice.')
    + (s.mode === 'campus' && s.estimatedUsd ? ` ${usd(s.estimatedUsd)} of this week is an estimate: requests whose cost BayLeaf cannot see (Sealed streams, responses without a reported cost, cut-off streams) are charged a cautious estimate by size or duration.` : '') }));
  const reset = resetsLine(s);
  if (reset) {
    const exp = dateText(s.resets?.nextExpiry);
    box.append(el('p', {}, `You have ${plural(s.resets?.available ?? 0, 'allowance reset')}${exp ? ` (the next expires ${exp})` : ''}. Redeem one on the `,
      el('a', { href: DASHBOARD, target: '_blank', rel: 'noopener noreferrer', textContent: 'API dashboard' }), ' to empty both meters; Pouch cannot redeem it for you.'));
  }
}

// rows: [{ title, input, output, cost, current }] for the token table; led: today's ledger.
export function renderPanel(host: HTMLElement, s: Allowance, rows: UsageRow[], led: Ledger | null = null) {
  const out: HTMLElement[] = [];
  const f = fraction(s);
  const box = el('div', { className: 'quota' + (isLow(s) ? ' low' : '') });
  if (s.meters) metersBox(box, s, s.meters);
  else if (s.remaining == null) {
    box.append(el('div', { className: 'big', textContent: '?' }), el('p', { textContent:
      s.offCampus ? 'Not on the UCSC network, so Campus Pass does not apply here. Sign in (the key icon) to use your own allowance.'
      : s.error ? `Could not check the allowance (${s.error}). That means unknown, not zero.`
      : 'Checking...' }));
  } else {
    const pct = Math.round((f ?? 0) * 100); // f is null only when the limit is unknown
    const bar = el('div', { className: 'bar' }, el('span'));
    bar.style.setProperty('--fill', `${pct}%`);
    bar.role = 'img'; bar.ariaLabel = `${pct}% left`;
    box.append(
      el('div', { className: 'big' }, `${s.mode === 'campus' ? 'about ' : ''}${s.remaining}`, el('small', { textContent: ` of ${s.limit} left today` })),
      bar,
      el('p', { textContent: s.mode === 'campus'
        ? `About ${s.remaining} BayLeaf Sealed requests left on this network today, shared with everyone behind the same campus network address (Campus Pass).`
        : 'BayLeaf Sealed requests left today for your personal key.' }),
    );
    const at = resetWhen(s.resetsAt);
    if (at) box.append(el('p', { className: 'muted', textContent: `Resets ${at} (your time).` }));
    const out = outsideText(led), since = led?.outside.at;
    if (out && since != null) box.append(el('p', { className: 'outside', textContent: `Changed outside this browser: ${out} since ${new Date(since).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} or earlier today. ${s.mode === 'campus' ? 'Others on this network share it' : 'This key is also used elsewhere, or the allowance was reset or raised'}; the number above is the allowance as BayLeaf reports it.` }));
  }
  out.push(box);
  out.push(el('p', { textContent: 'Each model step is one request: every tool round in a turn, every compaction summary, and every automatic title of a BayLeaf Sealed session. A turn that reads two files and then replies sends three.' }));
  out.push(el('h3', { textContent: 'Today by session' }));
  const shown = rows.filter((r) => r.input || r.output || r.requests);
  if (!shown.length) out.push(el('p', { className: 'muted', textContent: 'Nothing counted yet. Rows appear after a session\'s first turn.' }));
  else {
    const anyCost = shown.some((r) => (r.cost ?? 0) > 0);
    // Three columns fit the 320 px drawer: tokens ride under the session name.
    const head = el('tr', {}, el('th', { textContent: 'Session' }), el('th', { textContent: 'Requests', title: 'Requests sent today, counted as they left: turns, subagents, titles, compactions and stopped requests' }), ...(anyCost ? [el('th', { textContent: 'Cost' })] : []));
    const toks = (r: UsageRow) => r.input || r.output ? [el('span', { className: 'toks muted', textContent: `${fmt(r.input)} in, ${fmt(r.output)} out` })] : [];
    const row = (r: UsageRow, cls = '') => el('tr', { className: (r.current ? 'current ' : '') + cls },
      el('td', { title: r.subagents ? `${r.title} (with ${r.subagents} subagent${r.subagents > 1 ? 's' : ''})` : r.title }, el('span', { className: 'clamp', textContent: r.title }), ...toks(r)),
      el('td', { textContent: r.requests != null ? fmt(r.requests) : '' }),
      ...(anyCost ? [el('td', { textContent: r.cost && r.cost > 0 ? (r.cost < 0.0001 ? '<$0.0001' : `$${r.cost.toFixed(4)}`) : '' })] : []));
    const body = shown.map((r) => row(r));
    if (led) body.push(row({ title: 'This browser today', requests: counted(led) }, 'total'));
    const cols = el('colgroup', {}, el('col'), ...Array.from({ length: anyCost ? 2 : 1 }, () => el('col', { className: 'n' })));
    out.push(el('div', { className: 'tokens-wrap' }, el('table', { className: 'tokens' + (anyCost ? ' cost' : '') }, cols, el('thead', {}, head), el('tbody', {}, ...body))));
    out.push(el('p', { className: 'muted', textContent: 'Requests are today\'s, counted as Pouch sent them, so reverted, stopped and deleted turns, subagents and automatic titles are all in. Tokens and cost are each session\'s running totals (an informational estimate). The allowance above is BayLeaf\'s own figure and can move for reasons outside this browser, so the two are not expected to add up.' }));
  }
  host.replaceChildren(...out);
}
