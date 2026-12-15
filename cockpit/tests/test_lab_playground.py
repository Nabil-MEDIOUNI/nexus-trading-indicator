"""The lab's playground (server/lab_playground.py, research/lab/PLAYGROUND.md): the cases the page reads never carry a market,
a date or a day after the chart's, a deck day shows nothing before its answer, and its candles never name its market or
its date, nor reach past its 23:59. Run with: npm run test:server"""

import test_server as base  # first: the tests never touch the real cockpit/data

import json
import os
import shutil
import tempfile
from unittest import mock

import lab_answers
import lab_playground as LP

M = 60000
SHIFT = 5218 * 7 * 86400000
AT = (
    SHIFT + 10 * M
)  # a deck answer's moment: ten minutes after the touch, by the deck's clock
PLAYS = ["back.alert.wick.mid", "on.alert.mid.r1"]


def case(coin, date, **kw):
    c = {
        "id": f"{coin}-{date}",
        "coin": coin,
        "date": date,
        "year": int(date[:4]),
        "weekend": False,
        "side": "high",
        "tags": [],
        "start": 0,
        "touch": -3,
        "ny": 300,
        "end": 800,
        "rangePct": 2.0,
        "ref": 1,
        "facts": {"bias": "with"},
        "path": [1, 2, 3],
        "raceLine": ["on", 4],
        "raceStart": ["back", 9],
        "normal": [],
        "level": [],
        "events": {"close5": 5},
        "plays": [[1, 1.0, 3, 10, -0.2, 1.0], [2, -1.0, 3, 5, -1.0, 0.1]],
    }
    c.update(kw)
    return c


class Playground(base.ServerCase):
    def setUp(self):
        super().setUp()
        self.first = mock.patch.object(LP, "_first_candle", lambda coin: 0)
        self.first.start()
        self.was = lab_answers.ROOT
        self.dir = tempfile.mkdtemp(prefix="lab-playground-")
        lab_answers.ROOT = os.path.join(self.dir, "answers")
        os.makedirs(os.path.join(self.dir, "playground"))
        self.write(
            "london.json",
            {
                "setup": "london",
                "stamp": {
                    "made": "x",
                    "commit": "c",
                    "seed": 1,
                    "plays": PLAYS,
                    "codes": {},
                    "distance": 0.25,
                    "menu": {},
                    "orderInMinutes": 3,
                    "maxStop": 0.03,
                    "markets": ["BTC", "ETH"],
                },
                "cases": [
                    case("BTC", "2020-01-06"),
                    case("ETH", "2020-01-06"),
                    case("BTC", "2020-01-07"),
                    case("ETH", "2020-01-08"),
                    case("BTC", "2022-03-01"),
                ],
            },
        )
        self.write(
            "deck-london.json",
            {
                "setup": "london",
                "made": "x",
                "secret": "s",
                "days": [
                    {
                        "n": 1,
                        "id": "ETH-2020-01-08",
                        "coin": "ETH",
                        "date": "2020-01-08",
                        "shift": 5218 * 7 * 86400000,
                    }
                ],
            },
        )

    def tearDown(self):
        self.first.stop()
        lab_answers.ROOT = self.was
        LP._cache.clear()
        shutil.rmtree(self.dir, True)

    def write(self, name, value):
        with open(
            os.path.join(self.dir, "playground", name), "w", encoding="utf-8"
        ) as fh:
            json.dump(value, fh)

    def test_a_named_day_reads_only_earlier_dates_with_no_market_or_date(self):
        # 2020-01-07 12:00 UTC: the cases of 6 January only, of every market, and mine for BTC
        status, body = self.api.call(
            "GET", "/api/lab/playground?setup=london&coin=BTC&before=1578398400000"
        )
        self.assertEqual(status, 200, body)
        self.assertEqual(len(body["cases"]), 2)
        self.assertEqual([c["mine"] for c in body["cases"]], [True, False])
        for c in body["cases"]:
            for k in ("coin", "date", "id", "start", "year"):
                self.assertNotIn(k, c)
        # one day key for the two markets of one date: the range of luck draws whole days
        self.assertEqual(body["cases"][0]["day"], body["cases"][1]["day"])
        self.assertFalse(body["cases"][0]["recent"])

    def test_the_day_on_the_screen_is_never_read_on_any_market(self):
        # 00:30 Berlin on 8 January is still 7 January in UTC: the Berlin date decides
        status, body = self.api.call(
            "GET", "/api/lab/playground?setup=london&coin=ETH&before=1578439800000"
        )
        self.assertEqual(status, 200, body)
        self.assertEqual(
            len(body["cases"]), 3
        )  # the 6th twice and the 7th, never the 8th

    def test_a_deck_day_shows_its_cases_only_once_answered_and_never_its_date(self):
        status, body = self.api.call(
            "GET", "/api/lab/playground?setup=london&deck=pg-deck-london&n=1"
        )
        self.assertEqual(status, 403, body)
        status, body = self.api.call(
            "GET", "/api/lab/deck/reveal?sheet=pg-deck-london&n=1"
        )
        self.assertEqual(status, 403, body)
        status, body = self.api.call(
            "POST",
            "/api/lab/deck/answer",
            {
                "sheet": "pg-deck-london",
                "n": 1,
                "reading": {"bias": "with"},
                "choice": None,
                "why": "no confirmation",
                "moment": AT,
            },
        )
        self.assertEqual(status, 200, body)
        self.assertEqual(body["answers"]["d1"]["answer"], "no trade")
        status, body = self.api.call(
            "GET", "/api/lab/playground?setup=london&deck=pg-deck-london&n=1"
        )
        self.assertEqual(status, 200, body)
        # every case but the deck day's date (ETH, 8 January), later ones too. Never this market's own count: it would name it
        self.assertEqual(len(body["cases"]), 4)
        self.assertEqual(sum(c["mine"] for c in body["cases"]), 0)
        self.assertNotIn("ETH", json.dumps(body))
        self.assertNotIn("2020", json.dumps(body))
        status, body = self.api.call(
            "GET", "/api/lab/deck/reveal?sheet=pg-deck-london&n=1"
        )
        self.assertEqual(status, 200, body)
        self.assertEqual(body["plays"][0][0], 1)
        self.assertNotIn("ETH", json.dumps(body))

    def test_a_deck_answer_takes_only_the_menu_and_the_readings(self):
        for bad in (
            {"reading": {"bias": "up"}},
            {"reading": {"mood": "with"}},
            {"reading": {"h4swing": True}},
            {"moment": None},
            {
                "choice": {
                    "story": "back",
                    "entry": "guess",
                    "stop": "wick",
                    "target": "mid",
                }
            },
        ):
            status, body = self.api.call(
                "POST",
                "/api/lab/deck/answer",
                dict(
                    {"sheet": "pg-deck-london", "n": 1, "why": "", "moment": AT}, **bad
                ),
            )
            self.assertEqual(status, 400, (bad, body))
        status, body = self.api.call(
            "POST",
            "/api/lab/deck/answer",
            {
                "sheet": "pg-deck-london",
                "n": 1,
                "reading": {},
                "choice": {
                    "story": "back",
                    "entry": "alert",
                    "stop": "wick",
                    "target": "mid",
                    "note": "x" * 5000,
                },
                "why": "w",
                "moment": AT,
            },
        )
        self.assertEqual(status, 200, body)
        self.assertEqual(body["answers"]["d1"]["answer"], "trade")
        self.assertEqual(
            sorted(body["answers"]["d1"]["choice"]),
            ["entry", "stop", "story", "target"],
            "only the four keys are kept",
        )
        status, body = self.api.call(
            "POST",
            "/api/lab/deck/answer",
            {
                "sheet": "pg-deck-london",
                "n": 1,
                "reading": {},
                "choice": None,
                "why": "changed",
                "moment": AT,
            },
        )
        self.assertEqual(
            status,
            409,
            "the first answer is the record (2026-12-15: a second answer came after the result)",
        )
        status, body = self.api.call(
            "GET", "/api/lab/deck/answers?sheet=pg-deck-london"
        )
        self.assertEqual(body["answers"]["d1"]["answer"], "trade")
        status, body = self.api.call(
            "POST",
            "/api/lab/deck/answer",
            {"sheet": "pg-deck-london", "n": 9, "reading": {}, "why": "", "moment": AT},
        )
        self.assertEqual(status, 404, body)

    def test_a_deck_days_candles_are_shifted_scaled_and_end_at_its_2359(self):
        shift = 5218 * 7 * 86400000
        day_end = 1578524400000  # 2020-01-09 00:00 Berlin
        asia = 1578445200000  # 2020-01-07 20:00 New York, the Asia open of the 8th

        def fetch(coin, tf, frm, to):
            self.assertEqual(coin, "ETH")
            if tf == "1m":
                return [[asia, 50.0, 51.0, 49.0, 50.5, 7.0]]
            ms = LP.TF_MS[tf]
            return [
                [t, 50.0, 60.0, 40.0, 55.0, 9.0]
                for t in range(frm - frm % ms, to + 1, ms)
            ]

        with mock.patch.object(LP, "_fetch", fetch):
            status, body = self.api.call(
                "GET",
                f"/api/lab/deck/candles?sheet=pg-deck-london&n=1&tf=1h&from={day_end - 5 * 3600000 + shift}&to={day_end + 5 * 3600000 + shift}",
            )
        self.assertEqual(status, 200, body)
        rows = body["candles"]
        self.assertEqual(
            rows[-1][0],
            day_end - 3600000 + shift,
            "the last hour closes at 23:59, nothing after it",
        )
        self.assertEqual(
            rows[0][1:],
            [100.0, 120.0, 80.0, 110.0, 0],
            "scaled so the Asia open is 100, no volume",
        )
        status, body = self.api.call(
            "GET", "/api/lab/deck/candles?sheet=pg-deck-london&n=1&tf=1M&from=0&to=1"
        )
        self.assertEqual(body["candles"], [])

    def test_a_deck_days_prices_carry_three_decimals(self):
        # 2026-12-15: the chart's legend showed 99.23253830848341, fourteen digits of a scaled price
        shift = 5218 * 7 * 86400000
        asia = 1578445200000

        def fetch(coin, tf, frm, to):
            if tf == "1m":
                return [[asia, 3.0, 3.0, 3.0, 3.0, 1.0]]
            return [
                [t, 2.9771, 3.1234, 2.8, 3.0001, 1.0]
                for t in range(frm - frm % 3600000, to + 1, 3600000)
            ]

        with mock.patch.object(LP, "_fetch", fetch):
            status, body = self.api.call(
                "GET",
                f"/api/lab/deck/candles?sheet=pg-deck-london&n=1&tf=1h&from={asia + shift}&to={asia + 3 * 3600000 + shift}",
            )
        self.assertEqual(status, 200, body)
        self.assertEqual(body["candles"][0][1:5], [99.237, 104.113, 93.333, 100.003])

    def test_a_try_is_named_with_its_reason_first_and_counted_once(self):
        status, body = self.api.call(
            "POST",
            "/api/lab/playground/tries",
            {
                "setup": "london",
                "kind": "trade",
                "what": "back.alert.wick.mid",
                "reason": "",
            },
        )
        self.assertEqual(status, 400, body)
        for _ in range(2):
            status, body = self.api.call(
                "POST",
                "/api/lab/playground/tries",
                {
                    "setup": "london",
                    "kind": "trade",
                    "what": "back.alert.wick.mid",
                    "reason": "the wick is where the sweep failed",
                },
            )
            self.assertEqual(status, 200, body)
        self.assertEqual(len(body["named"]), 1)
        self.assertEqual(body["limit"], 20)

    def test_the_ledger_counts_the_lines_of_the_setup(self):
        status, body = self.api.call("GET", "/api/lab/playground/tries?setup=early")
        early = body["ledger"]
        status, body = self.api.call("GET", "/api/lab/playground/tries?setup=london")
        self.assertEqual(early - body["ledger"], 1, "line 13 reads Early Sweep only")
        self.assertGreaterEqual(body["ledger"], 13)

    def test_a_trade_of_the_day_before_is_left_out_as_it_plays_into_the_morning_on_screen(
        self,
    ):
        # 2026-12-15, a fresh review: a trade is held up to 24 hours after its 15:30. On 8 January the cases of the 7th keep
        # their facts and paths, never their trades
        status, body = self.api.call(
            "GET", "/api/lab/playground?setup=london&coin=BTC&before=1578484800000"
        )
        self.assertEqual(status, 200, body)
        self.assertEqual(len(body["cases"]), 3)
        self.assertEqual(["plays" in c for c in body["cases"]], [True, True, False])

    def test_a_deck_answer_is_taken_near_the_touch_only(self):
        # half an hour after the touch at most: never after he has played on and seen the day
        status, body = self.api.call(
            "POST",
            "/api/lab/deck/answer",
            {
                "sheet": "pg-deck-london",
                "n": 1,
                "reading": {},
                "choice": None,
                "why": "late",
                "moment": SHIFT + 31 * M,
            },
        )
        self.assertEqual(status, 409, body)
        status, body = self.api.call(
            "GET", "/api/lab/deck/reveal?sheet=pg-deck-london&n=1"
        )
        self.assertEqual(status, 403, body)

    def test_the_old_answer_route_never_answers_a_deck_day(self):
        status, body = self.api.call(
            "POST",
            "/api/lab/answers",
            {"sheet": "pg-deck-london", "id": "d1", "answer": "no"},
        )
        self.assertEqual(status, 400, body)
        status, body = self.api.call(
            "GET", "/api/lab/deck/reveal?sheet=pg-deck-london&n=1"
        )
        self.assertEqual(status, 403, body)

    def test_a_try_is_a_mix_of_the_menu_or_a_split_never_a_made_up_name(self):
        for what in ("anything at all", "back.alert.wick.r9"):
            status, body = self.api.call(
                "POST",
                "/api/lab/playground/tries",
                {
                    "setup": "london",
                    "kind": "trade",
                    "what": what,
                    "reason": "a reason",
                },
            )
            self.assertEqual(status, 400, body)
        status, body = self.api.call(
            "POST",
            "/api/lab/playground/tries",
            {"setup": "london", "kind": "split", "what": "bias", "reason": "a reason"},
        )
        self.assertEqual(status, 200, body)

    def test_a_deck_days_candles_reach_half_a_year_back_at_most(self):
        # 2026-12-15, a fresh review: the daily chart showed the market's whole history, its first candle and its years
        asks = []

        def fetch(coin, tf, frm, to):
            asks.append((tf, frm))
            return [[1578445200000, 3.0, 3.0, 3.0, 3.0, 1.0]] if tf == "1m" else []

        with mock.patch.object(LP, "_fetch", fetch):
            status, body = self.api.call(
                "GET",
                f"/api/lab/deck/candles?sheet=pg-deck-london&n=1&tf=1d&from={SHIFT}&to={1578445200000 + SHIFT}",
            )
        self.assertEqual(status, 200, body)
        daily = [f for tf, f in asks if tf == "1d"]
        self.assertEqual(daily, [1578445200000 - LP.DECK_HISTORY])

    def test_a_deck_answer_never_holds_an_unanswered_deck_day_in_order_or_by_its_market(
        self,
    ):
        # 2026-12-15, an adversarial test: the cases of the deck's other days were their outcomes before he played them, and
        # the builder's order (by market, then date) named the market and the date of the day answered
        self.write(
            "deck-london.json",
            {
                "setup": "london",
                "made": "x",
                "secret": "s",
                "days": [
                    {
                        "n": 1,
                        "id": "ETH-2020-01-08",
                        "coin": "ETH",
                        "date": "2020-01-08",
                        "shift": SHIFT,
                    },
                    {
                        "n": 2,
                        "id": "BTC-2020-01-07",
                        "coin": "BTC",
                        "date": "2020-01-07",
                        "shift": SHIFT,
                    },
                ],
            },
        )
        LP._cache.clear()
        self.api.call(
            "POST",
            "/api/lab/deck/answer",
            {
                "sheet": "pg-deck-london",
                "n": 1,
                "reading": {},
                "choice": None,
                "why": "w",
                "moment": AT,
            },
        )
        status, body = self.api.call(
            "GET", "/api/lab/playground?setup=london&deck=pg-deck-london&n=1"
        )
        self.assertEqual(status, 200, body)
        self.assertEqual(
            len(body["cases"]),
            3,
            "the 6th twice and 2022, never the 7th of day 2 not yet answered",
        )
        self.assertNotIn("rangePct", json.dumps(body))
        days = {
            json.dumps(
                self.api.call(
                    "GET", "/api/lab/playground?setup=london&deck=pg-deck-london&n=1"
                )[1]["cases"][0]["day"]
            )
            for _ in range(3)
        }
        self.assertGreater(len(days), 1, "a new day key for every answer")

    def test_a_moment_that_breaks_the_clock_is_a_bad_request(self):
        status, body = self.api.call(
            "GET",
            "/api/lab/playground?setup=london&coin=BTC&before=99999999999999999999",
        )
        self.assertEqual(status, 400, body)
        status, body = self.api.call(
            "GET", "/api/lab/deck/answers?sheet=pg-deck-london%0A"
        )
        self.assertEqual(status, 400, body)

    def test_a_mix_of_conditions_is_named_as_one_try(self):
        good = "mix:cell:1h.internal=w|cell:4h.swing=a|split:bias=1|tool:choch5:1"
        status, body = self.api.call(
            "POST",
            "/api/lab/playground/tries",
            {
                "setup": "london",
                "kind": "split",
                "what": good,
                "reason": "the 4H swing and the 1H turn",
            },
        )
        self.assertEqual(status, 200, body)
        self.assertEqual([t["what"] for t in body["named"]], [good])
        for bad in (
            "mix:cell:4h.swing",
            "mix:cell:4h.swing|cell:1h.internal",
            "mix:cell:4h.swing|cell:4h.swing",
            "mix:cell:2h.swing|cell:4h.swing",
            "mix:" + "|".join(["cell:4h.swing"] * 30),
        ):
            status, body = self.api.call(
                "POST",
                "/api/lab/playground/tries",
                {"setup": "london", "kind": "split", "what": bad, "reason": "a reason"},
            )
            self.assertEqual(status, 400, bad)
