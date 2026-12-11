---
source-skill: bayleaf-ops-router
description: Choose, build, review and land a formal-verification or property-testing pass on a BayLeaf service, from target selection to public issue, fix PR and deploy.
status: rough
last-reviewed: 2026-11-29
---

# Formal Verification Pass

## When to use

A request to verify, model-check or property-test part of BayLeaf, to check a
security or deletion claim in a DESIGN.md or code comment, or to pick the next
FV target. Load `fv-toolchain-technique` (via `practice-index`) for tool
installs, invocation and output reading; this playbook owns BayLeaf targets,
gates and workflow. Read the service's `AGENTS.md` and `DESIGN.md` first: the
model checks their claims.

## Target selection

1. Rank by: wrong model cheap, right model likely to find a real bug, claim
   users rely on (deletion, retirement, "BayLeaf cannot read").
2. Write the claim as a theorem in one sentence. Run the code on the inputs it
   quantifies over before choosing a tool. Stop here if that finds the bug.
3. Pick the instrument by shape: pure function, property test with an
   independent oracle; await-interleaved storage (D1 batches, R2 puts,
   Durable Object awaits), Quint/TLC or Alloy 6; protocol, ProVerif first,
   CryptoVerif only with upstream HPKE results as assumptions. Lean/Dafny only
   for a pinned file marked as such in its header.
4. **[HUMAN GATE]** Adam approves the target and the adversary before modelling
   effort starts.

## BayLeaf map

Done (models are reproducible; read their README "does not show" first):

| Target | Instrument | Location | Outcome |
|---|---|---|---|
| `bucketKey`, `address`, campus matching | fast-check vs ipaddr.js and legacy impl | `api/scripts/test-ip.mjs` (`npm run test:ip`) | #181: throw, mapped-IPv6 bucket collapse; fixed |
| Sealed / Tinfoil EHBP, credential-holding relay | ProVerif 2.05 | `api/fv/ehbp-proverif/`, `api/fv/evidence/2026-11-29-tinfoil-state-audit.md` | #182: docs revised; secrecy holds iff upstream stateless per credential |
| Rooms capability and owner authority | Alloy 6.2 | `rooms/fv/alloy/` | #183: late `Room.create` resurrection; fixed in #184 |
| Inboxes storage, quota, sweep | Quint 0.35 + TLC | `inbox/fv/quint/` | #186: H1 lost ack, H2 false 5.1.1, H3 midnight cap; fixed in #187 |
| Chat retention cleanup enumeration | Hypothesis ground-truth oracle | `chat/test_retention_cleanup.py` (RetentionPropertyTests) | #185: non-uniform duplicate rule; made uniform |

Candidates (unranked; re-rank with step 1):

- Rooms `updateRoom` (`rooms/worker/src/index.js`): D1 and object views of
  `expires_at` diverge if the object update fails. Extend `rooms.als`.
- Sealed composition: CryptoVerif of the export-derived response layer,
  importing upstream HPKE results; covers nonce reuse under replay (ProVerif M3
  blind spot).
- `insideSandboxDirs` (`api/src/grants.ts`): lexical decoded-path check for
  app-token folders. Property test with a path-normalization oracle.
- Telemetry `validate` (`telemetry/src/validate.js`): recursion and bounds on
  untrusted input. Property test: never throws, bounded output.
- Probe `checkStream` (`chat/probe/index.mjs`): verdict invariant under
  re-chunking of the same SSE bytes. Property test.
- Tinfoil questions only the vendor can answer: listed in the state audit.
  Re-audit at each new attested router release instead of re-asking.

## Faithfulness checklist

- [ ] Adversary at full power. For Sealed: BayLeaf is the network, holds every
      `tk_` and the pool key, knows `pkS`, originates sessions, deploys anything.
- [ ] Every value's real secrecy matches the spec (public salt public).
- [ ] Both directions and all cross-request upstream state modelled, or listed.
- [ ] Each `await` a scheduling point; D1 batch atomic; R2 put = issue + land;
      Durable Object eviction loses memory only; JS clock = SQL clock + skew.
- [ ] Spec and code cited `file:line` at a pinned commit; vendor sources pinned
      by attested release (Sigstore cert, Rekor index), not HEAD.
- [ ] "What this does not show" written before results are cited.
- [ ] An independent reviewer agent checked the model against the primary spec
      and code. Medium-model proofs that compile are leads, not evidence.

## Evidence checklist

- [ ] Mutation: each property fails on a deliberate break; each fix half,
      reverted alone, fails exactly its own test.
- [ ] Non-vacuity witnesses bound to the same entity, in order.
- [ ] Coverage witnesses that must be violated (simulation).
- [ ] Each counterexample: deterministic replay, plain story, code lines,
      realism and likelihood, escalation or not.
- [ ] `run.sh` clears stale outputs, bounds time, exits nonzero on tool error
      or missing verdict, enforces expected verdicts.
- [ ] Versions, commit, runtime, verbatim results in README.
- [ ] No leftover processes or TLC checkpoints.

## Layout

`<service>/fv/<tool-or-topic>/`: model, `run.sh`, `README.md` (assumptions,
results table, counterexample readings, does not show, reproduce),
`SKILL-NOTES.md` (portable tool lessons; promote to `fv-toolchain-technique`).
Dated vendor or source audits go in `<service>/fv/evidence/`. Generated output
(`out/`, `traces/` unless cited) is gitignored. Property tests live beside the
service's tests under its existing `npm run test:*` or `unittest` command.

## Workflow

1. Model at the pre-fix commit. Keep the as-built model; add the fix behind a
   constant (`FIXED`) or separate transitions so both reproduce.
2. Open a public issue per finding: summary, root cause with lines, likelihood,
   what it does not grant, and a "How this was found" section naming the
   method, scope, what held, and process lessons. **[HUMAN GATE]** Adam approves
   publishing before `gh issue create`.
3. Fix: change `DESIGN.md` first, then code, then regression tests that drive
   the exact interleaving (SQL latches, skewed clocks), then the model.
4. Run the service suite and the mutation check. **[HUMAN GATE]** Deploy
   approval; deploy first, smoke against production, record the version.
   Jobs that delete data (Chat retention) wait for the next scheduled run
   unless Adam asks for an ad hoc or dry run.
5. PR: "Already deployed" with version and smoke result; commits keep the model
   as first delivered separate from the fix. Follow `pr-babysitting-technique`.
   CodeRabbit gates (Greptile is no longer used). Bot findings on runners and witnesses
   are substantive (loose witnesses, zero exit on failure): fix them.
6. If a bot is out of credits, merge on the existing review with a note in the
   PR, then schedule a late-findings check (automation tools) rather than
   polling.
7. Close the issue with commit, deploy version, and the honest numbers (lines
   added, runtime, mutation table). Do not claim line savings.

## Recording

One coherent commit per finding (`fix:` with model, or `docs:` for model-only
or claim corrections), squash-merged through the PR. Add a dated line to
`evidence/formal-verification.md`. Promote reusable tool lessons from
`SKILL-NOTES.md` into `fv-toolchain-technique`, not into this playbook. Never
commit or push without explicit approval.
