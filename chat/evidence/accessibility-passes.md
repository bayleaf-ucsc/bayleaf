# Chat accessibility passes: run records

Dated records of accessibility evidence runs against production Chat. Read for
diagnosis and provenance. The current conformance statement is
[`../../politics/VPAT-chat.md`](../../politics/VPAT-chat.md); the current
procedure is the
[accessibility-evidence playbook](../../.agents/skills/bayleaf-ops-router/playbooks/accessibility-evidence.md).

## 2026-12-17: headless pass on Open WebUI v0.13.5 (issue #68, partial)

**Scope delivered.** Everything in issue #68 that needs no screen reader:
axe-core, keyboard-only traversal, accessibility-tree inspection, live-region
logging during streaming, zoom/reflow at 200% and 320 CSS px, reduced motion.
Surfaces: sign-in page, a streamed conversation, model picker, toolkit toggles
and one Web Context tool call, the Help model, folders, Temporary Chat.

**Scope not delivered.** The real assistive-technology session the issue asks
for. The operator does not use a screen reader and has no participant. The
protocol for that session is
[`../../politics/VPAT-chat-screen-reader-protocol.md`](../../politics/VPAT-chat-screen-reader-protocol.md).
Issue #68 stays open on that item. Videos were not committed with git-lfs (see
"Media").

**Environment.** `chat/vpat-recordings/pass.mjs` at this commit; Playwright
1.61.1 with its bundled headless Chromium 149.0.7827.55 on macOS; axe-core
4.14.1; `https://chat.bayleaf.dev/api/version` returned `0.13.5`. Light theme,
1280x720 unless a scene says otherwise. Final full run 18:18 to 18:24 UTC; the
`folders` manifest is from a re-run at 18:31 UTC (see "Deviations").

**Identity and content.** The dedicated non-admin `probe@bayleaf.dev` account,
signed in with the ignored bootstrap file from the primary checkout
(`BAYLEAF_PROBE_BOOTSTRAP`); the session token was injected into the headless
browser's localStorage and never written to disk, logs, manifests or media. No
administrator credential was used and no production configuration was changed.
All prompts were fixed synthetic strings beginning "Synthetic accessibility
check". CILogon was not exercised beyond confirming that the sign-in button
navigates to `cilogon.org`.

**Marking and deletion.** Every saved chat was tagged at creation with
`chat_variables.bayleaf_probe = bayleaf-vpat-v1:<ms>:<uuid>` by intercepting
the page's own completion request, and its id was read from the reply. Deletion
checks the owner and the exact marker before `DELETE`, then requires `401` on a
follow-up `GET`. The run refuses to start unless the account has no chats, and
sweeps after every scene.

Final full run, verbatim:

```text
{"scene":"signin","result":"ok","seconds":16}
{"scene":"landing","result":"ok","seconds":31}
{"scene":"conversation","result":"ok","seconds":23}
{"scene":"conversation","cleanup":{"results":{"4ce7a125":"deleted_by_api"},"chatsRemaining":0,"foldersRemaining":0}}
{"scene":"picker","result":"ok","seconds":12}
{"scene":"toolkits","result":"ok","seconds":32}
{"scene":"toolkits","cleanup":{"results":{"4e5ee58f":"deleted_by_api"},"chatsRemaining":0,"foldersRemaining":0}}
{"scene":"keyboardFlow","result":"ok","seconds":48}
{"scene":"help","result":"ok","seconds":11}
{"scene":"help","cleanup":{"results":{"1dd01d7d":"deleted_by_api"},"chatsRemaining":0,"foldersRemaining":0}}
{"scene":"folders","result":"ok","seconds":39}
{"scene":"temporary","result":"ok","seconds":36}
{"scene":"reflow","result":"ok","seconds":41}
{"scene":"motion","result":"ok","seconds":44}
{"final_cleanup":{"results":{},"chatsRemaining":0,"foldersRemaining":0}}
```

Scenes with no cleanup line deleted their own chats: `keyboardFlow` through the
interface by keyboard (then confirmed absent by API), `folders` by deleting the
folder with its contents through the interface (chat `GET` returned `401`),
`reflow` and `motion` by exact-id API deletion inside the scene; `temporary`
created no saved chat (the list stayed empty and no chat id was returned).
The account ended with zero chats and zero folders. Earlier development runs
the same morning followed the same discipline and each ended at zero.

**Headline measurements** (full detail in the per-scene manifests under
[`../../politics/vpat-chat-videos/2026-12-17/`](../../politics/vpat-chat-videos/2026-12-17/)):

| Measure | Result |
|---|---|
| axe-core, 19 page states | `meta-viewport` 19/19; `color-contrast` 15/19 (27 nodes); `aria-required-children` 9/19; `nested-interactive` 1 (2 nodes); `label-content-name-mismatch` 1; `list` 1. Nothing else. |
| Interactive controls without an accessible name | 0 |
| Distinct controls reached by keyboard | 67; 62 with an outline or ring; 5 text inputs with only a caret |
| Tab laps | Closed on sign-in (2 stops), opening screen (19 stops sidebar closed, 27 open), conversation (29 stops) |
| `Tab` consumed | "Code Editor" in an answer; exit `Escape` then `Tab`; no `aria-describedby` |
| Streamed answer, 7.6 s | status region: "Generating...", "Response complete"; log: 180 additions, 126 with text, 2,042 characters added, 4 text edits, 135 removals; final transcript 1,041 characters |
| Toolkit toggles | `menuitemcheckbox`; `checked` false to true on `Enter` (Web Context) and `Space` (Code Sandbox), back to false on second `Space`; request carried `tool_ids: ["web_context_toolkit"]` |
| Temporary Chat | no state attribute, no live text; request `chat_id` prefixed `temporary`; 0 chats persisted |
| Reflow | no horizontal page scroll at 640x360 or 320x256 CSS px on sign-in, opening screen, conversation |
| Reduced motion | same animation names during streaming with and without `reduce`; none visible 6 s after completion |

**Media (outside git).** Screenshots and videos were written to
`chat/vpat-recordings/out/2026-12-17/` in the worktree that ran the pass, which
`.gitignore` excludes. They are named by the criterion they illustrate. They
show only the synthetic account and synthetic prompts; no token appears in
them. Total 3.6 MB: 27 PNG screenshots (1.6 MB) and five H.264 videos (2.1 MB)
recorded from the live headless page, not rrweb replays:

| File | Shows | Size | Length |
|---|---|---:|---:|
| `4.1.3-streamed-answer.mp4` | typing, streaming, a full tab lap including the code-editor exit | 380 kB | 23 s |
| `4.1.2-toolkit-toggle-and-tool-call.mp4` | composer menu, Tools view, toggles, a Web Context turn | 424 kB | 33 s |
| `2.1.1-keyboard-stop-and-delete.mp4` | Stop by keyboard, Chat actions, Delete, confirm | 702 kB | 48 s |
| `2.1.1-folders-keyboard.mp4` | create folder, move chat by menu, delete folder | 478 kB | 37 s |
| `1.4.10-reflow-320.mp4` | 320x256 CSS px: opening screen, sidebar overlay, conversation | 135 kB | 20 s |

Whether to publish any of these (git-lfs as the issue proposed, or a release
asset) is the operator's call. A worktree is temporary: copy the directory
somewhere durable before removing it, or re-run the pass.

**Decisions made in this run, and why.**

- *Local Playwright instead of Cloudflare Browser Run.* The pass needs the
  DevTools accessibility tree, media-feature emulation and a mutation log
  installed before page scripts. A local browser gives all three, records true
  video instead of a DOM replay, and leaves no 30-day full-DOM archive with a
  third party. Cost: the run comes from the operator's laptop rather than a
  neutral network location, which does not matter for accessibility.
- *Manifests in git, media out.* Manifests are small text with synthetic
  content and make each claim checkable. Media was held back as instructed.
- *Code Sandbox: toggle tested, tools not invoked.* The same pseudo-user owns
  the sandbox fixture behind the `/api/sandbox` and `/api/sandbox/wake`
  monitors, which expect it in standby. Whether a Chat tool call would wake
  that same machine was not established, and finding out by trying risks a
  false alarm on the public status page. The Web Context turn exercises the
  same tool-call interface; sandbox-specific output (previews, the desktop
  and browser tools) remains untested.
- *At most three chats at a time.* The production browser probe shares this
  account and aborts its cleanup when it lists more than five chats.
- *Help prompt avoids tools.* Asking Help what groups the account is in would
  put internal group names into manifests and video.
- *`ws` bumped by `npm audit fix`* in `chat/vpat-recordings/` (advisory
  GHSA-37g9-w4hg-h9qr, a transitive dependency of `puppeteer-core`).
  `record.mjs`, which uses it, was syntax-checked but not re-run.

**Deviations and failed assumptions.**

- The first tab-walk assumed focus starts at the top of the document. It
  starts in the composer. Laps are now recorded from wherever focus is and
  rotated to document order.
- A naive lap never ended: `Tab` kept returning the same "Code Editor" field,
  wider each time. That is finding 2.1.2, and the walker now detects a consumed
  `Tab` and tries the conventional exits.
- Arrow keys were assumed to work in the Tools view. They do not; the first
  attempt toggled nothing and the request showed `tool_ids: []`. The scene now
  uses `Tab`, and the manifest records that arrows moved nothing.
- A late change to the live-region logger read `innerText` inside the mutation
  callback. With that one change the composer stopped accepting typed text
  during start-up and two `folders` runs failed before any chat was created
  (nothing to clean up; the account was verified empty). Reverting to
  `textContent` restored it. The instrument was disturbing the page. The
  `folders` manifest is from the run after the revert; the other ten manifests
  predate the change and are unaffected.
- The keyboard disclosure test in `keyboardFlow` found no reasoning block in
  the final run's stopped answer, so that manifest records
  `disclosure.present: false`. Disclosure state under the keyboard is
  evidenced by the tool-call disclosure in `toolkits` instead.
- Headless screenshots hide the text caret, so the composer's only focus
  indicator is not visible in `2.4.7-composer-focused-*.png`. The claim rests
  on computed styles.
- Emulated viewports stand in for browser zoom, and the emulated media feature
  for an operating-system motion setting. Neither was cross-checked on a real
  device.

### Same day: Accessibility Mode follow-up and upstream retest

**Accessibility Mode on production (19:53 UTC).** While reading upstream's
reports it became clear that Open WebUI gates several fixes on a per-user
setting the pass had not touched. A new `accessibilityMode` scene turned the
setting on for the probe account through the user-settings API
(read-modify-write), re-checked four states, and turned it off again in a
`finally` block. Output:

```text
{"scene":"accessibilityMode","result":"ok","seconds":17}
{"final_cleanup":{"results":{},"chatsRemaining":0,"foldersRemaining":0}}
```

The manifest records `restored: true`, `viewportMeta` with `maximum-scale=5`,
no `color-contrast` violation in the opening screen, open sidebar, model picker
or Create Folder dialog, a composer whose computed style changes on focus, and
focus returning to "Selected model: Basic" after `Escape`. This is a per-user
setting on the synthetic account, not production configuration. No chat was
created.

**Stock retest for upstream (19:39 to 19:47 UTC).** Upstream requires
reproduction on the latest release and on `dev`. `chat/vpat-recordings/stock/`
starts a disposable container with no volume, creates one local admin, one
trivial tool, and points it at a scripted model (`mock_llm.py`) so answers,
long streams and tool calls are deterministic and involve no BayLeaf
credential or inference. Four runs: image `v0.14.1` and image `dev` (revision
`ee4b7d5e0`, equal to the head of upstream `dev` when the reports were filed),
each with defaults and with Accessibility Mode on. Chromium 149.0.7827.55.

| Check | v0.14.1 | v0.14.1, mode on | dev | dev, mode on |
|---|---|---|---|---|
| Code block captures `Tab` | yes | yes | yes | yes |
| Temporary Chat exposes no state | yes | yes | yes | yes |
| Focus to body after Stop | yes | yes | yes | yes |
| Grouped tool calls named "Toggle details" | yes | yes | yes | yes |
| Non-tab button inside the tab strip `tablist` | yes | yes | yes | yes |
| Streaming adds about 2.4x the reply's text as fragments | yes | yes | yes | yes |
| Cursor pulse, spinner and token fade under reduced motion | yes | yes | yes | yes |
| Tools view drops focus, ignores arrows | no | no | no | no |
| Sign-in title is not a heading | no | no | no | no |
| `maximum-scale=1` | yes | no | yes | no |
| Secondary text contrast failures | yes | no | yes | no |
| Composer has no focus style | yes | no | yes | no |
| `Escape` from the model picker drops focus | yes | no | yes | no |

The first five rows were filed as open-webui#36595 to #36599. Dispositions for
the rest are in
[`../../politics/vpat-chat-upstream-drafts.md`](../../politics/vpat-chat-upstream-drafts.md).
The four `repro.json` files and their screenshots are with the other media
(`out/stock-*/`), not in git.

**Deviations in the retest.**

- Writing the user-settings object before the interface had loaded once left a
  fresh instance with no model selected. Settings are now changed only after
  the first load, by read-modify-write.
- The "What's New" dialog reopened in each new browser context. One walk
  pressed `Enter` on a changelog link and navigated to GitHub, which showed up
  as animation names from GitHub's own stylesheet. The harness now records the
  seen version the way the dialog's own button does.
- A single tool call does not produce the grouped row. The mock returns two
  calls so the "Toggle details" row appears.
- The `role="log"` container that the production pass measured does not exist
  on v0.14.1; the retest measures whichever live region receives the most
  additions and reports its attributes.
- Upstream's `dev` build identifies itself as `0.14.1`; the image revision
  label is what distinguishes it.
- The rate-limit warning in the playbook is real but was not what stopped the
  `folders` scene earlier in the day (that was the logger).

**Media copy.** The ignored `out/2026-12-17/` directory was copied to
`/Users/adam/Documents/bayleaf-vpat-media/2026-12-17` (3.6 MB, compared
identical) so it survives removal of the worktree.
