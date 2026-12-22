// D18/D21: drive the real run tool and 9P port, controlling worker failure
// and storage completion independently. No QuickJS, network or page needed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Type } from 'typebox';
import { InMemoryFs } from 'just-bash';
import { Namespace } from '../src/ns/namespace.ts';
import { Client, NinepFs } from '../src/ns/9p.ts';
import { runTool } from '../src/run.ts';

async function start({ oneAtATime, store = new InMemoryFs() } = {}) {
  const ns = new Namespace().mount(store, '/work');
  const ac = new AbortController(), port = Promise.withResolvers();
  let changes = 0, task, client;
  const send = (type) => worker.onmessage({ data: { type } });
  const worker = {
    postMessage(m) { port.resolve(m.ns); },
    terminate() { client?.close(); },
  };
  const tool = runTool({
    Type, CWD: '/work', abs: p => p, fsFor: () => ns, oneAtATime,
    makeWorker: () => worker,
    vfs: {
      tasks: { add(t) { task = t; return { id: 7, note() {}, end() {} }; } },
      changed() { changes++; },
    },
  });
  const result = tool.execute({ code: 'test' }, { signal: ac.signal });
  send('ready');
  client = await new Client(await port.promise).connect();
  send('loaded');
  send('ran');
  return {
    fs: new NinepFs(client), result, changes: () => changes, kill: task.kill,
    stop: () => ac.abort(), crash: () => worker.onerror({ message: 'crash' }),
  };
}

for (const failure of ['crash', 'deadline']) {
  test(`write-back ${failure} reports committed files once and excludes scratch`, async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const run = await start();
    await run.fs.writeFile('/tmp/temp', 'discard');
    await run.fs.writeFile('/work/a', 'a');
    await run.fs.rm('/work/a');
    if (failure === 'deadline') t.mock.timers.tick(30000);
    else run.crash();
    await assert.rejects(run.result, e => {
      assert.match(e.message, failure === 'deadline' ? /writing changes back took over/ : /worker: crash/);
      assert.match(e.message, /2 change.*wrote \/work\/a, deleted \/work\/a/);
      assert.doesNotMatch(e.message, /temp|pending|discarded/);
      return true;
    });
    assert.equal(run.changes(), 1);
  });
}

for (const mode of ['stop', 'kill', 'stalled', 'rejected']) {
  test(`${mode} during a storage write`, { timeout: 2000 }, async () => {
    const entered = Promise.withResolvers(), release = Promise.withResolvers();
    const store = new InMemoryFs(), write = store.writeFile.bind(store);
    store.writeFile = async (...args) => {
      entered.resolve();
      await release.promise;
      return write(...args);
    };
    const run = await start({ store });
    const interrupted = assert.rejects(run.fs.writeFile('/work/a', 'a'), /EPIPE|EINTR/);
    await entered.promise;
    if (mode === 'kill') run.kill();
    else run.stop();
    if (mode === 'rejected') release.reject(new Error('storage refused'));
    else if (mode !== 'stalled') setImmediate(release.resolve);
    await assert.rejects(run.result, e => {
      assert.match(e.message, mode === 'kill' ? /^Killed/ : /^Stopped/);
      if (mode === 'stalled') assert.match(e.message, /pending.*write \/work\/a/);
      else if (mode === 'rejected') assert.equal(e.message, 'Stopped.');
      else assert.match(e.message, /already been written: wrote \/work\/a/);
      return true;
    });
    await interrupted;
    if (mode === 'stalled') {
      assert.equal(run.changes(), 0);
      release.resolve();
      await new Promise(resolve => setImmediate(resolve));
    }
    assert.equal(run.changes(), mode === 'rejected' ? 0 : 1);
  });
}

test('Stop skips a clunk still waiting for its path', async () => {
  const queued = Promise.withResolvers(), release = Promise.withResolvers();
  const store = new InMemoryFs();
  const run = await start({ store, oneAtATime: async (_, fn) => {
    queued.resolve();
    await release.promise;
    return fn();
  } });
  const interrupted = assert.rejects(run.fs.writeFile('/work/a', 'a'), /EPIPE|EINTR/);
  await queued.promise;
  run.stop();
  await assert.rejects(run.result, /^Error: Stopped\.$/);
  release.resolve();
  await interrupted;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(await store.exists('/a'), false);
  assert.equal(run.changes(), 0);
});
