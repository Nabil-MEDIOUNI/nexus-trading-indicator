"""What Claude is given to see a trade as the trader does (cockpit/server/reviews_eyes.py,): Berlin time, the
sessions with their highs and lows, every name a price carries, what each timeframe did at those levels, and how the trade
went. The model is the trader's SOL sell of 2026-10-04: Claude had no Asia high (it had the same price as "P4HH"), spoke UTC
where the trader thinks in Berlin time, and knew nothing of the trade after its entry.
Run with: npm run test:server"""

import calendar
import unittest

import test_server as base  # noqa: F401 - imported first so no test ever touches the real cockpit/data

import reviews_eyes as E
import reviews_clock
import reviews_moments

MIN = 60000


def utc(*a):
    return calendar.timegm(a + (0,) * (6 - len(a))) * 1000


def flat(frm, to, price):
    """Quiet 1m candles at one price, [t, o, h, l, c, v]."""
    return [[t, price, price, price, price, 1] for t in range(frm, to, MIN)]


def with_bar(rows, t, o, h, low, c):
    return [[t, o, h, low, c, 5] if r[0] == t else r for r in rows]


class Clock(unittest.TestCase):
    def test_berlin_time_summer_and_winter_and_the_days_the_clock_changes(self):
        self.assertEqual(
            reviews_clock.berlin(utc(2026, 10, 4, 7, 25)), "Sun 4 Oct 09:25"
        )  # summer time, UTC+2
        self.assertEqual(
            reviews_clock.berlin(utc(2026, 12, 1, 7, 25)), "Tue 1 Dec 08:25"
        )  # winter time, UTC+1
        self.assertEqual(
            reviews_clock.berlin(utc(2026, 10, 25, 0, 59), day=False), "02:59"
        )  # the last summer minute
        self.assertEqual(
            reviews_clock.berlin(utc(2026, 10, 25, 1, 0), day=False), "02:00"
        )  # the clock goes back
        self.assertEqual(
            reviews_clock.berlin(utc(2026, 3, 29, 1, 0), day=False), "03:00"
        )  # and forward in March
        self.assertEqual(reviews_clock.berlin_offset_hours(utc(2026, 10, 4)), 2)

    def test_a_berlin_clock_time_claude_names_is_a_moment_near_the_entry(self):
        entry = utc(2026, 10, 4, 7, 35)
        self.assertEqual(
            reviews_clock.moment_of("09:25", entry), utc(2026, 10, 4, 7, 25)
        )
        self.assertEqual(
            reviews_clock.moment_of("5:40", entry), utc(2026, 10, 4, 3, 40)
        )
        self.assertEqual(
            reviews_clock.moment_of("23:50", entry), utc(2026, 10, 3, 21, 50)
        )  # the evening before, not 14 hours ahead
        self.assertIsNone(reviews_clock.moment_of("25:00", entry))
        self.assertIsNone(reviews_clock.moment_of("soon", entry))


class Sessions(unittest.TestCase):
    def setUp(self):
        # 2026-10-04: New York is UTC-4. Asia 20:00 to 24:00 New York = 00:00 to 04:00 UTC = 02:00 to 06:00 Berlin;
        # London 02:00 to 05:00 New York = 06:00 to 09:00 UTC = 08:00 to 11:00 Berlin
        rows = flat(utc(2026, 10, 3, 20), utc(2026, 10, 4, 9), 120.8)
        rows = with_bar(
            rows, utc(2026, 10, 4, 0, 0), 120.0, 120.1, 119.58, 120.0
        )  # Asia's low, its first minute
        rows = with_bar(
            rows, utc(2026, 10, 4, 3, 40), 121.2, 121.27, 121.1, 121.2
        )  # Asia's high
        rows = with_bar(
            rows, utc(2026, 10, 4, 6, 26), 120.7, 120.75, 120.66, 120.7
        )  # London's low so far
        rows = with_bar(
            rows, utc(2026, 10, 4, 7, 25), 121.17, 121.27, 121.16, 121.19
        )  # London taps Asia's high
        self.rows, self.entry = rows, utc(2026, 10, 4, 7, 35)

    def test_the_sessions_before_the_entry_with_their_highs_and_lows_in_berlin_time(
        self,
    ):
        s = {x["name"]: x for x in reviews_clock.sessions(self.rows, self.entry)}
        self.assertEqual(
            {
                k: s["Asia"][k]
                for k in (
                    "day",
                    "from",
                    "to",
                    "high",
                    "highAt",
                    "low",
                    "lowAt",
                    "running",
                )
            },
            {
                "day": "Sun 4 Oct",
                "from": "02:00",
                "to": "06:00",
                "high": 121.27,
                "highAt": "05:40",
                "low": 119.58,
                "lowAt": "02:00",
                "running": False,
            },
        )
        self.assertEqual(
            (
                s["London"]["high"],
                s["London"]["highAt"],
                s["London"]["low"],
                s["London"]["lowAt"],
                s["London"]["running"],
            ),
            (121.27, "09:25", 120.66, "08:26", True),
        )
        self.assertEqual(s["London"]["to"], "11:00")
        # nothing after the entry is in it
        late = with_bar(self.rows, utc(2026, 10, 4, 8, 0), 121.2, 125.0, 121.2, 121.3)
        self.assertEqual(
            {x["name"]: x for x in reviews_clock.sessions(late, self.entry)}["London"][
                "high"
            ],
            121.27,
        )

    def test_one_price_carries_every_name_it_has(self):
        chart = {
            "levels": [
                {"label": "P4HH", "price": 121.27},
                {"label": "PDH", "price": 120.07},
            ],
            "srChannels": [{"name": "S/R (15min)", "top": 121.27, "bottom": 121.0}],
            "drawings": [
                {"tool": "fib", "points": [{"price": 121.27}, {"price": 120.94}]}
            ],
        }
        names = E.level_names(chart, reviews_clock.sessions(self.rows, self.entry))
        top = next(x for x in names if x["price"] == 121.27)
        self.assertEqual(
            top["names"][:2], ["Asia high", "London high so far"]
        )  # the sessions first: the trader's words
        for n in ("previous 4H high (P4HH)", "your fib 1"):
            self.assertIn(n, top["names"])
        self.assertFalse(
            [n for n in top["names"] if "S/R" in n], "an S/R channel is no level"
        )
        self.assertIn(
            "previous day's high (PDH)",
            next(x for x in names if x["price"] == 120.07)["names"],
        )

    def test_what_a_timeframe_did_at_the_levels_a_tap_to_the_tick_is_said_as_that(self):
        names = E.level_names({}, reviews_clock.sessions(self.rows, self.entry))
        m5 = []  # 5m candles from the 1m ones
        for k in range(0, len(self.rows) - 4, 5):
            c = self.rows[k : k + 5]
            m5.append(
                [
                    c[0][0],
                    c[0][1],
                    max(x[2] for x in c),
                    min(x[3] for x in c),
                    c[-1][4],
                    5,
                ]
            )
        got = E.at_levels([r for r in m5 if r[0] < self.entry], names, n=40)
        tap = next(x for x in got if "Asia high" in x["level"])
        self.assertEqual(
            (tap["what"], tap["at"]),
            ("touched it to the tick and turned down", "09:25"),
        )
        # a wick beyond that closes back is a sweep, with how far it went
        swept = with_bar(
            self.rows, utc(2026, 10, 4, 7, 25), 121.17, 121.33, 121.16, 121.19
        )
        got = E.at_levels([r for r in swept if r[0] < self.entry], names, n=40)
        self.assertEqual(
            next(x for x in got if "Asia high" in x["level"])["what"],
            "wicked above it by 0.06 and closed back below (a sweep)",
        )


class Course(unittest.TestCase):
    def test_how_the_trade_went_the_fill_the_worst_and_best_moment_the_exit_and_after(
        self,
    ):
        # a sell at 121.105, stop 121.266, target 120.864, entry moment 09:35 Berlin
        at = utc(2026, 10, 4, 7, 35)
        rows = flat(at - 10 * MIN, at + 200 * MIN, 121.0)
        rows = with_bar(
            rows, at + MIN, 121.08, 121.11, 121.08, 121.1
        )  # the first minute through the entry price: 09:36
        rows = with_bar(
            rows, at + 27 * MIN, 121.2, 121.23, 121.19, 121.2
        )  # the worst moment, 10:02
        rows = with_bar(
            rows, at + 63 * MIN, 120.9, 120.9, 120.86, 120.87
        )  # the target, 10:38
        rows = with_bar(
            rows, at + 80 * MIN, 120.7, 120.7, 120.62, 120.7
        )  # it ran on after the exit
        trade = {
            "entryTime": at,
            "side": -1,
            "entry": 121.105,
            "stop": 121.266,
            "target": 120.864,
            "source": "mine",
        }
        names = [
            {"price": 121.0, "names": ["S/R (15min) bottom"]},
            {"price": 121.27, "names": ["Asia high"]},
        ]
        c = E.course(trade, rows, names)
        self.assertEqual(c["filled"], "09:36")
        self.assertEqual(
            (c["worst"]["at"], c["worst"]["R"], c["worst"]["fromTheStop"]),
            ("10:02", -0.78, "0.22R"),
        )
        self.assertEqual(
            (c["exit"]["what"], c["exit"]["at"], c["exit"]["afterMins"]),
            ("target", "10:38", 62),
        )
        self.assertEqual(
            c["touchedOnTheWay"][0], {"level": "S/R (15min) bottom", "at": "09:37"}
        )
        self.assertEqual(
            c["afterTheExit"]["ranOn"],
            "1.5R further in the trade's direction within the next hour",
        )
        # a rules setup is in at its entry moment
        self.assertEqual(
            E.course(dict(trade, source="rules"), rows, names)["filled"], "09:35"
        )
        # a position whose price never traded
        self.assertEqual(
            E.course(dict(trade, entry=130.0, stop=131.0, target=128.0), rows, names)[
                "filled"
            ],
            "never",
        )


class LevelsTaken(unittest.TestCase):
    """Every high and low knows whether price traded through it before the entry, by the Nexus rule."""

    def test_highs_and_lows_by_their_names(self):
        said = {
            n: E.level_side(n)
            for n in [
                "Asia low",
                "previous day's high (PDH)",
                "swing LH",
                "swing HL",
                "equal highs",
                "Liq (1H)",
                "your fib 1",
                "S/R (4H) top",
                "London high so far",
            ]
        }
        self.assertEqual(
            said,
            {
                "Asia low": "low",
                "previous day's high (PDH)": "high",
                "swing LH": "high",
                "swing HL": "low",
                "equal highs": "high",
                "Liq (1H)": None,
                "your fib 1": None,
                "S/R (4H) top": None,
                "London high so far": "high",
            },
        )


class AcrossTimeframes(unittest.TestCase):
    """The trader on the BTC buy of 30 Sep: "why liq (4h) is shown in smaller timeframes here when it was already swept,
    where candles touched it? ... i need the indicators and the system and claude to be aware of everything going on in all
    timeframes". The 4H liquidity 82832.3 was traded through on 28 Sep, two days before the entry; the system had no side and no
    time for a liquidity level, so it was never taken (the name says its side); equal highs had no time either; and a
    level taken more than 30 hours before the entry (the 1m candles read) was never taken."""

    def setUp(self):
        self.at = at = utc(2026, 10, 5, 7, 35)  # Monday 09:35 Berlin
        self.rows = flat(at - 30 * 60 * MIN, at, 121.0)

    def taken(self, chart, rows=None, market=None):
        rows = self.rows if rows is None else rows
        return {
            x["price"]: x.get("takenAt")
            for x in E.level_names(chart, [], at=self.at, rows=rows, market=market)
        }

    def test_a_liquidity_level_is_taken_by_the_first_wick_beyond_it(self):
        chart = {
            "liquidityLevels": [
                {
                    "name": "Liq (4H)",
                    "price": 120.9,
                    "since": "2026-10-04T08:00Z",
                    "side": "low",
                }
            ]
        }
        rows = with_bar(
            self.rows, self.at - 180 * MIN, 121.0, 121.0, 120.85, 121.0
        )  # 06:35: a wick under, closed back above
        self.assertEqual(self.taken(chart, rows)[120.9], self.at - 180 * MIN)
        self.assertIsNone(self.taken(chart)[120.9])  # untouched: live

    def test_a_sweep_the_entry_read_found_before_the_minutes_read_is_kept(self):
        chart = {
            "liquidityLevels": [
                {
                    "name": "Liq (4H)",
                    "price": 120.8,
                    "since": "2026-10-01T08:00Z",
                    "side": "low",
                    "sweptAt": utc(2026, 10, 2, 9),
                }
            ]
        }
        self.assertEqual(self.taken(chart)[120.8], utc(2026, 10, 2, 9))

    def test_equal_highs_count_from_when_the_map_knew_them(self):
        chart = {
            "timeframe": "5m",
            "equalHighsLows": [{"label": "EQH", "price": 121.2}],
        }
        market = {
            "5m": {
                "events": [
                    {
                        "layer": "equal",
                        "kind": "eqh",
                        "level1": 121.19,
                        "level2": 121.2,
                        "drawnAt": self.at - 11 * 60 * MIN,
                        "knownAt": self.at - 10 * 60 * MIN,
                    }
                ]
            }
        }
        rows = with_bar(self.rows, self.at - 5 * 60 * MIN, 121.0, 121.25, 121.0, 121.0)
        self.assertEqual(self.taken(chart, rows, market)[121.2], self.at - 5 * 60 * MIN)
        # a high above them before they were known takes nothing
        rows = with_bar(self.rows, self.at - 12 * 60 * MIN, 121.0, 121.25, 121.0, 121.0)
        self.assertIsNone(self.taken(chart, rows, market)[121.2])

    def test_a_level_taken_before_the_minutes_read_is_taken_by_the_hour(self):
        # a 5m swing low of Thursday, traded under on Friday at 10:00 UTC: 1H candles of the days before the minutes say it
        chart = {
            "timeframe": "5m",
            "swingPoints": [
                {"label": "HL", "price": 120.7, "time": "2026-10-01T08:00Z"}
            ],
        }
        older = [
            [t, 121.0, 121.1, 120.95, 121.0, 1]
            for t in range(utc(2026, 10, 1, 8), self.at - 30 * 60 * MIN, 60 * MIN)
        ]
        older = [
            [t, o, h, 120.6 if t == utc(2026, 10, 2, 10) else lo, c, v]
            for t, o, h, lo, c, v in older
        ]
        self.assertEqual(
            self.taken(chart, market={"older1h": older})[120.7], utc(2026, 10, 2, 10)
        )
        self.assertIsNone(self.taken(chart)[120.7])  # without them it is not known

    def test_a_take_older_than_the_minutes_read_is_put_on_its_minute_from_the_store(
        self,
    ):
        # the stress of 2026-10-16: CRV's previous week's high taken at 15:11 was said at 15:00 (the 1H candle), LINK's weekly
        # liquidity swept on Fri 5 Jun 18:11 at the week's open
        t = utc(2026, 10, 2, 10)

        def store(coin, tf, frm, to):
            if tf == "1h":
                return [
                    [x, 121.0, 121.0, 120.6 if x == t else 120.95, 121.0, 1]
                    for x in range(frm - frm % (60 * MIN), to, 60 * MIN)
                ]
            return [
                [x, 121.0, 121.0, 120.6 if x == t + 11 * MIN else 120.95, 121.0, 1]
                for x in range(frm, to, MIN)
            ]

        chart = {
            "coin": "SOL",
            "timeframe": "5m",
            "swingPoints": [
                {"label": "HL", "price": 120.7, "time": "2026-10-01T08:00Z"}
            ],
        }
        older = [
            [x, 121.0, 121.1, 120.6 if x == t else 120.95, 121.0, 1]
            for x in range(utc(2026, 10, 1, 8), self.at - 30 * 60 * MIN, 60 * MIN)
        ]
        keep, E.CANDLES = E.CANDLES, store
        try:
            self.assertEqual(
                self.taken(chart, market={"older1h": older})[120.7], t + 11 * MIN
            )
            liq = {
                "coin": "SOL",
                "liquidityLevels": [
                    {
                        "name": "Liq (W)",
                        "price": 120.7,
                        "side": "low",
                        "sweptAt": t - 10 * 60 * MIN,
                    }
                ],
            }
            self.assertEqual(self.taken(liq)[120.7], t + 11 * MIN)
        finally:
            E.CANDLES = keep

    def test_the_levels_around_the_entry_say_which_were_taken(self):
        trade = {
            "entryTime": self.at,
            "tf": "5m",
            "coin": "SOL",
            "side": 1,
            "entry": 121.0,
            "stop": 120.8,
            "target": 121.4,
            "source": "mine",
        }
        chart = {
            "liquidityLevels": [
                {
                    "name": "Liq (1H)",
                    "price": 120.9,
                    "since": "2026-10-05T05:00Z",
                    "side": "low",
                }
            ]
        }
        rows = with_bar(
            self.rows, self.at - 60 * MIN, 121.0, 121.0, 120.85, 121.0
        )  # 08:35
        rows = [r[:5] + [100] for r in rows] + [
            [self.at + k * MIN, 121.0, 121.0, 121.0, 121.0, 100] for k in range(60)
        ]
        line = [
            m["text"]
            for m in reviews_moments.moments(trade, chart, rows, {}, None)
            if m["part"] == "context" and m["text"].startswith("Below")
        ]
        self.assertTrue(
            line and "120.9 the 1H liquidity (taken at 08:35)" in line[0], line
        )

    def test_the_entry_read_gives_each_liquidity_level_its_time_side_and_sweep(self):
        import reviews_claude

        state = {
            "4h": {
                "liquidity": {
                    "above": None,
                    "below": {
                        "price": 120.9,
                        "since": utc(2026, 10, 4, 8),
                        "side": "low",
                    },
                    "swept": [
                        {
                            "price": 120.8,
                            "since": utc(2026, 10, 1, 8),
                            "side": "low",
                            "sweptAt": utc(2026, 10, 2, 9),
                        }
                    ],
                }
            }
        }
        got = reviews_claude.fresh_chart({"timeframe": "5m"}, state)["liquidityLevels"]
        self.assertEqual(
            got,
            [
                {
                    "name": "Liq (4H)",
                    "price": 120.9,
                    "closedThrough": False,
                    "since": "2026-10-04T08:00Z",
                    "side": "low",
                },
                {
                    "name": "Liq (4H)",
                    "price": 120.8,
                    "closedThrough": False,
                    "since": "2026-10-01T08:00Z",
                    "side": "low",
                    "sweptAt": utc(2026, 10, 2, 9),
                },
            ],
        )


class Surroundings(unittest.TestCase):
    def test_a_candle_still_forming_at_the_entry_is_not_read_it_holds_minutes_after_it(
        self,
    ):
        at = utc(2026, 10, 4, 7, 35)
        m1 = flat(at - 30 * 3600000, at + 3 * 3600000, 121.0)
        m1 = with_bar(
            m1, at + 20 * MIN, 121.0, 129.0, 121.0, 121.0
        )  # a spike after the entry
        h1 = [
            [t, 121.0, 129.0 if t == utc(2026, 10, 4, 7) else 121.0, 121.0, 121.0, 60]
            for t in range(at - 10 * 3600000 - 35 * MIN, at + 3600000, 3600000)
        ]
        trade = {
            "entryTime": at,
            "side": -1,
            "entry": 121.0,
            "stop": 121.3,
            "target": 120.5,
            "source": "mine",
        }
        s = E.surroundings(trade, {}, m1, {"1h": h1})
        self.assertEqual(
            s["timeframes"]["1h"]["lastCandle"]["closedAt"], "09:00"
        )  # the 09:00 to 10:00 candle is not there
        self.assertEqual(s["timeframes"]["1h"]["lastRange"]["high"], 121.0)
        self.assertEqual(s["entry"], "Sun 4 Oct 09:35")
        self.assertIn("Berlin time (UTC+2", s["clock"])
        self.assertEqual(
            s["theTradeAfterItsEntry"]["exit"]["what"], "stop"
        )  # the trade's own course does read on

    def test_the_levels_claude_is_told_are_the_nearest_on_both_sides_not_the_highest(
        self,
    ):
        # the SOL sell of 5 Oct: the list kept the 14 highest levels in reach, so a sell lost every level between its
        # entry and its target (the New York lows, the Asia low): Claude never saw them
        at = utc(2026, 10, 4, 7, 35)
        m1 = flat(at - 30 * 3600000, at + 3 * 3600000, 121.0)
        chart = {
            "levels": [
                {"label": f"L{k}", "price": round(121.05 + k * 0.01, 2)}
                for k in range(20)
            ]
            + [{"label": "LOW1", "price": 120.8}]
        }
        trade = {
            "entryTime": at,
            "side": -1,
            "entry": 121.0,
            "stop": 121.3,
            "target": 120.5,
            "source": "mine",
        }
        s = E.surroundings(trade, chart, m1, {})
        prices = [x["price"] for x in s["levels"]]
        self.assertIn(120.8, prices)  # the level on the way to the target
        self.assertLessEqual(len(prices), 14)
        self.assertEqual(
            prices, sorted(prices, reverse=True)
        )  # still highest first, as the chart reads top down

    def test_a_level_with_a_session_name_is_never_crowded_out_by_the_traders_own_lines(
        self,
    ):
        at = utc(2026, 10, 4, 7, 35)
        rows = flat(at - 40 * MIN, at, 121.1)
        rows = with_bar(
            rows, at - 30 * MIN, 121.1, 121.27, 121.1, 121.15
        )  # the tap of the Asia high, the oldest thing
        names = [
            {"price": 121.27, "names": ["Asia high", "previous 4H high (P4HH)"]}
        ] + [
            {"price": 121.1 + k * 0.001, "names": [f"your fib {k}"]}
            for k in range(1, 9)
        ]
        for k in range(1, 9):  # eight of the trader's lines touched after it
            rows = with_bar(
                rows, at - (20 - k) * MIN, 121.1, 121.1 + k * 0.001, 121.1, 121.1
            )
        got = E.at_levels(rows, names)
        self.assertIn("Asia high / previous 4H high (P4HH)", [x["level"] for x in got])


class Moments(unittest.TestCase):
    """The line of moments the page shows: the trade as a story the trader walks through on the chart."""

    def setUp(self):
        self.at = at = utc(2026, 10, 4, 7, 35)  # 09:35 Berlin
        rows = flat(at - 120 * MIN, at + 200 * MIN, 121.1)
        rows = with_bar(
            rows, at - 10 * MIN, 121.1, 121.27, 121.1, 121.15
        )  # 09:25, the tap of the level
        rows = with_bar(
            rows, at + MIN, 121.08, 121.11, 121.08, 121.1
        )  # 09:36, through the entry price
        rows = with_bar(
            rows, at + 27 * MIN, 121.2, 121.23, 121.19, 121.2
        )  # 10:02, the worst moment
        rows = with_bar(
            rows, at + 63 * MIN, 120.9, 120.9, 120.86, 120.87
        )  # 10:38, the target
        rows = with_bar(rows, at + 80 * MIN, 120.7, 120.7, 120.62, 120.7)  # it ran on
        self.rows = [r[:5] + [10] for r in rows]  # one volume: no candle stands out
        self.trade = {
            "entryTime": at,
            "tf": "1m",
            "side": -1,
            "entry": 121.105,
            "stop": 121.266,
            "target": 120.864,
            "source": "mine",
        }
        self.chart = {
            "timeframe": "5m",
            "levels": [{"label": "PDH", "price": 121.27}],
            "breaks": [
                {
                    "label": "ChoCH",
                    "price": 121.02,
                    "time": "2026-10-04T07:25Z",
                    "direction": "down",
                }
            ],
            "nexusTable": {
                "rows": [
                    {"tf": "4H", "swing": "up"},
                    {"tf": "1H", "swing": "down"},
                    {"tf": "5m", "swing": "down"},
                ]
            },
        }

    def test_the_trade_as_a_line_from_the_levels_before_it_to_the_hour_after_its_exit(
        self,
    ):
        got = reviews_moments.moments(self.trade, self.chart, self.rows, {})
        at = self.at
        line = [(m["part"], m["clock"], m["kind"], m["text"]) for m in got]
        self.assertEqual(
            line,
            [
                (
                    "context",
                    "09:35",
                    "structure",
                    "Swing: 4H up, 1H down",
                ),
                # the levels around the entry, nearest first, the stop and the target marked
                (
                    "context",
                    "09:35",
                    "level",
                    "Above the entry: 121.27 the previous day's high (your stop)",
                ),
                ("context", "09:35", "level", "Below the entry: 120.864 (your target)"),
                # London is still running: its high so far is no level yet, the previous day's high is one
                (
                    "before",
                    "09:25",
                    "level",
                    "Price touched the previous day's high to the tick and turned down",
                ),
                (
                    "before",
                    "09:25",
                    "structure",
                    "5m change of character down",
                ),  # no market map: the chart's own breaks
                ("entry", "09:35", "trade", "You sold"),
                ("entry", "09:36", "trade", "Entry filled"),
                ("during", "10:02", "trade", "Worst point: -0.8R"),
                ("exit", "10:38", "trade", "Target hit, +1.5R"),
                (
                    "after",
                    "11:38",
                    "trade",
                    "Next hour: another 1.5R your way",
                ),
            ],
        )
        # where the replay goes: the close of each candle, so the candle is on the chart
        self.assertEqual([m["t"] for m in got][3:6], [at - 9 * MIN, at - 5 * MIN, at])
        self.assertTrue(all(isinstance(m["t"], int) for m in got))

    def test_the_trades_moments_stand_in_the_order_of_the_clock(self):
        # (the stress test): "16:47 Entry filled" stood before "16:45 5m break of structure down"; only the order's own rows
        # (the order, what it sits in) come first, then every row by its minute
        at = self.at
        rows = with_bar(
            self.rows, at + MIN, 121.0, 121.0, 121.0, 121.0
        )  # 09:36: not at the entry yet (a minute jumping over a sell's price from under it fills it)
        rows = with_bar(
            rows, at + 2 * MIN, 121.11, 121.12, 121.08, 121.1
        )  # 09:37: the fill
        market = {
            "5m": {
                "events": [
                    {
                        "id": "i",
                        "layer": "internal",
                        "kind": "bos",
                        "drawnAt": at,
                        "knownAt": at + 5 * MIN,
                        "dir": -1,
                    }
                ],
                "series": [],
            }
        }
        got = [
            m
            for m in reviews_moments.moments(
                dict(self.trade, tf="5m"), self.chart, rows, {}, market
            )  # a 5m trade: the break and the fill in one candle
            if m["part"] in ("entry", "during", "exit")
        ]
        texts = [(m["clock"], m["text"]) for m in got]
        self.assertEqual(texts[0], ("09:35", "You sold"))
        k_bos = next(k for k, x in enumerate(texts) if "break of structure" in x[1])
        k_fill = texts.index(("09:37", "Entry filled"))
        self.assertLess(k_bos, k_fill, texts)  # 09:35 before 09:37

    def test_a_level_of_yesterday_reached_is_said_without_the(self):
        # the stress test: "Price reached the yesterday's New York lunch high"
        t = TopDown("test_the_facts_name_todays_levels_before_yesterdays")
        t.setUp()
        at = t.at
        trade = dict(t.trade, side=1, entry=121.0, stop=120.8, target=121.6)
        rows = with_bar(
            t.rows, at + 20 * MIN, 121.0, 121.5, 121.0, 121.4
        )  # up to yesterday's New York lunch high
        said = [
            m["text"]
            for m in reviews_moments.moments(
                trade,
                {"moment": "2026-10-05T07:35Z"},
                [r[:5] + [100] for r in rows],
                {},
            )
            if m["part"] == "during"
        ]
        self.assertIn("Price reached yesterday's New York lunch high", said)

    def test_a_position_whose_price_never_traded_and_a_stopped_one(self):
        never = reviews_moments.moments(
            dict(self.trade, entry=130.0, stop=131.0, target=128.0),
            self.chart,
            self.rows,
            {},
        )
        self.assertEqual(never[-1]["text"], "Entry never filled")
        stopped = reviews_moments.moments(
            dict(self.trade, stop=121.22), self.chart, self.rows, {}
        )
        texts = [m["text"] for m in stopped]
        self.assertEqual(texts[-1], "Stop hit, -1R")
        self.assertFalse(
            any(t.startswith("Furthest against") for t in texts)
        )  # the worst moment is the stop itself

    def test_the_traders_own_lines_and_the_break_lines_stay_out_of_the_line(self):
        chart = dict(self.chart, drawings=[], srChannels=[])
        self.assertIsNone(E._weight("your fib 0.5"))
        self.assertIsNone(E._weight("BOS up"))
        self.assertEqual(E._weight("Asia high"), 0)
        self.assertEqual(E._weight("previous day's high (PDH)"), 0)
        self.assertEqual(
            E._weight("S/R (15min) bottom"), 1
        )  # the edges are in, after the sessions
        self.assertEqual(E._weight("yesterday's New York lunch low"), 2)
        self.assertTrue(reviews_moments.moments(self.trade, chart, self.rows, {}))


class Accuracy(unittest.TestCase):
    """2026-10-06, the trader on the line of moments: "absolutely not accurate ... how is london low was made at 6? it starts
    at 8 in the first place. system should be knowing everything about the nexus and the rsi and volume". Three causes: a
    level's "made" time was any earlier candle with the same price; a level was read on candles from before it existed (the
    candle that made it "came back to it and held"); the structure times were the chart's label places, not the candle that
    broke. And the line knew nothing of EMA, RSI, volume and FVG."""

    def setUp(self):
        # Sunday 4 Oct 2026, Berlin = UTC+2: Asia 02:00 to 06:00, London from 08:00; the entry at 09:35
        self.at = at = utc(2026, 10, 4, 7, 35)
        rows = flat(utc(2026, 10, 3, 22), at + 200 * MIN, 121.0)
        rows = with_bar(
            rows, utc(2026, 10, 4, 3, 40), 121.0, 121.27, 121.0, 121.1
        )  # 05:40, the Asia high
        rows = with_bar(
            rows, utc(2026, 10, 4, 4, 0), 121.0, 121.0, 120.94, 121.0
        )  # 06:00 exactly, after Asia: the price London's low will have
        rows = with_bar(
            rows, utc(2026, 10, 4, 6, 25), 121.0, 121.0, 120.94, 120.97
        )  # 08:25, London makes its low so far
        rows = with_bar(
            rows, at - 10 * MIN, 121.0, 121.27, 121.0, 121.1
        )  # 09:25, the tap of the Asia high
        rows = with_bar(
            rows, at + 3 * MIN, 121.08, 121.11, 121.08, 121.1
        )  # the trade is in
        rows = with_bar(rows, at + 63 * MIN, 120.9, 120.9, 120.86, 120.87)  # the target
        self.rows = [r[:5] + [100] for r in rows]
        self.trade = {
            "entryTime": at,
            "tf": "5m",
            "coin": "SOL",
            "side": -1,
            "entry": 121.105,
            "stop": 121.266,
            "target": 120.864,
            "source": "mine",
        }

    def line(self, chart=None, market=None, rows=None):
        return reviews_moments.moments(
            self.trade, chart or {}, rows or self.rows, {}, market
        )

    def test_a_level_is_read_only_from_when_it_exists_and_made_when_its_session_made_it(
        self,
    ):
        got = [(m["clock"], m["text"]) for m in self.line() if m["part"] == "before"]
        self.assertIn(("05:40", "The Asia high was made"), got)
        self.assertIn(
            ("09:25", "Price touched the Asia high to the tick and turned down"), got
        )
        texts = " | ".join(t for _, t in got)
        self.assertNotIn(
            "London", texts
        )  # a session still running has no level to come back to yet
        self.assertEqual(
            [c for c, t in got if "Asia high" in t], ["05:40", "09:25"]
        )  # not the candle that made it

    def test_a_level_of_the_chart_counts_from_when_it_became_known(self):
        # a swing low the chart shows, made at 08:25: the candle that made it is no touch of it
        chart = {
            "swingPoints": [
                {"label": "HL", "price": 120.94, "time": "2026-10-04T06:25Z"}
            ],
            "levels": [{"label": "P4HH", "price": 121.27}],
        }
        names = E.level_names(
            chart,
            reviews_clock.sessions(
                [r for r in self.rows if r[0] < self.at], self.at, raw=True
            ),
        )
        since = {n: x.get("since") for x in names for n in x["names"]}
        self.assertEqual(since["swing HL"], utc(2026, 10, 4, 6, 25) + MIN)
        self.assertEqual(
            since["Asia high"], utc(2026, 10, 4, 4, 0)
        )  # the session's end; the previous 4H high has the same price
        got = [m["text"] for m in self.line(chart) if m["part"] == "before"]
        self.assertFalse([t for t in got if "swing HL" in t], got)

    def test_with_the_market_map_the_line_has_structure_at_the_candle_that_broke_and_ema_volume_fvg(
        self,
    ):
        at = self.at

        def ev(layer, kind, drawn, known, **kw):
            return dict(
                {"layer": layer, "kind": kind, "drawnAt": drawn, "knownAt": known},
                **kw,
            )

        def ser(t, step, state, rsi):
            return {
                "t": t,
                "knownAt": t + step,
                "fast": 1,
                "slow": 1,
                "state": state,
                "rsi": rsi,
            }

        m5, m15, h1 = 5 * MIN, 15 * MIN, 60 * MIN
        market = {
            "5m": {
                "events": [
                    ev(
                        "internal",
                        "bos",
                        at - 25 * MIN,
                        at - 20 * MIN,
                        dir=1,
                        level=121.09,
                    ),
                    ev("internal", "choch", at - 5 * MIN, at, dir=-1, level=121.02),
                    ev(
                        "internal",
                        "choch",
                        at + 20 * MIN,
                        at + 25 * MIN,
                        dir=1,
                        level=121.11,
                    ),  # during the trade, against it
                    ev(
                        "session",
                        "taken",
                        at + 110 * MIN,
                        at + 115 * MIN,
                        key="Asia",
                        side="high",
                        price=121.27,
                    ),
                    ev(
                        "session",
                        "taken",
                        at - 9 * 60 * MIN,
                        at - 9 * 60 * MIN + m5,
                        key="NYPM",
                        side="high",
                        price=150.0,
                    ),  # far away
                ],
                "series": [
                    ser(at - 15 * MIN, m5, 1, 72.0),
                    ser(at - 10 * MIN, m5, 1, 66.0),
                    ser(at - 5 * MIN, m5, 0, 52.4),
                ],
            },
            "15m": {
                "events": [
                    ev(
                        "internal",
                        "bos",
                        at - 35 * MIN,
                        at - 20 * MIN,
                        dir=1,
                        level=121.03,
                    ),
                    ev("swing", "bias", at - 5 * h1, at - 5 * h1 + m15, dir=1),
                ],
                "series": [ser(at - 20 * MIN, m15, 1, 60.7)],
            },
            "1h": {"events": [], "series": [ser(at - 95 * MIN, h1, 1, 68.7)]},
        }
        rows = [
            r[:5] + [900 if r[0] // m5 * m5 == at - 10 * MIN else 100]
            for r in self.rows
        ]  # the tap candle: nine times the volume
        chart = {
            "fvgs": [
                {
                    "name": "FVG (4H)",
                    "top": 121.2,
                    "bottom": 121.05,
                    "since": "2026-10-03T08:00Z",  # complete long before the entry
                }
            ],
            "srChannels": [{"name": "S/R (15min)", "top": 121.27, "bottom": 121.0}],
        }
        got = self.line(chart, market, rows)

        def by(part):
            return [
                (m["clock"], m["kind"], m["text"]) for m in got if m["part"] == part
            ]

        self.assertEqual(
            [x for x in by("context") if x[1] in ("ema", "rsi")],
            [("09:35", "ema", "EMA channel: 1H up, 15m up, 5m mixed")],
        )
        before = by("before")
        self.assertIn(
            ("09:10", "structure", "5m break of structure up"), before
        )  # the candle that broke, not a label's place
        self.assertIn(("09:30", "structure", "5m change of character down"), before)
        self.assertIn(("09:00", "structure", "15m break of structure up"), before)
        self.assertIn(("04:35", "structure", "15m swing bias turned up"), before)
        self.assertIn(("09:30", "ema", "5m EMA channel turned mixed"), before)
        self.assertFalse([x for x in before if x[1] == "rsi"], "no RSI is read")
        self.assertIn(("09:25", "volume", "Volume 9.0 times the usual"), before)
        self.assertIn(
            (
                "09:25",
                "level",
                "Price touched the Asia high to the tick and turned down",
            ),
            before,
        )
        # the replay's moments menu reads two chart events before the order: a structure break that closed on the trade's
        # own timeframe is marked, a break of another timeframe and every other moment is not
        self.assertEqual(
            [m["text"] for m in got if m.get("event") == "break"],
            ["5m break of structure up", "5m change of character down"],
        )
        self.assertFalse([m for m in got if m.get("event") == "sweep"])
        # where the replay goes for a break: the close of the candle that broke
        self.assertEqual(
            [m["t"] for m in got if m["text"] == "5m change of character down"], [at]
        )
        self.assertEqual(
            [m["clock"] for m in got if m["part"] == "before"],
            sorted(m["clock"] for m in got if m["part"] == "before"),
        )
        self.assertEqual(
            by("entry")[:2],
            [
                ("09:35", "trade", "You sold"),
                ("09:35", "fvg", "Entry inside the 4H FVG of Sat 3 Oct 10:00"),
            ],
        )
        self.assertIn(("09:55", "structure", "5m change of character up"), by("during"))
        self.assertIn(("11:25", "level", "Price took the Asia high"), by("after"))
        # the trade's stretch reads in the order of the clock: the candle that broke at 09:55 before the worst moment
        trade = [m["clock"] for m in got if m["part"] in ("entry", "during")]
        self.assertEqual(trade, sorted(trade))
        # a session of two days ago: its level is not on the trader's chart any more
        old = dict(
            market["5m"]["events"][3], key="NYLunch", sessionStart=at - 40 * 60 * MIN
        )
        market["5m"]["events"].append(old)
        self.assertFalse(
            [m for m in self.line(chart, market, rows) if "New York lunch" in m["text"]]
        )
        self.assertFalse(
            [m for m in got if "New York PM" in m["text"]]
        )  # a level far from the trade says nothing


class Fifteen(Accuracy):
    """2026-10-06, the trader on their second trade (SOL, 15m): "the what happened is really confusing and makes no sense and
    the timing is wrong". Seen on that trade: every 15m structure row stood twice (the trade's own timeframe was read again as
    "the 15m"); seven rows stood at 08:45 in no order; levels far from the trade and levels on the losing side were listed as
    "reached"; and a sweep was timed by its candle's open (09:00) though its high came eight minutes later."""

    def test_the_trades_own_timeframe_is_read_once(self):
        at = self.at
        ev = {
            "layer": "internal",
            "kind": "bos",
            "drawnAt": at - 30 * MIN,
            "knownAt": at - 15 * MIN,
            "dir": 1,
            "level": 121.0,
        }
        bias = {
            "layer": "swing",
            "kind": "bias",
            "drawnAt": at - 30 * MIN,
            "knownAt": at - 15 * MIN,
            "dir": 1,
        }
        got = reviews_moments.moments(
            dict(self.trade, tf="15m"),
            {},
            self.rows,
            {},
            {"15m": {"events": [ev, bias], "series": []}},
        )
        self.assertEqual(
            [m["text"] for m in got if m["kind"] == "structure"],
            ["15m break of structure up", "15m swing bias turned up"],
        )
        got = reviews_moments.moments(
            dict(self.trade, tf="1h"),
            {},
            self.rows,
            {},
            {"1h": {"events": [dict(ev, knownAt=at)], "series": []}},
        )
        self.assertEqual(
            [m["text"] for m in got if m["kind"] == "structure"],
            ["1H break of structure up"],
        )

    def test_a_wick_is_timed_by_its_minute_when_that_is_not_the_candles_open(self):
        rows = with_bar(
            self.rows, self.at - 10 * MIN, 121.0, 121.0, 121.0, 121.0
        )  # no tap at 09:25 ...
        rows = with_bar(
            rows, self.at - 7 * MIN, 121.0, 121.30, 121.0, 121.1
        )  # ... the 09:25 candle's high comes at 09:28, above the Asia high
        got = [
            (m["clock"], m["text"])
            for m in self.line(rows=[r[:5] + [100] for r in rows])
            if "Asia high" in m["text"]
            and "made" not in m["text"]
            and m["part"] == "before"
        ]
        self.assertEqual(
            got,
            [
                (
                    "09:25",
                    "Price wicked above the Asia high and closed back below (a sweep), the high at 09:28",
                )
            ],
        )

    def test_a_level_taken_is_said_at_the_minute_price_went_beyond_it(self):
        # the trader on the BTC buy of 30 Sep: "it says that touch happened at 08:10 ... if you check with 1min, is that
        # accurate?" The Asia low was first traded under at 08:14, inside the 5m candle of 08:10: the line said 08:10.
        at = self.at
        rows = with_bar(
            self.rows, at - 27 * MIN, 121.0, 121.30, 121.0, 121.1
        )  # 09:08, over the Asia high
        taken = {
            "layer": "session",
            "kind": "taken",
            "drawnAt": at - 30 * MIN,  # the 5m candle of 09:05
            "knownAt": at - 25 * MIN,
            "key": "Asia",
            "side": "high",
            "price": 121.27,
        }
        got = [
            (m["clock"], m["t"], m.get("event"))
            for m in self.line(
                rows=[r[:5] + [100] for r in rows],
                market={"5m": {"events": [taken], "series": []}},
            )
            if m["text"] == "Price took the Asia high"
        ]
        self.assertEqual(
            got, [("09:08", at - 26 * MIN, "sweep")]
        )  # known at that minute's close, and marked for the replay's moments menu
        # the stress of 2026-10-13 (SOL 23 Sep): Nexus ends a session's line only outside a session of its name, so the map
        # said yesterday's Asia high was taken at 06:20 though today's Asia had traded over it at 05:40. The line says when
        # price went beyond it: the first minute from the session's end (06:00 here, the Asia of 4 Oct).
        early = with_bar(rows, at - 65 * MIN, 121.0, 121.31, 121.0, 121.1)  # 08:30
        got = [
            m["clock"]
            for m in self.line(
                rows=[r[:5] + [100] for r in early],
                market={
                    "5m": {
                        "events": [dict(taken, sessionStart=utc(2026, 10, 4, 0))],
                        "series": [],
                    }
                },
            )
            if m["text"] == "Price took the Asia high"
        ]
        self.assertEqual(got, ["08:30"])
        # after the trade the same (the target at 10:38)
        rows = with_bar(self.rows, at + 93 * MIN, 121.0, 121.30, 121.0, 121.1)  # 11:08
        taken = dict(taken, drawnAt=at + 90 * MIN, knownAt=at + 95 * MIN)
        got = [
            (m["clock"], m["part"])
            for m in self.line(
                rows=[r[:5] + [100] for r in rows],
                market={"5m": {"events": [taken], "series": []}},
            )
            if m["text"] == "Price took the Asia high"
        ]
        self.assertEqual(got, [("11:08", "after")])

    def test_a_wick_below_is_timed_by_its_low_though_it_closed_back_above(self):
        # the stress of 2026-10-13 (ATOM): "Price wicked below yesterday's Asia high and closed back above (a sweep),
        # the high at 01:43": the words "closed back above" made it the candle's high
        t = self.at - 30 * MIN
        rows = [
            [
                t + k * MIN,
                121.0,
                121.2 if k == 2 else 121.05,
                120.8 if k == 9 else 120.95,
                121.0,
            ]
            for k in range(15)
        ]
        self.assertEqual(
            reviews_moments._wick_minute(
                rows,
                t,
                15 * MIN,
                "wicked below it by 0.2 and closed back above (a sweep)",
            ),
            ", the low at 09:14",
        )
        self.assertEqual(
            reviews_moments._wick_minute(
                rows,
                t,
                15 * MIN,
                "wicked above it by 0.2 and closed back below (a sweep)",
            ),
            ", the high at 09:07",
        )
        self.assertEqual(
            reviews_moments._wick_minute(
                rows, t, 15 * MIN, "touched it to the tick and turned up"
            ),
            ", the low at 09:14",
        )
        self.assertEqual(
            reviews_moments._wick_minute(
                rows, t, 15 * MIN, "touched it to the tick and turned down"
            ),
            ", the high at 09:07",
        )

    def test_only_levels_by_the_trade_are_said_and_reached_means_on_the_way_to_the_target(
        self,
    ):
        at = self.at
        rows = with_bar(
            self.rows, at + 27 * MIN, 121.2, 121.23, 121.19, 121.2
        )  # against the trade, up to a level above the entry
        chart = {
            "moment": "2026-10-05T07:35Z",
            "levels": [
                {"label": "PDL", "price": 120.88},
                {"label": "PDH", "price": 121.2},
            ],
        }
        far = {
            "layer": "session",
            "kind": "taken",
            "drawnAt": at - 30 * MIN,
            "knownAt": at - 25 * MIN,
            "key": "London",
            "side": "low",
            "price": 121.105 - 3 * 0.161,
            "sessionStart": at - 2 * 60 * MIN,
        }
        got = reviews_moments.moments(
            self.trade,
            chart,
            [r[:5] + [100] for r in rows],
            {},
            {"5m": {"events": [far], "series": []}},
        )
        said = [m["text"] for m in got]
        self.assertIn(
            "Price reached the previous day's low", said
        )  # on the way to the target
        self.assertFalse(
            [t for t in said if "reached the previous day's high" in t], said
        )  # the losing side: the worst point says it
        self.assertFalse(
            [t for t in said if "London low" in t], said
        )  # three times the risk away from the entry: not this trade's level

    def test_rows_of_one_candle_stand_in_one_order_level_structure_ema_volume(self):
        at, m5 = self.at, 5 * MIN
        market = {
            "5m": {
                "events": [
                    {
                        "layer": "internal",
                        "kind": "choch",
                        "drawnAt": at - 10 * MIN,
                        "knownAt": at - 5 * MIN,
                        "dir": -1,
                        "level": 121.0,
                    }
                ],
                "series": [
                    {
                        "t": at - 15 * MIN,
                        "knownAt": at - 10 * MIN,
                        "state": 1,
                        "rsi": 50.0,
                    },
                    {
                        "t": at - 10 * MIN,
                        "knownAt": at - 5 * MIN,
                        "state": 0,
                        "rsi": 50.0,
                    },
                ],
            }
        }
        rows = [
            r[:5] + [900 if r[0] // m5 * m5 == at - 10 * MIN else 100]
            for r in self.rows
        ]
        got = [
            m["kind"]
            for m in reviews_moments.moments(self.trade, {}, rows, {}, market)
            if m["part"] == "before" and m["clock"] == "09:25"
        ]
        self.assertEqual(got, ["level", "structure", "ema", "volume"])


class EveryTimeframe(Accuracy):
    """What must hold of the line whatever timeframe the trade was taken on (checked on both of the trader's real trades as
    1m, 5m, 15m, 1H and 4H on 2026-10-06, and here on every run)."""

    def test_no_row_twice_parts_in_order_and_nothing_on_the_wrong_side_of_the_entry(
        self,
    ):
        at = self.at
        ev = [
            {
                "layer": "internal",
                "kind": "bos",
                "drawnAt": at - 2 * 3600000,
                "knownAt": at - 3600000,
                "dir": 1,
                "level": 121.0,
            },
            {
                "layer": "swing",
                "kind": "bias",
                "drawnAt": at - 2 * 3600000,
                "knownAt": at - 3600000,
                "dir": 1,
            },
            {
                "layer": "internal",
                "kind": "choch",
                "drawnAt": at + 20 * MIN,
                "knownAt": at + 25 * MIN,
                "dir": 1,
                "level": 121.11,
            },
        ]
        ser = [
            {"t": at - 2 * 3600000, "knownAt": at - 3600000, "state": 1, "rsi": 71.0}
        ]
        market = {
            tf: {"events": ev, "series": ser} for tf in ("1m", "5m", "15m", "1h", "4h")
        }
        chart = {
            "moment": "2026-10-04T07:35Z",
            "levels": [{"label": "PDH", "price": 121.27}],
            "fvgs": [
                {
                    "name": "FVG (1H)",
                    "top": 121.2,
                    "bottom": 121.0,
                    "since": "2026-10-03T08:00Z",
                }
            ],
        }
        order = {
            "context": 0,
            "before": 1,
            "entry": 2,
            "during": 2,
            "exit": 3,
            "after": 4,
        }
        for tf in ("1m", "5m", "15m", "1h", "4h", "1d"):
            got = reviews_moments.moments(
                dict(self.trade, tf=tf), chart, self.rows, {}, market
            )
            said = [(m["part"], m["clock"], m["text"]) for m in got]
            self.assertEqual(len(said), len(set(said)), (tf, said))
            self.assertEqual(
                [order[m["part"]] for m in got],
                sorted(order[m["part"]] for m in got),
                tf,
            )
            for m in got:
                if m["part"] == "before":
                    self.assertLessEqual(m["t"], at, (tf, m))
                if m["part"] in ("during", "exit", "after"):
                    self.assertGreaterEqual(m["t"], at, (tf, m))
                self.assertNotIn("so far", m["text"])
                self.assertNotIn("None", m["text"])
            self.assertEqual(
                [m["text"] for m in got if m["part"] == "exit"],
                ["Target hit, +1.5R"],
                tf,
            )


class TopDown(unittest.TestCase):
    """2026-10-07, the trader on a SOL sell of 09:30 Berlin: "i don't understand why the system and claude are so hooked up
    about new york lunch, where there's asia session currently we swept, there's a PDH nearby, the fact that 1H internal and
    swing are bearish, the fact that the price was getting close and hit the S/R of the 15min where there's high liquidity
    above it ... top down analysis". Cause: every session's high and low ranked first, yesterday's New York sessions included,
    and S/R edges were left out; the line and Claude followed. Now today's sessions, the previous period's levels and swing
    points come first, liquidity, equal highs and lows and S/R edges next, yesterday's sessions last; a level says its other
    names; and the line starts with the structure of every timeframe and the levels above and below the entry."""

    def setUp(self):
        self.at = at = utc(2026, 10, 5, 7, 35)  # Monday 09:35 Berlin
        # Sunday evening: a New York lunch whose low (121.26) sits a tick from the Asia high; Monday: Asia 02:00 to 06:00
        rows = flat(utc(2026, 10, 4, 15), at + 200 * MIN, 121.0)
        rows = with_bar(
            rows, utc(2026, 10, 4, 16, 5), 121.5, 121.5, 121.26, 121.3
        )  # 18:05 Berlin, the NY lunch low
        rows = with_bar(
            rows, utc(2026, 10, 5, 3, 40), 121.0, 121.27, 121.0, 121.1
        )  # 05:40 Berlin, the Asia high
        rows = with_bar(
            rows, at - 10 * MIN, 121.0, 121.27, 121.0, 121.1
        )  # 09:25, the tap of the Asia high (and of the lunch low)
        rows = with_bar(rows, at + 3 * MIN, 121.08, 121.11, 121.08, 121.1)
        rows = with_bar(rows, at + 63 * MIN, 120.9, 120.9, 120.86, 120.87)
        self.rows = [r[:5] + [100] for r in rows]
        self.trade = {
            "entryTime": at,
            "tf": "5m",
            "coin": "SOL",
            "side": -1,
            "entry": 121.105,
            "stop": 121.266,
            "target": 120.864,
            "source": "mine",
        }
        self.chart = {
            "moment": "2026-10-05T07:35Z",
            "levels": [{"label": "PDH", "price": 121.266}],
            "liquidityLevels": [
                {
                    "name": "Liq (15min)",
                    "price": 121.27,
                    "since": "2026-10-03T01:00Z",
                    "closedThrough": False,
                }
            ],
            "srChannels": [{"name": "S/R (15min)", "top": 121.27, "bottom": 120.98}],
            "nexusTable": {
                "rows": [
                    {"tf": "Daily", "internal": "up", "swing": "up"},
                    {"tf": "1H", "internal": "down", "swing": "down"},
                    {"tf": "15m", "internal": "up", "swing": "up"},
                ]
            },
        }

    def line(self, chart=None, market=None, rows=None):
        return reviews_moments.moments(
            self.trade, chart or {}, rows or self.rows, {}, market
        )

    def test_todays_asia_and_the_levels_of_the_chart_come_before_yesterdays_new_york(
        self,
    ):
        got = self.line(self.chart)
        before = [m["text"] for m in got if m["part"] == "before"]
        tap = [t for t in before if t.startswith("Price touched the Asia high")]
        self.assertEqual(
            tap,
            [
                "Price touched the Asia high (also 15m liquidity) to the tick and turned down"
            ],
        )
        self.assertFalse(
            [t for t in before if "lunch" in t], before
        )  # yesterday's New York lunch: not when today's Asia is there
        # an S/R channel's edge is no level of the line
        rows = with_bar(
            self.rows, self.at - 20 * MIN, 121.0, 121.0, 120.95, 120.97
        )  # a dip under the zone's bottom and back
        rows = with_bar(rows, self.at - 15 * MIN, 120.97, 121.05, 120.96, 121.05)
        said = [
            m["text"]
            for m in self.line(self.chart, rows=[r[:5] + [100] for r in rows])
            if m["part"] == "before"
        ]
        self.assertFalse([t for t in said if "S/R" in t], said)

    def test_the_line_opens_top_down_with_every_timeframes_structure_and_the_levels_around_the_entry(
        self,
    ):
        got = [
            (m["kind"], m["text"])
            for m in self.line(self.chart)
            if m["part"] == "context"
        ]
        self.assertEqual(
            got[0],
            (
                "structure",
                "Swing: Daily up, 1H down. Internal: Daily up, 1H down, 15m up",
            ),
        )
        above = [t for k, t in got if t.startswith("Above the entry: ")]
        below = [t for k, t in got if t.startswith("Below the entry: ")]
        self.assertEqual(
            above,
            [
                # the Asia high of 05:40 (121.27) traded over the previous day's high: said as taken
                "Above the entry: 121.266 the previous day's high (taken at 05:40) (your stop), 121.27 the Asia high (also 15m liquidity)"
            ],
        )
        self.assertEqual(
            below,
            ["Below the entry: 121 the Asia low, 120.864 (your target)"],
        )

    def test_the_level_the_stop_sits_on_is_named_even_behind_three_nearer_ones_and_yesterday_has_no_the(
        self,
    ):
        # three liquidity levels between the entry and the stop, the previous day's high at the stop
        chart = dict(
            self.chart,
            liquidityLevels=[
                {
                    "name": "Liq (15min)",
                    "price": p,
                    "since": "2026-10-03T01:00Z",
                    "closedThrough": False,
                }
                for p in (121.15, 121.18, 121.21)
            ],
            srChannels=[],
        )
        above = [
            m["text"]
            for m in self.line(chart)
            if m["part"] == "context" and m["text"].startswith("Above the entry: ")
        ]
        self.assertEqual(
            above,
            [
                "Above the entry: 121.15 the 15m liquidity, 121.18 the 15m liquidity, 121.21 the 15m liquidity, "
                "121.266 the previous day's high (taken at 05:40) (your stop)"
            ],
        )
        # a trade of the New York afternoon, with nothing of today at 121.5: yesterday's lunch high is said without "the"
        trade = dict(self.trade, entryTime=self.at + 8 * 60 * MIN, stop=121.6)
        rows = (
            with_bar(  # the fixture's candles end at noon: the afternoon needs its own
                flat(utc(2026, 10, 4, 15), self.at + 9 * 60 * MIN, 121.0),
                utc(2026, 10, 4, 16, 5),
                121.5,
                121.5,
                121.26,
                121.3,
            )
        )
        rows = with_bar(
            rows, self.at + 8 * 60 * MIN - 10 * MIN, 121.0, 121.5, 121.0, 121.1
        )
        said = [
            m["text"]
            for m in reviews_moments.moments(
                trade,
                {"moment": "2026-10-05T15:35Z"},
                [r[:5] + [100] for r in rows],
                {},
            )
            if "lunch" in m["text"]
        ]
        self.assertTrue(said and all("the yesterday" not in t for t in said), said)
        self.assertTrue(
            any(
                t.startswith("Price touched yesterday's New York lunch high")
                for t in said
            ),
            said,
        )

    def test_the_facts_name_todays_levels_before_yesterdays(self):
        s = E.surroundings(self.trade, self.chart, self.rows, {})
        names = [
            x["level"]
            for f in s["timeframes"].values()
            for x in f.get("atTheLevels") or []
        ]
        self.assertTrue(names and all("lunch" not in n for n in names[:2]), names)


class Gaps(Accuracy):
    """2026-10-06, the trader: "you gotta be careful with a forming FVG and a price came back to FVG: for the 4H scenario it
    was just formed and price wouldn't make sense to say it got back to it when there's no fully formed FVG yet". The line said
    "06:10 Price came into the 4H FVG" while that gap's third candle (06:00 to 10:00) was still open at the entry, and "03:45
    Price came into the 1H FVG" a quarter of an hour before that gap was complete (04:00). Cause: the chart's snapshot gives a
    gap's first candle as its start, the line read it from there and never looked at "forming". And the chart shows only gaps
    price has not come back into, so before the entry there is no coming back to say."""

    def fvg_rows(self, zone):
        return [
            (m["part"], m["clock"], m["text"])
            for m in self.line({"fvgs": [zone]})
            if m["kind"] == "fvg"
        ]

    def test_a_gap_still_forming_is_never_come_back_to_and_is_said_as_forming(self):
        forming = {
            "name": "FVG (4H)",
            "top": 121.2,
            "bottom": 121.05,
            "since": "2026-10-03T20:00Z",
            "forming": True,
        }
        self.assertEqual(
            self.fvg_rows(forming),
            [
                (
                    "entry",
                    "09:35",
                    "Entry inside a 4H FVG of Sat 3 Oct 22:00 that is still forming",
                )
            ],
        )
        away = dict(
            forming, top=121.0, bottom=120.95
        )  # price sat in it all morning: still nothing to say, it is not there yet
        self.assertEqual(self.fvg_rows(away), [])

    def test_before_the_entry_no_gap_is_come_back_to_and_after_it_only_a_complete_one(
        self,
    ):
        # complete since 04:00 Berlin (three 1H candles from 01:00); price is inside it at 05:40 and at 09:25
        done = {
            "name": "FVG (1H)",
            "top": 121.3,
            "bottom": 121.2,
            "since": "2026-10-03T23:00Z",
            "forming": False,
        }
        self.assertEqual(self.fvg_rows(done), [])
        # a complete gap below the entry: the trade comes into it on its way to the target
        below = {
            "name": "FVG (15min)",
            "top": 120.9,
            "bottom": 120.88,
            "since": "2026-10-04T05:00Z",
            "forming": False,
        }
        self.assertEqual(
            self.fvg_rows(below),
            [("during", "10:38", "Price came into the 15m FVG of 07:00")],
        )
        # the same gap, complete only after the trade ended (its third 15m candle closes at 11:45 Berlin): nothing
        late = dict(below, since="2026-10-04T09:00Z")
        self.assertEqual(self.fvg_rows(late), [])
        # the page says when a gap became known (its third candle's close): that is used when it is there
        known = dict(below, since="2026-10-04T05:00Z", knownAt="2026-10-04T09:45Z")
        self.assertEqual(self.fvg_rows(known), [])

    def test_claude_is_not_told_what_price_did_at_a_break_line_before_the_break(self):
        chart = {
            "breaks": [
                {
                    "label": "ChoCH",
                    "price": 121.0,
                    "time": "2026-10-04T07:25Z",
                    "direction": "down",
                }
            ],
            "levels": [{"label": "PDH", "price": 121.27}],
        }
        s = E.surroundings(
            self.trade,
            chart,
            self.rows,
            {"5m": E._bars([r for r in self.rows if r[0] < self.at], 5 * MIN)},
        )
        said = [
            x["level"]
            for f in s["timeframes"].values()
            for x in f.get("atTheLevels") or []
        ]
        self.assertFalse([x for x in said if "ChoCH" in x or "BOS" in x], said)
        self.assertTrue([x for x in said if "Asia high" in x], said)


if __name__ == "__main__":
    unittest.main()


class FromTheMap(unittest.TestCase):
    """2026-10-07: the map holds every FVG and every previous 4H, day and week level with the minute it became known, but
    the Review read them from the chart's snapshot at the entry minute (the weekly ones with no time at all), because the server
    did not answer FVGs and the Review asked only the trade's timeframe, 15m and 1H."""

    def setUp(self):
        TopDown.setUp(
            self
        )  # Monday 5 Oct 2026, 09:35 Berlin; the Asia high 121.27 at 05:40, tapped at 09:25
        at = self.at

        def period(tf, start, span, high, low):
            return {
                "id": f"period|{tf}|{start}",
                "layer": "period",
                "kind": "period",
                "drawnAt": start,
                "knownAt": start + span,
                "high": high,
                "low": low,
            }

        H = 60 * MIN
        self.market = {
            "1d": {"events": [period("1d", utc(2026, 10, 4), 24 * H, 121.27, 120.5)]},
            "1w": {
                "events": [period("1w", utc(2026, 9, 28), 7 * 24 * H, 125.0, 118.0)]
            },
            "4h": {
                "events": [
                    period("4h", utc(2026, 10, 5, 0), 4 * H, 121.2, 120.9),
                    # 04:00 to 08:00 UTC is still running at 07:35 UTC: not yet a previous 4H
                    period("4h", utc(2026, 10, 5, 4), 4 * H, 121.4, 120.8),
                ]
            },
            "5m": {"events": []},
        }
        self.at = at

    def names(self, chart=None):
        boxes = reviews_clock.sessions(
            [r for r in self.rows if r[0] < self.at], self.at, raw=True
        )
        return E.level_names(
            chart if chart is not None else {},
            boxes,
            today=reviews_clock.berlin(self.at)[:-6],
            market=self.market,
            at=self.at,
        )

    def test_the_previous_4h_day_and_week_come_from_the_map_from_the_close_of_their_period(
        self,
    ):
        got = {round(x["price"], 4): x for x in self.names()}
        self.assertIn("previous day's high (PDH)", got[121.27]["names"])
        self.assertEqual(
            got[121.27]["sinceOf"]["previous day's high (PDH)"], utc(2026, 10, 5)
        )
        self.assertIn("previous 4H high (P4HH)", got[121.2]["names"])
        self.assertEqual(
            got[121.2]["sinceOf"]["previous 4H high (P4HH)"], utc(2026, 10, 5, 4)
        )
        self.assertNotIn(121.4, got)  # the 4H still running is no previous 4H
        self.assertEqual(got[125.0]["names"], ["previous week's high (PWH)"])
        self.assertEqual(
            got[125.0]["since"], utc(2026, 10, 5)
        )  # the week had no time before
        # the snapshot's own previous-period levels give way to the map's
        snap = {
            "levels": [
                {"label": "PDH", "price": 121.266},
                {"label": "PWH", "price": 124.0},
            ]
        }
        got = {round(x["price"], 4): x["names"] for x in self.names(snap)}
        self.assertNotIn(121.266, got)
        self.assertNotIn(124.0, got)
        # and with no map, the snapshot is read as before
        self.market = None
        got = {round(x["price"], 4): x["names"] for x in self.names(snap)}
        self.assertIn("previous day's high (PDH)", got[121.266])

    def test_the_line_names_the_tap_with_the_maps_previous_day(self):
        got = reviews_moments.moments(self.trade, {}, self.rows, {}, self.market)
        before = [m["text"] for m in got if m["part"] == "before"]
        self.assertIn(
            "Price touched the Asia high (also previous day's high) to the tick and turned down",
            before,
        )

    def test_fvgs_come_from_the_map_and_a_gap_filled_before_the_entry_is_not_entered(
        self,
    ):
        at = self.at

        def gap(tf, drawn, known, lo, hi, d=-1, end=None):
            z = {
                "id": f"fvg|{tf}|{drawn}|{d}",
                "layer": "fvg",
                "kind": "fvg",
                "drawnAt": drawn,
                "knownAt": known,
                "dir": d,
                "lo": lo,
                "hi": hi,
            }
            out = [z]
            if end is not None:
                out.append(dict(z, id=z["id"] + "|end", kind="fvg-end", knownAt=end))
            return out

        def entry_rows(market, chart=None):
            return [
                m["text"]
                for m in reviews_moments.moments(
                    self.trade, chart or {}, self.rows, {}, market
                )
                if m["part"] == "entry" and m["kind"] == "fvg"
            ]

        market = dict(
            self.market,
            **{"5m": {"events": gap("5m", at - 60 * MIN, at - 45 * MIN, 121.0, 121.2)}},
        )
        self.assertEqual(
            entry_rows(market), ["Entry inside the bearish 5m FVG of 08:35"]
        )
        # filled before the entry: the map knows, the snapshot's copy of it is not read
        market = dict(
            self.market,
            **{
                "5m": {
                    "events": gap(
                        "5m",
                        at - 60 * MIN,
                        at - 45 * MIN,
                        121.0,
                        121.2,
                        end=at - 20 * MIN,
                    )
                }
            },
        )
        snap = {
            "fvgs": [
                {
                    "name": "FVG (5min)",
                    "top": 121.2,
                    "bottom": 121.0,
                    "since": "2026-10-05T06:35Z",
                }
            ]
        }
        self.assertEqual(entry_rows(market, snap), [])
        # a gap that becomes known only after the entry is not one the entry sat in
        market = dict(
            self.market,
            **{
                "1h": {"events": gap("1h", at - 120 * MIN, at + 10 * MIN, 121.0, 121.3)}
            },
        )
        self.assertEqual(entry_rows(market), [])
        # ended after the entry: it was open when the trade went in
        market = dict(
            self.market,
            **{
                "15m": {
                    "events": gap(
                        "15m",
                        at - 90 * MIN,
                        at - 45 * MIN,
                        121.0,
                        121.2,
                        end=at + 30 * MIN,
                    )
                }
            },
        )
        self.assertEqual(
            entry_rows(market), ["Entry inside the bearish 15m FVG of 08:05"]
        )

    # (the trader, 2026-10-10: "FVG of the Daily and weekly are not being shown ... i need them to be aware of all the
    # indicators"): the map reader gave Claude the gaps of 1m to 4H only; a Daily or Weekly gap reached the talk only when the
    # chart happened to draw it. Now the reader covers the Daily and the Weekly, named as the chart names them.

    def test_daily_and_weekly_gaps_from_the_map_reach_the_line_and_are_said_by_name(
        self,
    ):
        at = self.at

        def gap(tf, drawn, known, lo, hi, d=-1):
            return [
                {
                    "id": f"fvg|{tf}|{drawn}|{d}",
                    "layer": "fvg",
                    "kind": "fvg",
                    "drawnAt": drawn,
                    "knownAt": known,
                    "dir": d,
                    "lo": lo,
                    "hi": hi,
                }
            ]

        market = dict(
            self.market,
            **{
                "1d": {
                    "events": gap(
                        "1d", at - 3 * 24 * 60 * MIN, at - 60 * MIN, 121.0, 121.2
                    )
                },
                "1w": {
                    "events": gap(
                        "1w",
                        at - 21 * 24 * 60 * MIN,
                        at - 7 * 24 * 60 * MIN,
                        118.0,
                        119.0,
                    )
                },
            },
        )
        gaps = E.map_gaps(market, at, self.trade["entry"])
        self.assertEqual(sorted(z["name"] for z in gaps), ["FVG (D)", "FVG (W)"])
        rows = [
            m["text"]
            for m in reviews_moments.moments(self.trade, {}, self.rows, {}, market)
            if m["part"] == "entry" and m["kind"] == "fvg"
        ]
        self.assertEqual(len(rows), 1, rows)
        self.assertTrue(
            rows[0].startswith("Entry inside the bearish Daily FVG of "), rows[0]
        )
        self.assertEqual(reviews_moments._zone("FVG (W)"), "Weekly FVG")
        self.assertEqual(reviews_moments._zone("FVG (4H)"), "4H FVG")
