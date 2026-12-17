# Pouch releases: reproducible builds and a public record

Issue [#138](https://github.com/bayleaf-ucsc/bayleaf/issues/138). This is the design,
the procedure and a short course in the vocabulary. Dated runs are in
[evidence/releases.md](evidence/releases.md); the verifier is one file,
[release.mjs](release.mjs); the workflow is
[.github/workflows/pouch-release.yml](../.github/workflows/pouch-release.yml).

Disciplines in play: software supply-chain security (provenance, transparency logs),
public-key infrastructure (certificates, identity), release engineering (reproducible
builds), and the politics of who has to be believed.

## Status

The mechanism below is built and checked locally. **No release has been published
yet.** `pouch.bayleaf.dev` serves an unreleased preview (build `59ec59d`, deployed
before this work), so every claim on this page about releases describes what will be
true from the first release on, and the release check fails for the live site today.
"First release" below is the runbook; "Verified only after the first real run" lists
what no local test could show. Whoever publishes the first release edits this section.

## The claim, exactly

Pouch's stance (README "Stance") rests on one row: BayLeaf can ship code that leaks
only visibly, if you run a checked copy. Until now the check compared a page with a
`SHA256SUMS` served by the same operator, which shows a download was not corrupted and
nothing more. A release changes what the check is made against:

1. **Anyone can rebuild it.** A clean checkout of a commit builds to the same bytes
   every time, on Linux and on macOS. The page's bytes are a function of the public
   source at that commit, and of nothing on the operator's machine.
2. **A third party recorded it.** For each release, a GitHub Actions workflow builds
   the commit twice, and Sigstore records the result: a certificate that names the
   workflow and the tag, and an entry in Rekor, a public append-only log that BayLeaf
   can neither edit nor erase.
3. **A deploy is tied to a release.** `deploy.mjs` refuses to publish a build the
   record does not cover, unless the operator passes `--unreleased`, and then the live
   site visibly matches no release to anyone who checks.

What this proves and what it does not:

| It proves | It does not prove |
|---|---|
| That GitHub Actions, running `pouch-release.yml` at tag `pouch-vN` of `bayleaf-ucsc/bayleaf`, built exactly these bytes from exactly that commit, at a logged time. | That the code is harmless. It says where bytes came from. Whether the source at that commit leaks is a question for people who read it; the record makes sure they read what you run. |
| That the record cannot be quietly withdrawn: the Rekor entry outlives the GitHub release, the tag and this repository. | That BayLeaf serves those bytes to everyone. The operator can still send different bytes to a person who does not check. Sigstore witnesses; it does not prevent. |
| That a different build signed by the same workflow would also be in the log, for anyone watching it. | That an unsigned different build is noticed. It fails the check for whoever checks; nobody is told otherwise. |
| That the tag's commit is in `main`'s history, when the verifier checks it ("Verify a copy", condition 3; `release.mjs` does, against GitHub at verification time). | That GitHub, Sigstore's operators and your own tools are honest. They are now among the parties you rely on (see "Who you are trusting"). |

So the honest sentence is: **a copy of Pouch that passes the release check was built
from public source by a public process, and the operator cannot later deny or hide
that build.** The copy you did not check carries only BayLeaf's word. The saved file
you checked and then opened from disk is the strongest form: it runs exactly the bytes
you verified, and no server can change them afterward (README "Install and the offline
copy" explains why the hosted offline copy is weaker: `sw.js`).

### Who you are trusting

Before: BayLeaf alone. After, to accept a release check you rely on:

- **GitHub**, twice: its OIDC token says truthfully which workflow, repository and ref
  a job ran for, and its hosted runner ran the workflow file as written.
- **Sigstore's public-good instance** (run by the OpenSSF with several organizations):
  Fulcio issued the certificate only for a valid token, and Rekor's log is append-only.
  Rekor's own honesty is checkable (its signed tree head, witnesses), Fulcio's through
  certificate transparency.
- **Whoever can push a `pouch-v*` tag** to the repository: they decide what gets the
  name "release". A tag ruleset limits that to repository admins ("Repository
  settings"); an admin can change the ruleset. A tag is not a review.
- **Your verifier** (`gh` or `cosign`) and the Sigstore root keys it ships with.

BayLeaf is still trusted for the source itself. What changed is that BayLeaf can no
longer be the only witness to what it shipped. That is a transfer of power from the
operator to whoever cares to look, which is the point of a counterplatform keeping
its own receipts in someone else's ledger.

## Decisions

Recorded with their reasons, in the order they were forced.

1. **Sigstore, through GitHub artifact attestations** (`actions/attest`, SLSA build
   provenance). Adam chose Sigstore because Tinfoil, which Pouch already trusts for
   Sealed inference, uses it, and to learn the ecosystem. GitHub artifact attestations
   are the closest parallel to Tinfoil's own releases (same action family, same
   public-good Fulcio and Rekor for a public repository, same lookup by digest; see
   "How Tinfoil's use compares"). Against plain `cosign sign-blob` in the workflow:
   that signs a bare hash, while an attestation signs a statement that also carries the
   commit, the workflow and the run, and `gh attestation verify` is one command most
   developers already have. Nothing is lost: the bundle is a standard Sigstore bundle,
   attached to each GitHub release, and `cosign` verifies it without GitHub (below).
2. **Keyless.** No signing key exists, so none can leak, be subpoenaed, or need
   rotating. The identity is the workflow, not a person or a secret. The repository
   holds no new secret for any of this.
3. **The bytes do not know their tag.** The build label is the commit and its date,
   never the tag: a build of the tagged commit is the same bytes whether or not the tag
   exists yet, so the tag and the attestation are purely external statements about
   bytes. A page that printed "release pouch-v3" would only be asserting it.
4. **Tags are `pouch-v<N>`**, a counting number (`pouch-v1`, `pouch-v2`). Pouch is a
   page that is replaced, not a library with compatibility promises, so semantic
   versions would claim a meaning nobody maintains. The prefix keeps Pouch's releases
   apart from anything else this monorepo tags.
5. **Two builds on two operating systems** (Linux and macOS runners), compared before
   anything is signed. Reproducibility is the property that lets a stranger check the
   workflow's claim instead of believing it; a workflow that signed unreproducible bytes
   would only move the trust from BayLeaf to GitHub. macOS is the second system
   because the operator deploys from one.
6. **The workflow records; it never deploys.** Cloudflare credentials stay off GitHub.
   The operator builds the tag locally, `deploy.mjs` checks that the local build is the
   attested one, and only then publishes. Reproducibility is what makes that a check
   and not a ceremony: the laptop's bytes must equal the runner's.
7. **The signing job runs no repository code.** Build jobs have read-only tokens. The
   `release` job downloads the compared build, checks it with `sha256sum`, and signs;
   `npm ci` and `build.mjs` never run where the signing identity exists.
8. **Every file is a subject, and so is `SHA256SUMS`.** One attestation names all the
   files of a build (43 today) and the checksum file itself, so a saved `pouch.html`
   verifies alone, and `SHA256SUMS` verifies the whole site in one lookup.
9. **Verifiers pin the tag pattern, not just the workflow path.** A workflow file at
   the same path on a branch could sign anything; the certificate would then say
   `@refs/heads/...`. `release.mjs` and the published commands require
   `@refs/tags/pouch-v<N>`. A tag alone is not enough either (a side-branch commit
   can be tagged, carrying its own workflow body), so `release.mjs` and every release
   check in "Verify a copy" also require the commit to be in `main`'s history, checked
   by the verifier and not only by the workflow. Tinfoil's verifier applies the tag rule.
10. **Releases are an exception to "deploy first, commit later".** The repository's
    usual practice lets production run ahead of git. For Pouch the order is fixed:
    commit, tag, attest, then deploy.

## Reproducible build

`npm ci && node build.mjs` in a clean checkout of a commit writes the same `dist/`
every time. What makes it so:

- **Inputs are pinned by hash.** npm packages by `package-lock.json` integrity; the
  DuckDB extensions and the libav.js source tarballs by SHA-256 in `build-duckdb.mjs`
  and `build-libav.mjs` (downloaded, then refused if they differ); model pins by
  `models.lock.json`. Icons and wasm are committed or come from pinned packages.
- **No wall clock, no machine.** The one thing that used to vary was the build label,
  which carried the date of the build and `git rev-parse --short`, whose length depends
  on how many objects a clone holds. The label is now the first 12 hex digits of the
  commit and the commit's own date in UTC (`build.mjs` `buildId`). A tree with
  uncommitted changes in `pouch/` is labelled `+dirty` with today's date: not
  reproducible, and it says so.
- **One checksum names the build.** `SHA256SUMS` lists every deployable file, so its
  own SHA-256 identifies the whole build. `release.mjs check` also refuses a directory
  holding anything the list does not name.

Check it yourself (about three minutes; it downloads the pinned sources twice):

```bash
cd pouch
node release.mjs reproduce            # HEAD, two fresh clones, built apart, compared
node release.mjs reproduce pouch-v1   # a release tag
```

What is not pinned: the Node.js patch version (`.node-version` says 26; the bundler,
esbuild, is a pinned binary, and the outputs so far do not depend on Node's version),
the runner images, and the availability of the upstream hosts the pinned tarballs come
from. If a pinned download disappears, the build fails loudly; it cannot silently
change. Limits of the local evidence are in [evidence/releases.md](evidence/releases.md).

## The publication ritual

Who tags: the operator (Adam), or whoever he delegates, from a reviewed commit on
`main`. What ties a deploy to a tag: `deploy.mjs`, which asks the public record.

1. **Merge** the change to `main` through the usual pull request. The pull request
   already ran the release workflow's two builds and their comparison.
2. **Tag** the commit on `main` and push the tag. This is the public act:

   ```bash
   git switch main && git pull --ff-only
   git tag -a pouch-v<N> -m "Pouch release <N>"
   git push origin pouch-v<N>
   ```

3. **The workflow records it.** `pouch-release.yml` builds on Linux and macOS, compares,
   checks the tag's form and that its commit is on `main`, attests, and creates the
   GitHub release `pouch-v<N>` with `pouch.html`, `SHA256SUMS` and
   `pouch-v<N>.sigstore.json`. Watch it:

   ```bash
   gh run watch "$(gh run list --workflow pouch-release.yml --limit 1 --json databaseId --jq '.[0].databaseId')"
   ```

   **If a build job does not finish, nothing is signed.** The `release` job needs
   `compare`, which needs both builds: a failed, cancelled or never-started build skips
   everything after it. This happens without any defect in Pouch: GitHub's hosted macOS
   runners are sometimes not available, and the job is cancelled after about 15 minutes
   with "The job was not acquired by Runner of type hosted". The remedy is to rerun the
   unfinished jobs on the same tag, as often as needed:

   ```bash
   gh run rerun <run-id> --failed
   ```

   Do not release from one build, do not move the tag, and do not deploy with
   `--unreleased` to get around a runner outage: wait and rerun. The same command is
   the remedy if the `release` job stops after attesting but before the GitHub release
   exists (`release.mjs attested` then prints a note that the release is missing). A
   rerun attests again, which adds a second Rekor entry for the same bytes and is harmless.

4. **Build the tag locally and deploy** (clean checkout at the tag's commit):

   ```bash
   cd pouch && npm ci && node build.mjs
   node release.mjs attested dist/SHA256SUMS --tag pouch-v<N>   # the local build is the recorded one
   node deploy.mjs --check
   node deploy.mjs
   ```

   `deploy.mjs` repeats the attestation check, on the same manifest bytes it then stages
   and uploads, and refuses an artifact that matches no release. It also stops when the
   lookup cannot complete (status unknown): retry, do not reach for `--unreleased`. If
   the local build differs from the recorded one, stop: that is a reproducibility
   failure to investigate, not to override.
5. **Confirm from outside and record it:**

   ```bash
   node release.mjs live --tag pouch-v<N>
   ```

   Then add the entry to DEPLOYMENT.md "Current artifact" (tag, commit, hashes,
   Cloudflare version) as before.

A tag is never moved or reused. A mistake gets the next number. Deleting a GitHub
release or tag does not remove the Rekor entry, and should not be attempted as a
retraction: say what was wrong in the next release's notes.

**Rollback** to an earlier release: build that tag and deploy it (its attestation
still verifies). Rollback to a build from before the first release needs
`--unreleased`.

### Repository settings

Two GitHub settings back the ritual. Verification does not depend on either (the
verifier checks the tag's commit against `main` itself); they narrow who can make a
release and keep one from being altered.

- **Tag ruleset "Pouch release tags"**, id `29839202`, active since 2026-12-17:
  targets `refs/tags/pouch-v*`; restricts creation, update and deletion; bypass for
  the repository admin role only (always). So only a repository admin can push,
  move or delete a `pouch-v` tag. The release workflow needs no bypass: it never
  creates or changes a tag, and `gh release create --verify-tag` aborts when the tag
  does not exist instead of creating it. Inspect, or remove:

  ```bash
  gh api repos/bayleaf-ucsc/bayleaf/rulesets/29839202
  gh api -X DELETE repos/bayleaf-ucsc/bayleaf/rulesets/29839202
  ```

- **Immutable releases**, enabled 2026-12-17 for the repository. Once a release is
  published, its assets cannot be changed or removed and its tag cannot be moved or
  deleted; deleting the release frees the tag for deletion but the name can never be
  reused, which is the ritual's own rule. GitHub also signs a release attestation,
  checked with `gh release verify pouch-v<N>` (that the release's tag and assets are
  as published; it is separate from, and says less than, the build attestation). It
  fits the workflow because `gh release create` with assets makes a draft, uploads,
  and publishes last, deleting the draft if an upload fails: a release is locked only
  when complete, and a rerun after a failure finds no half-made release in its way.
  Turn off:

  ```bash
  gh api -X DELETE repos/bayleaf-ucsc/bayleaf/immutable-releases
  ```

### When the served build matches no release

Three ways it can happen, and what each party sees:

- **An authorized preview.** The operator ran `node deploy.mjs --unreleased`: a fix
  that could not wait for a tag, or the period before the first release. `deploy.mjs`
  prints `Unreleased preview`. DEPLOYMENT.md's entry for that deploy must say
  "unreleased" and why, and the next release should follow soon.
- **A mistake or a compromise** of the host or the operator's account: bytes nobody
  tagged.
- **A targeted build:** other bytes for some visitors.

From outside these look the same, on purpose: `node release.mjs live` exits with
status 3 and says the build matches no release, the scheduled check
(`pouch-live.yml`, once enabled) fails, and the checks in "Verify a copy" find no
attestation that fits. The page cannot report this about itself (a page that lied
about its bytes would lie about its status), so the trust panel does not claim to be a
release. It states the build label, gives a command, and says what a completed check
that finds no matching record means: this copy is an unreleased preview, with only
BayLeaf's word for what it does. Someone who needs the guarantee should not use an
unchecked copy for sensitive work; someone who finds a copy that matches no release
should keep the file and report it ([SUPPORT.md](../SUPPORT.md)).

**"No release" is not the same as "could not find out".** A check can also fail to
complete: no network, no GitHub login, GitHub or Sigstore unreachable. That leaves the
question open and says nothing about the copy. `release.mjs` keeps the two apart: exit
status 3 only when a completed lookup found no fitting record (GitHub answered that it
holds no attestation for this hash, or that none was signed by the release identity,
or that the commit is not on `main`); exit status 1, with a message saying the status
is unknown, when a lookup did not complete. `gh attestation verify` on its own exits 1
in both cases; read its message (`HTTP 404` or `no attestations found` is a completed
"no"; a connection or `HTTP 401` error is "unknown"). An unknown result is a reason to
try again, never a reason to treat a build as a preview or to deploy with `--unreleased`.

## Verify a copy

All of these work for a person or an agent. Save the page first (the browser's "Save
as", HTML only; or `curl -O https://pouch.bayleaf.dev/pouch.html`, which checks what
the server sends that request, not what your browser already loaded).

**What a release must satisfy.** Four conditions, and a check that skips one is weaker
than the release policy:

1. The file's hash is a subject of an attestation whose signature, certificate and
   Rekor inclusion verify.
2. The certificate's identity is `pouch-release.yml` of `bayleaf-ucsc/bayleaf` at
   `refs/tags/pouch-v<N>`, issued for GitHub Actions.
3. **The certificate's commit is in `main`'s history.** A release is valid only if its
   tag's commit is on `main`. The workflow checks this itself before signing, but that
   check is code at the tagged commit: anyone who can push a `pouch-v` tag can put it on
   a side-branch commit whose `pouch-release.yml` has a different body, and the
   resulting certificate still satisfies condition 2. So the verifier must check
   ancestry independently. A tag ruleset can prevent such a tag; verification should
   not depend on that setting.
4. The job ran on a GitHub-hosted runner.

**The full policy in one command** (this repository's script; needs `gh` and a GitHub
login). Works on `pouch.html`, any other file of a build, or `SHA256SUMS`:

```bash
cd pouch && node release.mjs attested /path/to/pouch.html    # exit 0 release; 3 no release; 1 unknown
```

**With the GitHub CLI alone.** Two commands: the first covers conditions 1, 2 and 4
and prints the certificate's commit, the second covers condition 3 and must print
`ahead` or `identical` (`main` contains that commit):

```bash
commit=$(gh attestation verify pouch.html --repo bayleaf-ucsc/bayleaf --deny-self-hosted-runners \
  --cert-identity-regex '^https://github\.com/bayleaf-ucsc/bayleaf/\.github/workflows/pouch-release\.yml@refs/tags/pouch-v[0-9]+$' \
  --format json --jq '.[0].verificationResult.signature.certificate.sourceRepositoryDigest') && echo "$commit"
gh api "repos/bayleaf-ucsc/bayleaf/compare/$commit...main" --jq .status
```

In the JSON, `verificationResult.signature.certificate.sourceRepositoryRef` is the
tag. Only the certificate fields come from GitHub's token; the statement's predicate
is written by the workflow.

**With cosign and git** (no GitHub account; the bundle is a release asset). The clone
supplies condition 3, and `--certificate-github-workflow-sha` ties the certificate to
the commit whose ancestry was just checked. Run it as one script (or stop by hand if
the ancestry line fails): a signature that verifies for a commit off `main` is not a
release. cosign has no flag for condition 4: the
runner type is a field of the certificate in the bundle, and the `gh` route enforces it.

```bash
set -e    # stop at the first failure: a commit that is not on main must not reach cosign
git clone https://github.com/bayleaf-ucsc/bayleaf && cd bayleaf
commit=$(git rev-parse 'pouch-v<N>^{commit}')
git merge-base --is-ancestor "$commit" origin/main || { echo "pouch-v<N> is not on main: not a release"; exit 3; }
curl -fLO https://github.com/bayleaf-ucsc/bayleaf/releases/download/pouch-v<N>/pouch-v<N>.sigstore.json
cosign verify-blob-attestation /path/to/pouch.html \
  --bundle pouch-v<N>.sigstore.json --type slsaprovenance1 \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com \
  --certificate-identity https://github.com/bayleaf-ucsc/bayleaf/.github/workflows/pouch-release.yml@refs/tags/pouch-v<N> \
  --certificate-github-workflow-sha "$commit"
```

**In the log itself** (no GitHub, no tools beyond curl). This shows only that an entry
exists for this hash. It checks none of the four conditions: not who signed, and not
whether the commit is on `main`. Use it to confirm that a record found by another route
is really in the public log, not as a release check:

```bash
curl -s -X POST https://rekor.sigstore.dev/api/v1/index/retrieve -H 'Content-Type: application/json' \
  -d "{\"hash\":\"sha256:$(shasum -a 256 pouch.html | cut -d' ' -f1)\"}"
```

**The whole live site, and whether it is a release** (full policy; `gh`):

```bash
cd pouch && node release.mjs live           # exit 0 release; 3 matches no release; 1 unknown
```

**Without trusting the record at all**: rebuild and compare. This shows the served
bytes are the public source at that tag; the `git merge-base` line shows the tag is
on `main`.

```bash
set -e
git clone https://github.com/bayleaf-ucsc/bayleaf && cd bayleaf/pouch
served=$(mktemp -d)                                    # a new, empty directory each time
git merge-base --is-ancestor 'pouch-v<N>^{commit}' origin/main || { echo "pouch-v<N> is not on main: not a release"; exit 3; }
node release.mjs served --out "$served"                # what the site serves you
node release.mjs reproduce pouch-v<N> --against "$served"
```

`release.mjs` subcommands and exit statuses are documented at the top of the file.

## Sigstore vocabulary

Sigstore answers one question: *who signed this, and can they deny it later?* without
anyone holding a long-lived private key. Read the terms in the order a release uses them.

- **OIDC identity.** OpenID Connect is the "sign in with ..." protocol. A GitHub
  Actions job can ask GitHub for a short-lived OIDC token (`id-token: write`): a
  signed statement that says, in effect, "this job is workflow `pouch-release.yml` of
  `bayleaf-ucsc/bayleaf`, running at `refs/tags/pouch-v1`, commit `abc...`, on a
  GitHub-hosted runner". The identity is the workload, not a person: nobody types a
  password, and nobody can sign as that workflow from a laptop.
- **Keyless signing.** The job makes a key pair in memory, uses it once, and throws the
  private half away. "Keyless" means no key outlives the signature, not that no key is
  used. What makes a throwaway key meaningful is the next two parts.
- **Fulcio.** Sigstore's certificate authority. The job shows Fulcio its OIDC token
  and its fresh public key; Fulcio returns an X.509 certificate, valid for about ten
  minutes, whose Subject Alternative Name is the workflow identity
  (`https://github.com/bayleaf-ucsc/bayleaf/.github/workflows/pouch-release.yml@refs/tags/pouch-v1`)
  and whose extensions carry the repository, commit, ref and runner type. The
  certificate binds the key to *who was running*, the way a TLS certificate binds a key
  to a domain name.
- **Rekor.** Sigstore's transparency log: an append-only Merkle tree, in the same
  family as the Certificate Transparency logs browsers require for TLS. The signature,
  the certificate and the hash of what was signed go in as an entry. Rekor's timestamp
  shows the signature was made while the ten-minute certificate was valid, which is why
  the signature remains checkable years after the certificate expired. Because the log
  only grows, an entry cannot be removed, and anyone can watch it for certificates
  naming an identity they care about.
- **Inclusion proof.** The short list of sibling hashes that lets a verifier recompute
  the tree's root from one entry, together with a **checkpoint** (the root hash and
  tree size, signed by the log). It proves the entry is in the log offline, without
  asking the log to be believed at verification time. Its companion, the *consistency
  proof*, shows a later tree extends an earlier one, which is what "append-only" means
  mathematically.
- **in-toto statement.** The thing that actually gets signed. in-toto is a format for
  claims about software: a **subject** (names and digests of artifacts; here every
  file of the build), a **predicate type** (what kind of claim), and a **predicate**
  (the claim's content). It travels inside a **DSSE envelope** (Dead Simple Signing
  Envelope), which signs the payload together with its type so it cannot be
  reinterpreted as something else.
- **SLSA provenance.** One predicate type (`https://slsa.dev/provenance/v1`), from
  the Supply-chain Levels for Software Artifacts framework: a description of how the
  subject was built (which builder, which workflow, repository, commit, run). SLSA
  also names levels of assurance. A GitHub-hosted build with signed provenance of this
  kind is commonly placed at Build Level 2; isolating the build in a reusable workflow
  that the calling repository cannot influence is the usual route to Level 3. Pouch
  claims neither level; it claims the specific facts in "The claim, exactly".
- **Attestation.** A signed in-toto statement. "GitHub artifact attestation" is
  GitHub's packaging: the `actions/attest` action does the Fulcio and Rekor exchange and
  stores the result with the repository, findable by the artifact's digest.
- **Bundle.** One JSON file (`*.sigstore.json`) holding everything a verifier needs:
  the DSSE envelope with the statement and signature, the Fulcio certificate, and the
  Rekor entry with its inclusion proof. With a bundle and the Sigstore root keys,
  verification needs no network.
- **Trust root.** The public keys of Fulcio and Rekor (and their rotations),
  distributed with The Update Framework (TUF). `gh` and `cosign` fetch and cache it;
  Tinfoil's browser verifier ships a copy inside its package.
- **cosign.** Sigstore's command-line tool: it signs and verifies blobs, container
  images and attestations. `gh attestation verify` is a second verifier for the same
  bundles, with GitHub-specific policy flags.
- **Policy.** Verification is two steps that are easy to blur. The cryptography says
  "this bundle is internally valid and logged". The policy says "and the signer is the
  identity I expected": issuer, repository, workflow, ref. A check without an identity
  policy proves only that *someone* signed. Every command in this document pins the
  identity.

A release, end to end: the tag push starts the workflow; two jobs build and a third
compares; the release job asks GitHub for an OIDC token, makes a key, gets a Fulcio
certificate, signs an in-toto statement whose subjects are the build's files and
whose predicate is SLSA provenance, logs it in Rekor, and saves the bundle with GitHub
and on the GitHub release. A verifier hashes a file, finds a bundle whose statement
names that hash, checks the signature against the certificate, the certificate against
Fulcio's root, the Rekor inclusion proof and time, and finally the identity against
policy.

## How Tinfoil's use compares

Read from the pinned packages (`tinfoil` 1.3.0 and `@tinfoilsh/verifier` 1.3.0 in
`package-lock.json`: `dist/bundle.js`, `dist/sigstore.js`, `dist/client.js`) and from
Tinfoil's public router repository (`tinfoilsh/confidential-model-router`, workflows
`tinfoil-release.yml` and `tinfoil-release-publish.yml`), 2026-12-17.

| | Tinfoil enclave releases | Pouch releases |
|---|---|---|
| What is released | A VM image and config that will run inside a confidential-computing enclave | A static page and its runtime files |
| Signer | A GitHub Actions workflow at a release tag, keyless (`id-token: write`, `attestations: write`) | The same |
| Sigstore instance | Public-good Fulcio and Rekor, through GitHub artifact attestations | The same |
| Subject | One digest, published as the release asset `tinfoil.hash` | Every file of the build and `SHA256SUMS` |
| Predicate | Tinfoil's own type (`https://tinfoil.sh/predicate/snp-tdx-multiplatform/v1`) carrying the expected hardware **measurement** of the image | SLSA provenance: how and from what it was built |
| How the verifier finds the bundle | GitHub's attestations API by digest (through a Tinfoil proxy, or relayed in one bundle) | The same API (`gh`), or the release asset (`cosign`) |
| Identity policy | Issuer is GitHub Actions, repository matches, ref matches `refs/tags/` | The same, plus the workflow path, the `pouch-v<N>` pattern and "commit is on `main`" |
| Trust root | A copy of Sigstore's root shipped in the verifier package (the TUF host does not allow browser cross-origin requests) | Whatever `gh` or `cosign` fetched through TUF |
| What ties the record to the running thing | **Hardware.** The CPU (AMD SEV-SNP) signs a report of the measurement of what is actually running; the verifier checks it equals the measurement in the Sigstore-signed predicate before the client sends anything | **A person or agent hashing a file.** Nothing measures what the server sends; the visitor must save and check a copy |
| Who runs the verifier | The client, automatically, before any request (Pouch does this for Sealed: the shield in the header) | Whoever chooses to, by hand or by script |
| Reproducible build | Not required for the check: the measurement is compared with hardware | Required: it is how the operator's deploy is shown to equal the recorded build, and how a stranger can check the record |

The shared half is exact: both say "a workflow at a tag of a public repository
produced a thing with this digest, and a public log saw it". The halves differ where
it matters most. Tinfoil closes the loop with remote attestation, so a client refuses
to talk to an enclave running unrecorded code. A static web page has no equivalent: no
hardware reports what bytes a web server sent you. Pouch's loop is closed only by
someone checking, which is why the trust panel says so in plain words and why
reproducibility carries more weight here.

Two neighbours worth knowing. **npm provenance** is the same machinery again: the
`tinfoil` packages Pouch bundles, and the `opencode-tinfoil` plugin that
OPENCHAMBER.md pins, are published with SLSA provenance attestations signed through
Sigstore (`npm view tinfoil@1.3.0 dist.attestations`; `npm audit signatures` checks
them). **GitHub immutable releases** add a second, GitHub-signed attestation that a
release's tag and assets were not changed after publication (`gh release verify`); it
is a repository setting, on for this repository ("Repository settings").

## First release

Nothing below has been run. Each step is public and permanent in some way, so it is
Adam's to do.

1. Review this branch, push it and open the pull request. The pull request runs
   `Pouch release` (Build on Linux, Build on macOS, Compare). **This is the first
   cross-operating-system evidence**: if Compare fails, the two builds differ and
   that must be fixed before any tag. If the macOS build is never picked up by a
   runner (see the ritual, step 3), `Compare` is skipped, which is no evidence either
   way: rerun with `gh run rerun <run-id> --failed`.

   ```bash
   git push -u origin openchamber/pouch-sigstore-releases
   gh pr create --fill
   gh pr checks --watch
   ```

2. Done 2026-12-17: the tag ruleset and immutable releases ("Repository settings"
   below). Confirm they are still as recorded before tagging:

   ```bash
   gh api repos/bayleaf-ucsc/bayleaf/rulesets/29839202 --jq '{enforcement, current_user_can_bypass}'
   gh api repos/bayleaf-ucsc/bayleaf/immutable-releases --jq .enabled
   ```

3. Merge. Then tag `main` and push the tag (the ritual, step 2, with `pouch-v1`).
   The first Rekor entry and GitHub release are created by the workflow.
4. Check the record before deploying:

   ```bash
   gh release view pouch-v1
   cd pouch && npm ci && node build.mjs
   node release.mjs attested dist/SHA256SUMS --tag pouch-v1
   ```

5. Deploy (ritual, step 4), then `node release.mjs live --tag pouch-v1`.
6. Run the cosign command from "Verify a copy" once, on a saved `pouch.html`, and the
   Rekor lookup.
7. Enable the schedule in `.github/workflows/pouch-live.yml`; update "Status" above,
   the README's preview paragraph and DEPLOYMENT.md's first paragraph to say that the
   live site is release `pouch-v1`; record the run in `evidence/releases.md` and close #138.

## Verified only after the first real run

Local checks cannot show these. Each is expected to work; none has been observed.

- The two hosted runners (Linux x64, macOS arm64) produce the same bytes as each
  other and as the operator's laptop: **shown** by the pull request's `Compare` job
  ([evidence/releases.md](evidence/releases.md)), on a pull-request merge commit. Not
  yet seen on a tag.
- `actions/attest` accepts `subjects.sha256` (44 subjects) and returns a bundle path;
  the job's permissions are sufficient; `gh release create --verify-tag` succeeds with
  the default token.
- The certificate's Subject Alternative Name has exactly the form `IDENTITY` in
  `release.mjs` expects. (It was checked against a real attestation from another
  repository, where the form is `https://github.com/<owner>/<repo>/<workflow path>@<ref>`.)
- `release.mjs attested` and `live` succeed on a real Pouch release (their success path
  was exercised only against another repository's attestation, with the constants
  patched in a scratch copy), and `deploy.mjs` accepts an attested build.
- The tag-on-`main` check, both in the workflow (`git merge-base --is-ancestor`) and in
  `release.mjs` (GitHub's compare API).
- The cosign command against Pouch's own bundle (its flags, including
  `--certificate-github-workflow-sha`, were checked against another repository's
  attestation), and the Rekor index lookup for Pouch's hashes.
- The note `release.mjs` prints when an attestation exists without its GitHub release
  (seen only against another repository), and a rerun of the `release` job.
- The release notes render as intended, and the scheduled live check passes from a
  GitHub runner.
- That the tag ruleset lets an admin push `pouch-v1` and does not stop the workflow's
  `gh release create` (reasoned from what each does; the API reports
  `current_user_can_bypass: always` for the operator), and that the draft-then-publish
  sequence works with immutable releases on (read from the GitHub CLI's source and
  GitHub's documentation, not run). If release creation is refused, the attestation
  already exists: fix the setting and rerun the job.

## Follow-ups

- **Updates that require a logged release.** The running page already bundles a
  Sigstore verifier (through the Tinfoil SDK). A pinned offline copy could refuse to
  update to a build whose `SHA256SUMS` carries no valid attestation, served as a
  same-origin file. That would turn "someone must check" into "your existing copy
  checks for you" (trust on first use, then the log), the nearest a web page can get to
  Tinfoil's automatic loop. It needs a design for trust-root rotation and for `sw.js`.
- **A log monitor** that watches Rekor for any certificate naming this workflow and
  reports entries that do not correspond to an announced release.
- **A trusted builder** (reusable workflow) if SLSA Build Level 3 becomes a goal.
- Pinning the Node.js patch version and runner images, if a difference ever appears.
