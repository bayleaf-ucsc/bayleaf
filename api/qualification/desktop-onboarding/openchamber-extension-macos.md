# macOS fresh-install evidence: BayLeaf OpenChamber extension (#192)

**2026-12-03 (Pacific): user-path qualification PASSED with one blocking defect
and a working fallback.** On a Mac with no Git, installing from the repository URL
fails (both the deep link and the paste route); installing from GitHub's ZIP
archive URL works, and everything after install passed: sign-in without restart,
first reply charged to the key, panel, doctor, usage display and sign-out. Task
guest deleted. This is qualification evidence, not the operations playbook.

**Follow-up (2026-12-04):** extension 0.2.1 and later publish a release asset,
`releases/latest/download/openchamber-bayleaf.zip`, which the guide, the
launcher at https://api.bayleaf.dev/openchamber and its deep link now use. The
operator installed through that deep link end to end; it was not rerun on a
Git-less guest; the walkthrough video's macOS guest (which had Apple's developer tools) installed 0.2.4 from it.

## Environment and versions

- Guest: macOS **26.5.2 (25F84) arm64**, 4 CPUs, 8 GiB, display 1024x768, cloned
  from the retained `cua-base-57b1d14676cd` with Cua's Lume 0.7.0 (port 7778) and
  run `--no-display`; it had an IP within seconds. Guest `cua-spacesd` 0.7.0,
  protocol revision 8. Host was only the controller.
- **No Git.** The base image ships the Command Line Tools, so before any test the
  guest's `/Library/Developer/CommandLineTools` was moved aside and
  `xcode-select --reset` run; `xcode-select -p` then failed (exit 2), and no `git`
  existed on PATH, in `/usr/local/bin` or `/opt/homebrew/bin`. `/usr/bin/git` was
  only Apple's stub. Nothing was installed and the stub's Install button was never
  pressed. Default browser: Safari (no LaunchServices override).
- **OpenChamber 2.8.2** (latest stable at the run, released 2026-11-30), official
  arm64 DMG: SHA-256 `4390e482bd9033d9c3dd30d5b6c4d1b7d4b8ec2dd8c218b04f55392dcf1726cd`
  matched GitHub's asset digest; `codesign --verify --deep --strict` passed
  (Developer ID Application: Bohdan Tryapitsyn, team 5J7WJGPA2Q, bundle
  `dev.openchamber.desktop`); Gatekeeper `accepted`, `Notarized Developer ID`. The
  app was copied to `/Applications` over SSH, so the DMG drag and the quarantine
  first-open prompt were not exercised. Bundled OpenCode server **2.4.3** (version
  string in `Resources/opencode-server`; no CLI is bundled).
- **Extension 0.2.0**, `bayleaf-ucsc/openchamber-bayleaf` `main` at
  `618171d3a2d9586b83b4cfb88fa832a8c6596cc6` before and after the run. The
  repository has no GitHub Releases or tags, so "release ZIP" here means GitHub's
  branch archive, `https://github.com/bayleaf-ucsc/openchamber-bayleaf/archive/refs/heads/main.zip`.

## Results by step

| Step | Result | Evidence |
|---|---|---|
| Launch OpenChamber on a Mac without Git | **Warn** | 4 s after first launch macOS showed "The 'git' command requires the command line developer tools. Would you like to install the tools now?" (process `Install Command Line Developer Tools`, started 20:26:48, app at 20:26:44). OpenChamber triggered it, not the controller. It stayed open for the rest of the run. |
| Deep link from Safari | **Pass** | Typed `openchamber://extensions/install?url=https%3A%2F%2Fgithub.com%2Fbayleaf-ucsc%2Fopenchamber-bayleaf` into Safari. Safari asked "Do you want to allow this website to open 'OpenChamber'?" (Always Allow / Cancel / Allow). After Allow, OpenChamber opened Settings > Extensions with Add extension prefilled with the repo URL, Git identity and Projects at defaults (`~/projects/work` placeholder, "Shows in every project"). OpenChamber's window did not come to the front; Safari stayed frontmost. Log: `[electron] dispatching deep-link { type: 'extensions' }`. |
| Add from repo URL (deep link and paste route) | **Fail** | Toast: **"Could not clone that repository. POST /api/guests: HTTP 400"**. Log, three attempts (20:28:48, 20:29:02, 20:37:39, the last via Settings > Extensions > Add extension with the pasted URL): `[guests] git network command failed: xcode-select: note: No developer tools were found, requesting install.` Nothing was written under `~/.config/openchamber/extensions`. |
| Add from ZIP archive URL (fallback) | **Pass** | Pasting the archive URL into the same field and pressing Add produced the approval dialog "Allow BayLeaf? BayLeaf v0.2.0 wants to:" Send messages in your sessions; Run a local service (credentials for `bayleaf-remote`); Add a plugin to OpenCode. Buttons Remove / Allow and enable. |
| Allow and enable | **Pass** | Extensions lists **BayLeaf, Enabled, "ZIP · v0.2.0"**. Providers immediately read "No providers yet" (Zen hidden). |
| Connect provider, search, sign in | **Pass** | Search "BayLeaf" lists one entry. Its page shows the method **Sign in with UCSC** ("Sign in through your browser.", Not connected) with a **Connect** button, not a button named "Sign in". |
| First attempt, about 70 s after enabling | **Pass** | No "OAuth method not found". Safari opened by itself (to CILogon, the guest not being signed in) and OpenChamber showed "Approve request code Z4ZB-C84D in your browser, signed in with your UCSC account.", the code with Copy code, the link `https://api.bayleaf.dev/auth/claim?c=Z4ZB-C84D` with Open / Copy, and "Waiting for authorization...". |
| Browser approval | **Pass** | Opened the same URL in OpenChamber's browser panel on the host, where Adam is signed in: request code **Z4ZB-C84D** matched, signed in as amsmith@ucsc.edu, client name "OpenChamber". Approve led to "Approved. OpenChamber has been authorized." |
| Pickup without restart | **Pass** | The guest returned to Connect provider by itself; Providers then showed **BayLeaf, Connected, 4 models**. Composer default: **DeepSeek: DeepSeek V4.1 Flash 1017** with the BayLeaf mark. No relaunch at any point. |
| First reply | **Pass** | No project chosen. Prompt "Reply with exactly this sentence and nothing else: BayLeaf extension works on macOS." answered exactly, DeepSeek V4.1 Flash 1017, build agent, 1.4 s. |
| Charged to the key | **Pass** | Settings > Usage > BayLeaf: Standard **$0.0092 / $5.00** at 8:32 PM before the reply, **$0.01 / $5.00** at 8:34 PM after it (Sealed 0 / 500 both times; resets Fri, Dec 4, 4:00 PM, i.e. 00:00 UTC). Network **off campus** (doctor, below), so the key was used, not Campus Pass. The display rounds to cents and the key is shared with Adam's other clients, so this shows a rise, not an exact per-request cost. |
| BayLeaf panel | **Pass** | Leaf icon on the right rail: "UC Santa Cruz's situated counterplatform for generative AI.", **Run doctor**, links API dashboard, Service status, Getting started, Get help. |
| Doctor card | **Pass** | Run doctor sent "Run the bayleaf_doctor tool and tell me what, if anything, I need to fix." Card "BayLeaf doctor: All good": Extension 0.2.0, the latest; Signed in with the extension; key works for amsmith@ucsc.edu; 4 models, matching BayLeaf's list; default DeepSeek V4.1 Flash 1017; Zen hidden on purpose; 3 BayLeaf skills, each once; **Network: Off campus**; Usage Standard $0.01 of $5.00, Sealed 0 of 500. Reply 2.5 s. |
| Usage display | **Pass** | As above; Refresh usage works; "Show in work status panel" checked by default. |
| Sign out | **Pass, with residue** | Settings > Providers > BayLeaf > account row "..." > **Remove**: immediate, no confirmation, toast "Account removed", Providers back to "No providers yet". OpenCode's `credential` table then had 0 rows and `opencode.db` contained no key-shaped string, but **`opencode.db-wal` still contained 2 key-shaped strings** (counted, not printed). The key stays on disk until SQLite checkpoints the WAL, and possibly in free pages afterwards. |
| OAuth race, second try | **Not reproduced** | Removed the extension ("Removed BayLeaf"), reinstalled from the ZIP URL, pressed Allow and enable at 04:38:26 UTC and Connect 13 s later (scripted). Sign-in started normally with a new code (XP9S-AAHF). No "OAuth method not found" in the UI or in OpenCode's log. |
| Deny | **Pass** | Denied XP9S-AAHF on the host after checking the code; the guest showed "The sign-in was denied in the browser." with Try again. |
| Update available | **Not seen** | No newer version existed during the run. Whether a ZIP-sourced install is ever offered updates is untested. |

**Safari download check.** Opening the archive URL in Safari asked "Do you want to
allow downloads on 'codeload.github.com'?"; after Allow, Safari extracted it to
`~/Downloads/openchamber-bayleaf-main/` (folder, quarantine attribute set) and kept
no `.zip`. So "download the ZIP, then Browse ZIP archive" does not match what
Safari users get; the folder would need Browse folder, which the README describes
as a development install that reloads on file changes. Not installed this way.

## For the guide writer

1. **On a Mac without Xcode's tools, the install link fails.** Error text:
   "Could not clone that repository. POST /api/guests: HTTP 400". Until fixed, give
   Mac users the ZIP archive URL to paste into Settings > Extensions > Add
   extension, or tell them to accept Apple's tools prompt first (a large download;
   that route was not tested). Windows and Linux were not checked here.
2. **OpenChamber itself asks to install Apple's developer tools** seconds after
   first launch on such a Mac. Say what it is and that BayLeaf does not need it
   (the ZIP route avoids Git).
3. Safari asks to allow the website to open OpenChamber, then OpenChamber may stay
   behind Safari: tell people to switch to it.
4. The sign-in button is labelled **Connect**, under "Sign in with UCSC". The
   browser opens by itself; the approval page needs the UCSC (CILogon) login if
   not already signed in. Tell people to compare the code.
5. CILogon's consent page still names the client "BayLeaf AI Playground for UC
   Santa Cruz", an external registration outside the repo; screenshots of it will
   show the retired name.
6. Sign-out is "..." > Remove on the account row, with no confirmation. It does not
   revoke the key, and a copy can remain in OpenCode's database files for a while.
7. A ZIP install shows as "ZIP · v0.2.0"; do not promise in-app updates for it.

## Bugs to report (not filed)

- **Extension README:** the install instructions depend on Git without saying so;
  on stock macOS both URL routes fail. Suggest documenting the archive-ZIP route
  (or publishing a release ZIP) and naming the button "Connect".
- **OpenChamber 2.8.2, upstream:** a Git probe at first launch raises Apple's
  developer-tools prompt on a Mac without them; the guest-install error ("POST
  /api/guests: HTTP 400") hides the cause logged as `git network command failed:
  xcode-select: note: No developer tools were found`. After a deep link the window
  is not brought to the front.
- **OpenCode 2.4.3, upstream:** removing an account leaves the credential in the
  SQLite WAL until checkpoint.

## Controller notes

- Guest control: SSH tunnel to the guest's spacesd on loopback,
  `SystemService/Init` with a fresh token, then `DriverService/CallTool`. A
  "Cua Spacesd is requesting to bypass the system private window picker" prompt
  appeared on first capture and was allowed (controller artifact). The agent cursor
  overlay was turned off before guide captures.
- In OpenChamber, background (AX) text entry into React fields did not land;
  real input with `scope: desktop` did. Use it for text, check pixels after.
- One controller slip: a `strings` call in a guest check hit the Git stub (the
  prompt was already open from OpenChamber). Its result was discarded and redone
  with `grep` and `sqlite3`.
- Approvals used OpenChamber's browser panel on the host with Adam's session, after
  checking each code. The panel saves captures into the repo's ignored
  `.openchamber/screenshots/`; both were moved out to the private directory.

## Cleanup and artifacts

The guest was stopped and deleted with Lume 0.7.0 (`stop`, `delete --force`); both
Lume servers (0.7.0 and the standalone 0.6.1) then listed only the stopped base,
and `~/.lume` held only `cache` and the base. That removed the guest's OpenCode
data, including the WAL copy of the key. The SSH tunnel and `lume run` ended, the
controller token file was deleted, and the host browser tabs opened for approval
were closed. The key was not revoked (shared with other clients).

Private artifacts (not for git): `~/.local/state/bayleaf-ops/2026-12-03-macos-ext-192/`,
with raw captures in `shots/` (the unredacted approval page shows a home IP) and
the guide set in `guide/` (`01`-`15` in guide order plus `x1`-`x6` extras; the
approval page has its network box redacted; the codes shown are used or denied).

Limitations: one macOS release on a Cua base image, not Apple first-run setup; DMG
drag and first-open prompt untested; Chrome and the "Always Allow" choice untested;
the race was tested twice, not under load; no Sealed, accessibility, relaunch or
reboot checks. No commits, pushes, deploys, issue comments or account changes.
