# BayLeaf Sandboxes dashboard

The [public home](https://sandbox.bayleaf.dev/) lists OpenCode Web, code-server,
JupyterLab, dufs, ttyd and [Desktop](../api/DESKTOP.md). Managed app links are
private to the signed-in owner. The hero is decorative; Desktop launches from
its card in a new tab. OpenCode Web and desktop OpenChamber run OpenCode, so
project files, instructions and skills transfer. OpenCode Web shares the API
account’s allowance, but its conversation history and settings stay in the
sandbox. See [Getting Started](../GETTING-STARTED.md) and
[sandbox sizing and retention](../api/RETENTION.md#code-sandbox-daytona).

Hosted OpenChamber, Nanobot and CollabMD are retired; existing files were
preserved. See [rollout evidence](evidence/rollout.md) for previous revisions.
Stop app revokes access first and attempts process cleanup without waking the
sandbox. Detached jobs may survive; sibling apps are unaffected.

## Managed-service seams

- `api/src/serviceDefs.ts` provides orchestration metadata: service ID, state root,
  reserved port, preview slot, credential requirement, memory floor and diagnostic
  allowlists. It does not duplicate Python's installation or health logic.
- `api/scripts/browser-setup.py` provides named per-app install, configure, launch,
  bootstrap and health functions, selected through `SERVICES`. Shared locks,
  atomic state, verified archive checks and process identities stay common.
- `sandbox/services.ts` provides card copy, labels and errors. Services show
  steps and elapsed time.
- The owner controller stores each app under `operation/<service>`. The retired
  OpenChamber record under the unnamed `operation` key is never read. A central scheduler owns the single
  Durable Object alarm, including independent link expiries and revocation retries.
  One setup may be opening per owner. Another service's start/restart returns
  `409 service_busy`, with no borrowed operation ID and no implicit queued job.
  Status remains independently readable. Each short provider callback is serialized,
  not the entire alarm-spanning setup. Ambiguous machine-creation intent is persisted
  owner-wide; an absent result cannot trigger another service's duplicate create.

dufs tested the third-service seam: registry entries, Python adapters and UI copy,
plus isolation/readiness tests. The common archive installer gained asset naming
and layout callbacks for dufs's flat musl archive. No new DO, controller/gateway
branch, login authority or synchronous installation route was needed. dufs serves
`~/workspace`, with browsing, upload/download, text editing, deletion, search,
archive download and hashes; outside-root symlinks stay disabled.

## Boundaries

- `worker.js`: same-origin browser routes and host-only cookies. No provider
  credentials, user API keys, D1 access or general-purpose proxy.
- `page.tsx`: public overview and authenticated service cards with setup progress.
- API `SandboxManagement` named Worker entrypoint: session issuance/validation,
  a fixed managed-service allowlist, and access to the existing owner-scoped
  lifecycle controller. It is not mounted as a public HTTP route.
- API OIDC remains the identity authority. A two-host browser proof binds the
  login to both the initiating Sandboxes browser and the API browser. A short-lived
  single-use code is exchanged over the private binding; return destinations are
  fixed. Cookies never use a shared parent domain.
- Applications run on isolated preview origins, never on the
  dashboard origin. The API dashboard retains key management, machine status,
  keep-alive and destructive deletion. All managed apps and their management
  controls remain owner-only. Generic public/private preview API capability is
  separate and unchanged.

Successful sign-in schedules one bounded best-effort wake of **existing** compute.
If it is running, sign-in refreshes its activity timestamp. This counts as
recorded activity under the existing inactivity policy. Provider outages do not
block sign-in or cause replacement machines. Setup is the deliberate action that
can create compute and install/start an application. Page reloads and status
polling never wake compute or refresh activity.

Wake uses the existing owner's serialized controller queue. A pause preserves
processes; a stop ends them. Managed app readiness and preview link validity
are separate from the sandbox lifecycle.

Signing out here revokes the Sandboxes session only. API and application preview
sessions remain separate. No inference-content retention changes are involved;
workspace files and histories still persist under the existing sandbox policy.

## Local qualification

```sh
node sandbox/test-worker.mjs
cd api
node scripts/harness-service-sessions.mjs
npm run test:sandbox-browser
npx tsc --noEmit
```

These use synthetic identities/providers. They do not qualify live CILogon,
production bindings, or actual app installation.

Local code-server qualification, 2026-10-09: 21 Python installer tests, 21 workerd
lifecycle checks, creation-policy/rendering tests, service-session/adapter checks,
35 preview-security checks plus five fixture tests, and TypeScript passed. Local
browser inspection exercised the two cards, mobile layout, and busy/retry message.
Verified behavior includes independent expiry/restart, central alarm retention,
pause and resume behavior, ambiguous creation, no editor key upload, and
passive reconciliation of legacy shorter preview deadlines.

Review-fix/dufs qualification, 2026-10-09: 24 Python installer checks and 25
workerd lifecycle checks passed, including fake-clock due-time scheduling,
401/403 correction/retry, ambiguous response/transport outcomes, archive symlink
chains and size bounds, inherited-key stripping, dufs on a 1-GiB machine, private
binding, three coexisting links and isolated restart. Session-binding, dashboard,
35 preview-security/five fixture checks and TypeScript also passed. These remain
synthetic tests; real Linux descendant cleanup and live app use need qualification.

For a synthetic interactive preview (no real login or compute):
`cd api && node scripts/preview-sandbox-status.mjs`, then open
`http://127.0.0.1:8766`. Its identity and ready application URL are fixtures.

For previous runs, see [rollout evidence](evidence/rollout.md).

## Rollout

This is a coordinated two-Worker change. With approval:

1. Apply the service-session D1 migration using the API's existing database.
2. Deploy the API with its named `SandboxManagement` entrypoint.
3. Deploy `sandbox/wrangler.jsonc` using the existing root command.
4. Verify anonymous desktop/mobile presentation; sign-in return; session-only
   wake; setup/resume/repair; private application access; and low-level API links.
5. Record Worker versions and live qualification in `evidence/rollout.md`. Commit/push separately
   only when requested.

If the frontend must be rolled back, redeploy its previous version first. Do not
remove the API entrypoint while the new frontend still depends on it. The new
tables can remain inert; no destructive schema rollback is needed.

## Shell (ttyd)

The sixth managed card opens a writable shell in the shared `~/workspace`.
Its service ID is `ttyd`, private port 8794, slot `__ttyd`. No inference key is
uploaded. Each connection gets a new shell; disconnecting ends that shell.
See [`api/SANDBOX-BROWSER.md`](../api/SANDBOX-BROWSER.md#shell-ttyd)
for the verified binary pin, Basic-auth/origin boundary and qualification.
Deploy API first, then this dashboard; no migration or plugin release is needed.
