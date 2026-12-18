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
- **Footprint, enforced in code.** `guards.mjs` holds the rules as pure
  functions; `boundary.mjs` applies them to every request a page sends to the
  service, matched on origin and normalized path (so a query string, trailing
  slash or other spelling changes nothing), with service workers blocked.
  Other routes that could run a model are refused, except `/api/v1/tasks/`
  (background titles and tags), which passes unchecked. A
  request outside the footprint is aborted and never reaches Chat:
  - *Identity.* Sign-in is refused unless both the bootstrap file and the
    signed-in account are `probe@bayleaf.dev`, role `user`. The session token
    lives in memory and in the headless browser's localStorage for that origin.
  - *Empty start.* Nothing is created, changed or cleaned unless the account
    is first seen with no chats and no folders.
  - *Chats.* Every chat is tagged before its creation request is sent
    (`bayleaf-vpat-v1:...`). Writes to the chat API pass only for chats this
    run created. Never more than three at once.
  - *Folders.* One folder per run, under a name unique to the run. Writes pass
    only for that folder's id, and its deletion only if it has no subfolder
    and every chat in it, read back, carries this account and the exact
    marker this run issued.
  - *Models and toolkits.* Each scene declares what it may send. A completion
    with any other model or toolkit is refused, and Code Sandbox (`lathe`)
    always is.
  - *Keyboard actions* that delete or move reach their target by the chat's or
    folder's own DOM id, check the dialog they opened, and stop on any surprise.
- **Cleanup.** After every scene: wait for creations in flight, recover any
  chat whose creation reply was lost (by exact marker, with one bounded grace
  period for a late save), delete this run's chats one by one with owner and
  marker checked and absence confirmed, then its folder, then classify
  whatever remains. A creation whose outcome is still unknown keeps its place
  in the three-chat bound and makes the sweep unclean. A
  production probe chat in flight is left alone and reported. Anything else
  left over, or any step that could not be completed, halts the run: later
  scenes are skipped and the exit status is nonzero. Browser contexts are
  closed after every scene; one that will not close halts the run and is kept
  for the final cleanup. The browser closes even if cleanup throws.
- **Testing the guards.** `npm test` runs `guards.test.mjs` (the rules) and
  `boundary.test.mjs` (the routing and cleanup that apply them, driven through
  a real headless browser against `fake-chat.mjs`, an in-memory stand-in on
  loopback). The destructive negative tests live only there. **No such test
  may hold a production credential or a route to production**: never aim a
  forbidden request at the live service to see the guard catch it.
- **Shared account:** the production browser probe uses this account and
  aborts its own cleanup above five chats. Do not run two copies together.
- **Not invoked:** Code Sandbox tools (only its toggle), CILogon beyond the
  first redirect, anything in Settings or admin.

The `accessibilityMode` scene turns Open WebUI's per-user Accessibility Mode
on for the synthetic account, repeats the checks that setting is known to
change, and puts the settings back as they were, believing the restore only
after reading it back. It refuses to run if the settings cannot be read, or if
the setting has never been set on the account (the settings API keeps a key
once written, so absence could not be restored). It creates no chat.

### Reproducing on stock Open WebUI (`stock/`)

Before reporting anything upstream, show that it happens without BayLeaf:

```sh
stock/run.sh v0.14.1     # latest release tag
stock/run.sh dev         # upstream requires both
```

`run.sh` starts a disposable container (no volume, published on
`127.0.0.1:3101` only, under a name unique to the run, with an administrator
password invented for the run) pointed at
`mock_llm.py`, a scripted OpenAI-compatible endpoint that streams fixed text,
a long answer, or two tool calls, then runs `repro.mjs` twice: with default
settings and with Accessibility Mode on. Results go to
`out/stock-<tag>[-accessibility-mode]/repro.json`. No BayLeaf credential,
account or inference is involved. `repro.mjs` refuses any origin that is not
loopback, gives its token only to that origin, and exits nonzero if a check
could not be carried out. Only the container it started is removed. Needs
Docker Desktop (the container reaches the loopback-only mock through
`host.docker.internal`).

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
