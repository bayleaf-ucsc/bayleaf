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

## 2026-12-17: first cross-operating-system builds on GitHub's runners (PR #214)

Still nothing tagged, signed, released or deployed: these are pull-request runs of
`Pouch release`, whose `release` job is skipped off a tag.

- **Run 50126821572** (head `a9d54e4`): no evidence either way. `Build
  (ubuntu-latest)` passed; `Build (macos-latest)` was cancelled by GitHub after 15
  minutes ("The job was not acquired by Runner of type hosted even after multiple
  attempts", with a notice about macOS arm64 capacity), so `Compare` was skipped.
- **Review finding, confirmed:** `Compare` and the live check piped into `tee` under
  the default shell, which has no pipefail, so a mismatch would have left the step
  green. Fixed with `shell: bash` in both workflows (`47d4f98`). Negative test of the
  step's exact line, on two builds that differ in `pouch.html`: under `bash -e` it
  printed "Builds differ" and exited 0; under `bash --noprofile --norc -eo pipefail`
  it exited 1; on two equal builds it printed "Same bytes." and exited 0. The live
  check's line on today's unreleased site: 0 under the old shell, 3 under the new.
  While testing, `release.mjs` was found to do nothing and exit 0 when run through a
  symlinked path; fixed in the same commit.
- **Run 50130714282** (head `47d4f98`, pull-request merge commit `1825c3efc80a`):
  `Build (ubuntu-latest)`, `Build (macos-latest)` and `Compare the two builds` all
  passed; the run log shows every step under `bash --noprofile --norc -e -o pipefail`.
  - Linux: runner image `ubuntu-26.04` (20261129.15.1), x64, Node 26.13.1.
  - macOS: runner image `macos-26-arm64` (20261207.0551.1), arm64, Node 26.15.0.
  - Both builds and `Compare`: label `1825c3efc80a 2026-12-17`, 43 files, 151 MiB,
    `pouch.html` SHA-256 `ea3d8b4b245268ce3ec4fcc33d955fcf2409bc03b8f714c02246f2c461761d42`,
    `SHA256SUMS` SHA-256 `ccb5400bf8c093c9edf42dbed24b9486ee4226ec8c77f3dffa16bac66742701f`.
    `Compare` printed "Same bytes."

  So two CPU architectures, two operating systems and two Node 26 patch releases give
  the same bytes. The hashes differ from the local runs above only because the commit
  differs. Not shown here: that the operator's laptop reproduces a hosted-runner build
  of the same commit (a pull-request merge commit exists only on GitHub; the tag run
  will show it), and anything about signing.
- **Verifier after the review fixes** (`47d4f98`): `release.mjs attested` exits 3 for
  an unattested file, and 1 with "whether this is a release is unknown" for an
  unreachable host and for bad credentials. Against the `cli/cli` attestation with a
  patched scratch copy: success path (with the note that no GitHub release of that
  name exists), and exit 3 when the identity pattern does not fit. `cosign` with
  `--certificate-github-workflow-sha` accepts the right commit and rejects a wrong one.
  40 of 40 node suites passed; `actionlint` clean.

## 2026-12-17: repository settings for releases

Changed through `gh api` with Adam's authorization; nothing else was changed. Before:
one ruleset (id 19519543, a branch ruleset, disabled, untouched), `main` not
protected, immutable releases off, no organization rulesets (not available on the
plan), no tags or releases in the repository.

- `POST repos/bayleaf-ucsc/bayleaf/rulesets`: created ruleset **29839202** "Pouch
  release tags": target `tag`, include `refs/tags/pouch-v*`, rules `creation`,
  `update`, `deletion`, bypass `RepositoryRole` 5 (admin), mode `always`, enforcement
  `active`. The response reported `current_user_can_bypass: "always"` for `rndmcnlly`
  (repository admin, organization admin, the only collaborator).
- `PUT repos/bayleaf-ucsc/bayleaf/immutable-releases`: now `{"enabled":true}`.
- Not tested: pushing a `pouch-v` tag (with or without bypass) and creating a release
  under these settings. Compatibility was checked by reading: `gh release create`
  (cli/cli `pkg/cmd/release/create/create.go`) saves a draft while uploading assets,
  publishes afterwards and deletes the draft on failure; GitHub's documentation
  recommends exactly that order for immutable releases.
- To undo: `gh api -X DELETE repos/bayleaf-ucsc/bayleaf/rulesets/29839202` and
  `gh api -X DELETE repos/bayleaf-ucsc/bayleaf/immutable-releases`.
