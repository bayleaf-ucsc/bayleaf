# VPAT and BayLeaf Chat

**Service:** BayLeaf Chat ([`chat.bayleaf.dev`](https://chat.bayleaf.dev)), a surface of BayLeaf<br>
**Operator:** Adam Smith, Associate Professor, Dept. of Computational Media, UC Santa Cruz<br>
**Status:** Working draft. Not a signed ACR. Three empirical passes inform it: a first headless pass (2026-04-29), a recorded keyboard-only chat flow (2026-09-15), and a broader headless pass on Open WebUI v0.13.5 (2026-12-17) covering sign-in, a streamed conversation, the model picker, toolkits, the Help model, folders and Temporary Chat. **No pass has included a person using a screen reader.** Statements about what assistive technology would announce are inferences from the browser's accessibility tree and are labeled as such. No row is marked Supports on that kind of evidence. The remainder are Not Evaluated, pending (in part) a published ACR from upstream Open WebUI (see [§ 1](#1-surface-description)).<br>
**Template:** [VPAT® 2.5 INT](https://www.itic.org/policy/accessibility/vpat), covering [WCAG 2.1](https://www.w3.org/TR/WCAG21/) Level A and AA, [Revised Section 508](https://www.access-board.gov/ict/), and [EN 301 549](https://www.etsi.org/deliver/etsi_en/301500_301599/301549/).

**Methodology.** The 2026-04-29 pass used headless Chromium driven by [rodney](https://github.com/simonw/rodney), authenticated to `chat.bayleaf.dev` via JWT cookie, running [axe-core](https://github.com/dequelabs/axe-core) v4.10.2 with the `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` tag filter, plus targeted DOM/CSS probes for focus visibility, landmarks, headings, live-region structure, and accessible-name coverage on composer and send controls. On 2026-09-15, a Cloudflare Browser Run session traversed the production Basic chat by keyboard: `Shift+Tab` to the composer, first prompt and completed answer, follow-up prompt and completed answer, then Chat actions, Delete, confirmation, and return to the empty opening screen. The exact marked chat was deleted through the UI and its absence independently verified through the API. The [MP4 rendering](vpat-chat-videos/2.1.1-keyboard-two-turn-delete.mp4) and [measurement manifest](vpat-chat-videos/2.1.1-keyboard-two-turn-delete.json) are retained as reference evidence; the full-DOM rrweb intermediate is not retained. This recorded pass used an injected ordinary-user session and therefore did not test CILogon. Neither pass included a real screen-reader run (NVDA/VoiceOver), settings modals, admin views, or the model workspace builder. Findings below therefore establish Does Not Support claims where evidence is unambiguous, and leave broad Supports claims off the table until a screen-reader pass is done.

**2026-12-17 pass.** Local headless Chromium 149 driven by Playwright ([harness](../chat/vpat-recordings/pass.mjs)), signed in as the dedicated non-admin synthetic account, against production Open WebUI v0.13.5 at 1280x720 unless stated. Four instruments: (1) axe-core 4.14.1 with the same `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` tags as April, run on 19 page states including open menus and dialogs; (2) real key events (`Tab`, `Shift+Tab`, arrows, `Enter`, `Space`, `Escape`) with the focused element's computed outline and accessible name read after every press, including full laps of the tab order; (3) the Chromium accessibility tree (roles, names, states, headings, landmarks) read over the DevTools protocol; (4) a mutation log of every live region while answers streamed. Zoom and reflow used emulated viewports of 640x360 CSS px (1280x720 at 200%) and 320x256 CSS px (1280x1024 at 400%); reduced motion used the emulated `prefers-reduced-motion: reduce` media feature. Per-scene manifests are in [vpat-chat-videos/2026-12-17/](vpat-chat-videos/2026-12-17/); they are from the third complete run (00:59 to 01:04 UTC on 2026-12-18, the evening of 2026-12-17 Pacific, the date the directory is named for), made after two rounds of independent review tightened the harness and asked for measurements the first run lacked, so counts differ slightly from earlier runs and one model answer differs in wording; the run record, including cleanup verification and the location of screenshots and videos (kept outside git), is in [../chat/evidence/accessibility-passes.md](../chat/evidence/accessibility-passes.md).

**What that pass is a proxy for, and what it is not.** Instruments (3) and (4) show what the page offers to assistive technology. They do not show what a screen reader speaks, in what order, or whether a blind person can complete a task: screen readers filter, queue and drop live-region updates in ways that differ by product and version. Every finding that depends on that gap is marked *(proxy)* below. Instruments (1) and (2), and the layout measurements, are direct observations of the page, limited to the views exercised. Not covered on any date: a screen reader, voice control, switch access, a real mobile device, high-contrast or dark themes, CILogon's own pages, Settings, file upload, voice input, artifacts, the workspace builder, admin views, and invoking Code Sandbox tools (its toggle was tested; see the run record for why its tools were not run). A [one-hour protocol](VPAT-chat-screen-reader-protocol.md) for a real screen-reader session is ready for whoever can run it. The pass ran with Open WebUI's per-user Accessibility Mode off (the default); a short follow-up with it on is reported in [§ 1](#1-surface-description).

**How levels are assigned here.** *Supports* only where the criterion is narrow and was observed directly on every view tested. *Partially Supports* where the pass found both conforming and failing instances. *Does Not Support* where a failure is pervasive. *N/E (tested flows pass)* is not a VPAT level: it marks rows where every instance exercised met the criterion but coverage is too thin for a claim, and it counts as Not Evaluated.

> This is a per-surface ACR. Framing, inheritance map, evaluation methodology, open questions, and references live in [VPAT-overview.md](VPAT-overview.md). Read that document first for the posture; read this one for surface-specific findings and the conformance table.

---

## 1. Surface description

**UI origin.** [Open WebUI](https://openwebui.com/) is an
open-source chat frontend developed at
[github.com/open-webui/open-webui](https://github.com/open-webui/open-webui).
BayLeaf Chat is an Open WebUI deployment on DigitalOcean App Platform,
configured as documented in [../chat/DESIGN.md](../chat/DESIGN.md).

**What BayLeaf controls.** Everything that is not the upstream UI
itself:

- Model selection and system prompts for curated workspace models
  (see [../chat/models/](https://github.com/bayleaf-ucsc/bayleaf/tree/main/chat/models)).
  System prompts can nudge model output toward more accessible
  formatting (e.g., asking for alt text on generated images, preferring
  lists and headings over dense paragraphs); see [§ 2](#2-ai-generated-output-as-an-accessibility-surface).
- Tool/function definitions
  ([chat/tools/](https://github.com/bayleaf-ucsc/bayleaf/tree/main/chat/tools)).
- Theme, logo, and copy customizations applied via Open WebUI's
  [admin settings](https://docs.openwebui.com/features/).
- Choice of Open WebUI version (pinned in deployment config).

**What BayLeaf does not control.** The HTML, CSS, ARIA attributes,
focus management, keyboard handlers, and screen-reader semantics of
the Open WebUI UI itself. Changes to any of those require upstream
contribution or a fork.

**The open question: does Open WebUI publish an ACR?**
*As of this writing, the operator has not located a published ACR or
accessibility statement from the Open WebUI project.* Relevant places
to check and cite when the question is re-opened:

- Open WebUI [documentation site](https://docs.openwebui.com/):
  search for "accessibility", "a11y", "VPAT", "WCAG".
- Open WebUI [repository README](https://github.com/open-webui/open-webui/blob/main/README.md)
  and [SECURITY.md](https://github.com/open-webui/open-webui/blob/main/SECURITY.md).
- Issues labeled accessibility:
  [`is:issue label:accessibility`](https://github.com/open-webui/open-webui/issues?q=is%3Aissue+label%3Aaccessibility)
  or full-text search for
  [`a11y`](https://github.com/open-webui/open-webui/issues?q=a11y)
  and [`accessibility`](https://github.com/open-webui/open-webui/issues?q=accessibility).
- Pull requests touching ARIA:
  [`aria-`](https://github.com/open-webui/open-webui/pulls?q=aria-).
- The project's [Discord](https://discord.gg/5rJgQTnV4s) and
  [discussions](https://github.com/open-webui/open-webui/discussions)
  for community accessibility conversations.

If no upstream ACR exists, BayLeaf's honest posture is that Chat's
conformance is **Not Evaluated, with inherited dependency on an
upstream project that has not published its own conformance report.**
This is a weaker posture than the comparable inheritance argument in
[FERPA.md § 5](FERPA.md#5-the-contract-stack-beneath-bayleaf), where
the subprocessor DPAs are published artifacts. A reasonable next step
is to open an upstream issue asking whether an ACR is planned.

**Findings as of 2026-12-17 (Open WebUI v0.13.5).** Upstream has changed
substantially since April. Most of the April defects are fixed; several new ones
came with new features (tabs, split screen, editable code blocks, the tool menu).
Unless marked as BayLeaf's, each is inherited from upstream and needs an upstream
contribution, a patch in BayLeaf's image, or a fork. Five were reported upstream
the same day after reproduction on stock v0.14.1 and `dev`; the record of what
was filed, what was not and why is
[vpat-chat-upstream-drafts.md](vpat-chat-upstream-drafts.md).

**Accessibility Mode changes several of these findings.** Open WebUI ships a
per-user setting, Settings > Interface > Accessibility Mode, off by default,
and upstream deliberately places some fixes behind it. The main pass ran with
it off, which is what every BayLeaf user gets unless they find the switch. A
follow-up on production v0.13.5 with the mode on for the synthetic account
([manifest](vpat-chat-videos/2026-12-17/accessibilityMode.json)) found:

| Finding with the mode off | With Accessibility Mode on |
|---|---|
| Secondary text at 2.77:1 and 1.95:1 | axe-core found no contrast failure on the opening screen, the open sidebar, the model picker or the Create Folder dialog |
| `maximum-scale=1` blocks pinch zoom | the page serves `maximum-scale=5` |
| Composer shows no focus indicator but the caret | the composer's computed style changes on focus |
| `Escape` from the model picker drops focus | focus returns to the model button |

The mode does not change the code-block `Tab` capture, the Temporary Chat
state, focus after Stop, the tool-call name or the tab strip markup (checked on
stock v0.14.1 and `dev`). Only those four states were examined with the mode on;
a full pass in that mode has not been run. The levels in [§ 4](#4-wcag-21-level-aa-conformance)
describe the default experience and name the mode where it matters.

*April and September claims, re-tested:*

| Earlier claim | 2026-12-17 | Rows |
|---|---|---|
| No heading elements | **Changed.** Opening screen: "Basic" (h2), "Suggested" (h3). Conversation: "Chat Conversation" (h2), one h3 per assistant message naming the model. Sidebar: "Folders", "Chats" (h2). The sign-in page still has none: its title is a `div`. | 1.3.1, 2.4.6 |
| One unlabeled `<nav>`, no `<main>` | **Changed.** `navigation` "Chat history", `main`, a second unnamed `navigation`, an unnamed `form`. | 1.3.1 |
| No skip link | **Fixed.** "Skip to main content" is the first tab stop on sign-in and in the app. Activated with `Enter` in the app, it moves focus to `#main-content` and the next `Tab` lands in the composer; activated on the sign-in page, it moves focus to `#main-content` and the next `Tab` lands on "Continue with UCSC". The composer also takes focus on load. | 2.4.1 |
| Composer: no name, no role | **Fixed.** `role="textbox"`, `aria-multiline="true"`, named "How can I help you today?" (empty chat) or "Send a Message". | 4.1.2, 3.3.2 |
| Send button unnamed; Stop probably unnamed | **Fixed.** "Send message" (exposed as disabled when empty) and "Stop". | 4.1.2 |
| Temporary Chat button unnamed | **Name fixed, state missing.** Named "Temporary Chat", but activating it changes neither its name nor any state attribute, and no live region changed in the recorded interval. See below. | 4.1.2 |
| Focusable `aria-hidden` button | **Not reproduced.** No focus stop inside an `aria-hidden` subtree in any lap. | 4.1.2 |
| Nested interactive (`cursor-[e-resize]` button) | **Moved.** That node is gone; axe now flags the model picker, where each `option` contains a "More Options" button. | 4.1.2 |
| `maximum-scale=1` in the viewport meta | **Still present** on every view, including sign-in. axe 4.14 rates it moderate. | 1.4.4 |
| "WARNING" banner pill at 4.32:1 | **Not applicable today.** No banner was configured. Re-test if one returns. | 1.4.3 |
| Model subtitle at 2.77:1 | **Still present, and wider.** `#9b9b9b` on white (2.77:1) is the secondary text color throughout: model description, form labels in the folder dialog, picker hints, dialog text. Sidebar section labels are `#b4b4b4` on `#f8f8f8` (1.95:1); the tool-call summary line is 2.07:1. | 1.4.3 |
| Only third-party `:focus-visible` rules; composer has no indicator | **Changed.** Every button, link, tab, menu item and checkbox reached (61 distinct controls) showed an authored 2px solid outline, or an equivalent ring on its row. Text fields set `outline: none` on themselves. For the three where it was measured (model search, tool search, Folder Name), a computed outline, shadow or border on the field or one of six ancestors changes on focus. For the composer nothing changes across those seven levels, but an insertion caret is painted: with the composer focused, screenshots that allow the caret differed from caret-hidden ones in 7 of 10 and 5 of 10 samples (blinking), while two caret-hidden controls were identical. The Description field and the code editor were not measured. | 2.4.7 |
| `role="log"` transcript, `#svelte-announcer` | **Holds, with additions.** See the live-region findings below. | 4.1.3 |
| `lang="en-US"`, meaningful title | **Holds.** A saved chat's title becomes "<chat title> / BayLeaf (Open WebUI)". Sign-in and the opening screen share one title. | 3.1.1, 2.4.2 |
| Keyboard flow: compose, send, follow up, delete (September) | **Holds**, by a shorter path: focus starts in the composer, and Chat actions sits in the tab strip. | 2.1.1 |

*New in this pass:*

- **Code blocks capture `Tab`** (2.1.2, 2.1.1). A code block in an answer is an
  editable CodeMirror field named "Code Editor". `Tab` inside it inserts a tab
  character instead of moving focus. `Escape` then `Tab` leaves it. Nothing on
  the page or in the field's description says so. Any answer containing code
  puts this in the tab order between the message and its action buttons.
- **Focus is dropped to the page body** (2.4.3) in four places: on entering the
  Tools view of the composer's "More" menu; after activating Stop (the button
  is removed); after `Escape` from the model picker when focus is on an option;
  and after opening the sidebar at narrow widths. Each time the next `Tab`
  resumes from a sensible place, but nothing is focused in between.
- **Tools view ignores arrow keys** (2.1.1, 4.1.2). The "More" menu itself
  follows the menu pattern (arrows move, `Escape` closes). Its Tools view, where
  Web Context and Code Sandbox are switched on, responds only to `Tab`. The rows
  are correct once reached: `menuitemcheckbox` with a checked state that follows
  `Enter` and `Space`. axe flags the search field inside that `menu`
  (`aria-required-children`).
- **Nothing outside the menu shows which toolkits are on.** After closing it the
  composer's controls read the same as before. A user must reopen the menu to
  check. (Not a WCAG failure by itself; it matters most to people for whom
  reopening a menu is expensive.)
- **Tool calls are named "Toggle details"** (2.5.3, 4.1.2, 2.4.6). The visible
  text of the collapsed tool-call line (for example "Read skill, search") is replaced by an
  `aria-label`, so the name neither matches the label nor says which tool ran.
  The rows inside, once expanded, are named properly ("View Result from search").
- **Temporary Chat has no programmatic state** (4.1.2). The button carries no
  `aria-pressed` and its name does not change. Turning it on adds the plain text
  "Temporary Chat" above the model name and a `temporary-chat=true` query
  parameter. No live region changed in the second after the toggle *(a DOM
  observation; what is spoken is unknown)*. This is the control that decides
  whether a conversation is stored where the operator can read it, so an
  unannounced state is a privacy problem as well as an accessibility one.
- **Tab strip markup** (1.3.1, 4.1.2). The new `tablist` contains non-tab
  buttons (axe `aria-required-children`, critical), and in document and tab
  order the strip, Split screen and Temporary Chat come after the composer
  although they are drawn at the top.
- **Model output headings outrank their container** (1.3.1). The renderer keeps
  markdown structure intact: an answer's heading, bulleted list and table
  appeared in the accessibility tree as a heading, a list with list items, and a
  table with column headers and cells. But a `##` in an answer becomes h2 beneath
  the h3 that names the model, so heading navigation runs out of order.
- **Repeated generic names** (2.4.6). One answer with a table and a code block
  exposes three buttons named "Copy" (table, code, message) beside the user
  message's own "Copy" and "Edit" and the answer's "Edit"; the sidebar and the
  header each have a link named "New Chat"; "More" names two different menus.
- **Reduced motion is not honored for streaming** (WCAG 2.3.3, AAA, outside this
  report's tables). With `prefers-reduced-motion: reduce`, the same animations
  ran during a streamed answer as without it (`cursor-pulse`, `pulse`,
  `fade-in-token`, a spinner). Six seconds after the answer finished nothing
  visible was animating. Streaming can be stopped from the keyboard.

*What the live regions do while an answer streams (proxy):*

- A dedicated `aria-live="polite" aria-atomic="true"` region receives the text
  "Generating..." when a message is sent and "Response complete" when it ends,
  including after Stop. Filtering the model picker puts "1 item" into a similar
  region. Neither region existed in April. These are changes to the page; that
  a screen reader speaks them is the expected consequence, not an observation.
- The transcript is `role="log" aria-live="polite" aria-atomic="false"
  aria-relevant="additions"`, named only by an adjacent heading. During one
  5.6-second answer the logger recorded, inside it, 196 mutation records that
  added nodes, 141 of them with added text of nonzero length (whitespace
  counts, so this is not a count of words), 164 records that removed nodes,
  and 10 edits to existing text (which `additions` excludes).
- Two literal measurements of that region, both as DOM `textContent` without
  style or script source: 2,293 characters were added to the region after it
  existed, and the region held 1,736 at the end (1,210 as rendered
  `innerText`). The two are not like for like. The end figure includes the
  user's message, which was already in the region when it was inserted and is
  not in the added figure; the added figure includes nodes later removed; both
  include labels of buttons drawn inside the transcript. Their ratio is
  **not** a measure of how much answer text a screen reader is offered twice.
- What a screen reader does with many small additions and replaced nodes in a
  polite log (speak each, coalesce them, or drop them) differs by product and
  is exactly what this pass cannot see. The honest statement is that the
  structure for announcing streamed answers exists, a completion message
  exists, and the listening experience is unverified.
- Tool activity enters the same log. In the recorded tool-using turn: an
  addition with the text "Reading skill Reading skill" at 2,950 ms, two edits
  of existing text to "Read skill" at 3,036 ms, a second addition with the
  text "Read skill" at 3,832 ms, and an edit to "Read skill, search" at
  4,020 ms. Additions are what this log asks to have announced and edits are
  not; what is spoken in either case is unverified. In the intervals recorded
  around them, three toolkit
  toggles (about one second each), creating a folder (1.7 seconds) and turning
  on Temporary Chat changed no live region. Those are bounded observations of
  the page, not proof that nothing is ever announced.

*Zoom and reflow (emulated viewports):* no horizontal page scrolling at 640 or
320 CSS px on sign-in, the opening screen, or a conversation containing a table
and a code block with a 150-character line. The table fit; the code line
overflows only inside the editor's own horizontal scroller (2,021 px of content
in a 286 px box at 320). The
sidebar becomes an overlay that covers the composer and can be closed from the
keyboard. At 320x256 the fixed header and composer leave a short band for the
transcript, and text scrolls visibly under the translucent header. A crude
text-spacing check (the 1.4.12 overrides injected at 640 px) found no clipped
text in the conversation view. These checks look for horizontal overflow and
for the composer staying visible; they do not compare the full set of content
and functions before and after zooming.

*Keyboard operation exercised end to end:* sign-in button (to `cilogon.org`,
not beyond); compose and send; Stop; model picker with type-to-filter; toolkit
toggles; a tool-using turn; tool-call disclosure; Temporary Chat; folder create,
move a chat into it by menu (no dragging), delete with confirmation; chat delete
with confirmation. The three dialogs met (Create Folder,
Delete chat?, Delete folder?) were named, `aria-modal`, took focus, kept `Tab`
inside, and closed on `Escape` without acting, returning focus to the control
that opened them.

**What BayLeaf can change without upstream.** These are options, not
commitments, and none was applied in this pass:

1. *Tell people about Accessibility Mode, and find out whether it can be the
   default.* It fixes contrast, pinch zoom, the composer's focus indicator and
   one focus loss today, on the deployed version, at no cost. Nothing in
   BayLeaf's landing page, [SUPPORT.md](../SUPPORT.md) or the Help model
   mentions it. Whether an administrator can turn it on for everyone was not
   investigated.
2. *Upgrade.* Open WebUI v0.14.1 already fixes the Tools view (focus and arrow
   keys) and makes the sign-in title a heading.
3. *Say it in BayLeaf's own words.* [SUPPORT.md](../SUPPORT.md) and the Help
   model can state the keyboard facts users need today: focus starts in the
   message box; `Escape` then `Tab` leaves a code block; the Tools list moves
   with `Tab`, not arrows; "Response complete" marks the end of an answer;
   turning on Temporary Chat changed no live region in the second recorded
   after it, so it may not be announced. This costs one documentation edit
   and one prompt edit, and it is the only item that helps before upstream moves.
4. *System-prompt conventions* for Basic and Help ([§ 2](#2-ai-generated-output-as-an-accessibility-surface)):
   begin headings at `####` so they nest under the per-message h3 (a `###` would
   be its sibling), and introduce
   tables with a sentence. Worth an AX trial on the small model before adoption.
5. *Patch the viewport meta in BayLeaf's image.* The production image already
   applies a guarded startup patch ([../chat/AGENTS.md](../chat/AGENTS.md),
   customization rung 4). Removing `maximum-scale=1` from the served HTML is a
   one-token change, at the price of another pinned upstream file to requalify
   on every upgrade. Upstream's own answer is Accessibility Mode (item 1), so this is reasonable only if the default experience must pass without it.
6. *Keep the model description short or drop it.* "Available to the entire
   campus community." is BayLeaf's text in upstream's 2.77:1 gray. Removing it
   removes one failing instance from the opening screen and no information that
   the landing page does not already give. It does not fix the color.
7. *If a banner returns, measure it.* April's failing "WARNING" pill was a
   BayLeaf-configured banner in an upstream color.
8. *Re-run on every Open WebUI upgrade.* The harness takes about six minutes.
   Upstream released v0.14.1 on the day of this pass; apart from the stock retest of the reported defects, nothing here describes it.

**Links for the future evaluation pass.**

- [Open WebUI repo](https://github.com/open-webui/open-webui)
- [Open WebUI docs](https://docs.openwebui.com/)
- Open WebUI uses [Svelte](https://svelte.dev/) and
  [SvelteKit](https://kit.svelte.dev/); frontend source under
  [`src/lib/`](https://github.com/open-webui/open-webui/tree/main/src/lib).
- BayLeaf Chat deployment notes: [../chat/DESIGN.md](../chat/DESIGN.md).

---

## 2. AI-generated output as an accessibility surface


The standard VPAT applies to the product's UI. For a chat service, most
of what a user perceives is *model output* rendered inside that UI.
Model output is neither purely UI (the chat frontend doesn't author it)
nor purely user content (the user didn't type it); it is a third
category that existing accessibility templates do not cleanly address.
This section names the category and enumerates the relevant success
criteria, so that future evaluations can reason about it without
re-inventing the frame.

**Why the standard VPAT misses this.** Vendor VPATs are written from
the perspective of a product team that ships a UI. The UI's
accessibility is their responsibility; the content users paste in is
not. LLM output sits between those categories: the product generated
it in response to user prompts, but it is not curated or QA'd the way
first-party content would be. Consumer AI vendors (OpenAI, Anthropic,
Google) handle this by declining to cover model output in their ACRs,
which is honest but leaves the accessibility question unanswered for
anyone relying on those tools in an institutional context.

**Relevant WCAG 2.1 success criteria applied to model output:**

- [1.1.1 Non-text Content](https://www.w3.org/WAI/WCAG21/Understanding/non-text-content):
  generated images (DALL·E, Imagen, etc.) rendered in the chat UI need
  alt text. The model can be prompted to provide a description
  alongside any generated image; the UI must render it as an `alt`
  attribute or equivalent. This is a joint UI/prompt responsibility.
- [1.3.1 Info and Relationships](https://www.w3.org/WAI/WCAG21/Understanding/info-and-relationships):
  when a model emits markdown tables, lists, or headings, the UI's
  markdown renderer must preserve those semantics in the DOM.
  Malformed markdown (which LLMs sometimes produce) can produce
  inaccessible output even when the renderer is correct.
- [1.4.5 Images of Text](https://www.w3.org/WAI/WCAG21/Understanding/images-of-text):
  models occasionally return ASCII art, rendered diagrams, or
  screenshots when text would serve. The system prompt is a lever for
  steering away from this.
- [2.4.6 Headings and Labels](https://www.w3.org/WAI/WCAG21/Understanding/headings-and-labels):
  long model responses benefit from heading structure; the system
  prompt can encourage this for long answers.
- [4.1.3 Status Messages](https://www.w3.org/WAI/WCAG21/Understanding/status-messages):
  this is the biggest one for streamed chat. As tokens stream in,
  screen readers need to know content is arriving without being
  flooded by every token. The standard pattern is an ARIA live
  region with appropriate politeness; the UI owns this, but BayLeaf
  can verify upstream behavior and file issues when it is wrong.

**The system-prompt-as-lever observation.** A faculty-operated service
can embed accessibility-aware conventions in system prompts in ways a
fixed-product vendor cannot. Examples of what BayLeaf *could* add to
system prompts if accessibility review recommended it:

- "When describing an image you generate, write an alt-text-quality
  description in a sentence above the image."
- "For responses longer than ~300 words, use level-2 markdown
  headings to structure the answer."
- "Do not render information as ASCII art when prose would serve.
  Prefer structured lists over formatted diagrams."
- "When emitting tables, include a brief sentence describing what the
  table shows before the table itself."

None of these is committed BayLeaf policy today. They are on the table
as design choices the service can make, and the fact that they are on
the table at all is one of the structural advantages of
faculty-operated tools enumerated in [POSITION.md](POSITION.md) and
[HECVAT.md](HECVAT.md). A vendor ACR cannot make this move; BayLeaf's
can, and the AI Council may want to weigh in on whether it should.

**Research and guidance to consult.** This is an active area without
settled best practices. Relevant entry points:

- W3C [Accessibility of Remote Meetings](https://www.w3.org/TR/remote-meetings/)
  (has some applicable live-region pattern discussion).
- [W3C APG: Live Region patterns](https://www.w3.org/WAI/ARIA/apg/patterns/alert/)
  and [status](https://www.w3.org/WAI/ARIA/apg/patterns/alertdialog/) documentation.
- Deque [screen reader announcements in streaming UIs](https://www.deque.com/blog/)
  (search for streaming / live region content).
- The [WebAIM Screen Reader User Survey](https://webaim.org/projects/screenreadersurvey10/)
  for context on how real users consume streamed content.
- [ARIA Authoring Practices Guide (APG)](https://www.w3.org/WAI/ARIA/apg/)
  for the general live-region patterns the UI should implement.

**What has been observed so far (2026-12-17).** One synthetic answer with a
heading, a bulleted list, a table and a code block was inspected in the
accessibility tree: the markdown renderer exposed each with its proper role
(heading, list and list items, table with column headers and cells). Two caveats
belong to this section. The answer's `##` heading became an h2 beneath the h3
that names the model, so a system-prompt convention of starting at `####` (to
be verified in the rendered output) would
repair heading order without any upstream change. And the code block is an
editable field that captures `Tab` (see [§ 1](#1-surface-description)): for
people who navigate by keyboard, every answer containing code currently costs
an unexplained `Escape`. No generated image has been tested.

**Where this lives in the conformance table.** [the conformance tables below](#3-wcag-21-level-a-conformance)
marks AI-output criteria as Not Evaluated with remarks pointing here.
A future evaluation pass would need to decide whether to fold AI output
into Chat's conformance entries (arguing it is part of the Chat
surface) or to report it in a separate addendum. The operator's
current view: keep it as a separate section until the AI Council has
a position on whether system-prompt interventions are in scope for
this VPAT.

---

## 3. WCAG 2.1 Level A conformance

The full Level A criterion set is defined by the [W3C WCAG 2.1 Recommendation](https://www.w3.org/TR/WCAG21/#conformance-reqs). Each row below links to the *Understanding* document for the criterion.

Remarks have been trimmed to the Chat surface. Sentences in the pre-split draft that addressed sibling surfaces (the API or the bayleaf.dev landing) have been removed; where no sentence in the original applied to Chat, the remark reads "Not yet evaluated for this surface" with pointers to the sibling ACRs.

| # | Criterion | Chat | Remarks |
|---|---|---|---|
| 1.1.1 | [Non-text Content](https://www.w3.org/WAI/WCAG21/Understanding/non-text-content) | N/E | Chat: see [§ 2](#2-ai-generated-output-as-an-accessibility-surface) for AI-generated images, which no pass has generated. 2026-12-17: every icon-only control encountered had an accessible name (no unnamed button, link, tab, menu item or text field across all scenes). Images in the interface and in model output were not examined. |
| 1.2.1 | [Audio-only and Video-only (Prerecorded)](https://www.w3.org/WAI/WCAG21/Understanding/audio-only-and-video-only-prerecorded) | N/A | No prerecorded media on any BayLeaf surface. |
| 1.2.2 | [Captions (Prerecorded)](https://www.w3.org/WAI/WCAG21/Understanding/captions-prerecorded) | N/A | No prerecorded media. |
| 1.2.3 | [Audio Description or Media Alternative (Prerecorded)](https://www.w3.org/WAI/WCAG21/Understanding/audio-description-or-media-alternative-prerecorded) | N/A | No prerecorded media. |
| 1.3.1 | [Info and Relationships](https://www.w3.org/WAI/WCAG21/Understanding/info-and-relationships) | Partially Supports | Was Does Not Support (2026-04-29: no headings, one unlabeled landmark). 2026-12-17, v0.13.5: headings and landmarks now exist on the opening screen, conversation and sidebar, and rendered model output keeps heading, list and table semantics in the accessibility tree. Remaining failures: the sign-in title is not a heading; the tab strip `tablist` and the Tools `menu` contain children their roles do not allow (axe `aria-required-children`, critical, 9 of 19 states); a sidebar `list` has a `role=status` child (axe `list`); one `navigation` and the composer `form` are unnamed; answer headings (h2) sit under the per-message h3. How a screen reader conveys this structure is unverified *(proxy)*. Upstream. See [§ 1](#1-surface-description). |
| 1.3.2 | [Meaningful Sequence](https://www.w3.org/WAI/WCAG21/Understanding/meaningful-sequence) | N/E | 2026-12-17 observation, not a full evaluation: document order places the tab strip, Split screen and Temporary Chat after the composer although they are drawn at the top. No instance was found where order changes meaning. |
| 1.3.3 | [Sensory Characteristics](https://www.w3.org/WAI/WCAG21/Understanding/sensory-characteristics) | N/E | Not yet evaluated for this surface; see [VPAT-api.md](VPAT-api.md), [VPAT-pages.md](VPAT-pages.md) for sibling-surface observations. |
| 1.4.1 | [Use of Color](https://www.w3.org/WAI/WCAG21/Understanding/use-of-color) | N/E | Not yet evaluated for this surface; see [VPAT-api.md](VPAT-api.md), [VPAT-pages.md](VPAT-pages.md) for sibling-surface observations. |
| 1.4.2 | [Audio Control](https://www.w3.org/WAI/WCAG21/Understanding/audio-control) | N/A | No auto-playing audio. |
| 2.1.1 | [Keyboard](https://www.w3.org/WAI/WCAG21/Understanding/keyboard) | N/E (tested flows pass) | 2026-09-15: one recorded compose, follow-up and delete flow ([video and manifest](vpat-chat-videos/)). 2026-12-17: sign-in, compose, send, Stop, model picker with filter, toolkit toggles, a tool-using turn, tool-call disclosure, Temporary Chat, folder create/move/delete and chat delete were all completed with real key events alone ([manifests](vpat-chat-videos/2026-12-17/)). Friction, not failure: the Tools view ignores arrow keys and is reached only by `Tab` after focus is dropped. Untested: Settings, file upload, voice, artifacts, split screen, drag reordering, admin and workspace views, Code Sandbox tool output. Criterion-wide conformance is not claimed. |
| 2.1.2 | [No Keyboard Trap](https://www.w3.org/WAI/WCAG21/Understanding/no-keyboard-trap) | Partially Supports | Was Not Evaluated. 2026-12-17: full laps of the tab order closed on the sign-in page, opening screen (sidebar closed and open) and conversations. The three dialogs met (Create Folder, Delete chat?, Delete folder?) hold `Tab` by design and each closed on `Escape` without acting. One failure: the editable code block in an answer ("Code Editor") consumes `Tab`; the exit is `Escape` then `Tab`, and the user is not advised of it anywhere, which the criterion requires for a non-standard exit. Upstream. Reported: [open-webui#36595](https://github.com/open-webui/open-webui/issues/36595). |
| 2.1.4 | [Character Key Shortcuts](https://www.w3.org/WAI/WCAG21/Understanding/character-key-shortcuts) | Supports (provisional) | 2026-04-29 pass: no `accesskey` attributes and no single-character shortcut bindings observed on the landing page. Open WebUI's documented shortcuts use Ctrl/Cmd/Shift modifiers. Not re-tested on 2026-12-17; v0.13.5 shows modifier shortcuts beside sidebar items (for example ⌘⇧O). Re-verify before relying on this row. |
| 2.2.1 | [Timing Adjustable](https://www.w3.org/WAI/WCAG21/Understanding/timing-adjustable) | N/E | Not yet evaluated for this surface; see [VPAT-api.md](VPAT-api.md), [VPAT-pages.md](VPAT-pages.md) for sibling-surface observations. |
| 2.2.2 | [Pause, Stop, Hide](https://www.w3.org/WAI/WCAG21/Understanding/pause-stop-hide) | N/E | 2026-12-17 observations: a streaming answer can be stopped from the keyboard (Stop is four `Tab` presses after the composer; `Enter` halts it). Six seconds after an answer completed, no visible element was animating. The spinner and pulse during generation are not separately pausable. Auto-scrolling during streaming was not examined. See [§ 2](#2-ai-generated-output-as-an-accessibility-surface). |
| 2.3.1 | [Three Flashes or Below Threshold](https://www.w3.org/WAI/WCAG21/Understanding/three-flashes-or-below-threshold) | N/E | No flashing content on any BayLeaf-authored surface. |
| 2.4.1 | [Bypass Blocks](https://www.w3.org/WAI/WCAG21/Understanding/bypass-blocks) | Supports | Was Does Not Support (2026-04-29: no skip link, no `main`). 2026-12-17, by real key presses: "Skip to main content" is the first tab stop and has a visible 2px outline; activating it moves focus to `#main-content`. This was done on the opening screen with the sidebar closed and open (next `Tab`: the composer) and on the sign-in page (next `Tab`: "Continue with UCSC"). A `main` landmark exists. Not activated on a conversation page, which shares the opening screen's layout. Landmark navigation with a screen reader is unverified. |
| 2.4.2 | [Page Titled](https://www.w3.org/WAI/WCAG21/Understanding/page-titled) | Supports | 2026-04-29: `<title>BayLeaf (Open WebUI)</title>`. 2026-12-17: unchanged on sign-in and the opening screen (the two share one title); a saved chat becomes `<chat title> / BayLeaf (Open WebUI)`. |
| 2.4.3 | [Focus Order](https://www.w3.org/WAI/WCAG21/Understanding/focus-order) | Partially Supports | Was Not Evaluated. 2026-12-17: tab order is stable and operable across all laps, and dialogs take and return focus correctly (folder creation returns to "New Folder"; deletion returns to the composer). Failures: focus falls to the page body on entering the Tools view, after Stop, after `Escape` from the model picker with an option focused, and after opening the sidebar at 640 and 320 px; closing a menu with `Escape` returns focus to the composer, not the button that opened it. The top strip follows the composer in order. Upstream. With Accessibility Mode on, the model-picker case returns focus to its button; v0.14.1 fixes the Tools view case; Stop is reported upstream ([open-webui#36597](https://github.com/open-webui/open-webui/issues/36597)). |
| 2.4.4 | [Link Purpose (In Context)](https://www.w3.org/WAI/WCAG21/Understanding/link-purpose-in-context) | N/E | 2026-12-17 observation: the four links encountered are named ("Skip to main content", "New Chat" twice, "BayLeaf (Open WebUI)"). Links inside model output were not examined. |
| 2.5.1 | [Pointer Gestures](https://www.w3.org/WAI/WCAG21/Understanding/pointer-gestures) | N/E | Not yet evaluated for this surface; see [VPAT-api.md](VPAT-api.md), [VPAT-pages.md](VPAT-pages.md) for sibling-surface observations. |
| 2.5.2 | [Pointer Cancellation](https://www.w3.org/WAI/WCAG21/Understanding/pointer-cancellation) | N/E | Not yet evaluated for this surface; see [VPAT-api.md](VPAT-api.md), [VPAT-pages.md](VPAT-pages.md) for sibling-surface observations. |
| 2.5.3 | [Label in Name](https://www.w3.org/WAI/WCAG21/Understanding/label-in-name) | Partially Supports | Was Not Evaluated. 2026-12-17: visible labels are contained in accessible names for the model button ("Selected model: Basic"), picker options ("Select Help model"), suggestions and menu items. One failure: the collapsed tool-call line shows text such as "Read skill, search" but is named "Toggle details" (axe `label-content-name-mismatch`), which breaks voice-control targeting by visible label. Upstream. Reported: [open-webui#36598](https://github.com/open-webui/open-webui/issues/36598). |
| 2.5.4 | [Motion Actuation](https://www.w3.org/WAI/WCAG21/Understanding/motion-actuation) | N/A | No motion-based functionality. |
| 3.1.1 | [Language of Page](https://www.w3.org/WAI/WCAG21/Understanding/language-of-page) | Supports | 2026-04-29 and 2026-12-17: `<html lang="en-US">`, on the sign-in page as well. |
| 3.2.1 | [On Focus](https://www.w3.org/WAI/WCAG21/Understanding/on-focus) | N/E | 2026-12-17 observation: across every focus stop in every lap, moving focus opened tooltips but changed no context. Not evaluated beyond the views exercised. |
| 3.2.2 | [On Input](https://www.w3.org/WAI/WCAG21/Understanding/on-input) | N/E | Not yet evaluated for this surface; see [VPAT-api.md](VPAT-api.md), [VPAT-pages.md](VPAT-pages.md) for sibling-surface observations. |
| 3.3.1 | [Error Identification](https://www.w3.org/WAI/WCAG21/Understanding/error-identification) | N/E | Not yet evaluated for this surface; see [VPAT-api.md](VPAT-api.md), [VPAT-pages.md](VPAT-pages.md) for sibling-surface observations. |
| 3.3.2 | [Labels or Instructions](https://www.w3.org/WAI/WCAG21/Understanding/labels-or-instructions) | N/E (tested flows pass) | 2026-04-29 found no programmatic label on the composer; fixed by 2026-09-15. 2026-12-17: all six text inputs encountered have accessible names (composer, "Search In Models", "Search tools", "Folder Name", "Description", "Code Editor"), and the folder fields have visible labels. No instructions exist for leaving the code editor (see 2.1.2). Error states and Settings forms were not exercised. |
| 4.1.1 | [Parsing](https://www.w3.org/WAI/WCAG21/Understanding/parsing) | N/E | Not yet evaluated for this surface; see [VPAT-api.md](VPAT-api.md), [VPAT-pages.md](VPAT-pages.md) for sibling-surface observations. |
| 4.1.2 | [Name, Role, Value](https://www.w3.org/WAI/WCAG21/Understanding/name-role-value) | Partially Supports | Was Does Not Support. 2026-12-17: the April name defects are fixed (composer has role and name; Send, Stop and Temporary Chat are named; no focusable `aria-hidden` control found), no interactive control in any scene lacked a name, and states are exposed for menus (`expanded`, `haspopup`), tabs and picker options (`selected`), toolkit rows (`menuitemcheckbox`, `checked` follows the toggle), disclosures (`expanded`) and Split screen (`pressed`). Remaining failures: Temporary Chat exposes no state at all; each model `option` nests a button (axe `nested-interactive`); `tablist` and Tools `menu` hold disallowed children; tool calls are all named "Toggle details". Whether these names and states are spoken usefully is unverified *(proxy)*. Upstream. Reported: Temporary Chat state ([open-webui#36596](https://github.com/open-webui/open-webui/issues/36596)), tab strip ([open-webui#36599](https://github.com/open-webui/open-webui/issues/36599)). |

---

## 4. WCAG 2.1 Level AA conformance

Level AA is the target set for [ADA Title II](https://www.ada.gov/resources/2024-03-08-web-rule/), [Section 508](https://www.access-board.gov/ict/), [EN 301 549](https://www.etsi.org/deliver/etsi_en/301500_301599/301549/), and [UC IMG-2150](https://policy.ucop.edu/doc/7000611/IMT-2150). Level AA subsumes Level A; this table covers the criteria added at AA.

| # | Criterion | Chat | Remarks |
|---|---|---|---|
| 1.2.4 | [Captions (Live)](https://www.w3.org/WAI/WCAG21/Understanding/captions-live) | N/A | No live media. |
| 1.2.5 | [Audio Description (Prerecorded)](https://www.w3.org/WAI/WCAG21/Understanding/audio-description-prerecorded) | N/A | No prerecorded video. |
| 1.3.4 | [Orientation](https://www.w3.org/WAI/WCAG21/Understanding/orientation) | N/E | Not yet evaluated for this surface; see [VPAT-api.md](VPAT-api.md), [VPAT-pages.md](VPAT-pages.md) for sibling-surface observations. |
| 1.3.5 | [Identify Input Purpose](https://www.w3.org/WAI/WCAG21/Understanding/identify-input-purpose) | N/E | Not yet evaluated for this surface; see [VPAT-api.md](VPAT-api.md), [VPAT-pages.md](VPAT-pages.md) for sibling-surface observations. |
| 1.4.3 | [Contrast (Minimum)](https://www.w3.org/WAI/WCAG21/Understanding/contrast-minimum) | Does Not Support | 2026-04-29: two failing nodes. 2026-12-17: axe `color-contrast` failed in 15 of 19 states (28 nodes). The secondary text color `#9b9b9b` on white is 2.77:1 (model description, folder-dialog labels, picker hints, dialog text); sidebar section labels `#b4b4b4` on `#f8f8f8` are 1.95:1; the tool-call summary is 2.07:1. Primary text and the message body passed. The April "WARNING" banner is not configured now. Light theme only. Upstream colors; one failing string is BayLeaf's (see [§ 1](#1-surface-description)). **With Accessibility Mode on** (per-user, off by default) axe found no contrast failure in the four states re-checked. The default experience still fails, and BayLeaf does not yet tell anyone the mode exists. |
| 1.4.4 | [Resize Text](https://www.w3.org/WAI/WCAG21/Understanding/resize-text) | Does Not Support | Unchanged from April, with more known. `maximum-scale=1` is in the viewport meta on every view (axe `meta-viewport`, 19 of 19 states), which blocks pinch zoom in browsers that honor it; with Accessibility Mode on the page serves `maximum-scale=5`. 2026-12-17 also looked at an emulated 640x360 CSS px viewport (1280x720 at 200%): sign-in, the opening screen and a conversation showed no horizontal page scrolling and the composer stayed visible. That is a narrow layout check on a desktop-zoom stand-in. It did not compare all content and functions against the unzoomed page, and no real mobile device was used, so it is not enough to move this row. Upstream; patchable in BayLeaf's image. |
| 1.4.5 | [Images of Text](https://www.w3.org/WAI/WCAG21/Understanding/images-of-text) | N/E | No images of text on BayLeaf-authored surfaces. See [§ 2](#2-ai-generated-output-as-an-accessibility-surface) for AI-generated output. |
| 1.4.10 | [Reflow](https://www.w3.org/WAI/WCAG21/Understanding/reflow) | N/E (tested flows pass) | 2026-12-17: at an emulated 320x256 CSS px (1280x1024 at 400%) sign-in, the opening screen and a conversation with a table and a 150-character code line had no horizontal page scrolling; the table fit, and the code line overflows only inside the editor's own scroller; the sidebar becomes a closable overlay. At that height the fixed header and composer leave little room, and transcript text scrolls under the translucent header. Emulated viewport, three views, light theme: not a criterion-wide claim. |
| 1.4.11 | [Non-text Contrast](https://www.w3.org/WAI/WCAG21/Understanding/non-text-contrast) | N/E | Not yet evaluated for this surface; see [VPAT-api.md](VPAT-api.md), [VPAT-pages.md](VPAT-pages.md) for sibling-surface observations. |
| 1.4.12 | [Text Spacing](https://www.w3.org/WAI/WCAG21/Understanding/text-spacing) | N/E | 2026-12-17 indicative check only: with the criterion's spacing overrides injected into a conversation at 640 px, a heuristic found no clipped text. One view, one heuristic. |
| 1.4.13 | [Content on Hover or Focus](https://www.w3.org/WAI/WCAG21/Understanding/content-on-hover-or-focus) | N/E | 2026-12-17 observation: tooltips appear on keyboard focus (for example on Temporary Chat). Whether they are dismissible, hoverable and persistent was not tested. |
| 2.4.5 | [Multiple Ways](https://www.w3.org/WAI/WCAG21/Understanding/multiple-ways) | N/A | Not applicable to this surface. |
| 2.4.6 | [Headings and Labels](https://www.w3.org/WAI/WCAG21/Understanding/headings-and-labels) | Partially Supports | Was Does Not Support (no headings). 2026-12-17: headings now exist and name their sections, and most controls have descriptive names. Failures: one answer with a table and a code block carries three buttons named "Copy" (table, code, message); "More" names two different menus; "Status" and "Toggle details" name no object; a code block is named only "Code Editor". Upstream. |
| 2.4.7 | [Focus Visible](https://www.w3.org/WAI/WCAG21/Understanding/focus-visible) | N/E (tested flows pass) | Was Does Not Support, on the composer having no indicator. 2026-12-17: 61 distinct buttons, links, tabs, menu items and checkboxes reached by keyboard across all scenes, and the skip link, showed an authored 2px solid outline or an equivalent ring. Text fields set `outline: none`; three measured ones (model search, tool search, Folder Name) change an ancestor's outline, shadow or border on focus. The composer changes no such style, but a text insertion caret is painted in it when focused (caret-allowed screenshots differed from caret-hidden ones in 7 of 10 and 5 of 10 samples; controls identical), and W3C's examples for this criterion count a visible insertion bar. So no failing instance was demonstrated, and none is claimed. Not a Supports claim: a one-pixel caret beside placeholder text is a weak indicator for low vision, the Description field and code editor were not measured, and only the views exercised were covered. With Accessibility Mode on the composer also gains a focus style. The 2026-09-15 [recording](vpat-chat-videos/2.1.1-keyboard-two-turn-delete.mp4) predates this measurement and read the missing outline as a failure. |
| 3.1.2 | [Language of Parts](https://www.w3.org/WAI/WCAG21/Understanding/language-of-parts) | N/A | No foreign-language passages on BayLeaf-authored surfaces. |
| 3.2.3 | [Consistent Navigation](https://www.w3.org/WAI/WCAG21/Understanding/consistent-navigation) | N/A | Single-page surfaces. |
| 3.2.4 | [Consistent Identification](https://www.w3.org/WAI/WCAG21/Understanding/consistent-identification) | N/E | Not yet evaluated for this surface; see [VPAT-api.md](VPAT-api.md), [VPAT-pages.md](VPAT-pages.md) for sibling-surface observations. |
| 3.3.3 | [Error Suggestion](https://www.w3.org/WAI/WCAG21/Understanding/error-suggestion) | N/E | Not yet evaluated for this surface; see [VPAT-api.md](VPAT-api.md), [VPAT-pages.md](VPAT-pages.md) for sibling-surface observations. |
| 3.3.4 | [Error Prevention (Legal, Financial, Data)](https://www.w3.org/WAI/WCAG21/Understanding/error-prevention-legal-financial-data) | N/E | 2026-12-17 observation: deleting a chat or a folder asks for confirmation in a named modal dialog that `Escape` dismisses without deleting. In the chat dialog focus starts on Cancel. In the folder dialog focus starts on a checkbox, "Delete all contents inside this folder", which is checked by default. Chat content is not legal or financial data; applicability not assessed. |
| 4.1.3 | [Status Messages](https://www.w3.org/WAI/WCAG21/Understanding/status-messages) | N/E (tested flows pass) | Was Partially Supports, on structure without a screen reader. 2026-12-17: the status messages this pass met are exposed programmatically. A polite atomic region receives the text "Generating..." and "Response complete" (also after Stop); filtering the model picker puts a result count in a similar region; the transcript is a polite `log`. No status message was found that lacks such exposure, so no failure is claimed; and coverage is thin (toasts such as copy confirmations, errors and upload progress were not exercised), so neither is Supports. Two things are recorded without being scored here: toggling Temporary Chat or a toolkit and creating a folder changed no live region in the intervals recorded (those are state changes, scored under 4.1.2 where a state is missing), and during a 5.6-second answer the log received 141 additions with text of nonzero length, whose effect on speech is unknown *(proxy)*. Behavior with NVDA, JAWS or VoiceOver remains unverified; the [protocol](VPAT-chat-screen-reader-protocol.md) task T3 exists to settle it. See [§ 1](#1-surface-description), [§ 2](#2-ai-generated-output-as-an-accessibility-surface). |

**Level AAA criteria** are not included in this table. VPAT 2.5 treats Level AAA as optional; conformance claims at AA do not include AAA. BayLeaf has not targeted AAA and does not claim it. The [full AAA criterion list](https://www.w3.org/TR/WCAG21/#conformance-reqs) is available from W3C for readers interested in the next tier.

---

## 5. Revised Section 508: Chapters 3, 4, 5, 6

[Revised Section 508](https://www.access-board.gov/ict/) incorporates
WCAG 2.0 Level A and AA by reference for web content (Chapter 5:
Software, and Chapter 6: Support Documentation). The chapters below
cover the 508-specific requirements that extend beyond WCAG.

**Chapter 3: Functional Performance Criteria (FPC).** FPC apply when
[§ E205.2](https://www.access-board.gov/ict/#E205.2) (web/software
conformance requirements) cannot be fully met, or as an alternative
path. For a web-only service, WCAG 2.0 AA conformance generally
discharges the FPC obligation. BayLeaf claims conformance via the
WCAG path; see [§ 4](#4-wcag-21-level-aa-conformance).

| § | Criterion | Applies? | Remarks |
|---|---|---|---|
| [302.1](https://www.access-board.gov/ict/#302.1) | Without Vision | Via WCAG | Chat relies on upstream Open WebUI; others per [§ 4](#4-wcag-21-level-aa-conformance). |
| [302.2](https://www.access-board.gov/ict/#302.2) | With Limited Vision | Via WCAG | Covered by 1.4.3, 1.4.4, 1.4.10. |
| [302.3](https://www.access-board.gov/ict/#302.3) | Without Perception of Color | Via WCAG | Covered by 1.4.1. |
| [302.4](https://www.access-board.gov/ict/#302.4) | Without Hearing | N/A | No audio content. |
| [302.5](https://www.access-board.gov/ict/#302.5) | With Limited Hearing | N/A | No audio content. |
| [302.6](https://www.access-board.gov/ict/#302.6) | Without Speech | N/A | No speech-input required. |
| [302.7](https://www.access-board.gov/ict/#302.7) | With Limited Manipulation | Via WCAG | Covered by 2.1.1, 2.5.1. |
| [302.8](https://www.access-board.gov/ict/#302.8) | With Limited Reach and Strength | Via WCAG | Covered by 2.5.1, 2.5.2. |
| [302.9](https://www.access-board.gov/ict/#302.9) | Minimize Photosensitive Seizure Triggers | Via WCAG | Covered by 2.3.1. |
| [302.10](https://www.access-board.gov/ict/#302.10) | With Limited Cognition, Language, and Learning | Via WCAG | Broadly covered by readable-content criteria (3.1.*, 2.4.*). |

**Chapter 4: Hardware.** Not applicable. BayLeaf is not hardware.

**Chapter 5: Software.**

| § | Criterion | Applies? | Remarks |
|---|---|---|---|
| [502](https://www.access-board.gov/ict/#502) | Interoperability with Assistive Technology | Via WCAG 4.1.2 | Applies to platform-software-like behavior; for web content largely discharged by WCAG 4.1.2 (Name, Role, Value). |
| [503](https://www.access-board.gov/ict/#503) | Applications | Via WCAG | Web applications covered by WCAG incorporation. |
| [504](https://www.access-board.gov/ict/#504) | Authoring Tools | N/A | BayLeaf is not an authoring tool in the 508 sense; users generate content via prompts but BayLeaf does not author persistent web content on the user's behalf. |

**Chapter 6: Support Documentation and Services.**

| § | Criterion | Applies? | Remarks |
|---|---|---|---|
| [602.2](https://www.access-board.gov/ict/#602.2) | Accessibility and Compatibility Features | Supports | This document plus [HECVAT.md](HECVAT.md), [FERPA.md](FERPA.md), and [SECURITY.md](SECURITY.md) are provided as accessible web content. |
| [602.3](https://www.access-board.gov/ict/#602.3) | Electronic Support Documentation | N/E | Support documentation at [`SUPPORT.md`](https://github.com/bayleaf-ucsc/bayleaf/blob/main/SUPPORT.md) (GitHub-served markdown) is out of scope per [VPAT-overview.md § 4](VPAT-overview.md#4-per-surface-acrs) but will be brought in when capacity allows. |
| [602.4](https://www.access-board.gov/ict/#602.4) | Alternate Formats for Non-Electronic Support Documentation | N/A | No non-electronic documentation. |
| [603](https://www.access-board.gov/ict/#603) | Support Services | Supports | Support is via email to the operator ([amsmith@ucsc.edu](mailto:amsmith@ucsc.edu)); email is an accessible medium. |

---

## 6. EN 301 549: chapters not covered above

[EN 301 549 v3.2.1](https://www.etsi.org/deliver/etsi_en/301500_301599/301549/03.02.01_60/en_301549v030201p.pdf)
is the European harmonized standard for ICT accessibility. It
incorporates WCAG 2.1 Level A and AA by reference (Chapter 9: Web)
and adds requirements beyond WCAG in Chapters 5, 6, 7, 8, 10, 11, and
12. For a web-only service with no hardware, no two-way voice
communication, no video, and no closed functionality, most of these
chapters are Not Applicable.

| Chapter | Title | Applies? | Remarks |
|---|---|---|---|
| [4](https://www.etsi.org/deliver/etsi_en/301500_301599/301549/03.02.01_60/en_301549v030201p.pdf) | Functional Performance Statements | Via WCAG | Parallels Section 508 Chapter 3; discharged via WCAG conformance. |
| [5](https://www.etsi.org/deliver/etsi_en/301500_301599/301549/03.02.01_60/en_301549v030201p.pdf) | Generic Requirements | Partially Applies | 5.1 (closed functionality), 5.2 (biometrics), 5.3 (privacy of AT), 5.4 (preservation of info through conversion), 5.5 (operable parts), 5.6 (locking/toggle), 5.7 (key repeat), 5.8 (double-strike), 5.9 (simultaneous user actions): all N/A for a web-only service without biometrics or hardware controls. |
| [6](https://www.etsi.org/deliver/etsi_en/301500_301599/301549/03.02.01_60/en_301549v030201p.pdf) | ICT with Two-Way Voice Communication | N/A | No voice communication. |
| [7](https://www.etsi.org/deliver/etsi_en/301500_301599/301549/03.02.01_60/en_301549v030201p.pdf) | ICT with Video Capabilities | N/A | No video playback or capture. |
| [8](https://www.etsi.org/deliver/etsi_en/301500_301599/301549/03.02.01_60/en_301549v030201p.pdf) | Hardware | N/A | Not hardware. |
| [9](https://www.etsi.org/deliver/etsi_en/301500_301599/301549/03.02.01_60/en_301549v030201p.pdf) | Web | Via WCAG | Web content covered by [§§ 3](#3-wcag-21-level-a-conformance)–[4](#4-wcag-21-level-aa-conformance). |
| [10](https://www.etsi.org/deliver/etsi_en/301500_301599/301549/03.02.01_60/en_301549v030201p.pdf) | Non-Web Documents | N/A | BayLeaf does not distribute non-web documents (no PDFs, no Word files) as primary content. |
| [11](https://www.etsi.org/deliver/etsi_en/301500_301599/301549/03.02.01_60/en_301549v030201p.pdf) | Software | Via WCAG 4.1.2 | The API dashboard is "software" in the EN sense; covered by WCAG. |
| [12](https://www.etsi.org/deliver/etsi_en/301500_301599/301549/03.02.01_60/en_301549v030201p.pdf) | Documentation and Support Services | Supports | Parallels 508 Chapter 6; BayLeaf documentation is web content. |
| [13](https://www.etsi.org/deliver/etsi_en/301500_301599/301549/03.02.01_60/en_301549v030201p.pdf) | ICT Providing Relay or Emergency Service Access | N/A | Not a relay or emergency service. |
