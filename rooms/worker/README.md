# bayleaf-rooms Worker

The production Worker for BayLeaf Rooms (issue #159). Contract: `../DESIGN.md`
(binding), protocol reference in `../docs/`. The deployed reader guide
at `https://api.bayleaf.dev/docs/rooms.md` is maintained in `api/src/routes/docs.ts`.

- `src/presence-rate.js`: the presence rate limiter as one pure function, apart so
  `test/limiter.mjs` can test it on a hand-set clock.
- `src/index.js`: everything else in one file. The participant plane (`fetch`), the
  `RoomManagement` owner RPC, the `Room` Durable Object, the cron (expiry
  backstop and telemetry export) and the dev-only owner shim.
- `migrations/`: D1 owner index (`rooms`), retirement fence (`retired_owners`),
  telemetry windows (`metric_windows`).
- `client/y-bayleaf.js`: the Yjs provider, served as bytes at
  `/client/y-bayleaf.js` and `/client/y-bayleaf@1.js` through a wrangler `Text` rule.

## Run locally

```bash
npm install
printf 'DEV_OWNER_TOKEN=dev-owner\n' > .dev.vars   # enables the /owner/... shim, local only
npm run dev            # migrations, then wrangler dev on :8791 with ROOMS_ENABLED=true
```

`npm run dev` passes `--var ROOMS_ENABLED:true` because the source default is
`"false"`. It also passes `--local-upstream localhost:8791`: with a route in the
config, wrangler dev otherwise rewrites `request.url` to `bayleaf-rooms.dev`,
and ticket URLs would point there. `--test-scheduled` exposes
`/__scheduled` for triggering the cron.

The owner shim (`/owner/rooms...`, `/owner/retire`) calls the same `call()` as the
RPC entrypoint, so local tests exercise the real owner path. The owner is the
`X-Dev-Owner` header (16 to 128 of `[A-Za-z0-9-]`), defaulting to a fixed dev owner.

## Tests

```bash
npm test                       # fresh state; three wrangler runs on :8791 (main, low limits + telemetry, kill switch off)
node test/browser.mjs          # with npm run dev and: python3 -m http.server 8790 --directory client
node test/fanout.mjs           # with npm run dev; a local measurement, not deployed evidence
ROOMS_LOCAL=1 SOCKETS=100 node test/prod-fanout.mjs presence
                               # with npm run dev (plus --var DEV_OWNER_TOKEN:dev-owner or .dev.vars): the deployed
                               # load phases, locally. Frame counts are real; latency and survival are not
                               # production evidence (local workerd never sheds a room with 1013)
```

Known flake, not a Worker bug: in about 1 run in 5, `wrangler dev` 4.123.0 exits
on its own during phase main (`Error inside ProxyWorker`, `Network connection
lost`), usually at the check "participant paths cannot reach owner operations",
and the test then fails with `fetch failed` / `ECONNRESET`. `run.mjs` reports
"wrangler dev was already exiting on its own"; rerun. Measured 2 of 10 runs before and 2 of
10 after the presence relay (`../evidence/presence-batching.md`). A second form
of the same thing: the dev server answers one request with 500 `Error: Network
connection lost.` (miniflare's own text, from its entry worker), usually the
room create in the low-limits phase that follows a refused `/redact`. The suite
prints it as `NONJSON ...` and, for that create only, uses the room if it was in
fact made and otherwise sends the create once more.

`npm test` first runs the no-server checks (`test/provider.mjs`, `test/limiter.mjs`,
`test/pacer.mjs`, `test/append-stalls-test.mjs`), then under wrangler dev:
`test/spike.mjs` (the spike's checks), `spike.mjs verify` (state survives a
restart) and `test/prod.mjs` (quota, foreign owners, retirement, kill switch,
limits, expiry by alarm, cron backstop, telemetry export to a local stub,
public surfaces). It inspects D1 with `wrangler d1 execute --local`.

## Config notes

- Limits are vars in `wrangler.jsonc`; code defaults match DESIGN.md if one is
  missing. `getLimits` reports what is enforced.
- `ACCEPT_LIMIT` (1000/60 s per room) is spent by authenticated participant HTTP
  requests; `REJECT_LIMIT` (30/60 s per room) by failed `rk_` and ticket
  authentication. Missing bindings fail closed with 503.
- Telemetry counts and writes nothing unless `ROOMS_TELEMETRY_ENABLED` is exactly
  `"true"` and `ROOMS_TELEMETRY_WRITE_SECRET` is set. `ROOMS_TELEMETRY_URL`
  overrides the collector for local tests only; production leaves it unset.
- Timestamps are epoch ms in storage and ISO 8601 in every response.

## Placeholders before the first deploy

- `database_id` in `wrangler.jsonc` is all zeros: create the D1 database and
  paste its id (`../OPERATIONS.md`, deploy order step 2).
- `ROOMS_ENABLED` is `"false"` in source; set it to `"true"` in the deploying change.
- `ROOMS_TELEMETRY_WRITE_SECRET` is unset; add it with `wrangler secret put`
  only when the vocabulary is approved.
- Check that `DEV_OWNER_TOKEN` is not set on the deployed Worker.
