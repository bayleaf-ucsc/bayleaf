// OpenCode configuration can omit an unavailable model. Exercise the upstream
// boundary without contacting OpenRouter or requiring a BayLeaf account.
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const bundle = await build({
  entryPoints: ['src/openrouter.ts'], bundle: true, write: false, format: 'esm', platform: 'neutral',
});
const { getModelInfo } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString('base64')}`);
const model = { id: 'example/model', name: 'Example', pricing: { prompt: '0.000002', completion: '0.000003' } };
const original = globalThis.fetch;
try {
  for (const response of [
    () => Promise.reject(new Error('offline')), async () => new Response('', { status: 503 }),
    async () => new Response('bad JSON'), async () => Response.json({ data: {} }),
    async () => Response.json({ data: [null, { id: model.id }] }),
    async () => Response.json({ data: [{ ...model, pricing: { prompt: {} } }] }),
  ]) {
    globalThis.fetch = response;
    assert.equal(await getModelInfo(model.id), null);
  }
  globalThis.fetch = async () => Response.json({ data: [null, model] });
  assert.equal((await getModelInfo(`openrouter:${model.id}`)).cost.input, 2);
  assert.equal((await getModelInfo(model.id)).cost.output, 3);
  console.log('Model metadata: unavailable, malformed and valid responses passed');
} finally {
  globalThis.fetch = original;
}
