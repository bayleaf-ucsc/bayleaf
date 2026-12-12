# Dollar allowances production rollout (issue #194)

Date: 2026-12-12 UTC (Friday evening of finals week, Pacific; very low demand).
Operator: Adam Smith, executed by an agent session on his authorization.
Source: `main` at `efb1f38` (#195, #196, #197, #199, #200), plus the two fixes in
this PR (migration 0025 terminator, Sealed harness SDK pin). Sandbox plugin pin
`769929f`, unchanged from the version it replaced. No secrets, emails, or other
people's rows are recorded here; key counts only.

## Versions

| Step | Worker version | Time (UTC) |
|---|---|---|
| Before rollout (rollback point) | `ea29c6e1-0a9a-452b-bf1e-8a522a6a34c9` (pre-#194) | deployed 2026-12-11T21:37:58Z |
| `CAMPUS_ALLOWANCE_SECRET` set (old code + secret) | `da5e8086-a38a-4e3b-95c2-bb00e2da11ce` | 03:36:29Z |
| Merged main, `ALLOWANCES_ENABLED` `"false"` | `c025e066-e0ab-4c5c-a946-f04700c2e248` | 03:36:43Z |
| `ALLOWANCES_ENABLED` `"true"`, `SPENDING_LIMIT` $50 weekly | `ae25e779-cad7-4d2f-a878-69374a23b43e` | 03:38:11Z |

## Steps and results

1. **D1 migration 0025.** First remote apply (03:36:01Z) failed:
   `near "INSERT": syntax error` (SQLITE_ERROR 7500). The file's last statement
   (`ALTER TABLE ... ADD COLUMN allowance_object TEXT`) had no terminating
   semicolon, so Wrangler's appended `d1_migrations` INSERT joined it. D1 applied
   nothing (table and column absent afterwards). Fixed by adding the semicolon;
   re-applied 03:36:20Z: `quota_resets` present with 0 rows,
   `user_retention_outbox.allowance_object` present, no migrations pending. The
   offline harnesses did not catch this because they apply statements separately.
2. **Secret.** `CAMPUS_ALLOWANCE_SECRET` from `openssl rand -base64 32` piped to
   `wrangler secret put` (never printed or stored). Secret list: 24 names.
3. **Flag-off deploy (`c025e066`).** `ACCOUNT_ALLOWANCES` Durable Object bound
   (`account-allowance-v1` class migration). Spot checks at 03:37:47Z, about 60 s
   after deploy: `/health` 200; `/v1/auth/key` still $5 daily; `/campus-pass`
   (off campus) unchanged; keyed OpenRouter non-streaming 200 (1103 ms) and
   streaming 200 (8 chunks, `[DONE]`, usage present); `/usage` had only
   `observed_at` and `budgets` (no `meters`). No change for users.
4. **Flag-on deploy (`ae25e779`).** Checks with the operator's own key from
   03:39:06Z:
   - `/usage`: `meters.session` (limit 7.5) and `meters.weekly` (limit 25,
     `resets_at` 2026-12-14T08:00:00Z, Monday 00:00 Pacific), `resets`
     `{available: 0}`, Sealed budget `enforced: false`.
   - Keyed OpenRouter non-streaming 200 (1180 ms) and streaming 200 (7 chunks,
     `[DONE]`). The session opened at the first request (`started_at`
     03:39:07.982Z, `resets_at` 08:39:07.982Z).
   - **OpenRouter counter lag.** Neither request was debited within 22 s. The
     key's lifetime `usage` on OpenRouter's `/auth/key` rose 56 to 66 s after the
     first request and within 73 s of the stream, and 56 to 71 s after a later
     request. The 2 s settlement read therefore finds no change. The next
     request's settlement (03:41:05Z) debited exactly $0.00001887, the sum of the
     two earlier requests' `usage.cost` ($0.00001104 + $0.00000783). Totals are
     exact; meters trail by about a minute (one request in a burst). Recorded in
     `api/AGENTS.md`; no code change at the time. Superseded by the deferred
     90 s read (see "Follow-up: deferred OpenRouter read" below).
   - **Keyed Sealed** via `scripts/harness-sealed.py` with keyed auth against
     production: 27/27 checks pass (encrypted completion, ciphertext-only relay,
     12 failure modes, streaming). About 15 s later both meters showed
     $0.0002262 from Tinfoil billing. The D1 Sealed request counter stayed at its
     prior value (not written). The harness first failed to import:
     `tinfoil` 0.16.x dropped `TinfoilAI`/`SecureClient`; pinned `tinfoil<0.16`.
   - `/campus-pass` off campus: same fields plus `meters: null`,
     `estimated_usd: null`.
   - `/llms.txt` and `/docs/openapi.json` describe the 5-hour and weekly meters,
     with no "$5/day".
   - Dashboard: the agent's browser reached CILogon sign-in, so the allowance
     card was not observed (needs the operator's UCSC login).
5. **OpenRouter key sweep** (`scripts/spend-limits.mjs`, 03:41:57Z to 03:45:20Z),
   to $50 weekly, by prior operator decision:

   | Cap swept | Planned | Applied | Failed |
   |---|---|---|---|
   | $5 daily | 171 | 140, then 31 on re-run | 31 (OpenRouter 429 rate limit), 0 on re-run |
   | $10 daily | 7 | 7 | 0 |
   | $15 daily | 1 | 1 | 0 |

   Left as they were: two per-user keys at $1 daily (one probe or test key, one
   deliberate restriction) and the two pool keys (Campus Pass, Chat) at $100
   daily. Names-free histogram afterwards (183 keys): 179 per-user at $50 weekly,
   2 per-user at $1 daily, 2 pool keys at $100 daily. Operator key
   `/v1/auth/key`: $50 weekly. `spend-limits.mjs` now retries 429s on list and
   PATCH (not on create) so a whole-platform sweep finishes in one run.

## Not verified

- Campus Pass dollar meters, HMAC address meters and `estimated_usd` (needs a
  campus address).
- Dashboard "Your Inference Allowance" card and resets card (needs a signed-in
  browser); resets have not been granted or redeemed in production.
- A 429 refusal by a meter, by concurrency, or by the OpenRouter weekly breaker,
  and the #200 breaker wording; heal and settle-before-delete. Covered offline by
  `test:allowances` and `test:resets` only.
- The daily cron's reset-expiry sweep in production (next 08:17 UTC run).
- Tinfoil per-user keys still have no provider-side cap (issue #194 open
  question 1).

## Follow-up: deferred OpenRouter read (PR #205)

Deployed from main `b4bc435` as Worker `b95ccf7a-d5f6-451d-bda7-51f3ca6930c1`
(previous `98ae5812-1e11-4a52-8e2f-d2bd0ea85fe0`), `ALLOWANCES_ENABLED` still
`"true"`. Keyed OpenRouter requests are now read once, 90 s after the response,
from the account's Durable Object alarm. Checks with the operator's key, polling
`/usage` every 10 s and making no other inference request:

- 07:02:17Z, one non-streaming request (`usage.cost` $0.000003096): meters
  unchanged through 84 s, then +$0.0000069 at 94 s. The extra $0.0000038 is
  the cursor catching up a cost the old 2 s read had left for the next request.
- 07:04:24Z, one more (`usage.cost` $0.00001026): unchanged through 83 s, then
  +$0.00001026 at 94 s, exactly the request's cost, session and week alike.

Rolling back to `98ae5812` erases the meters of accounts with a read pending
(see `api/AGENTS.md`); generous, never an overcharge.

## Follow-up: attribution wording and sub-cent meters (PR #208)

Deployed from main `2622975` as Worker `c7a27b8c-e063-4a5d-9353-b81cede00bab`
(previous `49467f13-da61-4b97-955a-db22e5a3bf82`, deployed 18:03Z, eight minutes
after #207 merged, presumably carrying #207; not independently confirmed),
`ALLOWANCES_ENABLED` still `"true"`, no migrations pending. #208 changes copy
and the HTML dollar formatting (dashboard, reset card, Campus Pass landing
view); settlement code unchanged. Checks with the
operator's key, 2026-12-12 UTC:

- `/usage` before: no open session, week $0.00026659 (the dashboard now shows
  this as $0.0003, not $0.00).
- 19:06:47Z, one non-streaming request to the recommended model
  (`usage.cost` $0.000009188). `/usage` at 19:08:35Z: session opened at
  19:06:48Z with $0.00000919, week $0.00027578: exactly the request's cost in
  both meters (to the meters' 8-decimal rounding), with no further request.
- Served `/llms.txt` and `/docs/openapi.json` carry the new attribution and Campus Pass
  Monday wording.

Not verified live: the dashboard and reset card rendering (signed-in session
needed; covered by `npm run test:resets`) and the Campus Pass landing view.

## Rollback

**Correction (2026-12-12, updated after #209):** do not use `wrangler rollback`
at all. `ea29c6e1`, the "rollback point" in the table above, predates #194 and
its Durable Object class migration. The #194 versions before #205 (`c025e066`,
`ae25e779`, `98ae5812`) treat a pending read's alarm as a Campus Pass week's
expiry, erasing the affected account's whole meter object (session, week and key
cursors). #205 through #208 (`b95ccf7a`, `49467f13`, `c7a27b8c`) record no
flag-off epoch, so flag-off spend can be charged. Turn allowances off on #209
(Worker `bd693a32`, main `323bf16`) or later and keep it deployed while the flag
is off; full procedure in `api/AGENTS.md`, "Rolling back".

Set `ALLOWANCES_ENABLED` to `"false"` in `wrangler.jsonc` and deploy current main. Because keys are now on a $50
weekly OpenRouter cap, also restore `SPENDING_LIMIT_DOLLARS` `"5.0"` and
`SPENDING_LIMIT_RESET` `"daily"` in the same deployment and reverse-sweep
(`--from=50 --limit=5 --reset=daily`, then the $10/$15 people by roster if
wanted). Otherwise the only standard-inference limit is $50/week per key.
The sweep skips keys kept by revoked D1 rows (revoke and reissue keep backend
keys); change those from its SKIP list by hand.
