# API history through 2026-12-22

Collected from the API agent guide and security exhibit. Dates refer to the original observations.
Use [current procedures](../AGENTS.md) for operations and
[allowance rollback](../ALLOWANCES.md#rolling-back) for recovery.

## TLS endpoint checks

On 2026-12-02 direct OpenSSL probes negotiated TLS 1.3 `X25519MLKEM768`
with the API, Chat, Sandboxes and Chat's public DigitalOcean ingress.
`cilogon.org`, `api.daytona.com` and `api.tavily.com` negotiated classical
TLS 1.3 but failed when offered only `X25519MLKEM768`. These probes covered
public endpoints only. Production Worker and origin connections negotiate
independently. See [Cloudflare's hybrid TLS coverage](https://developers.cloudflare.com/ssl/post-quantum-cryptography/pqc-cloudflare-products/).

## Provider checks

Eight concurrent first uses produced seven `Discarding redundant` cleanups
and one surviving provider key. Commit `277ed95` regressed catch-all healing;
`npm run test:grants` covers it.

On 2026-07-29 (#25), Mantle listed closed models including claude-haiku-4-5,
gpt-5.4/5.6, grok-4.3 and palmyra-vision without a weights field. The GPT-5.x
entries allowed only `default` and `provider_data_share`. After granting IAM
permission and setting the personal account's Mantle mode to `none`, gpt-5.4
became unavailable (400 on invocation) and gpt-oss-120b still served (200).
Claude Haiku and Grok illustrate why the retention filter alone was insufficient.

## Sealed measurements

What the Worker sees at request time:

- Non-streaming: `X-Tinfoil-Usage-Metrics: prompt=,completion=,total=,model=`.
  Note `model=` is present *even though EHBP encrypted `model` in the request
  body*, so the relay learns which model ran without decrypting anything.
- Streaming: nothing at all (Workers drops trailers).
- As measured 2026-07-29, neither carried dollars. Re-observed 2026-10-22: the
  non-streaming header now also includes `cost_usd=` and cached/uncached prompt
  token counts (see `DECISIONS.md`). Keyed allowances now settle from the billing counter.

Billing API measured 2026-07-29:

```
GET /api/billing/usage?time=<window>     # org admin key
```

One call returns org-wide spend broken down **per key, then per model**, with
`cost` in dollars. Windows: `5m, 15m, 30m, 1h, 24h, today, 7d, 30d, 60d, 90d,
180d, 365d, 3mo, 6mo, 12mo, all`. Measured properties:

- **Includes streaming.** Verified: a streamed request moved `tokens_used` by
  exactly its reported total (3587 -> 3849) and `requests` 24 -> 25.
- **Reconciles fast.** Already correct at the first poll, 6s after the request.
  Not bisected below that.
- **`keys` is indexed by key NAME.** With per-user keys named after the user,
  this response *is* a per-user dollar table with no local join. This is a
  concrete payoff of the decision to allow the email in the key name.
- `POST /api/billing/usage/key?time=<window>` with `{"key":"tk_..."}` gives the
  same for a single key, if per-user granularity is ever needed on demand.

History of the legacy count: the keyed limit was raised from 100 to 500 on
2026-09-29 after a representative GLM-5.3 agentic task used 91 requests and cost
$1.88. At that observed average, 500 requests would cost about $10.33, not the
standard lane's then $5 daily budget. This was deliberate agentic-task headroom,
not dollar-denominated enforcement.

Established 2026-12-11 ([billing evidence](2026-12-11-tinfoil-billing-settlement.md)):
a deleted key vanishes from every billing view, org totals included, and a cost
appears 0.3–3 s after the response ends, streaming or not. Not yet established:
Admin API rate limits, and billing delay under load or for long generations.

The proposed D1 reading cache and separate billing Worker were never built.
Cloudflare scopes secrets per Worker, so a cron in the same Worker would still
leave admin authority on the request path. Issue #194 instead used one cursor
per key in the account Durable Object.

In December, the Campus Pass cache-count redaction was reversed
(`fv/evidence/2026-11-29-tinfoil-state-audit.md`, recommendation 3).

### Original enablement record

Sealed launched with per-user keys and a subprocessor disclosure. BayLeaf
deferred dollar limits and dropped the proposed policy endpoint.

1. **Per-user Tinfoil keys: DONE (migration `0005`).** One Tinfoil key per user
   email, minted on **first use of the lane** and stored in `tinfoil_key`, so
   usage is attributable per user and BayLeaf can meter each user (a per-user
   RPD limit, or with `ALLOWANCES_ENABLED` on, settlement by that key's
   billing counter).
   Campus Pass has no email and so shares `CAMPUS_SEALED_KEY`,
   mirroring `CAMPUS_POOL_KEY`; pool credentials live in env and are therefore
   not healable from the request path.

   **The email may appear in the Tinfoil
   key name** (2026-07-29): the line being defended is that *data* is opaque to
   the provider, not that identity or metadata is. If that ever changes, apply
   the same policy to OpenRouter in the same pass rather than treating the lanes
   differently. And **the admin credential is accepted on the inference path**
   (2026-07-29), reversing an earlier "mint at provisioning time only" stance:
   minting at token issuance would let a Tinfoil outage block signup and would
   issue Sealed credentials to users who never touch the lane. The mitigation is
   that `tinfoil.ts` exports no key-enumeration function, so a compromised
   request path can mint and delete but not read other users' credentials.
   Note this makes `TINFOIL_ADMIN_KEY` more dangerous than
   `OPENROUTER_PROVISIONING_KEY`: Tinfoil re-reveals secrets on read, so a leak
   of the admin key exposes every user's inference credential.
2. **Dollar-denominated spend enforcement: DEFERRED (2026-10-05); built behind
   `ALLOWANCES_ENABLED` by issue #194** (keyed accounts in part 2, Campus Pass
   in part 3), which supersedes the earlier analysis while the flag is on. See
   `SEALED-SPEND-LIMITS.md` and issue #82. The 2026-10-05 reasoning: a daily
   controller would need durable policy, accounting lineage, rollover/recovery
   coordination, and verified provider semantics. With the flag off the lane
   still uses `SEALED_RPD_LIMIT` alone, so exposure is constrained by request
   count rather than by a dollar budget. With it on, `INFERENCE_CONCURRENCY`
   caps requests in flight, but, as predicted, does not by itself establish a
   dollar overshoot bound: a meter can end over its limit by what admitted
   requests cost.
3. **`/sealed/policy`: DROPPED as a prerequisite.** The original plan was to
   publish the C1–C6 rubric plus a pinned enclave measurement allowlist. The
   reason it was dropped is that a BayLeaf-served trust policy is circular: the
   guarantee is carried entirely by the client, and Tinfoil's verifier already
   checks SEV-SNP hardware, Sigstore source provenance against a pinned config
   repo, runtime measurement, and HPKE key binding. The legacy client refused
   the five tested bundle mutations. That evidence predates V3. A client
   that skips verification gets none of the guarantee
   no matter what we publish. Pinning is a client-side obligation we can neither
   enforce nor usefully substitute for. Revisit only when there is a mechanical
   consumer of an accepted-measurement policy; issue #62 is the first plausible
   one.
4. **Tinfoil subprocessor disclosure: DONE and live.** `PRIVACY.md`
   identifies the content and metadata boundaries, and the GitHub Pages revision
   is published at `https://github.com/bayleaf-ucsc/bayleaf/blob/main/PRIVACY.md`.

## Allowances

**Status: enabled in production 2026-12-12 (Worker `ae25e779`), parts 1 to 4,**
with every per-user OpenRouter key swept to the $50 weekly breaker (two
deliberately lower $1/day keys excepted) and `CAMPUS_ALLOWANCE_SECRET` set.
Keyed standard and Sealed settlement and `/usage` meters are production-verified;
Campus Pass meters and the dashboard cards are not yet observed live. Evidence:
[rollout record](2026-12-12-allowances-rollout.md).

Deployed 2026-12-12 (Worker `b95ccf7a`, PR #205) and production-verified: a
keyed request's cost reached `/usage` about 94 s later with no further request
(evidence file, "Follow-up"). Before that, the read ran 2 s after completion, so each cost landed at the
key's *next* request. Keyed Sealed (4 s, `waitUntil`) and Campus Pass (cost
read from the response) are unchanged.

## Service rollout

- 2026-09-17: bounded preview pilot. API/plugin upstream headers shipped
  October 8, wrapper revision 2 October 27. See [preview evidence](../PREVIEWS.md)
  for dufs, code-server OOM at 1 GiB and terminal success at 4 GiB. Four-hour
  soak and full browser compatibility remained unverified. Chat used wrapped
  Lathe 0.31.0; isolated public/private tests and production tool smoke passed.
  See [Chat design](../../chat/DESIGN.md).
- 2026-09-29: grants enabled (one hour), named tokens and standard backends.
  Maximum raised to 30 days November 2 for CI secrets.
- 2026-10-03: browser sandbox enabled; October 6 introduced 24-hour links;
  dashboard moved October 8. The October 6 reaper dry run found six candidates
  among eight machines. October 27 added the exact probe exemption
  (`07a68672-382c-4cff-9e3d-9f55f12794f2`).
- 2026-10-13: both grant tables empty before migration 0016.

Production version `a923004f-c34b-4876-ab72-a433fe08f420` passed real Clef/Clef Flash,
Gemma 4 token inference, wrong-slot/fallback policy denial and exact grant cleanup.
Production dashboard create/revoke and explicit two-model consent with S256 PKCE
exchange passed after human login; see `DECISIONS.md` for evidence and smoke scripts.

- 2026-10-18 Pacific: account reaper deployed first in dry-run mode, then enabled
with explicit approval as `USER_RETENTION_MODE=delete`;
SELECT-only production qualification found zero candidates among 122 accounts,
none of which predated the 18-month cutoff. A scheduled invocation has not yet
been verified. See the version and qualification snapshot in `RETENTION.md`.

- 2026-10-21: Inboxes pilot-owner restriction cleared. Diagnostics qualification
  covered UCSC owner login, both views, private handoff and real non-owner
  denial on synthetic resources.
- 2026-10-24: `@ucsc` network alias, Desktop and computer-use v1 deployed.
- 2026-11-01: HF gateway deployed. CollabMD retired November 4.
- 2026-11-10: scoped grants (`1a104f1d-2541-4dd5-aebf-0f11da29229f`) and
  inbox scopes (`6daf7666`). November 11 added sandbox folders
  (`ee81bde1-12cf-4344-b4c3-541bbea6a500`) and campus Rooms
  (API `70e0ea4b`, Rooms `3a399ca6`).
- 2026-11-11: decision media (`9d290e2c-00f8-4c2e-a51f-a628d5d6470b`) passed
  ordinary-key images, scoped audio/video and off-campus keyless denial.
  Positive campus media remained unverified.
- 2026-11-16: prefilled links (`2bbd4680`).
- 2026-11-28: hosted OpenChamber retired (API `74b94721`, Sandboxes `d3711627`,
  plugin `d4f8ae0`).
