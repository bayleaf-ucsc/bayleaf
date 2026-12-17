# Pouch walkthrough

A visual tour of BayLeaf Pouch by persona and journey. Each picture is a crop of the
real app. Each caption carries the [JOURNEYS.md](JOURNEYS.md) story IDs it illustrates,
with their current status. For how things work and why, see [README.md](README.md).
For what is decided but not built yet, see [NEXT.md](NEXT.md).

**How this page stays current.** Run `node walkthrough.mjs` (or `node build.mjs
--walkthrough`). It bundles the app from `src/` with a scripted fake model in place
of the Sealed client, replays the scenes in
[walkthrough/scenes.mjs](walkthrough/scenes.mjs) in headless Chromium, and crops
each shot to the element that matters. No request leaves the machine. An image is
rewritten only when its pixels really changed. The script rewrites only the regions
between `wt:` marker comments: the image blocks (picture, alt text, story tags,
caption), the one-line status rows under each heading, and the coverage list at the
end. Statuses come from JOURNEYS.md at run time. Everything outside the markers,
including this prose, is hand-written. A scene that names a story missing from
JOURNEYS.md fails the run, and so does a declared shot that this page does not place.

Two things the pictures hide. First, the clock is fixed at 9:41 AM and elapsed times
are frozen (4s, 12s), so reruns are pixel-identical. Second, flows that depend on how
a real model behaves (agent graphs, watching files, Transformers.js, the analyst
script) are **scripted reenactments**: the fake model follows the outline of a
recorded real run from the AX notes in JOURNEYS.md, and their captions say so.
Statuses read: **ok** built and tested, **built, untested**, **gap** missing,
**built** for a flow that is tested only by hand.

## 1. Arriving: Lab and Auditor

<!-- wt:status A1 A2 A5 A6 T1 T2 T3 T4 --><b>A1</b> ok · <b>A2</b> ok · <b>A5</b> ok · <b>A6</b> ok · <b>T1</b> ok · <b>T2</b> ok · <b>T3</b> ok · <b>T4</b> ok<!-- /wt -->

A student on a borrowed lab computer opens the page. There is no account and no
install, and the files and the editor work at once. The first visit gets one card
that says what Pouch is, where files live, and what to do before leaving a borrowed
machine.

<!-- wt:shot arrive-welcome -->
<img src="walkthrough/images/arrive-welcome.png" alt="First-visit card in the chat pane: what Pouch is, where files are kept, Upload files and Mount a folder buttons." width="792"><br>
<sub><b>A5</b> ok · <b>L3</b> ok. One screen says what Pouch is and where files are kept; dismissing it is remembered.</sub>
<!-- /wt -->

On the campus network, Campus Pass sends without signing in. The Usage panel is
honest that this allowance is shared by everyone behind the same network address.

<!-- wt:shot arrive-usage -->
<img src="walkthrough/images/arrive-usage.png" alt="Usage panel showing about 187 of 200 Sealed requests left today under Campus Pass, with the reset time." width="343"><br>
<sub><b>A2</b> ok · <b>A6</b> ok. Campus Pass needs no sign-in; the allowance is shared by the network address, and the reset time is stated.</sub>
<!-- /wt -->

The Auditor persona starts at the shield. The trust panel says, in the page itself,
what BayLeaf can and cannot see. It names api.bayleaf.dev as the only network peer
and shows how to check a saved copy against the public record of releases
(RELEASES.md). The page cannot honestly vouch for itself, so it shows a build id, a
recipe, and what a failed check means (T3, revised).

<!-- wt:shot arrive-trust -->
<img src="walkthrough/images/arrive-trust.png" alt="The top of the trust panel, headed &quot;What can BayLeaf see?&quot;: conversations and files stay in this browser, requests are encrypted to a verified enclave, BayLeaf sees who, when, how many bytes and which model, and a line in bold saying the bayleaf command can send data outside the pouch and that Pouch asks every time (the text goes on below the crop)." width="383"><br>
<sub><b>T1</b> ok · <b>T2</b> ok · <b>T3</b> ok · <b>T4</b> ok. What BayLeaf can and cannot see, stated in the page itself.</sub>
<!-- /wt -->

<!-- wt:shot arrive-check -->
<img src="walkthrough/images/arrive-check.png" alt="The &quot;Check this page&quot; part of the trust panel: the build label (a stand-in here; on a real build, a commit and its date), a note that a page cannot vouch for itself, and a gh attestation verify command that asks the public record whether the release workflow built a saved copy." width="351"><br>
<sub><b>T3</b> ok. The page does not claim to be a release: it shows its build label and the command that asks the public record (RELEASES.md).</sub>
<!-- /wt -->

## 2. A first real edit: Desk

<!-- wt:status D1 D2 D11 D23 R1 R2 R3 R4 R5 R7 A7 --><b>D1</b> ok · <b>D2</b> ok · <b>D11</b> ok · <b>D23</b> ok · <b>R1</b> ok · <b>R2</b> dropped by decision · <b>R3</b> dropped by decision · <b>R4</b> ok · <b>R5</b> dropped by decision · <b>R7</b> ok · <b>A7</b> ok<!-- /wt -->

A TA asks for a fix in plain language. The agent reads, then edits, and the reply is
markdown with a highlighted code block. The turn footer shows the model, the duration
and the time.

<!-- wt:shot desk-turn -->
<img src="walkthrough/images/desk-turn.png" alt="A turn: the user asks to fix util.js; Read and Edit tool pills; a markdown reply with a code block; the turn footer with the model and time." width="792"><br>
<sub><b>D1</b> ok · <b>D2</b> ok · <b>D11</b> ok · <b>D23</b> ok · <b>R7</b> ok. Tool calls show as pills while they run; the reply is markdown; the footer names the model, the duration and the time.</sub>
<!-- /wt -->

Change review ("Changed N files", the diff view, per-file and per-turn undo) was dropped
by decision as visual clutter, so R2, R3 and R5 read dropped above. What stays is R4: when the agent changes the file open in the
editor, the changed lines flash once, and unsaved edits raise the conflict bar.


The frame is chat first: sessions in a collapsible sidebar, and one side panel at a
time from the icon rail.

<!-- wt:shot desk-layout -->
<img src="walkthrough/images/desk-layout.png" alt="The whole Pouch window at 1280 by 800: chat with the finished turn on the left, the Editor panel on the right, the icon rail at the edge." width="1280"><br>
<sub><b>A1</b> ok · <b>A7</b> ok. Chat first, one side panel at a time from the rail; panels and the sidebar resize and are remembered.</sub>
<!-- /wt -->

If you are typing in a file when the agent edits it, the editor keeps your unsaved
edits and asks you which version to keep. This stays after change review goes.

<!-- wt:shot conflict-bar -->
<img src="walkthrough/images/conflict-bar.png" alt="The editor with unsaved user edits and a bar: the agent changed this file, with Show diff, Keep mine and Take theirs." width="663"><br>
<sub><b>R4</b> ok · <b>R1</b> ok. The editor follows agent edits to the open file without losing yours: a conflict bar asks which to keep.</sub>
<!-- /wt -->

### Sessions and Revert

<!-- wt:status D3 D8 D9 D12 L2 --><b>D3</b> ok · <b>D8</b> ok · <b>D9</b> ok · <b>D12</b> ok · <b>L2</b> ok<!-- /wt -->

Each session is named after its first turn. You can switch, rename, compact or delete
sessions from the sidebar.

<!-- wt:shot sessions-sidebar -->
<img src="walkthrough/images/sessions-sidebar.png" alt="The session sidebar with two automatically named sessions, the current one highlighted." width="263"><br>
<sub><b>D3</b> ok · <b>D8</b> ok · <b>D9</b> ok. Sessions are named after the first turn and can be switched, renamed, compacted and deleted from the sidebar.</sub>
<!-- /wt -->

Revert to here forks the conversation just after a message, so the model never sees
the later turns, and you can undo the revert. It is conversation-only:
files stay as they are, and the later messages fold into a dimmed "other branch".

<!-- wt:shot sessions-revert -->
<img src="walkthrough/images/sessions-revert.png" alt="The &quot;Revert to here?&quot; sheet counting the messages that fold into another branch, saying files stay as they are, with Revert and Cancel." width="548"><br>
<sub><b>D12</b> ok. Revert forks the conversation just after a message; later messages fold into a dimmed other branch, files stay as they are, and it can be undone.</sub>
<!-- /wt -->

## 3. Bringing files in and pointing at them

<!-- wt:status I1 I4 I5 I6 I8 D17 D20.2 D22 --><b>I1</b> ok · <b>I4</b> ok · <b>I5</b> ok · <b>I6</b> built, untested · <b>I8</b> ok · <b>D17</b> ok · <b>D20.2</b> ok · <b>D22</b> ok<!-- /wt -->

Attach, drop or paste. Files land byte for byte in `/work/.attachments/`, and
nothing is sent until you press Send. This works before signing in.

<!-- wt:shot attach-chips -->
<img src="walkthrough/images/attach-chips.png" alt="The composer with two attachment chips, export.csv and lookup.json, each with a size and a remove button, and a typed request." width="792"><br>
<sub><b>I8</b> ok. Attach, drop or paste: files land in /work/.attachments/ byte for byte, and nothing is sent until you press Send.</sub>
<!-- /wt -->

The composer teaches its own syntax: `@` for paths, `$` for skills, `/` for
commands. Mentioning a file (I6) is this completion. Whether the agent then uses the
file well is still untested.

<!-- wt:shot composer-mention -->
<img src="walkthrough/images/composer-mention.png" alt="The composer with &quot;@ut&quot; typed and a list of matching paths, /work/util.js first." width="792"><br>
<sub><b>D22</b> ok · <b>I6</b> built, untested. @ lists paths in /work, /pouch, /tmp and mounted folders; $ lists skills; / lists commands.</sub>
<!-- /wt -->

The composer is one card. The shield in it states this session's provider (BayLeaf Sealed:
encrypted to the enclave) and any egress grants, each of which can be revoked.

<!-- wt:shot composer-shield -->
<img src="walkthrough/images/composer-shield.png" alt="The composer card with its shield popover open: this session is Sealed, encrypted to the enclave, with no egress grants." width="792"><br>
<sub><b>D20.2</b> ok · <b>D17</b> ok. One card: tray, input, verbs on the left (Attach, the shield, Usage), model and Send on the right.</sub>
<!-- /wt -->

## 4. Transforming an export: Analyst and `run`

<!-- wt:status D18 D19 D19.2 D20 D21 --><b>D18</b> ok · <b>D19</b> ok · <b>D19.2</b> ok · <b>D19.2</b> ok · <b>D20</b> ok · <b>D20.2</b> ok · <b>D21</b> ok · <b>D21.2</b> ok<!-- /wt -->

A staff member brings a messy export: quoted fields with commas, doubled quotes,
line breaks, `$85,000` salaries, `n/a` and unknown codes. awk and jq cannot handle it,
so the agent writes a script, runs it in the `run` sandbox (QuickJS in a throwaway
worker with no network), and keeps both the script and the output in /work. In the
recorded real run (t14, glm-5-3) it took eight requests, and the result matched
Python's `csv` module for every department.

<!-- wt:shot analyst-turn -->
<img src="walkthrough/images/analyst-turn.png" alt="The analyst turn: write build_report.js, run it, and a markdown table of median salary by department naming report.csv and the script." width="792"><br>
<sub><b>D19.2</b> ok · <b>D18</b> ok. A quoted CSV that defeats awk becomes a checked report.csv, and the script that made it stays in /work to rerun or hand on. <i>Scripted reenactment with a fake model.</i></sub>
<!-- /wt -->

While a script runs, the tray shows it with its `/task` file. Stop ends that one call,
and the model carries on.

<!-- wt:shot run-tray -->
<img src="walkthrough/images/run-tray.png" alt="The activity tray above the input: &quot;Running 1 · N requests this turn&quot;, a run row with its script, /task id, elapsed time and Stop." width="792"><br>
<sub><b>D18</b> ok · <b>D21.2</b> ok · <b>D19</b> ok · <b>D19.2</b> ok. An in-flight run shows in the tray with its /task file; Stop ends that one call and the model carries on.</sub>
<!-- /wt -->

Each task sees a declared view of the files. The trust panel lists every mount
table, one task per block with its mounts beneath, at the panel's default width.

<!-- wt:shot ns-trust -->
<img src="walkthrough/images/ns-trust.png" alt="The trust panel mount tables: what the agent sees, and the stopped run call with its own narrowed view." width="359"><br>
<sub><b>D20</b> ok · <b>D20.2</b> ok. Every task sees a declared view of the files; the trust panel lists each mount table.</sub>
<!-- /wt -->

## 5. Leaving the pouch, with permission

<!-- wt:status D10 D13 D14 I7 O6 --><b>D10</b> ok · <b>D13</b> ok · <b>D14</b> built, untested · <b>I7</b> built, untested · <b>O6</b> gap<!-- /wt -->

Web search, the sandbox VM and inboxes all go through one `bayleaf` shell command,
and every request asks first. The sheet shows the exact payload and who can see it,
and Deny has focus. Only web search has been exercised in the browser. Inboxes "new
since yesterday" (D14) and sealed uploads to the sandbox (O6) are gaps.

<!-- wt:shot egress-sheet -->
<img src="walkthrough/images/egress-sheet.png" alt="The approval sheet for a web search: the exact query, who can see it, and Deny (focused), Allow once and Allow for this session." width="568"><br>
<sub><b>D10</b> ok · <b>D13</b> ok. Anything that would leave the pouch asks first, showing the exact payload and who can see it; Deny has focus.</sub>
<!-- /wt -->

## 6. Subagents, and steering one that is working

<!-- wt:status D15 D16 D16a S1 S2 S3 S4 S5 --><b>D15</b> ok · <b>D16</b> ok · <b>D16a</b> ok · <b>S1</b> ok · <b>S2</b> ok · <b>S3</b> ok · <b>S4</b> ok · <b>S5</b> ok<!-- /wt -->

"Look into parking minimums while we keep going." The agent hands a self-contained
task to a background subagent. Its card sits where it was spawned, and the tray
lists it while it runs.

<!-- wt:shot subagents-tray -->
<img src="walkthrough/images/subagents-tray.png" alt="A subagent card for &quot;scout&quot; at the spawn point, and the tray above the input listing scout as running, with Stop." width="792"><br>
<sub><b>D15</b> ok · <b>D16</b> ok · <b>D21.2</b> ok. A background subagent: its card sits where it was spawned, and the tray lists it while it runs.</sub>
<!-- /wt -->

Running children nest under their session in the sidebar, with a live state.

<!-- wt:shot subagents-sidebar -->
<img src="walkthrough/images/subagents-sidebar.png" alt="The session sidebar with scout nested under the current session, marked working." width="263"><br>
<sub><b>S1</b> ok · <b>D9</b> ok. Running children nest under their session with a live state.</sub>
<!-- /wt -->

Open one to read its transcript as it happens. Its view uses the same composer, so a
message steers it: the subagent reads it at its next step, labeled "You, while it
worked".

<!-- wt:shot subagents-view -->
<img src="walkthrough/images/subagents-view.png" alt="The subagent view: breadcrumbs from the session title to scout, state, task, /task id and mounts; below, the user steering message labeled &quot;You, while it worked&quot;." width="700"><br>
<sub><b>S2</b> ok · <b>S3</b> ok. Open a subagent to read its live transcript and steer it; the message reaches its next step.</sub>
<!-- /wt -->

You can tell at a glance that you are inside: the column is framed in the subagent's color
and the breadcrumbs say where you are and how to get back.

<!-- wt:shot subagents-frame -->
<img src="walkthrough/images/subagents-frame.png" alt="The whole chat column inside scout: an inset ring and the composer border in scout's hue, breadcrumbs &quot;session title > scout&quot; at the top." width="700"><br>
<sub><b>S2</b> ok. Inside a subagent the column wears its color, composer included, and the breadcrumbs (or Esc, or Back) pop out.</sub>
<!-- /wt -->

Back in the parent, the finished card shows a compact transcript with the steering
marked. The report tells the parent model that you steered. One gap remains: a steer
sent in the instant the run ends would start a new turn (S3).

<!-- wt:shot subagents-review -->
<img src="walkthrough/images/subagents-review.png" alt="The finished scout card expanded: a compact transcript, one line per tool call, the steering message marked, the final answer set apart." width="676"><br>
<sub><b>S4</b> ok · <b>S5</b> ok · <b>D16</b> ok. Back in the parent, the card shows the compact transcript and counts the steering; the report tells the parent model you steered.</sub>
<!-- /wt -->

## 7. Agent graphs: a review panel

<!-- wt:status G1 G2 G3 G4 G5 G6 G7 G8 G9 G10 G11 G12 Caps --><b>G1</b> ok · <b>G2</b> ok · <b>G3</b> ok · <b>G4</b> ok · <b>G5</b> ok · <b>G6</b> ok · <b>G7</b> ok · <b>G8</b> ok · <b>G9</b> ok · <b>G10</b> ok · <b>G11</b> ok · <b>G12</b> ok · <b>Caps</b> ok<!-- /wt -->

With the draft open, `$pan` offers the bundled panel skill. It is one-shot:
four judges in one round, each a single request with the draft attached and no tools,
then a one-shot chair that merges their findings (about 9 requests in all, main's four included). Each agent wears its own color in the tray, the sidebar and its card.

<!-- wt:shot graph-skill -->
<img src="walkthrough/images/graph-skill.png" alt="With essay.md open, &quot;$pan&quot; in the composer offers the bundled panel skill." width="596"><br>
<sub><b>G1</b> ok · <b>D22</b> ok. $ completes skills: "Use the panel skill." starts a review panel on the open draft. <i>Scripted reenactment with a fake model.</i></sub>
<!-- /wt -->

<!-- wt:shot panel-oneshot -->
<img src="walkthrough/images/panel-oneshot.png" alt="The activity tray while the panel runs: four one-shot judges (argument, evidence, clarity, audience), each in its own color, and the requests spent this turn." width="596"><br>
<sub><b>G1</b> ok · <b>D21</b> ok · <b>D21.2</b> ok. The skill runs four one-shot judges in one round (one request each, no tools), then a one-shot chair; the tray counts the requests as they go. <i>Scripted reenactment with a fake model.</i></sub>
<!-- /wt -->

<!-- wt:shot panel-joined -->
<img src="walkthrough/images/panel-joined.png" alt="The one-shot chair's card (finished, one request) edged in its own color, then main's reply with the panel's numbered suggestions." width="596"><br>
<sub><b>G1</b> ok · <b>G7</b> ok. Each one-shot keeps a compact card in its color; main shows the chair's merged suggestions and asks which to apply. <i>Scripted reenactment with a fake model.</i></sub>
<!-- /wt -->

The agent graph below is the general mechanism the skill used to drive, now asked for by
hand: a scripted reenactment of the one real Sealed run (glm-5-3, 24 requests, 65 s).
Main spawns a chair with only the draft mounted read-only, then four judges in one
round. All five nest under the session.

<!-- wt:shot graph-sidebar -->
<img src="walkthrough/images/graph-sidebar.png" alt="The sidebar with five subagents nested under the session: chair and four judges (argument, evidence, clarity, audience) with states and message counts." width="263"><br>
<sub><b>G2</b> ok · <b>G3</b> ok · <b>G6</b> ok. Main spawns a chair, then four judges in one round; all five nest under the session with live states. <i>Scripted reenactment with a fake model.</i></sub>
<!-- /wt -->

The chair's header counts messages per edge. The judges report to the chair by id,
the two who disagree argue it out directly, and the chair sends one review. In the
real run the chair never used `list` and found no disagreement, so the peer exchange
shown here (G5) has only been exercised by the fake.

<!-- wt:shot graph-chair -->
<img src="walkthrough/images/graph-chair.png" alt="The chair subagent view: per-edge message counts in the header and incoming messages labeled by sender, from main and from each judge." width="608"><br>
<sub><b>G4</b> ok · <b>G5</b> ok · <b>G9</b> ok. The chair hears from each judge by id, cross-examines the two who disagree, and sends one review to main. <i>Scripted reenactment with a fake model.</i></sub>
<!-- /wt -->

Main sees only the chair's review. No judge text reaches it. Main then offers
numbered suggestions to apply. There is no graph visualization (by decision), and
main itself cannot be joined.

<!-- wt:shot graph-review -->
<img src="walkthrough/images/graph-review.png" alt="Main reply with three numbered suggestions from the panel and an invitation to say which to apply." width="596"><br>
<sub><b>G7</b> ok · <b>G8</b> ok. Main receives only the chair review (no judge text reaches it) and offers numbered suggestions to apply. <i>Scripted reenactment with a fake model.</i></sub>
<!-- /wt -->

## 8. Sending while Pouch works

<!-- wt:status D24 D25 D26 D27 D28 D29 D30 --><b>D24</b> ok · <b>D25</b> ok · <b>D26</b> ok · <b>D27</b> ok · <b>D28</b> ok · <b>D29</b> ok · <b>D30</b> ok<!-- /wt -->

While a turn runs, Enter steers: the message is read after the current step.
Alt+Enter queues it for after the turn. The split button offers both, plus Stop and
send. In Firefox this is unverified.

<!-- wt:shot sendmode-menu -->
<img src="walkthrough/images/sendmode-menu.png" alt="While Pouch works: the round Stop button, a split Steer button and its menu: Steer now, Follow-up after this turn, Stop and send." width="792"><br>
<sub><b>D26</b> ok · <b>D25</b> ok. While Pouch works, Enter steers (read after the current step), Alt+Enter sends a follow-up for after the turn; the menu offers both and Stop and send.</sub>
<!-- /wt -->

Pending input waits in the tray, where you can cancel it, edit it or promote it.

<!-- wt:shot sendmode-tray -->
<img src="walkthrough/images/sendmode-tray.png" alt="The tray with two pending inputs: &quot;Steering, after current step&quot; with Cancel, and &quot;Follow-up, after this turn&quot; with Edit, Steer now and Cancel." width="792"><br>
<sub><b>D27</b> ok · <b>D21.2</b> ok. Pending input waits in the tray, where it can be cancelled, edited or promoted.</sub>
<!-- /wt -->

Stop never sends. Unread steering and the queued message become one paused item.

<!-- wt:shot sendmode-paused -->
<img src="walkthrough/images/sendmode-paused.png" alt="After Stop: one tray row &quot;Paused after Stop&quot; holding both messages, with Send and Cancel." width="792"><br>
<sub><b>D29</b> ok. Stop never sends: unread steering and the follow-up become one paused item.</sub>
<!-- /wt -->

## 9. Watching files: Desk and Analyst

<!-- wt:status G13 G14 G15 G16 G17 Mechanics --><b>G13</b> ok · <b>G14</b> ok · <b>G14.2</b> ok · <b>G15</b> ok · <b>G16</b> ok · <b>G17</b> ok · <b>Mechanics</b> ok<!-- /wt -->

A scripted reenactment. "I will revise it myself first." Main watches the file for
your changes, says so in one line, and the tray shows the watch.

<!-- wt:shot watch-tray -->
<img src="walkthrough/images/watch-tray.png" alt="Main says in one line that it is watching essay.md; the tray shows &quot;Watching essay.md: offer to re-run the panel&quot;, changes by you, with Stop watching." width="792"><br>
<sub><b>G13</b> ok. Asked to wait for your revision, main watches the file and says so in one line; the tray shows the watch. <i>Scripted reenactment with a fake model.</i></sub>
<!-- /wt -->

Your save wakes main with a one-line event and your note, never the file's text.

<!-- wt:shot watch-woken -->
<img src="walkthrough/images/watch-woken.png" alt="A turn labeled &quot;Woken by watch w1: offer to re-run the panel&quot; after the user saved essay.md, and main offering to re-run the panel." width="596"><br>
<sub><b>G14</b> ok · <b>G14.2</b> ok. Your save wakes main with a one-line event (no file text) and your note; it offers the next step. <i>Scripted reenactment with a fake model.</i></sub>
<!-- /wt -->

"They are not here yet": main waits for files instead of polling. In the real run
(glm-5-3) it chose a persistent watch rather than `once`, which sidestepped an open
issue: a `once` watch announces only the first of several dropped files. Mounted
folders edited on disk are not noticed until a reload.

<!-- wt:shot watch-waiting -->
<img src="walkthrough/images/watch-waiting.png" alt="The tray shows &quot;Waiting for files in data: clean your CSV exports&quot; with Cancel." width="596"><br>
<sub><b>G16</b> ok. Files not here yet: main waits for them instead of polling, and the tray says what it is waiting for. <i>Scripted reenactment with a fake model.</i></sub>
<!-- /wt -->

### The terminal: doing what agents do

Ctrl+` (or the Terminal icon) opens a plain shell over the same namespace the main agent
sees. Writes count as yours for watches, each command is a /task entry, and Ctrl+C
writes `kill` to that entry's ctl file rather than calling into the page. Only `bayleaf`
leaves the page, and it asks every time.

<!-- wt:shot terminal-panel -->
<img src="walkthrough/images/terminal-panel.png" alt="The Terminal panel: commands typed by the user over /work (a folder listing, a file written and read back), a /task listing showing each command as a terminal task, and a sleep stopped with Ctrl+C, &quot;killed through /task/<id>/ctl&quot;, exit 130." width="443"><br>
<sub><b>TM1</b> ok · <b>TM2</b> ok · <b>TM3</b> ok · <b>TM4</b> ok. The terminal is the agents' shell for humans: the same files and commands, each command a /task entry; Ctrl+C writes kill to its ctl file.</sub>
<!-- /wt -->

### Reports: what the agent made, seen safely

An agent can write a self-contained HTML report and link it. The link opens it in Preview,
in a sandboxed viewer that has no network and no way into Pouch; scripts stay off unless
you turn on Interactive (README "HTML reports").

<!-- wt:shot report-static -->
<img src="walkthrough/images/report-static.png" alt="The editor showing /work/tides.html in Preview: a &quot;Raw | Preview&quot; switch in the header, a note &quot;Static: no scripts run, and nothing in this report can reach the network.&quot; beside a &quot;Static | Interactive&quot; switch, and the report itself: a heading, four bars of tide heights, a collapsed Method section and the line &quot;Sorting needs scripts.&quot;" width="663"><br>
<sub><b>HR1</b> ok · <b>HR4</b> ok. A report the agent wrote opens from its link in Preview, Static: rendered in a sandboxed viewer with no network, no script running.</sub>
<!-- /wt -->

<!-- wt:shot report-interactive -->
<img src="walkthrough/images/report-interactive.png" alt="The same report in Interactive mode: the note now reads that scripts run, cannot read Pouch or files, web requests are blocked, but a script can still reach the network over WebRTC, so only for reports you trust; the report's last line reads &quot;Scripts ran: sorted by height.&quot;" width="663"><br>
<sub><b>HR2</b> ok. Interactive runs the report's scripts and says plainly what stays open (WebRTC); it is never remembered.</sub>
<!-- /wt -->

## 10. Offline, install, and Transformers.js: Commuter

<!-- wt:status F1 F2 F3 F4 F5 --><b>F1</b> ok · <b>F2</b> ok · <b>F3</b> ok · <b>F4</b> built · <b>F5</b> ok in Chromium, gap elsewhere<!-- /wt -->

When the network drops, files, the editor, archives and `run` keep working. The
shield turns grey, and the status line says plainly that the model is unreachable.
Your draft stays.

<!-- wt:shot offline-composer -->
<img src="walkthrough/images/offline-composer.png" alt="The composer while offline: a grey shield, Send refused, and the status line &quot;Offline: the model is unreachable&quot;." width="792"><br>
<sub><b>F1</b> ok. When the network drops, files, editor and run keep working; the composer says plainly that the model is unreachable.</sub>
<!-- /wt -->

Transformers.js runs a small model in this browser and sends nothing. Here the WebGPU
model is replaced by a scripted stand-in, `walkthrough/fake-local.js`, so this is a
reenactment. The real provider still parses its tool calls and runs the tools.
Switching providers is always explicit. The offline copy and installing (F3, F5) need a
served service worker and are not illustrated yet.

<!-- wt:shot local-turn -->
<img src="walkthrough/images/local-turn.png" alt="A turn on Transformers.js: the picker reads &quot;LFM3 1.7B (in this browser)&quot; under Transformers.js, a Read tool pill and a short answer." width="792"><br>
<sub><b>F4</b> built. Transformers.js answers and runs tools in this browser with nothing sent; switching providers is always explicit. <i>Scripted reenactment with a fake model.</i></sub>
<!-- /wt -->

A model server on your own computer (oMLX, Ollama, LM Studio) is the third provider, under the machine's trust root:

<!-- wt:shot localhost-settings -->
<img src="walkthrough/images/localhost-settings.png" alt="Settings, Providers, Localhost: the address http://127.0.0.1:12348/v1, a masked key field, Transport Detect, and Test connection results: address, server answered, CORS allowed, no key needed, two models, OpenAI Responses detected." width="331"><br>
<sub><b>LH1</b> ok · <b>LH3</b> ok. Localhost connects Pouch to a model server on this computer; Test connection checks reachability, CORS, the key, the models and the transport without generating anything. <i>Scripted reenactment with a fake model.</i></sub>
<!-- /wt -->

<!-- wt:shot localhost-turn -->
<img src="walkthrough/images/localhost-turn.png" alt="A turn on Localhost: the picker shows Qwen3.8-27B-oQ4e-mtp (your machine) with a laptop icon, a read tool pill and a short answer." width="792"><br>
<sub><b>LH4</b> ok · <b>LH5</b> ok. A Localhost turn runs on your own server: no allowance, no BayLeaf request, and it keeps working with Wi-Fi off. <i>Scripted reenactment with a fake model.</i></sub>
<!-- /wt -->

## 11. On a phone

<!-- wt:status D17 D20.2 D21.2 A8 R6 --><b>D17</b> ok · <b>D20.2</b> ok · <b>D21.2</b> ok · <b>A8</b> ok · <b>R6</b> built, untested<!-- /wt -->

The same composer fits a 390px-wide screen with 44px targets. There has been no
real-phone session yet (R6).

<!-- wt:shot phone-composer -->
<img src="walkthrough/images/phone-composer.png" alt="At 390px wide: a subagent card and the composer with the tray, the input, 44px Attach and Send targets and the model picker." width="390"><br>
<sub><b>D17</b> ok · <b>D20.2</b> ok · <b>D21.2</b> ok. On a phone the same composer fits 390px with 44px targets.</sub>
<!-- /wt -->

<!-- wt:shot phone-composer-dark -->
<img src="walkthrough/images/phone-composer-dark.png" alt="The same phone view in the dark theme." width="390"><br>
<sub><b>A8</b> ok · <b>D17</b> ok. Light, Dark or System appearance, from Settings.</sub>
<!-- /wt -->

## 12. Leaving

<!-- wt:status L1 L3 L4 O1 O2 O3 O4 --><b>L1</b> ok · <b>L3</b> ok · <b>L4</b> built, untested · <b>O1</b> ok · <b>O2</b> ok · <b>O3</b> ok · <b>O4</b> ok<!-- /wt -->

Erase all removes everything this site stored in the browser, and the reloaded page
says so.

<!-- wt:shot leave-erased -->
<img src="walkthrough/images/leave-erased.png" alt="After Erase all and a reload: a notice that everything this site stored was removed and empty databases are recreated at start." width="792"><br>
<sub><b>L1</b> ok. Erase all removes every trace this origin stored, and the reloaded page says so.</sub>
<!-- /wt -->

## Coverage

<!-- wt:coverage -->
73 of 194 stories in [JOURNEYS.md](JOURNEYS.md) are illustrated. JOURNEYS.md reuses I10, D20, D21, G14, D19 for different stories; a second use is written with .2 here (I10.2).

**Not yet illustrated**

- 1. Arrive: A3 (ok), A4 (ok)
- 3. Bring files in: I1 (ok), I2 (ok), I3 (untested), I4 (ok), I5 (ok), I7 (untested), I9 (ok), I10 (ok), I10.2 (ok)
- 4. Direct the agent: D4 (ok), D5 (untested), D6 (untested), D7 (ok), D8b (ok), D8c (ok), D9a (ok), D24 (ok), D28 (ok), D30 (ok), D14 (untested), D16a (ok)
- Agent graphs: G10 (ok), G11 (ok), G12 (ok), Caps (ok)
- Watching files: G15 (ok), G17 (ok), Mechanics (ok)
- 5. Review: R2 (dropped by decision), R3 (dropped by decision), R5 (dropped by decision), R6 (untested), R8 (ok)
- 6. Take files out: O1 (ok), O2 (ok), O3 (ok), O4 (ok), O5 (untested), O6 (gap)
- 7. Leave: L2 (ok), L4 (untested)
- 8. Work offline: F2 (ok), F3 (ok), F5 (ok in Chromium, gap elsewhere)
- 9. Localhost provider (slice, Desk persona with a model server, e.g. oMLX): LH2 (ok), LH6 (ok), LH7 (ok), LH8 (ok), LH9 (ok), LH10 (ok), LH11 (gap), LH12 (ok)
- 10. Terminal (Desk and Lab personas): TM5 (ok), TM6 (ok), TM7 (ok), TM8 (ok), TM9 (ok), TM10 (ok), TM11 (ok), TM12 (ok), TM13 (ok), TM14 (ok)
- 11. Control plane (Desk and Lab personas, and agents): CP1 (ok), CP2 (ok), CP3 (ok), CP4 (ok), CP5 (ok), CP6 (ok), CP7 (ok), CP8 (ok)
- 12. HTML reports and previews (Desk and Lab personas, and agents): HR3 (ok), HR5 (ok), HR6 (ok), HR7 (ok), HR8 (ok), HR9 (gap)
- 13. PDFs (pdf.js add-on, 2026-11-01; Lab, Desk, Analyst, Auditor and Commuter personas, and agents): PD1 (untested), PD2 (untested), PD3 (gap), PD4 (untested), PD5 (ok), PD6 (ok), AG3 (ok, AG4 ok)
- 14. Audio and video (libav.js add-on, 2026-11-01; Lab, Desk, Analyst and Phone personas, and agents): AV1 (ok), AV2 (ok), AV3 (partial), AV4 (gap), AV5 (ok), AV6 (partial), AG1 (ok), AG6 (ok), AG7 (untested), AG9 (untested)
- 15. Add-ons (2026-11-01; every persona, and agents): AO1 (ok), AO2 (ok), AO3 (ok), AO4 (ok), AO5 (ok)
- 16. Data analysis with DuckDB (DuckDB-Wasm runtime, 2026-11-02; Analyst and Desk personas, and agents): DB1 (ok), DB2 (ok), DB3 (ok), DB4 (ok), DB5 (ok), DB6 (ok)
- 17. Transcription with Parakeet (parakeet.js add-on, 2026-11-02; Interviewer and Desk personas, and agents): TR1 (ok), TR2 (ok), TR3 (ok), TR4 (ok), TR5 (ok), TR6 (ok), TR7 (gap)
- 18. UI blocks in replies (openui-lang, 2026-11-02; Analyst, Phone and Auditor personas, and agents): UI1 (ok), UI2 (ok), UI3 (ok), UI4 (ok), UI5 (untested), UI6 (ok), UI7 (ok), UI8 (ok)
<!-- /wt -->
