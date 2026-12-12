# App tokens (temporary inference tokens)

Implementation for [issue #76](https://github.com/bayleaf-ucsc/bayleaf/issues/76).

## Scopes (deployed 2026-11-10)

Temporary inference tokens are being generalized into **app tokens** that carry
scopes; the design and its reasoning are in [SCOPES.md](SCOPES.md). Deployed: `inference.chat`, `inference.responses` and
`inference.decisions` (bound to 1–16 models), `usage.read` (`GET /usage`),
`identity.read` (`GET /whoami`, returning credential `grant` and the grantor's
email), `web.search` and `web.fetch`. Web tools use BayLeaf's shared Tavily
account: there is no per-user web budget. `models` is required with any
`inference.*` scope and rejected otherwise. Omitted `scopes` means
`inference.chat` only. Migration `0020` adds
`scopes_json` and backfills existing rows with the three inference scopes they
implicitly held; NULL afterwards fails closed. **Expected breakage:** visitor apps
that relied on implicit decisions or Responses authority get `insufficient_scope`
on new tokens until they request `inference.decisions` or `inference.responses`.
Responses include `scopes`; the `model` alias appears only when `models` is
nonempty. Routes declare a scope with `requireScope`; the global gate denies an
app token on any route without exactly one declared scope that the token holds.
Inbox scopes (deployed 2026-11-10, migration `0021`): `inboxes.messages.read` and `inboxes.messages.manage`
(archive/unarchive), bound to `inboxes`, 1–16 of the grantor's own active inbox
handles (see [Inbox scopes](#inbox-scopes-deployed-2026-11-10)). Sandbox-file
scopes deployed 2026-11-11 (see
[Sandbox-file scopes](#sandbox-file-scopes-deployed-2026-11-11)); Sealed
and sandbox execution are deferred. The `sk-bayleaf-grant-` prefix, operation IDs and the
`/dashboard#temporary-inference-tokens` anchor are unchanged. Sections below
record the inference-only contract and its rollout history; where they list
exclusions, the scopes above take precedence.

### Inbox scopes (deployed 2026-11-10)

Deployed 2026-11-10 (Worker `6daf7666-01d3-4493-98ed-3217e67b70f2`, migration `0021` applied). Production smoke passed 27 checks with the owner's key against two disposable 15-minute http inboxes: `GET /grants/inboxes`, binding validation (missing, unknown), a read token bound to A listing, reading text, metadata and events on A while denied (`insufficient_scope`) on sibling B, list, limits (by the scope gate itself), create, destroy, message delete, archive, credentials and inference; a manage token archiving but not reading; revocation giving 401; tokens revoked and inboxes destroyed afterward. The scopes smoke from the first slice still passes 20/20. With the owner signed in (OpenChamber browser), the dashboard picker listed the owner's one active inbox, hid the model picker, enabled Create only after a selection, issued a token bound to exactly that inbox and revoked it; the consent page for `identity.read` plus `inboxes.messages.read` showed both disclosures and the picker, and Cancel denied cleanly. That pass found and fixed (Worker `13f9efa4`) checkboxes inheriting the text-input block layout and allowance wording shown for requests without inference.

`inboxes.messages.read` admits `GET /inboxes/{id}`, its events (finite and
stream), message list, one message and its `text`, `body`, `attachments/{index}`
and `har`, and `export`. `inboxes.messages.manage` admits only
`PATCH /inboxes/{id}/messages/{mid}` (archive/unarchive) and does not imply read.
Both need `inboxes`; `inboxes` without an inbox scope, or the reverse, is
`400 invalid_request`. Ownership of every handle is checked at issuance, approval
and exchange (`403 inbox_not_allowed` otherwise), and requests to an unbound `{id}`
get `403 insufficient_scope`. App tokens never list, create, change or destroy
inboxes, delete messages or manage sender credentials. Tokens are revalidated on
every inbox call, so a live event stream ends once the token is revoked or expires.

Direct issuance names `inboxes` in `POST /grants`; `GET /grants/inboxes` lists the
caller's bindable inboxes. Visitor authorization cannot name them, because an app
cannot know a visitor's handles: `/grants/authorize` rejects an `inboxes` query
parameter, the visitor ticks inboxes on the consent page, and the exchanged token
reports the chosen `inboxes`. Inbox content is stored and sender-controlled, so an
approved app can read everything a bound inbox has stored or will receive until
expiry or revocation. Minting stays attenuation: ordinary keys and sandbox
credentials already do everything these scopes allow.

### Sandbox-file scopes (deployed 2026-11-11)

Deployed 2026-11-11 (Worker `ee81bde1-12cf-4344-b4c3-541bbea6a500`, migration `0022`, nullable `sandbox_dirs_json` on both tables, applied). Production smoke (owner's key, disposable ~/bayleaf-apps/scope-smoke/ folder, removed afterward) passed 18 checks: missing or path-shaped sandbox_dirs rejected with 400; a write token created a file at a path containing a space and a read token read it back; read-only cannot PUT, write-only cannot GET; a sibling prefix, the folder itself, a path outside the root and an unnormalized literal `..` request all got 403 insufficient_scope; exec, status, keep-alive and delete were denied; the owner saw exactly one file and no stray directories; tokens were revoked. With the owner signed in, the dashboard folder input rejected `Bad_Name` with Create disabled, previewed /home/daytona/bayleaf-apps/journal/ for `journal`, and the consent page for both scopes showed the folder path, the shared-name note and the read, write and wake disclosures; Cancel denied cleanly. Approving a visitor consent and exchanging its code remain production-untested, covered by test:grant-sandbox-files.

Design, rationale and open questions are in
[SCOPES.md](SCOPES.md#sandbox-files); the aim is a semi-working first cut, revised as
real uses appear.

`sandbox.files.read` admits `GET /sandbox/files/*` and `sandbox.files.write` admits
`PUT /sandbox/files/*`. Requested paths are checked against the bound `sandbox_dirs`: 1–16 folder names
(lowercase letters, digits and hyphens, at most 63 characters, starting with a letter
or digit), each granting `/home/daytona/bayleaf-apps/<name>/` and everything below.
Both need `sandbox_dirs`; `sandbox_dirs` without a sandbox-file scope, or the reverse,
is `400 invalid_request`. The path check is lexical on the decoded path (trailing-slash
prefix, at least one further segment, no empty, `.` or `..` segments, no quotes,
backslashes or control characters); anything else is `403 insufficient_scope`.
Symlinks in a bound folder's path or contents can extend the token's read or write
access outside the folder. The consent page, prefilled-link page, and dashboard warn
about this risk. There is no listing, exec, status, keep-alive or delete.

Direct issuance names `sandbox_dirs` in `POST /grants`. Unlike inboxes, visitor apps
name the folders themselves (a `sandbox_dirs` JSON array in the `/grants/authorize`
query), because the names are the app's namespace. The consent page shows each exact
path, notes that another app using the same name would share it, discloses read and
write effects, and says that using the token wakes the visitor's sandbox and creates
one if none exists. Files an app writes are untrusted input for the owner's own coding
agents. Minting stays attenuation: ordinary keys and sandbox credentials already read
and write every file.

Deployed 2026-11-10 (Worker `1a104f1d-2541-4dd5-aebf-0f11da29229f`): migration `0020` applied, backfill re-run after deploy, all 3 production grants scoped. Production smoke passed 20 checks with the owner's key (default chat-only issuance and inference, decisions/whoami denial, a `web.search`+`identity.read` token searching and reflecting the grantor while denied on fetch, usage, chat, grants, sandbox and inboxes, `usage.read`, validation errors, list scopes, revocation of every created token). A real Toolbox upload to a path with a space and literal `$(id)` created one directory and no strays; a quoted path got 400. The browser consent page and dashboard form were exercised later that day with the owner signed in, during the inbox-scope rollout (see Inbox scopes); approving a visitor consent and exchanging its code remains production-untested, covered only by the synthetic harnesses.

## Rollout history

Enabled in production on 2026-09-29 with a one-hour maximum lifetime. The maximum
was raised to 30 days (`GRANTS_MAX_SECONDS=2592000`) on 2026-11-02 so a course's
CI workflow (for example, a push-triggered review bot) can hold a model-scoped
token in repository secrets instead of an ordinary key that never expires. The
dashboard default stays one hour; the consent page shows a long lifetime as a
duration and expiry date, with a revocation reminder past one day.
Memorable token names and the integrated dashboard card were deployed with
migration `0012` on 2026-09-29. The revised `llms.txt` distinguishes ordinary
keys, temporary tokens, standard inference, and Sealed.

The follow-up covering all standard-inference backends and the full model
dropdown was deployed on 2026-09-29. Backend enablement flags are unchanged.

**Multi-model revision deployed 2026-10-13:** migration `0016_grant_models.sql`
rebuilds grants and authorization transactions with `models_json TEXT NOT NULL`
as the only persisted model authority, dropping the singular `model` column. New tokens
authorize 1–16 backend-qualified standard model slugs, without inference type
tags. The legacy `model` request shorthand remains mutually exclusive with
`models`; response `model` is the first entry of `models`, a protocol alias only.
Read-only production inspection on 2026-10-13 found both tables empty. Migration
requires both tables to contain zero rows at execution, including expired rows.
A count assertion fails before either table is dropped if any row has appeared.
Apply it atomically using the normal D1 migration runner, never statement-by-statement
or by ignoring an assertion failure. There is no old-row fallback or backfill.
Every model is checked at issuance, consent and exchange. Duplicate entries are
collapsed in first-occurrence order; the 16-entry input bound applies before
deduplication. Malformed persisted arrays fail closed.

Exposure is API-only: generated HTTP contracts, the existing API dashboard and
browser example expose this revision. Hosted OpenChamber, Chat and
desktop adapters are intentionally unchanged under the approved API-only scope.
This revision does not enable any backend or change model eligibility policy.

Local verification (2026-10-13): the 24-check synthetic grant harness passes,
including multi-model persistence, every-member inference, rejection of
nonmembers/type tags/invalid arrays, consent and exchange backend rechecks,
singleton HTTP shorthand, unnamed signed envelopes with model-set authority,
Decisions inference/scope and disabled backend denial. The migration is tested
against a row in each old table independently: failure preserves both schemas
and all fixture data, rolls back its assertion table, and does not accept expired
rows as empty. The empty-table migration verifies column retirement, NOT NULL,
indexes and the owner foreign key. Documentation tests and TypeScript pass. These tests use mocked
providers, not live CILogon, real spend, or an interactive browser.

Production API qualification on 2026-10-13 passed multi-model issuance, real
Clef Flash decision inference and Gemma 4 text inference with the same token,
wrong-model/operation denial, revocation and exact test-grant cleanup. Production
schema has no singular `model` column. After human sign-in, production dashboard
create/revoke and explicit two-model consent with S256 PKCE exchange passed,
including real decision/text inference and exact token cleanup. See
[decision rollout evidence](DECISIONS.md).

Verified locally with 18 grant/security checks, the 25 preview regression checks,
TypeScript, and Chrome. Synthetic Vertex/Bedrock inference and final-slot races
against the ordinary key confirm shared limits. Browser checks cover the full
prefixed catalog, disabled-backend labels, alternate-backend selection and
issuance, clipboard copy, and revocation. These are not live provider tests.

## Memorable names and the dashboard

“App token” is now the user-facing term (formerly “temporary inference token”). A
**grant** is the underlying permission; an ordinary **API key** is the separate,
broader account credential.

The main dashboard has a separate Temporary inference tokens card between the
API key and service sections. Creation is in a disclosure; each active token entry
shows its name and expiry on one compact line, with Copy/Revoke alongside.
Restrictions and app details live in the token-name tooltip and accessible label,
so richer restrictions need not expand the list into additional rows.
The creation form allows multiple selections (1–16) and loads `/grants/models`, the full standard-inference catalog,
grouped by backend with complete prefixes visible. The recommended model is the
default when available. Disabled backends are identified but cannot be selected;
catalog failures contribute no selectable models. This is not the curated
OpenCode shortlist. Issuance still verifies backend eligibility server-side.
`/grants/manage` redirects to `/dashboard#temporary-inference-tokens`.

Each newly issued token has an automatically generated name such as
`snarky-aardvark-7k3m`. Its wire format is:

```text
sk-bayleaf-grant-snarky-aardvark-7k3m.<signed-payload>.<signature>
```

The name is also in the signed payload and grant row: changing or removing the
readable prefix invalidates the token. The signature, not the name's entropy,
provides authority. The UUID remains the internal identifier used for revocation.
Issuance returns `name`; listing includes it, without returning credentials.

There are 16 adjectives, 16 animals, and a four-character base32 suffix: 28 bits
of random recognition data. A database constraint prevents duplicate names for
one owner among retained grant rows, including concurrent creation; issuance
retries collisions. Expired rows awaiting cleanup also reserve names. Names are
not globally unique, and no historical naming ledger survives row cleanup.

The dashboard displays no part of the secret credential, including no masked
input. Copy buttons use credentials held only in page memory after direct
issuance, until reload or revocation. Tokens created through an app can be named
and revoked on the dashboard, but their credentials cannot be retrieved there.
This display is safe to screen-share with respect to temporary-token credentials;
app names and destinations remain visible. Pasting a copied token can expose it.
Unnamed signed envelopes are still supported for rows with model-set authority
and show “Earlier token” with a short grant ID. No older persisted grants are
carried over by migration `0016`: it requires both old tables to be empty.

Local verification of this follow-up includes signed-name tampering/stripping,
legacy-token compatibility, per-owner name uniqueness, concurrent issuance,
and a headless Chrome check of full-credential clipboard copy, absence from DOM
and visible text, loss of Copy after reload, and revocation. The embedded
OpenChamber browser denied clipboard access; its error path displayed no secret.

### Prefilled token links (deployed 2026-11-16, Worker `2bbd4680-b2fd-4ba0-9667-031515a3f26e`)

For instructors and others who need many people to each create a token with
the same settings, such as a CI review bot's repository secret. A link like

```text
https://api.bayleaf.dev/grants/new?label=CMPM%20121%20review%20bot&scopes=inference.chat&models=openrouter:vendor/model&expires_in=2592000
```

opens a page (after sign-in, via the grant return cookie) that lists what the
token can do, using the same wording as visitor consent, and has a single *Create
token and copy* button. The credential goes straight to the clipboard and is never
rendered, so the page is screen-share safe. The person issues against their own
allowance; the link's author gains nothing and never sees the token.

Parameters are `label` (at most 80 characters), `scopes`, `models` and
`sandbox_dirs` (comma-separated), and `expires_in` in seconds. Unknown or repeated
parameters fail, so typos do not silently widen or narrow a token. Inbox scopes are
refused: only the signer knows their inbox handles. A broken link renders an
explanation before sign-in. `POST /grants/new` (session, same-origin) re-parses the
same query string, so the page and issuance cannot disagree. The label is stored as
`client_name` with a null `redirect_uri`; the dashboard tooltip shows “Created from
a link”. The dashboard's create form has a *Copy prefilled link* builder that
writes these links from the form's current settings.

This is not a delegation protocol: unlike visitor-funded authorization, no app
receives the token, and nothing binds where it is pasted. The label is
author-supplied text on a BayLeaf page, the same trust level as an app's consent
name.

## Terms and authority

- **App / OAuth client:** software asking for access. No durable app registry.
- **Client descriptor:** signed metadata with an exact callback and self-supplied
  display name, valid for ten minutes. Stateless on BayLeaf. Not a developer identity.
- **Authorization transaction:** a ten-minute browser-bound consent attempt;
  after approval the code lasts at most two minutes and is redeemable once.
- **Grant:** one owner's permission to exercise a set of scopes (inference ones bound
  to 1–16 backend-qualified standard-inference models) until a deadline. One grant corresponds to one bearer token. No renewal.
- **Token / temporary key:** a signed credential exercising that grant. It is
  transferable, not cryptographically bound to an app or browser origin.
- **Allowance:** the owner's existing inference allowance, shared by all their
  grants and ordinary API use: with `ALLOWANCES_ENABLED` on, the account's
  5-hour session and weekly dollar meters and its concurrency limit (OpenRouter
  and Sealed in one pool), plus the daily request counters of `vertex:` and
  `bedrock:`; with it off, the backend-specific budget or request quota. Minting
  grants never creates provider budgets, resets request counters, or empties
  meters, and a token can never redeem an allowance reset.

Direct issuance and visitor authorization produce the same token type. Only
`POST /v1/chat/completions` accepts tokens for all enabled standard backends;
`POST /v1/responses` currently supports OpenRouter only; `POST /v1/decisions`
also accepts temporary tokens, with the request model required to belong to
the authorized set. Each needs its `inference.*` scope. Apart from the
non-inference scopes above (including bound inbox reading and archiving, and
bound sandbox-folder file reads and writes), there is no model listing, Sealed,
inbox management, other sandbox operations, account management, minting,
or refresh capability.
Fallback model lists, route overrides, and provider plugins are rejected.
OpenRouter retains its published-weights check on inference. Backend-specific
enablement gates and existing provider policies continue to apply.

### Standard backend scope

Grants store fully qualified model IDs (`openrouter:…`, `vertex:…`, or
`bedrock:…`) and enforce membership before routing. Array entries must be
backend-qualified, with no decision-type prefix such as `choice:` or `noul:`.
A bare OpenRouter slug is accepted only in the legacy singleton `model`
shorthand and normalized to `openrouter:` before persistence. Stored arrays
contain qualified IDs exclusively. Matching text after different prefixes does not confer the
same authority.

- OpenRouter: existing published-weights eligibility and per-owner provider key;
  with `ALLOWANCES_ENABLED` on, admitted against and settled to the owner's
  dollar meters, like the owner's own requests.
- Vertex: enabled flag and membership in its supported catalog; existing GCP
  credential and per-user daily request limit.
- Bedrock: enabled flag and membership in its ZDR-capable live catalog; existing
  Bedrock credential and per-user daily request limit. Its existing unresolved
  published-weights/institutional gates still prevent production enablement.

Both alternate-backend counters are updated atomically, shared by the ordinary
API key and all its temporary tokens. Disabling a backend blocks outstanding
tokens immediately. A code exchange also rechecks model eligibility. Sealed is
excluded because BayLeaf cannot inspect its encrypted model field to enforce
model-set authority. Production Vertex and Bedrock remain disabled.

## Direct use

On the API dashboard, open **Create a token** in the **Temporary inference
tokens** card. New tokens have a **Copy token** button beside their public name.
The card lists active tokens from both issuance paths and lets the owner revoke
them individually.

Agents and scripts can use an ordinary personal BayLeaf key:

```http
POST /grants
Authorization: Bearer <ordinary-personal-key>
Content-Type: application/json

{"models":["<backend-qualified model ID>","<another backend-qualified model ID>"],"expires_in":3600}
```

Add `"scopes": [...]` to request other authority; without it the token gets
`inference.chat` only. Keep `models` only while an `inference.*` scope is selected:
a request for, say, just `web.search` must omit `models` or it is rejected. Inbox
scopes likewise need `inboxes` (handles from `GET /grants/inboxes`), and sandbox-file
scopes need `sandbox_dirs` (folder names). The result contains `grant_id`, `name`, `key` (also
`access_token`), `token_type: Bearer`, `scopes`, `models`, legacy `model` (the first
entry, only when `models` is nonempty), `inboxes`, `sandbox_dirs`, `base_url`, `expires_at` (Unix seconds), and `expires_in`. Copy the token
into the inference client's API-key setting. Do not put it in URLs or logs.

Use `GET /grants` to list your active grants and `DELETE /grants/{grant_id}` to
revoke one. Both require an ordinary personal key or a BayLeaf browser session.
Campus Pass cannot issue grants because it has no personal allowance owner.
Cookie-authenticated mutations require a same-origin `Origin` header.

Lifetime is a positive integer, bounded by `GRANTS_MAX_SECONDS` (default 3600).
An excessive request fails with the actual maximum instead of silently truncating.

## Visitor-funded apps

BayLeaf-specific stateless client onboarding wraps an authorization-code + S256
PKCE handoff. This is not CIMD, dynamic client registration, or a general OAuth
authorization server. The token exchange accepts JSON, not form-encoded OAuth
requests. No client secret or refresh token is issued.

1. Generate a cryptographically random PKCE verifier and random `state`. Keep
   them in the initiating tab's `sessionStorage` during the handoff.
2. `POST /grants/clients` with JSON `client_name` and `redirect_uri`. Save the
   returned `client_id` (an expiring signed descriptor). This writes no database row.
3. Navigate to `/grants/authorize` with query parameters:
   `client_id`, `response_type=code`, optional `scopes`, `models` and `sandbox_dirs` (JSON array query values), `expires_in`, `state`,
   `code_challenge` (base64url SHA-256 of verifier), `code_challenge_method=S256`.
4. BayLeaf signs the visitor in if needed and shows explicit consent naming the
   account, destination origin, exact callback, every scope and model, and duration
   (with `identity.read`, that the app will learn the visitor's email). With an
   inbox scope, the visitor chooses which of their inboxes to share there; apps do
   not send `inboxes`. With a sandbox-file scope, the app names the folders and the
   page shows each exact path. App names are
   visibly self-supplied. No remembered app-level consent. The legacy `model`
   singleton query parameter is accepted instead of `models`, never alongside it.
5. BayLeaf redirects to the exact callback with `code` and `state`, or with
   `error=access_denied` and `state`. Check state before proceeding. Remove these
   parameters from the address bar. BayLeaf errors before consent stay on BayLeaf.
6. `POST /grants/token` with JSON:

   ```json
   {
     "grant_type": "authorization_code",
     "code": "<callback code>",
     "client_id": "<same signed descriptor>",
     "redirect_uri": "<same exact callback>",
     "code_verifier": "<original verifier>"
   }
   ```

7. Use `access_token` in the Authorization bearer header. Keep it in memory when
   practical. All grant API responses are `Cache-Control: no-store`. Browser CORS
   allows token exchange and inference without cross-site cookies.

Grant lifetime starts at approval, not redemption. The descriptor must be valid
when starting authorization; its subsequent expiry does not invalidate the
already-created transaction. A new authorization in the same browser supersedes
the browser proof for the previous flow: restart that tab's flow if needed.

### Local development

Callbacks support HTTPS, or HTTP with exactly `localhost`, `127.0.0.1`, or `[::1]`.
No public metadata hosting, TLS certificate, or tunnel is needed. The user's
browser follows the redirect; BayLeaf never fetches the callback.

Use an explicit path, for example `http://localhost:5173/`, and preserve its exact
spelling and port. These three hosts are different browser origins. Arbitrary
loopback aliases, numeric address tricks, userinfo, fragments, URL normalization,
and callback query parameters named `code`, `state`, or `error` are rejected.
An IPv6 listener may need separate configuration from an IPv4 listener.

Run the [single-file browser example](examples/grants/index.html):

```sh
python3 -m http.server 5173 --bind 127.0.0.1 --directory api/examples/grants
```

Open `http://127.0.0.1:5173/`. Choose the API origin (production by default),
load the recommended model or enter up to 16 backend-qualified slugs, and authorize. The example
implements state validation, PKCE, denial, masked/no-display token handling, and
manual reauthorization after a 401. A selector lets each inference request use
one authorized model. A page reload forgets the token.

### Expiry and errors

Expired tokens receive `401`, `WWW-Authenticate: Bearer error="invalid_token"`, and
JSON `error.code: "token_expired"`. This works even after cleanup removes the grant
row because the token's expiry is signed. Revoked, forged, or otherwise invalid
tokens receive `401 invalid_token`. The header is exposed to browser JavaScript.

Wrong-model or out-of-scope requests receive `403 insufficient_scope`; unknown scope
names receive `400 invalid_scope`. An empty or non-string `scopes` array is
`400 invalid_request` at `POST /grants` (request-schema validation) but
`400 invalid_scope` at `GET /grants/authorize`, which parses its JSON query value. Offer a
manual authorization action after a 401; do not build an automatic redirect loop.
Fresh approval creates a new grant, rather than silently refreshing the old one.
Expiry/revocation prevents new requests; it does not abort an in-flight completion.

## Storage and operation

`inference_grants` holds ID, owner email, owner-key fingerprint, models, scopes
(`scopes_json`, from migration `0020`; NULL fails closed), bound inbox handles
(`inboxes_json`, from migration `0021`; NULL without an inbox scope), bound sandbox
folder names (`sandbox_dirs_json`, from migration `0022`, applied 2026-11-11; NULL
without a sandbox-file scope), timestamps,
and optional app name/callback. Tokens are signed using purpose-separated HMAC;
the signature is the credential verifier, not a stored plaintext secret. Tokens
cannot be used as login cookies, client descriptors, or consent proofs.

`grant_transactions` holds browser-proof and code hashes, PKCE challenge, app
metadata, authorized models, scopes and app-named sandbox folders, state, and (after approval) owner-key fingerprint, grant deadline and chosen inboxes.
Both tables persist only `models_json TEXT NOT NULL`, with no singular model
column. The optional HTTP `model` input shorthand and first-model response alias
do not create a second source of stored authority.
Neither table stores inference content. The existing hourly scheduler deletes
expired transactions and grants when enabled, so expiry leaves at most an hour's
cleanup lag. Revocation deletes a grant immediately. There is no extra per-grant
spend ledger. Existing provider accounting remains authoritative.

An owner-key fingerprint prevents outstanding grants and approved transactions
from reviving after the owner's normal API key is revoked and reissued. No upstream
key is created by issuance; inference uses each backend's normal credential and
account-limit path. OpenRouter uses its existing per-owner provisioning/healing code.

### Rollout and rollback

1. Run `npm run test:grants`, `npm run test:previews`, and `npx tsc --noEmit`.
2. Apply D1 migrations through `0016` before deploying the multi-model revision.
   Migration `0016` requires both grant tables to be completely empty and fails
   before dropping tables otherwise. Do not delete rows to bypass this gate;
   pause issuance, let existing work expire and clean up normally, then recheck.
   Initial enablement also requires `GRANTS_ENABLED=true`. The scoped revision
   additionally requires, in order: apply migration `0020` (backfills existing
   rows with the three inference scopes), deploy the Worker, then re-run the
   migration's two idempotent backfill UPDATEs once, since rows the old Worker
   inserted in between have NULL scopes and would fail closed.
3. Verify real campus login, direct dashboard issuance, and a local callback with
   a small real inference request. Local synthetic tests do not verify live OIDC.
4. Disable `GRANTS_ENABLED` and deploy to stop new issuance and token use. Cleanup
   also pauses while disabled. Re-enabling restores unexpired, unrevoked grants.

The OpenAPI document includes issuance, listing, revocation, descriptor issuance,
and code exchange. This guide describes the browser authorization endpoint.

### Local verification (2026-09-29)

The workerd/D1 grant harness verifies both issuance paths, concurrent one-time
redemption, expiry, revocation, owner rotation, scope/model restrictions, cookie
CSRF, callback validation, and cleanup with synthetic accounts and upstreams.
The existing 25 preview security checks also pass. An actual browser completed
local app → consent → local callback → token exchange → synthetic inference,
and created a masked token on the management page. Revocation and the management
layout were also checked at mobile width. Browser testing caught and
fixed a `no-referrer` policy that suppressed the consent form's `Origin` header.
The full fresh CILogon handoff and real inference through a disposable token
have not yet been qualified in production.

### Production rollout (2026-09-29)

Applied migration `0011` to `bayleaf-keys` and deployed Worker version
`1689e9c9-2973-4de2-a2ba-d77795a999b1` with `GRANTS_ENABLED=true` and a 3600-second
maximum. Previous version: `b996b095-a72c-423c-8a06-9b66f399c875`.
Live health, OpenAPI, enabled `llms.txt`, all three loopback descriptor forms,
and unsafe-HTTP callback rejection passed. Using an existing signed-in browser
session, the dashboard displayed the feature and created/revoked a 60-second
token for the recommended model. No real inference was requested in this smoke
check. No commit or push accompanied this deployment; GitHub-hosted guide and
privacy changes remain local pending publication.

Named-token revision: migration `0012` applied and Worker version
`2b03bf25-c926-409e-9df9-5945d597d507` deployed on 2026-09-29. Verified the live
integrated card, three-model dropdown, compact named-token row, and creation and
revocation of a 60-second token. `llms.txt` remains unchanged from initial rollout.
