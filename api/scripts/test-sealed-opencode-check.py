"""Offline qualification tests: subprocess is mocked, never invoke inference."""
import json
import subprocess
import unittest
from unittest.mock import patch

from sealed_opencode_check import qualify, verdict

CANARY = "SEALED-GENUINE-CONTROL-OK"


def result(code=0, text="", error=""):
    stdout = json.dumps({"type": "text", "part": {"text": text}}) if text else ""
    return subprocess.CompletedProcess([], code, stdout, error)


class QualificationTests(unittest.TestCase):
    def setUp(self):
        env = patch.dict("os.environ", {"SEALED_AUTH": "synthetic", "SEALED_PLUGIN": "file:///fixture.js"})
        env.start()
        self.addCleanup(env.stop)

    def test_verdicts(self):
        control = result(text=CANARY)
        refused = result(1, error="challenge nonce does not match the expected nonce")
        self.assertEqual(verdict(control, refused, CANARY), "PASS")
        for error in ("plugin load failed", "model not found", "Unauthorized", "invalid API key",
                      "fetch failed", "ECONNREFUSED", "unrecognized failure", "digest mismatch",
                      "attestation verification failed: fetch failed", "attestation verification failed"):
            with self.subTest(error=error):
                self.assertEqual(verdict(control, result(1, error=error), CANARY), "INCONCLUSIVE")
        for bad_control in (result(1), result(), subprocess.CompletedProcess([], 0, CANARY, "")):
            self.assertEqual(verdict(bad_control, refused, CANARY), "INCONCLUSIVE")
        self.assertEqual(verdict(control, result(text=CANARY), CANARY), "FAIL")
        self.assertEqual(verdict(control, result(1, text="unexpected answer"), CANARY), "FAIL")
        self.assertEqual(verdict(control, result(), CANARY), "INCONCLUSIVE")
        self.assertEqual(verdict(control, result(error="plugin load failed"), CANARY), "INCONCLUSIVE")

    def test_same_client_control_then_mutation(self):
        def mutate(doc):
            doc["challenge"]["nonce"] = "0" * 64

        served, calls = {}, []

        def run(command, **kwargs):
            calls.append((command, kwargs, served["mutate"]))
            served["paths"].update({"discovery", "refresh"})
            return result(text=CANARY) if len(calls) == 1 else result(1, error="nonce mismatch")

        with patch("sealed_opencode_check.subprocess.run", side_effect=run):
            self.assertEqual(qualify("https://inert.invalid/sealed", "https://localhost:8799", "/inert.pem",
                                     served, mutate), "PASS")
        self.assertEqual(len(calls), 2)
        self.assertIsNone(calls[0][2])
        self.assertIs(calls[1][2], mutate)
        self.assertEqual(calls[0][:2], calls[1][:2])
        self.assertIn("--standalone", calls[0][0])
        env = calls[0][1]["env"]
        self.assertEqual(env["HOME"], calls[0][1]["cwd"])
        self.assertNotIn("OPENROUTER_API_KEY", env)
        config = json.loads(env["OPENCODE_CONFIG_CONTENT"])
        self.assertEqual(config["plugin"][0][0], "file:///fixture.js")
        options = config["provider"]["bayleaf-sealed"]["options"]
        self.assertEqual(options["baseURL"], "https://inert.invalid/sealed/v1/")
        self.assertEqual(options["tinfoil"], {"proxyURL": "https://inert.invalid/sealed",
                         "attestationBundleURL": "https://localhost:8799", "transport": "ehbp"})
        self.assertIsNone(served["mutate"])

    def test_refusal_without_both_relays_is_inconclusive(self):
        served = {}

        def run(*args, **kwargs):
            served["paths"].add("discovery")
            return result(1, error="nonce mismatch") if served["mutate"] else result(text=CANARY)

        with patch("sealed_opencode_check.subprocess.run", side_effect=run):
            self.assertEqual(qualify("https://inert.invalid/sealed", "https://localhost", "/inert.pem",
                                     served, lambda _: None), "INCONCLUSIVE")

    def test_unavailable_control_does_not_run_mutation(self):
        for outcome in (result(1, error="plugin load failed"), FileNotFoundError(), subprocess.TimeoutExpired("inert", 1)):
            served = {}
            with patch("sealed_opencode_check.subprocess.run", side_effect=[outcome]) as run:
                self.assertEqual(qualify("https://inert.invalid", "https://localhost", "/inert.pem",
                                         served, lambda _: self.fail("mutation must not run")), "INCONCLUSIVE")
                self.assertEqual(run.call_count, 1)
            self.assertIsNone(served["mutate"])


if __name__ == "__main__":
    unittest.main()
