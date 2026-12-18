# Upstream reports: Open WebUI accessibility

A record of what the 2026-12-17 pass ([VPAT-chat.md § 1](VPAT-chat.md#1-surface-description))
sent to the Open WebUI project, what it held back, and why. The file keeps its
original name; it began as a set of drafts.

## How that community takes reports

Read on 2026-12-17 from the project's
[contributing guide](https://docs.openwebui.com/contributing), its
[bug report form](https://github.com/open-webui/open-webui/blob/main/.github/ISSUE_TEMPLATE/bug_report.yaml)
and about 300 existing accessibility reports:

- **Issues, not Discussions, and one defect per issue.** Titles read
  `issue(a11y): <plain-language sentence>`. A collaborator files most of them,
  and each closes with a linked fix. There is an `a11y` label.
- **Reproduce on the latest release and on `dev` immediately before filing.**
  The form says reports that fail this are closed without discussion.
- **No pull requests** unless a maintainer asks. Reports are the contribution.
- **No rule against agent-assisted reports.** The code of conduct objects to
  low-effort, essay-length generated text that pushes work onto the reader.
  The reports below are short, were reproduced by script on stock instances,
  and each says how it was prepared.
- **Accessibility Mode.** Upstream ships a per-user setting (Settings >
  Interface > Accessibility Mode) and deliberately places several fixes behind
  it: text contrast, pinch zoom, focus rings on text fields, and returning
  focus when menus close. A defect that disappears with the mode on is, for
  that project, already answered. This pass had not tested with the mode on;
  the retest did.

## Reproduction

Each candidate was re-tested on disposable stock containers with a scripted
model ([`../chat/vpat-recordings/stock/`](../chat/vpat-recordings/stock/)),
four runs: `v0.14.1` and `dev` (commit `ee4b7d5e0`, the head of `dev` at filing
time), each with default settings and with Accessibility Mode on. Chromium 149.
Nothing in those containers came from BayLeaf. Evidence is keyboard, axe-core
4.14.1 and accessibility-tree inspection. **No screen reader was used**, and
every report says so.

## Filed (2026-12-17, from the operator's account)

All five reproduce on `v0.14.1` and `dev`, with Accessibility Mode off and on.

| Report | WCAG | Finding |
|---|---|---|
| [open-webui#36595](https://github.com/open-webui/open-webui/issues/36595) | 2.1.2 | Tab gets stuck in a reply's code block (it indents the code); Escape then Tab leaves, and nothing says so |
| [open-webui#36596](https://github.com/open-webui/open-webui/issues/36596) | 4.1.2 | The Temporary Chat button exposes no on/off state, and no live region changed in the second recorded after pressing it |
| [open-webui#36597](https://github.com/open-webui/open-webui/issues/36597) | 2.4.3 | Pressing Stop with the keyboard drops focus to the page body |
| [open-webui#36598](https://github.com/open-webui/open-webui/issues/36598) | 2.5.3 | A reply's grouped tool-calls row is named "Toggle details" instead of its visible text |
| [open-webui#36599](https://github.com/open-webui/open-webui/issues/36599) | 1.3.1, 4.1.2 | The Chat actions button sits inside the open-tabs `tablist` |

## Not filed

| Finding from the pass | Disposition |
|---|---|
| Focus lost on entering the Tools view; arrow keys dead there | **Fixed upstream.** On `v0.14.1` and `dev` focus lands on the view's first item and three `ArrowDown` presses moved it through `Tools 1`, `Settings`, `Synthetic Clock` and back to `Tools 1`. (The first retest only checked that focus was not on the page body; a reviewer pointed out that this did not show movement, and the stricter check was run on 2026-12-18.) BayLeaf gets this by upgrading. |
| Sign-in title is not a heading | **Fixed upstream.** It is an `h1` on `v0.14.1`. |
| `maximum-scale=1` in the viewport meta | **Upstream's answer is Accessibility Mode.** With it on the page serves `maximum-scale=5`. Reported and closed as [#33055](https://github.com/open-webui/open-webui/issues/33055). Refiling would duplicate a decision already made. |
| Secondary text below 4.5:1 | **Same.** axe-core found 0 contrast failures on the stock new-chat screen, sidebar and Create Folder dialog with the mode on. |
| Text inputs with no focus ring | **Same.** The composer gains a visible focus style with the mode on. |
| Focus lost after Escape from the model picker | **Same.** With the mode on, focus returns to the model button ([#33056](https://github.com/open-webui/open-webui/issues/33056)). |
| Streaming adds text to the live region in fragments | **Held back: impact unknown without a screen reader.** The markup changed in `v0.14`: the transcript is no longer a `role="log"`, each reply is its own `aria-live="polite"` list item, and the "Generating..." and "Response complete" cues came from an upstream report tested with a screen reader ([#32811](https://github.com/open-webui/open-webui/issues/32811)). Many separate additions still occur (92 with text of nonzero length in one reply on stock), but a DOM count is not a bug report, and an earlier "2.4 times the final text" figure compared two different measures of text and is withdrawn. Revisit after task T3 of the [protocol](VPAT-chat-screen-reader-protocol.md). |
| Animations under `prefers-reduced-motion` | **Held back: thin.** On stock a text cursor pulse, a spinner and a 100 ms token fade run during streaming; the fade has its own setting. WCAG 2.3.3 is AAA. |
| `option` rows containing a button; an input inside `role="menu"`; a `role="status"` child of a list; answer headings (h2) under the reply's h3; unnamed `navigation` and `form`; tab strip after the composer in tab order; several buttons named "Copy" | **Held back: automated findings with no observed barrier.** All still present on `dev`. They are candidates once someone can say what a screen reader does with them. |
| Is a conformance report planned? | **Already asked.** The pinned tracking issue [#2790](https://github.com/open-webui/open-webui/issues/2790) carries the same question from another public institution; a maintainer pointed to enterprise sales. |

## Corrections to what was filed

- [#36596](https://github.com/open-webui/open-webui/issues/36596) says "No live
  region receives any text" when the button is pressed. What was measured is
  narrower: no live region changed in the one second recorded after the press.
  The issue was closed as completed within hours; it has not been edited.
- Nothing else in the five reports was found unsupported in review.

## Following up

- Watch the five issues. Answer questions with evidence from the stock harness;
  do not bump.
- A fix arrives in BayLeaf only through an Open WebUI upgrade. When one lands,
  re-run `pass.mjs` and move the matching rows in [VPAT-chat.md](VPAT-chat.md).
- Do not open pull requests upstream unless a maintainer asks.
