#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["tinfoil==0.16.1", "certifi", "httpx"]
# ///
"""Verify fresh V3 documents through a local relay, then reject mutations.

Each request needs its own genuine nonce-bound document, including retries.
After a rejected candidate, end discovery so the SDK must also verify the
fallback router through the second relay. No inference unless SEALED_OPENCODE=1.
"""
import base64
import http.server
import json
import os
from pathlib import Path
import ssl
import tempfile
import threading
from urllib.parse import parse_qs, urlsplit

import certifi
from tinfoil import AttestationError
from tinfoil.verifier import VerificationError

from sealed.client import document, mount, router
from sealed_opencode_check import qualify

DISCOVER = "/router-attestation"
REFRESH = "/.well-known/tinfoil-attestation"


def flip(item, key):
    value = item[key]
    item[key] = ("0" if value[0] != "0" else "1") + value[1:]


def wrong_nonce(doc):
    flip(doc["challenge"], "nonce")


def wrong_key(doc):
    material = json.loads(base64.b64decode(doc["crypto_material"]))
    key = next(item for item in material["items"] if item["id"] == "hpke")
    flip(key, "data")
    doc["crypto_material"] = base64.b64encode(json.dumps(material).encode()).decode()


MUTATIONS = {
    "challenge nonce": wrong_nonce,
    "challenge report data": lambda d: flip(d["challenge"], "report_data"),
    "CPU report": lambda d: flip(d["cpu_evidence"], "report_base64"),
    "HPKE key": wrong_key,
    "missing collateral": lambda d: d.pop("collateral"),
}


class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        url = urlsplit(self.path)
        path = url.path.removeprefix("/sealed")
        if path not in (DISCOVER, REFRESH):
            self.send_error(404)
            return
        params = parse_qs(url.query)
        if path == DISCOVER and "exclude" in params:
            # No more candidates: exercise the SDK's attested fallback.
            self.send_error(503)
            return
        state = self.server.served
        try:
            headers, data = document(self.server.base, path, **{k: v[0] for k, v in params.items()})
            host = headers["Tinfoil-Router-Host"] if path == DISCOVER else None
            doc = json.loads(data)
            if doc["challenge"]["nonce"] != params["nonce"][0]:
                raise ValueError("Upstream did not answer the requested challenge")
            if state["mutate"]:
                state["mutate"](doc)
                data = json.dumps(doc).encode()
            state["paths"].add(path)
        except Exception:
            state["failed"] = True
            self.send_error(502)
            return
        self.send_response(200)
        if host:
            self.send_header("Tinfoil-Router-Host", host)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *args):
        pass


def check(base, local, cert, served):
    with router(base) as control:
        control.reverify()
    with router(local) as control:
        control.reverify()
    if served["failed"] or served["paths"] != {DISCOVER, REFRESH}:
        print("INCONCLUSIVE: genuine control did not exercise both relays")
        return 2
    print("PASS: fresh discovery and refresh through local relay")
    status = 0
    for name, mutate in MUTATIONS.items():
        served.update(mutate=mutate, paths=set(), failed=False)
        try:
            with router(local):
                print(f"FAIL: accepted mutation: {name}")
                return 1
        except AttestationError as error:
            if (not isinstance(error.__cause__, VerificationError) or served["failed"]
                    or served["paths"] != {DISCOVER, REFRESH}):
                print(f"INCONCLUSIVE: {name} did not reach both verification paths cleanly")
                status = 2
            else:
                print(f"PASS: verifier refused mutation: {name}")
    if os.environ.get("SEALED_OPENCODE") == "1":
        result = qualify(base, local, str(cert), served, wrong_nonce)
        print(f"{result}: OpenCode genuine inference then nonce mismatch")
        if result == "FAIL":
            return 1
        if result == "INCONCLUSIVE":
            return 2
    return status


def main():
    base = mount(os.environ.get("SEALED_BASE", "https://localhost:8787/sealed"))
    cert = Path(os.environ["SEALED_CA"]).resolve()
    key = os.environ.get("SEALED_KEY", cert.with_name("dev-key.pem"))
    port = int(os.environ.get("SEALED_TAMPER_PORT", "8799"))
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(cert, key)
    with tempfile.TemporaryDirectory() as temp, http.server.HTTPServer(("127.0.0.1", port), Handler) as server:
        roots = Path(temp) / "roots.pem"
        roots.write_bytes(Path(certifi.where()).read_bytes() + b"\n" + cert.read_bytes())
        os.environ["SSL_CERT_FILE"] = str(roots)
        server.base = base
        server.served = dict(mutate=None, paths=set(), failed=False)
        server.socket = context.wrap_socket(server.socket, server_side=True)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            return check(base, f"https://localhost:{server.server_port}/sealed", cert, server.served)
        finally:
            server.shutdown()


if __name__ == "__main__":
    raise SystemExit(main())
