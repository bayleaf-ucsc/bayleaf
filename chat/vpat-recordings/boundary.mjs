// The harness's footprint, applied: request routing and cleanup orchestration.
// guards.mjs decides; this file acts on the decisions. It takes its origin,
// credentials and API client as arguments, so the same code runs against
// production from pass.mjs and against a local fake with no production
// credential or route from boundary.test.mjs. Destructive negative tests live
// only in that offline test.
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  routeKind, completionVerdict, mutationVerdict, folderDeleteVerdict, classifyResidue, requireList, isUuid, normalizePath,
} from './guards.mjs';

export const listPath = '/api/v1/chats/list?page=1&include_pinned=true&include_folders=true';
export const foldersPath = '/api/v1/folders/';

// Everything a run is allowed to touch. Nothing else is ever written to.
export function createRun() {
  const id = crypto.randomUUID().slice(0, 8);
  return {
    id,
    folderName: `bayleaf-vpat-${id}`,
    baselineOk: false,       // set only after the account was seen empty
    halted: null,            // reason no further activity may happen
    chats: new Map(),        // chat id -> marker, for chats this run created
    folders: new Map(),      // folder id -> name, for the one folder this run created
    markers: new Set(),      // every marker issued, registered before its request is sent
    pending: 0,              // creations in flight
    uncertain: new Set(),    // markers of creations whose outcome is unknown; they keep their slot
    contexts: new Set(),     // open browser contexts
  };
}

const newMarker = () => `bayleaf-vpat-v1:${Date.now()}:${crypto.randomUUID()}`;
const owned = run => ({ chats: new Set(run.chats.keys()), folders: new Set(run.folders.keys()), folderName: run.folderName,
  pending: run.pending + run.uncertain.size });
const maskIds = text => text.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, '<uuid>');

// Read what a folder deletion would take with it and ask the one verdict.
export async function folderDeletable(folderId, { api, session, run }) {
  const folders = await api(foldersPath);
  const contents = await api(`/api/v1/chats/folder/${folderId}`);
  const records = new Map();
  for (const chat of Array.isArray(contents?.data) ? contents.data : []) {
    if (isUuid(chat?.id)) records.set(chat.id, await api(`/api/v1/chats/${chat.id}`));
  }
  return folderDeleteVerdict({ folderId, folders, contents, records }, session, run.chats);
}

// Put the boundary between a page and the service. Every request to `origin`
// is classified on origin and normalized path; nothing depends on the exact
// URL string. `allow` is the scene's declaration: { models, toolIds }.
export async function installBoundary(page, { origin, run, api, session, allow }) {
  const pageMarker = newMarker();
  run.markers.add(pageMarker);
  page.chatIds = [];
  page.requestShapes = [];
  page.blocked = []; // requests refused here; a scene must end with none
  const block = (route, what, reason) => { page.blocked.push({ what: maskIds(what), reason }); return route.abort('blockedbyclient'); };

  const completion = async (route, request) => {
    let body;
    try { body = JSON.parse(request.postData()); } catch { return block(route, 'completion', 'unparseable body'); }
    if (request.method() !== 'POST') return block(route, `${request.method()} completion`, 'not a POST');
    const verdict = completionVerdict(body, allow, owned(run));
    if (!verdict.ok) return block(route, `completion model=${body?.model} tool_ids=${JSON.stringify(body?.tool_ids ?? [])}`, verdict.reason);
    // A creation gets a marker of its own, registered before the request is
    // sent, so its chat can be found even if nothing comes back.
    const marker = verdict.creates ? newMarker() : pageMarker;
    run.markers.add(marker);
    body.chat_variables = { ...body.chat_variables, bayleaf_probe: marker };
    page.requestShapes.push({ model: body.model, chat_id: body.chat_id ? maskIds(String(body.chat_id).split(':')[0]) : null,
      tool_ids: body.tool_ids, stream: body.stream });
    if (verdict.creates) run.pending++;
    let known = false;
    try {
      const response = await route.fetch({ postData: JSON.stringify(body) });
      const data = await response.json().catch(() => null);
      if (isUuid(data?.chat_id)) {
        if (!run.chats.has(data.chat_id)) run.chats.set(data.chat_id, marker);
        if (!page.chatIds.includes(data.chat_id)) page.chatIds.push(data.chat_id);
        known = true;
      }
      await route.fulfill({ response });
    } catch (error) {
      await route.abort('failed').catch(() => {});
    } finally {
      if (verdict.creates) {
        run.pending--;
        // No id came back: the chat may or may not exist, now or shortly. The
        // slot stays taken until a sweep finds the marker or the run halts.
        if (!known) run.uncertain.add(marker);
      }
    }
  };

  const chatOrFolder = async (route, request, url) => {
    let body = null;
    try { body = JSON.parse(request.postData() ?? 'null'); } catch { /* not JSON */ }
    const method = request.method();
    const what = `${method} ${normalizePath(url.pathname)}`;
    let verdict = mutationVerdict({ method, pathname: url.pathname, body }, owned(run));
    if (!verdict.ok) {
      // The interface can act on a new chat before its creation reply has been
      // read here. Adopt the id only on proof: this account, this run's marker.
      const id = normalizePath(url.pathname).split('/')[4];
      if (isUuid(id) && !run.chats.has(id)) {
        const record = await api(`/api/v1/chats/${id}`);
        if (classifyResidue(record, session, run.markers) === 'ours') {
          run.chats.set(id, record.data.variables.bayleaf_probe);
          run.uncertain.delete(record.data.variables.bayleaf_probe);
          if (!page.chatIds.includes(id)) page.chatIds.push(id);
          verdict = mutationVerdict({ method, pathname: url.pathname, body }, owned(run));
        }
      }
    }
    if (!verdict.ok) return block(route, what, verdict.reason);
    if (verdict.deletesFolder) {
      const deletable = await folderDeletable(verdict.folderId, { api, session, run });
      if (!deletable.ok) return block(route, what, deletable.reason);
    }
    if (verdict.createsFolder) {
      const response = await route.fetch();
      const data = await response.json().catch(() => null);
      if (isUuid(data?.id) && data.name === run.folderName) run.folders.set(data.id, data.name);
      return route.fulfill({ response });
    }
    if (verdict.deletesFolder) {
      // Forget the folder once the service confirms it is gone.
      const response = await route.fetch();
      if (response.status() === 200) run.folders.delete(verdict.folderId);
      return route.fulfill({ response });
    }
    return route.continue();
  };

  await page.route(url => url.origin === origin, async route => {
    const request = route.request();
    const url = new URL(request.url());
    const kind = routeKind(request.url(), origin);
    if (kind === 'completion') return completion(route, request);
    if (kind === 'chat-or-folder') return chatOrFolder(route, request, url);
    if (kind === 'inference') {
      if (['GET', 'HEAD', 'OPTIONS'].includes(request.method())) return route.continue();
      return block(route, `${request.method()} ${normalizePath(url.pathname)}`, 'an inference route the harness does not use');
    }
    return route.continue();
  });
  return page;
}

// Delete one chat this run created: owner and exact marker first, absence after.
export async function deleteChat(id, { api, session, run }) {
  const marker = run.chats.get(id);
  assert.ok(marker, 'refusing to delete a chat this run did not create');
  const record = await api(`/api/v1/chats/${id}`);
  if (record.status === 401 || record.status === 404) { run.chats.delete(id); return 'already_absent'; }
  assert.equal(record.status, 200);
  assert.equal(record.data.user_id, session.userId);
  assert.equal(record.data.variables?.bayleaf_probe, marker, 'refusing to delete a chat without this run\'s marker');
  const removed = await api(`/api/v1/chats/${id}`, { method: 'DELETE' });
  assert.equal(removed.status, 200);
  assert.ok([401, 404].includes((await api(`/api/v1/chats/${id}`)).status), 'chat still readable after deletion');
  run.chats.delete(id);
  return 'deleted_by_api';
}

// A chat can be saved although its creation reply never arrived. Find such
// chats by this run's exact markers. Bounded: the account holds at most five
// chats before the production probe stops, so more than that is not scanned.
export async function recoverByMarker({ api, session, run }) {
  const listing = requireList(await api(listPath), 'chats');
  assert.ok(listing.length <= 5, 'more chats than this harness will scan; stopping');
  const adopted = [];
  for (const row of listing) {
    if (!isUuid(row.id)) continue;
    if (run.chats.has(row.id)) { run.uncertain.delete(run.chats.get(row.id)); continue; }
    const record = await api(`/api/v1/chats/${row.id}`);
    if (classifyResidue(record, session, run.markers) === 'ours') {
      run.chats.set(row.id, record.data.variables.bayleaf_probe);
      run.uncertain.delete(record.data.variables.bayleaf_probe);
      adopted.push(row.id.slice(0, 8));
    }
  }
  return adopted;
}

// Delete the folder this run created, never by name alone and never with
// anything in it, or under it, that is not proven this run's.
export async function deleteFolder(id, ctx) {
  const { api, session, run } = ctx;
  const name = run.folders.get(id);
  assert.ok(name, 'refusing to delete a folder this run did not create');
  const folders = requireList(await api(foldersPath), 'folders');
  const folder = folders.find(item => item.id === id);
  if (!folder) { run.folders.delete(id); return 'already_absent'; }
  assert.equal(folder.name, name, 'folder name changed; refusing to delete');
  assert.equal(folder.user_id, session.userId);
  const deletable = await folderDeletable(id, ctx);
  assert.ok(deletable.ok, deletable.reason);
  const removed = await api(`${foldersPath}${id}`, { method: 'DELETE' });
  assert.equal(removed.status, 200);
  assert.ok(!requireList(await api(foldersPath), 'folders').some(item => item.id === id), 'folder still listed after deletion');
  run.folders.delete(id);
  return 'deleted_by_api';
}

// Close every open context. A context that will not close may still be
// sending: the run halts and the context is kept so the final cleanup can try
// again, instead of being forgotten.
export async function closeContexts(run) {
  for (const context of [...run.contexts]) {
    try {
      await context.close();
      run.contexts.delete(context);
    } catch (error) {
      run.halted = `a browser context could not be closed: ${String(error.message).slice(0, 120)}`;
    }
  }
  return run.contexts.size === 0;
}

// Remove this run's residue and say what else is in the account. Order
// matters: chats are deleted one by one, each proven by owner and marker,
// before the folder, so a folder deletion never cascades onto an unchecked
// chat. Throws only on an unreadable account; the caller halts on anything
// but a clean verdict.
export async function sweep(ctx, { settleMs = 15000, graceMs = 6000 } = {}) {
  const { api, session, run } = ctx;
  assert.ok(run.baselineOk, 'no cleanup without a verified empty baseline');
  // Creations still in flight must resolve one way or the other first.
  for (const deadline = Date.now() + settleMs; run.pending > 0 && Date.now() < deadline;) await sleep(100);
  assert.equal(run.pending, 0, 'creation requests are still in flight; the account cannot be reconciled');
  const results = {};
  let adopted = await recoverByMarker(ctx);
  if (run.uncertain.size) {
    // A save can land after its request failed. Give it one bounded chance.
    await sleep(graceMs);
    adopted = adopted.concat(await recoverByMarker(ctx));
  }
  if (adopted.length) results.recovered_by_marker = adopted;
  for (const id of [...run.chats.keys()]) results[id.slice(0, 8)] = await deleteChat(id, ctx).catch(error => `FAILED ${error.message}`);
  for (const id of [...run.folders.keys()]) results[`folder ${run.folders.get(id)}`] = await deleteFolder(id, ctx).catch(error => `FAILED ${error.message}`);
  const residue = { ours: 0, productionProbe: 0, unknown: 0 };
  for (const row of requireList(await api(listPath), 'chats')) {
    const kind = classifyResidue(await api(`/api/v1/chats/${row.id}`), session, run.markers);
    if (kind === 'ours') residue.ours++; else if (kind === 'production-probe') residue.productionProbe++; else residue.unknown++;
  }
  const foldersRemaining = requireList(await api(foldersPath), 'folders').length;
  const failed = Object.values(results).some(value => String(value).startsWith('FAILED'));
  // An in-flight production probe chat is not this run's residue and is left
  // alone. A creation whose outcome is still unknown is not clean: its chat
  // could appear after this sweep, so the run must stop.
  const clean = !failed && residue.ours === 0 && residue.unknown === 0 && foldersRemaining === 0 &&
    run.chats.size === 0 && run.folders.size === 0 && run.uncertain.size === 0;
  return { results, chatsRemaining: residue.ours + residue.unknown, productionProbeChats: residue.productionProbe, foldersRemaining,
    creationsOfUnknownOutcome: run.uncertain.size, clean };
}
