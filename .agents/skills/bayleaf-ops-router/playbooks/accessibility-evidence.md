---
source-skill: bayleaf-ops-router
description: Capture, inspect, retain, and document bounded accessibility evidence for BayLeaf web interfaces.
status: practiced for Chat keyboard flows and three full headless passes and two rounds of independent review; screen-reader protocol written but never run
last-reviewed: 2026-12-17
---

# Accessibility Evidence

## When to Use

Use for a BayLeaf VPAT/ACR evidence pass, keyboard-flow recording, focus-order
measurement, or material change to `chat/vpat-recordings/`. Read the target
service's `AGENTS.md`, the applicable ACR under `politics/`, and the harness
README first. This playbook has exercised coverage for Chat only: a recorded
keyboard flow (`record.mjs`) and a dated headless pass (`pass.mjs`). Do not
generalize it into a screen-reader or full-conformance method.

Choose the harness by what the claim needs:

- **A dated pass** (after an Open WebUI upgrade, or before revising the ACR):
  "Headless Pass" below.
- **One publishable recording of a keyboard flow:** "Capture Procedure" below.
- **Anything about what a screen reader says or whether a blind person can
  finish a task:** neither. Hand a person
  `politics/VPAT-chat-screen-reader-protocol.md`.

## Evidence Contract

1. Define the bounded claim before capture: viewport, identity, start state,
   interaction sequence, expected end state, and explicitly untested surfaces.
2. Drive real keyboard events. Programmatic `.focus()` or DOM invocation may
   prepare the test but does not establish keyboard operability.
3. Record focus order, accessible names, and computed focus styles in a
   content-bounded manifest. Treat viewport and responsive state as evidence:
   collapsed navigation can materially change the available path.
4. Separate the usability action from verification. For destructive Chat flows,
   delete through the UI, independently verify absence through the API, and use
   exact-ID API deletion only as recovery after failure.
5. A successful bounded flow does not establish criterion-wide conformance.
   Preserve `Not Evaluated` where untested functionality could change the result.

## Privacy and Identity

1. Use the dedicated non-admin synthetic identity and require a known-empty
   account before starting. Never use a personal account or administrator token.
2. Keep bootstrap credentials outside the repository in a mode-0600 file. Pass
   its path through `BAYLEAF_PROBE_BOOTSTRAP`; do not print credential values.
3. Use fixed synthetic markers and bounded prompts. Verify cleanup by exact ID
   and marker rather than broad deletion.
4. Cloudflare Browser Run recordings are rrweb full-DOM archives, not videos.
   Cloudflare retains its copy for 30 days. Hold the downloaded archive only in
   memory, render it, and retain no local `.rrweb.json` file.
5. Retain only a reviewed MP4 and content-bounded JSON manifest. Track MP4 files
   with Git LFS. Search both artifacts and diffs for credentials, personal data,
   unexpected identifiers, and stale raw-recording references before commit.

## Headless Pass

1. From `chat/vpat-recordings/`: `npm ci`, `npm run check`, then

   ```sh
   BAYLEAF_PROBE_BOOTSTRAP=/absolute/path/to/bootstrap.secrets.json npm run pass
   ```

   Run it as a background command (about six minutes). One copy at a time.
2. Require every scene to report `ok` and the last line to end
   `"creationsOfUnknownOutcome":0,"clean":true`. A `halted` line means a sweep was not
   clean and later scenes were skipped: read it, check the account by hand,
   and remove only what carries this run's marker. A failed scene is evidence too:
   find out why before re-running, and write the failed assumption down.
3. Read the manifests in `politics/vpat-chat-videos/<date>/` against the
   previous pass. For each earlier claim decide: holds, changed, or not
   reproduced. Look at the screenshots and at least the first and last seconds
   of each video in `chat/vpat-recordings/out/<date>/` for credentials, other
   people's content and blank frames.
4. Update the ACR. Levels follow the rule stated in its methodology: Supports
   only for narrow criteria observed directly on every view tested; never on
   accessibility-tree or live-region evidence alone; keep "tested flows pass"
   distinct from Supports. Say what was not covered.
5. Split defects three ways: fixable in BayLeaf's configuration, prompts or
   documentation (list in the ACR); upstream (see "Reporting Upstream"); and
   unknown without a screen reader (add or adjust a task in the protocol).
6. Record the run in `chat/evidence/accessibility-passes.md`: environment,
   verbatim scene and cleanup lines, decisions, deviations, media location and
   sizes. Commit manifests and prose; media stays out of git unless the
   operator decides otherwise.

## Reporting Upstream

Open WebUI takes accessibility reports as Issues, one defect each, through its
bug form, titled `issue(a11y): <plain sentence>`. Re-read its contributing
guide and form first: the rules change.

1. Run `stock/run.sh <latest release tag>` and `stock/run.sh dev` from
   `chat/vpat-recordings/`. A candidate goes forward only if it reproduces on
   both, and it is described as seen there, not as seen on BayLeaf.
2. Drop what Accessibility Mode resolves: upstream places contrast, pinch
   zoom, text-field focus rings and some focus restoration behind that setting
   on purpose. Report what persists with the mode on.
3. Search open and closed issues by reading titles (`gh issue list --label
   a11y --state all`), not only by keyword search, which misses most of them.
4. Hold back automated findings with no observed barrier and anything whose
   impact needs a screen reader to state. Record them as held, with the reason.
5. Each report: versions (release and `dev` commit), browser, exact key
   presses, expected and actual, the WCAG criterion, a console line a
   maintainer can paste, and one sentence saying the evidence is keyboard,
   axe-core and accessibility-tree inspection with no screen reader, prepared
   with an agent. Short. No pull request.
6. **[HUMAN GATE]** Filing uses the operator's public account. File only under
   his standing or explicit authorization, and never if the project's rules
   would make the report unwelcome.
7. Record links and dispositions in `politics/vpat-chat-upstream-drafts.md`
   and the retest table in `chat/evidence/accessibility-passes.md`.

When adding a scene: go through `open()` and declare the models and toolkits
it may send (`allow`); reach controls with real `Tab` presses, and reach
anything destructive by the target's own DOM id (`reachId`), never by being the
first match; assert each state you depend on instead of recording it; keep
prompts fixed and synthetic. A new kind of write needs a rule in `guards.mjs`
and tests that show the refusal: a pure one in `guards.test.mjs` and one
through the real routing in `boundary.test.mjs`, against the fake.

**No destructive negative test may hold a production credential or a route to
production.** A test that tries to delete, move or invoke what it should not
runs only against `fake-chat.mjs` or a disposable stock container. Never prove
a guard by aiming the forbidden request at the live service and trusting the
guard to catch it: if it regresses, the request lands before the assertion.
Run `npm test` after any change to `guards.mjs`, `boundary.mjs` or the routing
in `pass.mjs`, and before any production run.

Write down only what a manifest holds. "Announces nothing" is a claim about a
screen reader; "no live region changed in the 0.95 s recorded" is a claim about
the page. Compare counts only when both were taken by the same definition.

## Capture Procedure

1. Confirm required tools: Node/npm, `wrangler`, Chromium dependencies, `ffmpeg`,
   and `ffprobe`. Run `npm ci` in `chat/vpat-recordings/` when dependencies are
   absent or the lockfile changed.
2. Check that the intended MP4 and manifest paths do not already exist. The
   harness refuses replacement so evidence cannot be silently rewritten.
3. Run from `chat/vpat-recordings/`:

   ```sh
   BAYLEAF_PROBE_BOOTSTRAP=/absolute/path/to/bootstrap.secrets.json npm run record
   ```

4. Let the harness enforce the empty-account precondition, obtain a short-lived
   Cloudflare OAuth token through `wrangler auth token`, perform the keyboard
   flow, close the remote browser, verify deletion, render the recording, and
   remove its temporary replay directory.
5. On failure, require the final cleanup result to confirm exact-chat deletion.
   Check the synthetic account is empty before retrying. Record failed shortcut
   or focus-path assumptions rather than allowing the final green run to erase
   them.

## Inspection and Validation

1. Inspect the MP4, not merely the renderer's exit status. Check representative
   frames around every state transition and the final frame. Confirm there are
   no blank/frozen spans, credentials, personal data, or unintended chat content.
2. Read the manifest against the video. Confirm completed answers, keyboard
   reachability flags, focus trails/counts, computed focus style, exact UI
   deletion, API absence, and `cleanup: "confirmed_ui"`.
3. Validate the retained video:

   ```sh
   ffprobe -v error -select_streams v:0 \
     -show_entries stream=codec_name,width,height,r_frame_rate \
     -show_entries format=duration,size -of json \
     ../../politics/vpat-chat-videos/<artifact>.mp4
   ```

4. Run `npm run check`, `npm audit --audit-level=high`, `git diff --check`, and
   `git check-attr filter diff merge text -- <artifact>.mp4`. The video should be
   H.264 at the harness viewport and report `filter: lfs`.
5. Update the ACR's methodology, criterion row, and evidence links narrowly.
   State what the recording does not test, including CILogon and screen-reader
   behavior when applicable.
6. Participant notes and recordings from a screen-reader session are private:
   never commit them. Only a de-identified summary the participant has seen
   goes in `chat/evidence/`.
7. **[HUMAN GATE]** A real screen-reader claim requires a separate run by a
   competent VoiceOver/NVDA user. Do not infer assistive-technology behavior from
   a headless DOM replay.

## Known Failure Modes

- Cloudflare keyboard input does not accept chord strings such as `Shift+Tab`;
  send explicit Shift down, Tab, then Shift up events.
- An Open WebUI shortcut can be documented yet fail in the deployed build. Test
  its observed effect and fall back to ordinary keyboard traversal.
- A collapsed sidebar can make its chat menu unreachable. Use the visible
  responsive navigation path and preserve that layout fact in the evidence.
- Replay can technically complete while producing blank or stale video. Visual
  frame inspection is mandatory.
- Two output files create a partial-write risk. Render and verify the MP4 before
  writing the manifest; remove incomplete artifacts after failure.
- Conversational turns dominate runtime. Bound prompt and answer length before
  reducing interaction coverage.

- Focus starts in the composer, not at the top of the document. A tab walk
  that assumes otherwise mislabels the order; record a lap and rotate it.
- An editable code block consumes `Tab`. A walker without a stuck-focus check
  loops forever and edits the block. `Escape` then `Tab` leaves it.
- The Tools view of the composer menu drops focus and ignores arrow keys.
  Verify a toggle by reading its `checked` state back and by the request's
  `tool_ids`, never by assuming the keypress landed.
- Instruments can disturb the page. Reading `innerText` inside a mutation
  callback stopped the composer from accepting typing during start-up. Read
  `textContent`, and when a scene fails after an instrument change, suspect
  the instrument first.
- Screenshots hide the text caret by default. To observe a caret-only focus
  indicator, use `caretObservation` in `pass.mjs`: it compares screenshots
  taken with Playwright's `caret: 'initial'` against caret-hidden ones over a
  blink cycle, with two caret-hidden shots as a control. Computed styles alone
  cannot show that a field has no visible focus.
- The probe account is shared with production monitoring. More than five chats
  breaks the browser probe's cleanup; waking its sandbox can trip the sandbox
  monitors. The account is also subject to ordinary rate limits (100 requests
  an hour): a day of repeated full passes can exhaust them and take the HTTP
  probe down with it.
- Open WebUI has a per-user Accessibility Mode that changes contrast, zoom,
  focus rings and focus restoration. A pass that never turns it on describes
  the default experience only; say which was tested, and run the
  `accessibilityMode` scene.
- On a fresh stock instance, write user settings only after the first page
  load, and dismiss "What's New" before walking: its links leave the site.
- A stopped or tool-free answer may have no reasoning block. Do not make a
  scene's evidence depend on one appearing.

## Cleanup

Confirm the remote browser session is closed, the synthetic account is empty,
and no local `bayleaf-vpat-*` temporary directory or rrweb archive remains. Do
not attempt destructive provider-side cleanup that the recording API does not
offer. Document Cloudflare's unavoidable 30-day retention boundary.

## Recording

Commit the harness, lockfile, reviewed MP4/manifest, ACR edits, and this playbook
as one coherent `add:` or `update:` commit. Never commit credentials, bootstrap
files, raw rrweb archives, browser profiles, or unreviewed failed-run artifacts.
Do not push without explicit approval.
