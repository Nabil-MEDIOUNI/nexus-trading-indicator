"""A system trade's lesson (the trader, 2026-10-19: "Claude should review them and submit the reviews in the way they
should have done it, or if they're not even valuable, or the way we need to improve the detection"). The verdict of a forward
or backtest trade names its cause in one word, the evidence, the position it should have been and how sure; the lesson is kept
with the proposal and read on the same 1m candles as the system's own check, from the same order.
Run with: npm run test:server"""

import os
import unittest

import test_server as base  # the shared server setup (never the real cockpit/data)

import reviews_claude  # noqa: E402
import reviews_replies  # noqa: E402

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


class Lesson(unittest.TestCase):
    def test_the_verdict_of_a_system_trade_asks_and_reads_its_cause_and_lesson(self):
        text = reviews_claude.verdict_prompt(
            {
                "id": "x",
                "coin": "SOL",
                "tf": "5m",
                "side": -1,
                "entryTime": AT,
                "entry": 100.0,
                "stop": 101.0,
                "target": 98.5,
                "source": "mine",
            },
            [],
            system={"setup": "After London: a sweep", "result": "lost -1.00R"},
        )
        self.assertIn("CAUSE:", text)
        self.assertIn("RAISED BY THE SYSTEM", text)
        self.assertNotIn(
            "CAUSE:",
            reviews_claude.verdict_prompt(
                {
                    "id": "x",
                    "coin": "SOL",
                    "tf": "5m",
                    "side": -1,
                    "entryTime": AT,
                    "entry": 100.0,
                    "stop": 101.0,
                    "target": 98.5,
                    "source": "mine",
                },
                [],
            ),
        )
        got = reviews_replies.parse_verdict(
            "RIGHT: took the sweep\nGRADE: A | fine\nCAUSE: stop | the stop sat inside the London high's wick at 09:40\n"
            "LESSON: same | 101.6 | same | past the wick of the high\nCONFIDENCE: medium | a second wick above"
        )
        self.assertEqual(
            got["lesson"],
            {
                "cause": "stop",
                "evidence": "the stop sat inside the London high's wick at 09:40",
                "entry": None,
                "stop": 101.6,
                "target": None,
                "why": "past the wick of the high",
                "confidence": "medium",
                "unsure": "a second wick above",
            },
        )

    def test_an_unknown_cause_is_no_lesson_and_variance_moves_nothing(self):
        self.assertIsNone(reviews_replies.parse_lesson("CAUSE: bad luck | x"))
        got = reviews_replies.parse_lesson(
            "CAUSE: variance | the rules held\nLESSON: 1 | 2 | 3 | no"
        )
        self.assertEqual((got["entry"], got["stop"], got["target"]), (None, None, None))
        self.assertIsNone(backtest_store.lesson_position(got, SHORT))

    def test_the_lesson_is_kept_clean(self):
        self.assertIsNone(reviews_store.clean_lesson({"cause": "luck"}))
        got = reviews_store.clean_lesson(
            {"cause": "target", "target": -1, "stop": True, "confidence": "sure"}
        )
        self.assertEqual(
            (got["target"], got["stop"], got["confidence"]), (None, None, "low")
        )

    def test_the_lesson_is_read_on_the_minutes_from_the_same_order(self):
        # the system's stop at 101 is hit at minute 2, then price falls to 98: the wider stop of the lesson wins
        rows = [
            minute(0, 100, 100.2, 99.8, 100),
            minute(1, 100, 100.5, 99.9, 100.4),
            minute(2, 100.4, 101.2, 100.3, 101),
            minute(3, 101, 101.1, 99, 99.2),
            minute(4, 99.2, 99.3, 98.2, 98.4),
        ]
        own = backtest_store.outcome_from_minutes(SHORT, rows, AT + 10 * 60000)
        self.assertEqual(own["exit"], "stop")
        got = backtest_store.check_lesson(
            {"cause": "stop", "entry": None, "stop": 101.5, "target": None},
            SHORT,
            rows,
            AT + 10 * 60000,
        )
        self.assertEqual(got["exit"], "target")
        self.assertEqual(
            got["rr"], 1.0
        )  # the same target over a wider stop is less reward a risk
        # a stop on the wrong side is no position
        self.assertIsNone(
            backtest_store.check_lesson(
                {"cause": "stop", "stop": 99.0}, SHORT, rows, AT
            )
        )
        # a moved entry waits for its touch, and one never reached is not filled
        got = backtest_store.check_lesson(
            {"cause": "entry", "entry": 102.0, "stop": 103.0, "target": None},
            SHORT,
            rows,
            AT + 10 * 60000,
        )
        self.assertEqual(got["exit"], "not filled")

    def test_the_result_is_kept_with_the_lesson(self):
        t = reviews_store.create(
            base.server.shared.REVIEWS_DIR,
            {
                "coin": "SOL",
                "tf": "5m",
                "side": -1,
                "entryTime": AT,
                "entry": 100.0,
                "stop": 101.0,
                "target": 98.5,
            },
        )
        d = base.server.shared.REVIEWS_DIR
        reviews_store.set_proposal(
            d, t["id"], {"lesson": {"cause": "stop", "stop": 101.5}}
        )
        got = reviews_store.set_lesson_result(
            d, t["id"], {"exit": "target", "R": 1.0, "rr": 1.0}
        )
        self.assertEqual(got["proposal"]["lesson"]["result"]["exit"], "target")
        self.assertEqual(got["proposal"]["lesson"]["stop"], 101.5)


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
VERDICT = (
    "RIGHT: took the London high\nBETTER: stop inside the wick\nGRADE: A | the read was right, the stop too tight\n"
    "CAUSE: stop | the stop sat inside the wick of the London high at 09:40\nLESSON: same | 101.5 | same | past the wick\nCONFIDENCE: medium | none"
)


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
