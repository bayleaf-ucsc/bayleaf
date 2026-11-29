# API qualification records

Historical evidence moved from [`TESTING.md`](../TESTING.md).
Paths in the original notes are relative to that document.

## Documentation ownership qualification (2026-10-11)

Follow-up deployed as `a54fdc61-c34d-4955-9125-bf59e2c3c364`: removed the added navigation header at Adam's request,
restoring the original plain Scalar shell. Guide/source/support links remain in
the generated overview. The docs test now guards against an added shell header;
the fallback-link checks described below applied to the initial deployed revision.
Live HTML confirms the original Scalar shell without an added header.

Deployed and live-verified as version `d7c46d9c-9ca0-46fa-a85e-abd2aa2ba35a`.
`npm run test:docs` uses real workerd with
synthetic provider metadata to check code-generated grant field descriptions,
management/campus authentication alternatives, registry-only browser authorization,
reciprocal guide/spec/viewer navigation and alternate deployment facts. It also
checks Markdown heading targets and durable HTML/no-JavaScript fallback links.
`npm run test:grants`, `npx tsc --noEmit` and `git diff --check` pass. Astra reviewed
the strategy and implementation; its final corrections clarify sandbox credential
custody, backend-disabled errors and catalog availability semantics.

The synthetic Scalar preview at `http://localhost:8806/docs` was inspected in the
browser at desktop/mobile settings; `#tag/grants` resolves to its protocol narrative.
Live OpenAPI and `llms.txt` checks confirm deployment facts, grant authorization,
authentication alternatives and reciprocal links; the production Scalar viewer
renders the updated overview and Grants anchor. No live inference, login, consent
or provider spend was part of this documentation qualification.
CDN-failure fallback is checked structurally, not
through a simulated browser outage. Start the preview with
`npm run test:docs -- --serve`.

2026-10-11 qualification: Astra reviewed the complete uncommitted change and
verified the malformed-provider/quota fixes before rollout. Live campus GET,
no-store/CORS headers, JSON POST preflight, generated OpenAPI, agent guidance, and
the card note passed. A real cross-origin browser demo reached keyless inference.
The initial 256-token example returned no visible answer, and disabling reasoning
was rejected by the current recommended model; the example now allows 4096 tokens
with low reasoning effort and treats empty content as an explicit error. Off-campus states are covered by
synthetic tests, not a separately qualified real off-campus connection.

Final deployed version: `a8ab833c-c077-403a-932b-acbfee3c84d0`. The adjusted
cross-origin browser example displayed a real answer and refreshed its allowance;
the full qualification used five network-quota slots (including unsuccessful
inference attempts). Passive checks consumed none. Final live `llms.txt` guidance
and campus availability passed after redeployment.

### Empirical OpenRouter spend-cap response (2026-09-23)

Tested with disposable keys created using the BayLeaf workspace management key
from `api/.env`, direct `POST /api/v1/chat/completions` requests with
`provider.data_collection: "deny"`, and `GET /api/v1/auth/key` with the same
disposable credential. Both keys were deleted after the experiment.

- A key created with `limit: 0, limit_reset: "daily"` returned **HTTP 403**
  for two different paid models, with `error.code: 403` and message
  `Key limit exceeded (daily limit). Manage it using ...`. The key remained
  enabled and `/auth/key` returned 200, with zero remaining.
- A second key at $0.0001/day first completed a paid request. Its cap was
  lowered below the first request's reported cost. Two further requests
  succeeded before the next returned the same **403**. At that point
  `/auth/key` returned 200 with `limit_remaining: 0`. OpenRouter's spend
  accounting and enforcement are not instantaneous; this test does not
  establish a strict per-key dollar ceiling for concurrent or closely spaced
  requests.

The production bug this exposed: treating an OpenRouter 403 as an invalid key
in `sendWithHeal` minted a fresh key with a fresh $5/day cap. An exhausted key
is still valid; only OpenRouter 401 is a healing signal. This is different from
Tinfoil, where 403 remains a possible credential rejection.

A second variant (reported 2026-11-25): the `/v1/*` POST catch-all healed on
401, and a caller-chosen management path such as `/v1/keys` returns 401 to a
valid inference key, so any caller could mint fresh budget on demand. The
catch-all no longer heals, and OpenRouter heals now require the management API
to report the stored key absent (404). `npm run test:grants` covers both.

### Qualification record, 2026-10-14

Rodney 0.4.0 drove its headless Chromium binary `chromium-1321438` (CDP
`Browser.getVersion`: Chrome/128.0.6568.0; page UA reported Chrome/114.0.0.0).
This run tested the since-retired hosted OpenChamber app using the
[historical procedure](https://github.com/bayleaf-ucsc/bayleaf/blob/f785b8b/api/TESTING.md#sandboxes-passive-reads-explicit-actions-failure-and-expiry)
with synthetic identities and upstreams.
Observed: six passive startup GETs, click-to-opening-to-ready, collapsed repair
disclosure followed by restart-to-ready, failure/Try again-to-ready, both action-time and
passive expiry, and no expired-service refresh after a dispatched Window focus
event. Focus-handler GET count increased from six to twelve before expiry;
native OS window focus was not established in this headless run.

Token creation and real Copy button interaction reported success. A CDP network
observer captured the issued fixture credential; native DOM markup, form values
and local/session storage did not contain it. Reload removed Copy controls while
retaining names; storage was empty. **Exact clipboard equality remains
unqualified:** read permission stayed `prompt`, reads hung, and attempted CDP
permission grants did not resolve the browser context. No clipboard stub was
used. That initial run was not a full browser PASS. The three UI-created fixture tokens were
revoked through the real controls; the preexisting fixture token remained. No
live account was touched.

Real rendered Sealed normal/unavailable/zero/exceeded/unprovisioned labels and values matched
the table. Screenshots of token metadata, sandbox ready and Sealed normal were
captured outside the repository. This run does not qualify live authentication,
provider behavior, unsafe-link variants, mobile layout, reduced-motion rendering,
native focus, exact clipboard equality or browser consent handoff. The focused
headed-browser follow-up below resolves the exact-clipboard gap.

#### Exact clipboard follow-up, 2026-10-14

Launched normal headed Google Chrome **155.0.8059.40** with its own fresh profile
and loopback debug port, not the user's existing tabs or logins:

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --remote-debugging-port=9237 \
  --user-data-dir="$TMPDIR/opencode/clipboard-qualification-profile" \
  --no-first-run --no-default-browser-check \
  http://localhost:8789/__harness-login
```

A one-off CDP observer enabled `Network`, correlated the fresh `POST /grants`
request with `Network.loadingFinished`, and captured its real response using
`Network.getResponseBody`. Native mouse input (`Input.dispatchMouseEvent`)
opened the disclosure, created one token and clicked that token's Copy control.
Only after the real UI reported that token copied did the observer call native
macOS `/usr/bin/pbpaste`, comparing the returned bytes in memory with the full
response credential. **Exact byte equality passed.** Neither credential nor
clipboard contents were printed; there was no earlier OS clipboard read in this
follow-up, no clipboard stub, no `writeText` spy and no client patch. No browser
read permission or `Browser.grantPermissions` was needed.

The credential was also absent from native DOM markup, live form values and
local/session storage. The fresh token was revoked using its real UI control;
the exact grant inventory returned to its initial single token. An owned blank
tab was brought forward, then the dashboard returned with `Page.bringToFront`:
`document.hasFocus()` changed false then true. This establishes native target
focus switching, not an additional sandbox-network focus qualification.

The isolated browser/server were closed. A metadata-only screenshot, the
one-off observer script and a content-free equality/inventory JSON record were
saved under the approved temporary `opencode` directory, outside this worktree.
The earlier headless clipboard limitation remains historical evidence, not an
outstanding clipboard blocker. Live providers/authentication, unsafe-link
variants, mobile/reduced-motion rendering and browser consent handoff remain
outside this qualification.

Deployed through `npm run deploy` as `267b6fe1-0285-4760-b55d-fc2e015869b8`.
Live Standard and Sealed discovery/start checks passed: corrected command,
empty 204, approval URL header, scoped cookie and `no-store`. Two unapproved
smoke-test claims expire normally after ten minutes, with no keys provisioned.
Rollback target: `fa26e040-2fca-4d70-a294-5fd768fc12c3` (restore that Worker
version through Wrangler rollback if needed; no schema/config migration).

### Windows aliases: deployed and browser-qualified (2026-10-23)

`windowsWellKnownRoutes` in `src/routes/wellknown.ts` exports full discovery paths:
`/windows/.well-known/opencode`, `/sealed/windows/.well-known/opencode`, and
`/sandbox/windows/.well-known/opencode`. `src/index.ts` mounts the router before
the broader Sealed relay. Deployed Worker version:
`7943f8a6-831e-41f5-a41c-f39226648257`. No migration or variable changes were needed.

The advertised argv is `['powershell.exe', '-NoProfile', '-NonInteractive',
'-Command', SCRIPT]`, built by `src/windowsClaim.ts`. It derives from the saved
Windows PowerShell 5.1 HTTPS-qualified prototype, with a monotonic 600-second
deadline, bounded credential reading, approval-URL validation, unchanged normal
certificate validation, redirect refusal and memory-only `CookieContainer`.
It prints only the public approval URL on stderr, accepts pending 429 at one-second
intervals, and prints only a validated ordinary BayLeaf token on stdout. Denial,
timeout and protocol/transport errors use fixed stderr messages, never server
error bodies or exceptions. The bootstrap creates no additional child processes
or disk files. Terminating it stops polling, but Ctrl+C in OpenChamber did not
terminate the CLI or service-owned PowerShell process during qualification.
Only those identity-checked test processes were stopped explicitly; normal
services were preserved. Otherwise the helper and claim expire after ten minutes.
No execution-policy bypass or remote code download.

The alias retains `auth.env=BAYLEAF_API_KEY` and points `remote_config.url` at
the existing authenticated Standard/Sealed/Sandbox config path. OpenCode saves
the login URL as connection identity, binds the saved `auth.env` before remote
header substitution, and need not fetch config at that same URL. Use the exact
Windows login URL for logout too. Do not retain both canonical and alias
connections for the same lane: their shared env binding can shadow credentials.
Sandbox aliases retain owner-key requirements; Sealed aliases retain its gate.

Tests assert those config pointers and the inline argv. On Windows the same test
also invokes the generated argv with stdout/stderr pipes against a local HTTP
fixture for pending/approval, denial, error, invalid credential and timeout.
On macOS that execution is explicitly skipped. The exact generated argv passed
native Windows PowerShell 5.1 tests: Standard/Sealed/Sandbox HTTPS start and pending,
synthetic approval with credential-only stdout, denial, malformed/short/long
credentials, pending timeout, and a stalled response body. Test deadlines were
shortened; cancellation also tested the unchanged script with external termination.

In OpenChamber 2.5.1 with bundled OpenCode 2.1.3, the integrated-terminal command
`opencode auth login https://api.bayleaf.dev/windows` displayed a real claim URL.
Following it reached CILogon with UCSC selected, then the empty CruzID Gold login
form. No credentials, approval, real key handoff, or inference were exercised.
Postapproval saved credentials, remote-config loading, restart/model selection,
and reliable Ctrl+C cancellation remain unqualified.

Separate isolated macOS tests displayed the approval URL with curl 8.7.1 and
OpenCode 2.0.32 and 2.1.3, both standalone and shared-service modes. The original
macOS user report remains unexplained; this is not a fresh desktop-app qualification.

Exposure scope for this transport-only fix (no new authority or capability):

| Surface | Decision |
| --- | --- |
| Desktop Standard/Sealed OpenCode/OpenChamber | Curl header transport and explicit Windows aliases deployed; Windows Standard browser handoff qualified, postapproval completion pending. |
| Hosted OpenCode/Sandbox discovery | Shared Standard command corrected; no plugin or installer change. |
| Chat | Not applicable: no OpenCode discovery command. |
| HTTP docs / llms.txt | Local getting-started guide splits Windows commands; publication requires a later approved push. Live llms.txt Windows guidance remains a follow-up. |

Rollout needs no migration. A curl already polling will not acquire new
instructions: cancel and retry login after propagation. Rolling back the Worker
restores the old discovery command, including its Windows background-console
limitation. Claim rows still expire after ten minutes; legacy routes/cookies
remain compatible across versions.

### Fresh macOS desktop qualification (2026-10-23)

A fresh use.computer M4 VM running macOS 26.2 (25C56), arm64, installed the official
notarized OpenChamber 2.5.1 ARM64 app without a Gatekeeper bypass. Its integrated
terminal and backend resolved bundled OpenCode 2.1.3 and system curl 8.7.1.
The exact macOS guide command displayed the approval URL; Safari reached CILogon
with UCSC selected and then the empty CruzID Gold credential form. Control-C
returned to the prompt and both test CLI and curl processes exited.

This exposed terminal noise in the experimental revision: curl's global
`--show-error` persisted across `--next`, printing expected pending HTTP 429s and
eventually hiding the URL. Removing that flag was deployed as
`9aa18a64-9655-4fcc-a5e9-01b782e67a83`. The regression fixture now requires two
pending responses before approval while asserting exact URL-only stderr and
credential-only stdout. A real Mac GUI retry kept the URL visible for twelve
seconds without 429/error noise and cancelled cleanly. Screenshot:
`use-computer-mac/11-clean-auth-wait.png` in the private qualification directory.

No campus credentials, approval, key provisioning or inference were used. This
qualifies fresh desktop browser handoff, not postapproval credential/config
completion, and does not explain the original affected Mac user's environment.

Follow-up version `e35caaff-9608-4fc4-9ffa-497f7954a21d` also publishes Windows
alias guidance and the corrected curl requirement in live `/llms.txt`; the
qualified authentication commands are unchanged from the quiet-polling revision.
The GitHub-served getting-started guide still requires an approved commit/push.

### Single OS-neutral login URL (2026-10-23)

`opencode auth login https://api.bayleaf.dev` (and `/sealed`) now uses one curl
argv on every platform: (1) `start` sets the device cookie and opens an HTTP/1.1
keep-alive connection; (2) `GET /auth/claim/curl/url` repeats the pending claim's
public approval URL as `X-BayLeaf-Claim-URL` (204, no new claim) and `--write-out
%{stderr}` prints it; (3) `--next` resets write-out and polls with credential-only
stdout. `--fail-early` makes a missing URL a visible failure, not a silent wait.

Why the extra transfer: stock Windows curl 8.8.0 (Schannel) enables certificate
info whenever write-out is present and fails with error 43 during a fresh HTTPS
handshake ([curl #13845](https://github.com/curl/curl/issues/13845), fixed in 8.9.0).
On a reused connection there is no handshake, so write-out succeeds. Verified on
the Windows VM with shell-free redirected pipes: write-out on a fresh connection
exits 43; after a successful first transfer, `-v` shows "Re-using existing
connection" and the URL prints with exit 0 and empty stdout. A first transfer
that fails under `-f` closes the connection, so the warm-up must be the 2xx start.

Deployed as `6f48afc8-d1b7-4c50-b72a-cf57450f8447`. Live computer-use
qualification with the unchanged canonical command in OpenChamber 2.5.1 /
OpenCode 2.1.3: fresh Windows (curl 8.8.0, service-spawned curl confirmed) and
fresh macOS 26.2 (curl 8.7.1) both displayed the URL with no error noise after
ten seconds and reached CILogon with UCSC selected. macOS Ctrl+C stopped the
attempt; on Windows, Ctrl+C left the service-owned CLI/curl running (OpenCode
behavior, not BayLeaf's), so those PIDs were stopped explicitly. No credentials,
approval, key handoff or inference. Postapproval completion remains unqualified.

The interim `/windows` PowerShell aliases (described above) were then removed:
`src/windowsClaim.ts`, its routes and tests are gone, and a Windows curl that
cannot reuse the connection now fails visibly via `--fail-early`. If that ever
happens, the PowerShell bootstrap is recoverable from git history (commit 7d1f494).
