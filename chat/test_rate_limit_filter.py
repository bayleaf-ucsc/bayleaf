"""Run: uv run --with pydantic python -m unittest discover -s chat -p test_rate_limit_filter.py"""

import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch


path = Path(__file__).parent / "functions/rate_limit_filter/function.py"
spec = importlib.util.spec_from_file_location("rate_limit_filter", path)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class ChatRequestLimit(unittest.TestCase):
    def test_exhaustion_explains_scope_wait_and_remaining_access(self):
        # chat:limit-reached-says-when
        limiter = module.Filter()
        limiter.valves.requests_per_minute = 1
        account = {"id": "one", "role": "user"}
        with patch.object(module.time, "time", return_value=1000):
            limiter.inlet({}, account, {"id": "first"})
        with patch.object(module.time, "time", return_value=1020):
            with self.assertRaisesRegex(
                Exception, r"Your Chat account.*all Chat models.*40 seconds.*read or export"
            ):
                limiter.inlet({}, account, {"id": "second"})
            self.assertEqual(limiter.inlet({}, {**account, "id": "two"}, {"id": "second"}), {})
        with patch.object(module.time, "time", return_value=1061):
            self.assertEqual(limiter.inlet({}, account, {"id": "second"}), {})
