"""The one HTTPS context (cockpit/server/tls.py): certificates still verified (chain and host name), only Python's strict X.509
flag cleared, which a TLS-inspecting company proxy's CA fails (2026-10-04: Zscaler, 20 of 20 calls to Kraken refused)."""

import ssl
import unittest
import urllib.request

import test_server  # noqa: F401  (every server test imports it first: never the real cockpit/data)
import candle_store  # noqa: F401  (importing a server module installs the context)
import tls


class OneContext(unittest.TestCase):
    def test_verification_stays_on_and_only_the_strict_flag_is_off(self):
        ctx = tls.CONTEXT
        self.assertEqual(ctx.verify_mode, ssl.CERT_REQUIRED)
        self.assertTrue(ctx.check_hostname)
        self.assertFalse(ctx.verify_flags & ssl.VERIFY_X509_STRICT)

    def test_plain_urlopen_uses_it(self):
        handlers = [
            h
            for h in urllib.request._opener.handlers
            if isinstance(h, urllib.request.HTTPSHandler)
        ]
        self.assertTrue(handlers)
        self.assertIs(handlers[0]._context, tls.CONTEXT)


if __name__ == "__main__":
    unittest.main()
