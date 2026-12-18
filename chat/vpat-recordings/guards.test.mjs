// node --test guards.test.mjs
// Each test is a refusal the harness must make, exercised without any network.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  bootstrapVerdict, identityVerdict, completionVerdict, mutationVerdict, folderContentsVerdict,
  classifyResidue, settingsVerdict, sameAccessibilitySetting, requireList, maxLiveChats,
} from './guards.mjs';

const chatA = '11111111-1111-4111-8111-111111111111';
const chatB = '22222222-2222-4222-8222-222222222222';
const folderA = '33333333-3333-4333-8333-333333333333';
const folderB = '44444444-4444-4444-8444-444444444444';
const bootstrap = { email: 'probe@bayleaf.dev', password: 'x', id: 'u1', role: 'user' };
const owned = () => ({ chats: new Set([chatA]), folders: new Set([folderA]), folderName: 'bayleaf-vpat-run1', pending: 0 });
const basic = { models: ['basic'], toolIds: [] };

test('bootstrap must be the dedicated probe account', () => {
  assert.equal(bootstrapVerdict(bootstrap).ok, true);
  assert.equal(bootstrapVerdict({ ...bootstrap, email: 'student@ucsc.edu' }).ok, false);
  assert.equal(bootstrapVerdict({ ...bootstrap, role: 'admin' }).ok, false);
  assert.equal(bootstrapVerdict({ ...bootstrap, password: '' }).ok, false);
  assert.equal(bootstrapVerdict(null).ok, false);
});

test('signed-in identity must be the probe account with the bootstrap id', () => {
  const identity = { token: 't', email: 'probe@bayleaf.dev', role: 'user', id: 'u1' };
  assert.equal(identityVerdict(identity, bootstrap).ok, true);
  assert.equal(identityVerdict({ ...identity, email: 'someone@ucsc.edu' }, bootstrap).ok, false);
  assert.equal(identityVerdict({ ...identity, email: undefined }, bootstrap).ok, false);
  assert.equal(identityVerdict({ ...identity, role: 'admin' }, bootstrap).ok, false);
  assert.equal(identityVerdict({ ...identity, id: 'u2' }, bootstrap).ok, false);
  assert.equal(identityVerdict({ ...identity, token: '' }, bootstrap).ok, false);
});

test('completions: undeclared model or toolkit is refused, Code Sandbox always', () => {
  assert.deepEqual(completionVerdict({ model: 'basic', tool_ids: [] }, basic, owned()), { ok: true, creates: true });
  assert.equal(completionVerdict({ model: 'help', tool_ids: [] }, basic, owned()).ok, false);
  assert.equal(completionVerdict({ model: 'basic', tool_ids: ['web_context_toolkit'] }, basic, owned()).ok, false);
  const web = { models: ['basic'], toolIds: ['web_context_toolkit'] };
  assert.equal(completionVerdict({ model: 'basic', tool_ids: ['web_context_toolkit'] }, web, owned()).ok, true);
  assert.equal(completionVerdict({ model: 'basic', tool_ids: ['web_context_toolkit', 'lathe'] }, web, owned()).ok, false);
  // Even a scene that declared it by mistake cannot invoke Code Sandbox.
  assert.equal(completionVerdict({ model: 'basic', tool_ids: ['lathe'] }, { models: ['basic'], toolIds: ['lathe'] }, owned()).ok, false);
  assert.equal(completionVerdict({ model: 'basic', tool_ids: 'lathe' }, basic, owned()).ok, false);
});

test('completions: the chat bound and ownership of follow-ups', () => {
  const full = { ...owned(), chats: new Set([chatA, chatB]), pending: 1 };
  assert.equal(full.chats.size + full.pending, maxLiveChats);
  assert.equal(completionVerdict({ model: 'basic' }, basic, full).ok, false);
  assert.deepEqual(completionVerdict({ model: 'basic', chat_id: chatA }, basic, full), { ok: true, creates: false });
  assert.equal(completionVerdict({ model: 'basic', chat_id: chatB }, basic, owned()).ok, false);
  assert.deepEqual(completionVerdict({ model: 'basic', chat_id: 'temporary:abc:def' }, basic, full), { ok: true, creates: false });
});

test('chat writes: only chats this run created', () => {
  const o = owned();
  assert.equal(mutationVerdict({ method: 'GET', pathname: `/api/v1/chats/${chatB}` }, o).ok, true);
  assert.equal(mutationVerdict({ method: 'DELETE', pathname: `/api/v1/chats/${chatA}` }, o).ok, true);
  assert.equal(mutationVerdict({ method: 'DELETE', pathname: `/api/v1/chats/${chatB}` }, o).ok, false);
  assert.equal(mutationVerdict({ method: 'DELETE', pathname: '/api/v1/chats/' }, o).ok, false);
  assert.equal(mutationVerdict({ method: 'POST', pathname: '/api/v1/chats/new' }, o).ok, false);
  assert.equal(mutationVerdict({ method: 'POST', pathname: `/api/v1/chats/${chatB}/archive` }, o).ok, false);
});

test('chat moves: only into the folder this run created', () => {
  const o = owned();
  assert.equal(mutationVerdict({ method: 'POST', pathname: `/api/v1/chats/${chatA}/folder`, body: { folder_id: folderA } }, o).ok, true);
  assert.equal(mutationVerdict({ method: 'POST', pathname: `/api/v1/chats/${chatA}/folder`, body: { folder_id: folderB } }, o).ok, false);
  assert.equal(mutationVerdict({ method: 'POST', pathname: `/api/v1/chats/${chatB}/folder`, body: { folder_id: folderA } }, o).ok, false);
});

test('folder writes: one folder, this run\'s name, this run\'s id', () => {
  const none = { ...owned(), folders: new Set() };
  assert.equal(mutationVerdict({ method: 'POST', pathname: '/api/v1/folders/', body: { name: 'bayleaf-vpat-run1' } }, none).createsFolder, true);
  assert.equal(mutationVerdict({ method: 'POST', pathname: '/api/v1/folders/', body: { name: 'bayleaf-vpat-other' } }, none).ok, false);
  assert.equal(mutationVerdict({ method: 'POST', pathname: '/api/v1/folders/', body: { name: 'bayleaf-vpat-run1' } }, owned()).ok, false);
  assert.equal(mutationVerdict({ method: 'DELETE', pathname: `/api/v1/folders/${folderA}` }, owned()).deletesFolder, true);
  assert.equal(mutationVerdict({ method: 'DELETE', pathname: `/api/v1/folders/${folderB}` }, owned()).ok, false);
  assert.equal(mutationVerdict({ method: 'DELETE', pathname: '/api/v1/folders/' }, owned()).ok, false);
  assert.equal(mutationVerdict({ method: 'POST', pathname: '/api/v1/elsewhere' }, owned()).ok, false);
});

test('folder deletion: refused when it would take someone else\'s chat with it', () => {
  const chats = new Set([chatA]);
  const folders = { status: 200, data: [] };
  assert.equal(folderContentsVerdict({ status: 200, data: [{ id: chatA }] }, folders, chats).ok, true);
  assert.equal(folderContentsVerdict({ status: 200, data: [{ id: chatA }, { id: chatB }] }, folders, chats).ok, false);
  assert.equal(folderContentsVerdict({ status: 500 }, folders, chats).ok, false);
  assert.equal(folderContentsVerdict({ status: 200, data: [] }, { status: 401 }, chats).ok, false);
});

test('residue: ours, the production probe\'s, or unknown', () => {
  const session = { userId: 'u1' };
  const mine = 'bayleaf-vpat-v1:1797530000000:11111111-1111-4111-8111-111111111111';
  const markers = new Set([mine]);
  const record = tag => ({ status: 200, data: { user_id: 'u1', variables: { bayleaf_probe: tag } } });
  assert.equal(classifyResidue(record(mine), session, markers), 'ours');
  assert.equal(classifyResidue(record('bayleaf-vpat-v1:1797530000000:99999999-1111-4111-8111-111111111111'), session, markers), 'unknown');
  assert.equal(classifyResidue(record('bayleaf-probe-v1:1797530000000:11111111-1111-4111-8111-111111111111'), session, markers), 'production-probe');
  assert.equal(classifyResidue(record(undefined), session, markers), 'unknown');
  assert.equal(classifyResidue({ status: 401 }, session, markers), 'unreadable');
  assert.equal(classifyResidue({ status: 200, data: { user_id: 'u2', variables: { bayleaf_probe: mine } } }, session, markers), 'unreadable');
});

test('settings: a failed read is never an empty object', () => {
  assert.equal(settingsVerdict({ status: 401 }).ok, false);
  assert.equal(settingsVerdict({ status: 200, data: [] }).ok, false);
  assert.deepEqual(settingsVerdict({ status: 200, data: null }), { ok: true, settings: {} });
  assert.deepEqual(settingsVerdict({ status: 200, data: { ui: { a: 1 } } }).settings, { ui: { a: 1 } });
});

test('settings: absent is not the same as false', () => {
  assert.equal(sameAccessibilitySetting({ ui: {} }, { ui: {} }), true);
  assert.equal(sameAccessibilitySetting({}, { ui: { highContrastMode: false } }), false);
  assert.equal(sameAccessibilitySetting({ ui: { highContrastMode: false } }, { ui: { highContrastMode: false } }), true);
  assert.equal(sameAccessibilitySetting({ ui: { highContrastMode: false } }, { ui: { highContrastMode: true } }), false);
});

test('lists: a failed list throws instead of reading as empty', () => {
  assert.deepEqual(requireList({ status: 200, data: [] }, 'chats'), []);
  assert.throws(() => requireList({ status: 401 }, 'chats'));
  assert.throws(() => requireList({ status: 200, data: {} }, 'folders'));
});
