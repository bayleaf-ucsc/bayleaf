# Run evidence: maintain-sandbox

- 2026-12-12 UTC (plugin `eccfe7d`, bayleaf `a409e05`, API `98ae5812`, replacing
  `ae25e779`): `bayleaf_usage` passes through #194's `meters`, `resets` and
  `estimated_usd`. Plugin and pin went through PRs and merged before deploy
  (opencode-sandbox#1, bayleaf#201), instead of an uncommitted parent pin. A fresh
  worktree needed `npm run build:sandbox-cli` before `test:sandbox-browser` and
  `tsc` (now in the playbook). 39 plugin tests, sandbox-browser and the Git-loading
  harness passed on local OpenCode 2.5.1, not the guest's pinned binary. After the
  deploy, `/sandbox/.well-known/opencode/config` named the new pin. `/usage` returned
  meters with `ALLOWANCES_ENABLED` true, and a keyed completion settled into them within
  20 s. No sandbox was woken; in-guest use is unexercised. CodeRabbit's one free
  review an hour, shared across the org, held up #201 for about three hours while
  other PRs used it.

- 2026-12-04 UTC (probe fixture loss): Wake canary 503 at 06:44; the passive
  monitor first failed at 08:02 with `sandbox_absent`. The probe's v2 fixture was
  gone and its D1 binding NULL (likely cleared by the 08:17 reaper reconcile; the
  owner is exempt from deletion). Search returns no deleted, failed or lost records,
  and audit logs are not on BayLeaf's Daytona plan, so the deleter is unknown.
  Adam has seen stale personal Daytona sandboxes fail to resume and reported it to
  support the same morning. Read-only inventory: 24 user sandboxes (23 paused, one
  stopped), none failed. With approval, created a replacement with the new
  `DAYTONA_MAINTENANCE_KEY` using `createV2Sandbox`'s exact body (idempotency
  generation 0 was fresh), paused it,
  and the passive probe returned 200. The wake canary was left to its daily check.

- 2026-11-28 Pacific (plugin `0fef6c3`, API `8dda52dc`): added in-guest
  `bayleaf_sandbox_pause`/`_stop` tools over the owner standby routes. 38 plugin
  tests; the real OpenCode 2.4.2 harness passed with the local checkout and with Git
  loading of the exact commit, including native permission approval for both verbs.
  The pinned guest OpenCode binary was not run separately; sleeping sandboxes pick the
  pin up on their next launch. Live in-guest use is unexercised.

- 2026-11-28 Pacific: Daytona v2 rejected a direct stop of a paused Linux import with HTTP 409. One authorized resume/stop pilot reached Stopped and preserved its disk and automatic pause policy, but resume advanced the last-activity timestamp used by BayLeaf's 30-day reaper. The final read showed 22 imports Paused, one Stopped and one absent. Kept the existing pause and retention design. [Daytona's v2 billing docs](https://www.daytona.com/docs/billing#sandbox-billing) charge storage for paused memory; at the [published storage rate](https://www.daytona.com/pricing), dropping it for 29 days would save about $0.075 per billed GiB.

- 2026-11-28 Pacific recovery: approved pause/resume of Adam's sandbox left the TLS mismatch in place. Full Daytona stop/start preserved the disk and restored verified HTTPS to BayLeaf, BayLeaf API and npm; the deployed installer verified and extracted the actual 2.4.1 package in a temporary directory on the recovered guest, and the binary reported 2.4.1. Adam reported that both ttyd and OpenCode Web worked after recovery.

- 2026-11-28 Pacific follow-up: ttyd reached managed `ready` and Adam used the terminal. OpenCode Web failed at `installing_opencode` with `release_verification_failed`; the same pinned npm artifact and SHA-512 were available from the host. TLS in the guest failed across npm, GitHub and BayLeaf: the runner CA presented by Daytona differed from the one installed in the guest.

- 2026-11-28 Pacific: Adam's first freshly provisioned Daytona v2 sandbox installed ttyd but failed before launch (`cli_path_unavailable`): Node lives in root-owned `/usr/local/bin` and the image puts a missing `~/.local/bin` on PATH. The shared installer candidate installed and ran the real CLI twice in an isolated home on that guest; 37 installer and 39 synthetic lifecycle checks passed. API Worker `d2070e4f-5d00-4131-b0b3-980188387f45` active at 100%, public API and Sandboxes readback passed. Signed-in launch and terminal WebSocket remain unverified.

Dated record of past runs of [`maintain-sandbox.md`](../playbooks/maintain-sandbox.md), newest first unless noted.
Consult for diagnosis; current procedure lives in the linked file.

- 2026-11-28: Retired hosted OpenChamber
  from Sandboxes. Removed `SERVICE_DEFS.openchamber` (slot `__browser`, port
  3100), its installer adapter (npm install, theme, Clef Flash classifier
  seeding, OpenCode delegation), the ordinary-key `/sandbox/browser/{status,
  start,restart,stop}` routes and public-preview framing by its origin. OpenCode
  Web is the sole managed agent; desktop OpenChamber is unchanged. Existing
  `~/.local/share/bayleaf/browser` data is preserved; no sandbox is woken. Deployed
  API `74b94721`, then Sandboxes `d3711627`, with plugin `d4f8ae0` pinned.
  Live: public page shows only the OpenCode Web agent card and the desktop
  OpenChamber pointer; removed `/sandbox/browser/*` routes return 404; OpenAPI
  and llms.txt no longer list them. Authenticated OpenCode Web launch on the new
  pin is not yet re-qualified.
  API `74b94721` was built with #174's uncommitted grant warning held back; API
  `9d1e0ef5` redeployed clean `main` with it. #173 (claim hardening, not yet
  deployed by its author) then landed on `main`; API `dd231334` deployed it.
  Its migration 0024 was applied a few minutes after that deploy, not before,
  so claim initiation likely failed in that window; a live claim then
  succeeded. Lessons: fetch and deploy from current `main`, never a tree with
  others' changes held aside, and read every new commit's deploy prerequisites
  (migrations, bindings) before deploying it.

- 2026-11-28 (#172): Enabled automatic 30-day v2 workspace retention after
  the zero-candidate scheduled dry run and synthetic deletion-safeguard tests.
  Verified both delete settings on Worker `b3605e0c` at 100%. First scheduled
  run in delete mode is due 2026-11-29 at 08:17 UTC.

- 2026-11-28 (#172): Deployed the v2-only API Worker (`4474242a`, 100%).
  Production exec on the same v2 binding, managed OpenChamber Start, and the
  Sandboxes landing page passed. Automatic v2 deletion stayed disabled.
  The 08:17 UTC workspace retention dry run scanned 24 workspaces, with
  zero candidates, failures, or deletions.

- 2026-11-28 (#172): Removed the three production D1 cutover views and
  their two triggers. Verified zero guard objects and all 24 v2 bindings and
  import activity baselines intact. The v2-only Worker candidate passed
  disposable live provisioning, file I/O, private previews and Desktop RFB,
  including owner denial, revocation and pause/resume.

- 2026-11-28 (#172): Rotated the shared API and Sandboxes Worker to the
  scoped Daytona key (`b6024e27`, 100%). Existing v2 exec, secret-state
  readback, managed OpenChamber Open, and the Sandboxes landing page passed.

- 2026-11-28 08:00 UTC (#172): API `7fe5d39a` retired the 22 legacy
  sandbox credentials on its hourly run. D1 had zero remaining legacy
  rows, and exact-name Daytona lookup confirmed all 22 secrets absent.

- 2026-11-27 Pacific (#172): With operator approval, deleted the 24 original
  v0 workspaces by exact ID. Readback confirmed all 24 deletions, zero
  BayLeaf v0 workspaces, and all 24 v2 owner bindings intact. The private
  handoff directory holds the retirement receipts.

- 2026-11-27 Pacific (#172 follow-up): An imported workspace retained the v0
  explicit proxy and hid v2's public CA files behind a root-only directory.
  With the managed launcher repair, ordinary-user Python, Node, and isolated
  OpenCode 2.4.1 reached BayLeaf config; OpenCode loaded the published plugin.
  Deployed API `caa3903e`; the managed OpenChamber restart reached Ready.
  Isolated real ttyd and OpenCode Web returned 401/401/200 through the relay
  for missing, incorrect, and correct credentials. Adam confirmed that
  OpenChamber, OpenCode Web, and Shell (ttyd) all work from the dashboard.

- 2026-11-27 Pacific (#172): Switched all 24 verified workspace bindings
  to Daytona v2 with the guarded D1 handoff. API `e2cb0f8d` reopened with
  provisioning enabled and retention deletion disabled. An authenticated
  exec woke the same imported workspace and returned the canary. Sandboxes
  returned HTTP 200. Lathe 2.0 source, schema, valves, skill, grants, and
  active dispatch verified in Chat. The v0 copies and credentials remain.

- 2026-11-27 (#172): The disposable archive's restored v0 and imported v2
  home digests matched. A one-byte edit to a synthetic home dotfile was
  detected; the stopped v0 copy retained its exact import pointer.

- 2026-11-27 (#172): Accepted the operator-approved v0 sync setting on the
  separate read/write Chat key. The live preflight passed; Daytona returned
  403 when that key tried to delete an isolated v2 fixture. The Worker key
  removed the fixture and cleanup was verified.

- 2026-11-27 (#172): Local Wrangler D1 refused a drifted fleet without
  rebinding it, then verified the exact forward binding and rollback on two
  synthetic owners. Saved a private Chat rollback snapshot without pausing
  dispatch. A disposable restore matched its v2 import canary byte-for-byte.

- 2026-11-27 (#172): Applied D1 migration `0024`; deployed the API
  (`6ed07a91`) and Sandboxes (`3c931faf`) with Daytona v0 still selected.
  Public pages and an authenticated passive status read passed. The isolated
  v2 launcher also passed with the new scoped API key. No production
  workspace was imported or rebound.

- 2026-11-27 (#172): With approval, published dual Daytona placeholder
  support as sandbox-plugin `18b5ac9`. All 37 plugin tests passed and the
  parent Worker pin was rebuilt. The published Git pin passed the real
  OpenCode 2.4.1 runtime harness, and the API Wrangler dry-run built.
  No Worker was deployed.

- 2026-11-27 (#172): Fresh 2 GiB Daytona v2 workspaces installed OpenChamber,
  OpenCode Web and code-server. OpenChamber 2.8.1 moved its server installer
  under `build/`; both layouts now work, and the cold install of its own
  OpenCode passed. Authenticated managed-agent bootstrap was not exercised.

- 2026-11-23 (approved OpenCode Web terminal rollout): unlike Nanobot's post-registration
  reconfiguration, register the origin first so OpenCode launches once with
  exact `--cors`. An HTTP readiness check alone missed the PTY-specific origin
  checks. Local real 2.4.1 ticket/WS and synthetic lifecycle passed. Deployed
  API only; no plugin publication or automatic app restart. Adam restarted
  OpenCode Web and confirmed the terminal works in his signed-in sandbox.

- 2026-11-23 (approved OpenCode Web deploy): deployed API and then Sandboxes
  without a plugin publication or migration. Public readback passed. After
  operator UCSC sign-in, the OpenChamber browser panel verified managed setup,
  native session creation and a streamed BayLeaf Web Search turn. Left the
  app running for hands-on use; live stop/reopen was not exercised.

- 2026-11-23 (OpenCode Web candidate, local): the loose Daytona signed preview
  set an OpenCode pairing cookie but subsequent browser requests got 401.
  The managed service reuses owner-gated upstream Basic auth instead. The
  synthetic gateway and real OpenCode with emulated header injection passed
  session creation; production gateway qualification remains pending.

- 2026-11-04 (approved Nanobot/CollabMD retirement rollout): Deployed API
  `16453c35-0daf-4909-93b3-4cc44088f0f0` and Sandboxes
  `c004e183-59a2-423c-963c-4409b1a50b64`; verified active 100% versions, removed
  adapter modules and live discovery absence. Strict unchanged plugin pin
  `1061c6e` needed no publication. Lifecycle/session/docs/type checks passed;
  no user compute wake or process/file cleanup. Python's default urllib UA hit
  HTTP 403 on public readback; curl succeeded without changing service policy.

- 2026-11-04 (CollabMD retirement, local only): Removed active recommendations and
  the managed public-app exception, retaining generic public/private previews and
  per-app stop semantics. Historical evidence is labeled retired; user files and
  collaboration sidecars remain untouched. No deployment or live cleanup occurred.

- 2026-11-04 (Nanobot retirement): Removed current Nanobot recommendations and
  exposure rows from documentation, retaining dated qualification/refinement
  evidence and clearly labeling the old investigation as retired. OpenChamber is
  the primary graphical surface on desktop and sandbox. Documentation cleanup is
  not live migration evidence or authorization to erase existing user state.

- 2026-10-24 (local Sandboxes home simplification): Presentation-only changes
  need no API/plugin rebuild. Removed the hero launch/embed UI and frame CSP
  allowance, retaining separate-tab Desktop controls and the unused backend
  embed capability. Adapter tests and local desktop/mobile checks passed;
  no VM launch was needed for qualification. Subsequently deployed with Adam's
  approval as `ba7930bf-2a1b-43f2-8b38-ea7a1e648481`; public readback passed.

- 2026-10-24 (final shared-MCP snapshot): Rebuilt strict published assets after
  fixture-producing tests, deployed API `a9023bd4-cd9f-4794-98ee-1bd33eef3f90`
  with checked exit 0, and smoke-tested only public roots/spec and unauthenticated
  denial. Provider screenshot connection failure is recorded in the CLI README;
  live screenshot/UI qualification was deliberately deferred, with no app restart.

- 2026-10-24 (approved shared-MCP rollout): Published `1061c6e`, retaining a remote
  rollback tag, then deployed strict real assets. Stale local personal keys did
  not require impersonation: the existing managed placeholder authorized owner
  browser repair; Nanobot used the supported installer with its existing preview.
  Both ready, real registry/reads passed; inactive Desktop kept live images gated.
  Nanobot appends retry guidance to MCP errors, and inbox reads use an untrusted
  text envelope: qualification must not assume every tool result is bare JSON.

- 2026-10-24 (shared MCP wiring, local): Parent managed setup partitions Nanobot
  enabledTools without republishing its adapter; OpenCode needs a published plugin
  registration/skill switch keyed to deliberate setup, not remote refresh alone.
  Shared source/Node absolute paths and generated raw tool allowlists avoid PATH
  and prefix mistakes. Native MCP prompts lose old per-port resource specificity;
  retain save/delete extras until shared equivalents exist. No rollout performed.

- 2026-10-24 (approved CLI-only rollout): API `45da40b7-f80f-46b8-a7ff-e62aa426e77d`
  deployed with strict published assets; installed only Adam's running machine via
  the hash-guarded helper, no app restart. Root-owned `/usr/local/bin` required a
  guarded existing user-owned Node-bin fallback; real symlink launch exposed an
  entrypoint bug missed by direct-file tests. Read-only CLI, stdio MCP and one
  private/deleted screenshot passed. UI/tool migration remains pending.

- 2026-10-24 (CLI/MCP, local): Parent-owned shared source can use an embedded asset
  without editing independently published adapter submodules or relaxing their
  provenance guards. CLI installation and harness tool migration are separate:
  retain existing adapters until duplicate-free tools, native approvals and old
  save capabilities have replacements. Normal PATH needs image-level write/Node
  qualification, not just launcher PATH tests. See `api/sandbox-cli/README.md`.

- 2026-10-24 (Desktop/computer-use release): Parent-only managed app, gateway and
  API work needs no adapter publication or migration. Rebuild published Nanobot
  assets after fixture-based tests. Embedded WebSockets can omit Sec-Fetch-Dest:
  regress that handshake without default browser-helper headers, retaining exact
  Origin checks. Human new-tab success does not qualify the embed or owner API.

- 2026-10-21 (hosted email policy): Validate domain/pin inputs before native
  approval/network, retain policy readback, and test null as well as omission.
  Verify published schemas in real V2/MCP runtimes and live creation separately;
  adapter-only releases need not redeploy the receiver.

- 2026-10-21 (managed-client isolation preflight): Source-current setup includes
  pending #90 custody and fixed production discovery origins. An isolated D1
  controller alone cannot authenticate installed clients against production;
  a scoped transport bridge is also needed. No VM launched and no managed gate
  passed. See the credential/isolation boundary in `inbox/TODO.md`.

- 2026-10-21 (approved hosted inbox release): Published `5458a7d` / `c652663`,
  included Nanobot's parent tool allowlist, and deployed API `dfdd41d4` with exact
  module/settings readback. Preserve old release tags: advancing main otherwise
  breaks the strict builder's advertised-ref check for rollback. Managed-user
  sessions remain a separate qualification gate; see `inbox/OPERATIONS.md`.

- 2026-10-21 (hosted inbox follow-up): Candidate TTL/event adapters pass isolated
  Linux V2/MCP tests before and after actual disposable-host stop/resume; exact
  VM deletion confirmed. Nanobot delivery also needs the parent's enabledTools
  allowlist change. Published live downloads pass after fixing the test layout;
  candidate live creation hit the owner quota including destroying rows.

- 2026-10-21 (hosted inbox qualification): Exact published adapters passed isolated
  real V2 permission/MCP quarantine tests, not managed-client parity. A live trial's
  workspace accidentally nested inside the managed root and was correctly denied;
  use sibling managed/workspace roots. See `inbox/QUALIFICATION.md`.

- 2026-10-21 (Inboxes discovery, local): Aligned hosted skill descriptions with
  the dedicated desktop skill and linked a shared focused workflow reference.
  Both adapter suites pass without regenerating dirty-submodule release assets;
  publication, clean pins and installed-client behavioral qualification remain
  separate gates. Current evidence and remaining work: `inbox/QUALIFICATION.md`
  and `inbox/TODO.md`.

- 2026-10-20 (#113): Invalid Daytona destinations can return CLI 401 but browser
  307 to provider login, correctly blocked by the gateway as 502. Compare public
  and private access against a running synthetic app before blaming owner auth.
  A real account and synthetic other-owner fixture can test non-owner denial
  without accessing another person's resources.

- 2026-10-20 (issue #94 approved rollout): Reconciled onto current main without
  losing #113 diagnostics/arrival behavior. Added the missing Wrangler text-loader
  rule before deployment. Real dashboard-managed public-room co-editing and End
  sharing passed; a final UI regression caught hidden shutdown controls when the
  machine sleeps or the link expires. Corrected that visibility, then verified
  fresh managed URL/password generation and End sharing without waking compute.
  Versions and accepted/waived qualification boundaries are in `api/COLLABMD.md`.

- 2026-10-20 (issue #94, operator scope decision): Adam accepted the upstream
  save-feedback limitation without a BayLeaf fix, then cancelled the two-hour
  soak rather than waiting. Preserve duration as intentionally unqualified, not
  a pass or a new rollout blocker. The soak wrapper's finally path retires its
  previews, closes its test browsers and stops owner compute on cancellation.

- 2026-10-20 (issue #94, owner-authorized live qualification): Used Adam's
  label-verified sandbox without destroying it, and existing installation-scoped
  previews without deploying this dirty branch. Real two-profile co-editing,
  cookies, revocation/restart, comments, symlinks and Linux process cleanup passed.
  A readonly fixture revealed silent Markdown save failure, so the two-hour soak
  was deferred. Restored permissions, verified final-save recovery, revoked both
  previews, closed test browsers and stopped owner compute. Source/controller
  synthetic evidence must remain distinct from real managed-slot rollout.

- 2026-10-20 (issue #94, local): CollabMD password mode needed explicit-origin
  compatibility for both HTTP writes and WebSocket authentication, not WS alone.
  Tested real pinned npm runtime separately from synthetic gateway/controller
  checks. Per-app stop needs local spawn/cancellation locking as well as the owner
  queue, and must distinguish access retirement from process cleanup. Linux,
  real-chain browsers and two-hour qualification remain rollout gates.

- 2026-10-20 (manual lifecycle smoke): One disposable machine exercised archive
  and restore (`/start`), with per-ID 404 cleanup. Compare provider delivery
  metadata without payloads against warehouse events: absent `sandbox.created`
  emission must not be mistaken for receiver rejection or a complete creation census.

- 2026-10-13 (Nanobot search, local fix): Parent installer only, no adapter
  publication needed. MCP stdio drops proxy/CA variables; Node fetch also needs
  explicit proxy activation. Verified real installed MCP usage/search in a
  separate session without restarting the owner app, then added minimal-child
  synthetic proxy and environment-allowlist regressions. Approved API deployment
  `c79692c0-4993-47a4-949c-478388a9a732` verified in uploaded installer and active
  deployment. Adam recreated his sandbox and confirmed the fresh managed Nanobot
  app works as expected. No managed service restart performed by the agent.

- 2026-10-12 (dashboard presentation, local): No plugin or backend change was
  needed. Used adapter/rendering state tests and the synthetic browser dashboard,
  not installer/lifecycle rollout. Omitted the prototype's invented shared-machine
  status strip because app readiness is not a reliable machine-status contract.
  Approved frontend-only deployment followed; live public rendering confirmed,
  with signed-in evaluation left to Adam and no sandbox restart.

- 2026-10-09 (issue #90, local): Both client packages validated the ordinary-key
  prefix and needed literal Daytona-placeholder support. Run shared asset builders
  sequentially: concurrent npm pretests race on the generated Nanobot fixture.
  Secret mounts use a REST array of single-entry maps, unlike SDK map examples.
  Live custody/TLS/substitution qualification and package publication remain gates.

- 2026-10-09 (ttyd, local only): old GitHub releases can have no API digest but
  publish SHA256SUMS; pin the exact binary checksum rather than relax verification.
  ttyd header auth only checks presence, while Basic auth checks both HTTP/WS.
  Its native origin check ignores forwarded Host, so qualify the gateway origin
  gate and direct credential behavior separately. Native macOS smoke passed;
  Linux release execution and Daytona browser checks remain rollout work.
- 2026-10-09 (ttyd rollout): `invalid_operation` persisted briefly after deployment
  despite the correct active API bundle and production service binding. Verified
  those through Cloudflare version modules before proceeding; status then converged
  without edits/redeploy. Dashboard launch reached ready in 16 seconds, anonymous
  HTTP/WS denied; browser command qualification needs Adam's fresh CruzID login.

- 2026-10-09 (approved production rollout): published independent Nanobot
  `v0.1.0`, strict embedded-source build, then API and five-card dashboard.
  Linux discovery exposed Python urllib's default User-Agent receiving 403;
  explicit `BayLeaf-managed-services` succeeded on the same authenticated
  recommendation/catalog endpoints. Verify the actual installed discovery
  function after rollout: substring checks were misleading because the client
  name already appeared elsewhere, and a retry during propagation installed old
  source. Nanobot reached ready and performed real inference plus read-only usage.
  Fresh UCSC login remains necessary for interactive app checks in this browser.

- 2026-10-09 (independent Nanobot package): Adam chose `nanobot-sandbox`, not
  cross-harness imports. Staged ordinary source without Git initialization;
  reverted only known Nanobot edits in the otherwise-clean OpenCode submodule.
  The separate asset builder requires its own clean Git root, expected origin
  and remotely advertised commit, while explicit fixture builds serve tests.
  Short Nanobot guidance references platform contracts rather than parsing
  OpenCode skill headings. Publication/init/submodule steps still need approval.

- 2026-10-09 (Nanobot #87 source investigation): The register-after-ready flow
  needs an optional post-registration configuration/readiness hook for apps with
  explicit public WS origins. App authentication and MCP permission semantics
  require decisions before presenting another service as equivalent. Findings
  were recorded in the now-retired Nanobot investigation; no runtime qualification
  or deployment in this pass.

- 2026-10-09 (Nanobot local POC): A fixed post-registration finalization step
  qualifies the actual bootstrap WS origin before surfacing ready. Named helper
  exports reuse plugin transport without a core extraction. Real Nanobot/MCP
  testing caught a symlinked executable-path mismatch missed by unit tests.
  Code-server defaults separately seed only absent settings, preserving JSONC;
  secondary-sidebar hiding does not imply primary-sidebar hiding. No deployment.

- 2026-10-09 (Jupyter integration, local): Reused the service-owned app-secret
  helper with a fixed Authorization mapping; no origin-finalization hook is needed
  for relative WebSockets. Transfer the canonical adapter beside the installer
  rather than duplicate it. Actual workerd tests passed HTTP/WS owner/origin gates,
  encrypted app auth, no inference-key upload, renewal and coexistence. Native
  token auth skips Jupyter XSRF/origin checks, so gateway checks remain mandatory.

- 2026-10-09 (live editor readiness diagnosis): code-server v4.141.0 returns
  HTTP 200 `expired` with `lastHeartbeat: 0` before browser activity; `/healthz`
  intentionally does not refresh that heartbeat. Accept both documented activity
  states behind the configured/live-process gates. dufs's health is unconditional
  `OK`. Local regression added; deployment belongs to the parent session.

- 2026-10-09 (review fixes and dufs, local only): Alarm tests must advance a fake
  clock to the actual scheduler deadline, not force every record forward. The
  third service needed archive asset/layout callbacks, not controller branches.
  Provider create failure semantics support only narrow authorization rejection
  classification; other failures retain owner-wide ambiguity protection.

- 2026-10-09 (managed code-server, local only): Parent-only service adapters need
  no plugin publication or new D1 column. An owner DO has one alarm: service
  expiry/revocation scheduling must be centralized, and the existing managed
  owner-key gate is deployment-based, not slot-based. Live qualification deferred.

- 2026-10-08 (dashboard deployment): Migration 0014 applied; API
  `92c3b96b-aa76-4e82-a2b6-decb408c7f8b` and Sandboxes
  `b6007714-d648-4cab-b44d-57c4c2f5e893` deployed with approval. Live sign-in
  required strict-origin on form-bearing pages and a continuation document to
  avoid Chromium form-action redirect-chain blocking. A stale controller ID
  required passive rediscovery after confirmed 404. Live handoff/API controls
  and updated regressions passed; application setup remains owner evaluation.

- 2026-10-08 (dedicated managed-service dashboard, local): This parent-only move
  required no plugin release. A named API binding and two-host login broker keep
  host-only cookies and one lifecycle authority. Login wake must retire stale
  ready-app state after sleep, without creating compute or installing apps.
  Broker/adapter, installer/lifecycle, progress, preview and grant tests passed;
  synthetic browser setup reached ready. Deployment and live CILogon remain pending.

- 2026-10-08 (issue #86, local implementation): header-bearing registration tests
  run directly with `node api/scripts/harness-previews.mjs` while the plugin is
  dirty; the npm pretest deliberately rejects an unpublished plugin checkout.
  This tests the actual Worker with the existing generated config pin, not
  publication or real Git loading of the edited plugin. Keep those qualifications
  separate. Registration JSON bounds must account for escaped ASCII values.
  Follow-up: published plugin `ba62f51` after review and local tests, verified real
  V2 Git-package loading, deployed Worker `d150ca87-5fd8-4925-bb60-f35d1ee26022`,
  and confirmed live OpenAPI and authenticated config pin. No parent commit/push.
  Live Nanobot exposed initial WS greeting loss: accept upstream sockets only
  after relay listeners exist, including across awaited authorization rechecks.
  Regression reproduced the loss; 35 gateway checks passed after the fix, deployed
  as Worker `b814079b-4391-4fc0-95eb-10009c7b6b18`. Three fresh live Nanobot connections
  then received `ready` plus subsequent replies; disposable-resource cleanup verified.

- 2026-10-08 (preview compatibility production): operator-approved Worker
  `5bc31933-6d94-4390-b15e-a9c66ab2b171` deployed after focused credential/ETag
  regressions and TypeScript checks. Existing private Nanobot login and live
  BayLeaf chat passed in OpenChamber's browser; anonymous bootstrap remained 401.
  Deployment also required Nanobot's explicit `publicWsUrl`: its default advertised
  loopback behind this proxy. Preview renewal must update that URL. No plugin
  change or Git publication; broader app/body containment remains unqualified.

- 2026-10-08 (Astra review fixes, local only): JWT exclusion must use Hono's actual
  signature decoder, covering padding/alphabet/pad-bit aliases, not a spelling
  regex. Validator containment must cover hostname, first DNS label and stripped
  signed credential. Added fast actual-source tests and bounded harness stage
  diagnostics; focused suite, 30 grouped/five fixture checks, TypeScript and diff
  checks passed in the implementation rerun. Independent stalled runs remain
  incomplete evidence and their stall cause is unknown. No deploy.

- 2026-10-08 (preview HTTP compatibility, local only): Parent gateway changes
  needed no plugin update or publication. Synthetic app auth/status/304 tests
  cover the compatibility boundary, not real Nanobot browser qualification.
  Miniflare renders outbound mock exceptions as HTTP 500; transport-error tests
  must inject a fetch rejection inside workerd to distinguish the two. No deploy.

- 2026-10-06 (scheduling skill): Background source inspection of published
  OpenChamber 2.1.1 found filesystem-persisted definitions, in-process timers,
  no wake mechanism and no startup catch-up. Added packaged scheduling guidance,
  distinguishing retained state from asleep compute and eventual deletion.
  Unit, lifecycle, TypeScript and real V2 published-Git discovery tests passed.
  Published plugin `de3d90b`, deployed Worker `7eb2198e-1471-4685-b9ff-4e3655eb15c9`,
  and verified the live authenticated configuration selects that exact pin.
  No live schedules or sandbox lifecycle experiments were performed.

- 2026-10-06 (continuous progress): Recalibrated from the owner's 26-second fresh
  timeline and replaced segment fills with one frame-interpolated bar. Added
  executable timing/reduced-motion/duplicate-event/cleanup tests and a synthetic
  timeline replay. In-app browser inspection verified rendering and changing fill;
  the background tab suspends frame animation, so it does not qualify foreground
  perceived smoothness. No live sandbox restart required for dashboard changes.
  Deployed Worker `fae7e795-a991-4a47-a828-6532b54d4b43`; plugin pin unchanged.

- 2026-10-06 (plugin diagnosis): Live owner sandbox had the current plugin active
  at `/home/daytona`, but no BayLeaf integration/plugin at the seeded
  `/home/daytona/workspace` location. Installer bootstrap and readiness calls omit
  the location header, masking this mismatch. Qualify discovery at the actual
  browser project, not just the server's default directory. No repair/restart performed.
  The workspace subsequently converged without intervention: this is a readiness
  race, not permanent location-scoped installation. Setup now connects/verifies
  the seeded workspace explicitly; real V2 regression covers a pre-opened workspace,
  distinct default directory and a subsequently opened project.
  Deployed Worker `f7cce391-040f-464b-8aa7-aa9d49fb2d87`; owner will exercise
  Restart interface. Plugin pin unchanged; no managed runtime restart by the agent.

- 2026-10-06 (24-hour links): Removed extension/end-session
  API/UI controls and decoupled supervisor lifetime from link expiry; centralized
  medium-size creation with 1-hour idle stop and 24-hour stopped archive. Installer,
  lifecycle, rendering and gateway security tests passed. In-app browser initially
  failed; after Adam requested a retry, synthetic Resume/Open controls worked on
  desktop and mobile with no reported page errors. No Rodney or live sandbox
  restart was used. Published skill update `5e20fdf`, deployed Worker
  `09db2448-eb9f-4c72-98a7-6e4ac9834125`, and verified live routes/config pin,
  passive status, cron settings, Lathe valves, and Sealed health. No existing
  machine was restarted/resized. Sleeping-link resume is issue #85.

- 2026-10-06 (retention): Built a parent-Worker daily inactivity reaper, tested
  locally and read-only against production (six candidates, eight machines).
  No plugin change: plugin publication steps did not apply. Subsequently deployed
  Worker `564723be-75de-4dc3-adfa-e39bacc510cd` with deletion enabled by approval;
  verified schedules/settings, without triggering an immediate sweep. Daytona
  stopped-state auto-delete did not enforce archived retention; keep lifecycle
  policy in `api/RETENTION.md`, and gate the initial overdue deletion separately.

- 2026-10-05 (setup-only display): Worker `2208920e-1fd0-46f9-b2cb-fa7eb4de5193`
  limits the animated meter to active setup. Completion/failure hides the visual;
  diagnostic history remains available. TypeScript passed.

- 2026-10-05 (progress animation): Worker `31be04a1-0c8d-482a-82fe-fada4060b754`
  adds smooth exponential pseudo-progress and a waiting pulse, with reduced-motion
  support. TypeScript and browser preview checked; the animation adds no polling.

- 2026-10-05 (estimated progress and naming): Published plugin `6a393ed`, renaming
  the skill to `bayleaf-sandboxes`, and deployed Worker
  `f034aaac-1cd7-49ed-8f46-7901cb7439c8`. Rename tooling left an empty old skill
  directory that discovery still scanned; removed it before qualification.
  Milestone estimates use one observed run, not a learned performance model.

- 2026-10-05 (setup diagnostics): Worker `02c431f1-90d0-4d19-b7dd-d6d942677a17`
  adds bounded steps/timings and retained failure summaries. A leftover exact
  version check had rejected healthy OpenChamber 2.1.1; qualification now exercises
  the actual readiness predicate. Status-only work used installer/lifecycle tests
  and a synthetic browser preview, without restarting owner compute.

- 2026-10-05: V2 2.0.23 passed isolated bootstrap, Git-pinned package installation,
  search, fetch allow/ask/deny/reject and reload. Real ten-minute refresh installed
  changed exact npm pins in synthetic tests; the Git package installation was
  verified separately. Adam rebuilt his sandbox and confirmed production search
  with the “Searched with bayleaf” tag. Native usage/exposure tools are a follow-up;
  do not treat the earlier production search check as their qualification.
- This playbook was extracted from that release; its full sequence has not yet
  guided an independent maintenance run. Record deviations here after each run.
- 2026-10-05 (native tools): Followed the plugin commit/push, clean-pin build,
  real Git-installation test and Worker deployment sequence for `ec34220`.
  Usage/status and expose/revoke passed real V2 approval with synthetic API
  responses. Worker `2bc2d204-99a3-44ae-85c0-52446d9d2376` selects that release;
  production tool use is still a separate check. Retired Python wrappers and
  reduced the shipped skills to one environment guide.
- 2026-10-05 (scope reduction): Removed the redundant in-sandbox status tool;
  plugin `da32f3a`, Worker `7d07c1ba-4d2c-4ec5-bc9c-607c4a82d682`.
  Keep the tool surface to usage, expose/unexpose and BayLeaf web tools. File
  management already has local tools and the GUI; destruction belongs in the
  external dashboard/API. This is interface scope, not credential enforcement:
  code holding the owner key can still call the broader API.
- 2026-10-05 (upstream-owned onboarding): Fresh setup now installs latest
  OpenChamber in a private global prefix; upstream installs OpenCode. Clean-HOME
  qualification observed OpenChamber 2.1.1 and OpenCode 2.0.24, verified discovery,
  prefix ownership and reuse. Its install API rejects missing binaries, so we use
  the upstream installer function directly. Container/foreground update UI and
  restart behavior remain an upstream limitation, not an automatic-update guarantee.

## Moved from the playbook body

Vocabulary and ownership:

> Nanobot was retired on 2026-11-04. Earlier evidence below is historical, not a
> requirement to rebuild, publish, install or restart its retired adapter.
