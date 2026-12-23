# API service operations

## Post-quantum migration

Keep outbound TLS negotiation automatic. Cloudflare's
[Post-quantum hybrid requirement](https://developers.cloudflare.com/ssl/origin-configuration/automatic-key-exchange/)
also applies to Worker `fetch()` calls. Incompatible hosts can return HTTP 525.
Before enforcing it, test login, Standard and Sealed inference, sandbox control
and data paths, and web tools from non-production Workers with the same policy.
Include dynamic sandbox toolbox and Tinfoil enclave hosts. To roll back, remove
the requirement and restore the previous negotiation settings.

Separately test streaming and non-streaming responses through the
[EHBP](https://docs.tinfoil.sh/resources/ehbp) relay with X25519 and hybrid
MLKEM768-X25519 encapsulations. Hybrid support depends on both client and
verified enclave. V3, TLS negotiation and attestation signatures alone cannot
establish which format a request used. See [endpoint observations](evidence/2026-12-22-api-history.md#tls-endpoint-checks).

## Maintenance keys

**Operator maintenance keys** live in `api/.env` (gitignored), separate from the
Worker's secrets: `OPENROUTER_MAINTENANCE_KEY` and `DAYTONA_MAINTENANCE_KEY`.
The Daytona key is a project API key for the same project as the Worker's
`DAYTONA_API_KEY`, on `https://api.daytona.com` (v2), with no expiry. It
can read, create, pause, wake, delete and Toolbox-exec into any user's sandbox,
and read their Daytona Secrets: standing operator access to user files. Read-only
inventory and diagnosis (labels stripped from output) need no approval; any state
change, Toolbox access or deletion needs the operator's explicit approval each
time. Daytona does not return deleted sandboxes from search, and audit logs are
not on BayLeaf's plan, so record IDs and timestamps before acting. Never copy it
into a Worker, the sandbox plugin or any committed file. `.dev.vars`'
`DAYTONA_API_KEY` is a stale pre-v2 key (401).

## First-party telemetry integration

The separate `telemetry.bayleaf.dev` collector receives anonymous-root browser
arrivals and aggregate scheduler reports from `src/telemetry.ts`. Production
`BROWSER_ARRIVALS_ENABLED` and `TELEMETRY_ENABLED` are enabled. Private dashboard
pages have no arrival client. Source write tokens are separate from collector read
authority; delivery is bounded and must not block API or cleanup work. No inference
content or per-request Sealed metadata is collected. Ordinary scheduled deletion
report verification remains pending; see `../telemetry/qualification/rollout.md`.

`src/utils/campus-networks.json` is the canonical range list shared with the
collector's browser-only coarse network classifier. The API matcher supports
`CAMPUS_IP_RANGES=@ucsc` and explicit CIDR lists; unknown aliases fail closed.
The checked-in and deployed config use the alias. No raw address is stored
in telemetry. Read [telemetry rules](../telemetry/AGENTS.md) before changing these contracts.

## Account activity

Migration 0017 introduces independent `users(email, created_at, last_active_at)`
with UTC epoch timestamps. `userActivity.ts` coalesces authenticated activity by
UTC day, using joined activity in existing auth reads to avoid redundant writes.
Browser login may establish a user without a key. Key revocation/reissuance must
not reset account age or imply sandbox/user deletion. Historical last activity is
NULL, never fabricated. Activity preparation and account retirement are separate.
See `RETENTION.md` and `npm run test:user-activity`.

Migration 0018 and `userRetention.ts` add a disabled-by-default
18-calendar-month daily reaper. `USER_RETENTION_MODE=dry-run` is non-mutating;
`delete` retires local accounts/keys atomically and retries captured provider
revocations through an identity-free outbox. Holds/exemptions and resource
dependencies are checked inside the D1 transaction. Read `RETENTION.md` before
rollout. Test with `npm run test:user-retention`. Do not enable deletion without
operator approval. Production uses `USER_RETENTION_MODE=delete`.

## Daily sandbox inactivity reaper

`src/sandboxReaper.ts` owns the 30-day inactivity sweep at 08:17 UTC, distinct
from hourly preview/grant cleanup. Production deletion is enabled and requires
`SANDBOX_REAPER_MODE=delete` and `DAYTONA_V2_REAPER_DELETE=true`.
Read `RETENTION.md`
before enabling it or performing initial overdue cleanup. Uses only Daytona
control-plane metadata, exact deployment-label ownership, complete paginated
discovery, fresh activity/state checks, and verified deletion before clearing
cached IDs. Never wake compute or renew activity during cleanup.
The exact configured-deployment
owner `probe@bayleaf.dev` is exempt from this sandbox inactivity sweep so an
existence monitor can remain passive indefinitely. No general exemption label,
keepalive, account-retention change, or automatic recreation is introduced.
The separate active wake canary uses operator-only `POST /sandbox/probe/{pause,wake}`
with the existing dedicated ordinary key. It verifies exact owner, requires the
previously observed fixture ID and a standby state before waking, and never
creates a machine. The probe pins the final pause to the same fixture. This
internal operation is outside the public OpenAPI surface. See
[`../chat/probe/README.md`](../chat/probe/README.md) for rollout state.
`npm run test:sandbox-reaper` is credential-free. Keep Observability disabled.

## Browser sandbox lifecycle

Read [SANDBOX-BROWSER.md](SANDBOX-BROWSER.md) for rollout gates.
`BROWSER_SANDBOX_ENABLED=true`.

The dedicated `sandbox/`
dashboard owns managed-service controls; the API dashboard retains low-level
machine controls. `src/sandboxBrowser.ts` exports an owner-scoped Durable
Object, `routes/sandboxBrowser.ts` exposes session-only access revoke/rotate, and
`scripts/browser-setup.py` is the embedded versioned Linux installer. Migration
0013 binds managed preview generations to the current owner's key fingerprint.
No personalized hostname or second workspace is created.

Read [SANDBOX-CREDENTIALS.md](SANDBOX-CREDENTIALS.md) for #90 and verify rollout before assuming deployment.
Migration 0015 separates sandbox verifier metadata and account-generation sessions
from ordinary-key validity. `sandboxCredentials.ts` owns custody/lifecycle; provider
mint/heal remains in `provision.ts`. Managed gateway `owner_key_hash` now contains
the sandbox credential ID. Do not restore ordinary-key checks in these paths.

`SandboxManagement` (`src/serviceSessions.ts`) is a named private Worker RPC
entrypoint for the Sandboxes frontend. Migration 0014 stores hashed, revocable
24-hour sessions and short-lived two-host login transactions. The existing API
OIDC authority remains canonical; never broaden cookies or mount the RPC as an
unprotected HTTP route. Successful explicit login wakes/pokes existing compute
through the controller's queue without creating a machine or installing apps.
All GET/status reads stay passive. See `sandbox/README.md` and `RETENTION.md`.

`sandbox-plugin/` is a Git submodule of `bayleaf-ucsc/opencode-sandbox` and owns
the plugin and its canonical `skills/`. `scripts/build-sandbox-plugin.py` derives
the remote-config Git pin from its clean checkout. Push plugin changes before
deploying the Worker; the main repo's submodule update can remain uncommitted
during production evaluation. The build refuses a checkout behind or diverged
from the recorded pointer (run `git submodule update` after pulling). Skills register directly from the installed V2
package. See `sandbox-plugin/README.md`.

GET status must never call Toolbox, start compute, refresh activity, or install
anything. Setup alarms have a bounded deadline; owner-edited breadcrumbs are
diagnostics, never authorization. The controller never stops the shared machine
at browser expiry. Do not use the legacy `ensureSandbox` lookup-failure behavior
as a creation decision. Python source imports require the `.py` text loader in
both Wrangler and esbuild harnesses. `npm run test:sandbox-browser` runs the
installer failure tests and synthetic workerd/D1/DO lifecycle checks.

Browser links last up to 24 hours without
continue/stop actions or a work-session extension ritual. Link expiry does not
kill local applications. Installer layout v2 replaces the prior expiry-killing
supervisor on the next deliberate setup, not by waking users' machines.
`createV2Sandbox` in `daytonaV2.ts` gives both creation paths 1 reserved vCPU
(burst to 2), 2 GiB RAM, a 10 GiB disk cap, and a one-hour idle pause.
The daily reaper owns inactivity retention. Existing machines are not resized.
Sleeping-link owner resume is deferred to issue #85.

OpenCode Web (`opencode-web`) is the sole managed agent interface; desktop
OpenChamber remains the recommended desktop app. `SERVICE_DEFS.openchamber`
(slot `__browser`, port 3100) and its installer adapter are removed; legacy
`__browser` slot links fail closed. The ordinary-key `GET /sandbox/browser/status`
and `POST /sandbox/browser/{start,restart,stop}` routes are gone; only browser-session
`POST /sandbox/browser/access/{revoke,rotate}` remain for the API dashboard. Public
previews are no longer framable by a hosted OpenChamber origin. Existing files and
histories under `~/.local/share/bayleaf/browser` are preserved; running processes
end at the next sleep; no sandbox is woken. See `SANDBOX-BROWSER.md`.

All remaining managed apps
use private owner-authenticated gateways. Existing user documents and collaboration
sidecars are not deleted. `COLLABMD.md` preserves historical deployment evidence.
Generic public/private preview API capability remains unchanged. Owner-authorized
Stop app still revokes access before cleanup, never wakes sleeping compute, reports
partial cleanup honestly and does not promise to terminate detached jobs.

`SERVICE_DEFS.desktop` uses
`driver: 'computeruse'`: Toolbox `/computeruse/start|status|stop` instead of the
installer, never sandbox creation, a fixed private `__desktop` slot (x11vnc has
no password) and a registry-fixed noVNC landing path that the gateway's login
callback also uses. Stop revokes first and never wakes a paused machine.
Read `DESKTOP.md` first.

## Computer use

`routes/computer.ts` mounts `/sandbox/computer/*`, with exact contracts in
`schemas.ts`. Read `COMPUTER-USE.md` for design, exposure decisions and qualification.
These methods never create/start/wake compute or start Desktop. `computerUse.ts`
owns Toolbox forwarding, generation handles and the no-op floor-control seam.
The sole non-`/computeruse/*` Toolbox operation is a constant read-only process
probe of boot ID, Xfce session PID and process starttime, at session open and in
parallel with each screenshot. Never interpolate caller input into that command.
Screenshot bodies stream through without caching/logging; local error handlers
must keep content-bearing exceptions away from the generic Worker logger.
Run `npm run test:computer` and `npm run test:docs`. No adapter parity is claimed.

## Transient preview gateway

Read [PREVIEWS.md](PREVIEWS.md) before changing this service (#71, #72).
`PREVIEWS_ENABLED=true`.
`POST /previews/registrations` and its DELETE counterpart accept only
the single Lathe installation's `PREVIEWS_INSTALLATION_KEY` Worker Secret.
Lathe registration requires `access: public | private`; the Worker enforces the
requested policy and returns `url` and `expires_at`. The issue #86 revision
also accepts optional registration-scoped `upstream_headers` in either access mode
and acknowledges nonempty dictionaries with exact `upstream_headers_applied: true`.
Destination and headers share the existing encrypted field; see `PREVIEWS.md`
for validation, credential exclusions, rotation and rollout evidence. Under #118 (Lathe
preview-wrapper contract revision 2) the gateway forwards every non-reserved
browser header on same-origin app requests instead of an allowlist, and passes
small app error bodies unless they name the upstream; see PREVIEWS.md. Lathe supplies no slot,
so each registration is an independent lease. `POST /sandbox/expose` and
`DELETE /sandbox/expose/{slot}` accept only the caller's normal BayLeaf user key
and retain port-based replacement. No model-provided owner is accepted.

Preview-host dispatch precedes all API CORS and routes. The broker uses the
existing API browser login plus a two-host transaction proof. Migration 0007
stores encrypted upstream credentials, permanent owner-name reservations,
installation-subject mappings, and expiring login transactions. The hourly
scheduled handler removes expired registrations/flows when enabled.

`npm run test:previews` is the local workerd/D1/Durable Object security harness.
The gateway supports WebSockets with active expiry/revocation and server-set app
cookies with host/generation isolation. Ordinary workers and same-origin frames
are permitted, including service workers on fresh `{cruzid}-{access}-{nonce}` origins.
There are no stable aliases or visible ports. Migration 0009 queues retired
hostnames atomically for socket invalidation.

### Diagnostics

`routes/diagnostics.ts` (#113) serves owner-only snapshots at
`/diagnostics/proxies` and `/diagnostics/inboxes` on the API identity origin.
Existing browser sign-in returns directly there, not through the main dashboard's
provider-key healing. No new auth authority, inference credentials, application
probe, compute wake, lifecycle control or anonymous private-page arrival script.
Preserve Inboxes account-generation isolation; the pilot-owner setting is empty
for authenticated community access. Public apex explanations and
generic preview recovery share `templates/diagnostics.ts`; new arrival switches
require explicit approval. See [previews](PREVIEWS.md), [Inboxes](../inbox/DESIGN.md),
[browser telemetry](../telemetry/browser/README.md) and
[diagnostic qualification](../telemetry/qualification/diagnostics.md) for
production evidence. Invalid Daytona destinations can redirect browser user agents to
external provider login; the gateway correctly blocks that with 502 in either
access mode. Do not mistake the generic error text for proof of owner-gate denial.

## Rooms owner facade

`ROOMS_ENABLED` is `"true"`. `routes/rooms.ts`
mounts `/rooms` (OpenAPI tag `Rooms`) and relays to the separate `bayleaf-rooms`
Worker's `RoomManagement` RPC over the `ROOMS` service binding, on the Inboxes
pattern: disabled 404 before auth, auth before Zod, 4 KiB bodies, owner identity is
`account_generation`, no inference provisioning, inert exports. Read
[Rooms design](../rooms/DESIGN.md) first. Ordinary keys, sandbox credentials and the account-wide
`rooms.read`/`rooms.manage` app-token scopes own rooms (`SCOPES.md`); Campus Pass
does not. The dashboard card uses session-only `/dashboard/rooms` endpoints (list,
set end 90 days ahead, delete), hidden from the spec; it never shows `rk_` secrets.
Migration `0023` adds `room_retirements`, written with identity deletion; the daily
account-retention run retries `ROOMS.retireOwner`, which works while disabled.
Docs: `/docs/rooms.md` (participant contract), the `bayleaf-rooms` desktop skill,
`llms.txt` and `apiReference.ts`. Hosted sandboxes get the plugin's skill when the
setup request carries `rooms_enabled`. Deploy order: Rooms Worker, then `0023`,
then the API. Run `npm run test:rooms` and `npm run test:docs`.

## HF artifact gateway

`routes/hf.ts` serves approved Hugging Face model artifacts
keylessly and read-only under `/hf`, Hub-shaped for Transformers.js. It mirrors
ahead of time, never proxies: the hourly cron (`hfMirror.ts`) copies approved
blobs into R2 (`HF_ARTIFACTS`) keyed by SHA-256, and downloads never contact
Hugging Face. `HF_TOKEN` is read-only and sent only to `huggingface.co`, never on
a download path. R2 holds only public artifacts, never request content.
`HF_GATEWAY_ENABLED` is the kill switch. Read [HF-GATEWAY.md](HF-GATEWAY.md) before changing
this facet; run `npm run test:hf` and `npm run test:docs`.
