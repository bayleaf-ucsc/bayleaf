# BayLeaf Sealed relay (#55)

**Status: V3 and legacy relays enabled in production.** See
[qualification](evidence/2026-12-22-sealed-v3.md) for the Python streamed
request and remaining client checks. Migrate pinned clients before January 16,
2027. Use explicit EHBP and both attestation fetchers at the same `/sealed`
mount. The client verifies each document. Never enable direct SDK defaults
or retry a failed request through standard inference.

Use [allowances](ALLOWANCES.md) for settlement and legacy limits. Read
[credential handling](INFERENCE.md) before changing authentication.

Clients verify hardware attestation and encrypt request bodies to the enclave's
HPKE key (EHBP, RFC 9180 HPKE at the application layer, independent of TLS).
Even a logging build of `src/routes/sealed.ts` would see only ciphertext in the body.

> BayLeaf carries encrypted traffic but does not possess the enclave-bound key
> required to read it. Plaintext requests are rejected rather than downgraded.

Metadata is explicitly **not** covered. BayLeaf still sees caller identity,
timing, byte sizes, request counts, and (non-streaming) token usage. It can
also, without any key, replay a sealed request and choose which response to
deliver, truncate a response at a chunk boundary, and rewrite unsealed
headers and status (EHBP §7.5). The content claim assumes Tinfoil keeps no
per-credential state that a later request can read back, since BayLeaf holds
the credentials (issue #182). Say both halves.

Clients must verify SEV-SNP hardware, Sigstore provenance against a pinned
config repository, runtime measurement and HPKE key binding. BayLeaf cannot
enforce client pinning. Revisit `/sealed/policy` only if a client can consume
an accepted-measurement policy (#62). See [enablement history](evidence/2026-12-22-api-history.md).

## Routes

Sealed is deliberately **not** an `ALT_BACKENDS` row. It has no `<prefix>:` model
routing and it never forwards plaintext, so it shares no code with
`routes/proxy.ts`. The plaintext proxy parses JSON for schema validation,
attribution, model routing, metering, and replayable credential healing;
`sealed.ts` must never parse the body. These opposite obligations are why Sealed
is a separate route and **must never become a mode flag on the plaintext proxy**.

```
GET      /sealed/health        Kill-switch state + upstream reachability
GET|POST /sealed/attestation   Legacy bundle (both verbs during transition)
GET      /sealed/router-attestation                 V3 router selection and document
GET      /sealed/.well-known/tinfoil-attestation    V3 enclave document
GET      /sealed/models        Tinfoil catalog with bare model IDs
GET      /sealed/catalog       Curated Sealed chat models and prices for self-configured clients (wellknown.ts)
POST     /sealed/v1/*          EHBP ciphertext relay. POST only. Includes decisions (DECISIONS.md).
```

## Invariants

1. `SEALED_ENABLED` must equal `"true"`; anything else 503s the whole lane,
   `/sealed/health` included.
2. **`/sealed/v1/*` is POST-only, as defense in depth.** Older EHBP text let a
   bodyless request carry a key and get an encrypted reply that a relay could
   hijack; current EHBP (§5.1, §5.2, §7.4) answers bodyless requests in
   plaintext with no key, so a GET here would just be a plaintext enclave
   reply on a lane that promises none. The catalog lives at `/sealed/models`.
   Note the stronger adversary: BayLeaf holds every user's `tk_` and can
   originate its own EHBP sessions, so key substitution was never its best
   attack. Confidentiality against that adversary rests on EHBP plus upstream
   statelessness per credential; see the comment block in `sealed.ts`, the
   ProVerif model in `fv/ehbp-proverif/`, and issue #182.
3. Require `Ehbp-Encapsulated-Key` and validate only documented formats
   (`EhbpEncapsulatedKeySchema`): 64 hex digits for X25519 or 2240 for
   hybrid encapsulation. The response nonce stays 64 hex digits.
   Header shape alone cannot establish successful client verification.
4. `X-Tinfoil-Enclave-Url` is **untrusted input**, allowlisted to `https` +
   `*.tinfoil.sh`. Without it, our credential-substituting relay is an open
   proxy. The upstream path comes from *our* routing, never from the header.
5. Client-supplied `tk_`/`admin_` credentials are rejected (403); the caller's
   BayLeaf credential is stripped and the server-side key substituted. Headers
   are built by **allowlist**, not copy-and-delete, so nothing leaks by
   forgetting to strip it.
6. The body is never parsed, cloned, buffered, schema-validated, or logged. No
   `c.req.json()`, `.text()`, `.arrayBuffer()`, or `.clone()` on this route.
7. A 2xx upstream response must carry a valid `Ehbp-Response-Nonce` or we return
   502. That header is the fail-closed signal that the reply came back encrypted.
8. No fallback to `/v1/*`, ever. Every failure is an error, never a downgrade.
9. V3 attestation GETs carry no credentials or inference bodies. Forward
   the challenge and optional exclusions to the fixed ATC router endpoint;
   for enclave refresh validate the host and forward only the challenge
   to its fixed well-known path. Reject redirects, avoid caching, preserve
   `Tinfoil-Router-Host` and expose it to browsers. Allow SDK headers on
   preflight. See [Tinfoil's proxy contract](https://docs.tinfoil.sh/guides/proxy-server.md).

## Workers transport

- Workers lacks `redirect: 'error'`. Keep both parts of `NO_REDIRECT`: request
  `manual` and explicitly reject 3xx responses.
- Preserve `Content-Encoding: identity`. Edge gzip can corrupt length-prefixed
  EHBP frames read before HTTP decoding. Buffered clients may hide the failure.
- Workers drops HTTP trailers. Only non-streaming replies expose the usage
  header. It can reveal the model, cached and uncached tokens and `cost_usd`.
  See [Campus Pass accounting](ALLOWANCES.md#campus-pass-meters).

## Testing

**Testing the lane requires keyed auth off-campus.** `scripts/harness-sealed.py`
honours `SEALED_AUTH`, defaulting to `campus`. Campus Pass only resolves from a
campus IP, so verifying a deployed instance from elsewhere needs a
`sk-bayleaf-` token: `SEALED_BASE=https://api.bayleaf.dev/sealed
SEALED_AUTH=sk-bayleaf-... ./scripts/harness-sealed.py`. Use the operator's own
key; do not seed a synthetic `user_keys` row or borrow the probe key. Prefer
keyed auth anyway, since Campus Pass shares an env-held pool key and so skips
the per-user credential path. An existing key still exercises only the stored
credential, not first-use minting, compare-and-swap, or healing. The Tinfoil SDK requires HTTPS, including locally.
