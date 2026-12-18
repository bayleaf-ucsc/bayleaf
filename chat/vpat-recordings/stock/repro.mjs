// Re-test the defects from a production pass on a stock Open WebUI, so that
// nothing reported upstream depends on BayLeaf's configuration.
//
//   ./run.sh v0.14.1        (starts the container and the mock model, runs this)
//   ORIGIN=http://localhost:3101 LABEL=v0.14.1 node repro.mjs
//
// The instance is disposable: one admin account created by this script, one
// trivial tool, a scripted model (mock_llm.py). Output: one JSON document with
// an entry per defect. `reproduces` is this script's reading of the page; a
// person decides what to file.
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import {
  runAxe, axTree, summarizeTree, outline, focusState, focusedAx, press, tabWalk, tabCycle,
  liveLogInit, liveLog, liveSummary,
} from '../lib.mjs';

const origin = process.env.ORIGIN || 'http://127.0.0.1:3101';
// Loopback only: this script signs in as an administrator of whatever it is pointed at.
if (!['127.0.0.1', 'localhost', '[::1]'].includes(new URL(origin).hostname)) throw new Error('repro.mjs only runs against a loopback instance');
if (!process.env.STOCK_ADMIN_PASSWORD) throw new Error('STOCK_ADMIN_PASSWORD is not set; start through run.sh, which invents one per run');
const label = process.env.LABEL || 'stock';
const out = new URL(`../out/stock-${label}${process.env.A11Y_MODE === '1' ? '-accessibility-mode' : ''}/`, import.meta.url);
const account = { name: 'Synthetic Tester', email: 'tester@example.invalid', password: process.env.STOCK_ADMIN_PASSWORD };
const structured = 'Synthetic accessibility check.';
const results = {};
const here = async page => ({ ...(await focusState(page)), ...(await focusedAx(page)) });
const nameOf = step => step.axName || step.ariaLabel || step.text || step.id || step.tag;

async function api(token, path, body, method = body ? 'POST' : 'GET') {
  const response = await fetch(`${origin}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: response.status, data: await response.json().catch(() => null) };
}

async function check(id, title, fn) {
  try {
    results[id] = { title, ...(await fn()) };
  } catch (error) {
    results[id] = { title, reproduces: 'error', error: error.message.slice(0, 300) };
  }
  process.stdout.write(`${JSON.stringify({ id, reproduces: results[id].reproduces })}\n`);
}

await mkdir(out, { recursive: true });
let auth = await api(null, '/api/v1/auths/signup', account);
if (auth.status !== 200) auth = await api(null, '/api/v1/auths/signin', { email: account.email, password: account.password });
if (auth.status !== 200) throw new Error(`cannot sign in to the stock instance: ${auth.status}`);
const token = auth.data.token;
const version = (await api(null, '/api/version')).data;
const tool = await api(token, '/api/v1/tools/create', {
  id: 'synthetic_clock', name: 'Synthetic Clock', meta: { description: 'Returns a fixed string.' },
  content: '"""\ntitle: Synthetic Clock\n"""\n\n\nclass Tools:\n    def synthetic_time(self) -> str:\n        """Return a fixed synthetic time."""\n        return "12:00"\n',
});

// The second run against the same instance finds the tool already there.
if (tool.status !== 200 && (await api(token, '/api/v1/tools/id/synthetic_clock')).status !== 200) throw new Error(`the synthetic tool could not be created (status ${tool.status})`);
const browser = await chromium.launch({ headless: true });
let contrastState = null; // unknown until the first load, which also records the seen version
// Upstream gates several accessibility behaviors on its Accessibility Mode
// setting (Settings > Interface; stored as highContrastMode), so every check
// runs twice: A11Y_MODE=0 for defaults, A11Y_MODE=1 with the mode on.
const baseline = process.env.A11Y_MODE === '1';
async function open({ signedIn = true, reducedMotion = 'no-preference', highContrast = baseline } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion });
  await context.addInitScript(liveLogInit);
  // The stored version suppresses the "What's New" dialog, whose links would
  // otherwise take the first Enter of a walk off to GitHub.
  // Only this origin ever sees the token, wherever a stray link leads.
  if (signedIn) await context.addInitScript(([target, value, current]) => { if (location.origin !== target) return; localStorage.setItem('token', value); localStorage.setItem('version', current); }, [origin, token, version.version]);
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  if (signedIn) {
    // A just-started instance can render before its model list has loaded.
    for (let attempt = 0; ; attempt++) {
      await page.goto(`${origin}/?models=synthetic`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#chat-input', { state: 'visible' });
      const selected = await page.waitForFunction(() => /Selected model: \S/.test(document.querySelector('#model-selector-model-button')?.getAttribute('aria-label') ?? ''), null, { timeout: 15000 }).catch(() => null);
      if (selected) break;
      if (attempt >= 4) throw new Error('no model selected on the stock instance');
    }
    await page.waitForTimeout(1200);
    // First-run notices are not what is under test.
    await page.waitForSelector('[role="dialog"]', { timeout: 2500 }).catch(() => {});
    for (let index = 0; index < 3 && await page.locator('[role="dialog"]').count(); index++) { await page.keyboard.press('Escape'); await page.waitForTimeout(500); }
    // Change settings only after the interface has saved its own: writing them
    // before the first load left a fresh instance with no model selected.
    if (highContrast !== contrastState) {
      const current = (await api(token, '/api/v1/users/user/settings')).data ?? {};
      // Recording the seen version is what the "What's New" dialog's own button does.
      await api(token, '/api/v1/users/user/settings/update', { ...current, ui: { ...(current.ui ?? {}), highContrastMode: highContrast, version: version.version } });
      contrastState = highContrast;
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#chat-input', { state: 'visible' });
      await page.waitForTimeout(1500);
    }
    await page.evaluate(() => document.querySelector('#chat-input')?.focus());
  }
  return page;
}
const done = page => page.waitForFunction(() => document.querySelectorAll('button.copy-response-button').length >= 1, null, { timeout: 60000 });
async function reach(page, pattern, { key = 'Tab', max = 200 } = {}) {
  const walk = await tabWalk(page, { max, key, until: step => pattern.test(nameOf(step)) });
  if (!walk.reached) throw new Error(`not reachable by ${key}: ${pattern}`);
  return walk.trail.length;
}
async function reachId(page, id) {
  const walk = await tabWalk(page, { max: 200, until: step => step.id === id });
  if (!walk.reached) throw new Error(`not reachable by Tab: #${id}`);
}
async function send(page, text) {
  await reachId(page, 'chat-input').catch(() => page.evaluate(() => document.querySelector('#chat-input').focus()));
  await page.keyboard.type(text, { delay: 5 });
  await press(page, 'Enter');
}

// One conversation serves several checks.
let page = await open();
const since = await page.evaluate(() => performance.now());
await send(page, structured);
await done(page);
await page.waitForTimeout(1500);
const liveEvents = await liveLog(page, since);
const conversationTree = await axTree(page);
const conversationAxe = await runAxe(page);
await page.screenshot({ path: new URL('conversation.png', out).pathname });

await check('code-editor-tab', 'Code block in a reply captures Tab', async () => {
  const lap = await tabCycle(page);
  const stuck = lap.stuck?.[0];
  const attrs = await page.evaluate(() => { const el = document.querySelector('.cm-content'); return el ? { role: el.getAttribute('role'), label: el.getAttribute('aria-label'), describedby: el.getAttribute('aria-describedby'), contenteditable: el.getAttribute('contenteditable'), readonly: el.getAttribute('aria-readonly') } : null; });
  return { reproduces: Boolean(stuck?.tabConsumed), stuck, editor: attrs, lapClosed: lap.closed, stops: lap.trail.length };
});

await check('streaming-log', 'Streaming re-adds text to the log region', async () => {
  const summary = liveSummary(liveEvents);
  // The transcript's live region has changed shape between releases, so take
  // whichever region received the most additions.
  const log = [...summary].sort((a, b) => b.additions - a.additions)[0];
  const answer = await page.evaluate(() => {
    const regions = [...document.querySelectorAll('main [aria-live]')].filter(el => el.innerText.includes('Tide pools'));
    const el = regions.at(-1);
    // Same definition of text as the additions: textContent without style or script.
    return el ? { textContentChars: window.__live.rendered(el).length, innerTextChars: el.innerText.length, attrs: Object.fromEntries([...el.attributes].filter(a => /aria|role/.test(a.name)).map(a => [a.name, a.value])), logRolePresent: Boolean(document.querySelector('[role="log"]')) } : null;
  });
  // "Reproduces" means only this: the reply reached its live region as many separate additions with text of nonzero length (whitespace counts).
  return { reproduces: Boolean(log && answer) && log.textAdditions > 20, log, answer,
    status: summary.filter(entry => entry !== log && entry.samples.length).map(entry => ({ region: entry.region, samples: entry.samples })) };
});

await check('structure', 'Structural markup items', async () => {
  const summary = summarizeTree(conversationTree);
  const lines = outline(conversationTree);
  const names = summary.named.map(control => control.name);
  const count = name => names.filter(item => item === name).length;
  const order = await page.evaluate(() => {
    const before = (a, b) => a && b ? Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) : null;
    const composer = document.querySelector('#chat-input');
    const strip = document.querySelector('[role="tablist"]');
    return { tablistPresent: Boolean(strip), composerPrecedesTabStrip: before(composer, strip), tabStripTop: strip?.getBoundingClientRect().top, composerTop: composer.getBoundingClientRect().top };
  });
  return { reproduces: 'see fields', axe: conversationAxe.violations.map(v => ({ id: v.id, count: v.count, nodes: v.nodes.map(n => `${n.target} :: ${n.detail}`).slice(0, 3) })),
    headings: summary.headings, landmarks: summary.landmarks, copyButtons: count('Copy'), editButtons: count('Edit'), newChatLinks: summary.named.filter(c => c.name === 'New Chat').length, order,
    tablist: lines.filter(line => /tablist|^\s+tab /.test(line)).concat(lines.slice(lines.findIndex(line => /tablist/.test(line)), lines.findIndex(line => /tablist/.test(line)) + 4)) };
});

await check('stop-focus', 'Focus after Stop', async () => {
  await send(page, 'LONG synthetic accessibility check.');
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.getAttribute('aria-label') === 'Stop'));
  await page.waitForTimeout(800);
  const presses = await reach(page, /^Stop$/, { max: 10 });
  await press(page, 'Enter');
  await page.waitForTimeout(1500);
  const after = await here(page);
  return { reproduces: after.tag === 'body', presses, focusAfter: nameOf(after) };
});
await page.context().close();

page = await open();
await check('temporary-chat', 'Temporary Chat exposes no state', async () => {
  await reach(page, /^Temporary Chat$/);
  const read = () => page.evaluate(() => { const el = document.activeElement; return Object.fromEntries([...el.attributes].filter(a => /aria|title/.test(a.name)).map(a => [a.name, a.value])); });
  const before = await read();
  const t = await page.evaluate(() => performance.now());
  await press(page, 'Enter');
  await page.waitForTimeout(1000);
  const after = await read();
  const ax = await focusedAx(page);
  const live = liveSummary(await liveLog(page, t)).filter(entry => entry.samples.length);
  const on = /temporary-chat=true/.test(page.url());
  await page.screenshot({ path: new URL('temporary-chat-on.png', out).pathname });
  await press(page, 'Enter');
  return { reproduces: on && JSON.stringify(before) === JSON.stringify(after) && !live.length, toggledOn: on, before, after, ax, live };
});

await check('tools-view-focus', 'Tools view of the composer menu drops focus and ignores arrows', async () => {
  const toMenu = await tabWalk(page, { max: 200, until: step => step.id === 'input-menu-button' });
  if (!toMenu.reached) throw new Error('composer menu button not reachable');
  await press(page, 'Enter');
  await page.waitForTimeout(500);
  const items = [];
  for (let index = 0; index < 8; index++) { const step = await here(page); items.push(nameOf(step)); if (/^Tools/.test(nameOf(step))) break; await press(page, 'ArrowDown'); }
  const onTools = /^Tools/.test(nameOf(await here(page)));
  await press(page, 'Enter');
  await page.waitForTimeout(700);
  const afterEnter = await here(page);
  // Arrows count as working only if focus lands on a different item each time.
  const arrowStops = [nameOf(afterEnter)];
  for (let index = 0; index < 3; index++) { await press(page, 'ArrowDown'); const step = await here(page); arrowStops.push(step.tag === 'body' ? 'body' : `${step.axRole}:${nameOf(step)}`); }
  const arrowsMove = arrowStops.slice(1).every((stop, index) => stop !== 'body' && stop !== arrowStops[index] && !stop.endsWith(`:${arrowStops[index]}`)) && new Set(arrowStops.slice(1)).size > 1;
  for (let index = 0; index < 3; index++) await press(page, 'ArrowUp');
  const tree = await axTree(page);
  const menu = outline(tree, { rootRole: 'menu', max: 20 });
  const axe = await runAxe(page);
  await page.screenshot({ path: new URL('tools-view.png', out).pathname });
  const tabs = [];
  for (let index = 0; index < 5; index++) { await press(page, 'Tab'); tabs.push(nameOf(await here(page))); }
  // Leave the tool switched on for the tool-call check.
  const toRow = await tabWalk(page, { max: 8, key: 'Shift+Tab', until: step => /Synthetic Clock/.test(nameOf(step)) });
  let checked = null;
  if (toRow.reached) { await press(page, 'Enter'); await page.waitForTimeout(400); checked = (await axTree(page)).find(n => !n.ignored && /Synthetic Clock/.test(n.name) && n.role === 'menuitemcheckbox')?.checked; }
  for (let index = 0; index < 3; index++) await press(page, 'Escape');
  if (!onTools) throw new Error('the Tools item was not reached, so the Tools view was not tested');
  if (String(checked) !== 'true') throw new Error('the synthetic tool could not be switched on by keyboard');
  return { reproduces: afterEnter.tag === 'body' || !arrowsMove, menuItems: items, onTools, focusAfterEnter: nameOf(afterEnter), arrowDownStops: arrowStops, arrowsMoveBetweenItems: arrowsMove, tabReaches: tabs, menu,
    axe: axe.violations.filter(v => v.id === 'aria-required-children').map(v => v.nodes.map(n => `${n.target} :: ${n.detail}`)), toolChecked: checked };
});

await check('tool-call-name', 'Tool-call row is named "Toggle details"', async () => {
  await send(page, 'TOOL synthetic accessibility check.');
  await done(page);
  await page.waitForTimeout(1500);
  const tree = await axTree(page);
  const rows = await page.evaluate(() => [...document.querySelectorAll('main [aria-label="Toggle details"]')].map(el => ({ tag: el.tagName.toLowerCase(), role: el.getAttribute('role'), visibleText: el.innerText.replace(/\s+/g, ' ').trim().slice(0, 80), expanded: el.getAttribute('aria-expanded') })));
  const axe = await runAxe(page);
  await page.screenshot({ path: new URL('tool-call.png', out).pathname });
  return { reproduces: rows.some(row => row.visibleText && !/toggle details/i.test(row.visibleText)), rows, log: outline(tree, { rootRole: 'region', max: 30 }),
    axe: axe.violations.filter(v => v.id === 'label-content-name-mismatch').map(v => v.nodes.map(n => `${n.target} :: ${n.html}`)) };
});
await page.context().close();

page = await open();
await check('picker-escape-focus', 'Escape from the model selector with an option focused', async () => {
  await reach(page, /^Selected model:/);
  await press(page, 'Enter');
  await page.waitForTimeout(500);
  const axe = await runAxe(page);
  await press(page, 'Tab'); await press(page, 'Tab');
  const on = await here(page);
  await press(page, 'Escape');
  await page.waitForTimeout(400);
  const after = await here(page);
  return { reproduces: after.tag === 'body', focusBefore: `${on.axRole}:${nameOf(on)}`, focusAfter: nameOf(after), nestedInteractive: axe.violations.filter(v => v.id === 'nested-interactive').map(v => v.nodes.map(n => n.target)) };
});

await check('viewport-meta', 'maximum-scale=1 in the viewport meta', async () => {
  const content = await page.evaluate(() => document.querySelector('meta[name="viewport"]')?.content);
  return { reproduces: /maximum-scale\s*=\s*1(\.0)?\b/.test(content ?? '') || /user-scalable\s*=\s*no/.test(content ?? ''), content };
});

await check('input-focus-ring', 'Text inputs show no focus indicator beyond the caret', async () => {
  const styles = () => page.evaluate(() => { const list = []; for (let node = document.querySelector('#chat-input'), depth = 0; node && depth < 7; node = node.parentElement, depth++) { const css = getComputedStyle(node); list.push([css.outlineStyle, css.outlineWidth, css.outlineColor, css.boxShadow, css.borderColor].join('|')); } return list; });
  await page.evaluate(() => document.querySelector('#chat-input').blur());
  await reachId(page, 'chat-input');
  const focused = await styles();
  const step = await here(page);
  await press(page, 'Tab');
  const next = await here(page);
  const blurred = await styles();
  return { reproduces: !step.indicator && focused.every((style, index) => style === blurred[index]), composerOutline: step.outline, anyAncestorChange: focused.some((style, index) => style !== blurred[index]), neighborOutline: next.outline, neighbor: nameOf(next) };
});

await check('contrast', 'Secondary text contrast, light theme', async () => {
  const collect = async where => (await runAxe(page)).violations.filter(v => v.id === 'color-contrast').flatMap(v => v.nodes.map(n => `${where}: ${n.target} :: ${n.detail.replace('Element has insufficient color contrast of ', '').slice(0, 90)} :: ${n.html.replace(/<[^>]+>/g, ' ').trim().slice(0, 40)}`));
  const found = await collect('new chat');
  const opener = await tabWalk(page, { max: 200, until: step => /^Open Sidebar$/.test(nameOf(step)) });
  if (opener.reached) { await press(page, 'Enter'); await page.waitForTimeout(700); found.push(...await collect('sidebar open')); }
  const folder = await tabWalk(page, { max: 200, until: step => /^New Folder$/.test(nameOf(step)) });
  if (folder.reached) { await press(page, 'Enter'); await page.waitForTimeout(700); found.push(...await collect('create folder dialog')); await page.screenshot({ path: new URL('create-folder.png', out).pathname }); await press(page, 'Escape'); }
  return { reproduces: found.length > 0, nodes: [...new Set(found)] };
});
await page.context().close();

page = await open({ highContrast: true });
await check('contrast-accessibility-mode', 'Same views with Accessibility Mode on', async () => {
  const found = (await runAxe(page)).violations.filter(v => v.id === 'color-contrast').flatMap(v => v.nodes.map(n => `new chat: ${n.target} :: ${n.detail.slice(42, 130)}`));
  await page.screenshot({ path: new URL('accessibility-mode.png', out).pathname });
  const state = await page.evaluate(() => ({ viewport: document.querySelector('meta[name="viewport"]')?.content, composer: document.querySelector('#chat-input')?.tagName, dialogs: document.querySelectorAll('[role="dialog"]').length, setting: JSON.parse(localStorage.getItem('settings') ?? '{}').highContrastMode ?? null }));
  const walk = await tabWalk(page, { max: 60, until: item => item.id === 'chat-input' });
  const step = walk.reached ? walk.trail.at(-1) : { outline: 'not reached', firstStops: walk.trail.slice(0, 8).map(nameOf) };
  Object.assign(step, { state });
  return { reproduces: found.length > 0, nodes: found, composerOutline: step.outline, composerIndicator: step.indicator, composerWrapperRing: step.wrapperRing ?? null, state: step.state, firstStops: step.firstStops };
});
await page.context().close();

page = await open({ signedIn: false });
await check('signin-heading', 'Sign-in page title is not a heading', async () => {
  await page.goto(`${origin}/auth`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  const summary = summarizeTree(await axTree(page));
  const axe = await runAxe(page);
  await page.screenshot({ path: new URL('signin.png', out).pathname });
  return { reproduces: summary.headings.length === 0, headings: summary.headings, landmarks: summary.landmarks, axe: axe.violations.map(v => `${v.id} x${v.count}`) };
});
await page.context().close();

await check('reduced-motion', 'Streaming animations under prefers-reduced-motion', async () => {
  const seen = {};
  for (const preference of ['no-preference', 'reduce']) {
    const p = await open({ reducedMotion: preference });
    await send(p, 'LONG synthetic accessibility check.');
    const names = new Set();
    for (let index = 0; index < 40; index++) {
      const running = await p.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && a.effect?.target?.closest?.('main') && a.effect.target.getClientRects().length).map(a => a.animationName ?? a.transitionProperty ?? 'script')).catch(() => []); // the page navigates to the new chat once
      for (const name of running) names.add(name);
      await p.waitForTimeout(150);
    }
    seen[preference] = [...names].sort();
    await p.context().close();
  }
  return { reproduces: seen.reduce.some(name => !['opacity', 'color', 'background-color'].includes(name)), runningInTranscript: seen };
});

await browser.close();
const errors = Object.entries(results).filter(([, value]) => value.reproduces === 'error').map(([id]) => id);
const document_ = { label, accessibilityMode: baseline, origin, version, capturedAt: new Date().toISOString(), chromium: browser.version(), toolCreated: tool.status, results };
await writeFile(new URL('repro.json', out), `${JSON.stringify(document_, null, 1)}\n`);
process.stdout.write(`${JSON.stringify({ wrote: new URL('repro.json', out).pathname, version, errors })}\n`);
// A check that could not be carried out is a failed run, not a negative finding.
if (errors.length) process.exitCode = 1;
