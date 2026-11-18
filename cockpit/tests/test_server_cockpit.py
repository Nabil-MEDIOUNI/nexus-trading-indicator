"""The exit kind of a settled trade, results set by hand, and the candle endpoint.
Run with: npm run test:server"""

import os
import shutil
import tempfile
import unittest

import test_server as base  # the shared server setup; only its module is imported so its tests are not run twice

server = base.server
import candle_store  # noqa: E402

MS5 = 300000


def entry_of(api, eid):
    return next(
        e for e in api.call("GET", "/api/journal")[1]["entries"] if e["id"] == eid
    )


class ExitKindAndAnnotations(base.ServerCase):
    def settle(self, eid, kind="stop", **extra):
        body = {
            "id": eid,
            "status": "closed",
            "autoSettled": True,
            "outcome": "loss" if kind == "stop" else "win",
            "rMultiple": -1.1 if kind == "stop" else 1.4,
            "exitKind": kind,
            "exitPrice": 0.9 if kind == "stop" else 1.15,
            "resolvedTime": 1789806900000,
        }
        body.update(extra)
        return self.api.call("POST", "/api/journal", body)

    def test_a_settle_with_its_exit_kind_is_saved(self):
        self.open_trade("k-1", source="manual")
        status, body = self.settle("k-1", "target")
        self.assertEqual(status, 200)
        self.assertEqual(body["entry"]["exitKind"], "target")

    def test_an_unknown_exit_kind_is_refused(self):
        self.open_trade("k-2", source="manual")
        status, body = self.settle("k-2", "dayend")
        self.assertEqual(status, 400)
        self.assertIn("exitKind", body["error"])

    def test_saving_the_edit_form_unchanged_keeps_the_automatic_exit(self):
        self.open_trade("k-10", source="manual")
        self.settle("k-10", "target")
        e = entry_of(self.api, "k-10")
        same = {
            k: e[k]
            for k in (
                "entry",
                "stop",
                "target",
                "time",
                "dir",
                "outcome",
                "status",
                "rMultiple",
            )
        }
        self.api.call(
            "POST",
            "/api/journal",
            {"edit": True, "id": "k-10", "fields": dict(same, exitNote="a note")},
        )
        after = entry_of(self.api, "k-10")
        self.assertEqual(
            (after["exitKind"], after["resolvedTime"]), ("target", 1789806900000)
        )
        self.assertNotIn("manualOverride", after)
        self.assertEqual(after["exitNote"], "a note")

    def test_editing_the_result_by_hand_drops_the_settled_exit_kind(self):
        self.open_trade("k-8", source="manual")
        self.settle("k-8", "target")
        self.api.call(
            "POST",
            "/api/journal",
            {"edit": True, "id": "k-8", "fields": {"outcome": "loss"}},
        )
        e = entry_of(self.api, "k-8")
        self.assertNotIn("exitKind", e)
        self.assertTrue(e["manualOverride"])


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
