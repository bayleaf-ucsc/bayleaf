# BayLeaf Chat: screen-reader session protocol

**Purpose.** [VPAT-chat.md](VPAT-chat.md) has never had a real assistive-technology
run. Its statements about what a screen reader announces are inferences from the
browser's accessibility tree and from logs of live-region changes. This protocol
is how one person with a screen reader turns those inferences into observations,
in under an hour.

**Who can run it.** Anyone with a UCSC sign-in who uses a screen reader day to
day. Daily use matters more than accessibility training: the question is what a
practiced user hears and can do, not whether a novice can find the right key.
The operator does not use a screen reader and should not run this alone.

**What it is not.** Not a full audit. It covers the same surfaces as the
2026-12-17 headless pass so each proxy finding gets confirmed, corrected or
withdrawn. Settings, file upload, voice input, artifacts and the admin views
stay out of scope.

## What happens to what you tell us

Read this before agreeing to take part.

- **Your notes and any recording stay private.** They go to the operator by
  email and are kept in his own storage. They are never put in the BayLeaf
  repository, which is public, in any folder.
- **What is published** is a short summary the operator writes from them: the
  date, the screen reader and browser as product names and versions, and for
  each task whether it could be finished and what was announced. No name, no
  speech-rate or other personal settings, no description of you, and no
  verbatim quotation long enough to identify you. You can ask to see the
  summary before it is published and to have anything removed.
- **Credit and recordings are separate, explicit choices.** Your name appears
  only if you ask for it in writing. A recording is published only if you
  agree to that in writing, having seen it. Agreeing to one is not agreeing to
  the other, and saying nothing means no to both.
- You can stop at any point and withdraw your notes before the summary is
  published.

## Before starting (5 minutes)

1. Use your normal screen reader, browser and settings. Write down: screen
   reader and version, browser and version, operating system, speech rate, and
   any non-default verbosity settings.
2. Sign in at <https://chat.bayleaf.dev> with your own account. **Use only
   made-up content.** The prompts below are provided; paste them as written.
3. If you record, record audio of the speech output plus the screen (macOS:
   QuickTime screen recording with system audio through a loopback device; NVDA:
   Speech Viewer open on screen is enough if audio capture is awkward). Check the
   recording does not show your other chats: start each task from New Chat with
   the sidebar closed. Stop recording before opening your sidebar or settings.
4. Open the results sheet at the end of this file in a text editor. Fill it in
   as you go. Verbatim speech is worth more than a summary.

For every task, record three things: **what you heard** (verbatim where short),
**whether you could finish** (yes, yes with difficulty, no), and **what you
expected instead** when something was off.

## Tasks (about 40 minutes)

Each task names the VPAT row it informs and the proxy finding it tests.

### T1. Sign in (3 min): 2.4.1, 1.3.1, 4.1.2

Open <https://chat.bayleaf.dev/auth> signed out (a private window is fine).

- What is announced on load? Is there a page title and a heading?
- Find and activate "Continue with UCSC". You can stop at the CILogon page.

Proxy finding to test: the page has a skip link and one button, both named;
the visible title "Sign in to BayLeaf (Open WebUI)" is not a heading.

### T2. Orient on the opening screen (5 min): 1.3.1, 2.4.1, 2.4.6

After sign-in, on the New Chat screen:

- Where is focus on load, and what is announced?
- List headings with your screen reader's heading navigation. List landmarks.
- Use the skip link. Where does it put you?
- Find the model name, the Temporary Chat button and the message field.

Proxy finding to test: focus starts in the message field (named "How can I help
you today?"); headings are "Basic" (level 2) and "Suggested" (level 3);
landmarks are a navigation named "Chat history", a main, a second unnamed
navigation and an unnamed form.

### T3. Send a message and listen to the answer arrive (8 min): 4.1.3

This is the task the headless pass could not do at all. Paste:

> Synthetic accessibility check. Do not use tools. Reply with exactly these
> parts in order: a level-2 heading "Synthetic check"; a bulleted list with two
> items; a table with two columns and two rows; a one-line Python code block;
> then four sentences about tide pools.

Press Enter and **do not touch anything** until speech stops.

- Write down what is spoken from Enter until silence, as exactly as you can.
  Did you hear "Generating..."? "Response complete"? The answer text itself?
- Was any text spoken twice, cut off mid-word, or spoken as raw markdown
  (pipes and dashes from the table)?
- Could you tell when the answer was finished without checking?
- Now read the answer yourself. Are the heading, list and table announced as
  a heading, a list and a table? Can you move through the table by cell?

Then send a second message and, while it streams, try to keep reading the first
answer. Does the incoming answer interrupt you?

Proxy finding to test: a polite status region receives "Generating..." and then
"Response complete". The transcript is a polite `log` that announces additions
only; during a four-second stream the page added 97 separate text fragments
to it, mostly single words, and re-rendered parts of the answer as it grew (the
table first appeared as raw markdown). Whether a screen reader speaks all, some
or none of those fragments is exactly what is unknown.

### T4. Stop a long answer (3 min): 2.1.1, 2.2.2, 2.4.3

Paste: `Synthetic accessibility check. Do not use tools. Write about 400 words
of plain prose on tide pools.` While it streams, find the Stop button and
activate it.

- Could you find Stop while speech was arriving?
- After stopping, where is focus? Is anything announced?

Proxy finding to test: Stop is four Tab presses after the message field; after
activation the button is removed and focus falls to the page body.

### T5. Leave a code block (3 min): 2.1.2

In the answer from T3, Tab forward until you are in the code block (announced
as "Code Editor"). Press Tab again.

- Does Tab move on, or does it type into the code?
- Without being told how, can you get out? Then try Escape followed by Tab.
- Is the exit method announced or described anywhere?

Proxy finding to test: the code block is an editable field that consumes Tab;
Escape then Tab leaves it; nothing tells the user so.

### T6. Choose a model (4 min): 4.1.2, 2.4.3

Activate the "Selected model: Basic" button. Type `help`, move to the result,
select it.

- What is announced when the list opens, as you type, and as you arrow?
- Are options announced with their selected state? As "Select Help model"?
- After Escape (reopen and try it), where is focus?

Proxy finding to test: focus moves to a combobox "Search In Models"; arrows
move an active descendant; "1 item" goes to a polite live region; each option
has a button nested inside it; after Escape focus can land on the page body.

### T7. Turn a toolkit on (6 min): 2.1.1, 2.4.3, 4.1.2

Open the "More" button beside the message field. Go to "Tools" and activate
it. Turn on Web Context. Close the menu.

- After activating Tools, where is focus, and is anything announced?
- Do arrow keys move through the toolkit list? Does Tab?
- Is Web Context announced as a checkbox with its checked state, before and
  after you toggle it?
- With the menu closed, can you tell that Web Context is on?

Then paste: `Synthetic accessibility check. Use the web search tool exactly
once to look up "UC Santa Cruz banana slug mascot", then answer in two
sentences.`

- What is announced while the tool runs?
- Find the tool-call line in the answer. What is its name? Can you open it?

Proxy finding to test: activating Tools drops focus to the page body; arrows do
nothing there; Tab reaches the rows, which are `menuitemcheckbox` with a correct
checked state. The tool-call line is a button named "Toggle details" whose
visible text (for example "Explored search") is not in its name.

### T8. Temporary Chat (3 min): 4.1.2

Start a New Chat. Activate "Temporary Chat".

- Is the change announced? Activate it again: can you tell on from off?
- Is there any other cue that the chat will not be saved?

Proxy finding to test: the button's name and state do not change and no live
region changed in the second after it was pressed; the words "Temporary Chat" appear as plain text above
the model name.

### T9. Folders and deleting (5 min): 2.1.1, 2.1.2, 3.3.4

Open the sidebar. Create a folder named `protocol-test`. Open the Chat Menu for
one of the synthetic chats from this session, choose Move, choose the folder.
Then delete the folder from "Folder options" (leave "Delete all contents"
checked so the synthetic chat goes with it), and delete the other synthetic
chats from "Chat actions".

- Are the dialogs announced with their titles? Is focus inside them?
- Is the "Delete all contents inside this folder" checkbox, checked by
  default, announced before you confirm?
- After each dialog closes, where is focus?

Proxy finding to test: dialogs are named, modal and keep Tab inside; in the
folder dialog focus starts on the checkbox, in the chat dialog on Cancel; focus
returns to "New Folder" after creation and to the message field after deletion.

## After the session (5 minutes)

1. Confirm no synthetic chats or folders remain.
2. Give the session an overall answer to one question: **could you use this
   for coursework without sighted help?** Yes, with workarounds, or no, and the
   single worst obstacle.
3. Send the results sheet (and recording, if any) to
   [amsmith@ucsc.edu](mailto:amsmith@ucsc.edu), privately. If you want to be
   credited by name, or are willing to have the recording published, say so in
   that message; otherwise neither happens (see "What happens to what you tell
   us").

## How results enter the report

- Each task maps to rows in [VPAT-chat.md](VPAT-chat.md). A finding from this
  session replaces the matching proxy statement, with the date, screen reader
  and browser named.
- One session with one screen reader supports claims about that pairing only.
  A row moves to Supports only if the task passed here **and** the headless
  evidence agrees; a failure here downgrades the row even where automation
  passed.
- Raw notes and recordings stay in the operator's private storage and are
  never committed. What goes in a dated file under `chat/evidence/` is the
  de-identified summary described above, after the participant has had the
  chance to read it.
- This protocol is itself untested. Fix any step that the session contradicts,
  in this file, before recording the results.

## Results sheet

```text
Date:
Participant (or "anonymous"):
Screen reader + version:
Browser + version:            OS:
Speech rate / verbosity notes:
Open WebUI version (Settings > About, or https://chat.bayleaf.dev/api/version):

Task | Finished? (yes / with difficulty / no) | Heard (verbatim where short) | Expected instead
T1   |
T2   |
T3   |
T3 second message while reading |
T4   |
T5   |
T6   |
T7 toggle |
T7 tool call |
T8   |
T9   |

Usable for coursework without sighted help? (yes / with workarounds / no):
Worst obstacle:
(Optional, only if you want either) Credit me by name as:            I agree to the recording being published: yes / no
```
