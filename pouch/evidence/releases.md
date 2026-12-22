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

## 2026-12-17: release `pouch-v1`, the first tag, attestation, release and deploy (#138)

Everything here was run once, on the day, by an agent with Adam's authorization, on
the MacBook Pro M3 Max (macOS, Node 26.15.0, `gh` 2.107.0, `cosign` 3.1.6, Wrangler
4.91.0). Times are UTC.

**The commit.** `6a6166b70b3f0ecdaadbb81e7f56bf153535a726`, `main`'s head: the ritual
says to tag `main`. It is #216 (Rooms; `rooms/` and `api/` only) on top of #214's
squash `2bdc653`. The squash changed nothing: `git rev-parse <commit>:pouch` gives tree
`e55fb1682f7e22565fa5110599eb42f799605bf7` for #214's reviewed head `6301421`, for
`2bdc653` and for `6a6166b`, and `.github/workflows` is tree
`7feeaff1347da055e1db929860d562fb8b525f69` in all three.

**Settings, before tagging.** Ruleset 29839202: `enforcement: active`,
`current_user_can_bypass: always`. Immutable releases: `true`. No `pouch-v` tag and no
release existed.

**The tag.** Annotated tag `pouch-v1` (tag object `7bacbdaaa8c6bc915e9924e06701854be35d079f`),
pushed 20:17. The ruleset let the admin through and said so:

```text
remote: Bypassed rule violations for refs/tags/pouch-v1:
remote: - Cannot create ref due to creations being restricted.
 * [new tag]         pouch-v1 -> pouch-v1
```

**The run.** [50148201658](https://github.com/bayleaf-ucsc/bayleaf/actions/runs/50148201658),
attempt 1, event `push`, 20:17:30 to 20:24:23, no rerun.

| Job | Result | Started | Finished | Runner |
|---|---|---|---|---|
| Build (ubuntu-latest) | success | 20:17:34 | 20:18:41 | `ubuntu-26.04` 20261129.15.1, x64, Node 26.13.1 |
| Build (macos-latest) | success | 20:22:34 | 20:23:40 | `macos-26-arm64` 20261215.0569.1, arm64, Node 26.15.0 |
| Compare the two builds | success | 20:23:43 | 20:23:51 | `ubuntu-26.04` |
| Attest and publish the release record | success | 20:24:10 | 20:24:23 | `ubuntu-26.04` 20261214.36.1 |

The macOS build waited five minutes for a runner and then ran in 66 seconds: the same
capacity shortage as run 50126821572, short of the 15-minute cancellation. `Compare`
passed the tag-form and `git merge-base --is-ancestor` step and printed:

```text
Same bytes.
  build 6a6166b70b3f 2026-12-17; 43 files, 151 MiB
  pouch.html sha256 8dd74d25bba86e9ff0013be9925495fa7247d4d6cdcb2167e21711ba826d754e
  SHA256SUMS sha256 a5408c03416d810fc8b5b64573faad227e5dbb5e42777a518ba7b2842c37f62a
```

The `release` job listed `44 subjects.sha256`, `actions/attest` accepted them
(attestation <https://github.com/bayleaf-ucsc/bayleaf/attestations/83080154>), and
`gh release create --verify-tag` succeeded with the default token under the tag
ruleset and with immutable releases on.

**The laptop built the same bytes before the record existed.** In a clean checkout of
`6a6166b`, `npm ci && node build.mjs` finished while the macOS job was still queued:
label `6a6166b70b3f 2026-12-17`, 43 files, and the two hashes above. So three machines
(Linux x64, hosted macOS arm64, the operator's macOS arm64) and two Node 26 patch
releases agree on a tagged commit.

**The record.**

- Rekor: log index `4452755544`, entry UUID
  `3f28651b144fe93c59ef31aa11ee2931a691a3617f9d819ec4f3edd28d4f391699469a65030f484a`,
  integrated time `1797539055` (2026-12-17T20:24:15Z).
- Certificate, as `gh attestation verify --format json` reports it: Subject Alternative
  Name `https://github.com/bayleaf-ucsc/bayleaf/.github/workflows/pouch-release.yml@refs/tags/pouch-v1`
  (exactly the form `IDENTITY` in `release.mjs` expects), issuer
  `https://token.actions.githubusercontent.com`, `sourceRepositoryRef`
  `refs/tags/pouch-v1`, `sourceRepositoryDigest` the commit above, `runnerEnvironment`
  `github-hosted`, `runInvocationURI` `.../actions/runs/50148201658/attempts/1`.
  Statement: 44 subjects, predicate type `https://slsa.dev/provenance/v1`.
- GitHub release <https://github.com/bayleaf-ucsc/bayleaf/releases/tag/pouch-v1>,
  title "Pouch v1", author `github-actions[bot]`, published 20:24:21, `immutable: true`,
  not a draft. Assets: `pouch.html` (`8dd74d25...`), `SHA256SUMS` (`a5408c03...`),
  `pouch-v1.sigstore.json` (SHA-256
  `3edd2187e9e2dc428934495a92613194fe29ebf294f8ef924c995924c839f48e`, media type
  `application/vnd.dev.sigstore.bundle.v0.3+json`). The notes rendered as intended:
  commit, both hashes, the attestation link, a fenced `gh attestation verify` command.
  `gh release verify pouch-v1`: "Release pouch-v1 verified!" with the three asset digests.
- One thing the notes get wrong by omission: their command pins the tag's identity but
  not `--deny-self-hosted-runners`, and does not say that a release also needs its
  commit on `main`. The notes of an immutable release were left as published; the
  workflow's notes template was corrected for later releases in the same change that
  recorded this run.

**Check before deploying.** `node release.mjs attested dist/SHA256SUMS --tag pouch-v1`,
exit 0:

```text
Attested: dist/SHA256SUMS was built by .github/workflows/pouch-release.yml at a release tag.
  release pouch-v1, commit 6a6166b70b3f0ecdaadbb81e7f56bf153535a726 (in main's history)
  workflow run https://github.com/bayleaf-ucsc/bayleaf/actions/runs/50148201658/attempts/1
  logged 2026-12-17T12:24:15-08:00 (https://rekor.sigstore.dev), Rekor log index 4452755544
```

**Deploy.** `node deploy.mjs --check` exit 0 ("Release pouch-v1 (commit ...)", both
gateway catalogs approved, "Checked and staged 43 files"). `node deploy.mjs`, without
`--unreleased`, exit 0:

```text
Release pouch-v1: SHA256 8dd74d25bba86e9ff0013be9925495fa7247d4d6cdcb2167e21711ba826d754e; 43 files, 151 MiB
Found 2 new or modified static assets to upload. (+ /SHA256SUMS, + /pouch.html)
Current Version ID: 63cf098b-152b-48a1-860e-c48f8e81a241
Verified HTTPS /: 200, exact bytes, no cookies, NEL disabled
Served bytes differ: /pouch.html; retrying in 15 s (attempt 1)
Verified HTTPS /pouch.html: 200, exact bytes, no cookies, NEL disabled
Verified HTTPS /SHA256SUMS: 200, exact bytes, no cookies, NEL disabled
Verified 7 app shell files: exact bytes, cache policy
Verified 35 runtime parts: immutable and byte-exact
```

The one retry is Cloudflare's propagation: `/` had the new bytes, `/pouch.html` did
15 seconds later.

**From outside, on the live site.** `node release.mjs live --tag pouch-v1`, exit 0:

```text
https://pouch.bayleaf.dev serves exactly what its SHA256SUMS lists (to this computer, now).
  build 6a6166b70b3f 2026-12-17; 43 files, 151 MiB
  pouch.html sha256 8dd74d25bba86e9ff0013be9925495fa7247d4d6cdcb2167e21711ba826d754e
  SHA256SUMS sha256 a5408c03416d810fc8b5b64573faad227e5dbb5e42777a518ba7b2842c37f62a
It is a recorded release.
  release pouch-v1, commit 6a6166b70b3f0ecdaadbb81e7f56bf153535a726 (in main's history)
  workflow run https://github.com/bayleaf-ucsc/bayleaf/actions/runs/50148201658/attempts/1
  logged 2026-12-17T12:24:15-08:00 (https://rekor.sigstore.dev), Rekor log index 4452755544
```

The same check from GitHub's network: `Pouch live check` by manual dispatch on `main`,
run [50150222837](https://github.com/bayleaf-ucsc/bayleaf/actions/runs/50150222837),
success, "It is a recorded release. release pouch-v1 ... Rekor log index 4452755544".

**Each independent route, once, on `curl -O https://pouch.bayleaf.dev/pouch.html`**
(SHA-256 `8dd74d25...`), with the commands of RELEASES.md "Verify a copy" as written:

- GitHub CLI: the first command printed `6a6166b70b3f0ecdaadbb81e7f56bf153535a726`;
  the compare call printed `identical` (the tag was `main`'s head; `ahead` is the
  answer once `main` has moved).
- cosign, with the bundle downloaded from the release and the ancestry line run in a
  local clone first (`git merge-base --is-ancestor`: on `main`): `Verified OK`, exit 0,
  with `--certificate-identity ...@refs/tags/pouch-v1` and
  `--certificate-github-workflow-sha 6a6166b7...`.
- Rekor index lookup by the file's SHA-256: `["3f28651b...30f484a"]`, one entry, and
  `GET /api/v1/log/entries?logIndex=4452755544` returns that UUID.

**In a browser.** OpenChamber's browser, a fresh profile, off campus: the page loaded,
the shield read "BayLeaf Sealed: enclave verified", and the trust panel showed "Build
6a6166b70b3f 2026-12-17", the `gh attestation verify` recipe with the wording about
`main`, unreleased previews and unknown results, "Offline copy sha256 8dd74d25bba8",
"Published sha256 8dd74d25bba8" and "sw.js matches this build (08fa9cb07bf3)". The
snapshot listed no page errors. No message was sent.

**What differed from what RELEASES.md predicted.** Nothing in the mechanism. Noted
above: the five-minute macOS queue, the single propagation retry in `deploy.mjs`,
`identical` instead of `ahead`, and the thinner command in the release notes. Also
found while refreshing the walkthrough: the `arrive-trust` screenshot was not stale in
its pixels (its crop ends before "Check this page"), its alt text claimed a recipe the
image never showed; a second shot, `arrive-check`, now shows that part.

Still unobserved: RELEASES.md "Not yet observed".

## 2026-12-21 Pacific: second release

Scheduled live checks `50631782886` and `50852080571` succeeded. Before deploying,
`live --tag pouch-v1` verified the earlier build with `main` ahead of its tag.
PR #226's workflow `50940310697` needed a failed-jobs rerun after GitHub could
not allocate a hosted macOS runner. The builds matched on retry. The tag workflow
`50943251796` succeeded on its first attempt. `gh release verify pouch-v2`,
`deploy.mjs` and `live --tag pouch-v2` all identified the second release.
Hashes and the Cloudflare version are in [DEPLOYMENT.md](../DEPLOYMENT.md).
