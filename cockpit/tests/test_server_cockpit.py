"""The candle endpoint and the IPv6 loopback.
Run with: npm run test:server"""

import os
import shutil
import tempfile
import unittest

import test_server as base  # the shared server setup; only its module is imported so its tests are not run twice

server = base.server
import candle_store  # noqa: E402

MS5 = 300000


class CandleEndpoint(base.ServerCase):
    def setUp(self):
        super().setUp()
        self.calls = []
        base_t = 1789800000  # seconds, a 5m boundary

        def fake(pair, interval, since):
            self.calls.append((pair, interval, since))
            return [
                [base_t + i * 300, "1", "1.2", "0.9", "1.1", "1.1", "5", 3]
                for i in range(10)
            ]

        self.db = tempfile.mkdtemp(prefix="nexus-candles-")
        self.old = server.market_candles._candles["store"]
        server.market_candles._candles["store"] = candle_store.CandleStore(
            os.path.join(self.db, "c.sqlite"),
            fetch=fake,
            clock=lambda: base_t + 3000,
            min_gap=0,
        )
        self.t0 = base_t * 1000

    def tearDown(self):
        server.market_candles._candles["store"].close()
        server.market_candles._candles["store"] = self.old
        shutil.rmtree(self.db, ignore_errors=True)  # no folder left in the temp folder

    def test_a_range_is_answered_from_the_store_and_asked_from_kraken_once(self):
        q = f"/api/candles?coin=ALGO&tf=5m&from={self.t0}&to={self.t0 + 4 * MS5}&forming=0"
        status, body = self.api.call("GET", q)
        self.assertEqual(status, 200)
        self.assertEqual(
            [c[0] for c in body["candles"]], [self.t0 + i * MS5 for i in range(5)]
        )
        self.api.call("GET", q)
        self.assertEqual(len(self.calls), 1)  # the second answer came from the store

    def test_bad_requests_are_refused(self):
        for q in (
            "coin=NOPE&tf=5m&from=1&to=2",
            "coin=ALGO&tf=2h&from=1&to=2",
            "coin=ALGO&tf=5m&from=x&to=2",
            f"coin=ALGO&tf=5m&from={self.t0}&to={self.t0 - 1}",
            f"coin=ALGO&tf=5m&from=0&to={self.t0}",
        ):
            status, _ = self.api.call("GET", "/api/candles?" + q)
            self.assertEqual(status, 400, q)


if __name__ == "__main__":
    unittest.main()


class Ipv6Loopback(unittest.TestCase):
    """The page at http://localhost:8000 waited 200 ms a request while Windows tried ::1 first: the server answers there
    too, and only on the loopback."""

    def test_the_server_answers_on_the_ipv6_loopback(self):
        import http.client
        import socket

        try:
            probe = socket.socket(socket.AF_INET6)
            probe.close()
        except OSError:
            self.skipTest("no IPv6 here")
        httpd6 = server.serve_ipv6_loopback(0, server.AppHandler)
        if httpd6 is None:
            self.skipTest("the IPv6 loopback is not available")
        try:
            host, port = httpd6.server_address[:2]
            self.assertEqual(host, "::1")
            c = http.client.HTTPConnection("::1", port, timeout=5)
            c.request("GET", "/api/settings")
            r = c.getresponse()
            r.read()
            c.close()
            self.assertEqual(r.status, 200)
        finally:
            httpd6.shutdown()
            httpd6.server_close()
