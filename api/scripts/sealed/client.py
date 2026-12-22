"""BayLeaf Sealed V3: verify locally, relay both discovery and refresh."""
import time
from urllib.parse import urlsplit

import httpx
import tinfoil
from tinfoil import EHBP, RouterHTTPClient


def mount(url: str) -> str:
    # An empty EHBP proxy URL would select direct inference. Accept the old
    # OpenAI-style URL as input, but let the SDK append /v1/ exactly once.
    url = url.rstrip("/").removesuffix("/v1")
    parsed = urlsplit(url)
    if url != "https://api.bayleaf.dev/sealed" and not (
        parsed.scheme in ("http", "https") and parsed.hostname in ("localhost", "127.0.0.1", "::1")
        and parsed.path == "/sealed" and parsed.username is None and not parsed.query and not parsed.fragment
    ):
        raise ValueError("Expected the BayLeaf /sealed mount or a local test relay")
    return url


def document(base: str, path: str, **params: str) -> tuple[httpx.Headers, bytes]:
    # The SDK's built-in relays follow HTTPS redirects. Use its public fetcher
    # callbacks to confine even unauthenticated discovery to the same origin.
    headers = {"Tinfoil-SDK": "tinfoil-python", "Tinfoil-SDK-Version": tinfoil.__version__,
               "Accept-Encoding": "identity"}
    deadline = time.monotonic() + 30
    with httpx.stream("GET", base + path, params=params, headers=headers,
                      follow_redirects=False, timeout=30) as response:
        response.raise_for_status()
        if response.headers.get("content-encoding", "identity").lower() != "identity":
            raise ValueError("Unexpected attestation encoding")
        data = bytearray()
        for chunk in response.iter_raw():
            if len(data) + len(chunk) > 32 * 1024 * 1024 or time.monotonic() > deadline:
                raise ValueError("Attestation exceeded size or time limit")
            data.extend(chunk)
        return response.headers, bytes(data)


def router(base: str) -> RouterHTTPClient:
    base = mount(base)

    def candidate(nonce: bytes, exclude: list[str]):
        params = {"exclude": ",".join(exclude)} if exclude else {}
        headers, data = document(base, "/router-attestation", nonce=nonce.hex(), **params)
        host, = headers.get_list("Tinfoil-Router-Host")
        return host, data

    def refresh(host: str, nonce: bytes):
        return document(base, "/.well-known/tinfoil-attestation", nonce=nonce.hex(), enclave=host)[1]

    return RouterHTTPClient(
        transport=EHBP(proxy_url=base),
        fetch_attestation=refresh,
        fetch_router_attestation=candidate,
    )


def decisions(connection: RouterHTTPClient, key: str, payload: dict):
    # V3 has no OpenAI .decisions resource. Send the native JSON through
    # the same attested transport as chat, retaining the response headers.
    response = connection.http_client.post(
        connection.base_url + "v1/decisions",
        headers={"Authorization": f"Bearer {key}"}, json=payload,
    )
    return response.raise_for_status()
