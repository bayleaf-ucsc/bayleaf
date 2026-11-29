"""Offline transaction tests: real runner, synthetic HTTP responses only.

Run: uv run --with httpx --with hypothesis python -m unittest discover -s chat -p 'test_retention_cleanup.py' -v
"""

import contextlib
from datetime import datetime, timedelta, timezone
import io
import json
from pathlib import Path
import subprocess
import shutil
import sys
import tempfile
import unittest
from unittest.mock import patch

import httpx
import hypothesis
from hypothesis import strategies as st
import retention_cleanup as retention


SCRIPT = Path(__file__).with_name("retention_cleanup.py")
NOW = 1_800_000_000
USER = {"id": "synthetic-user", "group_ids": [], "role": "user",
        "created_at": NOW, "last_active_at": NOW}
CHAT = {"id": "synthetic-chat", "updated_at": NOW}
CHAT_LIST = "/api/v1/chats/list/user/synthetic-user"
ORPHAN = "11111111-1111-4111-8111-111111111111"
REFERENCED = "22222222-2222-4222-8222-222222222222"
RECENT = "33333333-3333-4333-8333-333333333333"
KB = "/api/v1/knowledge/synthetic-kb/files"


def run_runner(respond, settings):
    """Run the real job against a synthetic transport with a fixed clock."""
    stdout, stderr = io.StringIO(), io.StringIO()
    with httpx.Client(transport=httpx.MockTransport(respond), base_url="https://retention.invalid") as client:
        with (
            contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr),
            patch.object(retention.time, "sleep"),
        ):
            try:
                retention.run_cleanup(client, settings, clock=lambda: NOW)
                code = 0
            except SystemExit as exc:
                code = exc.code
    return code, stdout.getvalue(), stderr.getvalue()


class RetentionTransactionTests(unittest.TestCase):
    def test_docker_copy_layout_can_import_adapter_outside_repository(self):
        root = SCRIPT.parents[1]
        dockerfile = SCRIPT.with_name("Dockerfile.retention").read_text()
        with tempfile.TemporaryDirectory() as directory:
            artifact = Path(directory)
            for relative in ("chat/retention_cleanup.py", "telemetry/adapters/chat_retention.py"):
                self.assertIn(f"COPY {relative} {relative}", dockerfile)
                target = artifact / relative
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(root / relative, target)
            result = subprocess.run(
                [sys.executable, "-I", str(artifact / "chat/retention_cleanup.py"), "--help"],
                cwd=artifact, capture_output=True, text=True,
            )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("BayLeaf Chat retention cleanup", result.stdout)

    def test_telemetry_explicit_partial_counts_and_failure_isolation(self):
        payloads = []

        def submit(build, **config):
            payloads.append((build(), config))
            raise RuntimeError("collector unavailable")

        old = NOW - 91 * 86400
        with patch.object(retention, "submit_summary", side_effect=submit):
            code, stdout, stderr, requests = self.run_cleanup({
                CHAT_LIST: [{"id": "first-private-chat", "updated_at": old},
                            {"id": "second-private-chat", "updated_at": old}],
                ("DELETE", "/api/v1/chats/second-private-chat"): httpx.Response(403),
            })
        self.assertEqual(code, 1)
        self.assertIn("chat_delete: HTTP 403", stderr)
        self.assertNotIn("status=ok", stdout)
        payload, config = payloads[0]
        self.assertEqual(payload["outcome"], "partial")
        self.assertEqual(payload["deleted"], 1)
        self.assertEqual(payload["extensions"]["counts"]["chats_scanned"], 2)
        self.assertEqual(payload["extensions"]["counts"]["chats_deleted"], 1)
        self.assertNotIn("files_total", payload["extensions"]["counts"])
        self.assertNotIn("users_deleted", payload["extensions"]["counts"])
        for value in ["first-private-chat", "second-private-chat", USER["id"], "HTTP 403"]:
            self.assertNotIn(value, json.dumps(payload))
        self.assertEqual(config["endpoint"], "https://telemetry.bayleaf.dev/v1/deletions")
        self.assertFalse(config["enabled"])

    def test_telemetry_success_and_dedicated_environment(self):
        payloads = []

        def submit(build, **config):
            payloads.append((build(), config))
            return False

        with (
            patch.object(retention, "submit_summary", side_effect=submit),
            patch.dict(retention.os.environ, {"TELEMETRY_ENABLED": "true",
                "TELEMETRY_CHAT_RETENTION_WRITE_TOKEN": "synthetic-chat-write-token",
                "OWUI_TOKEN": "private-admin-token"}),
        ):
            code, stdout, stderr, requests = self.run_cleanup()
        self.assertEqual(code, 0)
        self.assertIn("status=ok", stdout)
        payload, config = payloads[0]
        self.assertTrue(config["enabled"])
        self.assertEqual(config["service_token"], "synthetic-chat-write-token")
        self.assertEqual(payload["outcome"], "success")
        self.assertEqual(payload["extensions"]["counts"]["files_deleted"], 1)
        self.assertNotIn("private-admin-token", json.dumps((payload, config)))

    def test_telemetry_preflight_failure_keeps_counts_unknown(self):
        payloads = []
        with patch.object(retention, "submit_summary", side_effect=lambda build, **kw: payloads.append(build())):
            code, stdout, stderr, requests = self.run_cleanup({"/health": {"status": False}})
        self.assertEqual(code, 1)
        self.assertEqual(payloads[0]["outcome"], "failure")
        self.assertEqual(payloads[0]["extensions"]["counts"], {})

    def run_cleanup(self, overrides=None, settings=None):
        """Supply external HTTP, policy settings and wall clock directly.

        Route keys may include page and visit to model Phase B re-enumeration.
        Unexpected requests fail the test rather than falling through to network.
        """
        responses = {
            "/health": {"status": True},
            "/api/v1/users/": [USER],
            "/api/v1/groups/": [],
            CHAT_LIST: [],
            "/api/v1/files/": {
                "items": [{"id": ORPHAN, "created_at": NOW - 172800}], "total": 1,
            },
            "/api/v1/knowledge/": [],
        }
        responses.update(overrides or {})
        requests = []
        visits = {}

        def respond(request):
            requests.append(request)
            path = request.url.path
            if request.method == "DELETE":
                payload = responses.get(("DELETE", path), httpx.Response(200, json=True))
                if isinstance(payload, Exception):
                    raise payload
                return payload
            self.assertEqual(request.method, "GET")
            page = int(request.url.params.get("page", "1"))
            key = (path, page)
            visits[key] = visits.get(key, 0) + 1
            payload = responses.get((*key, visits[key]), responses.get(key, responses.get(path)))
            if payload is None and path not in responses and key not in responses:
                self.fail(f"Unexpected request: {request.method} {request.url}")
            if isinstance(payload, Exception):
                raise payload
            if isinstance(payload, httpx.Response):
                return payload
            return httpx.Response(200, content=json.dumps(payload), headers={"Content-Type": "application/json"})

        code, stdout, stderr = run_runner(respond, settings or retention.Settings(dry_run=False))
        return code, stdout, stderr, requests

    def assert_aborts_without_file_deletes(self, overrides):
        code, stdout, stderr, requests = self.run_cleanup(overrides)
        self.assertEqual(
            [r.url.path for r in requests if r.method == "DELETE" and r.url.path.startswith("/api/v1/files/")],
            [],
        )
        self.assertEqual(code, 1, (stdout, stderr))
        self.assertIn("FATAL:", stderr)
        self.assertNotIn("status=ok", stdout)
        return stdout, stderr, requests

    def account_case(self, user_updates=None, fresh_updates=None, **kwargs):
        old = retention.months_before(NOW, 18) - 1
        user = {**USER, "created_at": old, "last_active_at": old, **(user_updates or {})}
        fresh = {**user, "groups": [], **(fresh_updates or {})}
        overrides = {
            "/api/v1/users/": [user],
            "/api/v1/users/synthetic-user": fresh,
            "/api/v1/files/": {"items": [], "total": 0},
            **kwargs.pop("overrides", {}),
        }
        return self.run_cleanup(overrides, **kwargs)

    def test_calendar_month_cutoff_clamps_and_handles_leap_year(self):
        for date, months, expected in (
            ("2026-10-19", 18, "2025-04-19"),
            ("2026-08-31", 18, "2025-02-28"),
            ("2025-08-31", 18, "2024-02-29"),
        ):
            with self.subTest(date=date):
                actual = retention.months_before(
                    datetime.fromisoformat(date).replace(tzinfo=timezone.utc).timestamp(), months,
                )
                self.assertEqual(datetime.fromtimestamp(actual, timezone.utc).date().isoformat(), expected)

    def test_inactive_account_without_any_chats_is_deleted(self):
        code, stdout, stderr, requests = self.account_case()
        self.assertEqual(code, 0, stderr)
        self.assertIn("users_deleted=1", stdout)
        self.assertEqual([r.url.path for r in requests if r.method == "DELETE"],
                         ["/api/v1/users/synthetic-user"])
        self.assertLess(next(i for i, r in enumerate(requests) if r.url.path == "/api/v1/files/"),
                        next(i for i, r in enumerate(requests) if r.method == "DELETE"))
        self.assertTrue(all(r.url.params["order_by"] == "email" for r in requests
                            if r.url.path == "/api/v1/users/"))
        self.assertNotIn(USER["id"], stdout + stderr)

    def test_accounts_run_after_full_file_sweep_too(self):
        code, stdout, stderr, requests = self.account_case(overrides={
            "/api/v1/files/": {"items": [{"id": ORPHAN, "created_at": 1}], "total": 1},
        })
        self.assertEqual(code, 0, stderr)
        self.assertEqual([r.url.path for r in requests if r.method == "DELETE"],
                         [f"/api/v1/files/{ORPHAN}", "/api/v1/users/synthetic-user"])

    def test_account_dry_run_rechecks_but_never_deletes(self):
        code, stdout, stderr, requests = self.account_case(settings=retention.Settings())
        self.assertEqual(code, 0, stderr)
        self.assertIn("users_would_delete=1", stdout)
        self.assertTrue(any(r.url.path == "/api/v1/users/synthetic-user" for r in requests))
        self.assertFalse(any(r.method == "DELETE" for r in requests))

    def test_nonhold_memberships_and_profile_content_do_not_exempt_accounts(self):
        group = {"id": "course", "name": "course:synthetic"}
        code, stdout, stderr, _ = self.account_case(
            {"group_ids": ["course"], "bio": "private profile text"},
            {"groups": [group]},
            overrides={"/api/v1/groups/": [group]},
        )
        self.assertEqual(code, 0, stderr)
        self.assertIn("users_deleted=1", stdout)
        self.assertNotIn("private profile text", stdout + stderr)

    def test_user_delete_failure_preserves_partial_counts_and_stops(self):
        old = retention.months_before(NOW, 18) - 1
        users = [{**USER, "id": name, "created_at": old, "last_active_at": old}
                 for name in ("first", "second", "third")]
        overrides = {
            "/api/v1/users/": users,
            **{f"/api/v1/chats/list/user/{u['id']}": [] for u in users},
            **{f"/api/v1/users/{u['id']}": {**u, "groups": []} for u in users},
            ("DELETE", "/api/v1/users/second"): httpx.Response(503),
        }
        code, stdout, stderr, requests = self.account_case(overrides=overrides)
        self.assertEqual(code, 1)
        self.assertIn("users_deleted=1", stdout)
        self.assertNotIn("status=ok", stdout)
        self.assertEqual([r.url.path for r in requests if r.method == "DELETE"],
                         ["/api/v1/users/first", "/api/v1/users/second"])

    def test_invalid_or_future_account_timestamps_cannot_authorize_deletion(self):
        for field in ("created_at", "last_active_at"):
            for value in (None, "old", True, 0, -1, float("nan"), float("inf"), NOW + 1):
                with self.subTest(field=field, value=value):
                    code, stdout, stderr, requests = self.account_case({field: value})
                    self.assertEqual(code, 0, stderr)
                    self.assertIn("users_invalid_activity=1", stdout)
                    self.assertFalse(any(r.method == "DELETE" for r in requests))

    def test_recheck_protects_activity_promotion_holds_and_invalid_timestamps(self):
        for updates in (
            {"last_active_at": NOW}, {"role": "admin"}, {"role": None},
            {"last_active_at": None}, {"last_active_at": NOW + 1},
            {"groups": [{"id": "new-hold", "name": "hold:new"}]},
        ):
            with self.subTest(updates=updates):
                code, stdout, stderr, requests = self.account_case(fresh_updates=updates)
                self.assertEqual(code, 0, stderr)
                self.assertIn("users_recheck_skipped=1", stdout)
                self.assertFalse(any(r.method == "DELETE" for r in requests))

    def test_recheck_identity_or_group_errors_abort(self):
        for updates in ({"id": "different"}, {"groups": None}, {"groups": [{}]},
                        {"groups": [{"id": "g", "name": ""}]}):
            with self.subTest(updates=updates):
                code, stdout, stderr, requests = self.account_case(fresh_updates=updates)
                self.assertEqual(code, 1)
                self.assertNotIn("status=ok", stdout)
                self.assertFalse(any(r.method == "DELETE" for r in requests))

    def test_user_delete_requires_true_and_never_retries(self):
        for response in (httpx.Response(200, json=False), httpx.Response(200, text="bad"),
                         httpx.Response(503), httpx.ReadTimeout("sensitive")):
            with self.subTest(response=response):
                code, stdout, stderr, requests = self.account_case(overrides={
                    ("DELETE", "/api/v1/users/synthetic-user"): response,
                })
                self.assertEqual(code, 1)
                self.assertEqual(sum(r.method == "DELETE" for r in requests), 1)
                self.assertIn("users_deleted=0", stdout)
                self.assertNotIn("status=ok", stdout)
                self.assertNotIn("sensitive", stdout + stderr)

    def test_invalid_account_retention_setting_aborts_before_network(self):
        for months in (0, -1, True, 1.5, 100000):
            with self.subTest(months=months):
                code, stdout, stderr, requests = self.run_cleanup(
                    settings=retention.Settings(user_retention_months=months),
                )
                self.assertEqual(code, 1)
                self.assertEqual(requests, [])

    # Enumeration faults are covered generally by RetentionPropertyTests. Kept
    # here: value-validation tables the generator does not vary, OWUI's
    # 30-entry bare pages (larger than generated inventories), and one named
    # pin per historical failure class (empty remaining page, repeated page,
    # reduced or discarded total, unknown later page, unpaginated duplicate,
    # HTTP or network error, page-2 reference),
    # each deterministic rather than dependent on the random seed.
    def test_invalid_chat_lists_and_entries_abort_even_in_reference_phase(self):
        for payload in (
            None, "unexpected", 42, {"chats": None}, {"items": {}},
            {"chats": [], "items": []}, [None], [{}], [{"id": ""}],
            [{"id": 123, "updated_at": NOW}],
            [{"id": "synthetic-chat"}],
            [{"id": "synthetic-chat", "updated_at": "recent"}],
            [{"id": "synthetic-chat", "updated_at": True}],
        ):
            with self.subTest(payload=payload):
                self.assert_aborts_without_file_deletes({(CHAT_LIST, 1, 2): payload})

    def test_chat_total_requires_remaining_pages_even_after_short_batch(self):
        self.assert_aborts_without_file_deletes({
            (CHAT_LIST, 1, 2): {"chats": [CHAT], "total": 2},
            (CHAT_LIST, 2): {"chats": [], "total": 2},
        })

    def test_bad_chat_pagination_totals_abort(self):
        for total in (None, "1", True, -1, 0):
            with self.subTest(total=total):
                self.assert_aborts_without_file_deletes({
                    (CHAT_LIST, 1, 2): {"chats": [CHAT], "total": total},
                })

    def test_repeated_chat_page_aborts(self):
        self.assert_aborts_without_file_deletes({
            (CHAT_LIST, 1, 2): {"chats": [CHAT], "total": 2},
            (CHAT_LIST, 2): {"chats": [CHAT], "total": 2},
        })

    def test_pagination_cannot_discard_or_reduce_a_declared_total(self):
        for payload in ([], {"chats": []}, {"chats": [], "total": 1}):
            with self.subTest(payload=payload):
                self.assert_aborts_without_file_deletes({
                    (CHAT_LIST, 1, 2): {"chats": [CHAT], "total": 2},
                    (CHAT_LIST, 2): payload,
                })
        self.assert_aborts_without_file_deletes({
            "/api/v1/knowledge/": {"items": [{"id": "synthetic-kb"}], "total": 2},
            ("/api/v1/knowledge/", 2): [],
        })

    def test_unknown_second_chat_page_aborts(self):
        chats = [{"id": f"synthetic-chat-{i}", "updated_at": NOW} for i in range(30)]
        self.assert_aborts_without_file_deletes({
            (CHAT_LIST, 1, 2): chats, (CHAT_LIST, 2): {"results": []},
        })

    def test_unknown_later_user_page_does_not_hide_reference_owners(self):
        users = [{"id": f"synthetic-user-{i}", "group_ids": []} for i in range(30)]
        self.assert_aborts_without_file_deletes({
            "/api/v1/users/": users, ("/api/v1/users/", 2): {"results": []},
        })

    def test_duplicate_in_unpaginated_knowledge_listing_aborts(self):
        # A duplicate only adds references, but still means a confused upstream.
        for overrides in (
            {"/api/v1/knowledge/": [{"id": "synthetic-kb"}] * 2, KB: []},
            {"/api/v1/knowledge/": [{"id": "synthetic-kb"}], KB: [{"id": REFERENCED}] * 2},
            {"/api/v1/knowledge/": [{"id": "synthetic-kb"}], KB: {"items": [{"id": REFERENCED}] * 2}},
        ):
            with self.subTest(overrides=overrides):
                self.assert_aborts_without_file_deletes(overrides)

    def test_reference_http_or_network_failure_aborts_before_file_delete(self):
        for path, overrides in (
            (CHAT_LIST, {}),
            (KB, {"/api/v1/knowledge/": [{"id": "synthetic-kb"}]}),
            ("/api/v1/chats/synthetic-chat", {CHAT_LIST: [CHAT]}),
        ):
            for error in (httpx.Response(404), httpx.Response(503),
                          httpx.ConnectError(f"synthetic failure {ORPHAN}")):
                with self.subTest(path=path, error=error):
                    stdout, stderr, _ = self.assert_aborts_without_file_deletes({**overrides, path: error})
                    self.assertNotIn(ORPHAN, stdout + stderr)

    def test_complete_multipage_file_inventory_preserves_later_reference_and_grace(self):
        later_orphan = "44444444-4444-4444-8444-444444444444"
        code, stdout, stderr, requests = self.run_cleanup({
            CHAT_LIST: [CHAT],
            "/api/v1/chats/synthetic-chat": {
                "id": "synthetic-chat", "chat": {"file": REFERENCED},
            },
            "/api/v1/files/": {
                "items": [{"id": ORPHAN, "created_at": NOW - 172800}], "total": 4,
            },
            ("/api/v1/files/", 2): {"items": [
                {"id": REFERENCED, "created_at": NOW - 172800},
                {"id": RECENT, "created_at": NOW - 86400},
                {"id": later_orphan, "created_at": NOW - 172800},
            ], "total": 4},
        })
        self.assertEqual(code, 0, stderr)
        self.assertIn("status=ok", stdout)
        self.assertIn("files_total=4", stdout)
        self.assertIn("files_referenced=1", stdout)
        self.assertIn("files_in_grace=1", stdout)
        self.assertIn("files_deleted=2", stdout)
        self.assertEqual([r.url.path for r in requests if r.method == "DELETE"],
                         [f"/api/v1/files/{ORPHAN}", f"/api/v1/files/{later_orphan}"])
        file_reads = [r for r in requests if r.method == "GET" and r.url.path == "/api/v1/files/"]
        self.assertEqual([r.url.params["page"] for r in file_reads], ["1", "2"])
        self.assertTrue(all(r.url.params["content"] == "false" for r in file_reads))

    def test_full_bare_user_and_chat_pages_transition_to_supported_envelopes(self):
        # The reference owner is absent from the first user page, and its file
        # reference is absent from the first chat page. Neither may be skipped.
        first_users = [{"id": f"first-user-{i}", "group_ids": []} for i in range(30)]
        first_chats = [{"id": f"first-chat-{i}", "updated_at": NOW} for i in range(30)]
        for chat_key in ("chats", "items"):
            with self.subTest(chat_envelope=chat_key):
                code, stdout, stderr, requests = self.run_cleanup({
                    "/api/v1/users/": first_users,
                    ("/api/v1/users/", 2): {"users": [USER], "total": 31},
                    **{f"/api/v1/chats/list/user/{user['id']}": [] for user in first_users},
                    CHAT_LIST: first_chats,
                    (CHAT_LIST, 2): {chat_key: [CHAT], "total": 31},
                    **{f"/api/v1/chats/{chat['id']}": {"id": chat["id"], "chat": {}}
                       for chat in first_chats},
                    "/api/v1/chats/synthetic-chat": {
                        "id": "synthetic-chat", "chat": {"file": REFERENCED},
                    },
                    "/api/v1/files/": {"items": [
                        {"id": ORPHAN, "created_at": NOW - 172800},
                        {"id": REFERENCED, "created_at": NOW - 172800},
                        {"id": RECENT, "created_at": NOW - 86400},
                    ], "total": 3},
                })
                self.assertEqual(code, 0, stderr)
                self.assertIn("status=ok", stdout)
                self.assertIn("users_total=31", stdout)
                self.assertIn("chats_scanned=31", stdout)
                self.assertIn("chats_scanned_for_refs=31", stdout)
                self.assertIn("files_referenced=1", stdout)
                self.assertIn("files_in_grace=1", stdout)
                self.assertEqual([r.url.path for r in requests if r.method == "DELETE"],
                                 [f"/api/v1/files/{ORPHAN}"])
                self.assertEqual([r.url.params["page"] for r in requests
                                  if r.url.path == "/api/v1/users/"], ["1", "2"])
                self.assertEqual([r.url.params["page"] for r in requests
                                  if r.url.path == CHAT_LIST], ["1", "2", "1", "2"])

    def test_invalid_hold_discovery_aborts_before_any_delete(self):
        cases = [
            {"/api/v1/users/": [{"id": USER["id"]}]},
            {"/api/v1/users/": [{**USER, "group_ids": None}]},
            {"/api/v1/users/": [{**USER, "group_ids": "hold"}]},
            {"/api/v1/users/": [{**USER, "group_ids": [None]}]},
            {"/api/v1/users/": [{**USER, "group_ids": ["unknown"]}]},
            {"/api/v1/groups/": [{"id": "group"}]},
            {"/api/v1/groups/": [{"id": "group", "name": ""}]},
            {"/api/v1/groups/": [{"id": "group", "name": "hold:test"}] * 2},
        ]
        for overrides in cases:
            with self.subTest(overrides=overrides):
                _, _, requests = self.assert_aborts_without_file_deletes({
                    CHAT_LIST: [{**CHAT, "updated_at": 1}], **overrides,
                })
                self.assertFalse(any(r.method == "DELETE" for r in requests))

    def test_no_eligible_files_skips_all_reference_discovery(self):
        for files in ([], [{"id": RECENT, "created_at": NOW - 86400}]):
            with self.subTest(files=files):
                code, stdout, stderr, requests = self.run_cleanup({
                    "/api/v1/files/": {"items": files, "total": len(files)},
                })
                self.assertEqual(code, 0, stderr)
                self.assertIn("file_sweep=skipped_no_eligible_files", stdout)
                self.assertEqual(sum(r.url.path == CHAT_LIST for r in requests), 1)
                self.assertFalse(any("knowledge" in r.url.path for r in requests))

    def test_transient_read_retries_then_recovers(self):
        for error in (httpx.ReadTimeout(f"secret {ORPHAN}"), httpx.Response(503), httpx.Response(429)):
            with self.subTest(error=error):
                code, stdout, stderr, requests = self.run_cleanup({
                    ("/health", 1, 1): error,
                })
                self.assertEqual(code, 0, stderr)
                self.assertEqual(sum(r.url.path == "/health" for r in requests), 2)
                self.assertIn("retry operation=health", stdout)
                self.assertNotIn(ORPHAN, stdout + stderr)

    def test_persistent_read_failure_has_bounded_safe_diagnostics(self):
        code, stdout, stderr, requests = self.run_cleanup({
            "/health": httpx.ReadTimeout(f"secret {ORPHAN}"),
        })
        self.assertEqual(code, 1)
        self.assertEqual(len(requests), 3)
        self.assertIn("health: ReadTimeout; attempt=3/3", stderr)
        self.assertNotIn(ORPHAN, stdout + stderr)

    def test_invalid_json_and_permanent_http_errors_fail_without_retry(self):
        for response in (httpx.Response(200, text=f"secret {ORPHAN}"), httpx.Response(401)):
            with self.subTest(response=response):
                code, stdout, stderr, requests = self.run_cleanup({"/health": response})
                self.assertEqual(code, 1)
                self.assertEqual(len(requests), 1)
                self.assertNotIn(ORPHAN, stdout + stderr)

    def test_deletes_are_never_retried(self):
        for error in (httpx.ReadTimeout(f"secret {ORPHAN}"), httpx.Response(503)):
            for path, delete in (("/api/v1/chats/synthetic-chat", retention.delete_chat),
                                 (f"/api/v1/files/{ORPHAN}", retention.delete_file)):
                with self.subTest(error=error, path=path):
                    requests = []
                    def respond(request):
                        requests.append(request)
                        if isinstance(error, Exception):
                            raise error
                        return error
                    stderr = io.StringIO()
                    with httpx.Client(transport=httpx.MockTransport(respond), base_url="https://retention.invalid") as client:
                        with contextlib.redirect_stderr(stderr), self.assertRaises(SystemExit):
                            delete(client, path.rsplit("/", 1)[1])
                    self.assertEqual(len(requests), 1)
                    self.assertNotIn(ORPHAN, stderr.getvalue())

    def test_chat_delete_failure_stops_run_and_reports_partial_progress(self):
        code, stdout, stderr, requests = self.run_cleanup({
            CHAT_LIST: [{**CHAT, "updated_at": 1}, {"id": "second-chat", "updated_at": 1}],
            ("DELETE", "/api/v1/chats/second-chat"): httpx.Response(503),
        })
        self.assertEqual(code, 1)
        self.assertIn("chats_deleted=1", stdout)
        self.assertNotIn("status=ok", stdout)
        self.assertFalse(any(r.url.path == "/api/v1/files/" for r in requests))
        self.assertIn("chat_delete: HTTP 503; attempt=1/1", stderr)

    def test_file_delete_failure_stops_run_and_reports_partial_progress(self):
        code, stdout, stderr, requests = self.run_cleanup({
            "/api/v1/files/": {"items": [
                {"id": ORPHAN, "created_at": 1},
                {"id": REFERENCED, "created_at": 1},
                {"id": RECENT, "created_at": 1},
            ], "total": 3},
            ("DELETE", f"/api/v1/files/{REFERENCED}"): httpx.ReadTimeout(f"secret {REFERENCED}"),
        })
        self.assertEqual(code, 1)
        self.assertIn("files_deleted=1", stdout)
        self.assertNotIn("status=ok", stdout)
        self.assertNotIn(REFERENCED, stdout + stderr)
        self.assertEqual(sum(r.method == "DELETE" for r in requests), 2)

# --- Property: ground-truth inventories with one optional listing fault ---
#
# Boundary values sit on each cutoff (strict `<` deletes, `>=` keeps).
CHAT_CUTOFF = NOW - 90 * 86400
GRACE_CUTOFF = NOW - 86400
ACCOUNT_CUTOFF = retention.months_before(NOW, 18)
HTTP_FAULTS = ("http_404", "http_503", "network")
LISTING_FAULTS = ("unknown_envelope", "invalid_entry", "duplicate", "bad_timestamp",
                  "total_plus", "total_minus", "missing_total", "drop", "repeat_previous")
DETAIL_FAULTS = ("wrong_id", "no_chat", "null_chat")
FAULT_TARGETS = ("users", "groups", "chat_list", "files", "knowledge", "kb_files", "chat_detail")


@st.composite
def scenarios(draw):
    """Small inventories: at most 3 users x 3 chats, 4 files, 2 knowledge bases.

    Sizes shrink toward one of each, not zero, so Phase B is usually reached.
    """
    files = [{"id": f"{i:08x}-0000-4000-8000-{i:012x}",
              "created_at": draw(st.sampled_from([GRACE_CUTOFF - 1, GRACE_CUTOFF, NOW]))}
             for i in range(1, draw(st.sampled_from([1, 2, 3, 4, 0])) + 1)]
    refs = (st.lists(st.sampled_from([f["id"] for f in files]), max_size=2, unique=True)
            if files else st.just([]))
    stamps = st.sampled_from([ACCOUNT_CUTOFF - 1, ACCOUNT_CUTOFF, NOW])
    users = [{
        "id": f"user-{i}", "role": draw(st.sampled_from(["user", "pending", "admin", "unknown"])),
        "held": draw(st.booleans()), "created_at": draw(stamps), "last_active_at": draw(stamps),
        "chats": [{"id": f"chat-{i}-{j}", "refs": draw(refs),
                   "updated_at": draw(st.sampled_from([CHAT_CUTOFF - 1, CHAT_CUTOFF, NOW]))}
                  for j in range(draw(st.sampled_from([1, 2, 3, 0])))],
    } for i in range(draw(st.integers(1, 3)))]
    kbs = [{"id": f"kb-{i}", "refs": draw(refs)} for i in range(draw(st.sampled_from([1, 2, 0])))]
    layout = {
        "users": draw(st.sampled_from(["bare", "users_total"])),
        "chat_list": draw(st.sampled_from(["bare", "chats", "chats_total", "items_total"])),
        "knowledge": draw(st.sampled_from(["bare", "items_total"])),
        "kb_files": draw(st.sampled_from(["bare", "items", "items_total"])),
        "page_size": draw(st.integers(1, 3)),
    }
    fault = None
    if draw(st.integers(0, 3)):  # shrinks toward the fault-free run
        target = draw(st.sampled_from(FAULT_TARGETS))
        paged = target in ("users", "chat_list", "files", "knowledge")
        fault = {
            "target": target,
            "index": draw(st.integers(0, 8)),  # which user, knowledge base or chat, modulo count
            "page": draw(st.integers(1, 3)) if paged else 1,
            "phase": draw(st.sampled_from(["A", "B"])),  # chat lists are read in both phases
            # Transport and shape faults are drawn equally often, not per kind.
            "kind": draw(st.sampled_from(("transient_503", *HTTP_FAULTS)) if draw(st.booleans())
                         else st.sampled_from(DETAIL_FAULTS if target == "chat_detail" else LISTING_FAULTS)),
        }
    return {"files": files, "users": users, "kbs": kbs, "layout": layout,
            "fault": fault, "dry_run": draw(st.booleans())}


def expected_deletions(scenario):
    """The policy, computed from ground truth rather than from API responses.

    A dry run deletes no chats, so its reference scan still sees expired chats.
    """
    users = scenario["users"]
    chats = {c["id"] for u in users if not u["held"] for c in u["chats"]
             if c["updated_at"] < CHAT_CUTOFF}
    gone = set() if scenario["dry_run"] else chats
    referenced = {f for kb in scenario["kbs"] for f in kb["refs"]} | {
        f for u in users for c in u["chats"] if c["id"] not in gone for f in c["refs"]}
    files = {f["id"] for f in scenario["files"]
             if f["created_at"] < GRACE_CUTOFF and f["id"] not in referenced}
    accounts = {u["id"] for u in users if u["role"] in ("user", "pending") and not u["held"]
                and max(u["created_at"], u["last_active_at"]) < ACCOUNT_CUTOFF}
    return chats, files, accounts


class FakeOWUI:
    """Stateful synthetic OWUI: DELETEs mutate the inventory, as in production.

    At most one fault is injected, on the listing page it names. `harmful`
    records whether a fault that the job must detect was actually served.
    """

    def __init__(self, scenario):
        self.scenario, self.layout, self.fault = scenario, scenario["layout"], scenario["fault"]
        self.users = list(scenario["users"])
        self.chats = {u["id"]: list(u["chats"]) for u in self.users}
        self.files = list(scenario["files"])
        self.requests, self.attempts = [], {}
        self.harmful = False

    def __call__(self, request):
        self.requests.append(request)
        path, page = request.url.path, int(request.url.params.get("page", "1"))
        if request.method == "DELETE":
            kind, _, ident = path.removeprefix("/api/v1/").partition("/")
            if kind == "chats":
                for chats in self.chats.values():
                    chats[:] = [c for c in chats if c["id"] != ident]
            elif kind == "files":
                self.files = [f for f in self.files if f["id"] != ident]
            elif kind == "users":
                self.users = [u for u in self.users if u["id"] != ident]
            return httpx.Response(200, json=True)
        phase = "B" if any(r.url.path == "/api/v1/files/" for r in self.requests) else "A"
        key = (path, page, phase)
        self.attempts[key] = self.attempts.get(key, 0) + 1
        target, index, items, shape = self.route(path)
        body = self.page(items, shape, page, whole=target == "kb_files")
        if self.matches(target, index, page, phase):
            faulty = self.inject(body, items, shape, page, target, self.attempts[key])
            if faulty is not None:
                body = faulty
        if isinstance(body, Exception):
            raise body
        return body if isinstance(body, httpx.Response) else httpx.Response(200, json=body)

    def route(self, path):
        """Return (fault target, entity index, full listing, response shape)."""
        user_ids = [u["id"] for u in self.users]
        if path == "/health":
            return None, 0, None, {"status": True}
        if path == "/api/v1/users/":
            return "users", 0, [{"id": u["id"], "role": u["role"], "created_at": u["created_at"],
                                 "last_active_at": u["last_active_at"],
                                 "group_ids": ["hold"] if u["held"] else []}
                                for u in self.users], self.layout["users"]
        if path == "/api/v1/groups/":
            return "groups", 0, [{"id": "hold", "name": "hold:synthetic"}], "bare"
        if path.startswith("/api/v1/users/"):
            user = next((u for u in self.users if u["id"] == path.rsplit("/", 1)[1]), None)
            if user is None:  # already deleted
                return None, 0, None, httpx.Response(404)
            return None, 0, None, {
                "id": user["id"], "role": user["role"], "created_at": user["created_at"],
                "last_active_at": user["last_active_at"],
                "groups": [{"id": "hold", "name": "hold:synthetic"}] if user["held"] else [],
            }
        if path.startswith("/api/v1/chats/list/user/"):
            uid = path.rsplit("/", 1)[1]
            return "chat_list", user_ids.index(uid), [
                {"id": c["id"], "updated_at": c["updated_at"]} for c in self.chats[uid]
            ], self.layout["chat_list"]
        if path == "/api/v1/files/":
            return "files", 0, list(self.files), "items_total"
        if path == "/api/v1/knowledge/":
            return "knowledge", 0, [{"id": kb["id"]} for kb in self.scenario["kbs"]], self.layout["knowledge"]
        if path.startswith("/api/v1/knowledge/"):
            kb_ids = [kb["id"] for kb in self.scenario["kbs"]]
            kb = self.scenario["kbs"][kb_ids.index(path.split("/")[4])]
            return "kb_files", kb_ids.index(kb["id"]), [{"id": f} for f in kb["refs"]], self.layout["kb_files"]
        chat_ids = [c["id"] for u in self.scenario["users"] for c in u["chats"]]
        chat_id = path.rsplit("/", 1)[1]
        chat = next((c for chats in self.chats.values() for c in chats if c["id"] == chat_id), None)
        if chat is None:  # already deleted
            return None, 0, None, httpx.Response(404)
        return "chat_detail", chat_ids.index(chat_id), None, {"id": chat_id, "chat": {"messages": [
            {"files": [{"type": "file", "file": {"id": f}}]} for f in chat["refs"]
        ]}}

    def page(self, items, shape, page, whole=False):
        if items is None:
            return shape  # fixed, unpaginated body
        if shape in ("bare", "chats", "items"):
            batch = items if page == 1 else []
            return batch if shape == "bare" else {shape: batch}
        size = max(len(items), 1) if whole else self.layout["page_size"]  # KB files: one response
        return {shape.split("_")[0]: items[(page - 1) * size:page * size], "total": len(items)}

    def matches(self, target, index, page, phase):
        fault = self.fault
        if fault is None or fault["target"] != target or fault["page"] != page:
            return False
        if target == "chat_list" and fault["phase"] != phase:
            return False
        count = {"chat_list": len(self.scenario["users"]), "kb_files": len(self.scenario["kbs"]),
                 "chat_detail": sum(len(u["chats"]) for u in self.scenario["users"])}.get(target, 1)
        return fault["index"] % count == index

    def inject(self, body, items, shape, page, target, attempt):
        """Return a faulty response, or None when the fault does not apply here."""
        kind = self.fault["kind"]
        if kind == "transient_503":
            return httpx.Response(503) if attempt == 1 else None  # retried, so benign
        result = self.corrupt(kind, body, items, shape, page, target)
        if result is not None:
            self.harmful = True
        return result

    def corrupt(self, kind, body, items, shape, page, target):
        if kind in HTTP_FAULTS:
            return {"http_404": httpx.Response(404), "http_503": httpx.Response(503),
                    "network": httpx.ConnectError("synthetic")}[kind]
        if target == "chat_detail":
            return {"wrong_id": {**body, "id": "other-chat"},
                    "no_chat": {"id": body["id"]}, "null_chat": {"id": body["id"], "chat": None}}.get(kind)
        key = None if isinstance(body, list) else next(iter(body))
        batch = body if key is None else body[key]
        has_total = isinstance(body, dict) and "total" in body

        def rebuild(new_batch, **extra):
            return new_batch if key is None else {**body, key: new_batch, **extra}

        if kind == "unknown_envelope":
            return {"results": batch}
        if kind == "invalid_entry":
            return rebuild([*batch, {}])
        if kind == "duplicate" and batch:
            return rebuild([*batch, batch[0]])
        if kind == "bad_timestamp" and batch and target in ("chat_list", "files"):
            field = "updated_at" if target == "chat_list" else "created_at"
            return rebuild([{**batch[0], field: None}, *batch[1:]])
        if kind == "total_plus" and has_total:
            return {**body, "total": body["total"] + 1}
        # A total that shrinks to exactly the entries served so far describes a
        # consistent, smaller inventory. No client can detect that, so skip it.
        served = (page - 1) * self.layout["page_size"] + len(batch)
        if kind == "total_minus" and has_total and served != body["total"] - 1:
            return {**body, "total": body["total"] - 1}
        # Users and chats fall back to 30-entry pages without a total, so a
        # dropped total there is a consistent, shorter listing. Files and
        # knowledge bases require one.
        if kind == "missing_total" and has_total and target in ("files", "knowledge"):
            return {key: batch}
        if kind == "drop" and has_total and batch:
            return rebuild(batch[:-1])  # without a total, a missing entry is undetectable
        if kind == "repeat_previous" and has_total and page > 1:
            return rebuild(self.page(items, shape, page - 1)[key])
        return None


class RetentionPropertyTests(unittest.TestCase):
    # Bounded: 1000 small examples take about 3 seconds; no example database.
    @hypothesis.settings(max_examples=1000, deadline=timedelta(seconds=2), database=None)
    @hypothesis.given(scenarios())
    def test_deletions_follow_ground_truth_or_abort_without_file_deletes(self, scenario):
        """Oracle, computed from the generated inventory rather than API responses.

        - If a detectable listing fault was served (HTTP failure, unknown
          envelope, invalid entry, duplicate, changed or wrong total, dropped
          or repeated page, invalid chat detail), the run exits non-zero with
          no file or account DELETE, and any chat DELETE was policy-expired.
        - Otherwise (no fault, a recovered transient read, or a fault on a
          page the job never needed) the run succeeds and its DELETEs equal
          the policy exactly: expired chats of unheld users; files past grace
          with no reference from a surviving chat or knowledge base; unheld
          user/pending accounts inactive past the calendar-month cutoff.
        - Every file DELETE follows all reference reads, no object is
          deleted twice, dry runs never DELETE (even when they abort), expired-account counts match policy, and no inventory
          identifier reaches stdout or stderr.
        """
        server = FakeOWUI(scenario)
        code, stdout, stderr = run_runner(server, retention.Settings(dry_run=scenario["dry_run"]))
        deletes = [r.url.path for r in server.requests if r.method == "DELETE"]
        deleted = {kind: {p.rsplit("/", 1)[1] for p in deletes if p.startswith(f"/api/v1/{kind}/")}
                   for kind in ("chats", "files", "users")}
        chats, files, accounts = expected_deletions(scenario)
        # FakeOWUI answers a repeated DELETE with success, so sets alone would hide it.
        self.assertEqual(len(deletes), len(set(deletes)), deletes)
        if scenario["dry_run"]:
            self.assertEqual(deletes, [])          # aborted dry runs included
        if server.harmful:
            self.assertEqual(code, 1, (stdout, stderr))
            self.assertNotIn("status=ok", stdout)
            self.assertEqual(deleted["files"], set())
            self.assertEqual(deleted["users"], set())
            self.assertLessEqual(deleted["chats"], chats)
        else:
            self.assertEqual(code, 0, (stdout, stderr))
            self.assertIn("status=ok", stdout)
            # The pre-delete recheck repeats the cutoff, so only the count
            # exposes a wrong first-pass boundary.
            self.assertIn(f"users_expired={len(accounts)}", stdout)
            if scenario["dry_run"]:
                self.assertIn(f"chats_would_delete={len(chats)}", stdout)
                self.assertIn(f"users_would_delete={len(accounts)}", stdout)
                if files:
                    self.assertIn(f"files_would_delete={len(files)}", stdout)
            else:
                self.assertEqual(deleted, {"chats": chats, "files": files, "users": accounts})
        reference_reads = [i for i, r in enumerate(server.requests) if r.method == "GET" and (
            r.url.path.startswith("/api/v1/knowledge/") or r.url.path.startswith("/api/v1/chats/"))]
        file_deletes = [i for i, r in enumerate(server.requests)
                        if r.method == "DELETE" and r.url.path.startswith("/api/v1/files/")]
        if file_deletes and reference_reads:
            self.assertLess(max(reference_reads), min(file_deletes))
        identifiers = [f["id"] for f in scenario["files"]] + [u["id"] for u in scenario["users"]] + [
            c["id"] for u in scenario["users"] for c in u["chats"]]
        for identifier in identifiers:
            self.assertNotIn(identifier, stdout + stderr)


class RetentionCLITests(unittest.TestCase):
    def cli(self, *args, env=None):
        # A fresh process exercises the actual __main__ entrypoint. No endpoint
        # is configured: every smoke case must stop before opening a client.
        return subprocess.run(
            [sys.executable, str(SCRIPT), *args], env=env or {},
            capture_output=True, text=True, timeout=10,
        )

    def test_import_does_not_parse_args_read_environment_or_open_client(self):
        result = subprocess.run(
            [sys.executable, "-c", """
import argparse, os, socket, sys, httpx
from unittest.mock import patch
sys.path.insert(0, sys.argv[1])
with patch.object(argparse.ArgumentParser, 'parse_args', side_effect=AssertionError('argv')), \\
     patch.object(type(os.environ), '__getitem__', side_effect=AssertionError('secret read')), \\
     patch.object(type(os.environ), '__iter__', side_effect=AssertionError('environment')), \\
     patch.object(httpx, 'Client', side_effect=AssertionError('client')), \\
     patch.object(socket.socket, 'connect', side_effect=AssertionError('network')):
    import retention_cleanup
print('import-safe')
""", str(SCRIPT.parent)],
            capture_output=True, text=True, timeout=10,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, "import-safe\n")

    def test_help_needs_no_credentials(self):
        result = self.cli("--help", env={"RETENTION_DAYS": "invalid"})
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("--live", result.stdout)
        self.assertNotIn("SUNRISE", result.stdout)

    def test_missing_credentials_fail_before_network(self):
        for env, message in (({}, "OWUI_URL is not set"),
                             ({"OWUI_URL": "https://retention.invalid"}, "OWUI_TOKEN is not set")):
            with self.subTest(env=env):
                result = self.cli(env=env)
                self.assertEqual(result.returncode, 1)
                self.assertIn(message, result.stderr)
                self.assertEqual(result.stdout, "")

    def test_entrypoint_live_conflict_cannot_be_bypassed(self):
        for value in ("true", "TRUE"):
            result = self.cli("--live", env={"DRY_RUN": value})
            self.assertEqual(result.returncode, 1)
            self.assertIn("--live conflicts with DRY_RUN=true", result.stderr)
            self.assertEqual(result.stdout, "")

    def test_zero_retention_override_is_rejected(self):
        result = self.cli("--retention-days", "0", env={
            "OWUI_URL": "https://retention.invalid", "OWUI_TOKEN": "synthetic-token",
            "RETENTION_DAYS": "90",
        })
        self.assertEqual(result.returncode, 1)
        self.assertIn("RETENTION_DAYS must be >= 1", result.stderr)


if __name__ == "__main__":
    unittest.main()
