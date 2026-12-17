// Check a Pouch build: against its own checksums, against a second build, against
// the live site, and against the public record of releases. RELEASES.md explains
// the design and the vocabulary; this file is the whole verifier, with no
// dependencies beyond git, npm and the GitHub CLI (gh), so it can be read in one sitting.
//
//   node release.mjs check [dir]            dir holds exactly the files its SHA256SUMS lists (default: dist)
//   node release.mjs compare <dirA> <dirB>  two builds are the same bytes
//   node release.mjs reproduce [ref]        build ref (default: HEAD) twice from clean clones and compare
//                    [--against <dir>]      ...and compare the result with a third build (a download, say)
//   node release.mjs served [--out <dir>]   download the live site and check it against its own SHA256SUMS
//   node release.mjs attested <file>        was this file built by the release workflow at a pouch-v tag?
//   node release.mjs live                   served, then attested: is the live site a recorded release?
//
// Options: --origin <url> (default https://pouch.bayleaf.dev), --tag pouch-vN (require that
// release, not just any), --keep (reproduce: keep the clones). Exit status: 0 yes; 3 a
// completed lookup says the build matches no release; 1 anything else, including "could
// not find out" (a mismatch, a missing tool, no login, the network).
//
// What each check can and cannot tell you:
// - check, compare, reproduce: plain SHA-256 on your own machine. They trust nothing.
// - served: what this origin sends to this computer now. Another visitor could be sent
//   other bytes; only that visitor checking their own copy would show it.
// - attested: Sigstore (through gh). It proves that GitHub Actions, running the workflow
//   file below at a pouch-v tag of this repository, recorded these bytes in a public log.
//   It does not prove the code is harmless, and it does not stop anyone serving other bytes.
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// The release identity. A verifier pins all three: which repository, which workflow file,
// and that the workflow ran at a tag named pouch-v<number> (RELEASES.md "The publication ritual").
export const REPO = 'bayleaf-ucsc/bayleaf';
export const WORKFLOW = '.github/workflows/pouch-release.yml';
export const TAG = /^pouch-v[0-9]+$/;
// Fulcio writes the workflow and the ref it ran at into the signing certificate's
// Subject Alternative Name, so one pattern says "this workflow, at a release tag".
export const IDENTITY = '^https://github\\.com/bayleaf-ucsc/bayleaf/\\.github/workflows/pouch-release\\.yml@refs/tags/pouch-v[0-9]+$';
const ORIGIN = 'https://pouch.bayleaf.dev';

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const mib = (n) => `${(n / 2 ** 20).toFixed(0)} MiB`;
const fail = (message, status = 1) => Object.assign(new Error(message), { status });

// SHA256SUMS as build.mjs writes it: "<64 hex>  <path>" per line, pouch.html first.
// Paths are checked before anything is read or written under them.
export function parseSums(text) {
  const rows = text.trimEnd().split('\n').map((line) => line.match(/^([0-9a-f]{64})  ([A-Za-z0-9][A-Za-z0-9._/-]*)$/)?.slice(1));
  if (!text.endsWith('\n') || rows.some((r) => !r || r[1].split('/').some((part) => part === '' || part.startsWith('.')))) throw fail('SHA256SUMS is not in the expected format');
  if (rows[0][1] !== 'pouch.html' || new Set(rows.map((r) => r[1])).size !== rows.length) throw fail('SHA256SUMS must list pouch.html first and every path once');
  return rows.map(([sha, path]) => ({ sha, path }));
}

const walk = (dir, rel = '') => readdirSync(join(dir, rel), { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(dir, `${rel}${e.name}/`) : [`${rel}${e.name}`]));

// The build's label, as the trust panel shows it: "<12 hex of the commit> <its date>".
export const buildLabel = (html) => html.toString('utf8').match(/<code id="build-id">([^<]*)<\/code>/)?.[1] ?? 'unknown';

// A directory is a build when it holds what its SHA256SUMS lists, byte for byte, and
// nothing else. `sums` (the SHA-256 of SHA256SUMS itself) then names the whole build:
// two builds with the same `sums` are the same bytes in the same paths.
export function check(dir) {
  const text = readFileSync(join(dir, 'SHA256SUMS'), 'utf8');
  const rows = parseSums(text);
  let bytes = 0;
  for (const { sha, path } of rows) {
    if (!existsSync(join(dir, path))) throw fail(`${dir}: ${path} is listed in SHA256SUMS but missing`);
    const b = readFileSync(join(dir, path));
    if (sha256(b) !== sha) throw fail(`${dir}: ${path} does not match SHA256SUMS`);
    bytes += b.length;
  }
  const listed = new Set(rows.map((r) => r.path));
  const extra = walk(dir).filter((p) => p !== 'SHA256SUMS' && !listed.has(p));
  if (extra.length) throw fail(`${dir}: not listed in SHA256SUMS: ${extra.join(', ')}`);
  return { dir, sums: sha256(text), html: rows[0].sha, files: rows.length, bytes, label: buildLabel(readFileSync(join(dir, 'pouch.html'))) };
}

const describe = (b) => `${b.dir}\n  build ${b.label}; ${b.files} files, ${mib(b.bytes)}\n  pouch.html sha256 ${b.html}\n  SHA256SUMS sha256 ${b.sums}`;

export function compare(dirA, dirB) {
  const a = check(dirA), b = check(dirB);
  if (a.sums !== b.sums) {
    const rowsA = parseSums(readFileSync(join(dirA, 'SHA256SUMS'), 'utf8')), rowsB = new Map(parseSums(readFileSync(join(dirB, 'SHA256SUMS'), 'utf8')).map((r) => [r.path, r.sha]));
    const differing = rowsA.filter((r) => rowsB.get(r.path) !== r.sha).map((r) => r.path);
    const onlyB = [...rowsB.keys()].filter((p) => !rowsA.some((r) => r.path === p));
    throw fail(`Builds differ (${a.label} and ${b.label}).\n  different or only in ${dirA}: ${differing.join(', ') || 'none'}\n  only in ${dirB}: ${onlyB.join(', ') || 'none'}`);
  }
  return [a, b];
}

// Two clean builds: each from its own fresh clone (no node_modules, no dist, no
// download cache carried over), at different path depths so a path that leaked into
// the output would show. Same machine and same toolchain, though: the release
// workflow adds a second operating system (RELEASES.md "Reproducible build").
export function reproduce(ref = 'HEAD', { keep = false, against } = {}) {
  const here = dirname(fileURLToPath(import.meta.url));
  const git = (args, cwd = here) => execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();
  const top = git(['rev-parse', '--show-toplevel']), commit = git(['rev-parse', `${ref}^{commit}`]);
  if (ref === 'HEAD' && git(['status', '--porcelain', '--', '.'])) console.log('Note: uncommitted changes in pouch/ are not part of this check; it builds the commit.');
  const root = mkdtempSync(join(tmpdir(), 'pouch-reproduce-'));
  const run = (cmd, args, cwd) => { if (spawnSync(cmd, args, { cwd, stdio: ['ignore', 'ignore', 'inherit'] }).status !== 0) throw fail(`${cmd} ${args.join(' ')} failed in ${cwd}`); };
  try {
    const builds = ['a', 'b/deeper/nested'].map((name) => {
      const clone = join(root, name);
      mkdirSync(dirname(clone), { recursive: true });
      run('git', ['clone', '--quiet', '--no-checkout', top, clone], root);
      run('git', ['checkout', '--quiet', '--detach', commit], clone);
      console.log(`Building ${commit.slice(0, 12)} in ${clone} (npm ci, node build.mjs) ...`);
      run('npm', ['ci', '--no-audit', '--no-fund'], join(clone, 'pouch'));
      run(process.execPath, ['build.mjs'], join(clone, 'pouch'));
      return join(clone, 'pouch/dist');
    });
    const [a] = compare(builds[0], builds[1]);
    console.log(`Reproducible: two clean builds of ${commit} are the same bytes.\n${describe(a)}`);
    if (against) { compare(builds[0], against); console.log(`Matches ${against}.`); }
    if (keep) console.log(`Kept: ${root}`);
    return a;
  } finally { if (!keep) rmSync(root, { recursive: true, force: true }); }
}

// What the origin sends this computer now: SHA256SUMS, then every file it lists.
export async function served({ origin = ORIGIN, out } = {}) {
  const dir = out ? resolve(out) : mkdtempSync(join(tmpdir(), 'pouch-served-'));
  // A stale file from an earlier download would fail the final check, so start empty.
  if (out && existsSync(dir) && readdirSync(dir).length) throw fail(`${dir} is not empty: give --out a new directory`);
  const get = async (path) => {
    const r = await fetch(`${origin}/${path}`, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(120000) });
    if (!r.ok) throw fail(`${origin}/${path}: HTTP ${r.status}`);
    return Buffer.from(await r.arrayBuffer());
  };
  try {
    const sums = await get('SHA256SUMS');
    const rows = parseSums(sums.toString('utf8'));
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'SHA256SUMS'), sums);
    const queue = [...rows];
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let row; (row = queue.shift());) {
        mkdirSync(dirname(join(dir, row.path)), { recursive: true });
        writeFileSync(join(dir, row.path), await get(row.path));
      }
    }));
    const build = check(dir);
    // "/" is the address people open; it must be the same page.
    if (sha256(await get('')) !== build.html) throw fail(`${origin}/ is not the pouch.html that SHA256SUMS lists`);
    return { ...build, origin };
  } finally { if (!out) rmSync(dir, { recursive: true, force: true }); }
}

// Ask the public record about one file (any file of a build, or its SHA256SUMS).
// gh fetches the Sigstore bundle GitHub stores for this digest and verifies it: the
// signature, the Fulcio certificate chain, the Rekor inclusion proof, and that the
// certificate names REPO, IDENTITY and a GitHub-hosted runner. Only the certificate
// fields are trusted here: they come from GitHub's OIDC token, not from anything the
// workflow could write.
//
// Three outcomes, kept apart: { ok: true, ... } the record covers this file;
// { ok: false, why } a completed lookup says it does not; and a thrown error (exit 1)
// when the question could not be answered (no gh, no login, no network), which is
// "unknown", never "no release".
export function attested(file, { tag } = {}) {
  if (tag && !TAG.test(tag)) throw fail(`Not a Pouch release tag: ${tag}`);
  const digest = sha256(readFileSync(file));
  const gh = (args) => {
    const r = spawnSync('gh', args, { encoding: 'utf8', maxBuffer: 2 ** 26 });
    if (r.error) throw fail(`The GitHub CLI (gh) is needed for this check: ${r.error.message}`);
    return { status: r.status, out: r.stdout, said: (r.stderr || r.stdout).trim().split('\n').filter(Boolean).pop() ?? `gh exited ${r.status}` };
  };
  const unknown = (what, r) => fail(`Could not ${what}, so whether this is a release is unknown (not "no release"): ${r.said}`);
  // 1. Does GitHub hold any attestation for this digest? 404 is a completed "no".
  const stored = gh(['api', `repos/${REPO}/attestations/sha256:${digest}`, '--jq', '.attestations | length']);
  if (stored.status !== 0 && !/HTTP 404/.test(stored.said)) throw unknown('ask GitHub for attestations', stored);
  if (stored.status !== 0 || stored.out.trim() === '0') return { ok: false, why: `GitHub holds no attestation in ${REPO} for sha256 ${digest}` };
  // 2. Does one of them verify under the release identity? gh reports a policy or
  // signature mismatch as "verifying with issuer ..."; anything else did not complete.
  const identity = tag ? ['--cert-identity', `https://github.com/${REPO}/${WORKFLOW}@refs/tags/${tag}`] : ['--cert-identity-regex', IDENTITY];
  const verify = gh(['attestation', 'verify', file, '--repo', REPO, ...identity, '--deny-self-hosted-runners', '--format', 'json']);
  if (verify.status !== 0) {
    if (!/verifying with issuer|no attestations found/.test(verify.said)) throw unknown('verify the attestation', verify);
    return { ok: false, why: `attestations exist for sha256 ${digest}, but none was signed by ${WORKFLOW} at ${tag ?? 'a pouch-v tag'} on a GitHub-hosted runner` };
  }
  const [first] = JSON.parse(verify.out);
  const cert = first.verificationResult.signature.certificate;
  const release = cert.sourceRepositoryRef.slice('refs/tags/'.length);
  if (!TAG.test(release)) return { ok: false, why: `signed at ${cert.sourceRepositoryRef}, not a release tag` };
  // 3. The tag's commit must be in main's history: a tag on a side branch, carrying
  // any workflow body it likes, is not a release. GitHub's compare API answers from
  // the repository as it stands now; 404 means the repository does not know the commit.
  const where = gh(['api', `repos/${REPO}/compare/${cert.sourceRepositoryDigest}...main`, '--jq', '.status']);
  if (where.status !== 0 && !/HTTP 404/.test(where.said)) throw unknown(`check that ${release} is on main`, where);
  if (where.status !== 0 || !['ahead', 'identical'].includes(where.out.trim())) return { ok: false, why: `commit ${cert.sourceRepositoryDigest} of ${release} is not in main's history` };
  // 4. Not part of the verdict: is the GitHub release there, with the bundle people
  // need for the cosign route? A workflow run interrupted between attesting and
  // publishing leaves the record without it (RELEASES.md "The publication ritual").
  const assets = gh(['release', 'view', release, '--repo', REPO, '--json', 'assets', '--jq', '[.assets[].name] | join(" ")']);
  const published = assets.status !== 0 ? (/release not found|HTTP 404/.test(assets.said) ? 'missing' : 'not checked') : assets.out.split(/\s+/).includes(`${release}.sigstore.json`) ? 'yes' : 'incomplete';
  return { ok: true, release, commit: cert.sourceRepositoryDigest, run: cert.runInvocationURI, published,
    logged: first.verificationResult.verifiedTimestamps?.map((t) => `${t.timestamp} (${t.uri})`).join(', '),
    logIndex: first.attestation?.bundle?.verificationMaterial?.tlogEntries?.[0]?.logIndex };
}

const describeRelease = (r) => `  release ${r.release}, commit ${r.commit} (in main's history)\n  workflow run ${r.run}\n  logged ${r.logged}${r.logIndex ? `, Rekor log index ${r.logIndex}` : ''}`
  + ({ missing: `\n  Note: the attestation exists, but there is no GitHub release ${r.release} (rerun the workflow's release job).`,
    incomplete: `\n  Note: GitHub release ${r.release} lacks ${r.release}.sigstore.json (the cosign route needs it).`,
    'not checked': `\n  Note: could not check that GitHub release ${r.release} exists.` }[r.published] ?? '');
const NO_RELEASE = 'This build matches no release: no Sigstore attestation from the release workflow at a pouch-v tag covers it.\nTreat it as an unreleased preview (RELEASES.md "When the served build matches no release").';

async function main(argv) {
  const flags = {}, args = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--keep') flags.keep = true;
    else if (['--origin', '--tag', '--out', '--against'].includes(argv[i])) flags[argv[i].slice(2)] = argv[++i];
    else if (argv[i].startsWith('--')) throw fail(`Unknown option ${argv[i]}`);
    else args.push(argv[i]);
  }
  const [command, ...rest] = args;
  if (command === 'check') console.log(`Matches its SHA256SUMS, with nothing extra.\n${describe(check(rest[0] ?? 'dist'))}`);
  else if (command === 'compare' && rest.length === 2) console.log(`Same bytes.\n${describe(compare(rest[0], rest[1])[0])}`);
  else if (command === 'reproduce') reproduce(rest[0], flags);
  else if (command === 'served') { const b = await served(flags); console.log(`${b.origin} serves exactly what its SHA256SUMS lists (to this computer, now).\n${describe({ ...b, dir: flags.out ?? b.origin })}`); }
  else if (command === 'attested' && rest.length === 1) {
    const r = attested(rest[0], flags);
    if (!r.ok) throw fail(`${NO_RELEASE}\n  (${r.why})`, 3);
    console.log(`Attested: ${rest[0]} was built by ${WORKFLOW} at a release tag.\n${describeRelease(r)}`);
  } else if (command === 'live') {
    // Download once, keep SHA256SUMS long enough to ask about it: attesting the
    // checksum file covers every file it lists, since `served` has checked each one.
    const dir = mkdtempSync(join(tmpdir(), 'pouch-live-'));
    try {
      const b = await served({ ...flags, out: dir });
      console.log(`${b.origin} serves exactly what its SHA256SUMS lists (to this computer, now).\n${describe({ ...b, dir: b.origin })}`);
      const r = attested(join(dir, 'SHA256SUMS'), flags);
      if (!r.ok) throw fail(`${NO_RELEASE}\n  (${r.why})`, 3);
      if (!r.commit.startsWith(b.label.split(' ')[0])) throw fail(`The page says it was built from ${b.label}, but the attestation names commit ${r.commit}`);
      console.log(`It is a recorded release.\n${describeRelease(r)}`);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  } else throw fail(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(5, 17).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
}

// realpath: reached through a symlink, a plain path comparison would skip main() and exit 0 having checked nothing.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).catch((e) => { console.error(e.status ? e.message : e); process.exit(e.status ?? 1); });
}
