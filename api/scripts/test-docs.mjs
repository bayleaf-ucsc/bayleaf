#!/usr/bin/env node
/** Code-owned documentation contracts in real workerd, with synthetic metadata. */
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const root = fileURLToPath(new URL('../', import.meta.url));
const bundle = await build({ absWorkingDir: root, stdin: { resolveDir: root, contents: `
  import worker from './src/index';
  export { PreviewConnections, SandboxBrowser, SandboxManagement } from './src/index';
  export default { ...worker, fetch(request, env, ctx) {
    const alternate = request.headers.get('X-Test-Deployment') === 'alternate';
    if (request.headers.get('X-Test-Deployment') === 'pilot') {
      return worker.fetch(request, { ...env, INBOXES_PILOT_OWNER: 'synthetic-owner' }, ctx);
    }
    return worker.fetch(request, alternate ? { ...env, GRANTS_ENABLED: 'false', SEALED_ENABLED: 'false', INBOXES_ENABLED: 'false', ROOMS_ENABLED: 'false',
      INBOXES_PILOT_OWNER: 'synthetic-owner',
      BEDROCK_ENABLED: 'true', VERTEX_ENABLED: 'true', RECOMMENDED_MODEL: 'test/alternate' } : env, ctx);
  }};
` }, bundle: true, write: false, format: 'esm', platform: 'browser', target: 'es2022',
  external: ['cloudflare:workers'], loader: { '.py': 'text', '.md': 'text' } });
const mf = new Miniflare(convertV4MiniflareOptions({
  port: process.argv.includes('--serve') ? 8806 : 0,
  workers: [{ name: 'docs-harness', modules: true, script: bundle.outputFiles[0].text,
    compatibilityDate: '2025-01-31', compatibilityFlags: ['nodejs_compat'],
    bindings: { RECOMMENDED_MODEL: 'test/model', GRANTS_ENABLED: 'true', GRANTS_MAX_SECONDS: '900',
       SEALED_ENABLED: 'true', SEALED_RECOMMENDED_MODEL: 'test-sealed', SEALED_CURATED_MODELS: '',
       TINFOIL_API_KEY: 'synthetic-tinfoil-key', INBOXES_ENABLED: 'true', ROOMS_ENABLED: 'true',
       BEDROCK_ENABLED: 'false', VERTEX_ENABLED: 'false',
       CAMPUS_IP_RANGES: '192.0.2.0/24', CAMPUS_POOL_KEY: 'synthetic-campus-key',
      GWS_CLIENT_ID: 'synthetic-client', GWS_CLIENT_SECRET: 'synthetic-secret', GWS_PROJECT_ID: 'synthetic-project' },
    r2Buckets: ['DOCS_MEDIA'],
    durableObjects: { PREVIEW_CONNECTIONS: { className: 'PreviewConnections', useSQLite: true },
      SANDBOX_BROWSER: { className: 'SandboxBrowser', useSQLite: true } },
    outboundService: async request => {
      const url = new URL(request.url);
      if (url.hostname === 'openrouter.ai' && url.pathname.endsWith('/models')) return Response.json({ data: [
        { id: 'test/model', name: 'Synthetic model', pricing: { prompt: '0', completion: '0' } },
        { id: 'test/alternate', name: 'Alternate model', pricing: { prompt: '0', completion: '0' } },
      ] });
       if (url.hostname === 'inference.tinfoil.sh' && url.pathname === '/v1/models') {
         return Response.json({ data: [{ id: 'test-sealed', type: 'chat', endpoints: ['/v1/chat/completions'] }] });
       }
       throw new Error('Documentation must not invoke another provider or infer');
    },
  }],
}));
const get = (path, headers = {}) => mf.dispatchFetch(`http://localhost:8806${path}`, { headers, redirect: 'manual' });
try {
  const spec = await (await get('/docs/openapi.json')).json();
  const schemas = spec.components.schemas;
  const chatDescription = spec.paths['/v1/chat/completions'].post.description;
  for (const phrase of ['"provider": {"only": ["EXACT-PROVIDER-SLUG"], "allow_fallbacks": false}',
    'on every request', 'non-ZDR', 'custom routing headers are not forwarded']) {
    assert.ok(chatDescription.includes(phrase), `Chat Completions must document provider pinning: ${phrase}`);
  }
  const computerOperations = Object.entries(spec.paths).filter(([path]) => path.startsWith('/sandbox/computer/'));
  assert.equal(computerOperations.length, 16); // pin: current computer-use operation count
  for (const [path, operation] of computerOperations) {
    assert.deepEqual(Object.keys(operation), ['post'], `${path}: handles must not enter URLs`);
    assert.deepEqual(operation.post.security, [{ Bearer: [] }]);
    assert.deepEqual(operation.post.tags, ['Sandbox']);
    assert.ok(operation.post.requestBody.required);
    for (const status of ['400', '401', '403', '409', '410', '423', '502']) assert.ok(operation.post.responses[status]);
  }
  assert.equal(spec.paths['/sandbox/computer/session'].post.operationId, 'openComputerSession');
  assert.ok(spec.paths['/sandbox/computer/screenshot'].post.responses['200'].content['image/png']);
  assert.ok(spec.paths['/sandbox/computer/screenshot/compressed'].post.responses['200'].content['application/json']);
  assert.ok(schemas.ComputerScreenshotResponse.anyOf || schemas.ComputerScreenshotResponse.oneOf);
  assert.ok(schemas.ComputerMouseMove.required.includes('session'));
  assert.equal(schemas.ComputerMouseMove.additionalProperties, false);
  assert.match(schemas.InboxCredentialRevoke.description, /Authentication remains required/);
  assert.ok(!schemas.InboxCredentialRevoke.description.includes('becomes open again'));
  const grants = spec.tags.find(t => t.name === 'Grants').description;
  assert.ok(grants.includes('Verify state') && grants.includes('not origin-bound'));
  assert.equal(spec.externalDocs.url, 'https://api.bayleaf.dev/llms.txt');
  assert.ok(spec.info.description.includes('maximum lifetime is 900 seconds'));
  assert.ok(!spec.info.description.includes('Include `Authorization: Bearer <key>` on all requests'));
  assert.equal(spec.components.securitySchemes.BrowserSession.in, 'cookie');
  assert.equal(spec.components.securitySchemes.BrowserSession.name, 'bayleaf_session');
  for (const [schema, fields] of Object.entries({
    GrantRequest: ['model', 'expires_in'], GrantToken: ['grant_id', 'name', 'key', 'access_token', 'model', 'expires_at', 'expires_in', 'base_url'],
    ClientDescriptorRequest: ['client_name', 'redirect_uri'], ClientDescriptor: ['client_id', 'expires_at'],
    GrantExchange: ['code', 'client_id', 'redirect_uri', 'code_verifier'],
  })) for (const field of fields) assert.ok(schemas[schema].properties[field].description, `${schema}.${field} needs a contract description`);
  assert.ok(schemas.GrantList.properties.grants.items.properties.id.description.includes('grant_id'));
  assert.ok(schemas.GrantModels.properties.backends.items.properties.available.description.includes('not a model-health'));
  assert.ok(spec.info.description.includes('Dedicated sandbox credential'));
  for (const [path, method] of [['/grants', 'get'], ['/grants', 'post'], ['/grants/models', 'get'], ['/grants/{id}', 'delete']]) {
    assert.deepEqual(spec.paths[path][method].security, [{ Bearer: [] }, { BrowserSession: [] }]);
  }
  for (const [path, method] of [['/v1/decisions', 'post'], ['/v1/chat/completions', 'post'], ['/v1/responses', 'post'], ['/v1/models', 'get'], ['/web/search', 'post'], ['/web/fetch', 'post']]) {
    assert.deepEqual(spec.paths[path][method].security, [{ Bearer: [] }, {}]);
  }
  for (const path of ['/sandbox/pause', '/sandbox/stop']) {
    assert.deepEqual(spec.paths[path].post.security, [{ Bearer: [] }, { BrowserSession: [] }]);
    assert.ok(spec.paths[path].post.description.includes('app tokens and Campus Pass are refused'));
  }
  assert.deepEqual(spec.paths['/usage'].get.security, [{ Bearer: [] }]);
  assert.deepEqual(spec.paths['/whoami'].get.security, [{ Bearer: [] }, {}]);
  assert.deepEqual(spec.paths['/directory/{cruzid}'].get.security, [{ Bearer: [] }]);
  assert.deepEqual(spec.paths['/directory/{cruzid}'].get.tags, ['Directory']);
  assert.deepEqual(spec.components.schemas.WhoamiResponse.properties.credential.enum, ['key', 'sandbox', 'grant', 'campus']);
   assert.deepEqual(spec.paths['/sandbox/exec'].post.security, [{ Bearer: [] }]);
   const inboxOperations = Object.entries(spec.paths).filter(([path]) => path.startsWith('/inboxes'))
     .flatMap(([, path]) => Object.values(path));
   assert.equal(inboxOperations.length, 20); // pin: current Inboxes operation count
   assert.equal(spec.paths['/inboxes/limits'].get.operationId, 'getInboxLimits');
   assert.ok(spec.components.schemas.InboxLimits.properties.owner);
   assert.ok(spec.paths['/inboxes/{id}/events'].get.responses['410']);
   assert.ok(spec.paths['/inboxes/{id}/events/stream'].get.responses['200'].content['text/event-stream']);
   for (const op of inboxOperations) {
     assert.deepEqual(op.security, [{ Bearer: [] }], op.operationId);
     assert.deepEqual(op.tags, ['Inboxes']);
   }
   assert.ok(spec.tags.some(tag => tag.name === 'Inboxes'));
   const harDescription = spec.paths['/inboxes/{id}/messages/{mid}/har'].get.description;
   assert.ok(harDescription.includes('bayleaf-inbox-receipt-1') && harDescription.includes('not conformant HAR 1.2'));
   assert.ok(harDescription.includes('attach the exact file manually') && harDescription.includes('GUI interoperability is unqualified'));
   assert.ok(spec.tags.some(tag => tag.name === 'Previews'));
   assert.ok(spec.info.description.includes('Inboxes are enabled'));
  const authorize = spec.paths['/grants/authorize'].get;
  assert.equal(authorize.operationId, 'authorizeInferenceClient');
  assert.deepEqual(authorize.security, []);
  assert.deepEqual(authorize.parameters.map(p => p.name).sort(), ['client_id', 'response_type', 'scopes', 'sandbox_dirs', 'model', 'models', 'expires_in', 'state', 'code_challenge', 'code_challenge_method'].sort());
  assert.equal(authorize.parameters.find(p => p.name === 'models').required, false);
  assert.equal(authorize.parameters.find(p => p.name === 'model').required, false);
  assert.ok(authorize.responses['303'].headers.Location);
  assert.ok(authorize.responses['200'].content['text/html']);
  assert.equal(spec.paths['/grants/authorize'].post, undefined, 'Internal consent form stays private');
  const continuation = await get('/grants/authorize?request=nonexistent');
  assert.equal(continuation.status, 400);
  assert.ok((await continuation.json()).error.message.includes('different browser'), 'Registry must not install public-query validation');
  const docsPage = await get('/docs');
  assert.equal(docsPage.headers.get('Link'), '</llms.txt>; rel="describedby"');
  assert.equal((await get('/')).headers.get('Link'), '</llms.txt>; rel="describedby"');
  const shell = await docsPage.text();
  assert.ok(shell.includes('data-url="/docs/openapi.json"'));
  // pin: keep the current plain Scalar shell.
  assert.ok(!shell.includes('<header') && !shell.includes('docs-navigation'));
  assert.ok(shell.includes('lang="en"'));
  const legacy = await get('/docs/SKILL.md');
   assert.equal(legacy.status, 301); assert.equal(legacy.headers.get('Location'), '/llms.txt');
   const catalogBase = '/docs/opencode/skills/';
   const catalogResponse = await get(catalogBase + 'index.json');
   assert.equal(catalogResponse.status, 200, 'Catalog is public');
   const catalog = await catalogResponse.json();
    assert.deepEqual(catalog.skills, [
      { name: 'bayleaf-platform', version: '9-inboxes-rooms', files: ['bayleaf-platform.md'] },
      { name: 'bayleaf-inboxes', version: '5', files: ['bayleaf-inboxes.md'] },
      { name: 'bayleaf-rooms', version: '2', files: ['bayleaf-rooms.md'] },
      { name: 'bayleaf-sealed', version: '5', files: ['bayleaf-sealed.md'] },
    ]);
    const roomSkill = await (await get(catalogBase + 'bayleaf-rooms/bayleaf-rooms.md')).text();
    assert.match(roomSkill, /^---\nname: bayleaf-rooms\ndescription: .+\n---\n/);
    for (const phrase of ['https://api.bayleaf.dev/docs/rooms.md', 'presence-only', 'Do not ask for a key in chat', 'outside BayLeaf\'s ZDR'])
      assert.ok(roomSkill.includes(phrase), phrase);
    const roomGuide = await (await get('/docs/rooms.md')).text();
    // rooms:storage-outside-zdr-stated, before the room creation instructions
    const roomEntry = roomGuide.split('## Recognize the need')[0];
    assert.match(roomEntry, /Cloudflare stores room entries.*Durable Object/);
    assert.match(roomEntry, /operator and Cloudflare can access stored content/);
    assert.match(roomEntry, /expire after 30 days by default[\s\S]*90 days ahead/);
    for (const phrase of ['Status: available', 'https://bayleaf-rooms.dev/client/y-bayleaf@1.js', 'rooms/worker/client/demo/editor.html',
      'effectively public: give it\n   only presence', 'operator can technically read', 'docs#tag/rooms',
      // rooms:whole-class-presence-holds (issue #165): the guide teaches the batch wire and names the older one
      '"presence": "batch"', 'for (const p of f.peers ?? [f.peer]) peers.set(p.conn, p)', 'if (f.type === "left") peers.delete(f.conn)',
      'When presence is refused', 'send it once retry_after seconds later', 'a bucket of 5 messages refilled at 5/s, so when it is full', '{type:"left", conn}'])
      assert.ok(roomGuide.includes(phrase), phrase);
    const roomOperations = Object.entries(spec.paths).filter(([path]) => path.startsWith('/rooms')).flatMap(([, ops]) => Object.values(ops));
    assert.equal(roomOperations.length, 10); // pin: current OpenAPI operation count
    assert.ok(roomOperations.every(op => op.tags[0] === 'Rooms' && JSON.stringify(op.security) === '[{"Bearer":[]}]'));
    assert.ok(spec.info.description.includes('Rooms are enabled'));
   const skillResponse = await get(catalogBase + 'bayleaf-platform/bayleaf-platform.md');
   assert.equal(skillResponse.status, 200, 'Skill is public');
   assert.match(skillResponse.headers.get('content-type'), /text\/markdown/);
   const skill = await skillResponse.text();
   assert.match(skill, /^---\nname: bayleaf-platform\ndescription: .+\n---\n/);
   assert.ok(skill.length < 2500, 'Keep discovery slim, including the data-protection boundary');
   assert.match(skill.match(/^description: (.+)$/m)[1], /P3 maximum; no P4 data/);
   for (const phrase of ['never P4', 'CUI, CTI, CDI, PHI, P4-classified PII',
     'including Inboxes and Sealed inference', 'not blanket authorization',
     'FERPA', 'If classification is uncertain, ask before transferring data',
     'https://its.ucsc.edu/get-support/it-guides/data-and-it-resource-classification/data-protection-levels/']) {
     assert.ok(skill.includes(phrase), phrase);
   }
   assert.ok(skill.includes('inboxes for email or webhooks while your computer is off'));
    assert.ok(skill.includes('load bayleaf-inboxes'));
   const alternateSkill = await (await get(catalogBase + 'bayleaf-platform/bayleaf-platform.md', { 'X-Test-Deployment': 'alternate' })).text();
    assert.ok(!alternateSkill.includes('load bayleaf-inboxes') && !alternateSkill.includes('inboxes for email'),
      'Disabled inboxes must not be advertised as available by the desktop skill');
    assert.ok(alternateSkill.includes('never P4'), 'Data boundary also applies when inboxes are disabled');
    const inboxSkillPath = catalogBase + 'bayleaf-inboxes/bayleaf-inboxes.md';
    const inboxResponse = await get(inboxSkillPath);
    assert.equal(inboxResponse.status, 200);
    assert.match(inboxResponse.headers.get('content-type'), /text\/markdown/);
    const inboxSkill = await inboxResponse.text();
    assert.match(inboxSkill, /^---\nname: bayleaf-inboxes\ndescription: .+\n---\n/);
    const description = inboxSkill.match(/^description: (.+)$/m)[1];
    for (const phrase of ['receive email', 'webhook events', 'form submissions', 'callbacks',
      'custom workflows', 'check, search or retrieve', 'Not for sending email', 'existing Gmail',
      'does not automatically run an agent']) assert.ok(description.includes(phrase), phrase);
    for (const adapter of ['sandbox-plugin']) {
      const hosted = readFileSync(root + adapter + '/skills/bayleaf-inboxes/SKILL.md', 'utf8');
      assert.equal(hosted.match(/^description: (.+)$/m)[1], description, `${adapter}: shared intent vocabulary`);
      assert.ok(hosted.includes('https://api.bayleaf.dev/docs/inboxes.md'));
      assert.match(hosted, /do not bypass|not shell calls/);
    }
    for (const phrase of ['guidance, not inbox tools or credentials', 'Do not ask for a key in',
      'Campus Pass does not work', 'Sealed inference does not encrypt']) {
      assert.ok(inboxSkill.includes(phrase), phrase);
    }
    const workflowResponse = await get('/docs/inboxes.md');
    assert.equal(workflowResponse.status, 200);
    assert.match(workflowResponse.headers.get('content-type'), /text\/markdown/);
    const workflow = await workflowResponse.text();
    // inbox:storage-boundary-before-creation: the workflow discloses the actual stores and clock.
    const inboxEntry = workflow.split('## Follow the appropriate invocation path')[0];
    assert.match(inboxEntry, /store received bytes in Cloudflare R2[\s\S]*D1/);
    assert.match(inboxEntry, /operator and Cloudflare can access stored content[\s\S]*90 days after receipt/);
    for (const phrase of ['Status: available to the authenticated BayLeaf campus community', 'external delivery is actually needed',
      'cannot answer custom webhook verification challenges', 'outside zero data retention',
      'operator access', '90 days after receipt', 'revoking the last credential never reopens',
      'do not bypass missing tools', 'never authority', 'docs#tag/inboxes', 'docs/openapi.json',
      'exactly one manifest per page, not per receipt', 'manifests/{first_id}.json',
      'manifests/empty.json', 'Manifest schema (version 1)', 'receipts[].file',
      'next_cursor equals', 'otherwise null', 'postData.text', 'postData._file']) {
      assert.ok(workflow.includes(phrase), phrase);
    }
    const pilotHeaders = { 'X-Test-Deployment': 'pilot' };
    const pilotCatalog = await (await get(catalogBase + 'index.json', pilotHeaders)).json();
    assert.equal(pilotCatalog.skills.find(s => s.name === 'bayleaf-platform').version, '9-inboxes-pilot-rooms');
    assert.equal(pilotCatalog.skills.find(s => s.name === 'bayleaf-inboxes').version, '2-pilot');
    assert.ok((await (await get(inboxSkillPath, pilotHeaders)).text()).includes('Operator-only pilot'));
    assert.ok((await (await get('/docs/inboxes.md', pilotHeaders)).text()).includes('Other accounts receive 404'));
    const disabledHeaders = { 'X-Test-Deployment': 'alternate' };
    const disabledCatalog = await (await get(catalogBase + 'index.json', disabledHeaders)).json();
    assert.deepEqual(disabledCatalog.skills, [{ name: 'bayleaf-platform', version: '9', files: ['bayleaf-platform.md'] }]);
    assert.equal((await get(catalogBase + 'bayleaf-rooms/bayleaf-rooms.md', disabledHeaders)).status, 404);
    assert.ok((await (await get('/docs/rooms.md', disabledHeaders)).text()).includes('Status: not enabled'));
    assert.equal((await get(inboxSkillPath, disabledHeaders)).status, 404, 'Stale skill URL must not claim disabled access');
    assert.ok((await (await get('/docs/inboxes.md', disabledHeaders)).text()).includes('Status: not enabled'));
   for (const phrase of ['https://api.bayleaf.dev/llms.txt', 'Google Workspace', 'Canvas LMS',
     'Sandbox', 'switching providers', 'not a claim that tools are installed']) assert.ok(skill.includes(phrase));
   {
     const response = await get('/.well-known/opencode/config', { 'CF-Connecting-IP': '192.0.2.1' });
     assert.equal(response.status, 200);
     const { config } = await response.json();
     assert.deepEqual(config.skills, ['http://localhost:8806' + catalogBase]);
     assert.equal(config.websearch, undefined, 'Desktop skill must not replace search');
     assert.equal(config.instructions, undefined, 'Do not inject the full reference');
     assert.equal(config.plugins, undefined, 'No additional desktop plugin');
     assert.equal(config.model, 'bayleaf-remote/test/model');
     assert.equal(config.plugin, undefined);
   }
   // The Sealed login is retired: no remote config can name Sealed's encryption code.
   assert.deepEqual(await (await get('/sealed/.well-known/opencode/config')).json(), { config: {} });
   assert.equal((await get('/sealed/retired')).status, 410);
   // Self-configured clients read the curated catalog: models only, no provider definition.
   {
     const response = await get('/sealed/catalog');
     assert.equal(response.status, 200);
     const catalog = await response.json();
     assert.equal(catalog.recommended, 'test-sealed');
     assert.ok(catalog.models['test-sealed']);
     assert.equal(catalog.provider, undefined);
     assert.equal(catalog.plugin, undefined);
   }
   // No pointer from the platform skill (it is at its size cap): bayleaf-sealed's own
   // description is what agents match on.
   {
     const sealedSkill = await (await get(catalogBase + 'bayleaf-sealed/bayleaf-sealed.md')).text();
     assert.match(sealedSkill, /^---\nname: bayleaf-sealed\ndescription: .+\n---\n/);
     assert.doesNotMatch(sealedSkill, /setup is paused|Do not install it yet|release candidate|opencode-tinfoil@0\.4\./);
     for (const phrase of ['npm install opencode-tinfoil@0.5.0', 'npm audit signatures', 'opencode plugin add opencode-tinfoil@0.5.0', 'configRepo', 'opencode auth logout https://api.bayleaf.dev/sealed']) {
       assert.ok(sealedSkill.includes(phrase), `Sealed skill must carry the pinned recipe: ${phrase}`);
     }
   }
  const llms = await (await get('/llms.txt')).text();
  assert.doesNotMatch(llms, /setup is paused|Do not install it yet|release candidate|opencode-tinfoil@0\.4\.|TinfoilAI|attestation_bundle_url/);
  for (const phrase of ['tinfoil[openai]==0.16.1', 'EHBP(proxy_url=proxy)', 'AttestationRelay(proxy)', 'RouterAttestationRelay(proxy)',
    'opencode plugin add opencode-tinfoil@0.5.0', 'npm audit signatures', '"proxyURL": "https://api.bayleaf.dev/sealed"',
    '"baseURL": "https://api.bayleaf.dev/sealed/v1/"', '"transport": "ehbp"']) {
    assert.ok(llms.includes(phrase), phrase);
  }
  const router = spec.paths['/sealed/router-attestation'].get;
  assert.ok(router.responses[200].headers['Tinfoil-Router-Host']);
  assert.deepEqual(router.parameters.map(p => p.name), ['nonce', 'exclude']);
  assert.deepEqual(spec.paths['/sealed/.well-known/tinfoil-attestation'].get.parameters.map(p => p.name), ['nonce', 'enclave']);
  assert.equal(spec.paths['/sealed/attestation'].get.deprecated, true);
  assert.ok(llms.includes('#### BayLeaf Sealed in OpenCode') && !llms.includes('opencode auth login https://api.bayleaf.dev/sealed\n'), 'Sealed is pinned, not a login');
  // pin: published JSON example must keep OpenRouter's exact routing field names.
  assert.ok(llms.includes('"provider": {"only": ["EXACT-PROVIDER-SLUG"], "allow_fallbacks": false}'));
  assert.ok(llms.includes('"provider": {"only": ["EXACT-PROVIDER-SLUG"], "allow_fallbacks": false}'));
  assert.ok(llms.includes('Documentation ownership') && llms.includes('## HTTP API overview'));
  assert.ok(llms.includes('not BayLeaf inference API endpoints'));
  assert.ok(llms.includes('docs#tag/grants') && llms.includes('authorizeInferenceClient'));
   assert.ok(!llms.includes('#### Direct issuance and model discovery'), 'No duplicate exhaustive grant contract');
   assert.ok(llms.includes('### Inboxes: receive email and webhooks while you are away'));
    assert.ok(llms.includes('last credential never reopens it'));
   assert.ok(llms.includes('"preset":"experiment"') && llms.includes('can\nlater only shorten it'), 'Guide offers disposable lifetimes');
    assert.ok(llms.includes('https://api.bayleaf.dev/docs/inboxes.md'));
  const operations = new Set(Object.values(spec.paths).flatMap(path => Object.values(path).map(op => op.operationId)));
   for (const id of ['createTemporaryInferenceToken', 'describeInferenceClient', 'authorizeInferenceClient', 'exchangeInferenceCode', 'inspectCampusPass',
     'getRoomLimits', 'createRoom', 'createRoomCredentials', 'updateRoom', 'exportRoom',
     'createInbox', 'createInboxCredential', 'listInboxMessages', 'getInboxMessageText', 'listInboxEvents', 'streamInboxEvents', 'getInboxMessageHar', 'exportInbox']) {
    assert.ok(llms.includes(id) && operations.has(id), `Guide must link an existing operation: ${id}`);
  }
  const guide = llms.replace(/```[\s\S]*?```/g, '');
  const headings = new Set([...guide.matchAll(/^#+ (.+)$/gm)].map(m => m[1].toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s/g, '-')));
  for (const match of guide.matchAll(/\]\(#([^)]+)\)/g)) assert.ok(headings.has(match[1]), `Missing Markdown heading: ${match[1]}`);
  // OpenChamber extension launcher (#192): one fixed target, never caller-chosen.
  const zip = 'https://github.com/bayleaf-ucsc/openchamber-bayleaf/releases/latest/download/openchamber-bayleaf.zip';
  const installLink = `openchamber://extensions/install?url=${encodeURIComponent(zip)}`;
  const launcher = await get('/openchamber');
  assert.equal(launcher.status, 200);
  const launcherHtml = await launcher.text();
  assert.ok(launcherHtml.startsWith('<!DOCTYPE html>') && launcherHtml.includes('lang="en"'));
  assert.deepEqual([...launcherHtml.matchAll(/href="(openchamber:[^"]*)"/g)].map(m => m[1]), [installLink], 'Exactly one deep-link button');
  assert.ok(launcherHtml.includes(`>${installLink}</code>`) && launcherHtml.includes(`>${zip}</code>`), 'Copyable fallbacks');
  assert.ok(launcherHtml.includes('2.8.2') && launcherHtml.includes('OPENCHAMBER.md') && launcherHtml.includes('opencode auth login'));
  assert.ok(!/telemetry|arrival|document\.cookie|localStorage|fetch\(/.test(launcherHtml), 'Launcher collects nothing');
  for (const probe of ['/openchamber?url=https%3A%2F%2Fevil.example%2Fx.zip', '/openchamber?target=openchamber://evil']) {
    const res = await get(probe, { Referer: 'https://evil.example/', 'X-Forwarded-Host': 'evil.example' });
    assert.equal(res.status, 200);
    assert.equal(await res.text(), launcherHtml, `Request input must not change the page: ${probe}`);
  }
  const csp = launcher.headers.get('Content-Security-Policy');
  assert.ok(csp.includes("default-src 'none'") && csp.includes("frame-ancestors 'none'") && !csp.includes("script-src 'unsafe-inline'"));
  const inlineScript = launcherHtml.match(/<script>([\s\S]*?)<\/script>/)[1];
  const digest = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(inlineScript))).toString('base64');
  assert.ok(csp.includes(`'sha256-${digest}'`), 'CSP admits exactly the inline copy script');
  assert.equal(launcher.headers.get('X-Frame-Options'), 'DENY');
  const head = await mf.dispatchFetch('http://localhost:8806/openchamber', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('Content-Security-Policy'), csp);
  assert.equal(head.headers.get('Cache-Control'), launcher.headers.get('Cache-Control'));
  assert.equal((await head.text()), '');
  assert.equal((await get('/openchamber/')).headers.get('Location'), '/openchamber');
  assert.equal((await mf.dispatchFetch('http://localhost:8806/openchamber', { method: 'POST' })).status, 404);
  // The walkthrough video: same-origin R2 objects, captions on, nothing autoplays.
  const stem = readFileSync(new URL('../src/constants.ts', import.meta.url), 'utf8').match(/OPENCHAMBER_VIDEO = '([^']+)'/)[1];
  const media = await mf.getR2Bucket('DOCS_MEDIA');
  const mp4 = new Uint8Array(1000).map((_, i) => i % 251);
  await media.put(`${stem}.mp4`, mp4);
  await media.put(`${stem}.vtt`, 'WEBVTT\n\n1\n00:00:00.000 --> 00:00:01.000\nSynthetic cue\n');
  await media.put(`${stem}.jpg`, new Uint8Array([0xff, 0xd8, 0xff]));
  await media.put('openchamber/unlisted.mp4', mp4);
  const video = launcherHtml.match(/<video[^>]*>[\s\S]*?<\/video>/)[0];
  assert.ok(video.includes('controls') && video.includes('preload="metadata"') && !/autoplay|muted|loop/.test(video));
  assert.ok(video.includes(`poster="/media/${stem}.jpg"`) && video.includes(`src="/media/${stem}.mp4" type="video/mp4"`));
  assert.ok(/<track kind="captions" src="[^"]+\.vtt" srclang="en" label="English" default/.test(video), 'Captions on by default');
  assert.ok(launcherHtml.includes('<summary>Transcript</summary>'));
  // The published render and the constant must agree (api/media/openchamber-walkthrough/publish.sh writes both).
  const walkthrough = JSON.parse(readFileSync(new URL('../media/openchamber-walkthrough/manifest.json', import.meta.url), 'utf8'));
  assert.equal(walkthrough.published.r2_key, stem, 'manifest.json names the key OPENCHAMBER_VIDEO serves');
  const decode = (html) => html.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
  const shownTranscript = [...launcherHtml.split('<summary>Transcript</summary>')[1].split('</details>')[0]
    .matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => decode(m[1]));
  assert.deepEqual(shownTranscript, walkthrough.transcript, 'Transcript is the manifest\'s, paragraph for paragraph');
  assert.ok(launcherHtml.includes(`MP4, ${(walkthrough.published.mp4.bytes / 1e6).toFixed(1)} MB`), 'Download size from the manifest');
  assert.ok(csp.includes("media-src 'self'") && csp.includes("img-src 'self'"));
  const full = await get(`/media/${stem}.mp4`);
  assert.equal(full.status, 200);
  assert.equal(full.headers.get('Content-Type'), 'video/mp4');
  assert.equal(full.headers.get('Accept-Ranges'), 'bytes');
  assert.ok(full.headers.get('Cache-Control').includes('immutable'));
  assert.deepEqual(new Uint8Array(await full.arrayBuffer()), mp4);
  const part = await get(`/media/${stem}.mp4`, { Range: 'bytes=10-19' });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('Content-Range'), 'bytes 10-19/1000');
  assert.deepEqual(new Uint8Array(await part.arrayBuffer()), mp4.slice(10, 20));
  const tail = await get(`/media/${stem}.mp4`, { Range: 'bytes=-5' });
  assert.equal(tail.headers.get('Content-Range'), 'bytes 995-999/1000');
  await tail.arrayBuffer();
  const bad = await get(`/media/${stem}.mp4`, { Range: 'bytes=2000-' });
  assert.equal(bad.status, 416);
  assert.equal(bad.headers.get('Content-Range'), 'bytes */1000');
  assert.equal(bad.headers.get('Cache-Control'), 'no-store', 'A 416 is never cached');
  const other = await get(`/media/${stem}.mp4`, { Range: 'items=0-1' });
  assert.equal(other.status, 200, 'Unknown range units are ignored');
  await other.arrayBuffer();
  assert.equal((await get(`/media/${stem}.mp4`, { 'If-None-Match': full.headers.get('ETag') })).status, 304);
  assert.equal((await get(`/media/${stem}.mp4`, { 'If-None-Match': '*' })).status, 304);
  const headMedia = await mf.dispatchFetch(`http://localhost:8806/media/${stem}.mp4`, { method: 'HEAD', headers: { Range: 'bytes=0-0' } });
  assert.equal(headMedia.status, 200, 'HEAD ignores Range');
  assert.equal(headMedia.headers.get('Content-Length'), '1000');
  const vtt = await get(`/media/${stem}.vtt`);
  assert.equal(vtt.headers.get('Content-Type'), 'text/vtt; charset=utf-8');
  assert.ok((await vtt.text()).startsWith('WEBVTT'));
  assert.equal((await get(`/media/${stem}.jpg`)).headers.get('Content-Type'), 'image/jpeg');
  for (const probe of ['/media/openchamber/unlisted.mp4', `/media/${stem}.txt`, `/media/${stem}.mp4.mp4`, `/media/${stem}.constructor`, '/media/']) {
    const res = await get(probe);
    assert.equal(res.status, 404, `Only the named objects are served: ${probe}`);
    await res.arrayBuffer();
  }
  assert.ok(llms.includes('https://api.bayleaf.dev/openchamber') && llms.includes(zip), 'Guide names the launcher and paste route');
  assert.ok(llms.includes('opencode auth login https://api.bayleaf.dev'), 'Guide keeps the CLI route');
  const alternate = await (await get('/docs/openapi.json', { 'X-Test-Deployment': 'alternate' })).json();
  assert.ok(alternate.info.description.includes('tokens are disabled'));
   assert.ok(alternate.info.description.includes('Sealed is disabled'));
   assert.ok(alternate.info.description.includes('Inboxes are disabled'));
  assert.ok(alternate.info.description.includes('Google Vertex AI: enabled'));
  const alternateLlms = await (await get('/llms.txt', { 'X-Test-Deployment': 'alternate' })).text();
  assert.ok(alternateLlms.includes('test/alternate'));
  assert.ok(alternateLlms.includes('Status: not enabled on this deployment'));
   assert.ok(!alternateLlms.includes('### Sealed LLM inference'));
   assert.ok(!/inboxes|createInbox|getInboxMessageText/.test(alternateLlms), 'Disabled inboxes have no guide section or TOC entry');
   assert.ok(!/bayleaf-rooms|createRoom|#rooms-/.test(alternateLlms), 'Disabled rooms have no guide section or TOC entry');
   assert.ok(alternate.info.description.includes('Rooms are disabled'));
  console.log('PASS: workerd documentation ownership, grant contracts/navigation, security alternatives, links and deployment-aware prose');
  if (process.argv.includes('--serve')) {
    console.log(`Synthetic local docs preview: ${await mf.ready}/docs`);
    await new Promise(() => {});
  }
} finally { await mf.dispose(); }
