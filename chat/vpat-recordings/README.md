# BayLeaf Chat VPAT Recordings

Two operator-run harnesses that gather accessibility evidence from production
Chat with a synthetic account. Neither involves a screen reader, and neither
can stand in for one.

| Harness | Browser | Produces | Use it for |
|---|---|---|---|
| `pass.mjs` (with `lib.mjs`) | local headless Chromium (Playwright) | per-scene JSON manifests, screenshots, real video | a dated pass: axe-core, keyboard traversal, accessibility tree, live-region log, reflow, reduced motion |
| `record.mjs` | Cloudflare Browser Run | one MP4 rendered from an rrweb replay, one manifest | a publishable recording of a single keyboard flow from a neutral network location |

## The local pass (`pass.mjs`)

```sh
npm ci
npm run check
BAYLEAF_PROBE_BOOTSTRAP=/path/to/bayleaf/chat/probe/bootstrap.secrets.json npm run pass
BAYLEAF_PROBE_BOOTSTRAP=... node pass.mjs conversation toolkits   # chosen scenes
```

Scenes: `signin`, `landing`, `conversation`, `picker`, `toolkits`,
`keyboardFlow`, `help`, `folders`, `temporary`, `reflow`, `motion`,
`accessibilityMode`. A full run
takes about six minutes and sends about a dozen short prompts.

- **Manifests** go to `../../politics/vpat-chat-videos/<date>/<scene>.json`
  and are meant to be committed: small, synthetic content only.
- **Screenshots and videos** go to `out/<date>/`, which git ignores, named by
  the WCAG criterion they illustrate. Publishing any of them is a separate
  decision.
- **Identity:** the dedicated non-admin probe account only. The session token
  lives in memory and in the headless browser's localStorage, nowhere else.
- **Cleanup contract:** the run refuses to start unless the account has no
  chats; every chat is tagged at creation (`bayleaf-vpat-v1:...`) and deleted
  by exact id after its scene, owner and tag checked first, absence confirmed.
  Folders it creates are named `bayleaf-vpat-*` and removed the same way. A
  nonzero exit means a scene failed or something was left behind: read the
  `final_cleanup` line.
- **Shared account:** the production browser probe uses this account and
  aborts its own cleanup above five chats. Keep any new scene to three chats
  at once, and do not run two copies together.
- **Not invoked:** Code Sandbox tools (only its toggle), CILogon beyond the
  first redirect, anything in Settings or admin.

The `accessibilityMode` scene turns Open WebUI's per-user Accessibility Mode
on for the synthetic account, repeats the checks that setting is known to
change, and turns it back off. It creates no chat.

### Reproducing on stock Open WebUI (`stock/`)

Before reporting anything upstream, show that it happens without BayLeaf:

```sh
stock/run.sh v0.14.1     # latest release tag
stock/run.sh dev         # upstream requires both
```

`run.sh` starts a disposable container (no volume, port 3101) pointed at
`mock_llm.py`, a scripted OpenAI-compatible endpoint that streams fixed text,
a long answer, or two tool calls, then runs `repro.mjs` twice: with default
settings and with Accessibility Mode on. Results go to
`out/stock-<tag>[-accessibility-mode]/repro.json`. No BayLeaf credential,
account or inference is involved. Needs Docker.

`lib.mjs` holds the instruments. They measure and never judge: conformance
levels are assigned by a person in `../../politics/VPAT-chat.md`. The
accessibility tree and the live-region log are proxies for what assistive
technology receives, not for what it speaks. The instruments must not disturb
the page: see the note on `innerText` in `lib.mjs`.

## The recorded flow (`record.mjs`)

This harness captures a synthetic keyboard-only BayLeaf Chat flow
with Cloudflare Browser Run session recording, retrieves its rrweb event archive,
and renders an MP4 with `rrweb-player`, Playwright video capture, and `ffmpeg`.

Cloudflare recordings are DOM-event archives, not videos. They are retained by
Cloudflare for 30 days. The harness holds the retrieved archive only in memory
long enough to render the MP4; it does not write or retain the full DOM archive.

The first proof-of-concept flow:

- signs in as the dedicated non-admin `probe@bayleaf.dev` account;
- refuses to run unless that account has no saved chats;
- opens Basic and reaches the composer using `Shift+Tab` only;
- types and submits a bounded synthetic prompt with the keyboard;
- waits for the completed answer, then composes and submits a follow-up;
- reaches Chat actions, Delete, and the confirmation dialog by keyboard;
- deletes the exact marked chat through the UI and independently verifies its
  absence through the API;
- retains API deletion as a recovery path if the UI flow fails.

It does not exercise CILogon or a screen reader. A headless Browser Run session
cannot substitute for a human VoiceOver, NVDA, or JAWS pass. It can provide
inspectable evidence for keyboard traversal, focus visibility, rendering, and
reflow scenarios.

### Run

Prerequisites:

- `../probe/bootstrap.secrets.json` contains the dedicated account bootstrap
  credentials and remains ignored with mode 0600. From an isolated worktree,
  set `BAYLEAF_PROBE_BOOTSTRAP` to the primary checkout's ignored copy.
- Wrangler is logged into the BayLeaf Cloudflare account with Browser Run edit
  permission. The harness obtains the short-lived OAuth token through
  `wrangler auth token`; it neither prints nor stores it.
- `ffmpeg` is installed.

```sh
npm ci
npm run check
npm run record
```

For example, from an isolated worktree:

```sh
BAYLEAF_PROBE_BOOTSTRAP=/path/to/bayleaf/chat/probe/bootstrap.secrets.json npm run record
```

Artifacts are written to `../../politics/vpat-chat-videos/`. Existing artifacts
are never overwritten. Inspect the MP4 and manifest before treating the run as
accessibility evidence. In particular, a recording demonstrates what happened
in one browser session; it does not by itself establish WCAG conformance.

The reusable workflow, evidence boundaries, inspection gates, and failure modes
are maintained in the BayLeaf operations
[accessibility-evidence playbook](../../.agents/skills/bayleaf-ops-router/playbooks/accessibility-evidence.md).
