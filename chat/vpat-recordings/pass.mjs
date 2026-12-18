// Local accessibility pass over production BayLeaf Chat, without a screen reader.
//
//   BAYLEAF_PROBE_BOOTSTRAP=/abs/bootstrap.secrets.json node pass.mjs [scene ...]
//
// Scenes are independent and each writes <out>/<scene>.json (default
// ../../politics/vpat-chat-videos/<date>/). Screenshots and videos go to
// out/<date>/ here, which git ignores. Evidence is raw measurement; conformance
// judgments are made by a person reading it (see ../../politics/VPAT-chat.md).
//
// Footprint on the live service, enforced in code (guards.mjs) and not by
// convention: only the documented synthetic account; nothing happens unless it
// starts with no chats and no folders; every request the page makes to the
// chat, folder and completion APIs is checked in the browser and aborted
// unless it names only chats and the one folder this run created, the models
// and toolkits the scene declared, and never Code Sandbox; at most three live
// chats; chats are tagged before creation and removed by exact id or, if a
// reply was lost, by exact marker; a sweep that is not clean stops the run.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import {
  origin, axeVersion, signIn, chatApi, runAxe, axTree, summarizeTree, focusState, focusedAx,
  outline, press, tabWalk, tabCycle, briefStep, trailSummary, liveLogInit, liveLog, liveSummary, liveRegionText, reflow, motion,
} from './lib.mjs';
import {
  completionVerdict, mutationVerdict, folderContentsVerdict, classifyResidue, settingsVerdict,
  sameAccessibilitySetting, requireList, isUuid,
} from './guards.mjs';

const date = new Date().toISOString().slice(0, 10);
const out = new URL(`${process.env.PASS_MEDIA || `out/${date}`}/`, new URL('.', import.meta.url));
const manifests = new URL(`${process.env.PASS_MANIFESTS || `../../politics/vpat-chat-videos/${date}`}/`, new URL('.', import.meta.url));
const listPath = '/api/v1/chats/list?page=1&include_pinned=true&include_folders=true';
const foldersPath = '/api/v1/folders/';

let browser;
let session;
let api;
// Everything this run is allowed to touch. Nothing else is ever written to.
const run = {
  id: crypto.randomUUID().slice(0, 8),
  baselineOk: false,      // set only after the account was seen empty
  halted: null,           // reason no further production activity may happen
  chats: new Map(),       // chat id -> marker, for chats this run created
  folders: new Map(),     // folder id -> name, for the one folder this run created
  markers: new Set(),     // every marker issued, registered before its request is sent
  pending: 0,             // creations sent whose replies have not come back
  contexts: new Set(),    // open browser contexts, closed after every scene
};
const folderName = `bayleaf-vpat-${run.id}`;
const owned = () => ({ chats: new Set(run.chats.keys()), folders: new Set(run.folders.keys()), folderName, pending: run.pending });
const log = (...parts) => process.stdout.write(`${parts.map(part => typeof part === 'string' ? part : JSON.stringify(part)).join(' ')}\n`);

// `allow` is the scene's declaration of what it may send: models and toolkits.
async function open({ width = 1280, height = 720, scale = 1, reducedMotion = 'no-preference', video, signedIn = true, sidebar,
  allow = { models: ['basic'], toolIds: [] }, loseCreationReply = false } = {}) {
  assert.ok(!run.halted, `run halted: ${run.halted}`);
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    reducedMotion,
    ...(video ? { recordVideo: { dir: new URL('video-tmp/', out).pathname, size: { width, height } } } : {}),
  });
  run.contexts.add(context);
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
  // The marker is registered before any request carries it, so a chat whose
  // creation reply is lost can still be found and removed by exact marker.
  const marker = `bayleaf-vpat-v1:${Date.now()}:${crypto.randomUUID()}`;
  run.markers.add(marker);
  page.chatIds = [];
  page.requestShapes = [];
  page.blocked = []; // requests refused at the boundary; a scene must end with none it did not expect
  const block = (route, what, reason) => { page.blocked.push({ what, reason }); return route.abort('blockedbyclient'); };

  await page.route(`${origin}/api/chat/completions`, async route => {
    let body;
    try { body = JSON.parse(route.request().postData()); } catch { return block(route, 'completion', 'unparseable body'); }
    const verdict = completionVerdict(body, allow, owned());
    if (!verdict.ok) return block(route, `completion model=${body?.model} tool_ids=${JSON.stringify(body?.tool_ids ?? [])}`, verdict.reason);
    body.chat_variables = { ...body.chat_variables, bayleaf_probe: marker };
    page.requestShapes.push({ model: body.model, chat_id: body.chat_id ? String(body.chat_id).split(':')[0].replace(/^[0-9a-f-]{36}$/, '<uuid>') : null,
      tool_ids: body.tool_ids, stream: body.stream });
    if (verdict.creates) run.pending++;
    try {
      const response = await route.fetch({ postData: JSON.stringify(body) });
      // lostReplyCheck only: behave as if the reply never arrived.
      if (loseCreationReply) return await route.abort('connectionreset');
      const data = await response.json().catch(() => null);
      if (isUuid(data?.chat_id)) {
        if (!run.chats.has(data.chat_id)) run.chats.set(data.chat_id, marker);
        if (!page.chatIds.includes(data.chat_id)) page.chatIds.push(data.chat_id);
      }
      await route.fulfill({ response });
    } finally {
      // Lost or malformed reply: the id is unknown here; recoverByMarker() finds it.
      if (verdict.creates) run.pending--;
    }
  });

  // Every other write to the chat and folder API must name only what this run owns.
  await page.route(url => url.origin === origin && /^\/api\/v1\/(chats|folders)(\/|$)/.test(url.pathname), async route => {
    const request = route.request();
    const url = new URL(request.url());
    let body = null;
    try { body = JSON.parse(request.postData() ?? 'null'); } catch { /* not JSON */ }
    const what = `${request.method()} ${url.pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, '<uuid>')}`;
    let verdict = mutationVerdict({ method: request.method(), pathname: url.pathname, body }, owned());
    if (!verdict.ok) {
      // The interface can act on a new chat before its creation reply has been
      // read here. Adopt the id only on proof: this account, this run's marker.
      const id = url.pathname.split('/')[4];
      if (isUuid(id) && !run.chats.has(id)) {
        const record = await api(`/api/v1/chats/${id}`);
        if (classifyResidue(record, session, run.markers) === 'ours') {
          run.chats.set(id, record.data.variables.bayleaf_probe);
          if (!page.chatIds.includes(id)) page.chatIds.push(id);
          verdict = mutationVerdict({ method: request.method(), pathname: url.pathname, body }, owned());
        }
      }
    }
    if (!verdict.ok) return block(route, what, verdict.reason);
    if (verdict.deletesFolder) {
      const contents = folderContentsVerdict(await api(`/api/v1/chats/folder/${verdict.folderId}`), await api(foldersPath), new Set(run.chats.keys()));
      if (!contents.ok) return block(route, what, contents.reason);
    }
    if (verdict.createsFolder) {
      const response = await route.fetch();
      const data = await response.json().catch(() => null);
      if (isUuid(data?.id) && data.name === folderName) run.folders.set(data.id, data.name);
      return route.fulfill({ response });
    }
    return route.continue();
  });
  return page;
}

async function close(page, videoName) {
  const video = page.video();
  const blocked = page.blocked.filter(item => !item.expected);
  await page.context().close();
  run.contexts.delete(page.context());
  assert.deepEqual(blocked, [], 'the page attempted requests outside this run\'s footprint');
  if (video && videoName) {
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

// Delete one chat this run created: owner and exact marker first, absence after.
async function deleteChat(id) {
  const marker = run.chats.get(id);
  assert.ok(marker, 'refusing to delete a chat this run did not create');
  const record = await api(`/api/v1/chats/${id}`);
  if (record.status === 401) { run.chats.delete(id); return 'already_absent'; }
  assert.equal(record.status, 200);
  assert.equal(record.data.user_id, session.userId);
  assert.equal(record.data.variables?.bayleaf_probe, marker, 'refusing to delete a chat without this run\'s marker');
  const removed = await api(`/api/v1/chats/${id}`, { method: 'DELETE' });
  assert.equal(removed.status, 200);
  assert.equal((await api(`/api/v1/chats/${id}`)).status, 401);
  run.chats.delete(id);
  return 'deleted_by_api';
}

// A chat can be saved although its creation reply never arrived. Find such
// chats by this run's exact markers. Bounded: the account holds at most five
// chats before the production probe stops, so more than that is not scanned.
async function recoverByMarker() {
  const listing = requireList(await api(listPath), 'chats');
  assert.ok(listing.length <= 5, 'more chats than this harness will scan; stopping');
  const adopted = [];
  for (const row of listing) {
    if (run.chats.has(row.id) || !isUuid(row.id)) continue;
    const record = await api(`/api/v1/chats/${row.id}`);
    if (classifyResidue(record, session, run.markers) === 'ours') {
      run.chats.set(row.id, record.data.variables.bayleaf_probe);
      adopted.push(row.id.slice(0, 8));
    }
  }
  return adopted;
}

// Delete the folder this run created, never by name alone and never with
// anything in it that is not this run's.
async function deleteFolder(id) {
  const name = run.folders.get(id);
  const folders = requireList(await api(foldersPath), 'folders');
  const folder = folders.find(item => item.id === id);
  if (!folder) { run.folders.delete(id); return 'already_absent'; }
  assert.equal(folder.name, name, 'folder name changed; refusing to delete');
  assert.equal(folder.user_id, session.userId);
  const contents = folderContentsVerdict(await api(`/api/v1/chats/folder/${id}`), { status: 200, data: folders }, new Set(run.chats.keys()));
  assert.ok(contents.ok, contents.reason);
  assert.ok(!folders.some(item => item.parent_id === id), 'folder has subfolders; refusing to delete');
  const removed = await api(`${foldersPath}${id}`, { method: 'DELETE' });
  assert.equal(removed.status, 200);
  assert.ok(!requireList(await api(foldersPath), 'folders').some(item => item.id === id), 'folder still listed after deletion');
  run.folders.delete(id);
  return 'deleted_by_api';
}

// Remove this run's residue and say what else is in the account. Throws only
// on an unreadable account; the caller halts on anything but a clean verdict.
async function sweep() {
  assert.ok(run.baselineOk, 'no cleanup without a verified empty baseline');
  const results = {};
  const adopted = await recoverByMarker();
  if (adopted.length) results.recovered_by_marker = adopted;
  // Folders first: their contents are this run's chats, verified inside deleteFolder.
  for (const id of [...run.folders.keys()]) results[`folder ${run.folders.get(id)}`] = await deleteFolder(id).catch(error => `FAILED ${error.message}`);
  for (const id of [...run.chats.keys()]) results[id.slice(0, 8)] = await deleteChat(id).catch(error => `FAILED ${error.message}`);
  const residue = { ours: 0, productionProbe: 0, unknown: 0 };
  for (const row of requireList(await api(listPath), 'chats')) {
    const kind = classifyResidue(await api(`/api/v1/chats/${row.id}`), session, run.markers);
    if (kind === 'ours') residue.ours++; else if (kind === 'production-probe') residue.productionProbe++; else residue.unknown++;
  }
  const foldersRemaining = requireList(await api(foldersPath), 'folders').length;
  const failed = Object.values(results).some(value => String(value).startsWith('FAILED'));
  // An in-flight production probe chat is not this run's residue and is left alone.
  const clean = !failed && residue.ours === 0 && residue.unknown === 0 && foldersRemaining === 0 && run.chats.size === 0 && run.folders.size === 0;
  return { results, chatsRemaining: residue.ours + residue.unknown, productionProbeChats: residue.productionProbe, foldersRemaining, clean };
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
  // Activate the skip link on this page too, and see where focus goes.
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  const toSkip = await tabWalk(page, { max: 6, until: step => /^Skip to/.test(step.axName ?? '') });
  if (toSkip.reached) {
    await page.screenshot({ path: new URL('2.4.1-skip-link-signin.png', out).pathname });
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    const afterSkip = await here(page);
    const next = await tabWalk(page, { max: 1 });
    result.skipLink = { presses: toSkip.trail.length, hash: await page.evaluate(() => location.hash), focusAfter: briefStep(afterSkip), focusAfterTag: afterSkip.tag,
      movedFocusOffTheLink: !/^Skip to/.test(nameOf(afterSkip)), nextTabStop: briefStep(next.trail[0]) };
  } else {
    result.skipLink = { reached: false };
  }
  // Operate the one control by keyboard and record only where it leads.
  await page.goto(`${origin}/auth`, { waitUntil: 'networkidle' });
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

// For reflow: the same structure with a code line too long for a narrow viewport.
const widePrompt = 'Synthetic accessibility check. Do not use tools. Reply with exactly these parts in order: ' +
  'a level-2 heading "Synthetic check"; a table with two columns and two rows; ' +
  'a Python code block containing exactly one line that assigns a string of at least 150 characters to a variable; then two sentences about tide pools.';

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
  // Two literal measurements of the transcript region, by the same definition
  // of text (DOM textContent without style or script source): everything
  // added to it during the stream, and what it holds at the end. Both include
  // the user's message and the labels of the buttons rendered inside it.
  const streamed = result.stream.live.filter(entry => /role=log/.test(entry.region)).sort((a, b) => b.additions - a.additions)[0];
  const finalText = await liveRegionText(page, '[role="log"]');
  result.transcriptRegion = { textContentCharsAddedDuringStream: streamed?.addedChars ?? null, textContentCharsAtEnd: finalText.at(-1) ?? null,
    innerTextCharsAtEnd: await page.evaluate(() => [...document.querySelectorAll('[role="log"]')].at(-1)?.innerText.length ?? null),
    rawMarkdownTableSeenAsAddition: result.stream.liveTimeline.some(line => /addition \d+ "\|/.test(line)) };
  result.video = await close(page, '4.1.3-streamed-answer');
  return result;
};

const here = async page => ({ ...(await focusState(page)), ...(await focusedAx(page)) });
const nameOf = step => step.axName || step.ariaLabel || step.text || step.id || step.tag;

// What every live region did in a window of time: a bounded log, so that
// "nothing was written" is a statement about a recorded interval.
async function liveWindow(page, since) {
  const events = await liveLog(page, since);
  return { liveWindowMs: Math.round(await page.evaluate(() => performance.now()) - since), liveEvents: events.length,
    live: liveSummary(events).map(entry => ({ region: entry.region, additions: entry.additions, textChanges: entry.textChanges, samples: entry.samples })) };
}

// Does the focused element, or any of six ancestors, change computed outline,
// shadow or border when focus leaves it? Leaves focus where it started.
async function focusStyleChange(page) {
  const read = () => page.evaluate(() => {
    const element = window.__styleProbe ?? (window.__styleProbe = document.activeElement);
    const styles = [];
    for (let node = element, depth = 0; node && depth < 7; node = node.parentElement, depth++) {
      const css = getComputedStyle(node);
      styles.push([css.outlineStyle, css.outlineWidth, css.outlineColor, css.boxShadow, css.borderColor].join('|'));
    }
    return { styles, focused: document.activeElement === element, outline: styles[0].split('|').slice(0, 2).join(' ') };
  });
  await page.evaluate(() => { window.__styleProbe = null; });
  const focused = await read();
  await press(page, 'Tab');
  const blurred = await read();
  await press(page, 'Shift+Tab');
  const back = await read();
  await page.evaluate(() => { window.__styleProbe = null; });
  return { measured: focused.focused && !blurred.focused && back.focused, ownOutline: focused.outline,
    anyComputedStyleDifference: focused.styles.some((style, index) => style !== blurred.styles[index]) };
}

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
  result.searchFieldFocusStyle = await focusStyleChange(page);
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
  // Web Context is the only toolkit this scene may send. Code Sandbox is
  // switched on and off again in the menu and must never reach a request.
  const page = await open({ video: true, allow: { models: ['basic'], toolIds: ['web_context_toolkit'] } });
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
  // Do arrow keys move through this view? Compare the focused element itself.
  const beforeArrow = await here(page);
  await press(page, 'ArrowDown');
  const afterArrow = await here(page);
  result.toolsMenu.arrowDown = { from: nameOf(beforeArrow), to: nameOf(afterArrow),
    movedToAnotherItem: afterArrow.tag !== 'body' && nameOf(afterArrow) !== nameOf(beforeArrow) };
  // Toggle Web Context with Enter and Code Sandbox with Space; read state back.
  result.toggles = {};
  const searchReached = await tabWalk(page, { max: 6, until: step => /^Search tools$/.test(nameOf(step)) });
  if (searchReached.reached) result.toolsMenu.searchFieldFocusStyle = await focusStyleChange(page);
  for (const [label, key, direction, expected] of [['Web Context', 'Enter', 'Tab', 'true'], ['Code Sandbox', 'Space', 'Shift+Tab', 'true'], ['Code Sandbox', 'Space', null, 'false']]) {
    const at = direction ? await reach(page, new RegExp(label), { key: direction, max: 12 }) : null;
    const since = await page.evaluate(() => performance.now());
    await press(page, key);
    await page.waitForTimeout(800);
    tree = await axTree(page);
    const after = toolRows(tree).filter(row => row.name === label);
    result.toggles[`${label}${direction ? '' : ' (second press, back off)'}`] = { at, key, menuStillOpen: summarizeTree(tree).dialogs.length > 0,
      after, focusAfter: nameOf(await here(page)), ...(await liveWindow(page, since)) };
    // Each transition is required, not merely recorded.
    assert.equal(after.length, 1, `${label} row not found after ${key}`);
    assert.equal(String(after[0].checked), expected, `${label} is ${after[0].checked} after ${key}, expected ${expected}`);
    if (direction === 'Shift+Tab') await page.screenshot({ path: new URL('4.1.2-tools-menu-toggled.png', out).pathname });
  }
  // Before leaving the menu: exactly Web Context on. A request carrying anything
  // else is also refused at the network boundary (see open()).
  const finalRows = toolRows(await axTree(page));
  assert.deepEqual(finalRows.filter(row => String(row.checked) === 'true').map(row => row.name), ['Web Context'], 'unexpected toolkits left enabled');
  result.toolkitsEnabledBeforeSend = ['Web Context'];
  for (let index = 0; index < 3 && summarizeTree(await axTree(page)).dialogs.length; index++) await press(page, 'Escape');
  await page.waitForTimeout(400);
  result.afterClose = { focus: nameOf(await here(page)), composer: (await page.evaluate(streamSample)).composerButtons };
  // One tool-using turn with Web Context only.
  await reach(page, /^(How can I help|Send a Message)/, { max: 200 });
  await page.keyboard.type(webPrompt, { delay: 8 });
  result.stream = await sendAndWatch(page);
  result.request = page.requestShapes;
  assert.deepEqual(page.requestShapes.map(shape => shape.tool_ids), [['web_context_toolkit']], 'the request did not carry exactly Web Context');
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

// Reach one specific element by Tab, identified by its DOM id, so that a row
// belonging to anything else in the sidebar can never be the one acted on.
async function reachId(page, id, { key = 'Tab', max = 200 } = {}) {
  const walk = await tabWalk(page, { max, key, until: step => step.id === id });
  assert.ok(walk.reached, `not reachable by ${key}: #${id.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/, '<uuid>')}`);
  return { presses: walk.trail.length, ...briefStep(walk.trail.at(-1)) };
}

const dialogName = page => page.evaluate(() => document.querySelector('[role="dialog"], [role="alertdialog"]')?.getAttribute('aria-label') ?? null);
const dialogText = page => page.evaluate(() => document.querySelector('[role="dialog"], [role="alertdialog"]')?.innerText.replace(/\s+/g, ' ').slice(0, 300) ?? null);

// Delete the open chat through the interface with the keyboard, then confirm
// its absence through the API. The chat must be this run's and must be the one
// open in the page; the request itself is checked again at the network boundary.
async function deleteByKeyboard(page, id) {
  assert.ok(run.chats.has(id), 'not a chat this run created');
  assert.ok(new URL(page.url()).pathname.endsWith(`/c/${id}`), 'the chat to delete is not the one open in the page');
  const openDeleteDialog = async () => {
    const reached = await reachId(page, 'chat-context-menu-button');
    await press(page, 'Enter');
    await page.waitForTimeout(500);
    const menu = popupOutline(await axTree(page));
    const focusOnOpen = nameOf(await here(page));
    const picked = await pick(page, /^Delete$/);
    assert.notEqual(picked.reached, false, 'Delete not reachable in the chat menu');
    await press(page, 'Enter');
    await page.waitForTimeout(500);
    assert.equal(await dialogName(page), 'Delete chat?', 'unexpected dialog');
    return { reach: reached, menu, focusOnOpen, pick: picked };
  };
  const record = await openDeleteDialog();
  record.dialog = await probeDialog(page, { tabs: 6 });
  // Escape must dismiss without deleting.
  await press(page, 'Escape');
  await page.waitForTimeout(600);
  record.escape = { closesDialog: !await dialogOpen(page), chatStillExists: (await api(`/api/v1/chats/${id}`)).status === 200, focusAfter: nameOf(await here(page)) };
  assert.ok(record.escape.closesDialog && record.escape.chatStillExists, 'Escape did not dismiss the delete dialog harmlessly');
  await openDeleteDialog();
  const confirm = await tabWalk(page, { max: 6, until: step => /^Confirm$/.test(nameOf(step)) });
  assert.ok(confirm.reached, 'Confirm not reachable in the delete dialog');
  record.confirmReached = true;
  await press(page, 'Enter');
  await page.waitForTimeout(1500);
  record.focusAfterDelete = nameOf(await here(page));
  record.urlAfterDelete = new URL(page.url()).pathname.replace(/[0-9a-f-]{36}/, '<chat>');
  const status = (await api(`/api/v1/chats/${id}`)).status;
  record.absentByApi = status === 401;
  assert.ok(record.absentByApi, `chat still present after keyboard deletion (status ${status})`);
  run.chats.delete(id);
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
  // Help binds Web Context itself, so its requests carry that toolkit id.
  const page = await open({ allow: { models: ['help'], toolIds: ['web_context_toolkit'] } });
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
  const result = { folderName: folderName.replace(run.id, '<run>') };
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
  assert.ok(result.createDialog.escapeCloses, 'Create Folder dialog did not close on Escape');
  await reach(page, /^New Folder$/, { max: 200 });
  await press(page, 'Enter');
  await page.waitForTimeout(700);
  result.createDialog.fieldFocusStyles = { 'Folder Name': await focusStyleChange(page) };
  await page.keyboard.type(folderName, { delay: 10 });
  const beforeSave = await page.evaluate(() => performance.now());
  await press(page, 'Enter');
  await page.waitForTimeout(1500);
  assert.equal(run.folders.size, 1, 'the folder this run asked for was not created');
  const folderId = [...run.folders.keys()][0];
  result.afterCreate = { focus: nameOf(await here(page)), ...(await liveWindow(page, beforeSave)) };
  // Move this run's chat into it without dragging. The row is found by the
  // chat's own id, never by being the first "Chat Menu" in the sidebar.
  result.reachChatMenu = await reachId(page, `sidebar-chat-menu-${chatId}`);
  await press(page, 'Enter');
  await page.waitForTimeout(500);
  result.chatMenu = { outline: popupOutline(await axTree(page)), focusOnOpen: nameOf(await here(page)) };
  await page.screenshot({ path: new URL('2.1.1-chat-menu.png', out).pathname });
  result.pickMove = await pick(page, /^Move/);
  assert.notEqual(result.pickMove.reached, false, 'Move not reachable in the chat menu');
  await press(page, 'Enter');
  await page.waitForTimeout(500);
  if (!popupOutline(await axTree(page)).join(' ').includes(folderName)) { await press(page, 'ArrowRight'); await page.waitForTimeout(500); }
  result.moveMenu = { outline: popupOutline(await axTree(page)).map(line => line.replace(run.id, '<run>')), focus: nameOf(await here(page)).replace(run.id, '<run>') };
  result.pickFolder = await pick(page, new RegExp(`^${folderName}$`));
  assert.notEqual(result.pickFolder.reached, false, 'this run\'s folder not reachable in the Move menu');
  await press(page, 'Enter');
  await page.waitForTimeout(1500);
  const moved = await api(`/api/v1/chats/${chatId}`);
  assert.equal(moved.status, 200);
  result.movedByKeyboard = moved.data.folder_id === folderId;
  assert.ok(result.movedByKeyboard, 'the chat is not in this run\'s folder after the keyboard move');
  for (let index = 0; index < 3; index++) await press(page, 'Escape');
  const tree = await axTree(page);
  result.sidebarOutline = outline(tree, { rootRole: 'navigation', max: 60 }).map(line => line.replace(run.id, '<run>'));
  result.axe = await runAxe(page);
  await page.screenshot({ path: new URL('1.3.1-sidebar-folder.png', out).pathname });
  // Folder options for this run's folder: found through the folder's own id.
  const openFolderDelete = async () => {
    await reachId(page, `folder-${folderId}-expand-button`);
    const options = await tabWalk(page, { max: 3, until: step => /^Folder options$/.test(nameOf(step)) });
    assert.ok(options.reached, 'Folder options not next to this run\'s folder');
    const isOurs = await page.evaluate(id => {
      for (let node = document.getElementById(`folder-${id}-expand-button`), depth = 0; node && depth < 6; node = node.parentElement, depth++) {
        const buttons = node.querySelectorAll('button[aria-label="Folder options"]');
        if (buttons.length) return buttons.length === 1 && buttons[0] === document.activeElement;
      }
      return false;
    }, folderId);
    assert.ok(isOurs, 'the focused Folder options button does not belong to this run\'s folder');
    await press(page, 'Enter');
    await page.waitForTimeout(500);
    const menu = { outline: popupOutline(await axTree(page)), focusOnOpen: nameOf(await here(page)) };
    const picked = await pick(page, /^Delete$/);
    assert.notEqual(picked.reached, false, 'Delete not reachable in the folder menu');
    await press(page, 'Enter');
    await page.waitForTimeout(500);
    assert.equal(await dialogName(page), 'Delete folder?', 'unexpected dialog');
    assert.ok((await dialogText(page)).includes(`"${folderName}"`), 'the delete dialog names a different folder');
    return { menu, picked };
  };
  const first = await openFolderDelete();
  result.folderMenu = first.menu;
  result.pickDelete = first.picked;
  result.deleteDialog = await probeDialog(page, { tabs: 8 });
  await page.screenshot({ path: new URL('2.1.2-delete-folder-dialog.png', out).pathname });
  result.deleteDialog.text = (await dialogText(page)).replace(run.id, '<run>');
  await press(page, 'Escape');
  await page.waitForTimeout(600);
  result.deleteDialog.escape = { closesDialog: !await dialogOpen(page),
    folderStillExists: requireList(await api(foldersPath), 'folders').some(item => item.id === folderId), focusAfter: nameOf(await here(page)) };
  assert.ok(result.deleteDialog.escape.closesDialog && result.deleteDialog.escape.folderStillExists, 'Escape did not dismiss the folder dialog harmlessly');
  await openFolderDelete();
  const confirm = await tabWalk(page, { max: 8, until: step => /^Confirm$/.test(nameOf(step)) });
  assert.ok(confirm.reached, 'Confirm not reachable in the folder dialog');
  result.deleteDialog.confirmReached = true;
  // The dialog deletes the folder's contents by default; the request is let
  // through only after the contents are verified to be this run's chat.
  await press(page, 'Enter');
  await page.waitForTimeout(1500);
  result.folderDeletedByKeyboard = !requireList(await api(foldersPath), 'folders').some(item => item.id === folderId);
  assert.ok(result.folderDeletedByKeyboard, 'folder still present after keyboard deletion');
  run.folders.delete(folderId);
  result.chatAfterFolderDelete = (await api(`/api/v1/chats/${chatId}`)).status;
  if (result.chatAfterFolderDelete === 401) run.chats.delete(chatId);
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
    await page.keyboard.type(widePrompt, { delay: 3 });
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
    for (const id of [...run.chats.keys()]) await deleteChat(id);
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
      if (sample.done >= 1) { entry.answerCompleted = true; break; }
      assert.ok(frames <= 400, 'answer did not complete; nothing after it was measured');
      await page.waitForTimeout(150);
    }
    entry.samples = frames;
    entry.runningDuringStream = Object.fromEntries(running);
    await page.waitForTimeout(6000);
    entry.sixSecondsAfterAnswer = await motion(page);
    if (preference === 'reduce') await page.screenshot({ path: new URL('2.2.2-after-answer-reduced-motion.png', out).pathname });
    result[preference] = entry;
    await close(page);
    for (const id of [...run.chats.keys()]) await deleteChat(id);
  }
  return result;
};

// Upstream gates several fixes on its per-user Accessibility Mode (Settings >
// Interface; stored as ui.highContrastMode). Turn it on for the synthetic
// account, repeat the checks it is known to change, and always turn it back off.
scenes.accessibilityMode = async () => {
  const settingsPath = '/api/v1/users/user/settings';
  // No write unless the current settings were read successfully and are well formed.
  const read = settingsVerdict(await api(settingsPath));
  assert.ok(read.ok, read.reason);
  const before = read.settings;
  // The settings API keeps a key once written (removing it was tried and the
  // key came back), so a setting that starts out absent could not be put back
  // exactly. Refuse rather than leave an account different from how it was found.
  assert.ok(before.ui && Object.hasOwn(before.ui, 'highContrastMode'),
    'Accessibility Mode has never been set on this account; this scene would leave an explicit value it cannot remove');
  const write = settings => api(`${settingsPath}/update`, { method: 'POST', body: JSON.stringify(settings) });
  const result = { settingBefore: before.ui && Object.hasOwn(before.ui, 'highContrastMode') ? before.ui.highContrastMode : 'absent' };
  try {
    assert.equal((await write({ ...before, ui: { ...(before.ui ?? {}), highContrastMode: true } })).status, 200);
    const active = settingsVerdict(await api(settingsPath));
    assert.ok(active.ok, active.reason);
    result.settingWhileOn = active.settings.ui?.highContrastMode;
    assert.equal(result.settingWhileOn, true, 'Accessibility Mode did not turn on');
    const page = await open();
    await ready(page);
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
    // Put back exactly what was there, including the setting's absence, and
    // believe it only after reading it back. A failure here outranks the scene's own.
    const restored = await write(before).catch(error => ({ status: `threw ${error.message}` }));
    const after = settingsVerdict(await api(settingsPath).catch(() => null));
    result.restored = restored.status === 200 && after.ok && sameAccessibilitySetting(before, after.settings);
    result.settingAfter = !after.ok ? 'unreadable' : after.settings.ui && Object.hasOwn(after.settings.ui, 'highContrastMode') ? after.settings.ui.highContrastMode : 'absent';
    if (!result.restored) {
      run.halted = 'Accessibility Mode was not verifiably restored on the synthetic account';
      log({ accessibilityMode: 'RESTORE FAILED', writeStatus: restored.status, settingAfter: result.settingAfter });
    }
  }
  assert.ok(result.restored, 'Accessibility Mode was not restored on the synthetic account');
  return result;
};

// Not part of a pass: a chat is saved, its creation reply is thrown away, and
// the sweep has to find it by marker alone.
scenes.lostReplyCheck = async () => {
  const page = await open({ loseCreationReply: true });
  await ready(page);
  await page.keyboard.type(shortPrompt, { delay: 5 });
  await press(page, 'Enter');
  await page.waitForTimeout(8000);
  const result = { idsLearnedFromReplies: page.chatIds.length, knownToRunBeforeSweep: run.chats.size,
    chatsInAccountBeforeSweep: requireList(await api(listPath), 'chats').length };
  assert.equal(result.idsLearnedFromReplies, 0);
  assert.equal(result.chatsInAccountBeforeSweep, 1, 'the chat whose reply was dropped was not saved, so nothing was exercised');
  for (const item of page.blocked) item.expected = true;
  await close(page);
  const swept = await sweep();
  result.sweep = swept;
  assert.equal(swept.results.recovered_by_marker?.length, 1, 'the orphaned chat was not found by its marker');
  assert.ok(swept.clean, 'the orphaned chat was not removed');
  return result;
};

// Not part of a pass: run on its own to watch the boundary refuse, live.
// Every request below is aborted in the browser and never reaches Chat.
scenes.guardCheck = async () => {
  const page = await open();
  await ready(page);
  const result = { refused: {} };
  const tryFetch = (method, path, body) => page.evaluate(async ([m, p, b]) => {
    try {
      const response = await fetch(p, { method: m, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.token}` }, body: b ? JSON.stringify(b) : undefined });
      return `reached the server: ${response.status}`;
    } catch (error) { return `blocked: ${error.name}`; }
  }, [method, path, body]);
  const stranger = '00000000-0000-4000-8000-000000000000';
  result.refused.deleteForeignChat = await tryFetch('DELETE', `/api/v1/chats/${stranger}`);
  result.refused.deleteAllChats = await tryFetch('DELETE', '/api/v1/chats/');
  result.refused.deleteForeignFolder = await tryFetch('DELETE', `/api/v1/folders/${stranger}`);
  result.refused.createFolderOtherName = await tryFetch('POST', '/api/v1/folders/', { name: 'bayleaf-vpat-folder' });
  result.refused.moveForeignChat = await tryFetch('POST', `/api/v1/chats/${stranger}/folder`, { folder_id: null });
  result.refused.completionWithCodeSandbox = await tryFetch('POST', '/api/chat/completions', { model: 'basic', tool_ids: ['lathe'], messages: [] });
  result.refused.completionUndeclaredModel = await tryFetch('POST', '/api/chat/completions', { model: 'help', tool_ids: [], messages: [] });
  result.refused.completionForeignChat = await tryFetch('POST', '/api/chat/completions', { model: 'basic', chat_id: stranger, messages: [] });
  // The same through the interface: leave Code Sandbox on and try to send.
  const toMenu = await tabWalk(page, { max: 200, until: step => step.id === 'input-menu-button' });
  assert.ok(toMenu.reached);
  await press(page, 'Enter');
  await page.waitForTimeout(400);
  await arrowTo(page, /^Tools/);
  await press(page, 'Enter');
  await page.waitForTimeout(600);
  await reach(page, /Code Sandbox/, { max: 12 });
  await press(page, 'Space');
  await page.waitForTimeout(600);
  result.codeSandboxCheckedInMenu = toolRows(await axTree(page)).find(row => row.name === 'Code Sandbox')?.checked;
  for (let index = 0; index < 3 && summarizeTree(await axTree(page)).dialogs.length; index++) await press(page, 'Escape');
  await reach(page, /^(How can I help|Send a Message)/, { max: 200 });
  await page.keyboard.type(shortPrompt, { delay: 5 });
  await press(page, 'Enter');
  await page.waitForTimeout(4000);
  result.blocked = page.blocked.map(item => `${item.what}: ${item.reason}`);
  result.requestsForwarded = page.requestShapes.length;
  result.chatsCreated = page.chatIds.length;
  assert.ok(Object.values(result.refused).every(outcome => outcome.startsWith('blocked')), 'a request outside the footprint reached the server');
  assert.equal(result.blocked.length, Object.keys(result.refused).length + 1, 'the interface send with Code Sandbox on was not refused exactly once');
  assert.equal(result.requestsForwarded, 0);
  assert.equal(result.chatsCreated, 0);
  for (const item of page.blocked) item.expected = true;
  await close(page);
  return result;
};

const selected = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(scenes).filter(name => !['guardCheck', 'lostReplyCheck'].includes(name));
let failed = false;
try {
  for (const name of selected) assert.ok(scenes[name], `unknown scene ${name}`);
  await mkdir(out, { recursive: true });
  await mkdir(manifests, { recursive: true });
  browser = await chromium.launch({ headless: true });
  session = await signIn();
  api = chatApi(session.token);
  // Nothing is created, changed or cleaned unless the account is seen empty.
  assert.deepEqual(requireList(await api(listPath), 'chats'), [], 'the synthetic account must start with no chats');
  assert.deepEqual(requireList(await api(foldersPath), 'folders'), [], 'the synthetic account must start with no folders');
  run.baselineOk = true;
  for (const name of selected) {
    if (run.halted) { failed = true; log({ scene: name, result: 'skipped', halted: run.halted }); continue; }
    const started = Date.now();
    try {
      const result = { scene: name, capturedAt: new Date().toISOString(), surface: origin, axe: axeVersion,
        chromium: browser.version(), ...(await scenes[name]()) };
      await writeFile(new URL(`${name}.json`, manifests), `${JSON.stringify(result, null, 1)}\n`);
      log({ scene: name, result: 'ok', seconds: Math.round((Date.now() - started) / 1000) });
    } catch (error) {
      failed = true;
      log({ scene: name, result: 'failed', error: error.message.slice(0, 300) });
    } finally {
      // A failed scene must not leave a signed-in page running behind the next one.
      for (const context of [...run.contexts]) { await context.close().catch(() => {}); run.contexts.delete(context); }
    }
    // Never carry chats from one scene into the next, and never continue past
    // a sweep that failed or could not be completed.
    try {
      const swept = await sweep();
      if (Object.keys(swept.results).length || !swept.clean || swept.productionProbeChats) log({ scene: name, cleanup: swept });
      if (!swept.clean) run.halted = `cleanup after ${name} was not clean`;
    } catch (error) {
      run.halted = `cleanup after ${name} could not be completed: ${error.message.slice(0, 200)}`;
    }
  }
} catch (error) {
  failed = true;
  log({ result: 'not started or aborted', error: error.message.slice(0, 300) });
} finally {
  try {
    for (const context of [...run.contexts]) await context.close().catch(() => {});
    if (run.baselineOk) {
      const final = await sweep();
      log({ final_cleanup: final });
      if (!final.clean) failed = true;
    } else {
      log({ final_cleanup: 'skipped: the empty baseline was never verified, so nothing was created and nothing is deleted' });
    }
  } catch (error) {
    failed = true;
    log({ final_cleanup: 'FAILED', error: error.message.slice(0, 300) });
  } finally {
    await browser?.close();
  }
}
if (run.halted) { failed = true; log({ halted: run.halted }); }
process.exitCode = failed ? 1 : 0;
