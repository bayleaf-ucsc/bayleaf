# Issue #194 part 2: Tinfoil billing as a settlement source for keyed Sealed

Measured 2026-12-11, 22:32–22:46 UTC, against the production `bayleaf` Tinfoil
organization, using the operator's admin credential (kept outside the repository).
Operator-approved paid inference. Total spend: **$0.00204** (8 requests on the
throwaway key, $0.00149825; 3 requests on the operator's own key through the BayLeaf relay,
$0.00054135).

## Answers

1. **Billing delay is 0.3–3 s after the client sees the response finish, for
   streaming and non-streaming alike.** Of 8 requests, every billing view showed the
   full cost by the second or third poll (by 1.5–3.0 s), and the value never changed
   again during the 60 s watch. Tinfoil's per-request record timestamps all end in
   `.914`/`.915` s, so records seem to be written on a periodic flush tick (the
   period was not measured; observed gaps were up to 1.85 s). That explains the spread.
2. **There are lifetime per-key readings, and every reading agreed exactly with the
   windowed views and with tokens times the catalog price.** `cost_used_nanos` on
   `GET /api/keys` is an integer in nanodollars. `POST /api/billing/usage/key?time=all`
   and `GET /api/billing/usage?key_id=<public_id>` (all time when no window is given)
   return dollar floats with at most 8 decimals, equal to nanos / 1e9 in every reading.
   Per-request deltas were identical across all five views.
3. **No. Deleting a key erases its spend from every aggregate billing view, org
   totals included.** After `DELETE /api/keys/{tk_...}` (BayLeaf's revoke path):
   per-key endpoints return 404, the key leaves the `keys` map and `GET /api/keys`,
   and the org `cost` equals the sum over live keys exactly (residual 0.0) for today,
   1h, 24h and all time. The only remaining trace is the 8 rows in
   `GET /api/billing/requests`, which keep model and token counts but now have an
   **empty `api_key_name`**, so they cannot be attributed. Invoices were not checked.
4. **Yes, as far as I can tell: the header's `cost_usd` and the billing delta both equal
   tokens times the catalog price exactly, though not compared on one request.**
   Billing deltas on the throwaway key matched `prompt*$0.60/M + completion*$1.45/M`
   to the nanodollar, 8 of 8. Three non-streaming relay requests on the operator's key returned
   `cost_usd` equal to that same formula (0.0002022, 0.0001761, 0.00016305). I did not
   read the billing delta for those same three requests: that would have needed
   the operator's `tk_` from D1. Direct SDK calls on the throwaway key did not send
   `X-Tinfoil-Request-Usage-Metrics: true`, so they got no header. Both sources agree
   with one price function, but that was not shown on a single request. Not tested:
   cached-prompt pricing, where the two could differ.

## Method

`probe.py` (uv script, `tinfoil` SDK 0.15.x) ran these steps:

- It created the throwaway key `bayleaf-194-billing-probe-1797028371` with
  `max_cost: 0.5` as a fuse.
- It sent 8 sequential requests straight to Tinfoil (not through the relay) on
  `deepseek-v4-1-flash`, the cheapest model in `/sealed/catalog`. The requests
  alternated non-streaming and streaming (`include_usage`), with 46 prompt tokens
  and `max_tokens: 120`.
- After each response finished (the last stream chunk read), it polled five views
  concurrently for 60 s, about every 1.3 s (1 s sleep plus about 0.3 s per round):
  - `key_range`: `POST /billing/usage/key` with explicit start/end, as `getTinfoilUsage` does
  - `key_all`: the same with `time=all`
  - `org_1h`: `GET /billing/usage?time=1h`, filtered to the key's name
  - `keyid_all`: `GET /billing/usage?key_id=<public_id>`
  - `keys_list`: `GET /api/keys`, filtered in memory to the key's `public_id` (`cost_used_nanos`, `request_count`)
- It then deleted the key by secret and read all views again at about 2, 17 and 62 s.
- Finally it tried inference with the deleted key.

`probe2.py` then made the deletion check (org totals compared with the sum over live
keys, and request rows matched by name) and made 3 relay requests using the
operator's own `sk-bayleaf-` key. All org-wide responses were reduced
to aggregates or to the probe key before anything was printed. No secret was printed
or saved (the raw JSON files were grepped for `tk_`, `sk-bayleaf`, `admin_`: none).

## Raw timings

"Window" is the interval between the last poll that still showed the old
`cost_used_nanos` and the first poll that showed the new one, in seconds after the
client finished reading the response. "Record" is Tinfoil's request-row timestamp
minus the client's finish time.

| # | Mode | Inference s | Window s | Record s | Delta (nanodollars) | Tokens x price |
|---|---|---|---|---|---|---|
| 0 | non-streaming | 0.89 | (1.54, 2.96] | 1.80 | 181300 | 181300 |
| 1 | streaming | 0.55 | (0.33, 1.66] | 0.09 | 153750 | 153750 |
| 2 | non-streaming | 0.68 | (0.26, 1.55] | 0.40 | 155200 | 155200 |
| 3 | streaming | 1.06 | (0.25, 1.57] | 0.26 | 201600 | 201600 |
| 4 | non-streaming | 0.95 | (1.55, 2.83] | 1.85 | 201600 | 201600 |
| 5 | streaming | 0.61 | (1.51, 2.83] | 1.69 | 201600 | 201600 |
| 6 | non-streaming | 0.77 | (0.27, 1.57] | 0.67 | 201600 | 201600 |
| 7 | streaming | 2.10 | (1.57, 2.86] | 1.23 | 201600 | 201600 |

- In 7 of 8 requests all five views changed at the same poll. In request 1,
  `key_all` was already visible at 0.33 s while the others showed it at 1.66 s.
  Concurrent reads are therefore not always one atomic snapshot. The disagreement
  lasted under one poll interval.
- Non-streaming, first visible: 2.96, 1.55, 2.83, 1.57 s (upper bounds).
  Streaming: 1.66 (0.33 for `key_all`), 1.57, 2.83, 2.86 s.
- None of the 1890 admin calls (about 3.8 per second for 10 minutes) got a 429 or any
  other non-200 response. That is a lower bound for rate limits, not a published limit.
- After deletion, all three reads were the same: `key_range`/`key_all`/`keyid_all`
  answered 404, the key was absent from `org_1h` and from `keys_list`. Inference with
  the deleted key answered 401.
- Final readings before deletion: cost 0.00149825 in every dollar view,
  `cost_used_nanos` 1498250, 8 requests, 1249 tokens.

Deletion check (probe2, about 5 min after deletion):

Org totals include other users' spend, so only the residual is recorded here.

| Window | Org `cost` minus sum over live keys |
|---|---|
| explicit range, 2026-12-11 UTC | 0.0 |
| `time=1h` | 0.0 |
| `time=24h` | 0.0 |
| `time=all` | 0.0 |

`GET /billing/requests` for 22:32–22:42 UTC: 8 rows, all `deepseek-v4-1-flash` with
46 input tokens and output 106, 87, 88, 120 x 5, the probe's exact signature, each
with an empty `api_key_name`.

Relay `X-Tinfoil-Usage-Metrics` (the operator's key, non-streaming):

```
prompt=47,completion=120,total=167,cached_prompt_tokens=0,uncached_prompt_tokens=47,model=deepseek-v4-1-flash,cost_usd=0.0002022
prompt=47,completion=102,total=149,cached_prompt_tokens=0,uncached_prompt_tokens=47,model=deepseek-v4-1-flash,cost_usd=0.0001761
prompt=47,completion=93,total=140,cached_prompt_tokens=0,uncached_prompt_tokens=47,model=deepseek-v4-1-flash,cost_usd=0.00016305
```

## What this means for the design

- **A post-stream poll is feasible, but only with a short budget.** Settling within
  about 3–5 s of completion would have caught all 8 requests. Workers can keep that
  going in `waitUntil`, but a missed reading must fall back to lazy settlement at the
  next admission, since the worst case under load is not measured. Settling on the
  next admission is also correct, because the counter only grows.
- **Choosing the lifetime counter.** `cost_used_nanos` is the cleanest unit, but the
  only way to read it is `GET /api/keys`. That call enumerates the whole org and
  returns every secret, which the `tinfoil.ts` invariant forbids on the request path.
  Prefer `GET /api/billing/usage?key_id=<public_id>` (documented, all time by default)
  or the existing `POST /billing/usage/key?time=all` (used by BayLeaf but missing from
  Tinfoil's current OpenAPI). Convert the dollar float to integer nanodollars with
  `Math.round(cost * 1e9)` and settle by subtracting counter readings.
  `key_id` needs the key's `public_id`. The create response returns it, but BayLeaf
  does not store it today.
- **Deletion destroys the reading.** Any spend on a key since BayLeaf last read it is
  lost once the key is deleted. That includes in-flight requests that finish after
  a heal or revoke. The issue's open question 3 is answered: late charges on a
  deleted key cannot be recovered from billing. Two mitigations:
  - read the counter immediately before any BayLeaf-initiated delete;
  - accept the loss where Tinfoil itself invalidated the key (the 401/403 heal path).

  Concurrency limits cap requests in flight, not this loss: requests that have
  finished but whose charges have not yet posted are lost too. Separately, Tinfoil's own aggregate views
  understate the org's historical spend once keys are deleted. Billing reconciliation
  should not rely on them across key churn.

## Not established

- Delay under load, for long generations, or for interrupted streams. Only 8 tiny
  requests were run, at one time of day and on one model.
- Whether invoices and charged amounts still include deleted keys' spend. Probably
  they do (the request rows survive), but this was not checked.
- Cached-prompt pricing, and whether `cost_usd` and the billing delta agree when
  cached tokens are involved.
- A billing delta and `cost_usd` compared on the same request (see answer 4).
- Admin API rate limits.
- Behavior for a disabled key (as opposed to a deleted one), and when `max_cost` is
  exhausted.

## Artifacts

The probe scripts and raw poll logs (`probe.py`, `probe2.py`, `run1.json`,
`run2.json`) stayed in the operator's local scratch directory and are not committed:
they contain org-wide billing responses.

The throwaway key was deleted with HTTP 200 at 22:41:10 UTC. Its absence from
`GET /api/keys` was confirmed three times, and inference with it returns 401.

## How part 2 uses this

`src/allowances.ts` settles keyed Sealed requests by counter change on
`POST /api/billing/usage/key?time=all`, converted with `Math.round(cost * 1e9)`,
4 s after the ciphertext response ends. A reading that is missed or still behind
is not polled for at admission: the key's next settlement picks up the change,
because the counter only grows. `src/provision.ts` settles a superseded key
immediately before a heal deletes it. `X-Tinfoil-Usage-Metrics` stays telemetry.
