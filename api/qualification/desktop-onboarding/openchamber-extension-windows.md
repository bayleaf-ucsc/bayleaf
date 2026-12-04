# Windows qualification: BayLeaf OpenChamber extension, fresh install (issue #192)

User-path qualification on 2026-12-04 UTC (evening of 2026-12-03 Pacific) of
[bayleaf-ucsc/openchamber-bayleaf](https://github.com/bayleaf-ucsc/openchamber-bayleaf)
0.2.0 (commit `618171d`) on a fresh Windows guest with **no git installed**, driven
through the guest desktop only. No terminal or CLI was used inside OpenChamber;
the guest shell was used only for staging the installer, reading logs and
independent checks.

**Result: PASSED with one blocking defect in the advertised install route.**
The `openchamber://` link and the pasted GitHub URL both fail without git. The
GitHub archive ZIP URL pasted into the same dialog works, and everything after
install (sign-in, models, default model, first reply, panel, doctor, usage,
sign-out) passed with no restart. The suspected "OAuth method not found" load
race was not reproduced; a related stale-list window was.

**Follow-up (2026-12-04):** extension 0.2.1 and later publish a release asset,
`releases/latest/download/openchamber-bayleaf.zip`, which the guide, the
launcher at https://api.bayleaf.dev/openchamber and its deep link now use. The
operator installed through that deep link end to end; it was not rerun on a
Git-less guest; the walkthrough video's macOS guest (which had Apple's developer tools) installed 0.2.4 from it.

## Environment

- Daytona `windows-medium`, `us`, daemon v0.222.0: Windows Server 2025
  Datacenter 10.0.26100.1742 x64, not Windows 11. 1024x768 desktop.
- `where git` found nothing; no git under Program Files. Not installed at any point.
- Default browser (HKU UserChoice for http and https: `MSEdgeHTM`): **Microsoft
  Edge** 155.0.4283.62, first-run wizard not yet completed.
- OpenChamber **2.8.2** x64 installer from
  `downloads.openchamber.dev/desktop/stable/`, SHA-256
  `65894499bcf8867e2fd895eb54d8a0a49272335d0f1ad10e3fc87e412819bbb1`, equal to
  GitHub's published digest; Authenticode NotSigned. About page: 2.8.2 "Up to
  date", OpenCode **2.4.3** (bundled server). The installer registered the
  `openchamber:` URL scheme for the user.
- Lifecycle: `autoStopInterval: 30`, `autoPauseInterval: 0`,
  `autoDeleteInterval: -1`, returned `autoDestroyAt` three hours out. The
  installer showed setup on the first launch, about 75 seconds after creation:
  the silent early-boot exit recorded in [windows.md](windows.md) did not recur.
- Approver: OpenChamber's browser panel on the operator's host, signed in to
  BayLeaf as the operator, under explicit authorization for this run.

## Checkpoints

| # | Step | Result | Evidence |
|---|---|---|---|
| 1 | Install OpenChamber 2.8.2 | PASS | digest match; app opened on Zen's Big Pickle |
| 2 | Deep link from Edge | PASS (OS prompt) | Edge: "This site is trying to open OpenChamber", Open; Add extension dialog opened prefilled |
| 3 | Add with git URL, defaults, no git | **FAIL** | toast "Could not clone that repository." / "POST /api/guests: HTTP 400" |
| 4 | Fallback: archive ZIP URL in the same dialog | PASS | approval dialog for BayLeaf v0.2.0 |
| 5 | Allow and enable | PASS | card "BayLeaf, ZIP · v0.2.0, Enabled" |
| 6 | Connect provider, search BayLeaf | PASS | one result, BayLeaf logo |
| 7 | Sign in with UCSC, first attempt | PASS (no OAuth error), then cancelled by tester | see below |
| 8 | Sign in, retry | PASS | code 5W5V-AKRA matched; credential created 0.3 s after Approve |
| 9 | Providers connected, 4 models, no restart | PASS | DeepSeek V4.1 Flash 1017, GLM 5.3 Flash, Amazon Ergo, Kimi K3.1 Pro |
| 10 | Composer default model | PASS | DeepSeek V4.1 Flash 1017, equal to `RECOMMENDED_MODEL` |
| 11 | First reply | PASS | 2.8 s, no project needed; charged to the key |
| 12 | BayLeaf panel | PASS | leaf on the right rail; Run doctor and four links |
| 13 | Run doctor card | PASS | 9 of 9 ok |
| 14 | Usage display | PASS | Standard $0.0090 / $5.00, Sealed 0 / 500 requests |
| 15 | Sign out | PASS | Remove, toast "Account removed", Zen-free empty provider list |
| 16 | Update available | NOT SEEN | 0.2.0 is the latest; ZIP installs probably cannot be offered updates |

### (1) URL install without git

The deep link and a pasted `https://github.com/bayleaf-ucsc/openchamber-bayleaf`
both land in the same Add extension dialog (Git identity and Projects left at
defaults). With no git, **Add** fails at once. OpenChamber's `main.log`:

```
[electron] dispatching deep-link { type: 'extensions', valueLen: 7 }
[guests] git network command failed: no output
```

OpenChamber does not say git is missing. The dialog itself advertises
"HTTPS Git/ZIP URL", and pasting
`https://github.com/bayleaf-ucsc/openchamber-bayleaf/archive/refs/heads/main.zip`
(GitHub's archive, which redirects to `codeload.github.com`) installed 0.2.0
with no git. There is no GitHub release asset; this archive is the "release ZIP"
available today. `extensions.json` records the install as source `"zip"` with
no URL, so OpenChamber likely has nothing to check for updates (inferred, not
exercised with a newer release); the doctor's Extension check compares with
GitHub and would still report a new version. A deep link carrying the ZIP URL
(`openchamber://extensions/install?url=` plus the encoded archive URL) was
**not tested**.

### (2) "OAuth method not found"

Not reproduced in three post-install attempts. First sign-in, about 60 seconds
after Allow, started normally. On a second install (remove, re-add by ZIP,
Allow, then Providers within 5 seconds), Connect provider's search answered
**"No providers found"** for BayLeaf and stayed stale for at least 25 seconds,
although the composer behind it had already switched to "Select model" (Zen
hidden, so the plugin was loaded). Going back and searching again did not help;
closing and reopening Settings listed BayLeaf, and Sign in started normally.
Neither log contains "method not found".

The first attempt shows a real trap. A Windows Backup toast covered the
waiting card; dismissing it also closed the Settings dialog. OpenCode logged
`integration oauth attempt closed ... reason=cancelled` at 04:29:51; the browser
approval of that code nine seconds later showed **Approved**, but OpenChamber
stayed "Not connected" and no credential was created. This is the README's
cancelled sign-in caveat. The retry succeeded with the card left open.

### (3) First reply charged to the key

The dashboard showed today's standard usage at $0.0082 at 04:31:46, before the
prompt, and $0.0090 at 04:32:14, after the reply: **+$0.0008** on the key. The
doctor reported the same $0.0090 and "Network: Off campus: BayLeaf uses your
key, as it should": the Daytona network (Megaport, 152.236.0.3) is not campus,
so Campus Pass did not apply. The doctor's own model turn was not separately
measured.

### Doctor card (all ok)

Extension "Version 0.2.0, the latest"; Sign-in "Signed in with the extension";
Account "The key works, for amsmith@ucsc.edu"; Models "4 BayLeaf models
available ... matching BayLeaf's list"; Default model DeepSeek V4.1 Flash 1017,
"BayLeaf's recommended"; OpenCode Zen "Hidden on purpose"; Skills "3 BayLeaf
skills, each listed once"; Network off campus; Usage $0.0090 of $5.00, 0 of 500
Sealed.

## Guide-writer warnings

1. **Windows users without git cannot use the button or the repository URL.**
   Give the archive ZIP URL for Settings > Extensions > Add extension, or ship
   a ZIP deep link once tested. Most Windows machines have no git.
2. **Edge asks before opening OpenChamber** ("This site is trying to open
   OpenChamber", Open/Cancel, optional "Always allow"). The run used a staged
   local page, so the prompt said `file://`; from a web page it names the site.
3. **Keep Settings open while waiting.** Closing it, or a stray click outside it,
   cancels sign-in, and a later browser approval still says Approved but does
   nothing. Then click Connect again and approve the new code.
4. **If BayLeaf is missing in Connect provider right after Allow,** close and
   reopen Settings.
5. **Sign-in opens CILogon in the default browser,** whose consent page names
   the client "BayLeaf AI Playground for UC Santa Cruz", the retired product
   name. First-time Edge users also meet Edge's multi-screen welcome wizard.
6. **The approval page shows a red "different network" box** when the
   approving browser is elsewhere (as in this run). A user approving in the
   same Windows browser should not see it; this run did not show that case.
7. **Usage:** Settings > Usage lists 26 providers with Claude selected; BayLeaf
   is last. The extension's card in Settings > Extensions shows a plain leaf
   glyph, the provider shows the BayLeaf logo.
8. **Sign-out** (Providers > BayLeaf > ... > Remove) has no confirmation and
   does not revoke the key. Removing the extension also has no confirmation and
   brings Zen's Big Pickle back as the default.
9. **Not a fresh-machine failure:** no restart was needed at any step, and no
   project folder is needed for the first reply.

## Findings to route elsewhere

- Extension README: step 1 needs a git prerequisite or a ZIP route (above).
- OpenChamber: the failed clone does not mention git; ZIP sources keep no
  update URL; the Connect provider list goes stale after a plugin load.
- After Remove, `opencode.db` held no `sk-bayleaf-` string but
  `opencode.db-wal` still held one copy of the key until checkpoint (OpenCode
  storage, not the extension). The guest was deleted, so none remains.
- CILogon client display name still says "BayLeaf AI Playground".

## Evidence and cleanup

Private, outside git, mode 0700:
`~/.local/state/bayleaf-ops/2026-12-03-win-ext-onboarding/`. `guide/` holds the
22 sanitized guide screenshots (guest frames 1024x768 PNG; host approval pages
960 px JPEG with the operator's network line redacted), hashed in
`guide-manifest.sha256`. `shots/` holds unredacted originals; the full frame
trace is under `~/.local/state/daytona-computer/sessions/ext-win/`. No key or
still-valid device code appears; the request codes shown were consumed,
cancelled or denied (the third, 2MJ4-BZXB, was cancelled in OpenChamber and
then denied in the browser).

Guest deleted 04:36:51 UTC (HTTP 200); exact-ID detail **404** and an empty
inventory at 04:37:12. It lived about 13 minutes, roughly $0.09 at the
$0.407/hour estimate. The BayLeaf key was not revoked; the host browser tab
opened for approval was closed.

Not qualified: Windows 11, ARM64, a guest-browser CILogon login, an actual
extension update, the ZIP deep link, app relaunch persistence and Sealed.
