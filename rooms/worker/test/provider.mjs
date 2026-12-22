// node test/provider.mjs: real Yjs edits, no network or browser.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as Y from "yjs";
import { BayLeafRoomProvider } from "../client/y-bayleaf.js";

class OfflineProvider extends BayLeafRoomProvider {
  connect() {}
}

function fixture(t, crypto) {
  const doc = new Y.Doc(), peer = new Y.Doc(), frames = [];
  const p = new OfflineProvider(Y, doc, { room: "test", key: "test", storage: null });
  p.ws = { readyState: 1, send: s => frames.push(JSON.parse(s)), close() {} };
  p.setStatus("connected");
  const original = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  Object.defineProperty(globalThis, "crypto", { configurable: true, value: crypto });
  t.after(() => {
    Object.defineProperty(globalThis, "crypto", original);
    clearTimeout(p.timer);
    p.destroy();
    doc.destroy();
    peer.destroy();
  });
  return { p, text: doc.getText(), peer, frames };
}

for (const mode of ["missing", "throws"]) {
  test(`randomUUID ${mode}: dependent edits survive batching and lost acks`, t => {
    let calls = 0;
    const crypto = {
      getRandomValues(bytes) {
        assert.equal(this, crypto);
        assert.equal(bytes.length, 16);
        return bytes.fill(++calls);
      },
    };
    if (mode === "throws") crypto.randomUUID = () => { throw Error(); };
    const { p, text, peer, frames } = fixture(t, crypto);
    text.insert(0, "a");
    text.insert(1, "b");
    text.insert(2, "c");
    p.flush();
    assert.equal(frames.length, 2);
    assert.equal(p.pending, 2);
    p.resend();
    assert.equal(calls, 2);
    assert.deepEqual(frames.slice(2), frames.slice(0, 2));
    for (const [i, f] of frames.slice(2).entries()) {
      assert.equal(f.idem, `0${i + 1}`.repeat(16));
      Y.applyUpdate(peer, Buffer.from(f.data, "base64"));
      p.frame({ type: "ack", idem: f.idem });
    }
    assert.equal(peer.getText().toString(), "abc");
    assert.equal(p.pending, 0);
    assert.equal(p.status, "connected");
  });
}

for (const [mode, crypto] of [
  ["no crypto", undefined],
  ["random source throws", { getRandomValues() { throw Error(); } }],
  ["pending key collision", { randomUUID: () => "same" }],
]) {
  test(`${mode}: report divergence, stop appending, keep receiving`, t => {
    const { p, text, peer, frames } = fixture(t, crypto);
    const events = [];
    p.on("status", e => events.push(e)).on("diverged", e => events.push(e));
    text.insert(0, "a");
    text.insert(1, "b");
    p.flush();
    p.frame({ type: "mode", mode: "open" });
    text.insert(2, "c");
    p.flush();
    assert.deepEqual(events, [{ status: "diverged" }, { error: "idem_unavailable" }]);
    assert.equal(p.status, "diverged");
    assert.equal(p.pending, 0);
    assert.equal(frames.length, crypto?.randomUUID ? 1 : 0);
    peer.getMap("flags").set("remote", true);
    p.frame({ type: "entry", entry: { seq: 1, data: Buffer.from(Y.encodeStateAsUpdate(peer)).toString("base64") } });
    assert.equal(p.ydoc.getMap("flags").get("remote"), true);
  });
}
