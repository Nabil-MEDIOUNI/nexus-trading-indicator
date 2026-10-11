"""The entry checklist (docs/cockpit.md D83): ten checks from docs/trading-rules.md, each a fact with its minute, read from the
market map and the 1m candles. Run with: npm run test:server"""

import unittest

import test_server as base  # noqa: F401 - imported first so no test ever touches the real cockpit/data

import lab_checks as C
from test_lab_eyes import MIN, flat, utc, with_bar

H = 60 * MIN


def by_key(checks):
    return {c["key"]: c for c in checks}


class Checklist(unittest.TestCase):
    """A London sell where every rule holds: Monday 5 Oct 2026, 09:35 Berlin. Asia made its high at 121.27 (05:40), which is
    also the previous day's high; at 09:05 London took it by 0.08 and the same 5m candle closed back under it; the 5m changed
    character down at 09:20; the sell is at the 0.5 of the leg, inside a bearish 5m FVG and inside the last up candle."""

    def setUp(self):
        self.at = at = utc(2026, 10, 5, 7, 35)
        rows = flat(utc(2026, 10, 4, 15), at + 200 * MIN, 121.0)
        rows = with_bar(
            rows, utc(2026, 10, 5, 3, 40), 121.0, 121.27, 121.0, 121.1
        )  # 05:40 the Asia high
        rows = with_bar(rows, at - 35 * MIN, 121.0, 121.1, 121.0, 121.1)  # 09:00
        rows = with_bar(
            rows, at - 31 * MIN, 121.1, 121.22, 121.1, 121.2
        )  # 09:04: the 09:00 5m candle closes up
        rows = with_bar(
            rows, at - 30 * MIN, 121.2, 121.35, 121.2, 121.3
        )  # 09:05: the sweep, 121.35
        rows = with_bar(rows, at + MIN, 121.2, 121.21, 121.19, 121.2)  # 09:36: the fill
        self.rows = rows
        self.trade = {
            "id": "x",
            "coin": "SOL",
            "tf": "5m",
            "side": -1,
            "entryTime": at,
            "entry": 121.2,
            "stop": 121.4,
            "target": 120.85,
            "source": "mine",
        }
        self.market = {
            "state": {
                "at": at,
                "rows": [
                    {"tf": "1d", "swing": 1, "internal": 1, "ema": 1},
                    {"tf": "4h", "swing": -1, "internal": -1, "ema": -1},
                    {"tf": "1h", "swing": -1, "internal": -1, "ema": -1},
                    {"tf": "15m", "swing": -1, "internal": -1, "ema": 0},
                    {"tf": "5m", "swing": -1, "internal": -1, "ema": -1},
                ],
            },
            "1d": {
                "events": [
                    {
                        "id": "period|1d|x",
                        "concept": "period",
                        "kind": "period",
                        "drawnAt": utc(2026, 10, 4),
                        "knownAt": utc(2026, 10, 5),
                        "high": 121.27,
                        "low": 120.5,
                    }
                ]
            },
            # the 4H dealing range (D90): the last swing high 121.6 and swing low 120.2 known at the entry; its 0.5 is 120.9
            "4h": {
                "events": [
                    {
                        "id": "s1",
                        "concept": "swing",
                        "kind": "swing",
                        "side": "high",
                        "price": 121.6,
                        "drawnAt": at - 30 * H,
                        "knownAt": at - 20 * H,
                    },
                    {
                        "id": "s2",
                        "concept": "swing",
                        "kind": "swing",
                        "side": "low",
                        "price": 120.2,
                        "drawnAt": at - 15 * H,
                        "knownAt": at - 6 * H,
                    },
                    {
                        "id": "s3",
                        "concept": "swing",
                        "kind": "swing",
                        "side": "high",
                        "price": 125.0,
                        "drawnAt": at - 4 * H,
                        "knownAt": at + H,
                    },  # not known yet
                ]
            },
            "5m": {
                "events": [
                    {
                        "id": "internal|5m|a|-1",
                        "concept": "internal",
                        "kind": "choch",
                        "drawnAt": at - 20 * MIN,
                        "knownAt": at - 15 * MIN,
                        "dir": -1,
                        "level": 121.05,
                    },
                    {
                        "id": "fvg|5m|b|-1",
                        "concept": "fvg",
                        "kind": "fvg",
                        "drawnAt": at - 25 * MIN,
                        "knownAt": at - 10 * MIN,
                        "dir": -1,
                        "lo": 121.15,
                        "hi": 121.25,
                    },
                ]
            },
        }

    def checks(self, trade=None, market="same", rows=None, chart=None):
        return by_key(
            C.checklist(
                trade or self.trade,
                chart or {},
                rows or self.rows,
                {},
                self.market if market == "same" else market,
            )
        )

    def test_ten_checks_in_the_order_of_the_rules(self):
        got = C.checklist(self.trade, {}, self.rows, {}, self.market)
        self.assertEqual(
            [c["key"] for c in got],
            [
                "direction",
                "range",
                "structure",
                "timing",
                "sweep",
                "level",
                "trigger",
                "zone",
                "ema",
                "stop",
                "target",
                "day",
            ],
        )
        self.assertTrue(
            all(isinstance(c["t"], int) and c["title"] and c["fact"] for c in got)
        )

    def test_a_clean_london_sell_passes_every_check_with_its_facts(self):
        c = self.checks()
        self.assertEqual({k: v["ok"] for k, v in c.items()}, {k: True for k in c})
        self.assertEqual(
            c["direction"]["fact"], "Daily up, 4H down, 1H down: 2 of 3 with the sell"
        )
        self.assertEqual(c["structure"]["fact"], "5m swing down")
        self.assertEqual(c["timing"]["fact"], "London, 95 minutes in")
        self.assertEqual(
            c["sweep"]["fact"],
            "Price took the Asia high (also previous day's high) at 09:05, and the 5m candle of 09:05 closed back under it",
        )
        self.assertEqual(c["sweep"]["t"], self.at - 30 * MIN)
        self.assertEqual(
            c["level"]["fact"], "The Asia high is also the previous day's high"
        )
        self.assertEqual(
            c["trigger"]["fact"],
            "5m change of character down, closed at 09:20, 15 minutes before the entry",
        )
        self.assertEqual(c["trigger"]["t"], self.at - 15 * MIN)
        self.assertEqual(
            c["zone"]["fact"],
            "3 of 3: past the 0.5 of the leg (121.175), inside the bearish 5m FVG of 09:10, inside the order block (121 to 121.22)",
        )
        self.assertEqual(c["ema"]["fact"], "1H down, 15m mixed")
        self.assertEqual(c["stop"]["fact"], "0.05 beyond the sweep's high (121.35)")
        self.assertEqual(
            c["target"]["fact"], "1.75R, in the way: the Asia low (121)"
        )  # D90: the levels on its path
        self.assertEqual(
            c["range"]["fact"],
            "In the 4H premium: the entry above the 0.5 (120.9) of the range 120.2 to 121.6",
        )
        self.assertEqual(c["day"]["fact"], "The first trade of the day")

    def test_a_level_taken_before_the_entry_is_in_nobodys_way(self):
        # D114, the SOL review of 5 Oct: "the new york both levels were already taken, how come claude/system are not seeing
        # this?" The checklist named yesterday's New York lunch low as in the target's way though New York PM had traded
        # through it hours before. The chart ends a session level when price trades through it (Nexus, "Until Mitigated").
        rows = with_bar(
            self.rows, utc(2026, 10, 5, 5, 0), 121.0, 121.0, 120.95, 121.0
        )  # 07:00: the Asia low taken
        c = self.checks(rows=rows)
        self.assertEqual(c["target"]["fact"], "1.75R")
        import lab_eyes as E

        at = self.at
        before = [r for r in rows if r[0] < at]
        lv = [
            x
            for x in E.level_names(
                {},
                E.sessions(before, at, raw=True),
                today=E.berlin(at)[:-6],
                at=at,
                rows=before,
            )
            if "Asia low" in x["names"]
        ]
        self.assertEqual(lv[0].get("takenAt"), utc(2026, 10, 5, 5, 0))
        # without the take the Asia low is still in the way
        self.assertEqual(
            self.checks()["target"]["fact"], "1.75R, in the way: the Asia low (121)"
        )

    def test_the_sweep_is_timed_from_the_first_reach_of_the_move_not_a_later_cross(
        self,
    ):
        # 2026-10-07, the trader's second trade: price took the Asia high at 08:50, stayed above it, dipped under it once in
        # a minute and crossed back, then the 5m closed back under it; the list said "took the Asia high at 09:08"
        at, rows = self.at, list(self.rows)
        for k in range(
            10
        ):  # 09:00 to 09:09 above the level, but a 1m close under it at 09:07
            t = at - 35 * MIN + k * MIN
            rows = with_bar(
                rows, t, 121.3, 121.3 + k / 100, 121.28, 121.25 if k == 7 else 121.3
            )
        rows = with_bar(
            rows, at - 35 * MIN, 121.2, 121.3, 121.2, 121.3
        )  # 09:00: the first reach, from under it
        c = self.checks(rows=rows)
        self.assertEqual(
            c["sweep"]["fact"],
            "Price took the Asia high (also previous day's high) at 09:00, and the 5m candle of 09:10 closed back under it",
        )
        self.assertEqual(
            c["sweep"]["t"], at - 26 * MIN
        )  # the extreme of the move, 121.39 at 09:09
        # the trader's second trade took the Asia high twice (08:53, closed back at once; 09:06 to the close back at 09:10):
        # an earlier move is said, the last one is the sweep
        rows = with_bar(
            rows, at - 55 * MIN, 121.0, 121.3, 121.0, 121.0
        )  # 08:40: reached and the 5m closed back
        c = self.checks(rows=rows)
        self.assertEqual(
            c["sweep"]["fact"],
            "Price took the Asia high (also previous day's high) at 09:00, the second time (the first at 08:40), and the 5m"
            " candle of 09:10 closed back under it",
        )

    def test_numbers_are_said_as_the_page_shows_them(self):
        # the trader's first trade: 1.498R is the 1.5R the page shows, a trigger at the entry's own minute, a stop 0.0061 away
        trade = dict(
            self.trade, stop=121.35 + 0.006083, target=121.2 - 1.498 * (0.15 + 0.006083)
        )
        events = [dict(self.market["5m"]["events"][0], knownAt=self.at)] + self.market[
            "5m"
        ]["events"][1:]
        c = self.checks(trade, dict(self.market, **{"5m": {"events": events}}))
        self.assertEqual(
            (c["target"]["ok"], c["target"]["fact"]),
            (True, "1.5R, in the way: the Asia low (121)"),
        )
        self.assertEqual(
            c["trigger"]["fact"],
            "5m change of character down, closed at 09:35, at the entry",
        )
        self.assertEqual(c["stop"]["fact"], "0.0061 beyond the sweep's high (121.35)")

    def test_a_sweep_closed_back_late_is_no_sweep_and_a_late_trigger_is_chasing(self):
        # D89 (the stress test, 2026-10-08): "took the New York lunch low at 05:46, and the 15m candle of 07:30 closed back above
        # it": two hours beyond the level is acceptance and a later reclaim; a change of character 135 minutes before the order
        # is no trigger for it
        at, rows = self.at, list(self.rows)
        for k in range(
            5, 25
        ):  # 09:05 to 09:24: above the Asia high the whole time, 4 candles of 5m
            rows = with_bar(
                rows, at - 30 * MIN + (k - 5) * MIN, 121.3, 121.35, 121.28, 121.3
            )
        c = self.checks(rows=rows)
        self.assertFalse(c["sweep"]["ok"])
        self.assertEqual(
            c["sweep"]["fact"],
            "Price took the Asia high (also previous day's high) at 09:05, but the 5m closed back under it only with the candle of"
            " 09:25, 4 candles later: price held beyond it first",
        )
        # the trigger 15 candles before the order, on a 1m trade: chasing
        c = self.checks(
            trade=dict(self.trade, tf="1m"),
            market=dict(self.market, **{"1m": self.market["5m"]}),
        )
        self.assertFalse(c["trigger"]["ok"])
        self.assertEqual(
            c["trigger"]["fact"],
            "1m change of character down, closed at 09:20, 15 minutes before the entry: too long before it (6 candles at most)",
        )

    def test_a_level_of_yesterday_is_said_without_the(self):
        # the stress test: "Price took the yesterday's New York PM high"
        at = self.at
        rows = flat(utc(2026, 10, 4, 15), at + 200 * MIN, 121.0)
        rows = with_bar(
            rows, utc(2026, 10, 4, 16, 5), 121.2, 121.3, 121.0, 121.0
        )  # Sunday 18:05 Berlin: the NY lunch high 121.3
        rows = with_bar(
            rows, at - 30 * MIN, 121.2, 121.35, 121.2, 121.25
        )  # 09:05 Monday: above it, the 5m closes back under
        c = self.checks(rows=rows, market={"5m": {"events": []}})
        self.assertTrue(
            c["sweep"]["fact"].startswith(
                "Price took yesterday's New York lunch high at 09:05"
            ),
            c["sweep"]["fact"],
        )
        self.assertNotIn("the yesterday", c["target"]["fact"])

    def test_the_day_before_the_trade_and_the_weekend(self):
        # D90: which trade of the day, the R before it, the 1R cap; a weekend says so
        at = self.at
        mine = dict(source="mine", deletedAt=None, coin="SOL")
        others = [
            dict(
                mine,
                id="w",
                entryTime=at - 3 * H,
                result={"exit": "target", "R": 1.5, "at": at - 2 * H},
            ),
            dict(
                mine,
                id="l",
                entryTime=at - 100 * MIN,
                result={"exit": "stop", "R": -1.0, "at": at - 40 * MIN},
            ),
            dict(
                mine,
                id="y",
                entryTime=at - 30 * H,
                result={"exit": "stop", "R": -1.0, "at": at - 29 * H},
            ),  # yesterday
            dict(
                mine,
                id="d",
                entryTime=at - 50 * MIN,
                deletedAt=1,
                result={"exit": "stop", "R": -1.0, "at": at - 30 * MIN},
            ),  # in the bin
            dict(mine, id="o", entryTime=at - 20 * MIN, result=None),  # open: no R yet
        ]
        c = by_key(
            C.checklist(self.trade, {}, self.rows, {}, self.market, others=others)
        )
        self.assertTrue(c["day"]["ok"])
        self.assertEqual(
            c["day"]["fact"],
            "The 4th trade of the day: +0.5R before it, the last closed 40 minutes before (-1R)",
        )
        others.append(
            dict(
                mine,
                id="l2",
                entryTime=at - 30 * MIN,
                result={"exit": "stop", "R": -1.0, "at": at - 10 * MIN},
            )
        )
        c = by_key(
            C.checklist(self.trade, {}, self.rows, {}, self.market, others=others)
        )
        self.assertTrue(c["day"]["ok"])
        self.assertEqual(
            c["day"]["fact"],
            "The 5th trade of the day: -0.5R before it, the last closed 10 minutes before (-1R)",
        )
        others.append(
            dict(
                mine,
                id="l3",
                entryTime=at - 25 * MIN,
                result={"exit": "stop", "R": -1.0, "at": at - 5 * MIN},
            )
        )
        c = by_key(
            C.checklist(self.trade, {}, self.rows, {}, self.market, others=others)
        )
        self.assertEqual(
            c["day"]["fact"],
            "The 6th trade of the day: -1.5R before it, the last closed 5 minutes before (-1R): the day's 1R is gone",
        )
        # Sunday: the weekend says so, it does not fail the timing
        sunday = dict(self.trade, entryTime=at - 24 * H)
        c = by_key(C.checklist(sunday, {}, self.rows, {}, None))
        self.assertTrue(c["timing"]["ok"])
        self.assertEqual(
            c["timing"]["fact"], "London, 95 minutes in, on a weekend (thin market)"
        )

    def test_the_range_is_read_from_the_4h_swings_known_at_the_entry(self):
        # a buy at 121.2 is in the premium: against
        c = self.checks(
            trade=dict(self.trade, side=1, entry=121.2, stop=121.0, target=121.6)
        )
        self.assertFalse(c["range"]["ok"])
        self.assertEqual(
            c["range"]["fact"],
            "In the 4H premium: the entry above the 0.5 (120.9) of the range 120.2 to 121.6",
        )
        # beyond the range: its far side
        c = self.checks(trade=dict(self.trade, entry=121.8, stop=122.0, target=121.4))
        self.assertTrue(c["range"]["ok"])
        self.assertEqual(
            c["range"]["fact"],
            "Above the 4H range (120.2 to 121.6): beyond its premium",
        )
        # no 4H swings known: not read
        c = self.checks(market=dict(self.market, **{"4h": {"events": []}}))
        self.assertIsNone(c["range"]["ok"])
        self.assertEqual(
            c["range"]["fact"], "Not read: no 4H swing high and low known at the entry"
        )

    def test_what_fails_says_why(self):
        # in New York lunch, against the Daily and 4H, the stop under the sweep's high, a 1.2R target, no FVG and no map EMA
        lunch = utc(2026, 10, 5, 16, 20)  # 18:20 Berlin
        rows = flat(utc(2026, 10, 4, 15), lunch + 200 * MIN, 121.0)
        rows = with_bar(rows, utc(2026, 10, 5, 3, 40), 121.0, 121.27, 121.0, 121.1)
        rows = with_bar(
            rows, lunch - 30 * MIN, 121.2, 121.35, 121.2, 121.3
        )  # 17:50, the sweep
        trade = dict(self.trade, entryTime=lunch, stop=121.3, target=121.08)
        market = {
            "state": {
                "rows": [
                    {"tf": "1d", "swing": 1, "ema": 1},
                    {"tf": "4h", "swing": 1, "ema": 1},
                    {"tf": "1h", "swing": -1, "ema": 1},
                    {"tf": "5m", "swing": 1},
                ]
            },
            "5m": {"events": []},
        }
        c = self.checks(trade, market, rows)
        self.assertFalse(c["direction"]["ok"])
        self.assertEqual(
            c["direction"]["fact"], "Daily up, 4H up, 1H down: 1 of 3 with the sell"
        )
        self.assertFalse(c["structure"]["ok"])
        self.assertEqual(
            c["timing"],
            dict(c["timing"], ok=False, fact="New York lunch: no new trade there"),
        )
        self.assertTrue(c["sweep"]["ok"])
        self.assertFalse(c["level"]["ok"])
        self.assertEqual(c["level"]["fact"], "The Asia high has no other name")
        self.assertFalse(c["trigger"]["ok"])
        self.assertEqual(
            c["trigger"]["fact"],
            "No 5m change of character or break of structure down after the sweep",
        )
        self.assertFalse(c["ema"]["ok"])
        self.assertEqual(c["ema"]["fact"], "1H up: against the sell")
        self.assertFalse(c["stop"]["ok"])
        self.assertEqual(
            c["stop"]["fact"],
            "0.05 inside the sweep's high (121.35): a wick back to it takes the stop",
        )
        self.assertFalse(c["target"]["ok"])
        self.assertEqual(c["target"]["fact"], "1.2R: under the 1.5R minimum")

    def test_no_sweep_and_no_map_say_what_could_not_be_read(self):
        rows = flat(utc(2026, 10, 4, 15), self.at + 200 * MIN, 121.0)
        c = self.checks(market=None, rows=rows)
        self.assertIsNone(c["direction"]["ok"])
        self.assertEqual(c["direction"]["fact"], "Not read: no market map")
        self.assertFalse(c["sweep"]["ok"])
        self.assertEqual(
            c["sweep"]["fact"],
            "No named level above was reached and closed back under in the 3 hours before",
        )
        self.assertIsNone(c["level"]["ok"])
        self.assertIsNone(c["zone"]["ok"])
        # the chart's own table and breaks stand in for the map
        chart = {
            "nexusTable": {
                "rows": [
                    {"tf": "Daily", "swing": "down"},
                    {"tf": "4H", "swing": "down"},
                    {"tf": "1H", "swing": "up"},
                ]
            },
            "breaks": [
                {
                    "label": "ChoCH",
                    "price": 121.05,
                    "time": "2026-10-05T07:15Z",
                    "direction": "down",
                }
            ],
        }
        c = self.checks(market=None, rows=rows, chart=chart)
        self.assertTrue(c["direction"]["ok"])
        self.assertEqual(
            c["direction"]["fact"],
            "Daily down, 4H down, 1H up: 2 of 3 with the sell (the chart's table)",
        )

    def test_a_buy_reads_the_other_way(self):
        # the same morning mirrored: Asia low 120.73 taken at 09:05, the 5m changes character up
        at = self.at
        rows = flat(utc(2026, 10, 4, 15), at + 200 * MIN, 121.0)
        rows = with_bar(rows, utc(2026, 10, 5, 3, 40), 121.0, 121.0, 120.73, 120.9)
        rows = with_bar(rows, at - 30 * MIN, 120.8, 120.8, 120.65, 120.7)
        trade = dict(self.trade, side=1, entry=120.8, stop=120.6, target=121.3)
        market = {
            "state": {
                "rows": [
                    {"tf": "1d", "swing": 1},
                    {"tf": "4h", "swing": 1},
                    {"tf": "1h", "swing": -1},
                    {"tf": "5m", "swing": 1},
                ]
            },
            "5m": {
                "events": [
                    {
                        "id": "i",
                        "concept": "internal",
                        "kind": "bos",
                        "drawnAt": at - 20 * MIN,
                        "knownAt": at - 15 * MIN,
                        "dir": 1,
                    }
                ]
            },
        }
        c = self.checks(trade, market, rows)
        self.assertEqual(
            c["direction"]["fact"], "Daily up, 4H up, 1H down: 2 of 3 with the buy"
        )
        self.assertEqual(
            c["sweep"]["fact"],
            "Price took the Asia low at 09:05, and the 5m candle of 09:05 closed back above it",
        )
        self.assertEqual(
            c["trigger"]["fact"],
            "5m break of structure up, closed at 09:20, 15 minutes before the entry",
        )
        self.assertTrue(
            c["zone"]["ok"]
        )  # the 0.5 of 120.65 to 121.0 is 120.825: the buy at 120.8 is past it
        self.assertIn("past the 0.5", c["zone"]["fact"])
        self.assertEqual(c["stop"]["fact"], "0.05 beyond the sweep's low (120.65)")


if __name__ == "__main__":
    unittest.main()
