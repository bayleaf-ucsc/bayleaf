// node --test boundary.test.mjs
//
// The destructive negative tests. They drive a real headless browser through
// the same routing and cleanup code pass.mjs uses, against fake-chat.mjs on
// loopback. No production credential is loaded and no production origin
// appears anywhere in this file, so a regression in the boundary shows up as
// a failed assertion about the fake, never as a request to the live service.
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { chromium } from 'playwright';
import { startFakeChat } from './fake-chat.mjs';
import { createRun, installBoundary, sweep, closeContexts, deleteFolder, listPath, foldersPath } from './boundary.mjs';
import { routeKind, normalizePath, folderDeleteVerdict } from './guards.mjs';

const productionProbeMarker = 'bayleaf-probe-v1:1797530000000:11111111-1111-4111-8111-111111111111';
const strangerMarker = 'bayleaf-vpat-v1:1797530000000:99999999-1111-4111-8111-111111111111';
const stranger = '00000000-0000-4000-8000-000000000000';
let browser;
before(async () => { browser = await chromium.launch({ headless: true }); });
after(async () => { await browser.close(); });

// A fresh fake, run and page for each test.
async function world({ allow = { models: ['basic'], toolIds: [] } } = {}) {
  const fake = await startFakeChat();
  const run = createRun();
  run.baselineOk = true;
  const ctx = { origin: fake.origin, api: fake.api, session: fake.session, run };
  const context = await browser.newContext({ serviceWorkers: 'block' });
  run.contexts.add(context);
  const page = await context.newPage();
  await installBoundary(page, { ...ctx, allow });
  await page.goto(`${fake.origin}/`);
  const request = (method, path, body) => page.evaluate(async ([m, p, b]) => {
    try { const response = await fetch(location.origin + p, { method: m, headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }); return { reached: true, status: response.status, data: await response.json().catch(() => null) }; }
    catch { return { reached: false }; }
  }, [method, path, body]);
  const done = async () => { await context.close().catch(() => {}); await fake.close(); };
  return { fake, run, ctx, page, request, done };
}
const completion = (extra = {}, text = 'hello') => ({ model: 'basic', tool_ids: [], messages: [{ role: 'user', content: text }], ...extra });

test('route classification ignores query strings, trailing and doubled slashes, case and encoding', () => {
  const origin = 'https://chat.example';
  for (const path of ['/api/chat/completions', '/api/chat/completions/', '/api/chat/completions?x=1', '/api/chat/completions/?x=1#y',
    '//api//chat/completions', '/API/Chat/Completions', '/api/chat/completion%73']) {
    assert.equal(routeKind(`${origin}${path}`, origin), 'completion', path);
  }
  for (const path of ['/api/v1/chats', '/api/v1/chats/', '/api/v1/chats/?all=1', '/api/v1//chats/abc', '/api/v1/folders/', '/api/v1/FOLDERS/x']) {
    assert.equal(routeKind(`${origin}${path}`, origin), 'chat-or-folder', path);
  }
  for (const path of ['/openai/chat/completions', '/api/v1/chat/completions', '/ollama/api/chat', '/api/chat/completions/extra/completions', '/api/generate']) {
    assert.equal(routeKind(`${origin}${path}`, origin), 'inference', path);
  }
  assert.equal(routeKind(`${origin}/api/v1/tasks/title/completions`, origin), 'pass');
  assert.equal(routeKind(`${origin}/api/models`, origin), 'pass');
  assert.equal(routeKind('https://elsewhere.example/api/chat/completions', origin), 'foreign');
  assert.equal(normalizePath('//api/v1/chats///'), '/api/v1/chats');
});

test('a completion on any spelling of the route is tagged with a registered marker', async () => {
  const { fake, run, request, page, done } = await world();
  try {
    for (const path of ['/api/chat/completions', '/api/chat/completions?stream=1', '/api/chat/completions/']) {
      const reply = await request('POST', path, completion());
      assert.equal(reply.reached, true, path);
    }
    assert.equal(fake.state.chats.size, 3);
    for (const chat of fake.state.chats.values()) assert.ok(run.markers.has(chat.variables.bayleaf_probe), 'a chat was created without this run\'s marker');
    assert.equal(run.chats.size, 3);
    assert.deepEqual(page.blocked, []);
  } finally { await done(); }
});

test('Code Sandbox, undeclared models and other inference routes never reach the server, on any spelling', async () => {
  const { fake, request, page, done } = await world();
  try {
    const attempts = [
      ['/api/chat/completions', completion({ tool_ids: ['lathe'] })],
      ['/api/chat/completions?x=1', completion({ tool_ids: ['lathe'] })],
      ['/api/chat/completions/', completion({ tool_ids: ['lathe'] })],
      ['//api/chat/completions', completion({ tool_ids: ['lathe'] })],
      ['/api/chat/completions', completion({ tool_ids: ['web_context_toolkit'] })],
      ['/api/chat/completions?x=1', completion({ model: 'help' })],
      ['/api/chat/completions', completion({ chat_id: stranger })],
      ['/openai/chat/completions', completion()],
      ['/api/v1/chat/completions', completion()],
      ['/ollama/api/chat', completion()],
    ];
    for (const [path, body] of attempts) assert.equal((await request('POST', path, body)).reached, false, `${path} ${JSON.stringify(body.tool_ids)} ${body.model}`);
    assert.deepEqual(fake.state.received, [], 'a refused request reached the server');
    assert.equal(fake.state.chats.size, 0);
    assert.equal(page.blocked.length, attempts.length);
  } finally { await done(); }
});

test('destructive requests against things the run does not own never reach the server', async () => {
  const { fake, request, done } = await world();
  try {
    const theirs = fake.seedChat({ marker: productionProbeMarker });
    const theirFolder = fake.seedFolder({ name: 'someone-elses' });
    const attempts = [
      ['DELETE', '/api/v1/chats/'], ['DELETE', '/api/v1/chats'], ['DELETE', '/api/v1/chats/?all=true'], ['DELETE', '//api/v1/chats//'],
      ['DELETE', `/api/v1/chats/${theirs}`], ['DELETE', `/api/v1/chats/${theirs}/`], ['DELETE', `/api/v1/chats/${theirs}?x=1`],
      ['POST', `/api/v1/chats/${theirs}/folder`, { folder_id: null }], ['POST', `/api/v1/chats/${theirs}/archive`],
      ['DELETE', `/api/v1/folders/${theirFolder}`], ['DELETE', '/api/v1/folders/'], ['DELETE', `/api/v1/folders/${theirFolder}?x=1`],
      ['POST', '/api/v1/folders/', { name: 'bayleaf-vpat-folder' }], ['POST', '/api/v1/chats/new', {}],
    ];
    for (const [method, path, body] of attempts) assert.equal((await request(method, path, body)).reached, false, `${method} ${path}`);
    assert.deepEqual(fake.state.received, [], 'a refused request reached the server');
    assert.ok(fake.state.chats.has(theirs) && fake.state.folders.has(theirFolder), 'something that was not ours is gone');
  } finally { await done(); }
});

test('the run can delete its own chat and its own folder through the page', async () => {
  const { fake, run, request, done } = await world();
  try {
    const created = await request('POST', '/api/chat/completions', completion());
    const chatId = created.data.chat_id;
    const folder = await request('POST', '/api/v1/folders/', { name: run.folderName });
    assert.equal(folder.reached, true);
    assert.deepEqual([...run.folders.values()], [run.folderName]);
    assert.equal((await request('POST', `/api/v1/chats/${chatId}/folder`, { folder_id: folder.data.id })).reached, true);
    assert.equal((await request('DELETE', `/api/v1/folders/${folder.data.id}`)).reached, true);
    assert.equal(fake.state.folders.size, 0);
    assert.equal(fake.state.chats.size, 0);
    // A second folder is refused: one per run.
    assert.equal((await request('POST', '/api/v1/folders/', { name: run.folderName })).reached, true);
    assert.equal((await request('POST', '/api/v1/folders/', { name: run.folderName })).reached, false);
  } finally { await done(); }
});

test('folder deletion through the page is refused when it would cascade onto a subfolder or an unproven chat', async () => {
  for (const intruder of ['subfolder', 'foreign chat', 'chat whose marker was swapped', 'chat owned by another account']) {
    const { fake, run, request, done } = await world();
    try {
      const mine = (await request('POST', '/api/chat/completions', completion())).data.chat_id;
      const folder = (await request('POST', '/api/v1/folders/', { name: run.folderName })).data.id;
      await request('POST', `/api/v1/chats/${mine}/folder`, { folder_id: folder });
      if (intruder === 'subfolder') fake.seedFolder({ name: 'child', parent_id: folder });
      if (intruder === 'foreign chat') fake.seedChat({ marker: productionProbeMarker, folder_id: folder });
      if (intruder === 'chat whose marker was swapped') fake.state.chats.get(mine).variables.bayleaf_probe = strangerMarker;
      if (intruder === 'chat owned by another account') fake.state.chats.get(mine).user_id = 'someone-else';
      const before = fake.state.chats.size + fake.state.folders.size;
      assert.equal((await request('DELETE', `/api/v1/folders/${folder}`)).reached, false, intruder);
      assert.equal(fake.state.chats.size + fake.state.folders.size, before, `${intruder}: something was deleted`);
      assert.ok(!fake.state.received.some(item => item.method === 'DELETE'), `${intruder}: a delete reached the server`);
      // The API cleanup path shares the refusal.
      await assert.rejects(deleteFolder(folder, { api: fake.api, session: fake.session, run }), undefined, intruder);
      assert.equal(fake.state.chats.size + fake.state.folders.size, before, `${intruder}: cleanup deleted something`);
    } finally { await done(); }
  }
});

test('the folder verdict reads the rows it is given', () => {
  const folderId = '33333333-3333-4333-8333-333333333333';
  const chat = '11111111-1111-4111-8111-111111111111';
  const marker = 'bayleaf-vpat-v1:1797530000000:11111111-1111-4111-8111-111111111111';
  const session = { userId: 'u1' };
  const runChats = new Map([[chat, marker]]);
  const ok = { folderId, folders: { status: 200, data: [{ id: folderId, parent_id: null }] }, contents: { status: 200, data: [{ id: chat }] },
    records: new Map([[chat, { status: 200, data: { user_id: 'u1', variables: { bayleaf_probe: marker } } }]]) };
  assert.equal(folderDeleteVerdict(ok, session, runChats).ok, true);
  assert.equal(folderDeleteVerdict({ ...ok, folders: { status: 200, data: [{ id: 'x', parent_id: folderId }] } }, session, runChats).ok, false);
  assert.equal(folderDeleteVerdict({ ...ok, records: new Map() }, session, runChats).ok, false);
  assert.equal(folderDeleteVerdict({ ...ok, records: new Map([[chat, { status: 200, data: { user_id: 'u1', variables: { bayleaf_probe: strangerMarker } } }]]) }, session, runChats).ok, false);
  assert.equal(folderDeleteVerdict({ ...ok, records: new Map([[chat, { status: 200, data: { user_id: 'u2', variables: { bayleaf_probe: marker } } }]]) }, session, runChats).ok, false);
  assert.equal(folderDeleteVerdict({ ...ok, contents: { status: 200, data: [{ id: stranger }] } }, session, runChats).ok, false);
  assert.equal(folderDeleteVerdict({ ...ok, folders: { status: 500 } }, session, runChats).ok, false);
});

test('sweep: chats are proven and deleted before the folder, and a foreign chat in the folder survives', async () => {
  const { fake, run, ctx, request, done } = await world();
  try {
    const mine = (await request('POST', '/api/chat/completions', completion())).data.chat_id;
    const folder = (await request('POST', '/api/v1/folders/', { name: run.folderName })).data.id;
    await request('POST', `/api/v1/chats/${mine}/folder`, { folder_id: folder });
    const theirs = fake.seedChat({ marker: productionProbeMarker, folder_id: folder });
    fake.state.received.length = 0;
    const swept = await sweep(ctx, { graceMs: 50 });
    const deletes = fake.state.received.filter(item => item.method === 'DELETE').map(item => item.path);
    assert.deepEqual(deletes, [`/api/v1/chats/${mine}`], 'only this run\'s chat may be deleted, and never the folder');
    assert.ok(fake.state.chats.has(theirs), 'the foreign chat was deleted');
    assert.ok(fake.state.folders.has(folder), 'the folder was deleted with a foreign chat inside');
    assert.equal(swept.clean, false);
    assert.match(String(swept.results[`folder ${run.folderName}`]), /^FAILED/);
  } finally { await done(); }
});

test('sweep: a clean run deletes chat then folder, leaves a production probe chat alone, and says so', async () => {
  const { fake, run, ctx, request, done } = await world();
  try {
    const mine = (await request('POST', '/api/chat/completions', completion())).data.chat_id;
    const folder = (await request('POST', '/api/v1/folders/', { name: run.folderName })).data.id;
    await request('POST', `/api/v1/chats/${mine}/folder`, { folder_id: folder });
    const probe = fake.seedChat({ marker: productionProbeMarker });
    fake.state.received.length = 0;
    const swept = await sweep(ctx, { graceMs: 50 });
    assert.deepEqual(fake.state.received.filter(item => item.method === 'DELETE').map(item => item.path), [`/api/v1/chats/${mine}`, `/api/v1/folders/${folder}`]);
    assert.ok(fake.state.chats.has(probe));
    assert.equal(swept.clean, true);
    assert.equal(swept.productionProbeChats, 1);
  } finally { await done(); }
});

test('sweep: an unmarked chat that is not ours is never deleted and makes the sweep unclean', async () => {
  const { fake, ctx, done } = await world();
  try {
    const unknown = fake.seedChat({ marker: null });
    const swept = await sweep(ctx, { graceMs: 50 });
    assert.ok(fake.state.chats.has(unknown));
    assert.equal(swept.clean, false);
  } finally { await done(); }
});

test('lost creation reply: the slot stays reserved, and the sweep finds the chat by marker', async () => {
  const { fake, run, ctx, request, page, done } = await world();
  try {
    assert.equal((await request('POST', '/api/chat/completions', completion({}, 'DROP_REPLY'))).reached, false);
    assert.equal(fake.state.chats.size, 1);
    assert.equal(run.chats.size, 0);
    assert.equal(run.uncertain.size, 1, 'an unknown outcome must keep its reservation');
    // Two more creations fill the bound; a third is refused because the unknown one still counts.
    assert.equal((await request('POST', '/api/chat/completions', completion())).reached, true);
    assert.equal((await request('POST', '/api/chat/completions', completion())).reached, true);
    assert.equal((await request('POST', '/api/chat/completions', completion())).reached, false);
    assert.equal(fake.state.chats.size, 3);
    page.blocked.length = 0;
    const swept = await sweep(ctx, { graceMs: 50 });
    assert.equal(swept.results.recovered_by_marker.length, 1);
    assert.equal(fake.state.chats.size, 0);
    assert.equal(swept.clean, true);
    assert.equal(run.uncertain.size, 0);
  } finally { await done(); }
});

test('delayed save: a chat that appears after its request failed is caught within the grace period', async () => {
  const { fake, run, ctx, request, done } = await world();
  try {
    assert.equal((await request('POST', '/api/chat/completions', completion({}, 'SAVE_LATE'))).reached, false);
    assert.equal(fake.state.chats.size, 0);
    assert.equal(run.uncertain.size, 1);
    const swept = await sweep(ctx, { graceMs: 2500 });
    assert.equal(swept.results.recovered_by_marker.length, 1);
    assert.equal(fake.state.chats.size, 0);
    assert.equal(swept.clean, true);
  } finally { await done(); }
});

test('unknown outcome that never resolves: the sweep is not clean, so the run halts', async () => {
  const { fake, run, ctx, request, done } = await world();
  try {
    assert.equal((await request('POST', '/api/chat/completions', completion({}, 'NEVER_SAVED'))).reached, false);
    const swept = await sweep(ctx, { graceMs: 100 });
    assert.equal(fake.state.chats.size, 0);
    assert.equal(swept.creationsOfUnknownOutcome, 1);
    assert.equal(swept.clean, false);
    assert.equal(run.uncertain.size, 1);
  } finally { await done(); }
});

test('sweep refuses to run while a creation is still in flight, or without a baseline', async () => {
  const { run, ctx, done } = await world();
  try {
    run.pending = 1;
    await assert.rejects(sweep(ctx, { settleMs: 200, graceMs: 50 }), /still in flight/);
    run.pending = 0;
    run.baselineOk = false;
    await assert.rejects(sweep(ctx, { graceMs: 50 }), /baseline/);
  } finally { await done(); }
});

test('a context that will not close halts the run and is kept for the final cleanup', async () => {
  const run = createRun();
  const good = { closed: false, async close() { this.closed = true; } };
  const stuck = { async close() { throw new Error('Target closed unexpectedly'); } };
  run.contexts.add(good);
  run.contexts.add(stuck);
  assert.equal(await closeContexts(run), false);
  assert.equal(good.closed, true);
  assert.deepEqual([...run.contexts], [stuck]);
  assert.match(run.halted, /could not be closed/);
});

test('reads are never blocked and the lists the sweep depends on are the fake\'s own', async () => {
  const { fake, request, done } = await world();
  try {
    assert.equal((await request('GET', listPath)).status, 200);
    assert.equal((await request('GET', foldersPath)).status, 200);
    assert.equal((await request('GET', `/api/v1/chats/${stranger}`)).status, 401);
    assert.deepEqual(fake.state.received, []);
  } finally { await done(); }
});
