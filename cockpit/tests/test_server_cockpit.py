"""The exit kind of a settled trade, results set by hand, and the candle endpoint.
Run with: npm run test:server"""

import os
import tempfile
import unittest

import test_server as base  # the shared server setup; only its module is imported so its tests are not run twice

server = base.server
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
        self.old = server._candles["store"]
        server._candles["store"] = server.candle_store.CandleStore(
            os.path.join(self.db, "c.sqlite"),
            fetch=fake,
            clock=lambda: base_t + 3000,
            min_gap=0,
        )
        self.t0 = base_t * 1000

    def tearDown(self):
        server._candles["store"].close()
        server._candles["store"] = self.old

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


class HistoryFallback(unittest.TestCase):
    """A range Kraken no longer has is filled from the history source (Binance in the server), marked approx."""

    def test_old_candles_come_from_history_and_kraken_wins_where_both_exist(self):
        now_s = 1789800000 + 800 * 300
        first = 1789800000 + 80 * 300  # Kraken's window starts here

        def kraken(pair, interval, since):
            return [
                [first + i * 300, "2", "2.2", "1.9", "2.1", "2.1", "5", 3]
                for i in range(720)
            ]

        asked = []

        def history(pair, tf, start_ms, end_ms):
            asked.append((start_ms, end_ms))
            return [
                [t, 1.0, 1.2, 0.9, 1.1, 7.0] for t in range(start_ms, end_ms + 1, MS5)
            ]

        d = tempfile.mkdtemp(prefix="nexus-hist-")
        store = server.candle_store.CandleStore(
            os.path.join(d, "c.sqlite"),
            fetch=kraken,
            clock=lambda: now_s,
            min_gap=0,
            history=history,
        )
        frm = 1789800000 * 1000
        body = store.get("ALGO", "5m", frm, frm + 100 * MS5, with_forming=False)
        self.assertTrue(body["approx"])
        self.assertFalse(body["gone"])
        times = [c[0] for c in body["candles"]]
        self.assertEqual(times, [frm + i * MS5 for i in range(101)])
        self.assertEqual(body["candles"][0][4], 1.1)  # from history
        self.assertEqual(
            body["candles"][-1][4], 2.1
        )  # Kraken wins where it has the candle
        n = len(asked)
        store.get("ALGO", "5m", frm, frm + 100 * MS5, with_forming=False)
        self.assertEqual(len(asked), n)  # asked once, then served from the store
        store.close()


if __name__ == "__main__":
    unittest.main()
