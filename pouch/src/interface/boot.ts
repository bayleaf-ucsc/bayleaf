// File watches and boot: opening the agent and the first render.

import * as store from '../store.ts';
import { normalize } from '../vfs.ts';
import { CWD, createTools, defaultSubagentNs, systemPrompt } from '../tools.ts';
import { Type, openAgent } from '../agent.ts';
import { $ } from '../dom.ts';
import { arm } from '../motion.ts';
import { MAIN, asRef, refOf } from '../graph.ts';
import { convKey, interruptedKey, sameId, subagentsKey, watchesKey } from '../sessions.ts';
import { MAX_WAKES, baseOf, createWatches, isGlob, watchTool } from '../ns/watch.ts';
import { parseSpecs } from '../ns/namespace.ts';
import { why } from '../ns/control.ts';
import { LOCAL, localWorker } from '../local/host.ts';
import { requestsLeft } from '../usage.ts';
import type { App } from './app.ts';
import type { ConversationId } from '@earendil-works/pi-durable';
import type { SessionId } from '../agent-types.ts';
import type { StoredWatch, Watch, Watches } from '../ns/watch.ts';
import type { TrayRow } from '../composer.ts';

// The page's tools (createTools) with the watch tool; closeView drops a finished subagent's view.
export type ToolList = (ReturnType<typeof createTools>[number] | ReturnType<typeof watchTool>)[] & Pick<ReturnType<typeof createTools>, 'closeView'>;

export interface BootRegion {
  readonly agentError: string | null;
  // Kept for Run script, which uses the run tool without the model.
  readonly toolList: ToolList | never[];
  watches: Watches;
  watchRows(sid: SessionId): TrayRow[];
}

// A thrown value's message (a library may throw a non-Error).
const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));
const isConversation = (x: unknown): x is ConversationId => typeof x === 'number';

export function createBootRegion(app: App): BootRegion {
  // ── File watches (JOURNEYS G13-G17, src/ns/watch.ts) ────────────────
  // Each watch belongs to a session and an owner in it (main s1 or a
  // subagent). Events reach the owner through the same paths as messages
  // (agent.subagents.notify); the tray shows every watch with Stop watching.
  let agentReady!: (value?: unknown) => void;
  const agentStarted = new Promise((r) => { agentReady = r; });
  const refOfChild = (sid: SessionId, id: unknown) => { const l = app.subagents.kids.get(String(sid)) ?? [], c = l.find((x) => x.id === id); return c ? { ref: refOf(l, c), name: c.name, c } : null; };
  // watch.ts keys sessions by their text; legacy sessions are numeric conversation ids,
  // so the agent gets back the id itself (String(5) would miss conversation 5).
  const sessionOfKey = async (key: string): Promise<SessionId> => (await app.sessionList.sessions.find(key))?.id ?? key;
  const watches = app.state.vfs.watches = createWatches({
    fs: app.state.vfs.fs,
    load: (sid) => store.getSetting<StoredWatch[]>(watchesKey(sid)),
    save: (sid, l) => store.setSetting(watchesKey(sid), l.length ? l : undefined),
    sessions: async () => (await app.sessionList.sessions.all()).map((x) => String(x.id)),
    // A subagent watches only inside its own mounts; main sees the whole tree.
    scopeOf: (sid, owner) => {
      if (asRef(owner) === MAIN) return null;
      const l = app.subagents.kids.get(String(sid)) ?? [], c = l.find((x) => refOf(l, x) === asRef(owner));
      return parseSpecs(c?.ns?.length ? c.ns : defaultSubagentNs(app.state.vfs)).map((x) => x.path);
    },
    followUpHeld: (sid) => { const q = app.queues.followUps.get(String(sid)); return !!q && !q.paused; },
    userSending: (sid) => app.queues.submitting.has(String(sid)),
    busy: async (sid, owner) => (await app.state.agent?.subagents?.busyOf(await sessionOfKey(sid), owner)) ?? false,
    deliver: async (sid, owner, { paths = [], ...ev }) => {
      for (const p of paths) arm('pulse:' + p);
      if (paths.length) app.tree.renderTree();
      const sa = app.state.agent?.subagents;
      if (!sa) throw new Error('The agent is not available, so the watch event was not delivered.');
      return sa.notify(await sessionOfKey(sid), owner, ev);
    },
    ready: agentStarted,
    onChange: () => app.state.composer?.renderTray(),
  });
  async function watchCaller(caller: unknown) {
    // watch.ts hands over the tool's caller untyped; a conversation id is a number.
    const w: { sid?: SessionId | null; child?: ConversationId | null } = (isConversation(caller) && app.state.agent?.who(caller)) || {};
    const sid = String(w.sid ?? caller);
    if (w.child != null) {
      const r = refOfChild(sid, w.child);
      if (!r) throw new Error('This subagent is not registered yet; try again.');
      return { sid, owner: r.ref, ownerName: r.name };
    }
    return { sid, owner: MAIN, ownerName: 'main' };
  }
  const watchByText = (w: Watch) => (w.by === 'user' ? 'by you' : w.by === 'agent' ? 'by agents' : 'by anyone');
  const shortPath = (p: string) => (p.startsWith('/work/') ? p.slice(6) : p);
  function watchRows(sid: SessionId) {
    const rows: TrayRow[] = [];
    for (const w of watches.list(String(sid))) {
      const what = w.paths.map(shortPath).join(', ');
      const origin = `${w.id} · changes ${watchByText(w)}${w.owner !== MAIN ? ` · for ${w.ownerName} (${w.owner})` : ''} · /task/watch/${w.id}`;
      const title = `${w.note ? w.note + '\n' : ''}${w.paths.join('\n')}\n${w.once ? 'Removed after its first event.' : `Wakes the agent at most ${MAX_WAKES} times between your messages.`}`;
      const stop = () => app.namespaces.ctl(`/task/watch/${w.id}/ctl`, 'stop').then(() => app.queues.announce(`Stopped watching ${what}.`), (e) => app.state.status(why(e), 'bad'));
      if (w.held.length) {
        const files = [...new Set(w.held.map((h) => shortPath(h.path)))];
        rows.push({ key: 'watch:' + w.id, kind: 'watch', text: `${w.held.length} change${w.held.length === 1 ? '' : 's'} to ${files.join(', ')}, not delivered`, title, origin,
          actions: [{ label: 'Deliver', act: 'deliver', ariaLabel: `Deliver ${w.held.length} held changes to the agent`, run: () => app.namespaces.ctl(`/task/watch/${w.id}/ctl`, 'deliver').catch((e) => app.state.status(why(e), 'bad')) }],
          stopLabel: 'Stop watching', stopAria: `Stop watching ${what}`, stop });
      } else if (w.once && w.paths.some(isGlob)) {
        rows.push({ key: 'watch:' + w.id, kind: 'watch', text: `Waiting for files in ${w.paths.map((p) => shortPath(baseOf(p))).join(', ')}${w.note ? ': ' + w.note : ''}`, title, origin, since: w.created,
          stopLabel: 'Cancel', stopAria: `Cancel waiting for files in ${what}`, stop });
      } else {
        rows.push({ key: 'watch:' + w.id, kind: 'watch', text: `Watching ${what}${w.note ? ': ' + w.note : ''}`, title, origin,
          stopLabel: 'Stop watching', stopAria: `Stop watching ${what}`, stop });
      }
    }
    return rows;
  }

  // ── Boot ────────────────────────────────────────────────────────────
  // Files first, so the workspace is usable even if the network or the agent is not.
  let agentError: string | null = null;
  let toolList: ToolList | never[] = []; // kept for Run script, which uses the run tool without the model
  // The watch tool joins the page's tools (BayLeaf Sealed, main and subagents;
  // the transformersjs profile keeps its four qualified tools).
  const withWatch = (list: ToolList) => { list.push(watchTool({ Type, watches, callerOf: watchCaller })); return list; };
  (async () => {
    app.state.usage.subscribe(async (st) => { await app.state.ledger.observe(requestsLeft(st)); app.state.meter(); if (app.state.layout.current() === 'usage') app.meters.renderUsagePanel(); if (!app.auth.key && app.connection.verified && /^Not signed in/.test($('status').textContent)) app.state.status(app.auth.campusLine(st)); });
    if (location.hash === '#erased') { history.replaceState(null, '', location.pathname + location.search); $('erased').hidden = false; }
    navigator.storage?.persist?.().catch(() => {});
    // This build's shared lock, for the page's lifetime: another tab's sweep waits while it is open.
    app.install.shellCopy.pinned().catch(() => null).then((hash) => app.sessionList.build.hold(hash));
    // Not awaited: the offline copy must never hold up files or the agent.
    app.install.shellCopy.start().then<unknown>(() => app.install.shellCopy.supported && app.install.shellCopy.enabled() && navigator.onLine && app.install.checkUpdate(false))
      .catch((e: Error) => app.install.renderCopy('Offline copy: ' + e.message, 'bad'));
    try { await app.state.vfs.init(); } catch (e) { app.state.status('Storage problem: ' + messageOf(e), 'bad'); }
    app.tree.offerDefaults();
    app.tree.renderTree();
    try {
      $('welcome').hidden = !!(await store.getSetting('welcomed'));
      await app.auth.restoreKey();
      await app.providers.restoreLocalhost();
    } catch (e) {
      // /work is already mounted. Keep it available for editing and export,
      // without starting a session that cannot save its transcript.
      $('welcome').hidden = true;
      agentError = 'Pouch cannot read browser storage. You can still use Files and download /work. Allow site storage and reload after saving your work.';
      app.state.status(agentError + ' ' + messageOf(e), 'bad');
      app.transcript.renderLog();
      agentReady();
      return;
    }
    app.auth.renderAuth();
    app.state.usage.refresh();
    await app.providers.checkLocalSupport();
    await app.connection.loadModels();
    app.addons.render();
    // Model parts kept by builds before add-ons (the pouch-local-models cache) are
    // discarded, not migrated: Pouch has no users to carry over (LANGUAGE.md, 2026-11-01).
    // Parts and files no entry of this build names (src/addons.ts sweep), once boot is done.
    setTimeout(() => app.sessionList.addons.sweep({ auto: true }).then((r) => { if (r.bytes) app.addons.render(); }, () => {}), 4000);
    if (await globalThis.caches?.delete('pouch-local-models').catch(() => false)) app.addons.notice('Removed model files kept by an older build of Pouch; Install LFM3 again here.');
    try {
      app.state.agent = await openAgent({
        local: LOCAL && app.providers.localOk.ok ? { info: LOCAL, worker: localWorker, onHint: app.providers.showHint } : undefined,
        localhost: { config: app.providers.lhAgentConfig(), onWait: app.providers.localhostWait },
        tools: (toolList = withWatch(createTools(app.state.vfs, Type, {}, {
          // A subagent's writes carry its name for file watches.
          sourceOf: (caller) => { const w = caller == null ? null : app.state.agent?.who(caller); const r = w?.child != null && refOfChild(w.sid, w.child); return r ? `subagent ${r.name} (${r.ref})` : 'subagent'; },
          // A subagent's change is its own run; the main agent's joins the turn.
          // A subagent's namespace: what its spawn declared, or the default view.
          namespaceFor: (caller) => { const w = caller == null ? null : app.state.agent?.who(caller); return w?.child != null ? (w.ns?.length ? w.ns : defaultSubagentNs(app.state.vfs)) : null; },
          // Main's tools see its own session's control files at /session (src/ns/control.ts).
          sessionOf: (caller) => (caller == null ? null : app.state.agent?.who(caller)?.sid ?? null),
          mainView: (caller, base) => { const w = caller == null ? null : app.state.agent?.who(caller); return w && w.child == null && w.sid != null ? app.namespaces.mainNamespace(w.sid, base) : base; },
          // Every change an agent makes, for /session/<sid>/changes (subagents marked by their ref).
          onChange: (caller, op, path) => { const w = app.state.agent?.who(caller); if (w?.sid != null) app.namespaces.changes.note(w.sid, op, path, w.child != null ? refOfChild(w.sid, w.child)?.ref ?? 'subagent' : MAIN); },
          ...app.sessionList.egressHooks,
          addons: app.sessionList.addons, addonsWho: app.sessionList.addonsWho, pdf: app.sessionList.pdfService, media: app.sessionList.mediaService, duckdb: app.sessionList.duckdbService, transcribe: app.sessionList.asrService,
          show: app.editing.show,
        }))),
        systemPrompt: () => systemPrompt(app.state.vfs),
        getClient: async () => app.connection.sealed(),
        onRequest: app.queues.countRequest,
        models: app.connection.models,
        pointer: { get: (id) => store.getSetting(convKey(id)), set: async (id, c) => { await store.setSetting(convKey(id), c); } },
        onInterrupted: async (sids) => {
          for (const sid of sids) if (sid != null) await store.setSetting(interruptedKey(sid), true);
          app.transcript.markInterrupted(sids);
        },
        subagents: {
          reg: { get: (sid) => store.getSetting(subagentsKey(sid)), set: async (sid, l) => { await store.setSetting(subagentsKey(sid), l); } },
          onChange: app.subagents.onKids,
          onCap: (sid, e) => { const list = app.commands.capEvents.get(String(sid)) ?? []; list.push(e); app.commands.capEvents.set(String(sid), list.slice(-3)); if (sameId(sid, app.sessionList.sessions.current?.id)) app.state.composer?.renderTray(); },
          onBlocked: (sid) => { if (sameId(sid, app.sessionList.sessions.current?.id)) { app.state.composer?.renderTray(); app.queues.updateSend(); } },
          onReport: (sid, sub) => app.subagents.drive(sid, () => sub.wait()),
          // The user's follow-up goes before agent wakes (D25).
          followUpHeld: (sid) => { const q = app.queues.followUps.get(String(sid)); return (!!q && !q.paused) || app.queues.submitting.has(String(sid)); },
          onSettle: async (sid, c) => { if ('closeView' in toolList) toolList.closeView(c.id); app.state.usage.refresh(); },
          lowAllowance: app.subagents.lowAllowance,
          // A one-shot's attached files, read in main's namespace (paths relative to /work).
          readFile: async (f) => {
            const path = normalize(f.startsWith('/') ? f : CWD + '/' + f);
            const text = await app.state.vfs.fs.readFile(path).catch((e: { code?: string; message: string }) => { throw new Error(`files: ${path} could not be read (${/ENOENT/.test(e.code ?? e.message) ? 'it does not exist' : e.message}).`); });
            return { path, text };
          },
          watchLines: (sid, ref) => { const l = watches.list(String(sid)).filter((w) => ref === MAIN || w.owner === ref); return l.length ? 'Watches: ' + l.map((w) => `${w.id} ${w.paths.join(', ')}${w.note ? ` (${w.note})` : ''}`).join('; ') : ''; },
        },
      });
    } catch (e) {
      agentError = 'The agent could not start: ' + messageOf(e);
      app.state.status(agentError, 'bad');
    }
    if (!(await app.sessionList.sessions.boot())) app.transcript.renderLog();
    // Sessions whose subagents were running when the page went away: open them
    // so pi-durable resumes their runs and the reports still arrive.
    if (app.state.agent?.subagents) {
      const ids: SessionId[] = [];
      for (const s of await app.sessionList.sessions.all()) if ((await app.subagents.loadKids(s.id)).some((c) => c.status === 'running' || (c.sub && !c.foreground && c.reported !== c.sub))) ids.push(s.id);
      if (ids.length) { app.sessionList.sessions.render(); app.state.agent.open(ids); }
    }
    // Watches come back after a reload; files changed meanwhile fire once.
    agentReady();
    watches.boot().catch((e) => console.warn('Pouch watches:', e));
    await app.connection.connect();
  })().catch((error) => {
    // Storage can also fail later, e.g. while restoring the session list.
    agentError = 'Pouch could not finish starting. Download your work before reloading. ' + messageOf(error);
    agentReady();
    app.state.status(agentError, 'bad');
    if (!app.state.agent) app.transcript.renderLog();
  });

  return {
    get agentError() { return agentError; },
    get toolList() { return toolList; },
    watches,
    watchRows,
  };
}
