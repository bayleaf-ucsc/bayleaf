# Run evidence: desktop-onboarding-smoke

Dated record of past runs of [`desktop-onboarding-smoke.md`](../playbooks/desktop-onboarding-smoke.md), newest first unless noted.
Consult for diagnosis; current procedure lives in the linked file.

- 2026-12-03: BayLeaf OpenChamber extension 0.2.0 fresh-install runs (issue #192)
  on macOS (local Lume, no Git) and Windows (Daytona Server 2025, no Git): the
  repository-URL install (deep link and paste) FAILED without Git ("Could not
  clone that repository"); pasting GitHub's branch archive ZIP worked, and
  everything after install PASSED. Fixed after the runs by a CI-published release
  ZIP (0.2.1+) and the launcher page, whose ZIP deep link the operator then proved
  end to end on a machine with Git; neither Git-less run was repeated with it, and
  relaunch persistence was not tested. Surprises: Apple's
  developer-tools prompt at first launch; Settings closed by a toast cancels the
  sign-in; a stale Connect provider list until Settings reopens; the key lingers
  in OpenCode's SQLite WAL after Remove. Details in
  `api/qualification/desktop-onboarding/openchamber-extension-{macos,windows}.md`.
- 2026-12-03: macOS user-path run of the standalone-CLI workaround PASSED
  (OpenChamber 2.8.2, CLI 2.4.4 via the curl installer, local Lume guest).
  Surprises: `cua sandbox create` failed for lack of a guest IP; Cua binaries
  could not reach the guest; the installed CLI needed `exec $SHELL`. Details in
  `api/qualification/desktop-onboarding/macos.md`.
- 2026-12-03: Windows user-path run of the standalone-CLI workaround PASSED
  (OpenChamber 2.8.2, CLI 2.4.4, Daytona Server 2025, guest `b169e883`, about
  19 min). Surprises: installer silent exits in the first minutes after boot;
  the helper's Linux default `cwd` and PowerShell quote stripping broke guest
  commands; the CLI leaves a background `serve --service` running. Details in
  `api/qualification/desktop-onboarding/windows.md`. Windows 11 still untested.
- 2026-12-02: Verified release digests and inspected the Windows x64 installers:
  2.7.2 includes `resources/opencode-cli/opencode.exe`; 2.7.3 and 2.8.2 ship
  `resources/opencode-server/serve.mjs` instead. Canonical discovery returned HTTP
  200 and `test:claim-curl` passed. Standalone CLI login and GUI handoff on a
  current Windows guest remain untested.
- 2026-11-11: Derived from three successful platform runs with OpenChamber 2.7.0
  and OpenCode 2.2.6, not an independent replay of this assembled document. Fixed
  delete-on-idle-stop handoff loss; recorded Linux sandbox/PATH repairs and an
  accidental default-provider request. macOS used guest-only direct control with
  VPN unchanged. Trusted-browser agent approval succeeded without privileged bypass.
- 2026-11-17: Added the hosted Mac route after a desktop smoke and a separate
  guest click probe. The checkout's five-minute wall-clock default deleted
  the first guest; a persistent replacement preserved disk. Browser approval
  alone did not prove that an interrupted guest client saved the login.

## Moved from the body

Original wording, verbatim, as it stood in the procedure.

Frontmatter status:

```text
status: exercised-components
```

Opening provenance:

```text
The platform instructions were derived from successful runs; this assembled
playbook has not yet had an independent clean-room replay.
```

Windows route, environment:

```text
  `windows-medium` tested Windows Server 2025 x64, not Windows 11.
```

Windows route, transient screen:

```text
A transient request to install OpenCode
  resolved to the bundled binary without intervention in the observed release.
```

Linux route, repairs:

```text
The
  observed Electron sandbox-helper permission failure was repaired with the
  package's root-owned helper at mode 4755, **not** `--no-sandbox`. First record
  the failure; apply this repair only for the same verified package/condition.
  An old PATH OpenCode required using the explicit bundled CLI instead.
```

macOS local route, guest version:

```text
Check cache dry-run and disk headroom before create. The successful guest was
  macOS 26.5.2 arm64. Use the official ZIP,
```

macOS local route, control path:

```text
Direct
  authenticated guest CLI control worked while daemon-backed control did not;
  follow that record rather than installing a host driver or disabling a VPN.
```

Lifecycle settings:

```text
`autoDeleteInterval: 0` means
delete on stop, whereas `-1` disabled it in the exercised API. Preserve disk
across idle stop and verify a separate maximum-lifetime backstop. For local Cua,
the requested TTL was not reflected in `expires_at`; an exact-owned-guest watchdog
provided the backstop. A requested timeout is not evidence of enforcement.
```

Synthetic task alternative:

```text
Windows' exercised alternative read `2,3,5` from an input
  file and wrote exactly `10` to a separate output file.
```

Initial run outcome:

```text
The initial runs found canonical onboarding working on all three environments.
Historical Windows discovery aliases returned 404: keep that separate from a
canonical-login failure. Sealed, Windows 11, broad accessibility, project permission
boundaries and reboot behavior were not qualified. This procedure
```

Logout behavior:

```text
OpenCode 2.2.6 noninteractive logout required both integration target
and credential label; inspect
```

Recording step:

```text
Update the selected platform record and this refinement log after a run. Propose
```
