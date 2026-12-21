"""The server's position player (cockpit/server/position_result.py) on the shared cases of fixtures/position-play-cases.json, the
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
import random
import subprocess
import unittest

import position_result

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
    return position_result.play(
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
    """The strict mode: the backtest, the forward test and the accounts play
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
                got = position_result.play(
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
            position_result.play([], 1, 0, 100, 98, 103, strict=True)

    def test_strict_needs_a_target(self):
        with self.assertRaises(ValueError):
            position_result.play([], 1, 0, 100, 98, None, strict=True, tick=0.1)


def stop_entry_cases(name="position-play-stop-entry-cases.json"):
    with open(
        os.path.join(HERE, "fixtures", name),
        encoding="utf-8",
    ) as f:
        data = json.load(f)
    base_ms, out = data["base"], []
    for case in data["cases"]:
        tr = dict(case["trade"])
        tr["entryTime"] = base_ms + int(round(tr["entryTime"] * MIN))
        if tr.get("expiresAt") is not None:
            tr["expiresAt"] = base_ms + tr["expiresAt"] * MIN
        out.append(
            {
                "name": case["name"],
                "rows": [[base_ms + int(r[0]) * MIN, *r[1:5]] for r in case["rows"]],
                "trade": tr,
                "holes": [
                    [base_ms + a * MIN, base_ms + b * MIN] for a, b in case["holes"]
                ],
                "tick": data["tick"],
                "expect": expected(base_ms, case),
            }
        )
    return out


def random_stop_entry_cases(n, seed):
    """Random orders on random minutes, every price on a 0.1 grid: stop entries mostly, some limits and market entries, with
    a target price or a target in R, an expiry, the cancel rule, missing minutes and an entry moment inside a minute."""
    rng = random.Random(seed)
    out = []
    for i in range(n):
        rows, price = [], 100.0
        for m in range(rng.randint(1, 40)):
            o = round(price + rng.choice((0, 0, 0, 1, -1, 3, -3, 6, -6)) * 0.1, 1)
            c = round(o + rng.randint(-6, 6) * 0.1, 1)
            h = round(max(o, c) + rng.randint(0, 5) * 0.1, 1)
            lo = round(min(o, c) - rng.randint(0, 5) * 0.1, 1)
            rows.append([m * MIN, o, h, lo, c])
            price = c
        side = rng.choice((1, -1))
        entry = round(100.0 + rng.randint(-15, 15) * 0.1, 1)
        stop = round(entry - side * rng.randint(3, 20) * 0.1, 1)
        tr = {
            "side": side,
            "entryTime": rng.choice((0, 0, 30000, MIN, 3 * MIN)),
            "entry": entry,
            "stop": stop,
            "market": rng.random() < 0.1,
            "stopEntry": rng.random() < 0.75,
            "cancelOnTarget": rng.random() < 0.3,
        }
        if rng.random() < 0.5:
            tr["targetR"] = rng.choice((1.0, 1.5, 2.0))
        else:
            tr["target"] = round(entry + side * rng.randint(2, 30) * 0.1, 1)
        if rng.random() < 0.2:
            tr["expiresAt"] = rng.randint(0, len(rows)) * MIN
        if i % 4 == 3:
            tr["slipPct"] = rng.choice((0.02, 0.05, 0.5))  # a setup's own slip
        holes = []
        if rng.random() < 0.15 and len(rows) > 3:
            a = rng.randrange(1, len(rows))
            b = min(len(rows) - 1, a + rng.randint(0, 3))
            holes = [[a * MIN, b * MIN]]
            rows = [r for r in rows if not a * MIN <= r[0] <= b * MIN]
        out.append(
            {
                "name": f"random {i}",
                "rows": rows,
                "trade": tr,
                "holes": holes,
                "tick": 0.1,
            }
        )
    return out


def py_strict(case):
    tr = case["trade"]
    return position_result.play_strict(
        [[*r, 1.0] for r in case["rows"]],
        tr["side"],
        tr["entryTime"],
        tr["entry"],
        tr["stop"],
        tr.get("target"),
        bool(tr.get("market")),
        case["holes"],
        case["tick"],
        tr.get("targetR"),
        cancel_on_target=bool(tr.get("cancelOnTarget")),
        expires_at=tr.get("expiresAt"),
        stop_entry=bool(tr.get("stopEntry")),
        slip_pct=tr.get("slipPct") or 0.0,
    )


JS_PLAYER = os.path.join(HERE, "..", "engine", "position-play.js")
JS_STRICT = r"""
const P = require(process.argv[1]);
let raw = ""; process.stdin.on("data", (d) => (raw += d)).on("end", () => {
  const out = JSON.parse(raw).map((c) => P.play(c.rows, c.trade, c.holes, { strict: true, tick: c.tick }));
  process.stdout.write(JSON.stringify(out));
});
"""


def js_strict(cases):
    r = subprocess.run(
        ["node", "-e", JS_STRICT, JS_PLAYER],
        input=json.dumps(cases),
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(r.stdout)


class StopEntryCases(unittest.TestCase):
    """The stop entry of the strict mode (play_strict's stop_entry, the chart player's trade.stopEntry), held to
    fixtures/position-play-stop-entry-cases.json like the chart's player in tests/position-play.test.js."""

    def test_every_stop_entry_case(self):
        for case in stop_entry_cases():
            with self.subTest(case["name"]):
                self.assertEqual(py_strict(case), case["expect"])

    def test_both_players_give_the_same_result_one_for_one(self):
        """The same cases through the server's player and the chart's player (run by node): the shared cases and 600 random
        orders. Every result is the same, field for field."""
        cases = stop_entry_cases() + random_stop_entry_cases(600, 20261112)
        py = [py_strict(c) for c in cases]
        js = js_strict(cases)
        self.assertEqual(len(js), len(py))
        for case, a, b in zip(cases, py, js):
            with self.subTest(case["name"]):
                self.assertEqual(a, b, json.dumps(case["trade"]))
        # the random orders reach every kind of result, with a stop entry
        seen = {r["exit"] for c, r in zip(cases, py) if c["trade"].get("stopEntry")}
        self.assertEqual(
            seen,
            {"target", "stop", "open", "not triggered", "no trade", "unknown"},
        )
        # and with a setup's slip, ending both ways
        slipped = {
            r["exit"]
            for c, r in zip(cases, py)
            if c["trade"].get("stopEntry") and c["trade"].get("slipPct")
        }
        self.assertTrue({"target", "stop"} <= slipped, slipped)


class RTypedCases(unittest.TestCase):
    """R on the typed risk (fixtures/position-play-r-typed-cases.json, ADA 2020-09-03 in autolab/theses/ROADA/run.md): a
    limit that gapped to near its stop cost tens of R when R was measured on the fill's distance to the stop. Both players
    are held to the same cases."""

    def test_every_r_typed_case(self):
        for case in stop_entry_cases("position-play-r-typed-cases.json"):
            with self.subTest(case["name"]):
                self.assertEqual(py_strict(case), case["expect"])

    def test_the_chart_player_gives_the_same(self):
        cases = stop_entry_cases("position-play-r-typed-cases.json")
        for case, got in zip(cases, js_strict(cases)):
            with self.subTest(case["name"]):
                self.assertEqual(got, case["expect"])


class StoreSilences(unittest.TestCase):
    """An exchange silence (15 minutes or more without a BTC candle) is a hole for every coin, so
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

            def traded_in(self, runs, skip=()):
                return []  # no other market traded in them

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
        """3 minutes or more with neither BTC nor ETH trading is a silence of every coin,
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

            def traded_in(self, runs, skip=()):
                return []  # no other market traded in them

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

    def test_a_quiet_run_another_market_traded_in_is_no_hole(self):
        """2026-12-18, BTC 7 June 2019: BTC and ETH both quiet from 10:26 to 10:28 UTC while BCH and XRP traded. The store
        gave it as a hole and the trader's short stopped being drawn there. Only a run no other spot market traded in is a stop
        of the exchange, and the history is asked without BTC and ETH."""
        import candle_store
        import tempfile

        quiet = {
            "BTC": set(range(10, 13)) | set(range(30, 35)),
            "ETH": set(range(10, 13)) | set(range(30, 35)),
        }
        asked = []

        class Local:
            def spans(self, coin):
                return [[0, 60 * MIN]]

            def covered_until(self, coin):
                return 60 * MIN

            def gaps(self, coin, frm, to):
                return []

            def traded_in(self, runs, skip=()):
                asked.append((runs, tuple(skip)))
                return [
                    11 * MIN
                ]  # XRP traded at minute 11, nothing traded from 30 to 34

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
            "BTC", "1m", 0, 59 * MIN, now=10**13, with_forming=False, allow_fetch=False
        )
        self.assertEqual(got["holes"], [[30 * MIN, 34 * MIN]])
        self.assertEqual(asked[0][1], ("BTC", "ETH"))

    def test_the_history_finds_another_market_in_a_run_and_skips_futures(self):
        import kraken_history
        import tempfile

        h = kraken_history.History(
            os.path.join(tempfile.mkdtemp(prefix="nexus-traded-"), "h.sqlite")
        )
        fut = next(
            c
            for c, p in kraken_history.PAIRS.items()
            if kraken_history.markets.is_futures_pair(p)
        )
        for coin, t in (("BTC", 5 * MIN), ("XRP", 11 * MIN), (fut, 31 * MIN)):
            h.db.execute("INSERT INTO m1 VALUES (?,?,1,1,1,1,1,1)", (coin, t))
        runs = [[1 * MIN, 9 * MIN], [10 * MIN, 12 * MIN], [30 * MIN, 34 * MIN]]
        self.assertEqual(h.traded_in(runs, ("BTC", "ETH")), [11 * MIN])
        self.assertEqual(h.traded_in(runs), [5 * MIN, 11 * MIN])
        h.close()


class WhatThePlayerAlsoSays(unittest.TestCase):
    """play_strict's info: where a limit filled and whether the price only touched it. The result is the same with it."""

    ROWS = [
        [0, 10.0, 10.0, 9.5, 9.6, 1.0],  # down to 9.5: a buy at 9.5 is touched
        [60000, 9.6, 9.8, 9.4, 9.7, 1.0],  # through it
        [120000, 9.7, 10.6, 9.7, 10.5, 1.0],  # through the target 10.5
    ]

    def play(self, entry, info=None, **more):
        return position_result.play_strict(
            self.ROWS, 1, 0, entry, 9.0, 10.5, False, [], 0.1, None, info=info, **more
        )

    def test_a_touch_is_said_and_the_fill_with_its_minute(self):
        info = {}
        got = self.play(9.5, info)
        self.assertEqual(got, self.play(9.5), "the result does not change")
        self.assertEqual((got["exit"], got["at"]), ("target", 120000))
        self.assertEqual(info, {"touched": True, "fill": 9.5, "filled_at": 60000})

    def test_a_limit_never_reached_says_nothing_and_one_only_touched_says_so(self):
        info = {}
        self.assertEqual(self.play(9.0 + 0.2, info)["exit"], "not triggered")
        self.assertEqual(info, {})
        info = {}
        self.assertEqual(self.play(9.4, info)["exit"], "not triggered")
        self.assertEqual(info, {"touched": True})

    def test_a_sell_touched_at_its_high_says_so(self):
        rows = [[0, 10.0, 10.5, 10.0, 10.4, 1.0], [60000, 10.4, 10.4, 10.0, 10.1, 1.0]]
        info = {}
        got = position_result.play_strict(
            rows, -1, 0, 10.5, 11.0, 9.0, False, [], 0.1, None, info=info
        )
        self.assertEqual((got["exit"], info), ("not triggered", {"touched": True}))
        info = {}
        position_result.play_strict(
            rows, -1, 0, 10.6, 11.0, 9.0, False, [], 0.1, None, info=info
        )
        self.assertEqual(info, {})

    def test_a_touch_after_the_order_expired_is_not_counted(self):
        info = {}
        self.assertEqual(
            self.play(9.4, info, expires_at=60000)["exit"], "not triggered"
        )
        self.assertEqual(info, {})


if __name__ == "__main__":
    unittest.main()
