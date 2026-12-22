/**
 * BayLeaf API Server
 *
 * A Cloudflare Worker that provides:
 * 1. OIDC authentication (provider-agnostic: CILogon, Google, etc.)
 * 2. OpenRouter API key provisioning for authenticated users
 * 3. LLM inference proxy with caller-controlled instructions
 * 4. Sandboxed code execution (Daytona)
 *
 * OpenAPI spec is auto-generated from Zod schemas via @hono/zod-openapi.
 *
 * @see https://bayleaf.dev
 */

import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import { cors } from 'hono/cors';
import type { AppEnv } from './types';
import { renderErrorPage, renderPage } from './templates/layout';
import { getModelInfo } from './openrouter';
import { authRoutes } from './routes/auth';
import { serviceLoginRoutes } from './routes/serviceLogin';
import { cleanupServiceSessions } from './serviceSessions';
import { cleanupSandboxCredentials } from './sandboxCredentials';
import { cleanupInactiveUsers } from './userRetention';
import { queueDeletionTelemetry, type TelemetryBindings } from './telemetry';
export { SandboxManagement } from './serviceSessions';
import { dashboardRoutes } from './routes/dashboard';
import { keyRoutes } from './routes/key';
import { proxyRoutes } from './routes/proxy';
import { decisionsRoutes } from './routes/decisions';
import { sealedRoutes } from './routes/sealed';
import { sandboxRoutes } from './routes/sandbox';
import { computerRoutes } from './routes/computer';
import { reapInactiveSandboxes, SANDBOX_REAPER_CRON } from './sandboxReaper';
import { sandboxBrowserRoutes } from './routes/sandboxBrowser';
import { usageRoutes } from './routes/usage';
import { whoamiRoutes } from './routes/whoami';
import { directoryRoutes } from './routes/directory';
import { campusPassRoutes } from './routes/campusPass';
export { SandboxBrowser } from './sandboxBrowser';
export { AccountAllowance } from './allowances';
import { webRoutes } from './routes/web';
import { hfRoutes } from './routes/hf';
import { mirrorHfReleases } from './hfMirror';
import { docsRoutes } from './routes/docs';
import { llmsRoutes } from './routes/llms';
import { openchamberRoutes } from './routes/openchamber';
import { sandboxWellKnownRoutes, sealedCatalog, sealedRetired, sealedWellKnownRoutes, wellKnownRoutes } from './routes/wellknown';
import { claimRoutes } from './routes/claim';
import { grantRoutes, GRANT_WORKFLOW } from './routes/grants';
import { apiOverview } from './apiReference';
import { SESSION_COOKIE } from './constants';
import { GRANT_PREFIX, guardGrant, cleanupGrants } from './grants';
import { previewRoutes, handlePreviewHost, cleanupPreviews } from './routes/previews';
import { inboxRoutes } from './routes/inboxes';
import { roomRoutes, roomDashboardRoutes } from './routes/rooms';
import { resetDashboardRoutes } from './routes/resets';
import { expireQuotaResets, reconcileResetClaims } from './resets';
import { noteAllowancesOff, pruneSettlementCounts } from './allowances';
import { diagnosticRoutes } from './routes/diagnostics';
export { PreviewConnections } from './routes/previews';
import { RecommendedModelResponseSchema, HealthResponseSchema } from './schemas';

const app = new OpenAPIHono<AppEnv>();

// Preview origins must never inherit API routes, CORS, cookies, or error logs.
app.use('*', async (c, next) => {
  const hostname = new URL(c.req.url).hostname;
  // A missing binding must not expose API routes on the production preview
  // domain while its wildcard route still exists.
  const domain = c.env.PREVIEWS_DOMAIN || 'bayleaf-proxies.dev';
  if (hostname === domain || hostname.endsWith(`.${domain}`)) {
    return handlePreviewHost(c);
  }
  if (c.env.SANDBOX_MIGRATION_READONLY === 'true' &&
      /^\/(?:sandbox|previews\/registrations)(?:\/|$)/.test(c.req.path)) {
    return c.json({ error: { message: 'Workspace migration is in progress.', code: 503 } }, 503);
  }
  await next();
});

app.openAPIRegistry.registerComponent('securitySchemes', 'PreviewDeployment', {
  type: 'http', scheme: 'bearer',
  description: 'Lathe installation credential. Distinct from user BayLeaf API keys.',
});

// ── Security scheme (shared across all routes) ───────────────────

app.openAPIRegistry.registerComponent('securitySchemes', 'Bearer', {
  type: 'http',
  scheme: 'bearer',
  description:
    'API key (`sk-bayleaf-...`), or a controller-managed sandbox credential (`sk-bayleaf-sandbox-...`) bound to an owner and machine with separate custody and revocation. Both use the owner\'s allowances; sandbox credentials are not operator credentials. App tokens (`sk-bayleaf-grant-...`) permit only the routes their scopes admit (see Grants), with inference limited to their specified models. On supported routes, campus users may omit a key for Campus Pass access. Consult operation-specific restrictions, especially grant management.',
});

// ── CORS middleware ───────────────────────────────────────────────
app.openAPIRegistry.registerComponent('securitySchemes', 'BrowserSession', {
  type: 'apiKey', in: 'cookie', name: SESSION_COOKIE,
  description: 'BayLeaf browser session. For grant management only where explicitly listed. Cookie-authenticated writes must have the BayLeaf Origin; wildcard API CORS does not grant cross-origin cookie access.',
});

const apiCors = cors({
  origin: '*',
  allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Authorization', 'Content-Type'],
  exposeHeaders: ['WWW-Authenticate', 'X-Inbox-Export-Next-Cursor'],
  maxAge: 86400,
});
// Browser Sealed clients (the Tinfoil JS SDK) send EHBP headers plus the OpenAI
// SDK's x-stainless-* telemetry headers, and must read Ehbp-Response-Nonce to
// decrypt the reply and Tinfoil-Router-Host for V3 discovery. Omitting
// allowHeaders reflects the preflight (including Tinfoil-SDK and Tinfoil-SDK-Version), which
// is safe here: origin is '*' without credentials, and sealed.ts forwards only
// an allowlist upstream regardless of what the browser was allowed to send.
const sealedCors = cors({
  origin: '*',
  allowMethods: ['GET', 'POST', 'OPTIONS'],
  exposeHeaders: ['Tinfoil-Router-Host', 'Ehbp-Response-Nonce', 'X-Tinfoil-Usage-Metrics', 'WWW-Authenticate'],
  maxAge: 86400,
});
// The HF artifact gateway is keyless and read-only. Browsers send Range (and
// conditional headers) and must read the range, hash and commit headers that
// Transformers.js and resumable downloads depend on.
const hfCors = cors({
  origin: '*',
  allowMethods: ['GET', 'HEAD', 'OPTIONS'],
  allowHeaders: ['Range', 'If-None-Match', 'If-Range'],
  exposeHeaders: ['Content-Range', 'Accept-Ranges', 'Content-Length', 'ETag', 'X-Repo-Commit', 'X-Linked-Size', 'X-Linked-Etag', 'Retry-After'],
  maxAge: 86400,
});
app.use('*', (c, next) => {
  const path = c.req.path;
  if (path.startsWith('/previews/') || path === '/auth/service' || path.startsWith('/auth/service/')) return next();
  if (path === '/hf' || path.startsWith('/hf/')) return hfCors(c, next);
  return path.startsWith('/sealed/') ? sealedCors(c, next) : apiCors(c, next);
});

app.use('*', async (c, next) => {
  const token = c.req.header('Authorization')?.replace(/^Bearer\s+/i, '').trim();
  // The keyless HF artifact gateway ignores credentials, including grants.
  if (token?.startsWith(GRANT_PREFIX) && !(c.req.path === '/hf' || c.req.path.startsWith('/hf/'))) {
    const rejection = await guardGrant(c, token);
    if (rejection) return rejection;
  }
  await next();
});

// Redirect old /api/v1/* paths for backwards compatibility
app.all('/api/v1/*', (c) => c.redirect(c.req.url.replace('/api/v1', '/v1'), 301));

// Redirects
app.get('/docs/', (c) => c.redirect('/docs', 301));

// ── Top-level API endpoint: recommended model ─────────────────────

const recommendedModelRoute = createRoute({
  method: 'get',
  path: '/recommended-model',
  operationId: 'getRecommendedModel',
  tags: ['Meta'],
  summary: 'Recommended model',
  description:
    'Returns the currently recommended model slug and display name. ' +
    'Use this to stay up-to-date as the recommendation changes over time.',
  security: [],
  responses: {
    200: {
      description: 'Recommended model info',
      content: {
        'application/json': {
          schema: RecommendedModelResponseSchema,
        },
      },
    },
  },
});

app.openapi(recommendedModelRoute, async (c) => {
  const model = c.env.RECOMMENDED_MODEL;
  const info = await getModelInfo(model);
  return c.json({ model, name: info?.name ?? model }, 200);
});

// ── Health check endpoint ─────────────────────────────────────────

const healthRoute = createRoute({
  method: 'get',
  path: '/health',
  operationId: 'getHealth',
  tags: ['Meta'],
  summary: 'Health check',
  description:
    'Returns service health status. Unauthenticated, suitable for uptime monitors.',
  security: [],
  responses: {
    200: {
      description: 'Service is healthy',
      content: {
        'application/json': {
          schema: HealthResponseSchema,
        },
      },
    },
  },
});

app.openapi(healthRoute, (c) => {
  return c.json({ status: 'ok' as const, timestamp: new Date().toISOString() }, 200);
});

// ── Mount route groups ────────────────────────────────────────────

// Specific operation before the general OpenRouter passthrough.
app.route('/v1', decisionsRoutes);
app.route('/v1', proxyRoutes);
app.route('/', campusPassRoutes);
// OpenCode keys well-known configuration by login URL. Mount Sealed discovery
// before the broader /sealed relay so users can opt into exactly one lane.
app.route('/sealed/.well-known', sealedWellKnownRoutes);
// Curated Sealed models for self-configured clients; before the /sealed relay's routes.
app.get('/sealed/catalog', sealedCatalog);
app.get('/sealed/retired', sealedRetired);
// BayLeaf Sealed (issue #55): EHBP ciphertext relay. Mounted as a sibling of
// /v1, never inside it, so no path or middleware is shared with the plaintext
// proxy. Gated by SEALED_ENABLED, which fails closed.
app.route('/sealed', sealedRoutes);
app.route('/sandbox/browser', sandboxBrowserRoutes);
app.route('/sandbox/computer', computerRoutes);
app.route('/usage', usageRoutes);
app.route('/whoami', whoamiRoutes);
app.route('/directory', directoryRoutes);
app.route('/sandbox', sandboxRoutes);
app.route('/web', webRoutes);
app.route('/hf', hfRoutes);
app.route('/docs', docsRoutes);
app.route('/.well-known', wellKnownRoutes);
app.route('/sandbox/.well-known', sandboxWellKnownRoutes);
app.route('/auth/claim', claimRoutes);
app.route('/auth/service', serviceLoginRoutes);
app.route('/grants', grantRoutes);
app.route('/previews', previewRoutes);
// BayLeaf Inboxes (issue #97): owner facade, 404 unless enabled.
app.route('/inboxes', inboxRoutes);
// BayLeaf Rooms (issue #159): owner facade, 404 unless enabled. The dashboard card's
// session endpoints mount before the dashboard page itself.
app.route('/rooms', roomRoutes);
app.route('/dashboard/rooms', roomDashboardRoutes);
// Allowance resets (issue #194, part 4): session-only redemption, 404 unless allowances are on.
app.route('/dashboard/resets', resetDashboardRoutes);
app.route('/diagnostics', diagnosticRoutes);
app.route('/', llmsRoutes);
app.route('/', openchamberRoutes);
app.route('/', authRoutes);
app.route('/', keyRoutes);
app.route('/', dashboardRoutes);

// ── Auto-generated OpenAPI spec ──────────────────────────────────

app.doc31('/docs/openapi.json', (c) => ({
  openapi: '3.1.0',
  info: {
    title: 'BayLeaf API',
    version: '1.0.0',
    description: apiOverview(c.env),
    contact: {
      name: 'Adam Smith',
      url: 'https://bayleaf.dev',
      email: 'amsmith@ucsc.edu',
    },
    license: {
      name: 'MIT',
      url: 'https://github.com/bayleaf-ucsc/bayleaf/blob/main/api/LICENSE',
    },
  },
  servers: [
    { url: 'https://api.bayleaf.dev', description: 'Production' },
  ],
  security: [{ Bearer: [] }],
  externalDocs: { description: 'Agent onboarding and integration workflows (wider than the HTTP API)', url: 'https://api.bayleaf.dev/llms.txt' },
  tags: [
    { name: 'Decisions', description: 'Typed probabilistic standard inference, sharing backend policy, credentials and allowances with generative inference.' },
    { name: 'LLM', description: 'Standard OpenAI-compatible inference, discovery and allowance inspection. Use backend-qualified model IDs; enabled providers and model eligibility are discovered live. On campus-supported operations an empty security alternative means Campus Pass eligibility is still required. App tokens permit only their scoped inference paths and specified models.' },
    { name: 'Sealed', description: 'Hardware-attested confidential inference using client-verified EHBP encryption; requires a compatible Tinfoil SDK. An empty security alternative on inference means eligible Campus Pass, not unconditional anonymous access. App tokens are excluded.' },
    { name: 'Sandbox', description: 'Sandboxed Linux code execution and file I/O' },
    { name: 'Web', description: 'Web search and page content fetching on the shared BayLeaf provider account; there is no per-user web budget. An empty security alternative means eligible Campus Pass, not unconditional anonymous access. App tokens need the web.search or web.fetch scope.' },
    { name: 'Meta', description: 'API metadata and documentation' },
    { name: 'Directory', description: 'On-demand lookup of one person in the public UCSC campus directory by CruzID. Personal access only; uncached; no search or enumeration.' },
    { name: 'Grants', description: GRANT_WORKFLOW },
    { name: 'Inboxes', description: 'Owner-managed email and HTTP reception with bounded stored content, outside the inference ZDR boundary; requires an API key or sandbox credential.' },
    { name: 'Rooms', description: 'Owner-managed durable shared state for static apps: logs of JSON entries or Yjs updates relayed live to participants holding capability links on bayleaf-rooms.dev. Stores participant content, outside the inference ZDR boundary; requires an API key, sandbox credential or rooms.* app token.' },
    { name: 'Artifacts', description: 'Keyless, read-only delivery of approved Hugging Face model artifacts from this origin, for clients whose network egress is limited to it. Not a Hub proxy: approved files are mirrored ahead of time and requests never reach Hugging Face.' },
    { name: 'Previews', description: 'Transient preview registration for the designated installation, with explicit public or private access policy.' },
  ],
}));

// ── 404 fallback ──────────────────────────────────────────────────

app.notFound((c) => renderPage(c, renderErrorPage('Not Found', 'The page you requested does not exist.'), 404));

// ── Error handler ─────────────────────────────────────────────────

app.onError((err, c) => {
  console.error('Unhandled error:', err);
  return renderPage(c, renderErrorPage('Server Error', 'An unexpected error occurred.'), 500);
});

export default {
  fetch: app.fetch,
  scheduled: async (event: ScheduledController, env: AppEnv['Bindings'] & TelemetryBindings, ctx?: ExecutionContext) => {
    await cleanupServiceSessions(env);
    // With allowances off, keep the flag-off epoch fresh even without keyed traffic.
    await noteAllowancesOff(env);
    if (env.SANDBOX_MIGRATION_READONLY !== 'true') await cleanupSandboxCredentials(env);
    if (event.cron === SANDBOX_REAPER_CRON) {
      // First and on its own: neither cleanup below can skip it, nor it them.
      // Reads already ignore expired resets; this marks them in the ledger.
      try {
        console.info('Allowance resets', await expireQuotaResets(env, Number.isFinite(event.scheduledTime) ? event.scheduledTime : Date.now()));
      } catch { console.error('Allowance reset expiry failed'); } // Counts only, never identities.
      try {
        const at = Number.isFinite(event.scheduledTime) ? event.scheduledTime : Date.now();
        console.info('Allowance reset claims', await reconcileResetClaims(env, at));
        console.info('Allowance settlement counts pruned', await pruneSettlementCounts(env, at));
      } catch { console.error('Allowance reconciliation failed'); }
      try {
        if (env.SANDBOX_MIGRATION_READONLY !== 'true') {
          const sandboxStartedAt = new Date().toISOString();
          const report = await reapInactiveSandboxes(env, event.scheduledTime);
          console.info('Sandbox reaper', report); // Aggregate metadata only; observability stays disabled.
          const mode = env.SANDBOX_REAPER_MODE === 'delete' && report.dryRun ? 'dry-run' : env.SANDBOX_REAPER_MODE;
          queueDeletionTelemetry(env, ctx, 'sandbox-reaper', report, sandboxStartedAt, mode);
          if (report.failed || report.pending) throw new Error('Sandbox reaper needs retry');
        }
      } finally {
        // Account cleanup rechecks sandbox bindings in D1. A failed Daytona
        // sweep must not prevent unrelated accounts from being processed.
        const accountsStartedAt = new Date().toISOString();
        const accounts = await cleanupInactiveUsers(env);
        console.info('Account retention', accounts); // Aggregate metadata only.
        queueDeletionTelemetry(env, ctx, 'api-retention', accounts, accountsStartedAt, env.USER_RETENTION_MODE);
        if (accounts.providerPending || accounts.pending) throw new Error('Account resource cleanup needs retry');
      }
      return;
    }
    if (env.GRANTS_ENABLED === 'true') await cleanupGrants(env);
    if (env.PREVIEWS_ENABLED === 'true') await cleanupPreviews(env);
    if (env.HF_GATEWAY_ENABLED === 'true') {
      const mirror = await mirrorHfReleases(env);
      console.info('HF mirror', mirror); // Counts only; observability stays disabled.
      if (mirror.failed) throw new Error('HF mirror needs retry');
    }
  },
};
