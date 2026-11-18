"""A system trade's lock when the history has no minutes: the scout's result stays, a moved position waits.
Run with: npm run test:server"""

import os

import test_server as base  # the shared server setup (never the real cockpit/data)


reviews_store = base.server.reviews_store
backtest_store = base.server.backtest_store

AT = 1791099300000
SHORT = {
    "coin": "SOL",
    "side": -1,
    "orderAt": AT,
    "entry": 100.0,
    "stop": 101.0,
    "target": 98.5,
    "live": {"state": "active"},
}


def minute(i, o, h, lo, c):
    return [AT + i * 60000, o, h, lo, c, 1]


ONE = {
    "coin": "SOL",
    "tf": "5m",
    "side": -1,
    "kz": "London",
    "setup": "After London: London high or low reversal, 5m entry",
    "orderAt": AT,
    "touchAt": AT,
    "entry": 100.0,
    "stop": 101.0,
    "target": 98.5,
    "facts": [],
}


class LockOnMissingMinutes(base.ServerCase):
    """2026-10-31: a lock is never worked out on 1m minutes the history does not hold yet. A system trade still on the system's
    own position keeps the result the scout measured live, a moved one waits for the minutes."""

    def setUp(self):
        super().setUp()
        os.makedirs(base.server.shared.REVIEWS_DIR, exist_ok=True)
        for f in os.listdir(base.server.shared.REVIEWS_DIR):
            if f.endswith((".json", ".jsonl")):
                os.remove(os.path.join(base.server.shared.REVIEWS_DIR, f))
        self.was_play, self.was_history = (
            base.server.reviews_api.play_position,
            base.server.market_candles.has_history,
        )
        base.server.market_candles.has_history = lambda: (
            True
        )  # the trader's server: the history is there, these minutes not yet
        base.server.reviews_api.play_position = lambda coin, p, market=False: {
            "exit": "unknown",
            "R": None,
            "at": None,
            "mins": None,
            "from": int(p["entryTime"]),
        }

    def tearDown(self):
        base.server.reviews_api.play_position = self.was_play
        base.server.market_candles.has_history = self.was_history
        super().tearDown()

    def take(self, n):
        lost = dict(
            ONE,
            id=f"live|SOL|M|{n}|-1",
            live={"state": "closed", "since": AT},
            result={"exit": "stop", "R": -1.0, "at": AT + 3600000, "mins": 60},
        )
        self.api.call(
            "POST",
            "/api/backtest/trades/import",
            {"trades": [lost], "source": "live"},
        )
        self.api.call("POST", "/api/backtest/trades/take", {"id": lost["id"]})
        return next(
            t["id"]
            for t in reviews_store.load(base.server.shared.REVIEWS_DIR)
            if not t.get("deletedAt")
            and base.server.reviews_api.backtest_trade_of_review(t["id"])
            and base.server.reviews_api.backtest_trade_of_review(t["id"])["id"]
            == lost["id"]
        )

    def test_the_system_position_keeps_the_scouts_result_and_a_moved_one_waits(self):
        tid = self.take(1)
        if reviews_store.get(base.server.shared.REVIEWS_DIR, tid).get("locked"):
            base.server.reviews_api.lock_trade({"id": tid, "locked": False})
        reviews_store.update(base.server.shared.REVIEWS_DIR, tid, {"ready": True})
        got = base.server.reviews_api.lock_trade({"id": tid, "locked": True})
        self.assertTrue(got["locked"])
        self.assertEqual(
            (got["result"]["exit"], got["result"]["R"]), ("stop", -1.0)
        )  # the scout's own
        base.server.reviews_api.lock_trade({"id": tid, "locked": False})
        reviews_store.update(
            base.server.shared.REVIEWS_DIR, tid, {"stop": 101.4}
        )  # the trader moved it
        reviews_store.update(
            base.server.shared.REVIEWS_DIR, tid, {"ready": True}
        )  # and read it again
        with self.assertRaises(base.server.HttpError) as e:
            base.server.reviews_api.lock_trade({"id": tid, "locked": True})
        self.assertEqual(e.exception.status, 409)

    def test_without_a_history_the_lock_is_kept_with_the_result_unknown(self):
        base.server.market_candles.has_history = lambda: (
            False
        )  # a test or probe server: nothing can be known
        tid = self.take(2)
        reviews_store.update(
            base.server.shared.REVIEWS_DIR, tid, {"stop": 101.4}
        )  # not the system's position any more
        reviews_store.update(base.server.shared.REVIEWS_DIR, tid, {"ready": True})
        if reviews_store.get(base.server.shared.REVIEWS_DIR, tid).get("locked"):
            base.server.reviews_api.lock_trade({"id": tid, "locked": False})
        got = base.server.reviews_api.lock_trade({"id": tid, "locked": True})
        self.assertTrue(got["locked"])
        self.assertEqual(
            got["result"]["exit"], "unknown"
        )  # never a result read from no minutes
