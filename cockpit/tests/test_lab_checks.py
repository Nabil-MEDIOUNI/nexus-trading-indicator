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
        self.assertNotIn("day", c)  # D117: the checklist never judges the trader's day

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

    def test_a_retest_after_the_trigger_keeps_the_sweeps_extreme_and_its_trigger(self):
        # D124, Claude's flags (BTC 12 Oct: "the trigger check says there is no 5m change of character up after the sweep, but
        # London took the Asia low at 08:05 and the 5m change of character up closed at 08:45"; SOL 4 Oct: "the stop check
        # measures from the 09:50 high, but the leg that swept the Asia high peaked at the 09:09 London high"): price came back
        # to the level after the change of character, a shallower touch; the sweep's extreme and its trigger stay
        at = self.at
        rows = with_bar(
            self.rows, at - 10 * MIN, 121.0, 121.28, 121.0, 121.1
        )  # 09:25: the retest touches 121.28, the 5m of 09:25 closes back under
        c = self.checks(rows=rows)
        self.assertEqual(
            c["trigger"]["fact"],
            "5m change of character down, closed at 09:20, 15 minutes before the entry",
        )
        self.assertEqual(c["stop"]["fact"], "0.05 beyond the sweep's high (121.35)")
        self.assertIn("the second time (the first at 09:05)", c["sweep"]["fact"])

    # ---- D127, the flags of Claude's on the trader's trades (2026-10-13 review of every open flag)

    def demand(self, rows, t, lo=120.78, hi=120.9, up=121.0):
        """A 5m demand zone: a red 5m candle (hi to lo) and the strong green one after it closing above it (at up)."""
        d = (hi - lo) / 5
        for k in range(5):  # falling from hi to lo, wick to wick inside the zone
            rows = with_bar(
                rows,
                t + k * MIN,
                hi - k * d,
                hi - k * d,
                hi - (k + 1) * d,
                hi - (k + 1) * d,
            )
        rows = with_bar(rows, t + 5 * MIN, lo, up, lo, up)
        for k in range(1, 5):
            rows = with_bar(rows, t + (5 + k) * MIN, up, up, up, up)
        return rows

    def test_the_leg_runs_to_its_extreme_before_the_fill_inside_the_entry_candle(self):
        # JTO 10 Oct: "the fib runs to the 08:31 low", the order filled at 08:33, both in the 5m candle of 08:30
        at = self.at
        rows = with_bar(
            self.rows, at, 121.1, 121.15, 120.9, 121.1
        )  # 09:35: the leg goes on to 120.9, under the entry
        c = self.checks(rows=rows)
        # both ends said when they differ (SOL 4 Oct: "the low of the candle that closes the change of character"; JTO: to
        # where the leg ended): the change of character candle's 121.0 and the 120.9 before the fill, (121.35 + 120.9) / 2
        self.assertIn(
            "past the 0.5 of the leg to the change of character candle (121.175), past the 0.5 to the low before the fill (121.125)",
            c["zone"]["fact"],
        )
        # a deeper low after the fill is not the leg
        rows2 = with_bar(rows, at + 2 * MIN, 121.0, 121.0, 120.5, 121.0)
        self.assertIn("(121.125)", self.checks(rows=rows2)["zone"]["fact"])
        # JTO: the entry short of the change of character candle's 0.5 but past the leg's to the fill counts
        low = with_bar(
            self.rows, at, 121.1, 121.12, 120.9, 121.1
        )  # the fill a minute later, at 121.15
        c = self.checks(trade=dict(self.trade, entry=121.15), rows=low)
        self.assertIn(
            "not past the 0.5 of the leg to the change of character candle (121.175), past the 0.5 to the low before the fill (121.125)",
            c["zone"]["fact"],
        )
        self.assertTrue(c["zone"]["ok"])
        # an order that never fills: the leg ends at the entry candle, as before
        never = [
            r if r[0] < at else [r[0], 121.0, 121.0, 121.0, 121.0, 1] for r in self.rows
        ]
        self.assertIn("(121.175)", self.checks(rows=never)["zone"]["fact"])
        # filled in the entry's own minute: the leg ends before it
        self.assertIn("(121.175)", self.checks()["zone"]["fact"])

    def test_the_stop_says_the_level_it_sits_by(self):
        # JTO 10 Oct: "the PDH became a high confluence level for my stop loss"; the stop sat just past it
        week = {
            "events": [
                {
                    "id": "period|1w|x",
                    "concept": "period",
                    "kind": "period",
                    "drawnAt": self.at - 200 * H,
                    "knownAt": self.at - 100 * H,
                    "high": 121.38,
                    "low": 115.0,
                }
            ]
        }
        c = self.checks(market=dict(self.market, **{"1w": week}))
        self.assertEqual(
            c["stop"]["fact"],
            "0.05 beyond the sweep's high (121.35), just past the previous week's high (121.38)",
        )
        # just short of it: said, a wick to the level takes the stop
        week["events"][0]["high"] = 121.415
        c = self.checks(market=dict(self.market, **{"1w": week}))
        self.assertTrue(
            c["stop"]["fact"].endswith(
                "just short of the previous week's high (121.415): a wick to it takes the stop"
            ),
            c["stop"]["fact"],
        )
        # a level between the entry and the sweep's extreme is no level of the stop
        week["events"][0]["high"] = 121.3
        self.assertEqual(
            self.checks(market=dict(self.market, **{"1w": week}))["stop"]["fact"],
            "0.05 beyond the sweep's high (121.35)",
        )

    def test_the_target_says_the_demand_zone_and_the_fvg_it_aims_at(self):
        # SOL 5 Oct: "I set the take profit a few pips before the next level that pays 1.5R, the small demand zone of the red
        # candle"; JTO 10 Oct: "a mix of the 15m FVG, the 15m S/R and the demand zone of the 5m red candle at 05:55"
        at = self.at
        rows = self.demand(
            self.rows, utc(2026, 10, 5, 6, 0)
        )  # 08:00 Berlin: the red candle, 08:05 the strong green one
        c = self.checks(rows=rows)
        self.assertIn(
            "by the 5m demand zone of 08:00 (120.78 to 120.9)", c["target"]["fact"]
        )
        # the line of moments says it at the target as well ("the line calls the target the swing HL and never names the demand
        # zone")
        import lab_eyes as E

        below = [
            m["text"]
            for m in E.moments(self.trade, {}, rows, {}, self.market)
            if m["text"].startswith("Below the entry")
        ]
        self.assertIn(
            "(your target, by the 5m demand zone of 08:00 (120.78 to 120.9))", below[0]
        )
        # closed through before the entry: no zone any more
        gone = with_bar(rows, utc(2026, 10, 5, 6, 34), 120.8, 120.8, 120.7, 120.7)
        self.assertNotIn("demand zone", self.checks(rows=gone)["target"]["fact"])
        # a zone further than a quarter R past the target is not the target's (the stop 0.2 from the entry: 0.05)
        far = self.demand(
            self.rows, utc(2026, 10, 5, 6, 0), lo=120.6, hi=120.79, up=121.0
        )
        self.assertNotIn("demand zone", self.checks(rows=far)["target"]["fact"])
        # a supply zone is no target of a sell
        self.assertNotIn("supply", c["target"]["fact"])
        # a zone that formed after the entry is not read
        late = self.demand(self.rows, at + 10 * MIN)
        self.assertNotIn("demand zone", self.checks(rows=late)["target"]["fact"])
        # the FVG the chart drew there, a forming one said as forming (SOL 5 Oct: "a forming bullish 1H FVG below the entry,
        # where the target sat")
        chart = {
            "fvgs": [
                {
                    "name": "FVG (1H)",
                    "bottom": 120.7,
                    "top": 120.95,
                    "forming": True,
                    "dir": 1,
                }
            ]
        }
        self.assertIn(
            "the forming bullish 1H FVG (120.7 to 120.95)",
            self.checks(chart=chart)["target"]["fact"],
        )
        # what the target sits inside comes before what lies just past it (SOL 5 Oct: the 1H FVG it sat in was left out for a
        # 15m demand zone below it): the 5m demand zone holds the target, the gap too, a 15m zone a little further does not
        chart["fvgs"][0]["dir"] = None  # an older snapshot keeps no direction
        both = self.demand(
            rows, utc(2026, 10, 5, 6, 15), lo=120.79, hi=120.84, up=121.0
        )
        fact = self.checks(rows=both, chart=chart)["target"]["fact"]
        self.assertIn(
            "by the 5m demand zone of 08:00 (120.78 to 120.9) and the forming 1H FVG (120.7 to 120.95) and",
            fact,
        )

    def test_the_level_behind_says_the_sr_zone_the_sweep_reached_into(self):
        # D128, BTC 6 Oct: "price touched the S/R (1H) demand zone at 08:14. That is another confluence"; Claude: "the checklist
        # names only the Asia low as the level behind the sweep"
        chart = {"srChannels": [{"name": "S/R (1H)", "top": 121.4, "bottom": 121.3}]}
        c = self.checks(chart=chart)
        self.assertEqual(
            c["level"]["fact"],
            "The Asia high is also the previous day's high, and the sweep's high (121.35) reached into the 1H S/R zone (121.3 to 121.4) at 09:05",
        )
        # entered a minute before its extreme: both minutes said
        rows = with_bar(self.rows, self.at - 31 * MIN, 121.1, 121.32, 121.1, 121.2)
        self.assertTrue(
            self.checks(rows=rows, chart=chart)["level"]["fact"].endswith(
                "reached into the 1H S/R zone (121.3 to 121.4) at 09:04, its high (121.35) at 09:05 inside it"
            )
        )
        # the zone alone is a level behind it
        alone = {k: v for k, v in self.market.items() if k != "1d"}
        c = self.checks(market=alone, chart=chart)
        self.assertTrue(c["level"]["ok"])
        self.assertEqual(
            c["level"]["fact"],
            "The Asia high has no other name, but the sweep's high (121.35) reached into the 1H S/R zone (121.3 to 121.4) at 09:05",
        )
        self.assertFalse(
            self.checks(market=alone)["level"]["ok"]
        )  # without it, as before
        # D131, BTC 30 Sep: price was inside the zone from 08:13 and the sweep came at 08:49 and 09:00 inside it; "the sweep
        # reached into the zone at 08:49" was the start of the sweep, not of the stay. The stay is said from its first minute.
        wide = {"srChannels": [{"name": "S/R (1H)", "top": 121.4, "bottom": 121.2}]}
        rows = self.rows
        for k in range(6):  # 08:58 to 09:03 inside the zone, under the Asia high
            rows = with_bar(
                rows, self.at - 37 * MIN + k * MIN, 121.15, 121.21, 121.15, 121.2
            )
        self.assertTrue(
            self.checks(rows=rows, chart=wide)["level"]["fact"].endswith(
                "price was inside the 1H S/R zone (121.2 to 121.4) from 08:58, the sweep's high (121.35) at 09:05 inside it"
            ),
            self.checks(rows=rows, chart=wide)["level"]["fact"],
        )
        # a minute out of it breaks the stay: from 09:01
        rows = with_bar(rows, self.at - 35 * MIN, 121.1, 121.15, 121.1, 121.1)
        self.assertIn(
            "from 09:01,", self.checks(rows=rows, chart=wide)["level"]["fact"]
        )
        # a zone the sweep went through, its extreme beyond it, is not said
        through = {
            "srChannels": [{"name": "S/R (1H)", "top": 121.33, "bottom": 121.28}]
        }
        self.assertNotIn("S/R", self.checks(chart=through)["level"]["fact"])

    def test_the_structure_says_the_internal_when_it_differs_from_the_swing(self):
        # SOL 4 Oct: "this setup reads the 5m internal, which had turned down with the 1m"
        rows = [
            dict(r, swing=1) if r["tf"] == "5m" else r
            for r in self.market["state"]["rows"]
        ]
        c = self.checks(
            market=dict(self.market, state=dict(self.market["state"], rows=rows))
        )
        self.assertEqual(
            c["structure"]["fact"], "5m swing up: against the sell (5m internal down)"
        )
        self.assertFalse(
            c["structure"]["ok"]
        )  # the rule stays: the trading timeframe's swing (docs/trading-rules.md step 2)
        self.assertEqual(
            self.checks()["structure"]["fact"], "5m swing down"
        )  # the same: nothing more said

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
        # D131, the stress of 2026-10-13: four decimals for every coin said 0.0001 for ALGO's 0.000119 and 193.458 for BTC.
        # A distance has the decimals of its price, and two significant digits at least.
        self.assertEqual(C._dist(0.00011945378, 0.12352), "0.00012")
        self.assertEqual(C._dist(0.0004915179, 0.0924672), "0.0004915")
        self.assertEqual(C._dist(193.458, 82920.1), "193.5")
        self.assertEqual(C._dist(0.006083, 121.35), "0.0061")
        self.assertEqual(C._dist(2.0, 121.35), "2")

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

    def test_the_weekend_is_said_and_the_traders_day_is_no_check(self):
        # D117: which trade of the day, the R before it: the trader's, never a check of the setup
        at = self.at
        others = [
            dict(
                source="mine",
                deletedAt=None,
                coin="SOL",
                id="w",
                entryTime=at - 30 * MIN,
                result={"R": -1.0, "at": at - 5 * MIN},
            )
        ]
        c = by_key(
            C.checklist(self.trade, {}, self.rows, {}, self.market, others=others)
        )
        self.assertNotIn("day", c)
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

    def test_a_sweep_takes_a_level_of_its_own_side_never_one_price_already_took(self):
        # D131, the BTC buy of 30 Sep (the trader's flag): the Sweep check named the equal highs, 280 above the entry, as the
        # buy's sweep. Price had taken them at 07:31 and came down onto them at 07:48: a retest of highs already taken, never
        # the liquidity a buy sweeps (the stops of sellers sit above highs, of buyers under lows). Here the mirror: a sell,
        # equal lows at 121.32 above it that price is already over, and a wick up through them that closes back under.
        rows = flat(utc(2026, 10, 4, 15), self.at + 200 * MIN, 121.0)
        rows = with_bar(rows, self.at - 30 * MIN, 121.2, 121.35, 121.2, 121.3)  # 09:05
        rows = with_bar(rows, self.at + MIN, 121.2, 121.21, 121.19, 121.2)  # the fill
        market = dict(self.market)
        market.pop("1d")
        eql = {"equalHighsLows": [{"label": "EQL", "price": 121.32}]}
        c = self.checks(rows=rows, market=market, chart=eql)
        self.assertFalse(c["sweep"]["ok"], c["sweep"]["fact"])
        # its own side, equal highs at the same price, is the sweep
        eqh = {"equalHighsLows": [{"label": "EQH", "price": 121.32}]}
        c = self.checks(rows=rows, market=market, chart=eqh)
        self.assertTrue(c["sweep"]["ok"], c["sweep"]["fact"])
        self.assertIn("equal highs", c["sweep"]["fact"])
        # a level with no side (an S/R zone's edge) is swept from either side
        sr = {"srChannels": [{"name": "S/R (15min)", "top": 121.32, "bottom": 121.25}]}
        c = self.checks(rows=rows, market=market, chart=sr)
        self.assertTrue(c["sweep"]["ok"], c["sweep"]["fact"])

    def test_a_level_taken_and_held_beyond_is_said_with_the_sweep_inside_its_move(self):
        # D132, the BTC buy of 30 Sep (the trader's flag): London took the Asia low at 08:14 and held under it until the 5m
        # candle of 09:15 closed back above; inside that move price took yesterday's New York PM low at 09:00 and closed back at
        # once. The trader: "the 08:10 touch counts, the change of character can come later". The check named the New York PM
        # low alone. The mirror here: the Asia high taken at 08:40 and held above it to the 5m candle of 09:10, the equal highs
        # inside that move at 09:05.
        rows = self.rows
        for k in range(
            30
        ):  # 08:40 to 09:09 above the Asia high (121.27), under the equal highs (121.33)
            rows = with_bar(
                rows, self.at - 55 * MIN + k * MIN, 121.3, 121.31, 121.29, 121.3
            )
        rows = with_bar(
            rows, self.at - 30 * MIN, 121.3, 121.35, 121.29, 121.3
        )  # 09:05: over the equal highs
        chart = {"equalHighsLows": [{"label": "EQH", "price": 121.33}]}
        c = self.checks(rows=rows, chart=chart)
        self.assertTrue(c["sweep"]["ok"], c["sweep"]["fact"])
        self.assertEqual(
            c["sweep"]["fact"],
            "Price took the Asia high (also previous day's high) at 08:40 and held above it until the 5m candle of 09:10 closed"
            " back under it. Inside that move price took the equal highs at 09:05, and the 5m candle of 09:05 closed back under it",
        )
        # without the equal highs the Asia high alone is late, as before (D89)
        c = self.checks(rows=rows)
        self.assertFalse(c["sweep"]["ok"])
        self.assertIn("6 candles later: price held beyond it first", c["sweep"]["fact"])

    def test_a_continuation_is_read_as_one_a_level_broken_and_closed_beyond_then_the_pullback(
        self,
    ):
        # D135 (the trader's checklist, docs/trading-rules.md step 6: "The candle closed beyond the old high or low: a continuation
        # setup, trade in the direction of the sweep"): the checklist knew only the reversal (taken and closed back), so a New York
        # continuation the Found list proposed was read as no sweep, its zone and its stop measured from a level it never used.
        # A buy: the Asia high 121.27 broken by the 5m candle of 09:05 (closed 121.32), the pullback's low 121.29 at 09:20, the buy
        # at 09:35 at 121.33, the stop under the pullback.
        rows = flat(utc(2026, 10, 4, 15), self.at + 200 * MIN, 121.0)
        rows = with_bar(
            rows, utc(2026, 10, 5, 3, 40), 121.0, 121.27, 121.0, 121.1
        )  # 05:40 the Asia high
        rows = with_bar(
            rows, self.at - 30 * MIN, 121.2, 121.33, 121.2, 121.32
        )  # 09:05 breaks it
        for k in range(1, 30):  # holding above it, the pullback's low at 09:20, then up
            t = self.at - 30 * MIN + k * MIN
            lo = 121.29 if t == self.at - 15 * MIN else 121.31
            rows = with_bar(rows, t, 121.32, 121.36 if k > 20 else 121.33, lo, 121.32)
        trade = dict(self.trade, side=1, entry=121.33, stop=121.27, target=121.42)
        market = {k: v for k, v in self.market.items() if k != "1d"}
        c = self.checks(trade, market, rows)
        self.assertTrue(c["sweep"]["ok"], c["sweep"]["fact"])
        self.assertEqual(
            c["sweep"]["fact"],
            "Price broke the Asia high at 09:05 and the 5m candle of 09:05 closed beyond it: a continuation, the pullback's low (121.29) at 09:20",
        )
        self.assertEqual(
            c["stop"]["fact"][:39], "0.02 beyond the pullback's low (121.29)"
        )
        # a reversal in the same hours too: a swing low at 121.20, price from above under it at 08:35 and closed back above; the
        # stop says which the trade is, the one whose extreme it protects (121.27 protects the pullback's low 121.29, 121.15
        # the sweep's low 121.19)
        rows2 = rows
        for k in range(35):  # 08:30 to 09:04 just above the swing low
            t = self.at - 65 * MIN + k * MIN
            rows2 = with_bar(
                rows2, t, 121.22, 121.23, 121.19 if k == 5 else 121.21, 121.22
            )
        chart = {
            "timeframe": "5m",
            "swingPoints": [
                {"label": "HL", "price": 121.2, "time": "2026-10-05T05:00Z"}
            ],
        }
        c = C.checklist(trade, chart, rows2, {}, market)
        got = by_key(c)["sweep"]["fact"]
        self.assertTrue(got.startswith("Price broke the Asia high at 09:05"), got)
        got = by_key(
            C.checklist(
                dict(trade, stop=121.15, target=121.6), chart, rows2, {}, market
            )
        )["sweep"]["fact"]
        self.assertTrue(got.startswith("Price took the swing HL"), got)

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
