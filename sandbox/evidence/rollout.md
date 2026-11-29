# Sandboxes rollout evidence

Historical records. Original relative paths refer to [`../README.md`](../README.md).

**Hosted OpenChamber retired in the 2026-11-28 revision (deployed 2026-11-28: API `74b94721`, Sandboxes `d3711627`, plugin `d4f8ae0`):**
OpenCode Web is the only managed agent card. The API no longer defines the
`openchamber` service, its `__browser` slot or reserved port 3100; legacy links
fail closed at the gateway and `/services/openchamber/*` returns 400. The public
ordinary-key `/sandbox/browser/{status,start,restart,stop}` routes, which drove
only OpenChamber, are removed. Existing OpenChamber files and histories under
`~/.local/share/bayleaf/browser` are not deleted, and no user sandbox is woken or
modified by the rollout; a still-running OpenChamber process survives a pause
and ends on stop, deletion or process exit. Rationale: the sandbox should feel like a small cloud workspace, not
a second desktop. Desktop OpenChamber is the full experience, and lighter services
launch faster and permit smaller sandboxes later. Shrinking the 2 GiB creation
size is a separate, measured follow-up: OpenCode Web and code-server still declare
2 GiB floors.

**2026-10-24 hero simplification deployed:** Worker
`ba7930bf-2a1b-43f2-8b38-ea7a1e648481`. Public-root readback confirmed the static
illustration and OpenChamber-first guidance, with no hero connection controls.

**Nanobot and CollabMD retired 2026-11-04 Pacific; deployed:** neither is a supported
managed app. Existing user files and collaboration sidecars are not deleted.
[`api/COLLABMD.md`](../../api/COLLABMD.md) preserves historical deployment evidence.
API `16453c35-0daf-4909-93b3-4cc44088f0f0` and Sandboxes
`c004e183-59a2-423c-963c-4409b1a50b64` are active at 100%. Public home and API
guidance readbacks confirm removal; synthetic lifecycle tests cover legacy-slot
denial. No user sandbox was woken, restarted or modified for this rollout.
Owner-authorized Stop app remains available: revoke access first, attempt process
cleanup without waking compute, and report pending cleanup separately. Detached
jobs may survive; stopping one app does not stop sibling apps or the sandbox.

The public home explains the shared workspace and available managed services.
Signed-in owners can manage OpenCode Web, code-server,
JupyterLab, dufs and ttyd. They use the same sandbox files; all
retain an owner-authenticated private gateway. A Desktop card (Daytona's noVNC,
private, no VNC password; deployed 2026-10-24) is described in
[`api/DESKTOP.md`](../../api/DESKTOP.md). The hero's small desktop illustration is
decorative only, signed in or out: no login, launch control, or live connection.
OpenCode Web is the sandbox's agent surface; desktop OpenChamber runs the same
OpenCode underneath, so project instructions and skills transfer when users take
the desktop step. Desktop is an optional fallback
for graphical computer-use tasks, launched deliberately
from its card and opened in a separate tab. The page CSP permits no frames.
The existing embed adapter/gateway capability remains available but is not used
by this page.

**OpenCode Web deployed 2026-11-23:** initially a second AI agent card, alongside
OpenChamber, and the only one since that retirement. It shares project files and the BayLeaf allowance, but not agent
conversations or app settings. It uses the existing private gateway and managed
setup/stop lifecycle. Current sizing and retention are documented in
[`api/RETENTION.md`](../../api/RETENTION.md).

Dashboard redesign, 2026-10-12 (local only): the public overview and signed-in
directory now introduce the shared cloud computer before its apps. Grouped rows
show upstream project URLs, familiar-first names, and compact Open controls.
App guidance is separate from contextual setup/repair diagnostics; retention is
visible outside disclosures. Adapter and executable rendering/state tests,
TypeScript, and diff checks passed. Synthetic desktop launch reached ready and
the public mobile layout was visually inspected. No real login, app installation,
or production deployment was performed. `redesign-preview.html` remains the
static design reference.

Local qualification, 2026-10-08: the actual two-Worker handoff, broker security,
browser adapter, installer/lifecycle, progress animation, preview-security and
temporary-token regressions passed, along with API TypeScript checks. Synthetic
browser setup reached ready. Production compute setup remains for owner evaluation.

## Rollout

### Dashboard redesign: deployed 2026-10-12

With approval, deployed Sandboxes Worker
`7b79f11e-03e5-4598-8c40-ab7973e08813`. Live public browser inspection
confirmed the new orientation, grouped directory, upstream links, and retention
warning. No API/plugin deployment or sandbox restart was needed. Production
authenticated app interaction remains owner evaluation.

### code-server and dufs additions: deployed 2026-10-09

Deployed with approval, API first: `bc025e0d-bec5-4f51-b1db-c79e4fdaf3fc`,
then Sandboxes `5ca9bc28-17e2-4a87-9eec-8f6ffef451b6`. Plugin pin unchanged.
The live authenticated desktop dashboard renders all three cards and returns
passive service status (the owner's machine was stopped). Initial browser
navigation received the previous revision during propagation; reload confirmed
the new revision. No application was launched during this deployment check.
The application-level live gates below remain pending.

Live code-server qualification exposed a readiness bug: v4.141.0 returns
HTTP 200 with `status: expired` and `lastHeartbeat: 0` before a browser connects.
That describes browser activity, not application failure. The installer now
accepts both documented activity states (`alive`, `expired`) while retaining
the configured-release/process-identity checks. The 25-test installer suite
includes the observed response. API fix deployed as
`f26c40ad-edb4-4185-aad1-322347d386bc`; dashboard Refresh buttons were separately
removed in Sandboxes `a1113816-ba2d-4a5f-b961-829f2a95d516`.
The compact app-card redesign was deployed as
`17875140-11ce-4c35-8fe1-77a745c58f19`, with shared Chat/workspace orientation
and collapsed app diagnostics and retention/privacy details.

No new D1 migration: all slots use deployment `__browser` and migration 0013's
existing owner-key fingerprint column. OpenChamber retains slot `__browser`;
code-server uses `__code-server`; dufs uses `__dufs`. Existing service-session migration 0014 is a
prerequisite on a fresh environment. With approval, deploy the API first, then
the Sandboxes Worker. This also corrects the managed gateway's old six-hour cap
to the advertised 24-hour maximum; existing registrations are not extended.

Live gates: verify signed-out desktop/mobile cards, owner sign-in, fresh editor
installation, editor and terminal interaction through the private proxy, anonymous
and other-owner denial, dufs browsing/upload/edit/download and outside-root denial,
repeat launch, isolated restarts, all three apps together,
sleep/relaunch, expiry/relink, key rotation, and memory under representative work.
Record versions and evidence here and in `api/SANDBOX-BROWSER.md` and
`api/PREVIEWS.md`; synthetic tests do not establish those results. Roll back the
frontend first if needed, preserving application files and existing schema.

Deployed with approval on 2026-10-08: migration `0014_service_sessions.sql`,
API `92c3b96b-aa76-4e82-a2b6-decb408c7f8b`, Sandboxes
`b6007714-d648-4cab-b44d-57c4c2f5e893`. Live public overview, HEAD, API health,
browser sign-in handoff, authenticated service status and the API's expanded
machine controls passed. Live inspection also exposed an old managed-machine
record: passive status now rediscovers a replacement after a confirmed 404,
without inheriting the old app URL. Eighteen synthetic lifecycle checks passed.
The live dashboard subsequently reported OpenChamber ready. Application interaction
remains owner evaluation; a fresh CILogon challenge was not separately qualified.

Live browsers exposed two issues absent from HTTP fixtures: `no-referrer`
suppresses native form Origin, and Chromium applies `form-action` across redirect
chains. Form-bearing pages now use `strict-origin`; login POST ends with a
same-origin continuation document that starts a fresh navigation to the broker.
Auth responses otherwise retain `no-referrer`. Exact-Origin CSRF remains enforced.
Updated adapter/two-Worker checks passed before the final frontend deployment.

## Historical application additions

The 2026-10-09 investigation added JupyterLab and a Nanobot preview alongside
OpenChamber, code-server and Files. Nanobot was retired on 2026-11-04 and is not
a supported managed surface. JupyterLab qualification and remaining live gates
are recorded in [`api/JUPYTER-POC.md`](../../api/JUPYTER-POC.md). Neither addition
changed the CILogon/session authority.
## Shell (ttyd)

Deployed 2026-10-09: API `9f3ffc16-b694-47b5-b54d-a6071e82424f`, then
dashboard `a847518f-85c5-4e32-8a09-9f58a7b1cafb`. Initial `invalid_operation`
resolved without code changes after operator verification of the active bundles
and service binding. Adam's dashboard launched ttyd alone and reached ready in
16 seconds. Anonymous management/app HTTP and WebSocket requests returned 401.
Other apps were not restarted. Opening the private shell requires a fresh
CruzID Gold login, so live browser command execution remains pending Adam's login.
