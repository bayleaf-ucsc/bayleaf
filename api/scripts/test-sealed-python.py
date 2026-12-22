#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["tinfoil[openai]==0.16.1", "httpx"]
# ///
"""Offline V3 routing, EHBP wire checks and real malformed-document refusal."""
import base64
from datetime import UTC, datetime, timedelta
from http.server import HTTPServer
import importlib.util
import json
from pathlib import Path
import threading
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey
import httpx
from tinfoil import AttestationError, NetworkError, OpenAIClient
from tinfoil.verifier import KEY_X25519_HPKE_V1_FORMAT, Verifier, VerificationError
from sealed.client import decisions, mount, router

BASE = "https://api.bayleaf.dev/sealed"
HOST = "synthetic.tinfoil.sh"
CANARY = "SYNTHETIC-CONTENT"


def synthetic_report():
    key = X25519PrivateKey.generate().public_key().public_bytes_raw().hex()
    facts = SimpleNamespace(crypto_material=(), hpke_public_key=key, hpke_pq_public_key=None,
                            hpke_public_key_format=KEY_X25519_HPKE_V1_FORMAT, tls_public_key_fp="ab"*32,
                            freshness_expires_at=datetime.now(UTC) + timedelta(minutes=1))
    return SimpleNamespace(metadata=SimpleNamespace(host=HOST), verified_facts=facts)


class Routing(unittest.TestCase):
    def setUp(self):
        self.requests = []
        self.enterContext(patch("socket.socket.connect", side_effect=AssertionError("network forbidden")))
        self.enterContext(patch("httpx.HTTPTransport.handle_request", side_effect=self.relay))

    def relay(self, request):
        self.requests.append(request)
        if request.method == "POST":
            # A plaintext success must never be accepted as a completion.
            return httpx.Response(200, stream=httpx.ByteStream(b'{"answers":[]}'))
        if self.redirect:
            return httpx.Response(302, headers={"Location": "https://other.invalid/"})
        headers = {"Tinfoil-Router-Host": HOST}
        return httpx.Response(200, headers=headers, stream=httpx.ByteStream(b"{}"))

    redirect = False

    def test_mount(self):
        self.assertEqual(mount(BASE + "/v1/"), BASE)
        for url in ("", "https://other.invalid/sealed", "https://api.bayleaf.dev/v1/", BASE + "?query"):
            with self.assertRaises(ValueError):
                router(url)
        self.assertFalse(self.requests)

    def test_no_redirect(self):
        self.redirect = True
        with self.assertRaises(NetworkError):
            router(BASE)
        self.assertTrue(self.requests)
        self.assertTrue(all(r.url.host == "api.bayleaf.dev" for r in self.requests))

    def test_real_verifier_refuses_both_paths(self):
        with self.assertRaises(AttestationError) as caught:
            router(BASE)
        self.assertIsInstance(caught.exception.__cause__, VerificationError)
        self.assertEqual(self.requests[1].url.params["exclude"], HOST)
        self.assertEqual(self.requests[-1].url.params["enclave"], "inference.tinfoil.sh")
        for request in self.requests:
            self.assertEqual(request.method, "GET")
            self.assertNotIn("authorization", request.headers)
            self.assertIn(request.url.path, ("/sealed/router-attestation", "/sealed/.well-known/tinfoil-attestation"))
            self.assertRegex(request.url.params["nonce"], "^[0-9a-f]{64}$")
        self.assertEqual(len({r.url.params["nonce"] for r in self.requests}), len(self.requests))

    def test_real_sealing_with_synthetic_verification(self):
        with patch.object(Verifier, "verify_v3", return_value=synthetic_report()), router(BASE) as connection:
            connection.reverify()
            chat = OpenAIClient(connection, api_key="synthetic", max_retries=0)
            with self.assertRaises(AttestationError):
                decisions(connection, "synthetic", {"input": CANARY})
            with self.assertRaises(AttestationError):
                chat.chat.completions.create(model="test", messages=[{"role": "user", "content": CANARY}])
        posts = [r for r in self.requests if r.method == "POST"]
        self.assertEqual([str(r.url) for r in posts], [BASE + "/v1/decisions", BASE + "/v1/chat/completions"])
        for request in posts:
            self.assertEqual(request.headers["authorization"], "Bearer synthetic")
            self.assertEqual(request.headers["x-tinfoil-enclave-url"], "https://" + HOST)
            self.assertRegex(request.headers["ehbp-encapsulated-key"], "^[0-9a-f]{64}$")
            self.assertNotIn(CANARY.encode(), request.read())


class MutationHarness(unittest.TestCase):
    def test_all_mutations_reach_both_paths(self):
        path = Path(__file__).with_name("harness-sealed-attestation.py")
        spec = importlib.util.spec_from_file_location("mutation_harness", path)
        harness = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(harness)
        report = synthetic_report()
        material = {"items": [{"id": "hpke", "data": report.verified_facts.hpke_public_key}]}
        original = Verifier.verify_v3

        def fixture(nonce):
            return {"challenge": {"nonce": nonce, "report_data": "a"*128},
                    "cpu_evidence": {"report_base64": "YWJj"}, "collateral": [],
                    "crypto_material": base64.b64encode(json.dumps(material).encode()).decode()}

        def upstream(base, path, **params):
            return {"Tinfoil-Router-Host": HOST}, json.dumps(fixture(params["nonce"])).encode()

        def verify(self, doc, nonce, pin):
            # Accept only our exact synthetic control. Exercise SDK rejection
            # of malformed fixtures; live documents are a separate qualification.
            if json.loads(doc) == fixture(nonce.hex()):
                return report
            return original(self, doc, nonce, pin)

        server = self.enterContext(HTTPServer(("127.0.0.1", 0), harness.Handler))
        server.base = BASE
        server.served = dict(mutate=None, paths=set(), failed=False)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.shutdown)
        local = f"http://127.0.0.1:{server.server_port}/sealed"
        with patch.object(harness, "document", upstream), patch.object(Verifier, "verify_v3", verify), \
                patch.dict("os.environ", {"SEALED_OPENCODE": "0", "NO_PROXY": "*"}):
            self.assertEqual(harness.check(local, local, None, server.served), 0)


if __name__ == "__main__":
    unittest.main()
