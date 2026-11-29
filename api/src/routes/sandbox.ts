/**
 * Sandbox Route Handlers
 *
 * Proxies sandboxed code execution and file operations to the sandbox
 * provider (Daytona). Sandbox access requires a personal BayLeaf API key;
 * keyed users get persistent sandboxes identified by email.
 *
 * Keyed users' sandbox IDs are cached in D1 (daytona_sandbox_id column)
 * to avoid a control-plane label lookup on every request — symmetric
 * with how we cache OpenRouter key hashes.
 *
 * Routes (mounted at /sandbox):
 *   GET  /              Report sandbox status without side effects (keyed only)
 *   POST /exec         Execute a bash command (keyed only)
 *   POST /poke         Wake, or refresh the inactivity timer (key, sandbox credential or session)
 *   POST /pause        Pause now, keeping live state (key, sandbox credential or session)
 *   POST /stop         Stop, keeping disk and clearing live state (key, sandbox credential or session)
 *   POST /expose       Wrap an already-running HTTP service (keyed only, gated POC)
 *   DELETE /expose/:slot Revoke the caller's preview (keyed only)
 *   GET  /files/*      Download a file by absolute path (keyed, or app token in bound folders)
 *   PUT  /files/*      Upload a file by absolute path (keyed, or app token in bound folders)
 *   DELETE /            Destroy the user's sandbox (keyed or session)
 */

import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import { bodyLimit } from 'hono/body-limit';
import type { AppEnv, UserKeyRow } from '../types';
import { resolveAuth } from '../utils/auth';
import { getSession } from '../utils/session';
import {
  type EnsureResult,
  type SandboxInfo,
  ensureSandbox,
  execCommand,
  downloadFile,
  uploadFile,
  unsafeUploadPath,
  refreshActivity,
  deleteSandbox,
  createSignedPreview,
  lookupOwnedV2Sandbox,
  standbySandbox,
  wakeOwnedSandbox,
  SandboxStateError,
  SandboxGoneError,
  type StandbyAction,
} from '../daytona';
import { getV2Sandbox } from '../daytonaV2';
import { previewsEnabled, registerUserPreview, revokeUserPreview } from './previews';
import { grantError, insideSandboxDirs, requireScope, storedGrantSandboxDirs, type GrantScope } from '../grants';
import {
  SandboxExecRequestSchema,
  SandboxExecResponseSchema,
  SandboxUploadResponseSchema,
  SandboxDeleteResponseSchema,
  SandboxStatusResponseSchema,
  SandboxPokeResponseSchema,
  SandboxStandbyResponseSchema,
  ApiErrorSchema,
  SandboxExposeRequestSchema,
  SandboxExposeSlotSchema,
  PreviewRegistrationResponseSchema,
} from '../schemas';

export const sandboxRoutes = new OpenAPIHono<AppEnv>();

// Authenticate and bound credential-bearing expose bodies before validation.
sandboxRoutes.use('/expose', async (c, next) => {
  c.header('Cache-Control', 'no-store');
  const auth = await resolveAuth(c);
  if (auth instanceof Response) return auth;
  if (auth.isCampusMode || !auth.userEmail) return c.body('Personal API key required.', 403);
  await next();
});
sandboxRoutes.use('/expose', bodyLimit({ maxSize: 65536,
  onError: c => c.body('Preview registration too large.', 413) }));
sandboxRoutes.use('/expose', async (c, next) => {
  // JSON parser errors may quote credential-bearing input. Consume/cache the
  // bounded body here so malformed JSON never reaches the global error logger.
  try { await c.req.json(); }
  catch { return c.body('Invalid preview configuration.', 400); }
  await next();
});

// Expose an already-running service. Ownership comes exclusively from the user
// key; installation credentials, browser cookies, and Campus Pass cannot use it.
const exposeRoute = createRoute({
  method: 'post', path: '/expose', operationId: 'sandboxExpose', tags: ['Sandbox'],
  summary: 'Get a private or explicitly public URL for a running sandbox service',
  description: 'Exposes an existing HTTP service without starting or waking the sandbox. ' +
    'Defaults to owner-authenticated private access; access: public explicitly allows anonymous access. Ports used by managed services are reserved. Returns a fresh URL with a random nonce and no visible port. ' +
    'The registration lasts 24 hours, independently of the service and upstream access URL. ' +
    'The Daytona access URL is also issued for 24 hours. Re-expose to renew access.',
  security: [{ Bearer: [] }],
  request: { body: { required: true, content: { 'application/json': { schema: SandboxExposeRequestSchema } } } },
  responses: {
    200: { description: 'Protected preview URL', content: { 'application/json': { schema: PreviewRegistrationResponseSchema } } },
    401: { description: 'Invalid or missing user API key' },
    400: { description: 'Invalid preview configuration' },
    413: { description: 'Registration exceeds 64 KiB' },
    403: { description: 'Personal user API key required' },
    409: { description: 'Sandbox not running or slot registration conflict' },
    502: { description: 'Preview unavailable' },
    503: { description: 'Preview service disabled' },
  },
});
sandboxRoutes.openapi(exposeRoute, async (c) => {
  c.header('Cache-Control', 'no-store');
  if (!previewsEnabled(c.env)) return c.json({ error: { message: 'Preview service disabled.', code: 503 } }, 503);
  const auth = await resolveAuth(c);
  if (auth instanceof Response) return auth as any;
  if (auth.isCampusMode || !auth.userEmail) return c.json({ error: { message: 'Personal API key required.', code: 403 } }, 403);
  try {
    const sandbox = await lookupSandboxInfo(auth.userEmail, c.env);
    if (sandbox?.state !== 'started') return c.json({ error: { message: 'Start your sandbox and HTTP service before exposing it.', code: 409 } }, 409);
    const { port, access, upstream_headers } = c.req.valid('json');
    const upstream = await createSignedPreview(sandbox.id, port, c.env);
    if (!upstream) return c.json({ error: { message: 'Preview unavailable.', code: 502 } }, 502);
    const result = await registerUserPreview(c.env, auth.userEmail, String(port), upstream.url, access, upstream_headers);
    return result instanceof Response ? result as any : c.json(result, 200);
  } catch {
    // This path handles an upstream bearer credential. No exception logging.
    return c.json({ error: { message: 'Preview unavailable.', code: 502 } }, 502);
  }
}, (result, c) => {
  if (!result.success) return c.body('Invalid preview configuration.', 400);
});

sandboxRoutes.openapi(createRoute({
  method: 'delete', path: '/expose/{slot}', operationId: 'sandboxRevokeExposure', tags: ['Sandbox'],
  summary: 'Revoke a sandbox preview', security: [{ Bearer: [] }],
  request: { params: SandboxExposeSlotSchema },
  responses: { 204: { description: 'Revoked, or no such preview owned by caller' },
    401: { description: 'Invalid or missing user API key' }, 403: { description: 'Personal API key required' },
    503: { description: 'Preview service disabled' } },
}), async (c) => {
  if (!previewsEnabled(c.env)) return c.body('Preview service disabled.', 503);
  const auth = await resolveAuth(c);
  if (auth instanceof Response) return auth as any;
  if (auth.isCampusMode || !auth.userEmail) return c.body('Personal API key required.', 403);
  if (!await revokeUserPreview(c.env, auth.userEmail, c.req.valid('param').slot)) return c.body('Preview revocation unavailable.', 503);
  return c.body(null, 204);
});

// ── Shared helper ──────────────────────────────────────────────────

/**
 * Resolve the user's sandbox ID via D1 cache → ensureSandbox().
 * Writes the sandbox ID back to D1 if it changed (new creation, or
 * cached ID was stale).  Returns the sandbox ID on success.
 */
async function resolveSandboxId(
  email: string,
  env: AppEnv['Bindings'],
): Promise<string> {
  const row = await env.DB.prepare(
    'SELECT daytona_sandbox_id FROM user_keys WHERE email = ?',
  ).bind(email).first<Pick<UserKeyRow, 'daytona_sandbox_id'>>();

  const cachedId = row?.daytona_sandbox_id ?? null;
  const result: EnsureResult = await ensureSandbox(email, env, cachedId);

  if (result.changed) {
    const update = await env.DB.prepare(
      'UPDATE user_keys SET daytona_sandbox_id = ? WHERE email = ? AND (daytona_sandbox_id IS ? OR daytona_sandbox_id = ?)',
    ).bind(result.id, email, cachedId, result.id).run();
    if (update.meta.changes !== 1) throw new Error('Sandbox binding changed');
  }

  return result.id;
}

/** Clear the cached sandbox ID in D1 for the given email. */
async function clearCachedSandboxId(
  email: string, id: string,
  env: AppEnv['Bindings'],
): Promise<void> {
  const clear = env.DB.prepare(
    'UPDATE user_keys SET daytona_sandbox_id = NULL WHERE email = ? AND daytona_sandbox_id = ?',
  ).bind(email, id);
  await env.DB.batch([clear, env.DB.prepare('DELETE FROM sandbox_import_activity WHERE sandbox_id=?').bind(id)]);
}

/**
 * Look up the user's sandbox WITHOUT side effects (no create, no start).
 * Mirrors the dashboard's passive lookup: verify the cached ID and fall back
 * to exact owner-label discovery. Returns
 * null when the user has no sandbox at all. Use this for read-only status;
 * use resolveSandboxId() when the sandbox must actually be running.
 */
async function lookupSandboxInfo(
  email: string,
  env: AppEnv['Bindings'],
): Promise<SandboxInfo | null> {
  const row = await env.DB.prepare(
    'SELECT daytona_sandbox_id FROM user_keys WHERE email = ?',
  ).bind(email).first<Pick<UserKeyRow, 'daytona_sandbox_id'>>();

  const cachedId = row?.daytona_sandbox_id ?? null;

  return lookupOwnedV2Sandbox(email, env, cachedId);
}

// ── POST /exec ─────────────────────────────────────────────────────

const execRoute = createRoute({
  method: 'post',
  path: '/exec',
  operationId: 'sandboxExec',
  tags: ['Sandbox'],
  summary: 'Execute a command',
  description:
    'Runs a bash command in a sandboxed Linux environment. ' +
    'Requires a personal BayLeaf API key (`sk-bayleaf-...`). Campus Pass does not include sandbox access. ' +
    'The persistent sandbox survives across requests. ' +
    'Commands run with `set -e -o pipefail` and a 120-second timeout. ' +
    'The sandbox is a full Debian-based Linux environment with network access.',
  security: [{ Bearer: [] }],
  request: {
    body: {
      required: true,
      content: {
        'application/json': {
          schema: SandboxExecRequestSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Command output',
      content: {
        'application/json': {
          schema: SandboxExecResponseSchema,
          example: { exitCode: 0, output: '4\n' },
        },
      },
    },
    400: {
      description: 'Missing or invalid `command` field',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
    401: {
      description: 'Missing, invalid, or revoked API key',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
    403: {
      description: 'Sandbox execution requires a personal BayLeaf API key',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
    502: {
      description: 'Sandbox backend failure',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
  },
});

sandboxRoutes.openapi(execRoute, async (c) => {
  const auth = await resolveAuth(c);
  // Auth guard: resolveAuth() returns a pre-built error Response when auth
  // fails — a raw Response, not a typed Hono response.
  if (auth instanceof Response) return auth as any;

  if (auth.isCampusMode || !auth.userEmail) {
    return c.json({
      error: {
        message: 'Sandbox execution requires a personal BayLeaf API key. Provision one free at https://api.bayleaf.dev/.',
        code: 403,
      },
    }, 403);
  }

  const { command, workdir } = c.req.valid('json');

  try {
    const sandboxId = await resolveSandboxId(auth.userEmail, c.env);
    const result = await execCommand(sandboxId, command, workdir, c.env);
    return c.json(result, 200);
  } catch (e) {
    console.error('Sandbox exec error:', e);
    return c.json({
      error: { message: 'Sandbox execution failed. Please try again.', code: 502 },
    }, 502);
  }
}, (result, c) => {
  if (!result.success) {
    // Hook return type is not modeled by the library's generics
    return c.json({
      error: { message: 'Missing required field: command', code: 400 },
    }, 400) as any;
  }
});

// ── GET /files/* ───────────────────────────────────────────────────
// File routes use plain Hono handlers (not .openapi()) because the path
// contains a multi-segment wildcard that @hono/zod-openapi's {param}
// syntax can't capture — it maps to Hono's `:param` which matches only
// one segment. We register the OpenAPI docs manually instead.

sandboxRoutes.openAPIRegistry.registerPath({
  method: 'get',
  path: '/files/{path}',
  operationId: 'sandboxDownloadFile',
  tags: ['Sandbox'],
  summary: 'Download a file',
  description:
    'Downloads a file from the user\'s persistent sandbox by absolute path. ' +
    'Requires a BayLeaf API key (`sk-bayleaf-...`) or sandbox credential; Campus Pass cannot access files (no persistent sandbox). ' +
    'An app token with `sandbox.files.read` may read only under its bound `/home/daytona/bayleaf-apps/<name>/` folders; ' +
    'its use wakes the grantor\'s sandbox and creates one if none exists.',
  security: [{ Bearer: [] }],
  request: {
    params: z.object({
      path: z.string().openapi({
        description: 'Absolute file path inside the sandbox (e.g. `/home/daytona/workspace/output.txt`)',
        example: 'home/daytona/workspace/output.txt',
      }),
    }),
  },
  responses: {
    200: {
      description: 'File contents',
      content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } },
    },
    403: {
      description: 'File access requires a BayLeaf API key, or (insufficient_scope) an app token lacks the scope or the path is outside its bound folders',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
    404: {
      description: 'File not found',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
    502: {
      description: 'Sandbox backend failure',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
  },
});

/**
 * App tokens reach file routes only with a sandbox.files.* scope (checked by the global
 * gate) and only inside their bound ~/bayleaf-apps folders (checked here, on the decoded
 * path, so %2E%2E arrives as `..` and is refused). Other credentials pass straight through.
 */
const fileScope = (scope: GrantScope) => [requireScope(scope), async (c: any, next: () => Promise<void>) => {
  const grant = c.get('inferenceGrant');
  if (grant && !insideSandboxDirs(c.req.path.replace(/^\/sandbox\/files/, ''), storedGrantSandboxDirs(grant)))
    return grantError(c, 'insufficient_scope', 'This app token may only use files inside its bound ~/bayleaf-apps folders.', 403);
  await next();
}] as const;

sandboxRoutes.get('/files/*', ...fileScope('sandbox.files.read'), async (c) => {
  const auth = await resolveAuth(c);
  if (auth instanceof Response) return auth;

  if (auth.isCampusMode || !auth.userEmail) {
    return c.json({
      error: { message: 'File access requires a BayLeaf API key.', code: 403 },
    }, 403);
  }

  // Extract the file path from the URL. c.req.path includes the full path
  // (with the /sandbox mount prefix), e.g. /sandbox/files/home/daytona/...
  const filePath = c.req.path.replace(/^\/sandbox\/files/, '');

  try {
    const sandboxId = await resolveSandboxId(auth.userEmail, c.env);
    const resp = await downloadFile(sandboxId, filePath, c.env);

    if (!resp.ok) {
      const status = resp.status === 404 ? 404 : 502;
      const message = resp.status === 404 ? `File not found: ${filePath}` : 'Failed to download file.';
      return c.json({ error: { message, code: status } }, status as 404 | 502);
    }

    // Binary passthrough: forwarding raw file bytes from the sandbox provider.
    const headers = new Headers(resp.headers);
    headers.set('Access-Control-Allow-Origin', '*');
    return new Response(resp.body, { status: 200, headers });
  } catch (e) {
    console.error('Sandbox file download error:', e);
    return c.json({
      error: { message: 'Failed to access sandbox file.', code: 502 },
    }, 502);
  }
});

// ── PUT /files/* ───────────────────────────────────────────────────

sandboxRoutes.openAPIRegistry.registerPath({
  method: 'put',
  path: '/files/{path}',
  operationId: 'sandboxUploadFile',
  tags: ['Sandbox'],
  summary: 'Upload a file',
  description:
    'Uploads a file to the user\'s persistent sandbox by absolute path. ' +
    'Parent directories are created automatically. ' +
    'Requires a BayLeaf API key (`sk-bayleaf-...`) or sandbox credential. ' +
    'An app token with `sandbox.files.write` may write only under its bound `/home/daytona/bayleaf-apps/<name>/` folders; ' +
    'its use wakes the grantor\'s sandbox and creates one if none exists.',
  security: [{ Bearer: [] }],
  request: {
    params: z.object({
      path: z.string().openapi({
        description: 'Absolute file path inside the sandbox',
        example: 'home/daytona/workspace/input.txt',
      }),
    }),
    body: {
      required: true,
      content: {
        'application/octet-stream': {
          schema: { type: 'string', format: 'binary' },
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Upload confirmation',
      content: {
        'application/json': {
          schema: SandboxUploadResponseSchema,
        },
      },
    },
    400: {
      description: 'Path contains a single quote or control character',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
    403: {
      description: 'File access requires a BayLeaf API key, or (insufficient_scope) an app token lacks the scope or the path is outside its bound folders',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
    502: {
      description: 'Sandbox backend failure',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
  },
});

sandboxRoutes.put('/files/*', ...fileScope('sandbox.files.write'), async (c) => {
  const auth = await resolveAuth(c);
  if (auth instanceof Response) return auth;

  if (auth.isCampusMode || !auth.userEmail) {
    return c.json({
      error: { message: 'File access requires a BayLeaf API key.', code: 403 },
    }, 403);
  }

  const filePath = c.req.path.replace(/^\/sandbox\/files/, '');
  // Refused before resolving the sandbox, so a bad path never wakes compute.
  if (unsafeUploadPath(filePath)) {
    return c.json({
      error: { message: 'Upload paths cannot contain single quotes or control characters.', code: 400 },
    }, 400);
  }

  try {
    const body = await c.req.arrayBuffer();
    const sandboxId = await resolveSandboxId(auth.userEmail, c.env);
    await uploadFile(sandboxId, filePath, body, c.env);

    return c.json({ success: true as const, path: filePath, bytes: body.byteLength }, 200);
  } catch (e) {
    console.error('Sandbox file upload error:', e);
    return c.json({
      error: { message: 'Failed to upload file to sandbox.', code: 502 },
    }, 502);
  }
});

// ── GET / (status) ─────────────────────────────────────────────────
// Registered manually (like the file routes) rather than via .openapi()
// because a createRoute() GET on path '/' collides with the DELETE '/'
// route in the generated OpenAPI spec: @hono/zod-openapi merges same-path
// path-items and drops one method depending on registration order. The
// Hono router itself dispatches both fine (it keys on method+path), so we
// keep a plain .get('/') handler and register the docs by hand.

sandboxRoutes.openAPIRegistry.registerPath({
  method: 'get',
  path: '/',
  operationId: 'sandboxStatus',
  tags: ['Sandbox'],
  summary: 'Get sandbox status',
  description:
    'Reports the current state of the user\'s persistent sandbox without side effects: ' +
    'it does **not** create or start a sandbox. Returns `state: "none"` when no sandbox ' +
    'exists yet (one is created automatically on the first `POST /sandbox/exec`). ' +
    'Requires a BayLeaf API key (`sk-bayleaf-...`); Campus Pass users have no persistent sandbox.',
  security: [{ Bearer: [] }],
  responses: {
    200: {
      description: 'Sandbox status',
      content: {
        'application/json': {
          schema: SandboxStatusResponseSchema,
          example: {
            id: 'a1b2c3d4', state: 'started', cpu: 1, memory: 1, disk: 3,
            autoStopInterval: 15, autoArchiveInterval: 60,
          },
        },
      },
    },
    401: {
      description: 'Missing, invalid, or revoked API key',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
    403: {
      description: 'Sandbox status requires a BayLeaf API key',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
    502: {
      description: 'Sandbox backend failure',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
  },
});

sandboxRoutes.get('/', async (c) => {
  const auth = await resolveAuth(c);
  if (auth instanceof Response) return auth;

  if (auth.isCampusMode || !auth.userEmail) {
    return c.json({
      error: { message: 'Sandbox status requires a BayLeaf API key.', code: 403 },
    }, 403);
  }

  try {
    const sandbox = await lookupSandboxInfo(auth.userEmail, c.env);

    if (!sandbox) {
      return c.json({ id: null, state: 'none' }, 200);
    }

    return c.json({
      id: sandbox.id,
      state: sandbox.state,
      cpu: sandbox.cpu,
      memory: sandbox.memory,
      disk: sandbox.disk,
      autoStopInterval: sandbox.autoStopInterval,
      autoArchiveInterval: sandbox.autoArchiveInterval,
      idlePauseMinutes: sandbox.idlePauseMinutes,
      reservedCpu: sandbox.reservedCpu,
      reservedMemory: sandbox.reservedMemory,
      createdAt: sandbox.createdAt,
      updatedAt: sandbox.updatedAt,
    }, 200);
  } catch (e) {
    console.error('Sandbox status error:', e);
    return c.json({
      error: { message: 'Failed to fetch sandbox status.', code: 502 },
    }, 502);
  }
});

// ── POST /poke ─────────────────────────────────────────────────────

const pokeRoute = createRoute({
  method: 'post',
  path: '/poke',
  operationId: 'sandboxPoke',
  tags: ['Sandbox'],
  summary: 'Keep the sandbox alive',
  description:
    'Refreshes the sandbox\'s inactivity timer so it does not pause when idle ' +
    '(new sandboxes: 1 hour). A paused sandbox resumes with its processes intact; a stopped ' +
    'one wakes from stopped with files kept and processes ended. So a poke both wakes a sleeping sandbox and keeps a running one awake, ' +
    'and is cheaper than a no-op `exec`. With a personal API key it creates a sandbox if none ' +
    'exists; a sandbox credential (its own machine only) or BayLeaf dashboard session never creates one.',
  security: [{ Bearer: [] }, { BrowserSession: [] }] as Record<string, string[]>[],
  responses: {
    200: {
      description: 'Inactivity timer refreshed',
      content: {
        'application/json': {
          schema: SandboxPokeResponseSchema,
          example: { id: 'a1b2c3d4', state: 'started', poked: true },
        },
      },
    },
    401: {
      description: 'Missing, invalid, or revoked API key',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
    403: {
      description: 'Requires an API key, sandbox credential, or same-origin dashboard session',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
    404: {
      description: 'No sandbox exists (sandbox credentials and dashboard sessions never create one)',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
    409: {
      description: 'The sandbox cannot wake now (for example, a competing stop); retry when stable',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
    502: {
      description: 'Sandbox backend failure',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
  },
});

sandboxRoutes.openapi(pokeRoute, async (c) => {
  const owner = await machineOwner(c);
  if (owner instanceof Response) return owner as any;

  try {
    // Guest credentials and dashboard sessions wake only an existing machine
    // (guests only their own); a personal key keeps poke's create-capable path.
    if (owner.boundId || owner.session) {
      const existing = await ownedMachine(owner, c.env);
      if (!existing) return c.json({ error: { message: 'No sandbox found.', code: 404 } }, 404) as any;
      await wakeOwnedSandbox(existing, owner.email, c.env);
      return c.json({ id: existing.id, state: 'started', poked: true as const }, 200);
    }
    // ensureSandbox() (via resolveSandboxId) starts a stopped/archived sandbox
    // and waits for 'started'. That lifecycle change already counts as activity;
    // refreshActivity() then resets the timer for an already-running sandbox.
    const sandboxId = await resolveSandboxId(owner.email, c.env);
    await refreshActivity(sandboxId, c.env);
    return c.json({ id: sandboxId, state: 'started', poked: true as const }, 200);
  } catch (e) {
    if (e instanceof SandboxGoneError) return c.json({ error: { message: 'No sandbox found.', code: 404 } }, 404) as any;
    if (e instanceof SandboxStateError) return c.json({ error: { message: e.message, code: 409 } }, 409) as any;
    console.error('Sandbox poke error:', e);
    return c.json({
      error: { message: 'Failed to poke sandbox.', code: 502 },
    }, 502);
  }
});

// ── POST /pause, POST /stop ────────────────────────────────────────
// Owner machine controls, matching Lathe's pause/stop. The guest-held sandbox
// credential may use them too: an agent that can already rm -rf the workspace
// gains nothing dangerous from rebooting it, and may need to ("die to live
// another day"). A stop from inside ends the caller before the response.

interface MachineOwner {
  email: string;
  /** Set for the guest-held sandbox credential: it may act only on its own machine. */
  boundId?: string;
  session?: true;
}

async function machineOwner(c: any): Promise<MachineOwner | Response> {
  // A supplied credential takes precedence over cookies, including bad keys.
  if (c.req.header('Authorization')) {
    const auth = await resolveAuth(c);
    if (auth instanceof Response) return auth;
    if ((auth.credential !== 'key' && auth.credential !== 'sandbox') || !auth.userEmail) {
      return c.json({ error: { message: 'Use your BayLeaf API key, sandbox credential, or the API dashboard.', code: 403 } }, 403);
    }
    // authenticateSandboxCredential verified this row's machine is the credential's.
    const boundId = auth.credential === 'sandbox' ? auth.userKeyRow?.daytona_sandbox_id ?? undefined : undefined;
    if (auth.credential === 'sandbox' && !boundId) return c.json({ error: { message: 'Invalid or revoked sandbox access.', code: 401 } }, 401);
    return { email: auth.userEmail, boundId };
  }
  const session = await getSession(c);
  if (!session) return c.json({ error: { message: 'Unauthorized', code: 401 } }, 401);
  if (c.req.header('Origin') !== new URL(c.req.url).origin) {
    return c.json({ error: { message: 'Submit from the BayLeaf dashboard.', code: 403 } }, 403);
  }
  return { email: session.email, session: true };
}

/** The owner's machine without creating one. A guest credential never falls back to label discovery. */
async function ownedMachine(owner: MachineOwner, env: AppEnv['Bindings']): Promise<SandboxInfo | null> {
  if (owner.boundId) {
    const m = await getV2Sandbox(owner.boundId, env);
    return m && m.labels?.[env.DAYTONA_DEPLOYMENT_LABEL] === owner.email ? m : null;
  }
  const row = await env.DB.prepare(
    'SELECT daytona_sandbox_id FROM user_keys WHERE email = ?',
  ).bind(owner.email).first<Pick<UserKeyRow, 'daytona_sandbox_id'>>();
  return lookupOwnedV2Sandbox(owner.email, env, row?.daytona_sandbox_id);
}

/**
 * A full stop ends managed apps; retire their ready records so status and Open
 * do not trust them. Carries the stopped machine's ID: the controller acts only
 * while that machine is still stopped, so a late notice never touches a newer boot.
 */
async function retireStoppedApps(email: string, sandboxId: string, env: AppEnv['Bindings']): Promise<void> {
  if (!env.SANDBOX_BROWSER) return;
  try {
    const stub = env.SANDBOX_BROWSER.get(env.SANDBOX_BROWSER.idFromName(email));
    const r = await stub.fetch('https://controller/machine-stopped', {
      method: 'POST', headers: { 'X-BayLeaf-Owner': email, 'X-BayLeaf-Sandbox': sandboxId },
    });
    await r.body?.cancel();
    if (!r.ok) console.error(`Managed app retirement after stop returned ${r.status}`);
  } catch (e) {
    console.error('Managed app retirement after stop failed:', e instanceof Error ? e.message : 'unknown');
  }
}

const standbyResponses = (verb: string) => ({
  200: { description: `Sandbox ${verb} or already in standby`, content: { 'application/json': { schema: SandboxStandbyResponseSchema } } },
  401: { description: 'Missing, invalid, or revoked credential', content: { 'application/json': { schema: ApiErrorSchema } } },
  403: { description: 'Requires an API key, sandbox credential, or same-origin dashboard session', content: { 'application/json': { schema: ApiErrorSchema } } },
  404: { description: 'No sandbox exists', content: { 'application/json': { schema: ApiErrorSchema } } },
  409: { description: 'The sandbox is mid-transition or otherwise cannot change now; retry when stable', content: { 'application/json': { schema: ApiErrorSchema } } },
  502: { description: 'Sandbox backend failure', content: { 'application/json': { schema: ApiErrorSchema } } },
});

const pauseRoute = createRoute({
  method: 'post', path: '/pause', operationId: 'sandboxPause', tags: ['Sandbox'],
  summary: 'Pause sandbox',
  description:
    'Pauses the owner\'s sandbox now. Disk, memory and running processes are kept, but work ' +
    'freezes until the next wake (`POST /sandbox/poke`, `exec`, a file operation, or a Chat tool call). ' +
    'Never creates or wakes a machine; an already paused or stopped sandbox is left as is. ' +
    'API key, the machine\'s own sandbox credential, or a BayLeaf dashboard session; app tokens and Campus Pass are refused. ' +
    'Called from inside the sandbox, stop ends its caller and pause freezes it, so the response may never arrive.',
  security: [{ Bearer: [] }, { BrowserSession: [] }] as Record<string, string[]>[],
  responses: standbyResponses('paused'),
});

const stopRoute = createRoute({
  method: 'post', path: '/stop', operationId: 'sandboxStop', tags: ['Sandbox'],
  summary: 'Stop sandbox',
  description:
    'Stops the owner\'s sandbox. Disk files and settings are kept; running processes, memory and ' +
    'interpreter state are lost across Chat, managed apps and API use. The next wake boots it fresh, ' +
    'so stop and wake is how to reboot a stuck machine without deleting it. A paused sandbox briefly ' +
    'resumes so Daytona can stop it. Does not need a working guest shell. Never creates a machine. ' +
    'API key, the machine\'s own sandbox credential, or a BayLeaf dashboard session; app tokens and Campus Pass are refused. ' +
    'Called from inside the sandbox, stop ends its caller and pause freezes it, so the response may never arrive.',
  security: [{ Bearer: [] }, { BrowserSession: [] }] as Record<string, string[]>[],
  responses: standbyResponses('stopped'),
});

async function standby(c: any, action: StandbyAction) {
  c.header('Cache-Control', 'no-store');
  const owner = await machineOwner(c);
  if (owner instanceof Response) return owner;
  try {
    const sandbox = await ownedMachine(owner, c.env);
    if (!sandbox) return c.json({ error: { message: 'No sandbox found.', code: 404 } }, 404);
    const result = await standbySandbox(sandbox, action, owner.email, c.env);
    // Also on an already-stopped retry, so a missed notice reconciles.
    if (result.state === 'stopped') await retireStoppedApps(owner.email, result.id, c.env);
    return c.json(result, 200);
  } catch (e) {
    if (e instanceof SandboxGoneError) return c.json({ error: { message: 'No sandbox found.', code: 404 } }, 404);
    if (e instanceof SandboxStateError) return c.json({ error: { message: e.message, code: 409 } }, 409);
    console.error(`Sandbox ${action} error:`, e);
    return c.json({ error: { message: `Failed to ${action} sandbox.`, code: 502 } }, 502);
  }
}

sandboxRoutes.openapi(pauseRoute, (c) => standby(c, 'pause'));
sandboxRoutes.openapi(stopRoute, (c) => standby(c, 'stop'));

// ── DELETE / ───────────────────────────────────────────────────────

const deleteSandboxRoute = createRoute({
  method: 'delete',
  path: '/',
  operationId: 'sandboxDelete',
  tags: ['Sandbox'],
  summary: 'Destroy sandbox',
  description:
    'Permanently destroys the user\'s persistent sandbox and all its data. This is irreversible.',
  security: [{ Bearer: [] }],
  responses: {
    200: {
      description: 'Deletion result',
      content: {
        'application/json': {
          schema: SandboxDeleteResponseSchema,
        },
      },
    },
    401: {
      description: 'Missing, invalid, or revoked API key',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
    502: {
      description: 'Sandbox backend failure',
      content: { 'application/json': { schema: ApiErrorSchema } },
    },
  },
});

sandboxRoutes.openapi(deleteSandboxRoute, async (c) => {
  let email: string | null = null;

  const auth = await resolveAuth(c);
  if (!(auth instanceof Response) && auth.userEmail) {
    email = auth.userEmail;
  }

  if (!email) {
    const session = await getSession(c);
    if (session) email = session.email;
  }

  if (!email) {
    return c.json({ error: { message: 'Unauthorized', code: 401 } }, 401);
  }

  try {
    const row = await c.env.DB.prepare(
      'SELECT daytona_sandbox_id FROM user_keys WHERE email = ?',
    ).bind(email).first<Pick<UserKeyRow, 'daytona_sandbox_id'>>();

    const sandboxId = (await lookupOwnedV2Sandbox(email, c.env, row?.daytona_sandbox_id))?.id;

    if (!sandboxId) {
      return c.json({ success: true as const, message: 'No sandbox found.' }, 200);
    }

    await deleteSandbox(sandboxId, c.env);
    await clearCachedSandboxId(email, sandboxId, c.env);
    return c.json({ success: true as const, message: 'Sandbox deleted.' }, 200);
  } catch (e) {
    console.error('Sandbox delete error:', e);
    return c.json({
      error: { message: 'Failed to delete sandbox.', code: 502 },
    }, 502);
  }
});
