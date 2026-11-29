"""Check BayLeaf's wording on the pinned Open WebUI domain-refusal branch."""
import unittest
from types import SimpleNamespace
from unittest.mock import Mock

from startup_patch import explain_oauth_domain_refusal


# The v0.13.5 callback's domain gate, with the normal outcome represented
# by a sentinel. The startup patch refuses to apply if that gate changes.
CALLBACK = """
def check(email, auth_config):
            user_data = {}
            email = email.lower()
            if (
                '*' not in auth_config.OAUTH_ALLOWED_DOMAINS
                and email.split('@')[-1] not in auth_config.OAUTH_ALLOWED_DOMAINS
            ):
                log.warning(f'OAuth callback failed, e-mail domain is not in the list of allowed domains: {user_data}')
                raise HTTPException(400, detail=ERROR_MESSAGES.OAUTH_LOGIN_FAILED)
            return 'continue sign-in'
"""


class Refused(Exception):
    def __init__(self, status, detail):
        super().__init__(detail)
        self.status = status


class OAuthBorderTest(unittest.TestCase):
    def test_chat_identity_refusal_explains_the_way_forward(self):
        # chat:non-campus-told-why
        explained = explain_oauth_domain_refusal(CALLBACK)
        scope = {"log": Mock(), "HTTPException": Refused}
        exec(explained, scope)
        config = SimpleNamespace(OAUTH_ALLOWED_DOMAINS=["ucsc.edu"])
        self.assertEqual(scope["check"]("student@UCSC.edu", config), "continue sign-in")
        with self.assertRaisesRegex(Refused, r"UCSC identity.*ucsc\.edu.*choose UC Santa Cruz.*https://pouch\.bayleaf\.dev/") as refusal:
            scope["check"]("student@example.edu", config)
        self.assertEqual(refusal.exception.status, 400)
        self.assertEqual(explain_oauth_domain_refusal(explained), explained)
        with self.assertRaises(ValueError):
            explain_oauth_domain_refusal(CALLBACK.replace("log.warning", "log.info"))
