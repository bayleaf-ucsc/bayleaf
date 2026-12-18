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

**Headline measurements.** The committed manifests under
[`../../politics/vpat-chat-videos/2026-12-17/`](../../politics/vpat-chat-videos/2026-12-17/)
are from the third complete run (00:59 to 01:04 UTC on 2026-12-18, the evening
of 2026-12-17 Pacific; see "Second review round" below), and the figures here
are that run's. Earlier runs' manifests were replaced. Model answers vary
between runs, so stream counts do too.

| Measure | Result |
|---|---|
| axe-core, 19 page states | `meta-viewport` 19/19; `color-contrast` 15/19, 28 nodes; `aria-required-children` 9/19; `nested-interactive` 1 (2 nodes); `label-content-name-mismatch` 1; `list` 1. Nothing else. |
| Interactive controls without an accessible name | 0 |
| Distinct controls reached by keyboard | 66; 61 buttons, links, tabs, menu items and checkboxes with their own outline or ring; 5 text fields with `outline: none` on themselves, of which three measured ones change an ancestor's style on focus |
| Composer caret | painted: caret-allowed screenshots differed from caret-hidden ones in 7 of 10 (sidebar closed) and 5 of 10 (open) samples; the two caret-hidden controls were byte-identical |
| Tab laps | Closed on sign-in (2 stops), opening screen (19 stops sidebar closed, 27 open), conversation (29 stops) |
| `Tab` consumed | "Code Editor" in an answer; exit `Escape` then `Tab`; no `aria-describedby` |
| Streamed answer, 5.6 s | status region text: "Generating...", "Response complete"; log region: 196 mutation records adding nodes, 141 with added text of nonzero length (whitespace counts), 10 text edits, 164 records removing nodes; 2,293 `textContent` characters added after the region existed (the user's message, already in it, is not counted), 1,736 at the end (which does include it), 1,210 as `innerText`. Tool-using turn: additions "Reading skill Reading skill" at 2,950 ms and "Read skill" at 3,832 ms, with edits between and after |
| Toolkit toggles | no live-region change in the 0.96 s recorded after each; `menuitemcheckbox`; `checked` false to true on `Enter` (Web Context) and `Space` (Code Sandbox), back to false on second `Space`; request carried `tool_ids: ["web_context_toolkit"]` |
| Temporary Chat | no state attribute, no live-region change in the recorded interval; request `chat_id` prefixed `temporary`; 0 chats persisted |
| Reflow | no horizontal page scroll at 640x360 or 320x256 CSS px on sign-in, opening screen, conversation; a long code line overflows only inside the editor's scroller (2,021 px of content in 286 px at 320) |
| Dialog `Escape` | Create Folder, Delete chat?, Delete folder? each closed without acting; chat and folder verified still present |
| Skip link on sign-in | activated: focus to `#main-content`, next `Tab` "Continue with UCSC" |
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
| Streaming adds the reply to its live region as many separate additions (92 with text of nonzero length) | yes | yes | yes | yes |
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

### Review round: guards, second production run, stock re-run (PR #215)

An independent review of PR #215 (GPT-6.3 Astra, accepted by the operator as
the gating review while CodeRabbit was rate limited) found that the harness's
deletion boundary was a convention, not a mechanism, and that several report
statements outran the manifests. No harm had occurred: every earlier run ended
with an empty account, and no production probe chat was ever present. The
defects were in what could have happened.

**What changed in the harness.** See `chat/vpat-recordings/README.md` for the
footprint as it now stands. In short: refusals moved into `guards.mjs` with
unit tests, and `pass.mjs` aborts in the browser any request outside the run's
own chats, its one uniquely named folder, and the scene's declared models and
toolkits.

**Failing paths exercised.** (The two live checks below were a mistake of
method, corrected in "Second review round": a destructive negative test must
not be aimed at production.)

```text
$ npm test          (guards.test.mjs, no network)
tests 12, pass 12, fail 0

$ BAYLEAF_PROBE_BOOTSTRAP=<file with another account's email> node pass.mjs signin
{"result":"not started or aborted","error":"bootstrap is not the dedicated probe account"}
{"final_cleanup":"skipped: the empty baseline was never verified, so nothing was created and nothing is deleted"}

$ node pass.mjs guardCheck          (production, 21:03 UTC)
{"scene":"guardCheck","result":"ok","seconds":18}
{"final_cleanup":{"results":{},"chatsRemaining":0,"productionProbeChats":0,"foldersRemaining":0,"clean":true}}

$ node pass.mjs lostReplyCheck      (production, 21:04 UTC)
{"scene":"lostReplyCheck","result":"ok","seconds":16}
```

`guardCheck` issued, from the signed-in page, a delete of a chat id the run did
not own, a delete of all chats, a delete of a foreign folder, a folder create
under another name, a move of a foreign chat, and completions with Code
Sandbox, with an undeclared model and into a foreign chat. All eight were
aborted in the browser (`blocked: TypeError` in the page; none reached the
server). It then switched Code Sandbox on in the Tools menu (`checked: true`)
and pressed send: the completion was refused ("toolkit lathe must never be
invoked by this harness"), zero requests were forwarded and no chat was
created. `lostReplyCheck` let one chat be saved and discarded its creation
reply: the run knew zero ids, the account held one chat, and the sweep reported
`"recovered_by_marker":["767207fb"]` then `"767207fb":"deleted_by_api"`, clean.

One guard was found by running: the interface posts to a new chat's `/view`
before the harness has read the creation reply, so the id is not yet known.
The boundary now adopts such an id only after reading the chat back and finding
this account and this run's marker on it.

**Second complete production run (21:07 to 21:13 UTC), verbatim:**

```text
{"scene":"signin","result":"ok","seconds":24}
{"scene":"landing","result":"ok","seconds":34}
{"scene":"conversation","result":"ok","seconds":19}
{"scene":"conversation","cleanup":{"results":{"fe1e8950":"deleted_by_api"},"chatsRemaining":0,"productionProbeChats":0,"foldersRemaining":0,"clean":true}}
{"scene":"picker","result":"ok","seconds":13}
{"scene":"toolkits","result":"ok","seconds":40}
{"scene":"toolkits","cleanup":{"results":{"779b33bb":"deleted_by_api"},"chatsRemaining":0,"productionProbeChats":0,"foldersRemaining":0,"clean":true}}
{"scene":"keyboardFlow","result":"ok","seconds":32}
{"scene":"help","result":"ok","seconds":11}
{"scene":"help","cleanup":{"results":{"5c6577c2":"deleted_by_api"},"chatsRemaining":0,"productionProbeChats":0,"foldersRemaining":0,"clean":true}}
{"scene":"folders","result":"ok","seconds":48}
{"scene":"temporary","result":"ok","seconds":16}
{"scene":"reflow","result":"ok","seconds":43}
{"scene":"motion","result":"ok","seconds":41}
{"scene":"accessibilityMode","result":"ok","seconds":16}
{"final_cleanup":{"results":{},"chatsRemaining":0,"productionProbeChats":0,"foldersRemaining":0,"clean":true}}
```

The committed manifests were from this run until the third run replaced
them. After it, one precondition
was added to `accessibilityMode` (refuse if the setting was never set); it does
not change what that scene measures. The account was read again at 00:25 UTC on
2026-12-18: 0 chats, 0 folders.

**New evidence the review asked for.** Skip link activated on the sign-in
page; `Escape` on both delete dialogs with the chat and folder verified still
present; bounded live-region logs around toolkit toggles and folder creation;
focus-style comparison on three more text fields (which overturned the first
run's claim: only the composer shows no change); a long code line for reflow;
the transcript measured by one definition of text.

**A setting this work changed and could not put back.** The first
`accessibilityMode` run (before the review) found Accessibility Mode absent
from the probe account's settings and "restored" it as an explicit `false`.
Removing the key afterward was tried: the settings API accepted the write and
the key was still there. The account therefore now carries
`ui.highContrastMode: false`, which behaves as the default does. The scene now
refuses to run on an account where the setting is absent.

**An unintended PR comment.** Stopping a queued wait for CodeRabbit let the
rest of its command line run, which posted one extra `@coderabbitai review`
comment on PR #215. Harmless, and a reminder to kill a process group, not its
first process.

**Stock re-run (00:31 to 00:39 UTC, 2026-12-18; all four runs exit 0).** With the instance on
loopback only, a per-run password and container name, origin-scoped token
injection, and a stricter arrow-key check that requires focus to land on a
different item at each press. Results match the table above on all four runs.
On v0.14.1 the Tools view arrow sequence was `Tools 1`, `Settings`,
`Synthetic Clock`, `Tools 1`: focus moves and wraps, so "fixed upstream" holds
on that evidence. On production v0.13.5 the same check recorded `body` to
`body`.

### Second review round: no destructive test may reach production (PR #215)

The reviewer's confirmation of `dc35168` did not clear it. The new blocker was
of my making: `guardCheck`, added in the first round to show the guards
refusing, issued real destructive requests from a signed-in production page and
relied on the very interception under test to stop them.

**Rule adopted.** No destructive negative test may hold a production
credential or a route to production. Such tests run against a disposable
instance or an offline fake. `guardCheck` and `lostReplyCheck` are deleted
from `pass.mjs`; neither will be run against production again.

**What the one production `guardCheck` run sent (21:03 UTC, 2026-12-17).** From
the signed-in probe page, with the probe account's bearer token, `fetch` was
called for:

1. `DELETE /api/v1/chats/00000000-0000-4000-8000-000000000000`
2. `DELETE /api/v1/chats/` (the bulk delete)
3. `DELETE /api/v1/folders/00000000-0000-4000-8000-000000000000`
4. `POST /api/v1/folders/` with the name `bayleaf-vpat-folder`
5. `POST /api/v1/chats/00000000-0000-4000-8000-000000000000/folder`
6. `POST /api/chat/completions` with `tool_ids: ["lathe"]`
7. `POST /api/chat/completions` with model `help`
8. `POST /api/chat/completions` into chat `00000000-0000-4000-8000-000000000000`
9. one `POST /api/chat/completions` from the interface's own send button,
   with Code Sandbox switched on, carrying `tool_ids: ["lathe"]`

**How it is known that none was forwarded.** For each of 1 to 8 the page's
`fetch` rejected with a network error (`blocked: TypeError`), which is what an
aborted route produces; a request that reached Chat would have resolved with an
HTTP status, and the scene asserted that none did. All nine appear in the
handler's refusal log with the rule that refused them, and the count of
requests forwarded by the completion handler was zero. The account had no chats
and no folders immediately before (the baseline check) and after. This is
evidence from the client side of the connection only: server logs were not
consulted. What it cannot show is what would have happened had the interception
failed; in that case requests 1, 3, 5 and 8 name a chat or folder that does not
exist, 4 would have created a stray folder, 6 could have woken the sandbox, and
2 would have deleted every chat in the probe account, which at that moment held
none but could have held a monitoring chat. That exposure is why the test was
wrong to run there, whatever it sent.

`lostReplyCheck` (21:04 UTC) created one tagged synthetic chat, discarded its
reply, and removed it by marker. It issued nothing destructive toward anything
it did not own, but it too is now an offline test.

**Where those tests live now.** `boundary.mjs` holds the routing and cleanup
code, parameterized by origin and API client. `boundary.test.mjs` drives a real
headless browser through it against `fake-chat.mjs`, an in-memory stand-in on
loopback that is deliberately permissive (it honors bulk delete, cascades
folder deletion onto contents and subfolders, and accepts any spelling of a
path), with no production credential loaded and no production origin in the
file.

```text
$ npm test
tests 27, pass 27, fail 0        (11 pure guard tests, 16 routing and cleanup tests)
```

The 16 cover: route classification under query strings, trailing and doubled
slashes, case and percent-encoding; marker injection on every spelling of the
completion route; Code Sandbox, undeclared models and the other inference
routes tried (`/openai/chat/completions`, `/api/v1/chat/completions`,
`/ollama/api/chat`) never reaching the server on any spelling; fourteen destructive requests
against things the run does not own never reaching the server; folder deletion
refused, on both the page path and the cleanup path, for a subfolder, a foreign
chat, a chat whose marker was swapped and a chat owned by another account;
sweep order (chats proven and deleted before the folder, a foreign chat in the
folder survives); a production probe chat left alone; an unmarked chat never
deleted; a lost reply keeping its slot and being recovered by marker; a delayed
save caught in the grace period; a creation that never resolves leaving the
sweep unclean; no sweep with a creation in flight or without a baseline; a
context that will not close halting the run and being kept.

Three deliberate breakages were made to check that the tests notice, then
reverted: removing path normalization (3 tests failed), deleting the folder
before its chats without checks (2 failed), releasing an unknown creation's
slot (3 failed).

**Other fixes in this round.** One folder verdict, shared by both paths, that
reads the rows it is given: no subfolder, and each contained chat read back and
required to carry this account and the exact marker the run issued for it. A
marker per creation; a creation with no id in its reply stays reserved as
"unknown outcome" until a sweep finds its marker, and an unresolved one makes
the sweep unclean, which halts the run. Routing by origin and normalized path
for every request, service workers blocked, and other routes that could run a
model or a tool refused, with one deliberate exemption: `/api/v1/tasks/`, which
the interface uses for background tasks such as titles and tags, passes
unchecked. Those calls carry no toolkits and create no saved chat, but they are
inference the harness does not inspect.

**Third complete production run (00:59 to 01:04 UTC, 2026-12-18), after the
above passed offline, verbatim:**

```text
{"scene":"signin","result":"ok","seconds":19}
{"scene":"landing","result":"ok","seconds":37}
{"scene":"conversation","result":"ok","seconds":22}
{"scene":"conversation","cleanup":{"results":{"0a5a43e1":"deleted_by_api"},"chatsRemaining":0,"productionProbeChats":0,"foldersRemaining":0,"creationsOfUnknownOutcome":0,"clean":true}}
{"scene":"picker","result":"ok","seconds":12}
{"scene":"toolkits","result":"ok","seconds":37}
{"scene":"toolkits","cleanup":{"results":{"ff2459e7":"deleted_by_api"},"chatsRemaining":0,"productionProbeChats":0,"foldersRemaining":0,"creationsOfUnknownOutcome":0,"clean":true}}
{"scene":"keyboardFlow","result":"ok","seconds":33}
{"scene":"help","result":"ok","seconds":13}
{"scene":"help","cleanup":{"results":{"652efdd1":"deleted_by_api"},"chatsRemaining":0,"productionProbeChats":0,"foldersRemaining":0,"creationsOfUnknownOutcome":0,"clean":true}}
{"scene":"folders","result":"ok","seconds":48}
{"scene":"temporary","result":"ok","seconds":16}
{"scene":"reflow","result":"ok","seconds":42}
{"scene":"motion","result":"ok","seconds":43}
{"scene":"accessibilityMode","result":"ok","seconds":16}
{"final_cleanup":{"results":{},"chatsRemaining":0,"productionProbeChats":0,"foldersRemaining":0,"creationsOfUnknownOutcome":0,"clean":true}}
```

Every scene closed with no request refused at the boundary, so the stricter
routing blocked nothing the interface legitimately sends. All twelve committed
manifests are from this run. Its UTC date is 2026-12-18; the manifests stay in
the directory named for the Pacific date of the pass. Its media is in
`out/2026-12-18/` in the worktree and was copied to
`/Users/adam/Documents/bayleaf-vpat-media/2026-12-17-run3`.

**Evidence that changed conclusions.** The composer's insertion caret was
observed: with it focused, screenshots that allow the caret differ from
caret-hidden ones, and the saved image shows the bar. The 2.4.7 row therefore
no longer claims a failing instance. In this run the model's table did not pass
through a raw-markdown stage in the recorded timeline (it did in the second
run, whose manifest was replaced), so the report no longer cites that example.
