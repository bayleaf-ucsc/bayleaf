# AGENTS.md: BayLeaf Pouch

Read the root `AGENTS.md` first. Then, before changing anything here:

- `README.md`: what Pouch is, the stance (no BayLeaf-controlled component holds
  plaintext), what the page enforces, architecture.
- `LANGUAGE.md`: the ubiquitous language. Use its terms in code, interface text and
  docs; `test/ul-node.mjs` keeps retired terms out.
- `JOURNEYS.md`: the story map and the source of truth for scope. `NEXT.md`: open work.
- `DEPLOYMENT.md`: the live artifact, deploy, verify, rollback.
- `RELEASES.md`: reproducible builds, Sigstore-recorded releases, the publication ritual.

## Rules that differ from the rest of the repository

- **Releases do not follow "deploy first, commit later".** The order is commit, tag
  (`pouch-v<N>` on `main`), attest (the `Pouch release` workflow), then deploy.
  `deploy.mjs` refuses a build the public record does not cover unless given
  `--unreleased`. Tagging, signing and deploying are public and permanent: never do
  them unasked.
- **The build must stay reproducible.** A clean build's bytes are a function of the
  commit. Do not add a wall clock, a random value, a hostname, an absolute path, or an
  unpinned download to anything `build.mjs` writes. After touching the build, run
  `node release.mjs reproduce`.
- **The release identity is load-bearing.** The workflow path
  `.github/workflows/pouch-release.yml`, the tag pattern `pouch-v<N>` and `IDENTITY`
  in `release.mjs` appear in every published verification command and in the trust
  panel. Renaming any of them breaks checks people have already been given.
- **Say only what is true of the bytes.** The page cannot vouch for itself and never
  claims to be a release. Trust-panel and README wording changes need the same care as
  code: the claim made must be exactly the claim that holds.

## Checks

```bash
npm ci && node build.mjs          # arch.mjs and tsc run inside the build
for t in test/*-node.mjs; do node "$t" || echo "FAIL $t"; done
node release.mjs check dist       # the build against its SHA256SUMS
node release.mjs reproduce        # two clean builds of HEAD, compared
```

Four node suites import `fake-indexeddb` from `/tmp/pouch-scratch/fidb` (`npm i
fake-indexeddb` there). Browser suites (`test/*-browser.mjs`) need Playwright, which
`package.json` does not declare (NEXT.md "Qualification rework").

Procedure lives in these documents; dated run records live in `evidence/`.
