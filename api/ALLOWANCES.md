# Inference allowances

**BayLeaf is the system of record for inference allowances; provider caps are
circuit breakers** (issue #194, with `ALLOWANCES_ENABLED` `"true"`). Each
account has one dollar allowance shared by standard (OpenRouter) and Sealed
(Tinfoil) inference: a 5-hour session from the first admitted request, a week
from Monday 00:00 America/Los_Angeles (`ACCOUNT_SESSION_USD`,
`ACCOUNT_WEEKLY_USD`), and at most `INFERENCE_CONCURRENCY` requests in flight.
The meters live in the account's `AccountAllowance` Durable Object
(`src/allowances.ts`), not in D1 and not in a provider cap. A request is admitted
while neither meter is used up and settled after its response ends by the change
in the provider key's lifetime spend counter. App
tokens and sandbox credentials draw on their owner's meters. Expiring resets,
granted by operators and redeemed only by the person, live in D1
(`quota_resets`, "Allowance resets" below). The dollar values are uncalibrated
placeholders and may change. Do not add a per-key D1 limit column: the meters
are per account and already have one home.

Apply migrations 0025 and 0026 before deploying. See [rollout evidence](evidence/2026-12-12-allowances-rollout.md).
Admission precedes settlement. Concurrency limits requests in flight; it cannot
bound dollar overshoot from admitted requests and costs that post late.

## Rolling back

Turning allowances off takes two steps. Never use
`wrangler rollback` for either.

1. Set `ALLOWANCES_ENABLED` to `"false"` in `wrangler.jsonc` and deploy current
   `main` (PR #209, main `323bf16`, Worker `bd693a32`, or later, with migration
   0026 applied). Keep such a version deployed for as long as the flag is off:
   only these versions record that it was off (D1 `allowance_epoch`), which
   re-enabling needs.
2. Restore the legacy OpenRouter caps: in the same flag-off deployment, set
   `SPENDING_LIMIT_DOLLARS` to `"5.0"` and `SPENDING_LIMIT_RESET` to `"daily"`
   (stamped on newly minted or healed keys), then reverse-sweep existing $50
   weekly per-user keys with [the reverse sweep](#provider-caps).
   The sweep changes only keys matching an active D1 row and
   leaves the keys it skips at their existing caps: keys still attached to
   revoked rows (revoking and reissuing a BayLeaf token keeps the provider keys)
   are listed as SKIP and keep the $50 weekly cap until changed by hand.

With the flag off, #209 or later keeps each account's session and week totals;
an account alarm processing a due read while the flag is off discards the
account's pending reads and key cursors.

### Re-enabling

First confirm the flag-off epoch was recorded. The write is
best effort: flag-off keyed requests attempt it in the background, and the
hourly cron also attempts it after service-session cleanup succeeds. From
`api/`:

```bash
npx wrangler d1 execute bayleaf-keys --remote \
  --command "SELECT disabled_seen_at FROM allowance_epoch WHERE id = 1"
```

`disabled_seen_at` is in Unix milliseconds. If the query fails, the row is
missing, or `disabled_seen_at` is not later than the flag-off deploy, leave the
flag off and check again. Without a newer epoch, an account that retains an old
cursor can be charged flag-off spend by a later settlement.
Then allow about 90 s after the last flag-off OpenRouter response
finishes, and set the flag back on (restoring the weekly breaker defaults and
forward-sweeping keys if returning to the rollout configuration) and deploy.
The 90 s is BayLeaf's normal delay before reading the counter, not a guarantee
that every cost has posted. The first keyed admission that sees the newer epoch
clears the account's cursors and pending reads, and each key is then baselined
before its own next admitted request is forwarded. That baseline excludes flag-off cost already visible in
the provider's counter; cost posted later can still be charged.

**Why older versions are unsafe.** Versions before #209 record no flag-off
epoch, so flag-off spend can be charged to the meters. On #205 to #208
(`b95ccf7a`, `49467f13`, `c7a27b8c`) a pending OpenRouter read can charge it
even while the flag is off. On any version with account meters before #209, a
key that keeps its old cursor has that spend included in a later settlement, in
whichever session and week it charges. The #194 versions before #205 (`c025e066`, `ae25e779`, `98ae5812`)
treat every alarm as a Campus Pass week's expiry: a pending-read alarm that
fires under one of them erases the account's whole meter object (session, week
and key cursors). Alarms can fire late and #209 retries reads, so this is not
limited to the last 90 s of use. Versions before #209 also lack the
account-generation check, so their retirement cleanup can erase the meters of
an account re-created at the same email. The rollout's first rollback point
`ea29c6e1` predates #194 and its `AccountAllowance` class migration altogether.

### Provider caps

From `api/`, review the dry run before repeating with `--apply`:

```bash
node scripts/spend-limits.mjs --from=50 --limit=5 --reset=daily
```

Restore any $10/$15 exceptions separately by roster. For the forward sweep:

`createKey()` still stamps `SPENDING_LIMIT_DOLLARS`/`SPENDING_LIMIT_RESET` on
each OpenRouter key, and per-user or per-cohort caps are still set OR-side with
`scripts/spend-limits.mjs`. With the meters on, that cap is a circuit breaker,
not the allowance: the rollout step is to change it to a weekly cap of about
2x `ACCOUNT_WEEKLY_USD`, in two parts: set `SPENDING_LIMIT_DOLLARS`/
`SPENDING_LIMIT_RESET` in `wrangler.jsonc` (stamped only on newly minted or healed
keys), and sweep existing keys with `scripts/spend-limits.mjs`, once per existing
cap: for the legacy $5 daily default, `node scripts/spend-limits.mjs --from=5
--limit=50 --reset=weekly` (a dry run), then the same with `--apply`; repeat
with `--from=<n>` for any per-user or per-cohort cap, or `--roster=<file>` for a
cohort. Until swept, an existing key keeps its old daily cap, which can refuse
requests before the meters do. A heal replaces a confirmed-missing OpenRouter key
with a new one at the global cap, so provider-side spend starts again from zero
while the account meters persist. Dashboard revoke/re-provision rotates only the
BayLeaf token and retains backend keys, so it resets neither provider-side spend
nor the meters.
Tinfoil credentials are minted without a provider-side lifetime token cap.

With the flag off, the legacy limits apply: OpenRouter's per-key cap is the
standard allowance (OpenRouter is its system of record, daily as configured),
keyed Sealed is limited by `SEALED_RPD_LIMIT` (500/day) on the user's D1 row, and Campus
Pass by the shared per-IP `CAMPUS_RPD_LIMIT` (100/day). With the flag on, keyed Sealed's
D1 counter is neither checked nor written, and Campus Pass draws on its network
address's dollar meters (see "Campus Pass meters" below).

## Crash safety

A pending read and its alarm are written together, and every write rearms the
alarm, so a lost alarm is repaired by the account's next request. Reads that ran
late, were retried, were skipped or failed are counted per UTC day, without
identity, in D1 `allowance_settlements` (see `RETENTION.md`). A key the provider
no longer has (OpenRouter `/auth/key` 401 confirmed by the management API's 404,
or Tinfoil billing 404) is healed at admission before its baseline, at most once
per replacement key; the replacement is baselined fail-closed. Meters carry the
account generation: a re-created account at the same email neither inherits them
nor loses its own to the old account's erase. Reset redemptions carry a claim id
and a meter-side receipt that applies at most once; interrupted claims are
settled at the person's next redemption and by the daily cron.

Run `npm run test:allowances`, `npm run test:resets` and `npm run test:user-retention`
for fault injection. `KEEP_GOING=1` reports all failures. Also run
`npm run test:grant-resets` and `npm run test:spend-limits`.

## Keyed settlement

### OpenRouter

**OpenRouter's lifetime `usage`
lags a completion by about 60 to 75 s** (measured at rollout), longer than
`waitUntil` can wait, so a keyed OpenRouter request is read **once, 90 s after
its body ends, from a Durable Object alarm**: the `defer` op frees the slot and
records a pending read (email, key SHA-256, due time, admitting windows; no
secret, no content), and `alarm()` looks up the account's current key in D1,
reads `/auth/key` once per key for everything due, and debits the key's change
since its cursor to the windows of the first due entry applied to that read
(attribution is per read, not per request). Reads for one key and admission ending
within 10 s share one read. Meters therefore trail OpenRouter spend by about
90 s, and a request's cost lands without a further request. A failed read is
retried after 30 s, doubling, until 30 minutes after it came due, then dropped
(the key's next read catches up).

A heal that replaced the key before the read leaves
nothing to read (OpenRouter had lost the key); a heal's replacement key is
baselined before the retry is forwarded (503 if it cannot be), so the deferred
read never mistakes the retry's own cost for a baseline.

### Sealed

Use `waitUntil` for the single-key read. The inference Worker already holds
`TINFOIL_ADMIN_KEY` for minting. Never enumerate keys or also debit the header.
The counter includes streamed usage.

Each request is settled
by counter change: about 4 s after the ciphertext response ends or is
cancelled, the Worker reads the user's key with
`POST /api/billing/usage/key?time=all` (admin key, this one key only), converts
dollars to integer nanodollars (`Math.round(cost * 1e9)`) and debits the change
since the stored reading. The first admission on a key baselines it, and is
refused with 503 if the baseline cannot be read or stored. The body is
piped through unread; admission needs only the caller and the key. Deleting a
Tinfoil key erases its spend from every billing view, so `provision.ts` settles a
key immediately before a heal deletes it (bounded, never blocking the delete).
Spend posting after that read, or on a key Tinfoil invalidated first, is lost,
with no dollar bound: the concurrency limit caps requests in flight, but a slot
frees when a body ends, before its charge posts, so several finished requests
can still be unposted when the key is deleted. Account retirement does not settle: its
outbox is identity-free and the account is gone. Evidence:
[Tinfoil settlement](evidence/2026-12-11-tinfoil-billing-settlement.md).
The daily controller in [SEALED-SPEND-LIMITS.md](SEALED-SPEND-LIMITS.md)
was a proposal. The flag-off limits above still apply.

### Window attribution

**Keyed costs are not exactly attributed to windows.** The only keyed record is
a lifetime counter per provider key (OpenRouter `usage`, Tinfoil `time=all`),
so a reading cannot separate spend across a session end or Monday 00:00, nor
tell which request a late-posting cost belongs to. BayLeaf's policy for an
ambiguous change: debit all of it to the session and week of the request whose
read saw it, charging each window only while it is still open (`charge`); never
split, never charge twice (the cursor always advances). Consequences run both
ways:

- Late-posting cost: a cost that posts after its own read is picked up by the
  key's next read, in *that* request's windows, so a Sunday cost can land in
  Monday's week.
- Read crossing Monday 00:00: a read due after Monday 00:00 for a Sunday request
  charges the old week if the account has not rolled yet (the next admission
  then replaces that week) or drops the week's share if it has. Up to about 90 s
  of Sunday spend can go uncounted (up to 30 minutes while OpenRouter reads
  fail and are retried, since the retry keeps its Sunday windows), and a Monday request whose cost posts before
  that read can miss the new week's meter too.

The same holds at a session's end and for keyed
Sealed (4 s). Do not promise per-request window attribution in docs or copy:
that would need a cost receipt per request, which keyed reads do not have.
Campus Pass is exact here, because its costs are per request.

## Campus Pass meters

With `ALLOWANCES_ENABLED` on, Campus Pass draws on the same session/weekly/
concurrency meters as accounts, one per network address (`bucketKey`) per
campus week, limited by `CAMPUS_SESSION_USD`/`CAMPUS_WEEKLY_USD` (default: the
account values) and `INFERENCE_CONCURRENCY`. The meter's name is
`HMAC(HMAC(CAMPUS_ALLOWANCE_SECRET, week id), bucketKey(ip))`: no raw address is
stored, weeks are unlinkable without the secret, and each week's object deletes
itself (DO alarm) an hour after the week ends. Enabled without the secret, the
binding or valid limits, Campus Pass inference fails closed (503). No resets.
Costs are per request, because the pool key's counter cannot attribute:

- OpenRouter: `usage.cost` read as the response passes (`costTap` in
  `allowances.ts`): a streaming JSON tokenizer accepts only the root paths
  `usage.cost`/`response.usage.cost` and `id`/`response.id`, so echoed caller
  JSON (decision probabilities, Responses schemas) cannot forge a cost; every
  chunk is forwarded first, and no text is buffered, stored or logged. A
  request is charged only to the week and session it was admitted in (exact,
  unlike keyed reads, because the cost is the request's own). A session open
  at Monday 00:00 Pacific resets early: the new week's meter is a new object,
  which starts empty with no session.
  A stream cut before its final chunk is priced by `GET /generation` with the
  pool key; still unknown, a successful response is charged the cautious
  estimate below (a failed one nothing).
- Sealed: `cost_usd` from `X-Tinfoil-Usage-Metrics`, never the body. A stream
  (usage in a dropped trailer) or an unpriced response is charged the cautious
  estimate and counted in the week's `estimated_usd`.
- The cautious estimate (`estimateCost` in `allowances.ts`) is the larger of
  request plus response bytes times `CAMPUS_ESTIMATE_USD_PER_MB` (default $1.50)
  and minutes from sending to the body's end times
  `CAMPUS_ESTIMATE_USD_PER_MINUTE` (default $0.03), both derived from the
  costliest model either lane offers, at least $0.02 (the old flat charge) and
  at most `CAMPUS_ESTIMATE_MAX_USD` (default $5, about that model's costliest
  single request) per request. It applies to a provider HTTP 2xx whose cost is
  unknown, even when BayLeaf then refuses to relay it. It is a heuristic, not a
  bound on provider spend: hidden or post-cancellation work shows only as
  duration. The per-MB rate overstates streamed events and base64 media by an
  order of magnitude or more; the cap bounds that. Request
  bytes are the forwarded JSON for OpenRouter; for Sealed, the declared
  `Content-Length` (body untouched) or, for a chunked upload, a byte count taken
  as the relay's fetch pulls each chunk through `countedRequestBody`, which
  never reads ahead, parses or keeps one. Response bytes are counted as they
  pass, never parsed. A request with no response at all is charged nothing.
  Invalid rates fail closed (503) on both lanes and `/campus-pass` reports no meters. These are not the
  session or weekly knobs, which stay uncalibrated.
- The usage header is relayed unchanged to every caller, Campus Pass included
  (cached/uncached prompt tokens, `cost_usd`). Document the shared pool key and prompt cache.

`vertex:`/`bedrock:` report no per-request cost, so their Campus Pass traffic
stays on `CAMPUS_RPD_LIMIT`. The POST `/v1/*` catch-all now counts Campus Pass
in either mode (it used to skip it). `/campus-pass` and `/v1/auth/key`
(`bayleaf.campus`) add `meters` and `estimated_usd` beside the unchanged
counter fields.

## Allowance resets

Operators, or their agents, grant expiring resets with `scripts/grant-resets.mjs`
(`--email` or `--roster`, `--expires-in` or `--expires-at`, `--count`, required
`--by`, operator-only `--reason`; dry run unless `--apply`). Emails without an
account may be granted (rosters before term). Migration `0025` adds
`quota_resets`; apply it before deploying, because retirement also writes the new
outbox column. Only the person redeems one, from the dashboard card
(`templates/resets.tsx`) through session-only `POST /dashboard/resets/redeem`
(`routes/resets.ts`): any `Authorization` header is refused, so API keys,
sandbox credentials and app tokens can never spend a reset, and writes need the
exact Origin plus `X-BayLeaf-Action: allowance-reset`. Redemption claims the
soonest-expiring active D1 row in one conditional UPDATE (refused for 30 s after
another claim by the same person, so two tabs cannot spend two), then the account's
`AccountAllowance` empties both meters (`reset` op; leases and cursors kept). The
object refuses when both meters are already $0, and the claim is undone then or
when the object is unavailable. `/usage` adds `resets: { available, next_expiry }`
(app tokens with `usage.read` see it); the dashboard shows counts and dates. Never
return `reason` or `granted_by` to the person. The 08:17 UTC cron marks expired
rows first and independently of the other daily cleanups; reads also check
`expires_at`. The same sweep deletes expired, unredeemed resets of emails with no
`users` row once they expired more than 30 days ago. Account retirement deletes the rows and erases the meter object
through the identity-free outbox (`allowance_object`, see `RETENTION.md`). A
reset keeps the week and closes the session, so a request admitted before
redemption whose cost is read afterwards lands on the emptied week, never a new
session (subject to [window attribution](#window-attribution)).

## Read-only inspection

`/usage` is read-only budget inspection for personal keys and authorized app tokens: no provisioning/healing, inference calls, or counter mutation. With
`ALLOWANCES_ENABLED` on it also returns `meters` (the account's `session` and
`weekly` dollar meters, shared by standard and Sealed: `used`, `limit`,
`status`, `resets_at`; null when unreadable) and `resets` (`available`,
`next_expiry`), and marks the `sealed` request budget `enforced: false`.
Inspection never opens a session, takes a lease or moves a cursor, and a key or
app token can read `resets` but never redeem one.

The dashboard now reads the existing user's key with `POST /api/billing/usage/key`
for explicit UTC day-to-date and calendar-month-to-date ranges. It displays
spending and today's total tokens (including streaming) separately from the
allowance: with the flag on, the "Your Inference Allowance" card's meters, and
the Sealed card drops its D1 request stats; with it off, the D1 daily request
allowance. These are read-only, uncached metadata lookups, not spend
enforcement or a reconciler. No key is minted/healed for billing; unavailable
readings are never shown as zero. `npm run test:sealed-dashboard` covers the
provider helper and synthetic rendering; append `-- --serve` for a local preview.

### Campus Pass browser availability

`GET /campus-pass` (`routes/campusPass.ts`) is unauthenticated, read-only, and
OpenAPI-documented. It separates trusted campus-network membership from service
configuration and returns the caller's approximate per-network daily `quota`
(the legacy request counter; with dollar allowances on it no longer limits
standard or Sealed inference, and the address's `meters` and `estimated_usd`
decide `quota_exhausted`/`quota_unknown` instead) plus
standard OpenRouter availability. Shared credit combines pool-key budget layers
(`/key`) with account credit (`/credits`, existing management credential); only
reduced status metadata is cached for 15 seconds per isolate. Never expose
provider payloads, shared dollar amounts, credentials, or the caller's IP (the
address's own meters are the exception). Responses are
`no-store`; provider/KV failures are unknown, not exhausted. No provisioning,
healing, inference, or counter writes. The assessment does not cover Sealed or
model-specific readiness. `npm run test:campus-pass` covers synthetic full-app
HTTP behavior; `examples/campus-pass.html` exercises real cross-origin JS.
