// Boot with each side panel remembered: the layout restores it while the
// Interface's regions are still being created (src/main.ts), so a region that
// reads another too early crashes the page here (#142).
//
//   node build.mjs && node test/boot-browser.mjs
//
// Serves dist/ locally; api.bayleaf.dev and every other host get 503, so no
// Sealed request is made.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || '/Users/adam/Desktop/openchamber-maxwell/node_modules/playwright/index.mjs');
setTimeout(() => { console.error('FAIL: over 2 minutes'); process.exit(2); }, 120_000).unref();

const dist = resolve(process.env.POUCH_OUT || join(import.meta.dirname, '..', 'dist'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const server = createServer((req, res) => {
  const path = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname.replace(/^\/$/, '/pouch.html')));
  if (!path.startsWith(dist) || !existsSync(path)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }); res.end(readFileSync(path));
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch();
let passed = 0;
try {
  {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    await ctx.route((url) => !url.href.startsWith(base), (r) => r.abort());
    await ctx.addInitScript(() => {
      indexedDB.open = () => { throw new DOMException('Storage disabled', 'SecurityError'); };
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base);
    await page.locator('#log').getByText(/Allow site storage/).waitFor({ timeout: 5000 });
    await page.locator('#tree .row[data-path="/work"]').waitFor();
    assert.deepEqual(errors, []);
    console.log('ok blocked IndexedDB: files accessible and recovery explained');
    await ctx.close();
  }
  for (const panel of ['files', 'usage', 'trust', 'settings', 'terminal']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
    await ctx.route((url) => !url.href.startsWith(base), (r) => r.fulfill({ status: 503, body: 'offline in test' }));
    await ctx.route('https://api.bayleaf.dev/campus-pass', route => route.fulfill({
      json: { campus_network: false, quota: null },
      headers: { 'Access-Control-Allow-Origin': '*' },
    }));
    await ctx.addInitScript((p) => localStorage.setItem('pouch.layout', JSON.stringify({ panel: p })), panel);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base);
    await page.waitForFunction(() => document.querySelector('#tree .row[data-path]'), null, { timeout: 15_000 });
    await page.waitForTimeout(300); // the deferred panel renders run
    assert.deepEqual(errors, [], `page errors with ${panel} remembered`);
    assert.equal(await page.locator(`#rail button[data-panel="${panel}"]`).getAttribute('aria-pressed'), 'true', `${panel} panel restored`);
    if (panel === 'usage') {
      // pouch:A3: learn why Sealed needs a key here and find the way in.
      await page.getByText(/not on the UCSC network.*Campus Pass.*sign in/i).waitFor({ state: 'visible' });
      assert.ok(await page.getByRole('button', { name: /sign in/i }).first().isVisible());
    }
    passed++; console.log('ok', panel, 'remembered: boots without errors');
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
console.log(`PASS ${passed} remembered panels boot cleanly`);
