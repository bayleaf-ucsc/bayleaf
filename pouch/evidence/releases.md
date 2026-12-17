# Pouch releases: run evidence

Dated records for [RELEASES.md](../RELEASES.md). Read for diagnosis; the procedure is
there, not here.

## 2026-12-17: reproducibility and verifier dry runs, before any release (#138)

Commit `f029f4e25061c50ae5ff65f73760ef9350fe7cf3` (branch
`openchamber/pouch-sigstore-releases`, not pushed). Nothing was tagged, signed,
released or deployed. Machine: MacBook Pro M3 Max, macOS, Node 26.15.0, npm 11.21.3,
Docker 29.10.1.

**Three clean builds of one commit, same bytes.**

- `node release.mjs reproduce --keep`: two fresh clones at different path depths,
  `npm ci` and `node build.mjs` in each, on macOS arm64. Output: "Reproducible: two
  clean builds of f029f4e25061c50ae5ff65f73760ef9350fe7cf3 are the same bytes."
- A third fresh clone built in a `node:26` container (Linux aarch64, Node 26.15.0,
  image digest `sha256:dbb2466ce9312874d6fb2e7424c0b85a11ba3da17d1c322d0760c78c47d031ff`),
  then `node release.mjs compare <macOS dist> <Linux dist>`: "Same bytes."
- All three: build label `f029f4e25061 2026-12-17`, 43 files, 151 MiB,
  `pouch.html` SHA-256 `348f0e8bec2ab3dc3cd6b0f9bfe5903c715d8e516c6f286281dd0f3e32ff1c40`,
  `SHA256SUMS` SHA-256 `97a88b35522eca5d8de7fde680bf10ed9fa2d18a9a075cbffa25a5b0b602f108`.

Limits: one CPU architecture (arm64), one Node version, one day, one network. Not
shown: Linux x64, GitHub's hosted runners, a different Node 26 patch release.

**The live site is the public source at `59ec59d`.** `node release.mjs served`
downloaded all 43 files from `pouch.bayleaf.dev` and they matched the served
`SHA256SUMS` (label `59ec59d 2026-12-13`, `pouch.html`
`99a253699797d4b6a334a3e6242092bf94cc35670a65644fac7cf06f22281f36`). A fresh clone at
`59ec59d`, built with that commit's own `build.mjs` (which stamped the wall-clock date),
gave a page labelled `59ec59d 2026-12-17`; substituting the served label
`59ec59d 2026-12-13` produced a file identical to the served `pouch.html` (`cmp`), and
the other 42 checksum lines were identical. So the old build differed between days only
in its label, which is the one thing this change fixed. The live site still matches no
release: `node release.mjs attested` on its `SHA256SUMS` exits 3.

**Verifier dry runs.**

- `release.mjs check`: passes on a build; fails on a tampered `sw.js` ("does not match
  SHA256SUMS") and on an extra file ("not listed in SHA256SUMS").
- `release.mjs attested dist/SHA256SUMS`: exit 3, "GitHub holds no attestation in
  bayleaf-ucsc/bayleaf for sha256 ...". Expected: there is no release.
- Success path, against a real attestation from another repository (`cli/cli`
  `gh_2.107.0_linux_arm64.tar.gz`, GitHub CLI 2.107.0), using a scratch copy of
  `release.mjs` with the repository, workflow and ref constants replaced: verified,
  and printed the ref, commit, run URL and Rekor log index 4338296210. The unmodified
  script rejects the same file (exit 3).
- The same artifact with `cosign` 3.1.6 `verify-blob-attestation --bundle ... --type
  slsaprovenance1 --certificate-oidc-issuer ... --certificate-identity-regexp ...`:
  "Verified OK"; a wrong identity pattern and a wrong file both fail. The Rekor index
  lookup by SHA-256 returned that entry's UUID.
- `deploy.mjs --check`: prints "Not a release" and that a deploy would be refused.
  `deploy.mjs` with `cf` and `wrangler` removed from `PATH`: throws "Refusing to deploy
  an artifact that matches no release" before creating a snapshot or contacting
  Cloudflare.

**Workflow, without running it.** `actionlint` 1.7.12 with `shellcheck`: no findings
in `pouch-release.yml` and `pouch-live.yml`. The release job's shell steps were run
locally with `gh` stubbed: `sha256sum --check --strict` on a Linux build, a 44-line
subjects file ending with `SHA256SUMS` itself, and release notes rendered as intended.
The tag pattern accepts `pouch-v1` and `pouch-v12` and rejects `pouch-v1.2`,
`pouch-vx` and `v1`; `git merge-base --is-ancestor` accepts a commit on `main` and
rejects this branch's head.

**Tests.** `node build.mjs` (with `arch.mjs` and both `tsc` projects) passed; all 40
`test/*-node.mjs` suites passed. No browser suite was run, so the reworded trust panel
was not rendered in a browser, and WALKTHROUGH.md's `arrive-trust` screenshot still
shows the old recipe.
