"""The server's position player (cockpit/server/lab_result.py) on the shared cases of fixtures/position-play-cases.json, the
same cases the chart's player (cockpit/engine/position-play.js) is held to in tests/position-play.test.js, so the trade page
and the chart can never disagree. 2026-10-31, the trader: a BTC short on /trade/mine|1793438234215|327603 showed "not
triggered" while the 15m candle at 07:30 UTC had traded through its entry: the 1m minutes of those hours were not in the
history yet (the keeper was catching up), and missing minutes were read as "price was not there". Missing minutes now give
"unknown" from the first one, never a result.
Run: python -m unittest discover -s cockpit/tests -p "test_position_play.py"
"""

import test_server as base  # noqa: F401  (the shared server setup: never the real cockpit/data)

import json
import os
import unittest

import lab_result

HERE = os.path.dirname(os.path.abspath(__file__))
MIN = 60000


def load_cases():
    with open(
        os.path.join(HERE, "fixtures", "position-play-cases.json"), encoding="utf-8"
    ) as f:
        return json.load(f)


def play_case(base_ms, case):
    tr = case["trade"]
    rows = [
        [base_ms + int(r[0]) * MIN, r[1], r[2], r[3], r[4], 1.0] for r in case["rows"]
    ]
    holes = [[base_ms + a * MIN, base_ms + b * MIN] for a, b in case["holes"]]
    return lab_result.play(
        rows,
        tr["side"],
        base_ms + int(round(tr["entryTime"] * MIN)),
        tr["entry"],
        tr["stop"],
        tr["target"],
        market=bool(tr.get("market")),
        holes=holes,
    )


def expected(base_ms, case):
    e = dict(case["expect"])
    if e.get("at") is not None:
        e["at"] = base_ms + e["at"] * MIN
    if e.get("from") is not None:
        e["from"] = base_ms + e["from"] * MIN
    return e


class SharedCases(unittest.TestCase):
    def test_every_shared_case(self):
        data = load_cases()
        for case in data["cases"]:
            with self.subTest(case["name"]):
                self.assertEqual(
                    play_case(data["base"], case), expected(data["base"], case)
                )


class StoreHoles(unittest.TestCase):
    """The candle store says which minutes it has no candles for, so the player knows where it is blind."""

    def test_gone_minutes_are_given_as_holes(self):
        import candle_store

        class Local:
            def spans(self, coin):
                return [[0, 10 * MIN]]  # the history covers the first ten minutes only

            def gaps(self, coin, frm, to):
                return [[max(frm, 10 * MIN), to]] if to > 10 * MIN else []

            def rows(self, coin, tf, frm, to):
                return [
                    [t, 1, 1, 1, 1, 1] for t in range(frm, min(to, 9 * MIN) + 1, MIN)
                ]

        import tempfile

        tmp = tempfile.mkdtemp(prefix="nexus-holes-")
        store = candle_store.CandleStore(os.path.join(tmp, "c.sqlite"), local=Local())
        # Kraken's window has moved on: minutes 10 to 29 are older than it and were never stored
        store._coverage = lambda pair, tf: [[10 * MIN, 29 * MIN, True]]
        got = store.get(
            "BTC", "1m", 0, 29 * MIN, now=10**13, with_forming=False, allow_fetch=False
        )
        self.assertFalse(got["complete"])
        self.assertEqual(got["holes"], [[10 * MIN, 29 * MIN]])


class StrictCases(unittest.TestCase):
    """The strict mode (FULL_RUN_PROMPT.md section 2, points 7 and 10): the research, the forward test and the accounts play
    by it, held to fixtures/position-play-strict-cases.json like the chart's player in tests/position-play.test.js."""

    def test_every_strict_case(self):
        with open(
            os.path.join(HERE, "fixtures", "position-play-strict-cases.json"),
            encoding="utf-8",
        ) as f:
            data = json.load(f)
        base_ms = data["base"]
        for case in data["cases"]:
            with self.subTest(case["name"]):
                tr = case["trade"]
                rows = [
                    [base_ms + int(r[0]) * MIN, r[1], r[2], r[3], r[4], 1.0]
                    for r in case["rows"]
                ]
                holes = [
                    [base_ms + a * MIN, base_ms + b * MIN] for a, b in case["holes"]
                ]
                got = lab_result.play(
                    rows,
                    tr["side"],
                    base_ms + int(round(tr["entryTime"] * MIN)),
                    tr["entry"],
                    tr["stop"],
                    tr.get("target"),
                    market=bool(tr.get("market")),
                    holes=holes,
                    strict=True,
                    tick=data["tick"],
                    target_r=tr.get("targetR"),
                    cancel_on_target=bool(tr.get("cancelOnTarget")),
                    expires_at=(
                        base_ms + tr["expiresAt"] * MIN
                        if tr.get("expiresAt") is not None
                        else None
                    ),
                )
                self.assertEqual(got, expected(base_ms, case))

    def test_strict_needs_the_tick(self):
        with self.assertRaises(ValueError):
            lab_result.play([], 1, 0, 100, 98, 103, strict=True)

    def test_strict_needs_a_target(self):
        with self.assertRaises(ValueError):
            lab_result.play([], 1, 0, 100, 98, None, strict=True, tick=0.1)


class StoreSilences(unittest.TestCase):
    """rules.md 2026-10-31 13:30: an exchange silence (15 minutes or more without a BTC candle) is a hole for every coin, so
    the store gives it with the 1m holes and the player answers unknown across it."""

    def test_a_btc_silence_is_a_hole_of_every_coin(self):
        import candle_store
        import tempfile

        class Local:
            def spans(self, coin):
                return [[0, 60 * MIN]]

            def covered_until(self, coin):
                return 60 * MIN

            def gaps(self, coin, frm, to):
                return []

            def rows(self, coin, tf, frm, to):
                # ETH trades every minute, BTC is silent from minute 20 to 39
                quiet = range(20 * MIN, 40 * MIN) if coin == "BTC" else ()
                return [
                    [t, 1, 1, 1, 1, 1]
                    for t in range(frm, min(to, 59 * MIN) + 1, MIN)
                    if t not in quiet
                ]

        tmp = tempfile.mkdtemp(prefix="nexus-silence-")
        store = candle_store.CandleStore(os.path.join(tmp, "c.sqlite"), local=Local())
        got = store.get(
            "ETH", "1m", 0, 59 * MIN, now=10**13, with_forming=False, allow_fetch=False
        )
        self.assertEqual(got["holes"], [[20 * MIN, 39 * MIN]])
        self.assertEqual(len(got["candles"]), 60, "the coin's own candles stay")
        five = store.get(
            "ETH", "5m", 0, 55 * MIN, now=10**13, with_forming=False, allow_fetch=False
        )
        self.assertEqual(five["holes"], [], "the players read the 1m holes")

    def test_three_minutes_with_btc_and_eth_both_silent_are_a_hole_of_every_coin(self):
        """rules.md 2026-10-31 22:00 point 3: 3 minutes or more with neither BTC nor ETH trading is a silence of every coin,
        a BTC gap of 10 minutes with ETH trading is not."""
        import candle_store
        import tempfile

        quiet = {
            "BTC": set(range(10, 13)) | set(range(30, 40)),
            "ETH": set(range(10, 13)),
        }

        class Local:
            def spans(self, coin):
                return [[0, 60 * MIN]]

            def covered_until(self, coin):
                return 60 * MIN

            def gaps(self, coin, frm, to):
                return []

            def rows(self, coin, tf, frm, to):
                q = quiet.get(coin, set())
                return [
                    [t, 1, 1, 1, 1, 1]
                    for t in range(frm, min(to, 59 * MIN) + 1, MIN)
                    if t // MIN not in q
                ]

        tmp = tempfile.mkdtemp(prefix="nexus-silence-")
        store = candle_store.CandleStore(os.path.join(tmp, "c.sqlite"), local=Local())
        got = store.get(
            "ALGO", "1m", 0, 59 * MIN, now=10**13, with_forming=False, allow_fetch=False
        )
        self.assertEqual(got["holes"], [[10 * MIN, 12 * MIN]])
        self.assertEqual(len(got["candles"]), 60, "the coin's own candles stay")


if __name__ == "__main__":
    unittest.main()
