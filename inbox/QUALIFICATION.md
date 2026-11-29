# Inboxes qualification

**Historical adapter evidence:** Nanobot was retired on 2026-11-04. Its pins,
tests and managed-client gaps in the evidence describe the dated qualification only, not
a currently supported surface or an outstanding release obligation.

Community qualification and reproduction. Authenticated campus community access is
authorized for HTTP and receive-only email, including optional creation-only DKIM
domain restrictions. Remaining tests are accepted limitations, not access gates. Contract:
[DESIGN.md](DESIGN.md). Deployment, provenance and recovery:
[OPERATIONS.md](OPERATIONS.md). Remaining work: [TODO.md](TODO.md).

See [community release evidence](evidence/community-release.md) for the launch baseline, dated observations and historical adapter qualifications. The live status and effective limits are reported by `/docs/inboxes.md` and `GET /inboxes/limits`.

## Reproduction

Commands run from repository root unless shown. Local harnesses use synthetic
data; live commands require explicit authorization and private environment
credentials. Put generated evidence in a private external `$EVIDENCE` directory,
never tracked report paths. Preserve source/verifier hashes with each new result.

```sh
npm --prefix inbox test
npm --prefix api run test:inboxes
npm --prefix api run test:inboxes-e2e
npm --prefix api run test:inbox-stream
npm --prefix api run test:user-retention
npm --prefix api run test:docs
node inbox/qualification/retirement-check.mjs
node inbox/qualification/recovery-check.mjs
node inbox/qualification/cleanup-bench.mjs --only integrated-ttl-events,stuck-delete-fairness --json "$EVIDENCE/cleanup.json"
node inbox/qualification/mime-bench.mjs --tier workerd --only near-limit-attachment,near-limit-text-unicode-qp,qp-soft-break-bomb,many-empty-parts-1m --json "$EVIDENCE/mime.json"
```

Latest pre-cleanup quota suite: receiver **140 passed, two optional importer
checks skipped**; API E2E **99 checks**; stream **19/19**. Latest adapter release:
OpenCode **31/31**, Nanobot suite and parent installer **8/8**. These are recorded
results, not a claim that all commands ran during documentation consolidation.
Optional legacy compatibility: install pinned packages externally, set
`HAR_VALIDATOR_MODULE` to `har-validator/lib/promise.js` and
`HAR_IMPORTER_MODULE` to `insomnia-importers/dist/src/importers/har.js`, then run
the inbox suite. Without them the two cases skip. DKIM research matrix/tripwire:
`npm --prefix inbox/research test`; live-DNS specimen files stay outside the repo.

Authorized live recipes (ordinary owner key in `BAYLEAF_API_KEY`, never arguments):

```sh
node api/scripts/qualify-inbox-stream.mjs --live --wait-ttl
node api/scripts/qualify-inbox-export.mjs --live
node inbox/qualification/sse-edge-cases.mjs --live
node inbox/qualification/hosted-client-live.mjs --live
# Explicit CLOUDFLARE_ACCOUNT_ID required; deploy/test/delete temporary Worker:
node inbox/qualification/resource-staging.mjs --deploy-test-delete --output "$EVIDENCE/resources.json"
node inbox/qualification/resource-staging-followup.mjs --deploy-test-delete --output "$EVIDENCE/resources-cpu.json"
```

Review each harness's bounds before execution. Resource follow-up enables
observability only on its disposable producer, uses exact-service telemetry and
trace handshake, gates large requests on a tiny CPU control, and deletes exact
resources in finalization. Keep a >=10-minute shell budget; if interrupted,
confirm exact-name cleanup rather than assuming an immediate list is consistent.
SMTP prerequisites, routing evidence and retry protocol live in
[OPERATIONS.md](OPERATIONS.md#isolated-smtp-fixture) and the
[SMTP runbook](qualification/smtp-runbook.md). No HTTP result qualifies SMTP.
