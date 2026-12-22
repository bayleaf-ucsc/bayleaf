# Experimental static deployment

Live at **https://pouch.bayleaf.dev/**, also **/pouch.html**. Releases are tags
(`pouch-v<N>`) recorded with Sigstore, and a deploy is tied to one: [RELEASES.md](RELEASES.md)
has the ritual and what the record proves. The live site serves release `pouch-v4`
("Current artifact" below); artifacts before `pouch-v1` were unreleased previews built from
`main`. A checksum served by the same operator identifies bytes but is not independent
evidence of their provenance: the release record is, for a copy someone checks.

## Architecture and privacy

- Cloudflare Workers Static Assets, project `bayleaf-pouch`, BayLeaf account
  `1a49fb69291d42e23c4ed4dcffce5bbc`; configuration: `wrangler.jsonc`.
- No Worker script, SSR, functions, runtime bindings, middleware, analytics bundle,
  telemetry collector, conversation store or server-side application code.
  `run_worker_first: false`, observability disabled, workers.dev and preview URLs disabled.
- Only `pouch.html`, `SHA256SUMS`, the app shell (`sw.js`, `manifest.webmanifest`,
  `icons/*.png`), static `_headers`/`_redirects` configuration and the tool
  runtimes under `runtime/<group>/` listed in `SHA256SUMS` enter the allowlisted
  upload (see "Transformers.js code and LFM3 weights" below; README "Add-ons"). Model weights are not uploaded: they
  come from the BayLeaf HF gateway. `/` rewrites internally to `/pouch.html` (200).
  Unmatched paths return 404 rather than exposing source or SPA fallback.
- The host may process/retain request metadata, including IP addresses, paths,
  timestamps and security events. No claim that static hosting proves API/model
  statelessness: those services have their own data boundaries.
- Browser conversation/file storage remains local. Sealed inference uses the existing
  BayLeaf API/Tinfoil encrypted path. The `bayleaf` tool's approved non-inference
  egress is a separate plaintext boundary, as described in the README.
- CSP is the built page's exact hash-based script policy, with only
  `connect-src 'self' https://api.bayleaf.dev http://localhost:* http://127.0.0.1:*` (`'self'`: runtime files; `api.bayleaf.dev`: inference, the `bayleaf` tool and model weights; loopback: the Localhost provider, where `[::1]` is not a valid CSP source in Chromium; `deploy.mjs` checks this exact list); the response additionally denies framing and
  objects. `no-store, no-transform`, no-referrer, nosniff, HSTS, noindex and restrictive
  camera/microphone/geolocation policy are static response headers.
- Cloudflare injects NEL network-error-reporting headers, and removing them in
  `_headers` does not suppress the injection. Explicit `NEL: {"max_age":0}` and an
  empty, expired `cf-nel` reporting group disable reporting for this origin; no
  zone-wide settings are changed. `deploy.mjs` checks that served bytes match the
  local artifact exactly (no platform script injection).

## Transformers.js code and LFM3 weights

Both are one asked add-on (README "Add-ons"): installed only after the user approves.
Weights are not in the artifact (issue #121). The page fetches the LFM3 files from
`https://api.bayleaf.dev/hf/onnx-community/LFM3-1.7B-ONNX/resolve/<commit>/<path>` in
32 MiB byte ranges and checks each whole file against `models.lock.json` (pinned into the
page by the build); `src/models.ts`, README "Transformers.js". `node build.mjs` builds the
Transformers.js code and needs no model files; `--no-models` builds without the code and the
provider, and `--with-models` is accepted and does nothing more. Shape of the build:

| File | Count | Size |
|---|---:|---|
| `runtime/transformers/manifest.<sha16>.json` (each file's parts, sizes, SHA-256) | 1 | ~1 KB |
| `runtime/transformers/<sha256>.bin`: the worker bundle (Transformers.js 4.3.2 + ORT Web 1.31.0-dev WebGPU, CDN and Hub defaults rewritten to nothing and the gateway) | 1 | 0.56 MB |
| `runtime/transformers/<sha256>.bin`: the ORT wasm, split at 20 MiB | 2 | 26.9 MB |
| with the page, `SHA256SUMS` and the 7 app-shell files | 13 | 31 MiB |

`deploy.mjs` refuses any listed file over 25 MiB (Cloudflare Static Assets' limit,
<https://developers.cloudflare.com/workers/platform/limits/#static-assets>), any path
outside the allowlist (`pouch.html`, the shell, `runtime/<group>/manifest.<hex16>.json`,
`runtime/<group>/<sha256>.bin`), any name that is not its content hash, any file whose
bytes differ from `SHA256SUMS`, a runtime manifest that `pouch.html` does not embed, and
a manifest part that is missing or different. Instead of downloading 1 GB of weights to
verify them, it checks that `GET /hf/catalog/<repo>` approves the lock's commit with every
file at the same size and SHA-256 and already mirrored (metadata, a few KB).

Headers: `Cache-Control` is set per path, never on `/*`: `/`, `/pouch.html`,
`/SHA256SUMS` stay `no-store, no-transform`; `/runtime/*` is `public, max-age=31536000,
immutable` (content-addressed names). The security headers and CSP stay on `/*`.

Privacy: Cloudflare (the static host) sees runtime downloads; the BayLeaf API's gateway
sees which LFM3 files and byte ranges a client fetched, with its IP and timing (no
identity: the gateway is keyless and ignores credentials; see the API's HF-GATEWAY.md).
Hugging Face sees nothing. No prompt, file or reply goes anywhere with Transformers.js.
The page asks before downloading (an approval sheet naming size, storage, license and
origin).

Weights that earlier builds served from pouch.bayleaf.dev's `models/` path (now 404) are
not migrated: the first load deletes their cache (`pouch-local-models`), so LFM3 must be
installed again (`src/interface/boot.ts`).

## pdf.js add-on

Pouch's first heavy-tool add-on (quiet: 3.9 MiB from this origin, so it installs on first
use and says so): `build-pdf.mjs` builds `runtime/pdf/` from
`pdfjs-dist` 6.4.299 (exact pin in `package.json`; npm integrity in the lockfile; the
build also checks the SHA-256 of `pdf.mjs` and `pdf.worker.mjs`). The page embeds its
manifest's SHA-256 (define `POUCH_PDF_RUNTIME`) and fetches it only when a pdf command
first runs.

| File | Count | Size |
|---|---:|---|
| `runtime/pdf/manifest.<sha16>.json` | 1 | ~1 KB |
| `worker.js` part: pdf.js library and worker code in one module worker (fetch helpers rewritten to read `data.pack`) | 1 | 1.6 MiB |
| `data.pack` part: 168 cmaps, 14 standard fonts, `openjpeg.wasm`, `jbig2.wasm`, `qcms_bg.wasm`, the CMYK ICC profile | 1 | 2.3 MiB |
| `NOTICE.txt` part: pdf.js Apache-2.0 and the OpenJPEG (BSD-2), JBIG2 and Foxit (PDFium BSD), qcms (MIT), Liberation fonts, Adobe cmaps and ICC profile licenses, verbatim | 1 | 61 KB |

Total 3.9 MiB in 4 files, well under the 25 MiB part limit (the `deploy.mjs` allowlist
covers `runtime/<group>/`). Not shipped: pdf.js's
scripting sandbox (`quickjs-eval.wasm`, `pdf.sandbox.mjs`), the `*_nowasm_fallback.js`
decoders, `legacy/` and the `web/` viewer. CSP delta: none; the worker is a `blob:` module
worker (`worker-src 'self' blob:`), wasm runs under the existing `'wasm-unsafe-eval'`,
and pdf.js makes no request of its own (checked with no CSP violation in
`test/pdf-browser.mjs`, Chromium only). Privacy: Cloudflare sees that this browser
fetched pdf.js; no PDF content leaves the page.

## DuckDB-Wasm add-on

Pouch's third heavy-tool runtime: `build-duckdb.mjs` builds `runtime/duckdb/` from
`@duckdb/duckdb-wasm` 1.32.0 (exact pin in `package.json`; npm integrity in the lockfile; the
build also checks the SHA-256 of `duckdb-eh.wasm` and `duckdb-browser-blocking.mjs`) and the
DuckDB v1.4.3 `parquet` and `json` extensions from `extensions.duckdb.org` (fetched once with
curl into `node_modules/.cache/pouch-duckdb-ext/`, pinned by SHA-256 in `EXTENSIONS`). The page
embeds its manifest's SHA-256 (define `POUCH_DUCKDB_RUNTIME`). It is the asked add-on `duckdb`
(`src/addons-registry.ts`): the page fetches it only when the person installs it, never on a command.

| File | Count | Size |
|---|---:|---|
| `runtime/duckdb/manifest.<sha16>.json` | 1 | ~1 KB |
| `worker.js` part: src/duckdb/worker.ts with DuckDB-Wasm's synchronous browser bindings and apache-arrow 17 | 1 | 1.3 MiB |
| `duckdb-eh.wasm` parts: the released `duckdb-eh.wasm` with one 48-byte string rewritten (an unpkg stylesheet link in the EXPLAIN html template) | 2 | 32.7 MiB (20.0 + 12.7) |
| `extensions.pack` part: the signed `parquet` (2.9 MiB) and `json` (0.8 MiB) extensions for v1.4.3 `wasm_eh`, unmodified | 1 | 3.7 MiB |
| `NOTICE.txt` part: DuckDB's MIT license (the npm package ships none), a pointer to its third_party licenses, apache-arrow's LICENSE and NOTICE | 1 | 112 KB |

Total 37.8 MiB in 6 files (largest 20.0 MiB, under the 25 MiB per-file limit). Only the
`eh` build ships (every browser Pouch supports has Wasm exceptions); not the `mvp` or `coi`
builds or the library's own async worker. Not threaded (no SharedArrayBuffer, so no
COOP/COEP). CSP delta: none; the worker is a `blob:` module worker and wasm runs under the
existing `'wasm-unsafe-eval'` (checked with no CSP violation in `test/duckdb-browser.mjs`,
Chromium only). Privacy: Cloudflare sees that this browser fetched the DuckDB runtime; no
data leaves the page.

## libav.js add-on

Pouch's second heavy-tool add-on (quiet: 7.8 MiB from this origin; the 44 MiB source offer
is never fetched by the page): `build-libav.mjs` builds `runtime/libav/` from
`@libav.js/variant-webm-vp9-cli` and `@libav.js/variant-webcodecs-avf` 6.10.9 (exact pins in
`package.json`; npm integrity in the lockfile; the build also checks the SHA-256 of each
wrapper, factory and wasm; the webm-vp9-cli ones equal the libav.js 6.10.9.0 release zip's
`dist/`, the webcodecs-avf ones are npm's, not yet compared with the zip). The page embeds its manifest's SHA-256
(define `POUCH_LIBAV_RUNTIME`) and fetches it only when `ffprobe` or `ffmpeg` first runs.

| File | Count | Size |
|---|---:|---|
| `runtime/libav/manifest.<sha16>.json` | 1 | ~1 KB |
| `worker.js` part: src/media/worker.ts (and src/media/wc.ts) with both variants' wrappers and Emscripten factories | 1 | 450 KB |
| `libav.wasm` part: the released `libav-6.10.9.0-webm-vp9-cli.wasm.wasm`, unmodified | 1 | 3.9 MiB |
| `libav-avf.wasm` part: the released `libav-6.10.9.0-webcodecs-avf.wasm.wasm`, unmodified (the WebCodecs path: MOV demuxer, swresample, audio filters, FLAC and Opus encoders) | 1 | 3.4 MiB |
| `NOTICE.txt` part: what is shipped, where the source is, and the LGPL-2.1, FFmpeg, libav.js, libvpx (license and patent grant), Opus and emfiberthreads licenses, verbatim | 1 | 39 KB |

Total 7.8 MiB in 5 files (largest 3.9 MiB, under the 25 MiB per-file limit). Both wasm
files are fetched together on the first media command. `webcodecs-avf` is built from the
same FFmpeg 9.0, opus 1.6.1, libav.js and emfiberthreads tarballs already in
`runtime/libav-source/` (it has no libvpx), so it adds no corresponding source.
H.264, HEVC, AAC and MP3 are decoded by the browser's WebCodecs, so Pouch ships no
decoder for them. Why `webm-vp9-cli` and not `default-cli` (2.2 MiB wasm):
`default-cli` has no video decoder at all, so it cannot extract a frame; `webm-vp9-cli`
adds VP8, VP9, swscale and the video filters for 1.8 MiB more. Not threaded (no
SharedArrayBuffer, so no COOP/COEP). CSP delta: none; the worker is a `blob:` module
worker and wasm runs under the existing `'wasm-unsafe-eval'` (checked with no CSP violation
in `test/media-browser.mjs`, Chromium only). Privacy: Cloudflare sees that this browser
fetched the media runtime; no media content leaves the page.

**LGPL-2.1 corresponding source (decided by Adam).** libav.js's README says
anyone distributing it must provide the sources; its release zip carries them in
`sources/`. Pouch hosts them from the same site as the binary (LGPL-2.1 section 6(d):
equivalent access from the same place), as a second group the page names but never
fetches: `runtime/libav-source/`, 43.9 MiB in 11 files (largest part 11.5 MiB, so no file
needed splitting), listed in SHA256SUMS so `deploy.mjs` uploads it. It is the release's
whole `sources/`: the five tarballs this variant links, then the five it does not.

| Tarball | Size | Source |
|---|---:|---|
| `libav.js-6.10.9.0.tar.gz` | 6.5 MiB | GitHub archive of tag v6.10.9.0 (build scripts, configs, patches) |
| `ffmpeg-9.0.tar.xz` | 11.5 MiB | ffmpeg.org |
| `opus-1.6.1.tar.gz` | 10.0 MiB | downloads.xiph.org |
| `libvpx-1.16.0.tar.gz` | 5.4 MiB | GitHub archive of tag v1.16.0 |
| `emfiberthreads-1.3.tar.gz` | 8 KB | GitHub archive of tag v1.3 |
| `libvorbis-1.3.7.tar.xz` (not linked) | 1.1 MiB | downloads.xiph.org |
| `libogg-1.3.6.tar.xz` (not linked) | 430 KB | downloads.xiph.org |
| `lame-3.100.tar.gz` (not linked) | 1.5 MiB | sourceforge.net |
| `libaom-03087864.tar.gz` (not linked) | 6.1 MiB | GitLab archive of webmproject/libaom at 03087864 |
| `zlib-1.3.2.tar.gz` (not linked) | 1.4 MiB | zlib.net fossils |

Nine are byte-identical to the release zip's `sources/` (SHA-256 checked); the
tenth is GitHub's archive of the libav.js tag, the same tree as the zip's `libav.js.tar.xz`
(`git archive HEAD | xz`) in a different compression (accepted by Adam). `build-libav.mjs`
downloads them once into `node_modules/.cache/pouch-libav-source/` (so the first build needs
the network) and checks each pinned SHA-256 on every build. `NOTICE.txt` and `ffmpeg -h`
name the source manifest; the manifest lists each tarball's parts in order, and `NOTICE.txt`
lists the five unlinked ones as included for completeness, not linked. No written offer is
made, because the source sits next to the binary. The wasm is unmodified; the wrapper is
bundled unmodified, and the Emscripten factory with three rewrite rules (six replacements)
that disable code paths, visible in `build-libav.mjs`.

## Parakeet (speech-to-text) runtime and model

Pouch's third heavy-tool runtime: `build-parakeet.mjs` builds `runtime/parakeet/` from
`parakeet.js` 1.4.4 (MIT; exact pin in `package.json`, SHA-256 of its six source files in
`models.lock.json`) and the same `onnxruntime-web` 1.31.0-dev the Transformers.js runtime
pins (`package.json` overrides parakeet.js's 1.24.1). The page embeds its manifest's
SHA-256 (define `POUCH_PARAKEET`, with the model's pins) and fetches it on the first
`transcribe`. `--no-models` leaves it out.

| File | Count | Size |
|---|---:|---|
| `runtime/parakeet/manifest.<sha16>.json` | 1 | ~1 KB |
| `worker.js` part: src/parakeet/worker.ts with parakeet.js (no `hub.js`) and ORT's WebGPU bundle; one rewrite (parakeet.js's jsDelivr default for ORT's wasm, removed) | 1 | 160 KB |
| `ort-wasm-simd-threaded.asyncify.wasm`, split at 20 MiB: byte-identical to the Transformers.js runtime's copy | 2 | 25.6 MiB |
| `NOTICE.txt` part: what is shipped, parakeet.js's MIT LICENSE verbatim, ONNX Runtime's MIT terms | 1 | 2 KB |

Total 25.8 MiB in 5 files. The wasm is a second copy of `runtime/transformers/`'s (same
lock hash): a shared `runtime/ort/` group would save 25.6 MiB of deploy and of download
for someone who uses both; deferred (NEXT.md). CSP delta: none (a `blob:` module worker,
wasm under `'wasm-unsafe-eval'`; checked with no violation in `test/parakeet-browser.mjs`).

The model's weights are not in the artifact: `ysdede/parakeet-tdt-0.6b-v3-onnx` at
`e5356bf6` (CC-BY-4.0; config, vocab, `encoder-model.fp16.onnx` 1.24 GB and
`decoder_joint-model.fp16.onnx` 36 MB, 1.28 GB together) come from the BayLeaf HF gateway
after the user approves `addons install parakeet` (two add-ons, one sheet: the model and
its hidden runtime, `parakeet-runtime`), checked against `models.lock.json` like LFM3. **The gateway release must be deployed first**: `deploy.mjs` refuses to deploy a
lock the gateway's catalog does not approve and mirror. Privacy: Cloudflare sees that this
browser fetched the runtime and which byte ranges of the model; no audio or transcript
leaves the page.

## Installable app shell

`build.mjs` also emits `sw.js`, `manifest.webmanifest` and `icons/*.png`
(generated by `icons/make-icons.py` from the BayLeaf logo), all listed in
`SHA256SUMS` after `pouch.html`; the page embeds `sw.js`'s SHA-256. `deploy.mjs`
allowlists exactly these paths, requires all of them, checks that the page expects the
shipped `sw.js`, stages and snapshots them, and after deploy verifies their bytes and
cache headers. README "Install and the offline copy" has the policy.

- CSP: `worker-src 'self' blob:` (registering `/sw.js`), `manifest-src 'self'` and
  `img-src 'self' data: blob:` (the manifest and apple-touch icons: real Chrome blocks
  them without `'self'` even though Playwright's installability check passes).
  `deploy.mjs` requires all three directives.
- `_headers`: `/sw.js` and `/manifest.webmanifest` are `no-cache, no-transform`
  (revalidated every time, so a release reaches them at once); `/icons/*`
  `public, max-age=86400`; the page and `SHA256SUMS` stay `no-store`.
- Tests: `test/pwa-browser.mjs` (Chromium: installability, offline reload, update and
  refusal, pass-through, trust panel, uninstall, Erase all). Cloudflare serves the
  manifest as `application/manifest+json`. Not verified: install on Android and iOS,
  Safari, Firefox (Playwright WebKit fails the offline path; see JOURNEYS).

## Report viewer and previews

- CSP (page): `frame-src 'self'; media-src blob:` (embed `/viewer.html`; play audio
  and video previews from memory). No other directive changes; `deploy.mjs` rejects any
  network source in `frame-src`, `child-src` or `media-src`.
- New shell file `viewer.html` (in SHA256SUMS, the offline copy and the deploy allowlist)
  with its own policy: no network of any kind (README "HTML reports"). `_headers` now comes
  from `headers.mjs`: `/viewer.html` detaches the page's CSP, `X-Frame-Options` and
  `Permissions-Policy` and sets its own CSP with `frame-ancestors 'self'; sandbox
  allow-scripts`, `X-Frame-Options: SAMEORIGIN` and `Cache-Control: no-cache`. Detach
  semantics confirmed live: the viewer's CSP is the only one on that path (`deploy.mjs`
  verifies the served headers).

## Current artifact

### 2026-12-22 Pacific: release `pouch-v4`

- [GitHub release](https://github.com/bayleaf-ucsc/bayleaf/releases/tag/pouch-v4),
  commit `d3fbd97b2ebc70f2b14e73c11512be259de18c0f`, build label
  `d3fbd97b2ebc 2026-12-22` (UTC).
  [Workflow 51171966579, attempt 6](https://github.com/bayleaf-ucsc/bayleaf/actions/runs/51171966579/attempts/6),
  [attestation](https://github.com/bayleaf-ucsc/bayleaf/attestations/85470594),
  Rekor index `4552685055`. The initial Linux build rejected a zlib hash mismatch;
  the next passed with the original pin. GitHub could not allocate a macOS runner for
  attempts 1–5. On attempt 6 both operating systems produced identical builds.
- Tinfoil 2.1.0 verifies V3 documents in the browser. Router discovery, fallback
  attestation and encrypted inference all use the BayLeaf Sealed proxy. Existing
  offline copies need an explicit update.
- HTML SHA-256: `b8a82638f34bb567018cdc513a389c2c37e4b02ad803c808d3d2f6544fe916e6`.
  `SHA256SUMS` SHA-256: `a81b226aac9b0d644d442639ea492d76dd9e819bf8c1379c6b31b778e646d750`.
- Cloudflare version `756f6318-cb38-4de1-834b-dadef76a24c0`. A clean tag
  build matched the attestation. Both HTML URLs, the manifest, seven shell files
  and 35 runtime parts verified. `node release.mjs live --tag pouch-v4` passed.
  Fresh Chromium loaded the exact HTML at both URLs, showed `/work` and verified
  V3 policy for normal discovery and forced fallback, with two scripts and no
  page errors. Post-deploy checks used no inference.

## Earlier artifacts

### 2026-12-21 Pacific: release `pouch-v3` (#224, #225, #227)

- [GitHub release](https://github.com/bayleaf-ucsc/bayleaf/releases/tag/pouch-v3),
  commit `d0fd07b0e57175296ee38d78ad225bfb7ed9557d`, build label
  `d0fd07b0e571 2026-12-22` (UTC). Workflow `50952734451`, Rekor index `4536795461`.
- Updates dependency locks, removes unused snapshot helpers and restores the
  scripted Transformers.js walkthrough. The walkthrough fixture stays out of the release build.
- HTML SHA-256: `01382d0e8530d77bd64bf39d2f9fe1dc1fdab0b4c7aff9529137498f9420ef7a`.
  `SHA256SUMS` SHA-256: `a8d680fd35c821884ad236c16b738505d0aa67d5ed9d8a996c1c92fb1b201aa0`.
- Cloudflare version `22da23f3-c08f-499c-8794-8a204f0d95be`. The clean build
  matched the attestation. After three propagation retries on `/`, both HTML
  URLs, the manifest, seven shell files and 35 runtime parts verified.
  `node release.mjs live --tag pouch-v3` passed. Fresh Chromium showed `/work`
  and the build ID without page errors.

### 2026-12-21 Pacific: release `pouch-v2` (#226)

- [GitHub release](https://github.com/bayleaf-ucsc/bayleaf/releases/tag/pouch-v2),
  commit `6b53822d7600738f2a788dd16839437d0a950fc1`, build label
  `6b53822d7600 2026-12-22` (UTC). Workflow `50943251796`, Rekor index `4535670869`.
- Session consent and model selection now follow the caller and target session.
  Reply links reset HTML previews to Static. Also fixes interrupted write reporting,
  root watches, storage failure at startup, context errors, resizing and scrolling.
- HTML SHA-256: `9883f14c2e1c4cd5ee29a7fc55ad724607b1b967720e083a0eb0ab2da34769fa`.
  `SHA256SUMS` SHA-256: `6d31aef5b80527e8029af22ea866633b03243a0d41f352125f7eed74e5684d9f`.
- Cloudflare version `318d1ceb-ada6-4801-b864-9da861743a2e`. Clean local build
  matched the attestation. `deploy.mjs` verified both HTML URLs, the manifest,
  seven shell files and 35 runtime parts. `node release.mjs live --tag pouch-v2`
  passed. Fresh Chromium showed `/work` and the build ID without page errors.

### 2026-12-17: release `pouch-v1`, the first recorded release (#138)

- Release `pouch-v1`: commit `6a6166b70b3f0ecdaadbb81e7f56bf153535a726` (`main` after
  #216; its `pouch/` tree is the one #214 merged), label `6a6166b70b3f 2026-12-17`.
  [GitHub release](https://github.com/bayleaf-ucsc/bayleaf/releases/tag/pouch-v1),
  workflow run `50148201658`, Rekor log index `4452755544`.
- Built in a clean checkout of the tag's commit with `npm ci` and `node build.mjs`;
  `node release.mjs attested dist/SHA256SUMS --tag pouch-v1` passed (the laptop's build
  is the recorded one), then `node deploy.mjs --check` and `node deploy.mjs`, which
  printed `Release pouch-v1`: 43 checksum-listed files, 151 MiB; both model catalogs
  match the lock. Only `pouch.html` and `SHA256SUMS` needed uploading.
- HTML SHA-256: `8dd74d25bba86e9ff0013be9925495fa7247d4d6cdcb2167e21711ba826d754e`.
  `SHA256SUMS` SHA-256: `a5408c03416d810fc8b5b64573faad227e5dbb5e42777a518ba7b2842c37f62a`.
- Cloudflare version: `63cf098b-152b-48a1-860e-c48f8e81a241`.
- `deploy.mjs` verified `/`, `/pouch.html` (on its second try, 15 s after the first saw
  other bytes), `/SHA256SUMS`, seven shell files and 35 runtime parts.
  `node release.mjs live --tag pouch-v1` passed from the laptop and, by manual dispatch
  of `Pouch live check` (run `50150222837`, without `--tag`), from a GitHub runner.
- What changed for people since `59ec59d`: the build label is the commit's first 12
  hex digits and the commit's date, and the trust panel's "Check this page" gives the
  release check (`gh attestation verify`) in place of the `shasum` recipe (#214).
- Browser: a fresh profile in OpenChamber's browser loaded the live site, the header
  showed "BayLeaf Sealed: enclave verified", and the trust panel showed build
  `6a6166b70b3f 2026-12-17`, the release-check wording, offline copy and published
  hash both `8dd74d25bba8`, and `sw.js` matching the build; no page errors were
  reported. No inference sent. Node and browser suites were not re-run on this commit:
  its `pouch/` tree is identical to #214's head, where 40 of 40 node suites passed.

### 2026-12-13: sub-cent meters, Sealed cached-token pricing, QR color lint fix (#212)

- `59ec59d` (label `59ec59d 2026-12-13`, UTC; deployed 2026-12-12 16:30 Pacific), clean
  `main` after #212, built with `npm ci` and `node build.mjs`. `node deploy.mjs --check`
  passed before `node deploy.mjs`: 43 checksum-listed files, 151 MiB; both model
  catalogs match the lock. Only `pouch.html` and `SHA256SUMS` needed uploading.
- HTML SHA-256: `99a253699797d4b6a334a3e6242092bf94cc35670a65644fac7cf06f22281f36`.
- Cloudflare version: `453d1641-31e5-4408-9807-a201b779ef32`.
- `deploy.mjs` verified `/`, `/pouch.html`, `/SHA256SUMS`, seven shell files and
  35 runtime parts. An independent download matched `SHA256SUMS` and shows build
  `59ec59d`.
- What changed for people: meter amounts under a cent show four decimals or
  `<$0.0001`, as on the API dashboard, instead of `$0.00`; the Usage table prices
  Sealed cached prompt tokens at the listed cached-input rate instead of `$0`; the agent's
  usage file and `bayleaf status` note the delay before recent costs appear.
- Tests: `npm run typecheck` (both `tsc` configs) and `node arch.mjs` passed; all 40
  `test/*-node.mjs` suites passed, `batchB-node.mjs` included (the QR fills moved to CSS); and
  `test/qr-browser.mjs` passed in Chromium and WebKit on #212's first commit (not re-run on
  `59ec59d`; the review-fix commit did not touch QR rendering). No other browser or live
  inference run.

### 2026-12-12: allowance timing and attribution copy (#208)

- `2622975` (label `2622975 2026-12-12`), clean `main` after #208, built with
  `npm ci` and `node build.mjs`. `node deploy.mjs --check` passed before
  `node deploy.mjs`: 43 checksum-listed files, 151 MiB; both model catalogs match
  the lock. Only `pouch.html` and `SHA256SUMS` needed uploading.
- HTML SHA-256: `451cd3db3ffea8a0482336ac62344b8b23ac777f4ef0d76b119b073038e9847f`.
- Cloudflare version: `4e349e2d-33a5-449e-8a3b-ac559f67e3da`.
- `deploy.mjs` verified `/`, `/pouch.html`, `/SHA256SUMS`, seven shell files and
  35 runtime parts. An independent download matched `SHA256SUMS`, shows build
  `2622975` and contains the new Usage copy (Standard costs post about 90 s after
  a response, Sealed a few seconds; Campus Pass sessions reset early at Monday
  00:00 Pacific).
- Tests: `npm run typecheck` passed; 39 of 40 `test/*-node.mjs` suites pass (the four
  needing `/tmp/pouch-scratch/fidb` run with `fake-indexeddb` installed there).
  `batchB-node.mjs` fails its inline-color lint on `src/openui.ts:229,238` (QR
  rendering, unchanged since #152), not on this change. No browser or live
  inference run.

### 2026-11-11: QR output (#152)

- `7f5138a` (label `7f5138a 2026-11-11`), clean `main`, built with `npm ci`
  and `node build.mjs` (all existing runtimes enabled). `node deploy.mjs --check`
  passed before `node deploy.mjs`: 43 checksum-listed files, 151 MiB; both model
  catalogs match the lock. Only `pouch.html` and `SHA256SUMS` needed uploading.
- HTML SHA-256: `f71b9cfdbd53baafec6b79462af41361ff5424ad98ac7eaca02974cd91a4befa`.
- Cloudflare version: `3dafcfb9-d2b7-47b1-a5fa-ea79564d7188`.
- Deployment verified `/`, `/pouch.html`, `/SHA256SUMS`, seven shell files and
  35 runtime parts: exact bytes and expected cache/security policies. A fresh
  Chromium context loaded the live site, verified the enclave, showed build
  `7f5138a` in the trust panel and reported no page errors. No inference sent.
- QR rendering evidence remains the local Chromium/WebKit screenshot-decoding
  tests in JOURNEYS UI8, not a live-model or physical-phone qualification.
- An existing offline browser copy correctly offered an update from
  `2b0f4347df5b` to `f71b9cfdbd53`; the agent did not accept it or change that
  profile's customized skills. Existing offline copies require person approval.

### Earlier deployments

- `c07a469` (label `c07a469 2026-11-02`), `main` after merging #155 (openui-lang UI blocks
  in replies, JOURNEYS section 18), built from a clean checkout of `origin/main` with
  `npm ci` and `node build.mjs`, deployed with `node deploy.mjs` (`--check` first: the
  gateway approved LFM3, 8 files, and Parakeet, 4 files). Only `pouch.html` and
  `SHA256SUMS` changed; the 42 other files were already uploaded.
- HTML SHA-256: `2b0f4347df5bca09c0f8ef6eca8d2aa12431548474ca7754539fb890e6ce2464`.
- Cloudflare version: `0b55f871-c106-4f9e-b284-093a275c7837`.
- `deploy.mjs` verified the page, `SHA256SUMS`, 7 shell files and 35 runtime parts,
  byte-exact and immutable; an independent download of `pouch.html` matched `SHA256SUMS`
  and contains the UI-block renderer and the ui-blocks prompt line. The page loaded in
  OpenChamber's browser with no errors. Not verified live: a model reply rendering a
  block on the deployed site (the UI journey's evidence is local, `test/ui-sealed.mjs`).
- Previous artifact: `bed7b86`, HTML SHA-256
  `f8d12c3f0dfcac56488c6dc3debdfd1044753507385a4ea002d38ceb041ccad9`, Cloudflare version
  `4d5545e7-fbd1-4f06-9369-07ce7fc13191`.
- `bed7b86` included the add-on realignment (#151), the DuckDB add-on (#153) and the Parakeet
  speech-to-text add-on (#154; its gateway release was redeployed as API version
  `a9e0af76-5805-435c-8ca9-7028f9401986`).
- Smoke against the deployed site (headless Chrome with WebGPU, M3 Max, a fresh profile):
  the build label shows; Settings > Add-ons and `addons list` show pdf.js, libav.js,
  DuckDB, LFM3 and Parakeet; `duckdb -c "select 42"` returned the not-installed string,
  then printed 42 after installing DuckDB from Settings (1.8 s); `transcribe --help` says
  speakers are not separated; Parakeet installed from Settings in 60 s (1.28 GB from
  `api.bayleaf.dev/hf`); a 3 s `say` clip uploaded through Files transcribed in 3.9 s
  (including libav.js's first-use install) as "Bay Leaf Pouch transcribes interviews
  locally." No page errors; the console showed ONNX Runtime's node-placement warnings and
  a 404 for `/favicon.ico`. No Sealed requests.
  Not verified: Firefox and Safari end to end.

## Deploy and verify

Use the approved `cf` profile `ucsc` and installed Wrangler (qualified with 4.91.0).
Deploy a release: the commit is on `main`, tagged `pouch-v<N>`, and the release workflow
has attested it (RELEASES.md "The publication ritual"). From `pouch/`, in a clean
checkout of the tag's commit:

```bash
npm ci
node build.mjs
node release.mjs attested dist/SHA256SUMS --tag pouch-v<N>   # this build is the recorded one
node deploy.mjs --check       # verify and stage only; says which release this is
node deploy.mjs
node release.mjs live --tag pouch-v<N>   # afterwards, from outside
```

`deploy.mjs` asks the public record (through `gh`) whether the artifact's `SHA256SUMS`
was attested by the release workflow at a `pouch-v` tag on `main`, and refuses to publish
one that was not. `node deploy.mjs --unreleased` publishes a preview that matches no
release; record it as such below, with the reason (RELEASES.md "When the served build
matches no release").

`deploy.mjs` never builds implicitly. It checks the prebuilt manifest and inline
script hashes, records `.deploy/<sha256>/`, stages only approved assets in an isolated
temporary directory, pins the BayLeaf account, refreshes the approved OAuth login by
an API read, passes its bearer privately to Wrangler, and verifies served bytes and
headers afterward. Wrangler CLI metrics are disabled. No token is written to the
upload or printed. `.deploy/` is ignored and contains rollback artifacts, not secrets.
This deploy command publishes and must only be run when publishing is authorized.

Checking a download against the site's own checksums shows only that the download is
what the operator serves:

```bash
node release.mjs served       # every served file against the served SHA256SUMS
```

Whether it is a release is a separate question, answered by the public record:
`node release.mjs live`, or the `gh` and `cosign` commands in RELEASES.md "Verify a
copy". Run downloads in a scratch directory, not over source `pouch.html`. Recheck browser
boot/attestation and no injected scripts after any host or build change.

## Rollback

To redeploy an earlier artifact, from `pouch/` on the machine that deployed it. The
snapshot `.deploy/<html-sha256>/` keeps the page, `SHA256SUMS`, the shell files and the
headers, but only lists the runtime parts: rebuild them at the artifact's commit
(`node build.mjs`, pinned packages) and copy `dist/runtime/` into the snapshot first.

```bash
cp -R dist/runtime .deploy/<html-sha256>/   # from a build at that commit
node deploy.mjs .deploy/<html-sha256>
```

Add `--unreleased` when the artifact predates the first release or was itself an
unreleased preview; an earlier release's attestation still verifies, so it needs no flag.
This creates a new deployment using preserved bytes and current deployment policy;
it does not rewrite git history. Earlier HTML hashes and Cloudflare version IDs are in
this file's git history; the Cloudflare dashboard can also roll back by version ID.
Removing this public surface/domain is a separate operator decision, not automatic.

## Deferred

Broader discovery/documentation and inference qualification. Release work still open
is in RELEASES.md "Not yet observed" and "Follow-ups".
