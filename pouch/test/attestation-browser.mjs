// Exercise the built page in fresh Chromium contexts. Offline by default.
// --live permits only unauthenticated GETs for V3 documents. No inference.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || '/Users/adam/Desktop/openchamber-maxwell/node_modules/playwright/index.mjs');
const html = readFileSync(join(process.env.POUCH_OUT || join(import.meta.dirname, '..', 'dist'), 'pouch.html'));
const live = process.argv.includes('--live');
const pageURL = 'https://pouch.bayleaf.dev/pouch.html';
const discovery = '/sealed/router-attestation';
const document = '/sealed/.well-known/tinfoil-attestation';
const browser = await chromium.launch();
try {
  for (const fallback of [false, true]) {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const seen = [], unexpected = [];
    await context.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url());
      const local = (json, status = 200) => route.fulfill({ json, status, headers: { 'Access-Control-Allow-Origin': '*' } });
      if (req.method() === 'GET' && !req.headers().authorization) {
        if (url.href === pageURL) return route.fulfill({ body: html, contentType: 'text/html' });
        if (url.origin === 'https://pouch.bayleaf.dev') return local({}, 404);
        if (url.origin === 'https://api.bayleaf.dev') {
          if (url.pathname === '/campus-pass') return local({ campus_network: false, quota: null });
          if (url.pathname === '/sealed/models') return local({ data: [] });
          if ([discovery, document].includes(url.pathname) && /^[a-f0-9]{64}$/.test(url.searchParams.get('nonce'))) {
            seen.push(url.pathname);
            if (fallback && url.pathname === discovery) return local({}, 503);
            return live ? route.continue() : local({ invalid: true });
          }
        }
      }
      unexpected.push(req.method() + ' ' + url.origin + url.pathname);
      return route.abort();
    });
    const page = await context.newPage();
    let errors = 0;
    page.on('pageerror', () => errors++);
    await page.goto(pageURL);
    await page.waitForSelector('#badge.ok, #badge.bad, #badge.offline', { state: 'attached', timeout: 90_000 });
    assert.deepEqual(unexpected, []);
    assert.equal(errors, 0);
    assert.equal(seen[0], discovery);
    assert.equal(seen.includes(document), fallback || !live, 'unexpected fallback or missing fallback verification');
    assert.equal(await page.locator('#badge.ok').count(), Number(live), 'unexpected verification result');
    if (live) assert.match(await page.locator('#facts').textContent(), /Step: policypassed/);
    console.log('ok', fallback ? 'forced fallback' : 'router discovery', live ? 'verified' : 'invalid documents rejected');
    await context.close();
  }
} finally { await browser.close(); }
