---
source-skill: bayleaf-ops-router
description: Update and republish the captioned OpenChamber walkthrough video on api.bayleaf.dev/openchamber.
status: tested once end to end (first full cut); the wording-only and captions-only paths are untested
last-reviewed: 2026-12-04
---

# OpenChamber walkthrough video

The two-minute video on https://api.bayleaf.dev/openchamber shows a Mac user
adding the BayLeaf extension to OpenChamber, signing in with the request-code
flow, and finding the BayLeaf panel. Its recipe is
`api/media/openchamber-walkthrough/` (read its `README.md` first; it lists the
tools, settings and commands this playbook refers to). The rendered files live
in R2 bucket `bayleaf-docs-media` under one content-hashed stem, named by
`OPENCHAMBER_VIDEO` in `api/src/constants.ts`; see `api/AGENTS.md` and the
comment on the `/media` route in `api/src/routes/openchamber.tsx`.

Load `cua-router` (Lume guests) and, for voice questions, `tour-video-technique`.

## When to update

- `manifest.json`'s `filmed` block is stale: a new OpenChamber release changes
  any screen shown, a new extension version changes its dialogs or panel, or
  the API's recommended model (shown in the composer) changes.
- Guide wording changed: `OPENCHAMBER.md` or the launcher's steps now say
  something the narration contradicts.
- A caption error is reported.

Pick the narrowest path. When in doubt, compare the current UI against the
take's screenshots in `$WALKTHROUGH_WORK/takes/<take>/shots/` before filming.

## Path A: wording only (no new filming)

1. Edit the beat's `say` in `narration.json`. Keep `act_on` words spoken.
   Write TTS-safe text: no parentheses, no emdashes, avoid "open OpenChamber".
2. `./build.sh "$WALKTHROUGH_WORK/takes/<take>"`. Only changed sections are
   re-voiced (about 25 s per seed tried; up to 30 seeds per section). A section
   where no seed passes the ASR check fails loudly: reword it.
3. Review (below), then `./publish.sh "$WALKTHROUGH_WORK/takes/<take>"`.

This needs the original take and its host stills in `$WALKTHROUGH_WORK`. If
they are gone, use path B.

## Path B: the screen changed (fresh Lume guest)

1. Create, run, tunnel and `prep` a guest as in the recipe README. Run `lume run`
   and the ssh tunnel as background commands of your shell tool. Cua's own
   sandbox creation does not reach a usable guest here; use Lume directly.
2. Rehearse unfamiliar screens by hand with `gx.py shot` (OCR with centres)
   and `gx.py click`, then update `steps.json`. Targets are OCR text, not
   pixels; give a `region` when text repeats, `anchor: left` for a glyph at a
   line's start (the back arrow).
3. Record in the background with `record.py`. Clicks over a window that is not
   in front need `delivery_mode: foreground` (already set); without it the
   driver refuses silently.
4. **Approval in the host's browser.** When `<take>/claim.json` appears, open
   its URL in OpenChamber's browser panel, which carries the operator's BayLeaf
   session. Confirm the page's request code equals `claim.json`'s code before
   anything else; approve only codes this guest started. Then: `browser.resize`
   to desktop (1440x900), `browser.wait` for "Approve a sign-in request",
   `browser.capture` (retry until it returns a path), click `button.approve`,
   `browser.wait` for "Approved", capture again, `browser.close`. Captures land
   in the session project's ignored `.openchamber/screenshots/`: move them at
   once to `<take>/host/claim-before.jpg` and `claim-after.jpg`, outside git.
5. When the recorder finishes, `vm.py destroy` straight away: the guest holds
   the approved BayLeaf key. A failed take also gets a fresh guest; resetting a
   signed-in guest by hand is slower and leaves the key around.
6. Fix framing in `narration.json` (`zoom`, `focus`) from a contact sheet of the
   render, then `build.sh` and `publish.sh`. Update `manifest.json`'s `filmed`
   block and `poster_at_s` by hand first.

## Path C: captions only

There is no caption-only edit: the VTT is generated from the narration's words
and the voice's word timings. A wrong word is a narration fix (path A). A cue
that feels early or late usually means the speech is; `pause` and `lead_in`
move the speech and the picture together, not the captions alone. Rebuild; the
voice cache is reused when only timing changed.

## Review: by ear and by eye [HUMAN GATE for the voice]

- The voice is designed from a written description, not cloned. Sections are
  voiced separately, so the voice drifts a little between them; that is
  accepted. `tts.py` keeps, per section, the seed closest to
  `voice-reference.flac` (similarities in `manifest.json`); a new section much
  below the others (under about 0.85) needs a listen before publishing. Never
  switch to cloning without the operator's say.
- Watch the whole render. `render.py` refuses to render a scene whose
  redaction anchors it cannot find, and `publish.sh` OCR-scans the poster and
  one frame per second for an email or IPv4 address, but also look for the ISP
  name and anything else personal by eye.
- Request codes are shown unmasked on purpose (operator decision): each one is
  single-use, consumed by the approval, and expires within 10 minutes, long
  before publication. Never film a code that is still pending. Check that each click lands on its spoken word, that no Safari
  flash appears around Connect (its reaction is cut to 0.05 s on purpose), and
  that captions match speech.
- Watch it play with captions on in OpenChamber's browser panel after deploy.

## Publish and roll back

`publish.sh` first checks `out/build.json` (the render came from this take and
the current `narration.json`, untouched since), then runs the privacy scan,
uploads under a new content-hashed key and reads each object back, writes
`manifest.json` (with `previous_r2_key`), the VTT copy and `OPENCHAMBER_VIDEO`,
runs tsc and test:docs, and deploys (`--no-deploy` stops before). It never
deletes.

After the new video plays live, delete the three objects of
`manifest.json`'s `previous_r2_key` (never the current `r2_key`):
`npx wrangler r2 object delete bayleaf-docs-media/<stem>.<mp4|vtt|jpg> --remote`
from `api/`. Prove deletion against R2 itself: `wrangler r2 object get` of each
must fail. A 404 from the live route proves nothing, since the Worker stops
serving the old stem as soon as the new one is deployed. To roll back before
deletion, restore `OPENCHAMBER_VIDEO` and `manifest.json` from the previous
commit and deploy. After deletion, rolling back means re-publishing the old
render.

## Cleanup and recording

- Delete every guest; `lume ls` should list only the base image. Stop the
  tunnel and `lume run`. Close the browser-panel tabs you opened.
- Keep raw takes, host stills, audio and renders in `$WALKTHROUGH_WORK`, never
  in git. Keep the take and its stills until the next take supersedes them
  (path A needs them); delete older ones.
- Commit the recipe changes and the API change together:
  `update: re-render the OpenChamber walkthrough (<what changed>)`.
- Add a dated line to `evidence/openchamber-walkthrough-video.md`.
