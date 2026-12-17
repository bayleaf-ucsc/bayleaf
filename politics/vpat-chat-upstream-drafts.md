# Draft upstream issues: Open WebUI accessibility

**Status: drafts. None has been filed.** Each was observed on BayLeaf Chat
running Open WebUI **v0.13.5** on 2026-12-17 (Chromium 149, light theme) and is
recorded in [VPAT-chat.md § 1](VPAT-chat.md#1-surface-description), with
measurements in [vpat-chat-videos/2026-12-17/](vpat-chat-videos/2026-12-17/).

Before filing any of these:

1. Reproduce on the current upstream release (v0.14.1 came out the same day)
   on a stock instance, not on BayLeaf. A fix may already have landed.
2. Search [open-webui/open-webui](https://github.com/open-webui/open-webui/issues)
   for duplicates and read its contribution guide: the project routes some
   reports through Discussions.
3. File one issue per defect, in the operator's own name, attaching a
   screenshot or short clip from a stock instance rather than BayLeaf's.
4. Say plainly that the evidence is from automated and keyboard testing, not
   from a screen-reader user, unless the
   [protocol](VPAT-chat-screen-reader-protocol.md) has been run by then.

Ordered by how much each blocks a person, most first.

---

## 1. Code blocks in responses capture Tab with no announced way out

**WCAG:** 2.1.2 No Keyboard Trap (A).

**Steps.** Ask any model for a one-line code block. When the answer is
complete, press `Tab` from the top of the page until focus enters the code
block (accessible name "Code Editor", role `textbox`). Press `Tab` again.

**Observed.** `Tab` inserts a tab character into the editor and focus stays
put; in our run the field grew wider with every press. `Escape` followed by
`Tab` moves on. The editor has no `aria-describedby`, no visible hint, and no
entry in the keyboard-shortcuts list that says so. The editor sits in the tab
order between the message body and its Copy/Edit/Regenerate buttons, so every
answer containing code puts it in a keyboard user's path.

**Expected.** One of: code blocks are read-only until the user chooses Edit
(and so let `Tab` pass); or the editor does not bind `Tab` by default; or the
field carries a description such as "Press Escape, then Tab, to leave the
editor", as CodeMirror's own accessibility guidance recommends when `Tab` is
bound.

## 2. Temporary Chat toggle exposes no state

**WCAG:** 4.1.2 Name, Role, Value (A); 4.1.3 Status Messages (AA).

**Steps.** On a new chat, focus the "Temporary Chat" button and press `Enter`.

**Observed.** The button's accessible name stays "Temporary Chat" and it has no
`aria-pressed` (or `aria-checked`) before or after. No live region receives
text. The only changes are the visual styling, a line of plain text "Temporary
Chat" above the model name, and `temporary-chat=true` in the URL.

**Expected.** `aria-pressed` reflecting the state (the neighboring Split screen
button already does this), and ideally a status message. This control decides
whether a conversation is saved, so users who cannot see the styling need to
know which mode they are in.

## 3. Focus is lost when the composer menu switches to its Tools view

**WCAG:** 2.4.3 Focus Order (A); 2.1.1 Keyboard (A).

**Steps.** Focus the "More" button beside the message input, press `Enter`,
arrow down to "Tools", press `Enter`.

**Observed.** The menu content is replaced by the tools list and
`document.activeElement` becomes `<body>`. Arrow keys now do nothing. `Tab`
does reach the back item, the "Search tools" field and each tool row. The same
loss of focus happens after activating Stop during generation (the button is
removed while focused) and after `Escape` from the model selector when an
option has focus.

**Expected.** Move focus to the first item (or the search field) of the new
view, and let arrow keys move through it as they do in the parent menu. When a
focused control is removed, move focus to a sensible neighbor (after Stop: the
message input).

**Related markup.** The tools view puts an `<input aria-label="Search tools">`
directly inside `role="menu"`, which axe-core reports as
`aria-required-children` (critical).

## 4. Tool-call rows are all named "Toggle details"

**WCAG:** 2.5.3 Label in Name (A); 2.4.6 Headings and Labels (AA).

**Steps.** Enable any tool, ask a question that uses it, wait for the answer.
Inspect the collapsed tool-call summary row.

**Observed.** The row shows text such as "Read skill, search" but carries
`aria-label="Toggle details"`, which replaces that text as its accessible name
(axe-core: `label-content-name-mismatch`). A screen-reader user hears the same
name for every tool call; a voice-control user cannot say the visible label.
The rows inside, once expanded, are named well ("View Result from search").

**Expected.** Drop the `aria-label` and rely on the visible text plus
`aria-expanded`, or include the visible text in the label.

## 5. Streaming re-adds text to the `role="log"` transcript many times over

**WCAG:** 4.1.3 Status Messages (AA). **Evidence level: instrumented DOM, not a
screen reader.**

**Steps.** Attach a `MutationObserver` to the transcript
(`role="log" aria-live="polite" aria-relevant="additions"`) and send a prompt
whose answer includes a heading, a list, a table and a paragraph.

**Observed.** In a seven-second answer the log received 180 node additions, 126
of them with text, totaling 2,042 characters for a final transcript of 1,041.
Text arrives as word fragments that are later replaced ("bul", then
"bulleted"), and a table first appears as raw markdown ("| Column") before it
is re-rendered as a table. A separate polite region does announce
"Generating..." and "Response complete", which is good.

**Why it may matter.** With `aria-relevant="additions"`, each added node is a
candidate announcement. Depending on the screen reader this yields repeated or
chopped speech, or silence until the user reads the message manually. We have
not measured which.

**Question for maintainers.** Has streaming been tested with NVDA, JAWS and
VoiceOver? A common pattern is to keep the visual transcript out of the live
region during streaming (`aria-busy="true"`, which the log does not set today)
and announce the completed message once, or sentence by sentence.

## 6. `maximum-scale=1` in the viewport meta

**WCAG:** 1.4.4 Resize Text (AA).

**Observed.** `<meta name="viewport" content="width=device-width,
initial-scale=1, maximum-scale=1, viewport-fit=cover,
interactive-widget=resizes-content">` on every page including `/auth`
(axe-core: `meta-viewport`). Browsers that honor it block pinch zoom.

**Expected.** Remove `maximum-scale=1`. If it was added to stop iOS from
zooming when an input is focused, a 16px input font size achieves that without
disabling zoom.

## 7. Secondary text colors fall below 4.5:1 in the light theme

**WCAG:** 1.4.3 Contrast (Minimum) (AA).

**Observed (axe-core `color-contrast`, 27 nodes across 15 page states).**

| Where | Colors | Ratio |
|---|---|---|
| Model description on the new-chat screen; labels in the Create Folder dialog; hints in the model selector; secondary dialog text | `#9b9b9b` on `#ffffff` | 2.77:1 |
| Sidebar section labels "Folders" and "Chats" | `#b4b4b4` on `#f8f8f8` | 1.95:1 |
| Collapsed tool-call summary text | `#b4b4b4` on white | 2.07:1 |

**Expected.** A secondary gray of at least `#767676` on white.

## 8. Text inputs remove the focus outline

**WCAG:** 2.4.7 Focus Visible (AA).

**Observed.** Buttons, links, tabs and menu items now show a consistent 2px
outline on keyboard focus (62 controls checked), which is a clear improvement.
The message input, "Search In Models", "Search tools", the folder name and
description fields and the code editor set `outline: none` and change no
computed style on themselves or seven ancestor levels when focused. The caret
is the only sign of focus.

**Expected.** A focus ring on the input's visible container (`:focus-within`),
matching the rest of the interface.

## 9. Smaller structural items (one issue, or a pull request)

- `role="tablist"` for the chat tab strip contains non-tab buttons ("Chat
  actions", "Save Chat"): axe-core `aria-required-children` (critical).
- Each `role="option"` in the model selector contains a "More Options" button:
  axe-core `nested-interactive`.
- A sidebar `<ul>` has a `role="status"` direct child: axe-core `list`.
- The sign-in page title ("Sign in to ...") is a `div`; it should be an `h1`.
- The second `navigation` landmark and the composer `form` have no accessible
  name.
- Markdown headings in an answer render from h2 while the message's own
  heading (the model name) is h3, so the outline runs backwards.
- In DOM and tab order the tab strip, Split screen and Temporary Chat follow
  the composer although they are drawn at the top of the page.
- One answer can expose three buttons named "Copy" and two named "Edit";
  qualifying them ("Copy table", "Copy code", "Copy message") would
  disambiguate.
- Animations during streaming (`cursor-pulse`, `pulse`, `fade-in-token`, the
  spinner) run unchanged under `prefers-reduced-motion: reduce`.

## 10. Standing question: is an accessibility conformance report planned?

BayLeaf's ACR inherits from Open WebUI and says so. A published statement from
the project (even "not evaluated; here is what we test") would let downstream
deployments at public universities cite it instead of re-deriving it after
every release.
