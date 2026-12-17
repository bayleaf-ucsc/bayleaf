// Local accessibility pass over production BayLeaf Chat, without a screen reader.
//
//   BAYLEAF_PROBE_BOOTSTRAP=/abs/bootstrap.secrets.json node pass.mjs [scene ...]
//
// Scenes are independent and each writes <out>/<scene>.json (default
// ../../politics/vpat-chat-videos/<date>/). Screenshots and videos go to
// out/<date>/ here, which git ignores. Evidence is raw measurement; conformance
// judgments are made by a person reading it (see ../../politics/VPAT-chat.md). Chats are created only in the dedicated
// synthetic account, tagged at creation, and deleted by exact id with the
// deletion verified. The account must start empty and must never hold more than
// three chats at once: the production browser probe shares it and refuses to
// clean up past five.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import {
  origin, axeVersion, signIn, chatApi, runAxe, axTree, summarizeTree, focusState, focusedAx,
  outline, press, tabWalk, tabCycle, briefStep, trailSummary, liveLogInit, liveLog, liveSummary, reflow, motion,
} from './lib.mjs';

const date = new Date().toISOString().slice(0, 10);
const out = new URL(`${process.env.PASS_MEDIA || `out/${date}`}/`, new URL('.', import.meta.url));
const manifests = new URL(`${process.env.PASS_MANIFESTS || `../../politics/vpat-chat-videos/${date}`}/`, new URL('.', import.meta.url));
const listPath = '/api/v1/chats/list?page=1&include_pinned=true&include_folders=true';
const folderPrefix = 'bayleaf-vpat';
const uuid = /^[0-9a-f-]{36}$/;

let browser;
let session;
let api;
const created = new Map(); // chat id -> marker
const log = (...parts) => process.stdout.write(`${parts.map(part => typeof part === 'string' ? part : JSON.stringify(part)).join(' ')}\n`);

async function open({ width = 1280, height = 720, scale = 1, reducedMotion = 'no-preference', video, signedIn = true, sidebar } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    reducedMotion,
    ...(video ? { recordVideo: { dir: new URL('video-tmp/', out).pathname, size: { width, height } } } : {}),
  });
  await context.addInitScript(liveLogInit);
  if (signedIn) {
    await context.addInitScript(([target, token, sidebarState]) => {
      if (location.origin !== target) return;
      localStorage.setItem('token', token);
      if (sidebarState !== null) localStorage.setItem('sidebar', sidebarState);
    }, [origin, session.token, sidebar === undefined ? null : String(sidebar)]);
  }
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  // Tag every chat this page creates, and learn its id from the creation reply.
  const marker = `bayleaf-vpat-v1:${Date.now()}:${crypto.randomUUID()}`;
  page.marker = marker;
  page.chatIds = [];
  page.requestShapes = [];
  await page.route(`${origin}/api/v1/chats/new`, route => route.request().method() === 'POST' ? route.abort() : route.continue());
  await page.route(`${origin}/api/chat/completions`, async route => {
    const body = JSON.parse(route.request().postData());
    body.chat_variables = { ...body.chat_variables, bayleaf_probe: marker };
    page.requestShapes.push({ model: body.model, chat_id: body.chat_id ? String(body.chat_id).split(':')[0].replace(/^[0-9a-f-]{36}$/, '<uuid>') : null,
      tool_ids: body.tool_ids, stream: body.stream });
    const response = await route.fetch({ postData: JSON.stringify(body) });
    const data = await response.json().catch(() => null);
    if (uuid.test(data?.chat_id) && !created.has(data.chat_id)) {
      created.set(data.chat_id, marker);
      page.chatIds.push(data.chat_id);
    }
    await route.fulfill({ response });
  });
  return page;
}

async function close(page, videoName) {
  const video = page.video();
  await page.context().close();
  if (video && videoName) {
    const { rm } = await import('node:fs/promises');
    const { execFileSync } = await import('node:child_process');
    const webm = await video.path();
    const target = new URL(`${videoName}.mp4`, out).pathname;
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', webm, '-c:v', 'libx264', '-crf', '24', '-preset', 'medium',
      '-pix_fmt', 'yuv420p', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-movflags', '+faststart', '-an', target]);
    await rm(webm, { force: true });
    return `${videoName}.mp4`;
  }
  return null;
}

async function ready(page, model = 'basic') {
  await page.goto(`${origin}/?model=${model}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#chat-input', { state: 'visible' });
  // The composer appears before set-up selects the model (see ../probe/AGENTS.md).
  await page.waitForFunction(() => /Selected model: \S/.test(document.querySelector('#model-selector-model-button')?.getAttribute('aria-label') ?? ''));
  await page.waitForTimeout(1200);
}

async function deleteChat(id) {
  const marker = created.get(id);
  const record = await api(`/api/v1/chats/${id}`);
  if (record.status === 401) { created.delete(id); return 'already_absent'; }
  assert.equal(record.status, 200);
  assert.equal(record.data.user_id, session.userId);
  assert.equal(record.data.variables?.bayleaf_probe, marker, 'refusing to delete a chat without this run\'s marker');
  const removed = await api(`/api/v1/chats/${id}`, { method: 'DELETE' });
  assert.equal(removed.status, 200);
  assert.equal((await api(`/api/v1/chats/${id}`)).status, 401);
  created.delete(id);
  return 'deleted_by_api';
}

async function cleanup() {
  const results = {};
  for (const id of [...created.keys()]) results[id.slice(0, 8)] = await deleteChat(id).catch(error => `FAILED ${error.message}`);
  const folders = await api('/api/v1/folders/');
  for (const folder of folders.data ?? []) {
    if (!folder.name.startsWith(folderPrefix)) continue;
    const removed = await api(`/api/v1/folders/${folder.id}`, { method: 'DELETE' });
    results[`folder ${folder.name}`] = removed.status === 200 ? 'deleted_by_api' : `FAILED ${removed.status}`;
  }
  const chats = await api(listPath);
  const after = await api('/api/v1/folders/');
  return { results, chatsRemaining: chats.data?.length, foldersRemaining: after.data?.length };
}

async function snapshot(page) {
  const tree = summarizeTree(await axTree(page));
  return { axe: await runAxe(page), tree };
}

const scenes = {};

// Signed-out sign-in page. The campus identity provider behind the button is
// CILogon's surface, not BayLeaf's, and is not driven here.
scenes.signin = async () => {
  const page = await open({ signedIn: false });
  await page.goto(`${origin}/auth`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  const result = { url: page.url(), title: await page.title(), ...(await snapshot(page)) };
  result.document = await page.evaluate(() => ({
    lang: document.documentElement.lang,
    viewportMeta: document.querySelector('meta[name=viewport]')?.content,
    visibleText: document.body.innerText.replace(/\s+/g, ' ').trim().slice(0, 200),
    titleElement: (() => { const el = [...document.querySelectorAll('body *')].find(node => node.childElementCount === 0 && /^Sign in to/.test(node.textContent.trim())); return el ? el.tagName.toLowerCase() : null; })(),
    skipTarget: document.querySelector('a[href^="#"]')?.getAttribute('href'),
    skipTargetExists: Boolean(document.querySelector(document.querySelector('a[href^="#"]')?.getAttribute('href') || 'x-none')),
  }));
  const walk = await tabWalk(page, { max: 6 });
  result.tabTrail = walk.trail;
  result.tab = trailSummary(walk.trail);
  await page.screenshot({ path: new URL('2.4.7-signin-focus.png', out).pathname });
  // Operate the one control by keyboard and record only where it leads.
  await page.evaluate(() => document.activeElement?.blur());
  const toButton = await tabWalk(page, { max: 6, until: step => /Continue with/.test(step.axName ?? '') });
  if (toButton.reached) {
    await Promise.all([page.waitForURL(url => new URL(url).host !== new URL(origin).host, { timeout: 15000 }).catch(() => {}), page.keyboard.press('Enter')]);
    result.signInButtonLeadsTo = new URL(page.url()).host;
    await page.goto(`${origin}/auth`, { waitUntil: 'networkidle' });
  }
  result.motion = await motion(page);
  await close(page);
  for (const [name, options] of Object.entries({ 'zoom200 (640x360 @2x)': { width: 640, height: 360, scale: 2 }, 'reflow320 (320x256 @4x)': { width: 320, height: 256, scale: 4 } })) {
    const small = await open({ signedIn: false, ...options });
    await small.goto(`${origin}/auth`, { waitUntil: 'networkidle' });
    await small.waitForTimeout(800);
    result[name] = { ...(await reflow(small)), buttonVisible: await small.getByRole('button', { name: /Continue with/ }).isVisible() };
    await small.screenshot({ path: new URL(`1.4.10-signin-${options.width}.png`, out).pathname });
    await close(small);
  }
  return result;
};

// Signed-in opening screen, sidebar closed and open.
scenes.landing = async () => {
  const result = {};
  for (const sidebar of [false, true]) {
    const page = await open({ sidebar });
    await ready(page);
    const key = sidebar ? 'sidebarOpen' : 'sidebarClosed';
    result[key] = { title: await page.title(), ...(await snapshot(page)) };
    result[key].focusOnLoad = { ...(await focusState(page)), ...(await focusedAx(page)) };
    const lap = await tabCycle(page);
    result[key].tabTrail = lap.trail.map(briefStep);
    result[key].tab = { cycleClosed: lap.closed, leavesDocument: lap.leavesDocument, ...trailSummary(lap.trail) };
    // The skip link: reach it by keyboard, activate it, see where focus lands.
    const toSkip = await tabWalk(page, { max: 160, until: step => /^Skip to/.test(step.axName ?? '') });
    if (toSkip.reached) {
      await page.screenshot({ path: new URL(`2.4.1-skip-link-${key}.png`, out).pathname });
      await page.keyboard.press('Enter');
      await page.waitForTimeout(300);
      const afterSkip = { ...(await focusState(page)), ...(await focusedAx(page)), hash: await page.evaluate(() => location.hash) };
      const next = await tabWalk(page, { max: 1 });
      result[key].skipLink = { afterSkip, nextTabStop: briefStep(next.trail[0]) };
    } else {
      result[key].skipLink = { reached: false };
    }
    result[key].composer = await page.evaluate(() => {
      const el = document.querySelector('#chat-input');
      return { tag: el.tagName.toLowerCase(), role: el.getAttribute('role'), ariaLabel: el.getAttribute('aria-label'), multiline: el.getAttribute('aria-multiline'), contenteditable: el.getAttribute('contenteditable') };
    });
    // Is there any focus indicator on the composer beyond the text caret?
    const boxStyles = () => page.evaluate(() => {
      const styles = [];
      for (let node = document.querySelector('#chat-input'), depth = 0; node && depth < 7; node = node.parentElement, depth++) {
        const css = getComputedStyle(node);
        styles.push([css.outlineStyle, css.outlineWidth, css.outlineColor, css.boxShadow, css.borderColor, css.backgroundColor].join(' | '));
      }
      return styles;
    });
    await reach(page, /^(How can I help|Send a Message)/, { max: 200 });
    const focusedStyles = await boxStyles();
    await page.screenshot({ path: new URL(`2.4.7-composer-focused-${key}.png`, out).pathname });
    await press(page, 'Tab');
    const blurredStyles = await boxStyles();
    result[key].composerFocusStyle = { ancestorsCompared: focusedStyles.length, anyComputedStyleDifference: focusedStyles.some((style, index) => style !== blurredStyles[index]),
      caretColor: await page.evaluate(() => getComputedStyle(document.querySelector('#chat-input')).caretColor) };
    result[key].motion = await motion(page);
    await close(page);
  }
  return result;
};

const structuredPrompt = 'Synthetic accessibility check. Do not use tools. Reply with exactly these parts in order: ' +
  'a level-2 heading "Synthetic check"; a bulleted list with two items; a table with two columns and two rows; ' +
  'a one-line Python code block; then four sentences about tide pools.';

// What the composer's controls and the transcript look like at one instant.
const streamSample = () => {
  const form = document.querySelector('#chat-input')?.closest('form') ?? document;
  const logs = [...document.querySelectorAll('[role="log"], [aria-live]')].map(region =>
    `${region.tagName.toLowerCase()}${region.id ? `#${region.id}` : ''}[role=${region.getAttribute('role')} live=${region.getAttribute('aria-live')} busy=${region.getAttribute('aria-busy')}] chars=${region.textContent.length}`);
  return {
    t: Math.round(performance.now()),
    focus: document.activeElement?.id || document.activeElement?.tagName.toLowerCase(),
    composerButtons: [...form.querySelectorAll('button')].filter(button => button.getClientRects().length)
      .map(button => `${button.getAttribute('aria-label') ?? `(no aria-label: "${button.innerText.trim().slice(0, 20)}")`}${button.disabled ? ' [disabled]' : ''}`),
    regions: logs,
    busy: [...document.querySelectorAll('[aria-busy="true"]')].length,
    done: document.querySelectorAll('button.copy-response-button').length,
  };
};

// Send whatever is in the composer with Enter and watch the stream.
async function sendAndWatch(page, { expected = 1, timeout = 120000 } = {}) {
  const since = await page.evaluate(() => performance.now());
  await page.keyboard.press('Enter');
  const samples = [];
  let midStream = null;
  const deadline = Date.now() + timeout;
  for (;;) {
    const sample = await page.evaluate(streamSample);
    samples.push(sample);
    if (!midStream && sample.composerButtons.some(label => /stop/i.test(label))) {
      const tree = await axTree(page);
      midStream = { live: summarizeTree(tree).live, stop: tree.filter(node => node.role === 'button' && /stop/i.test(node.name)).map(node => node.name),
        outline: outline(tree) };
    }
    if (sample.done >= expected) break;
    assert.ok(Date.now() < deadline, 'answer did not complete');
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(1500);
  const events = await liveLog(page, since);
  const distinct = [];
  for (const sample of samples) {
    const shape = JSON.stringify([sample.focus, sample.composerButtons, sample.busy, sample.regions.map(region => region.replace(/chars=\d+/, ''))]);
    if (distinct.at(-1)?.shape !== shape) distinct.push({ shape, atMs: Math.round(sample.t - since), ...sample });
  }
  return {
    seconds: Math.round((samples.at(-1).t - since) / 100) / 10,
    states: distinct.map(({ shape, t, ...rest }) => rest),
    midStream,
    live: liveSummary(events),
    liveTimeline: events.filter(event => event.kind !== 'removal' && (event.chars > 0 || event.kind !== 'addition')).slice(0, 80).map(event => `${Math.round(event.t - since)}ms r${event.region} ${event.kind}${event.attr ? `:${event.attr}` : ''} ${event.chars ?? ''} "${event.text ?? ''}"`),
    liveEventCount: events.length,
  };
}

scenes.conversation = async () => {
  const page = await open({ video: true });
  await ready(page);
  const result = { focusOnLoad: (await focusState(page)).id };
  await page.keyboard.type(structuredPrompt, { delay: 8 });
  result.beforeSend = (await page.evaluate(streamSample)).composerButtons;
  result.stream = await sendAndWatch(page);
  result.request = page.requestShapes;
  result.url = page.url().replace(/[0-9a-f-]{36}/, '<chat>');
  result.title = await page.title();
  result.focusAfterAnswer = { ...(await focusState(page)), ...(await focusedAx(page)) };
  const tree = await axTree(page);
  result.tree = summarizeTree(tree);
  result.outline = outline(tree);
  result.axe = await runAxe(page);
  await page.screenshot({ path: new URL('1.3.1-conversation.png', out).pathname });
  const lap = await tabCycle(page);
  result.tabTrail = lap.trail.map(briefStep);
  result.tab = { cycleClosed: lap.closed, trapped: lap.trapped, stuck: lap.stuck, note: lap.note, ...trailSummary(lap.trail) };
  result.finalAnswerChars = await page.evaluate(() => document.querySelector('[role="log"]')?.innerText.length);
  result.video = await close(page, '4.1.3-streamed-answer');
  return result;
};

const here = async page => ({ ...(await focusState(page)), ...(await focusedAx(page)) });
const nameOf = step => step.axName || step.ariaLabel || step.text || step.id || step.tag;

// Reach a control by Tab alone (either direction), never by script focus.
async function reach(page, pattern, { key = 'Tab', max = 160 } = {}) {
  const walk = await tabWalk(page, { max, key, until: step => pattern.test(step.axName ?? '') });
  assert.ok(walk.reached, `not reachable by ${key}: ${pattern}`);
  return { presses: walk.trail.length, ...briefStep(walk.trail.at(-1)) };
}

const popupRoles = ['menu', 'listbox', 'dialog', 'alertdialog'];
const popupOutline = tree => popupRoles.flatMap(role => outline(tree, { rootRole: role, max: 60 })).slice(0, 80);

// Open a popup from the focused trigger and record how it behaves under the
// keyboard: where focus goes, what arrows and Tab do, whether Escape closes it
// and hands focus back.
async function probePopup(page, { openKey = 'Enter', arrows = 3, escape = true, shot } = {}) {
  const trigger = await here(page);
  await press(page, openKey);
  await page.waitForTimeout(500);
  const tree = await axTree(page);
  const record = {
    trigger: { name: nameOf(trigger), role: trigger.axRole },
    triggerStateOpen: tree.filter(node => !node.ignored && node.name === trigger.axName && node.role === trigger.axRole)
      .map(node => ({ expanded: node.expanded, pressed: node.pressed, hasPopup: node.hasPopup }))[0],
    opened: summarizeTree(tree).dialogs,
    outline: popupOutline(tree),
    focusOnOpen: briefStep(await here(page)),
    axe: await runAxe(page),
  };
  if (shot) await page.screenshot({ path: new URL(`${shot}.png`, out).pathname });
  record.arrowDown = [];
  for (let index = 0; index < arrows; index++) {
    await press(page, 'ArrowDown');
    const step = await here(page);
    record.arrowDown.push({ name: nameOf(step), role: step.axRole, indicator: step.indicator });
  }
  record.tab = [];
  for (let index = 0; index < 2; index++) {
    await press(page, 'Tab');
    const step = await here(page);
    record.tab.push({ name: nameOf(step), role: step.axRole, indicator: step.indicator });
  }
  record.stillOpenAfterTab = summarizeTree(await axTree(page)).dialogs;
  if (escape) {
    await press(page, 'Escape');
    await page.waitForTimeout(400);
    const after = await here(page);
    record.afterEscape = { open: summarizeTree(await axTree(page)).dialogs, focus: nameOf(after), focusReturnedToTrigger: nameOf(after) === nameOf(trigger) };
  }
  return record;
}

scenes.picker = async () => {
  const page = await open();
  await ready(page);
  const result = { reach: await reach(page, /^Selected model:/) };
  result.popup = await probePopup(page, { shot: '4.1.2-model-picker' });
  // Choose Help by keyboard: reopen, type to filter, Enter.
  await reach(page, /^Selected model:/, { max: 200 });
  await press(page, 'Enter');
  await page.waitForTimeout(500);
  result.searchField = briefStep(await here(page));
  await page.keyboard.type('help', { delay: 40 });
  await page.waitForTimeout(600);
  result.filtered = popupOutline(await axTree(page));
  result.liveAfterFilter = liveSummary(await liveLog(page)).filter(entry => entry.textChanges || entry.textAdditions).map(entry => ({ region: entry.region, samples: entry.samples }));
  await press(page, 'ArrowDown');
  result.afterArrow = briefStep(await here(page));
  result.activeDescendant = await page.evaluate(() => document.activeElement?.getAttribute('aria-activedescendant'));
  await press(page, 'Enter');
  await page.waitForTimeout(800);
  result.selectedAfterEnter = await page.evaluate(() => document.querySelector('#model-selector-model-button')?.getAttribute('aria-label'));
  result.focusAfterSelect = nameOf(await here(page));
  await close(page);
  return result;
};

const webPrompt = 'Synthetic accessibility check. Use the web search tool exactly once to look up "UC Santa Cruz banana slug mascot", then answer in two sentences.';

// State of every toolkit row in the open Tools submenu, as the tree reports it.
const toolRows = tree => tree.filter(node => !node.ignored && /Web Context|Code Sandbox|Campus Directory|Google Workspace|Whole Document/.test(node.name ?? '') &&
  !['StaticText', 'InlineTextBox', 'generic', 'paragraph'].includes(node.role))
  .map(node => ({ role: node.role, name: node.name, checked: node.checked, pressed: node.pressed, selected: node.selected }));

async function arrowTo(page, pattern, max = 12) {
  for (let index = 0; index < max; index++) {
    const step = await here(page);
    if (pattern.test(nameOf(step))) return { presses: index, ...briefStep(step) };
    await press(page, 'ArrowDown');
  }
  return { reached: false, last: nameOf(await here(page)) };
}

scenes.toolkits = async () => {
  const page = await open({ video: true });
  await ready(page);
  const result = { reach: await reach(page, /^More$/) };
  result.menu = await probePopup(page, { shot: '4.1.2-composer-menu', arrows: 5 });
  // Into the Tools submenu, by keyboard.
  await reach(page, /^More$/, { max: 200 });
  await press(page, 'Enter');
  await page.waitForTimeout(400);
  result.toolsItem = await arrowTo(page, /^Tools/);
  await press(page, 'Enter');
  await page.waitForTimeout(600);
  let tree = await axTree(page);
  result.toolsMenu = { outline: popupOutline(tree), focus: briefStep(await here(page)), rows: toolRows(tree), axe: await runAxe(page) };
  await page.screenshot({ path: new URL('4.1.2-tools-menu.png', out).pathname });
  // Arrow keys do nothing in this view (recorded), Tab reaches the rows.
  await press(page, 'ArrowDown');
  result.toolsMenu.arrowDownMovesFocus = (await here(page)).tag !== 'body';
  // Toggle Web Context with Enter and Code Sandbox with Space; read state back.
  result.toggles = {};
  for (const [label, key, direction] of [['Web Context', 'Enter', 'Tab'], ['Code Sandbox', 'Space', 'Shift+Tab'], ['Code Sandbox', 'Space', null]]) {
    const at = direction ? await reach(page, new RegExp(label), { key: direction, max: 12 }) : null;
    await press(page, key);
    await page.waitForTimeout(500);
    tree = await axTree(page);
    result.toggles[`${label}${direction ? '' : ' (second press, back off)'}`] = { at, key, menuStillOpen: summarizeTree(tree).dialogs.length > 0,
      after: toolRows(tree).filter(row => row.name === label), focusAfter: nameOf(await here(page)) };
    if (direction === 'Shift+Tab') await page.screenshot({ path: new URL('4.1.2-tools-menu-toggled.png', out).pathname });
  }
  // Code Sandbox ends off: its tools are not invoked in this pass (see README).
  for (let index = 0; index < 3 && summarizeTree(await axTree(page)).dialogs.length; index++) await press(page, 'Escape');
  await page.waitForTimeout(400);
  result.afterClose = { focus: nameOf(await here(page)), composer: (await page.evaluate(streamSample)).composerButtons };
  // One tool-using turn with Web Context only.
  await reach(page, /^(How can I help|Send a Message)/, { max: 200 });
  await page.keyboard.type(webPrompt, { delay: 8 });
  result.stream = await sendAndWatch(page);
  result.request = page.requestShapes;
  tree = await axTree(page);
  result.outline = outline(tree);
  result.axeAfter = await runAxe(page);
  await page.screenshot({ path: new URL('4.1.3-tool-call.png', out).pathname });
  // The tool-call disclosure: its name, and what opening it exposes.
  const details = await tabWalk(page, { max: 200, until: step => /^Toggle details$/.test(nameOf(step)) });
  if (details.reached) {
    result.toolCallDisclosure = { accessibleName: 'Toggle details', visibleText: details.trail.at(-1).text };
    await press(page, 'Enter');
    await page.waitForTimeout(600);
    tree = await axTree(page);
    result.toolCallDisclosure.expandedAfterEnter = tree.find(node => !node.ignored && node.name === 'Toggle details')?.expanded;
    result.toolCallDisclosure.outline = outline(tree, { rootRole: 'log', max: 50 });
    await page.screenshot({ path: new URL('2.5.3-tool-call-details.png', out).pathname });
  }
  const lap = await tabCycle(page);
  result.tabTrail = lap.trail.map(briefStep);
  result.tab = { cycleClosed: lap.closed, trapped: lap.trapped, stuck: lap.stuck, ...trailSummary(lap.trail) };
  result.video = await close(page, '4.1.2-toolkit-toggle-and-tool-call');
  return result;
};

const shortPrompt = 'Synthetic accessibility check. Do not use tools. Reply with the single word: ready.';

const longPrompt = 'Synthetic accessibility check. Do not use tools. Write about 400 words of plain prose on tide pools.';

// Move through an open menu to an item: arrows first, Tab if arrows do nothing.
async function pick(page, pattern) {
  const byArrow = await arrowTo(page, pattern);
  if (byArrow.reached !== false) return { by: 'ArrowDown', ...byArrow };
  const walk = await tabWalk(page, { max: 14, until: step => pattern.test(nameOf(step)) });
  return walk.reached ? { by: 'Tab', presses: walk.trail.length, ...briefStep(walk.trail.at(-1)) } : { reached: false };
}

// A modal's contract: named, focus moved inside, Tab stays inside.
async function probeDialog(page, { tabs = 10 } = {}) {
  await page.waitForTimeout(500);
  const tree = await axTree(page);
  const record = {
    dialogs: summarizeTree(tree).dialogs,
    outline: popupOutline(tree),
    ariaModal: await page.evaluate(() => document.querySelector('[role="dialog"], [role="alertdialog"]')?.getAttribute('aria-modal') ?? null),
    focusOnOpen: briefStep(await here(page)),
    focusInsideOnOpen: await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"], [role="alertdialog"]'))),
    axe: await runAxe(page),
  };
  const stops = [];
  let escaped = 0;
  for (let index = 0; index < tabs; index++) {
    await press(page, 'Tab');
    const step = await here(page);
    stops.push(`${step.axRole}:${nameOf(step)}${step.indicator ? '' : ' (no indicator)'}`);
    if (!await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"], [role="alertdialog"]')))) escaped++;
  }
  record.tabStops = [...new Set(stops)];
  record.tabStopsOutsideDialog = escaped;
  return record;
}

const dialogOpen = page => page.evaluate(() => Boolean(document.querySelector('[role="dialog"], [role="alertdialog"]')));

// Delete the open chat through the interface with the keyboard, then confirm
// its absence through the API. Recovery by API happens in cleanup().
async function deleteByKeyboard(page, id) {
  const record = { reach: await reach(page, /^Chat actions$/, { max: 200 }) };
  await press(page, 'Enter');
  await page.waitForTimeout(500);
  record.menu = popupOutline(await axTree(page));
  record.focusOnOpen = nameOf(await here(page));
  record.pick = await pick(page, /^Delete$/);
  await press(page, 'Enter');
  record.dialog = await probeDialog(page, { tabs: 6 });
  const confirm = await tabWalk(page, { max: 6, until: step => /^Confirm$/.test(nameOf(step)) });
  record.confirmReached = confirm.reached;
  await press(page, 'Enter');
  await page.waitForTimeout(1500);
  record.focusAfterDelete = nameOf(await here(page));
  record.urlAfterDelete = new URL(page.url()).pathname.replace(/[0-9a-f-]{36}/, '<chat>');
  record.absentByApi = (await api(`/api/v1/chats/${id}`)).status === 401;
  if (record.absentByApi) created.delete(id);
  return record;
}

scenes.keyboardFlow = async () => {
  const page = await open({ video: true });
  await ready(page);
  const result = {};
  await page.keyboard.type(longPrompt, { delay: 5 });
  const since = await page.evaluate(() => performance.now());
  await press(page, 'Enter');
  // Wait until text is streaming, then stop it with the keyboard.
  await page.waitForFunction(() => (document.querySelector('[role="log"]')?.innerText.length ?? 0) > 400);
  result.stop = { reach: await reach(page, /^Stop$/, { max: 8 }) };
  await press(page, 'Enter');
  await page.waitForTimeout(2000);
  const after = await page.evaluate(streamSample);
  result.stop.composerAfter = after.composerButtons;
  result.stop.focusAfter = nameOf(await here(page));
  result.stop.live = liveSummary(await liveLog(page, since)).filter(entry => !/role=log/.test(entry.region)).map(entry => ({ region: entry.region, samples: entry.samples }));
  await page.waitForTimeout(1500);
  // Disclosure in the answer (reasoning or tool details): operate and read state.
  const disclosure = await tabWalk(page, { max: 200, until: step => /^(Thought for|Toggle details|Thinking)/.test(nameOf(step)) });
  if (disclosure.reached) {
    const name = nameOf(disclosure.trail.at(-1));
    const state = async () => (await axTree(page)).find(node => !node.ignored && node.role === 'button' && node.name === name)?.expanded;
    result.disclosure = { name, before: await state() };
    await press(page, 'Enter');
    await page.waitForTimeout(500);
    result.disclosure.afterEnter = await state();
    await press(page, 'Space');
    await page.waitForTimeout(500);
    result.disclosure.afterSpace = await state();
  } else {
    result.disclosure = { present: false };
  }
  assert.equal(page.chatIds.length, 1);
  result.delete = await deleteByKeyboard(page, page.chatIds[0]);
  result.video = await close(page, '2.1.1-keyboard-stop-and-delete');
  return result;
};

scenes.help = async () => {
  const page = await open();
  await ready(page, 'help');
  const result = { selected: await page.evaluate(() => document.querySelector('#model-selector-model-button')?.getAttribute('aria-label')), ...(await snapshot(page)) };
  await page.keyboard.type('Synthetic accessibility check. Do not use tools. In one sentence, what can you help with?', { delay: 5 });
  result.stream = await sendAndWatch(page);
  result.request = page.requestShapes;
  result.outline = outline(await axTree(page));
  result.axeAfter = await runAxe(page);
  await close(page);
  return result;
};

scenes.folders = async () => {
  const page = await open({ sidebar: true, video: true });
  await ready(page);
  const result = {};
  const folderName = `${folderPrefix}-folder`;
  await page.keyboard.type(shortPrompt, { delay: 5 });
  await sendAndWatch(page);
  assert.equal(page.chatIds.length, 1);
  const chatId = page.chatIds[0];
  // Create a folder.
  result.reachNewFolder = await reach(page, /^New Folder$/, { max: 200 });
  await press(page, 'Enter');
  result.createDialog = await probeDialog(page);
  await press(page, 'Escape');
  await page.waitForTimeout(500);
  result.createDialog.escapeCloses = !await dialogOpen(page);
  result.createDialog.focusAfterEscape = nameOf(await here(page));
  if (await dialogOpen(page)) { await reach(page, /^Close$/, { max: 12 }); await press(page, 'Enter'); }
  await reach(page, /^New Folder$/, { max: 200 });
  await press(page, 'Enter');
  await page.waitForTimeout(700);
  await page.keyboard.type(folderName, { delay: 10 });
  await press(page, 'Enter');
  await page.waitForTimeout(1200);
  result.afterCreate = { focus: nameOf(await here(page)), live: liveSummary(await liveLog(page)).filter(entry => !/role=log/.test(entry.region)).map(entry => ({ region: entry.region, samples: entry.samples })) };
  // Move the chat into it without dragging.
  result.reachChatMenu = await reach(page, /^Chat Menu$/, { max: 200 });
  await press(page, 'Enter');
  await page.waitForTimeout(500);
  result.chatMenu = { outline: popupOutline(await axTree(page)), focusOnOpen: nameOf(await here(page)) };
  await page.screenshot({ path: new URL('2.1.1-chat-menu.png', out).pathname });
  result.pickMove = await pick(page, /^Move/);
  await press(page, 'Enter');
  await page.waitForTimeout(500);
  if (!/bayleaf-vpat/.test(popupOutline(await axTree(page)).join(' '))) { await press(page, 'ArrowRight'); await page.waitForTimeout(500); }
  result.moveMenu = { outline: popupOutline(await axTree(page)), focus: nameOf(await here(page)) };
  result.pickFolder = await pick(page, new RegExp(folderName));
  await press(page, 'Enter');
  await page.waitForTimeout(1500);
  const moved = await api(`/api/v1/chats/${chatId}`);
  const folderList = await api('/api/v1/folders/');
  const folder = folderList.data?.find(item => item.name === folderName);
  result.movedByKeyboard = Boolean(folder) && moved.data?.folder_id === folder.id;
  for (let index = 0; index < 3; index++) await press(page, 'Escape');
  // Folder row: expand state, then its options menu, then delete it.
  const tree = await axTree(page);
  result.sidebarOutline = outline(tree, { rootRole: 'navigation', max: 60 });
  result.axe = await runAxe(page);
  await page.screenshot({ path: new URL('1.3.1-sidebar-folder.png', out).pathname });
  result.reachFolderOptions = await reach(page, /^Folder options$/, { max: 200 });
  await press(page, 'Enter');
  await page.waitForTimeout(500);
  result.folderMenu = { outline: popupOutline(await axTree(page)), focusOnOpen: nameOf(await here(page)) };
  result.pickDelete = await pick(page, /^Delete$/);
  await press(page, 'Enter');
  result.deleteDialog = await probeDialog(page, { tabs: 8 });
  await page.screenshot({ path: new URL('2.1.2-delete-folder-dialog.png', out).pathname });
  result.deleteDialog.text = await page.evaluate(() => document.querySelector('[role="dialog"], [role="alertdialog"]')?.innerText.replace(/\s+/g, ' ').slice(0, 300));
  const confirm = await tabWalk(page, { max: 8, until: step => /^(Confirm|Delete)$/.test(nameOf(step)) });
  result.deleteDialog.confirmReached = confirm.reached;
  await press(page, 'Enter');
  await page.waitForTimeout(1500);
  const foldersAfter = await api('/api/v1/folders/');
  result.folderDeletedByKeyboard = !foldersAfter.data?.some(item => item.name === folderName);
  result.chatAfterFolderDelete = (await api(`/api/v1/chats/${chatId}`)).status;
  if (result.chatAfterFolderDelete === 401) created.delete(chatId);
  result.focusAfterFolderDelete = nameOf(await here(page));
  result.video = await close(page, '2.1.1-folders-keyboard');
  return result;
};

scenes.temporary = async () => {
  const page = await open();
  await ready(page);
  const result = { reach: await reach(page, /^Temporary Chat$/, { max: 200 }) };
  const button = async () => (await axTree(page)).filter(node => !node.ignored && node.role === 'button' && /Temporary/.test(node.name))
    .map(node => ({ name: node.name, pressed: node.pressed, checked: node.checked }));
  const visible = () => page.evaluate(() => [...document.querySelectorAll('main *')].filter(el => el.getClientRects().length && !el.closest('[role="tooltip"]') &&
    [...el.childNodes].some(node => node.nodeType === 3 && /temporary/i.test(node.data)))
    .map(el => `${el.tagName.toLowerCase()}${el.closest('[aria-live]') ? ' (inside a live region)' : ''}: ${el.textContent.trim().slice(0, 90)}`));
  result.before = { button: await button(), visibleText: await visible(), url: page.url().replace(origin, '') };
  const since = await page.evaluate(() => performance.now());
  await press(page, 'Enter');
  await page.waitForTimeout(1200);
  result.after = { button: await button(), visibleText: await visible(), url: page.url().replace(origin, ''), focus: nameOf(await here(page)),
    domAttrs: await page.evaluate(() => { const el = document.querySelector('#temporary-chat-button'); return el ? Object.fromEntries([...el.attributes].filter(attr => /aria|title|class/.test(attr.name)).map(attr => [attr.name, attr.value.slice(0, 80)])) : null; }),
    live: liveSummary(await liveLog(page, since)).map(entry => ({ region: entry.region, samples: entry.samples })) };
  await page.screenshot({ path: new URL('4.1.2-temporary-chat-on.png', out).pathname });
  result.tree = summarizeTree(await axTree(page));
  await reach(page, /^(How can I help|Send a Message)/, { max: 200 });
  await page.keyboard.type(shortPrompt, { delay: 5 });
  result.stream = await sendAndWatch(page);
  result.request = page.requestShapes;
  result.urlAfterAnswer = page.url().replace(origin, '').replace(/[0-9a-f-]{36}/, '<uuid>');
  result.outline = outline(await axTree(page));
  result.axe = await runAxe(page);
  result.persistedChats = (await api(listPath)).data?.length;
  result.chatIdsReturned = page.chatIds.length;
  await close(page);
  return result;
};

// Text-spacing overrides from WCAG 1.4.12, then look for clipped text.
const spacingProbe = () => {
  const style = document.createElement('style');
  style.textContent = '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }';
  document.head.append(style);
  const clipped = [];
  for (const element of document.querySelectorAll('body *')) {
    if (!element.getClientRects().length || !element.textContent.trim() || element.closest('.cm-editor, pre, table')) continue;
    const css = getComputedStyle(element);
    const hides = value => value === 'hidden' || value === 'clip';
    if (css.position === 'absolute' && element.clientWidth <= 1) continue; // visually hidden helper text
    if (hides(css.overflowX) && element.scrollWidth > element.clientWidth + 1 || hides(css.overflowY) && element.scrollHeight > element.clientHeight + 1) {
      if (css.textOverflow === 'ellipsis' || /line-clamp|truncate/.test(element.className)) clipped.push(`(truncating by design) ${element.textContent.trim().slice(0, 40)}`);
      else clipped.push(`${element.tagName.toLowerCase()}.${String(element.className).slice(0, 40)}: ${element.textContent.trim().slice(0, 40)}`);
    }
  }
  style.remove();
  return [...new Set(clipped)].slice(0, 20);
};

scenes.reflow = async () => {
  const result = {};
  const sizes = { 'zoom200 (1280x720 at 200%: 640x360 CSS px)': { width: 640, height: 360, scale: 2 },
    'reflow320 (1280x1024 at 400%: 320x256 CSS px)': { width: 320, height: 256, scale: 4 } };
  for (const [name, options] of Object.entries(sizes)) {
    const page = await open({ ...options, video: options.width === 320 });
    await ready(page);
    const entry = { landing: { ...(await reflow(page)), composerVisible: await page.locator('#chat-input').isVisible(), axe: await runAxe(page) } };
    await page.screenshot({ path: new URL(`1.4.10-landing-${options.width}.png`, out).pathname });
    const lap = await tabCycle(page);
    entry.landing.tab = { cycleClosed: lap.closed, ...trailSummary(lap.trail), names: lap.trail.map(step => nameOf(step).slice(0, 40)) };
    // Sidebar at this width: open it by keyboard and see what it covers.
    const opener = await tabWalk(page, { max: 80, until: step => /^Open Sidebar$/.test(nameOf(step)) });
    if (opener.reached) {
      await press(page, 'Enter');
      await page.waitForTimeout(700);
      entry.sidebar = { ...(await reflow(page)), focus: nameOf(await here(page)), composerStillVisible: await page.locator('#chat-input').isVisible(),
        composerCovered: await page.evaluate(() => { const box = document.querySelector('#chat-input').getBoundingClientRect(); const top = document.elementFromPoint(box.left + 5, box.top + 5); return !document.querySelector('#chat-input').contains(top) && !top?.contains(document.querySelector('#chat-input')); }) };
      await page.screenshot({ path: new URL(`1.4.10-sidebar-${options.width}.png`, out).pathname });
      const closer = await tabWalk(page, { max: 80, until: step => /^Close Sidebar$/.test(nameOf(step)) });
      entry.sidebar.closeReachable = closer.reached;
      if (closer.reached) await press(page, 'Enter'); else await press(page, 'Escape');
      await page.waitForTimeout(500);
    } else {
      entry.sidebar = { openSidebarReachable: false };
    }
    await reach(page, /^(How can I help|Send a Message)/, { max: 200 });
    await page.keyboard.type(structuredPrompt, { delay: 3 });
    await sendAndWatch(page);
    entry.conversation = { ...(await reflow(page)), axe: await runAxe(page),
      scrollers: await page.evaluate(() => [...document.querySelectorAll('[role="log"] *')].filter(el => el.scrollWidth > el.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(el).overflowX))
        .map(el => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 30)} scrolls ${el.scrollWidth}/${el.clientWidth} tabindex=${el.getAttribute('tabindex')}`).slice(0, 8)) };
    await page.screenshot({ path: new URL(`1.4.10-conversation-${options.width}.png`, out).pathname, fullPage: false });
    entry.conversation.table = await page.evaluate(() => {
      const table = document.querySelector('[role="log"] table');
      if (!table) return null;
      table.scrollIntoView({ block: 'center' });
      const box = table.getBoundingClientRect();
      let scroller = null;
      for (let node = table.parentElement; node && !scroller; node = node.parentElement) if (/auto|scroll/.test(getComputedStyle(node).overflowX)) scroller = node;
      return { left: Math.round(box.left), right: Math.round(box.right), viewport: innerWidth, scrollerOverflowX: scroller ? `${scroller.scrollWidth}/${scroller.clientWidth}` : null };
    });
    await page.waitForTimeout(300);
    await page.screenshot({ path: new URL(`1.4.10-table-${options.width}.png`, out).pathname });
    entry.conversation.afterScrollToTable = await reflow(page);
    if (options.width === 640) entry.conversation.textSpacingClipped = await page.evaluate(spacingProbe);
    entry.video = await close(page, options.width === 320 ? '1.4.10-reflow-320' : null);
    result[name] = entry;
    for (const id of [...created.keys()]) await deleteChat(id);
  }
  return result;
};

scenes.motion = async () => {
  const result = {};
  for (const preference of ['no-preference', 'reduce']) {
    const page = await open({ reducedMotion: preference });
    await ready(page);
    const entry = { landing: await motion(page) };
    await page.keyboard.type(longPrompt, { delay: 3 });
    await press(page, 'Enter');
    const running = new Map();
    let frames = 0;
    for (;;) {
      const sample = await page.evaluate(() => ({
        done: document.querySelectorAll('button.copy-response-button').length,
        animations: document.getAnimations().filter(animation => animation.playState === 'running').map(animation => {
          const timing = animation.effect?.getComputedTiming?.() ?? {};
          return `${animation.animationName ?? animation.transitionProperty ?? 'script'} ${Math.round(timing.duration ?? 0)}ms x${timing.iterations}`;
        }),
        smoothScroll: getComputedStyle(document.querySelector('#messages-container') ?? document.documentElement).scrollBehavior,
      }));
      frames++;
      for (const animation of sample.animations) running.set(animation, (running.get(animation) ?? 0) + 1);
      entry.scrollBehavior = sample.smoothScroll;
      if (sample.done >= 1 || frames > 400) break;
      await page.waitForTimeout(150);
    }
    entry.samples = frames;
    entry.runningDuringStream = Object.fromEntries(running);
    await page.waitForTimeout(6000);
    entry.sixSecondsAfterAnswer = await motion(page);
    if (preference === 'reduce') await page.screenshot({ path: new URL('2.2.2-after-answer-reduced-motion.png', out).pathname });
    result[preference] = entry;
    await close(page);
    for (const id of [...created.keys()]) await deleteChat(id);
  }
  return result;
};

// Upstream gates several fixes on its per-user Accessibility Mode (Settings >
// Interface; stored as ui.highContrastMode). Turn it on for the synthetic
// account, repeat the checks it is known to change, and always turn it back off.
scenes.accessibilityMode = async () => {
  const settingsPath = '/api/v1/users/user/settings';
  const before = (await api(settingsPath)).data ?? {};
  const write = value => api(`${settingsPath}/update`, { method: 'POST', body: JSON.stringify({ ...before, ui: { ...(before.ui ?? {}), highContrastMode: value } }) });
  const result = { settingBefore: before.ui?.highContrastMode ?? null };
  try {
    assert.equal((await write(true)).status, 200);
    const page = await open();
    await ready(page);
    result.settingInPage = await page.evaluate(() => JSON.parse(localStorage.getItem('settings') ?? '{}').highContrastMode ?? null);
    result.viewportMeta = await page.evaluate(() => document.querySelector('meta[name="viewport"]')?.content);
    result.landing = await snapshot(page);
    await page.screenshot({ path: new URL('1.4.3-accessibility-mode-landing.png', out).pathname });
    // Composer focus indicator.
    const styles = () => page.evaluate(() => { const list = []; for (let node = document.querySelector('#chat-input'), depth = 0; node && depth < 7; node = node.parentElement, depth++) { const css = getComputedStyle(node); list.push([css.outlineStyle, css.outlineWidth, css.outlineColor, css.boxShadow, css.borderColor].join('|')); } return list; });
    await reach(page, /^(How can I help|Send a Message)/, { max: 200 });
    const focused = await styles();
    await page.screenshot({ path: new URL('2.4.7-accessibility-mode-composer.png', out).pathname });
    await press(page, 'Tab');
    const blurred = await styles();
    result.composerFocusStyleChanges = focused.some((style, index) => style !== blurred[index]);
    // Model picker: Escape with focus inside.
    await reach(page, /^Selected model:/, { max: 200 });
    await press(page, 'Enter');
    await page.waitForTimeout(500);
    result.pickerAxe = await runAxe(page);
    await press(page, 'Tab'); await press(page, 'Tab');
    await press(page, 'Escape');
    await page.waitForTimeout(400);
    result.focusAfterPickerEscape = nameOf(await here(page));
    // Sidebar open and the Create Folder dialog, the other contrast hot spots.
    const opener = await tabWalk(page, { max: 200, until: step => /^Open Sidebar$/.test(nameOf(step)) });
    if (opener.reached) { await press(page, 'Enter'); await page.waitForTimeout(700); result.sidebarAxe = await runAxe(page); }
    const folder = await tabWalk(page, { max: 200, until: step => /^New Folder$/.test(nameOf(step)) });
    if (folder.reached) { await press(page, 'Enter'); await page.waitForTimeout(700); result.folderDialogAxe = await runAxe(page); await press(page, 'Escape'); }
    await close(page);
  } finally {
    const restored = await write(before.ui?.highContrastMode ?? false);
    const after = (await api(settingsPath)).data ?? {};
    result.restored = restored.status === 200 && (after.ui?.highContrastMode ?? false) === (before.ui?.highContrastMode ?? false);
  }
  assert.ok(result.restored, 'Accessibility Mode was not restored on the synthetic account');
  return result;
};

const selected = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(scenes);
let failed = false;
try {
  await mkdir(out, { recursive: true });
  await mkdir(manifests, { recursive: true });
  browser = await chromium.launch({ headless: true });
  session = await signIn();
  api = chatApi(session.token);
  const baseline = await api(listPath);
  assert.equal(baseline.status, 200);
  assert.deepEqual(baseline.data, [], 'the synthetic account must start with no chats');
  for (const name of selected) {
    assert.ok(scenes[name], `unknown scene ${name}`);
    const started = Date.now();
    try {
      const result = { scene: name, capturedAt: new Date().toISOString(), surface: origin, axe: axeVersion,
        chromium: browser.version(), ...(await scenes[name]()) };
      await writeFile(new URL(`${name}.json`, manifests), `${JSON.stringify(result, null, 1)}\n`);
      log({ scene: name, result: 'ok', seconds: Math.round((Date.now() - started) / 1000) });
    } catch (error) {
      failed = true;
      log({ scene: name, result: 'failed', error: error.message.slice(0, 300) });
    }
    // Never carry chats from one scene into the next.
    const swept = await cleanup();
    if (Object.keys(swept.results).length) log({ scene: name, cleanup: swept });
  }
} finally {
  if (api) {
    const final = await cleanup();
    log({ final_cleanup: final });
    if (final.chatsRemaining !== 0 || final.foldersRemaining !== 0) failed = true;
  }
  await browser?.close();
}
process.exitCode = failed ? 1 : 0;

