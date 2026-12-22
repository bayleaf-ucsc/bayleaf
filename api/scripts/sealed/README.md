# BayLeaf Sealed Local Proxy

This is a generic local OpenAI-compatible proxy backed by the Tinfoil Python
SDK. The SDK verifies the Tinfoil enclave before the listener starts and
EHBP-encrypts every inference body before it reaches BayLeaf. It works with any
client that can target an OpenAI-compatible base URL. The local client and
proxy handle plaintext. Keep the unauthenticated listener on loopback and use
it only on a trusted machine.

**V3 migration:** these scripts require both V3 relay routes on the target
Worker. Both are live on BayLeaf. Keep `client.py` beside `proxy.py`
and `canary.py`. The scripts pin `tinfoil[openai]==0.16.1` and use
`RouterHTTPClient` with explicit `EHBP(proxy_url="https://api.bayleaf.dev/sealed")`.
The SDK verifies each fresh challenge locally. Its two fetch callbacks use
`/sealed/router-attestation` for discovery and
`/sealed/.well-known/tinfoil-attestation` for refresh or fallback. They refuse
redirects. Discovery can select another attested router; inference stays
encrypted through BayLeaf. The proxy accepts a trailing `/v1/` in
`BAYLEAF_SEALED_URL` and normalizes it to the mount.

## Run

Requires Python 3.11+ and `uv`:

```bash
export BAYLEAF_API_KEY=sk-bayleaf-...
uv run --script api/scripts/sealed/proxy.py
```

Campus Pass is supported on the UCSC network by setting `BAYLEAF_API_KEY=campus`.
Choose another local port with `BAYLEAF_SEALED_PORT=3311`.

The listener serves `POST /v1/chat/completions` and `POST /v1/decisions`.
Decisions use Tinfoil's native schema (`input`, a `questions` list of
`predicate`/`choice`/`score`), not the standard lane's `state`/`noul` shape;
pick a `decision-*` model from the catalog.
V3 sends decisions through the router's attested HTTP client directly.

The proxy intentionally has no plaintext fallback. If attestation, the BayLeaf
relay, or EHBP fails, the request fails. Do not point OpenCode at
`https://api.bayleaf.dev/sealed/v1` directly: a generic OpenAI client cannot
produce EHBP ciphertext.

## OpenCode and OpenChamber Example

Add this provider to `opencode.json` (the same OpenCode runtime is used by
OpenChamber):

```json
{
  "model": "bayleaf-sealed/gpt-oss-120b",
  "provider": {
    "bayleaf-sealed": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "BayLeaf Sealed",
      "options": {
        "baseURL": "http://127.0.0.1:3310/v1",
        "apiKey": "local-proxy"
      },
      "models": {
        "gpt-oss-120b": { "name": "gpt-oss-120b" }
      }
    }
  }
}
```

The model IDs must be the bare IDs returned by `GET https://api.bayleaf.dev/sealed/models`.
The `local-proxy` value is not a provider credential and is never forwarded.

BayLeaf receives identity, timing, sizes, request counts, and (for non-streaming
responses) token and model metadata. The attested enclave decrypts prompts
and encrypts completions. BayLeaf lacks the decryption keys. The client
application controls local history.

## Qualification

From the repository root, run these synthetic tests without credentials:

```bash
uv run --script api/scripts/test-sealed-python.py
python3 -B api/scripts/test-sealed-opencode-check.py
```

The first exercises real client verification failures and EHBP sealing with
a synthetic verified key. The second mocks OpenCode. Neither spends allowance.
For live checks see [TESTING.md](../../TESTING.md). The optional OpenCode
check targets the `opencode-tinfoil@0.5.0` candidate. Before publication,
set `SEALED_PLUGIN` to the trusted local plugin entry's file URL for that
check. It requires a successful inference control before a nonce mismatch
can count as a verifier refusal.
