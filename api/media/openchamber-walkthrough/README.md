# OpenChamber walkthrough video: recipe

The two-minute captioned video on https://api.bayleaf.dev/openchamber (issue
#192): adding the BayLeaf extension to OpenChamber on a Mac, signing in with the
request-code flow, and meeting the BayLeaf panel. This directory is everything
needed to film, voice, render and publish it again. The rendered files live in
R2 (`bayleaf-docs-media`), not in git; `manifest.json` names them by hash.

When and how to update it is an operations playbook:
`.agents/skills/bayleaf-ops-router/playbooks/openchamber-walkthrough-video.md`.

## What is here

| File | Role |
|---|---|
| `steps.json` | What the guest does, in order: click, hover, scroll, type, wait for text, controller-only shell commands, and `claim` (reads the sign-in request code into `claim.json`). Targets are found on screen by OCR text. |
| `record.py` | Drives a Lume macOS guest through `cua spacesd`, films it with `screenrec` (no pointer), moves the real pointer so hovers are genuine, logs every action with timestamps. |
| `screenrec.swift`, `setres.swift` | Guest-side: a ScreenCaptureKit recorder that leaves the pointer out; a display-mode switcher (1280x720 points at 2x). |
| `ocr.swift` | Host-side Apple Vision OCR, used to find click targets and scene targets. |
| `vm.py` | create / ip / prep / reset / destroy the guest. `prep` stages it: display mode, OpenChamber from its checksum-verified DMG, Safari on the launcher page. |
| `gx.py` | Hand tools for authoring steps: screenshot with OCR, click, move, any driver tool, guest shell. |
| `narration.json` | The edit's single source of truth: beats (spoken line, the word each action lands on, camera, pause, cut-ins), the browser scenes and their redactions, the voice. |
| `tts.py` | Voices each section as one continuous take from a written voice description (no reference audio given to the model, no cloning). Per section it tries seeds, rejects takes whose words local ASR does not hear exactly, and keeps the one whose speaker embedding is closest to `voice-reference.flac` (the approved spike take). Word-aligns, cuts beats, caches by content. |
| `render.py` | Narration drives the clock; retimes the take underneath; composes the browser scenes (a plain browser frame around the redacted host capture); synthetic cursor, click ripples, camera; masks the recording indicators; writes mp4 and WebVTT. `--burn` also paints captions in (off by default). |
| `build.sh` | `tts.py`, `render.py`, `script_md.py`: the one command after editing words, pauses or camera. |
| `publish.sh` | Poster, content-hashed R2 key, upload and read-back, `manifest.json`, the VTT copy, `OPENCHAMBER_VIDEO` in `api/src/constants.ts`, tsc and test:docs, deploy. |
| `script_md.py`, `script.md` | The narration as a readable table, generated from `narration.json`. |
| `manifest.json` | Versions filmed, hashes of the private sources, voice seeds, the published key, sizes and the transcript the page shows. |
| `openchamber-connect-bayleaf.vtt` | The published captions, for review and diffs. |
| `voice-reference.flac` | The approved spike voice (lossless), used only to choose between seeds. |

## Not in git, on purpose

Raw takes (`take.mov`), the host captures of the approval page (they show the
approver's email and the request's network and IP before redaction), TTS audio,
renders, VM images and anything holding a key or request code. They live in
`$WALKTHROUGH_WORK` (default `~/.local/state/bayleaf-ops/openchamber-walkthrough`).
`manifest.json` records their SHA-256 so a published render can be traced.

## Requirements and settings

- macOS on Apple silicon, `ffmpeg`, `uv`, `swiftc`, Node for the API checks.
- Cua Spaces (its `cua` CLI) and Cua's Lume 0.7.0 with base image
  `cua-base-57b1d14676cd`; `LUME` overrides the Lume binary path.
- audiocpp with the Qwen3-TTS 1.7B VoiceDesign, Qwen3-ASR 0.6B and
  Qwen3-ForcedAligner 0.6B GGUF model directories under `AUDIOCPP_MODELS`
  (default `~/Code/bbb-artifact-tour/audio.cpp/models`).
- `WALKTHROUGH_WORK`: where takes, audio and renders go.
- Wrangler credentials that can write `bayleaf-docs-media` and deploy the API.

## Rebuild

Wording, pauses or camera only (no new filming):

```sh
./build.sh "$WALKTHROUGH_WORK/takes/<take>"     # re-voices only the edited sections
./publish.sh "$WALKTHROUGH_WORK/takes/<take>"   # or --no-deploy to stop before deploying
```

`build.sh` writes `out/build.json`, binding the render to its take and
narration; `publish.sh` refuses a render that does not match it, refuses one
whose frames or poster show an email or IP address, and records the key it
replaced as `previous_r2_key`. The same inputs give byte-identical voice
audio (checked once: all four sections, from a clean audio directory).

New footage (the UI changed), in order. The two long-running commands must run
in the background:

```sh
uv run --script vm.py create                        # prints the lume run command
$LUME run <name> --no-display                       # background
uv run --script vm.py ip                            # prints the ssh tunnel command
ssh ... -N -L 127.0.0.1:13211:127.0.0.1:3211 ...    # background
uv run --script vm.py prep
uv run --script record.py --ctl "$WALKTHROUGH_WORK/ctl" --steps steps.json --take "$WALKTHROUGH_WORK/takes/<take>"
```

About 75 s in, `record.py` writes `<take>/claim.json`. Approve that code in a
browser signed in to BayLeaf, after checking the page shows the same code, and
capture the page before and after Approve at a 1440x900 viewport as
`<take>/host/claim-before.jpg` and `claim-after.jpg` (the playbook gives the
browser-panel calls). The recorder waits up to about 9.5 minutes; codes expire
after 10. Then delete the guest at once (`vm.py destroy`): it now holds a
BayLeaf key. Then `build.sh` and `publish.sh` as above.

## Truthfulness notes

The guest screens are a real recording, retimed. After Connect, the guest's
Safari covers the code screen about 0.1 s later; the edit cuts back in to the
code once the controller brings OpenChamber forward, so viewers see the code
before the browser. The approval pages are stills captured on the host from the
same take's code, shown in a frame drawn by `render.py`, not Safari's own; the
narration says only "your browser". The email and the network box are blurred.
The UCSC login itself is not shown.
