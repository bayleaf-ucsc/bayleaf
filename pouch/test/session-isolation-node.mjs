// Offline: exercise the Interface hooks and control driver with two live sessions.
import assert from 'node:assert/strict';
import { createSessionListRegion } from '../src/interface/session-list.ts';
import { createHarnessRegion } from '../src/interface/harness.ts';

const noop = () => {};
const picker = { value: 'pending-sealed' };
globalThis.addEventListener = noop;
globalThis.document = {
  addEventListener: noop,
  getElementById: (id) => id === 'model' ? picker : { addEventListener: noop },
};
const a = { id: 7, model: 'localhost:private' }, b = { id: 'b', model: 'saved-sealed' };
const owners = new Map([
  ['mainA', { sid: a.id, child: null }], ['mainB', { sid: b.id, child: null }],
  ['childA', { sid: a.id, child: 'childA' }],
]);
let driver;
const followUps = new Map();
const app = {
  state: { vfs: {}, agent: { who: (id) => owners.get(id) ?? { sid: null }, abort: async () => {} } },
  tree: {}, providers: {},
  subagents: { kids: new Map([['7', [{ id: 'childA', name: 'reader' }]]]) },
  transcript: { view: { items: [{ type: 'tool', name: 'bash', status: 'running', id: 'visible' }] }, scheduleRender: noop },
  namespaces: { control: { drive: (d) => { driver = d; } } },
  queues: {
    busy: () => true, submitting: new Set(), stopping: new Set(), followUps,
    noFiles: () => ({ files: [], images: [] }), updateSend: noop, announce: noop, pump: noop,
    holdFollowUp: async (key, prepare) => followUps.set(key, await prepare()),
  },
};
const list = app.sessionList = createSessionListRegion(app);
let current = b;
Object.defineProperty(list.sessions, 'current', { get: () => current });
list.sessions.running.add('7');
list.sessions.find = async (id) => [a, b].find((s) => String(s.id) === String(id));
const { approveEgress, onEgress } = list.egressHooks;
// Only B granted this service. Leave A waiting while B finishes and clears activeRun.
const seen = [], gate = Promise.withResolvers();
list.egress.approve = async (_, sid, name) => {
  seen.push([sid, name]);
  if (sid === a.id) await gate.promise;
  return sid === b.id;
};
list.activeRun = b.id;
const request = { command: 'bayleaf web search', audiences: ['web'] };
const pending = approveEgress(request, 'mainA');
list.activeRun = '7';
assert.equal(await approveEgress(request, 'mainB'), true);
list.activeRun = null;
const child = approveEgress(request, 'childA');
gate.resolve();
assert.equal(await pending, false);
assert.equal(await child, false);
assert.equal(await approveEgress(request, 'unknown'), false);
assert.equal(await approveEgress(request, undefined), false);
assert.deepEqual(seen, [[7, undefined], ['b', undefined], [7, 'reader'], [null, undefined], [null, undefined]]);
for (const id of ['mainA', 'childA', 'unknown', undefined]) onEgress(request, id);
assert.equal(list.liveEgress.size, 0);
list.activeRun = '7';
onEgress(request, 'mainB');
assert.deepEqual(list.liveEgress.get('visible').commands, ['web search']);
console.log('ok concurrent approvals and live markers follow the caller');

const harness = createHarnessRegion(app);
const queue = (sid) => driver.send(sid, 'a1', 'followup', 'next');
await queue('7');
assert.equal(followUps.get('7').turnModel, a.model);
await queue(b.id);
assert.equal(followUps.get(b.id).turnModel, picker.value);
await assert.rejects(queue('missing'), /choose a model/);
assert.equal(followUps.has('missing'), false);
console.log('ok background follow-up uses saved model; foreground uses pending choice');

async function stop(first, late, switchTo) {
  const withdrawals = [first, late];
  app.queues.withdrawSteers = async () => {
    current = switchTo;
    picker.value = 'changed-during-stop';
    return withdrawals.shift();
  };
  await driver.stop('7', 'a1', { all: false });
  return followUps.get('7');
}
followUps.clear();
let q = await stop(['early'], ['late'], a);
assert.equal(q.turnModel, a.model);
assert.equal(q.text, 'early\n\nlate');
assert.equal(q.paused, true);
followUps.clear();
current = b;
q = await stop([], ['late'], b);
assert.equal(q.turnModel, a.model);
assert.equal(q.paused, false);
followUps.clear();
current = a;
picker.value = 'pending-local';
q = await stop(['foreground'], [], b);
assert.equal(q.turnModel, 'pending-local');
q = await stop(['background'], [], b);
assert.equal(q.turnModel, 'pending-local'); // the existing item's choice stays frozen
followUps.clear();
await harness.unplacedMain('7', 'missed the turn');
assert.equal(followUps.get('7').turnModel, a.model);
await harness.unplacedMain('missing', 'no model');
assert.equal(followUps.get('missing').paused, true);
console.log('ok Stop, late and unplaced steers retain the target model across switches');
