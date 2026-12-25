"""The day playground (server/day_playground.py): a random readable weekday of his 7 markets, the same market's previous and
next days, the chart's address of a day (01:00 to start, back to 00:00, never past 23:59 Berlin), every day dealt logged as
seen, and his drawings of it. Every day is blind (23 Dec 2026). Run with: npm run test:server"""

import test_server as base  # first: the tests never touch the real cockpit/data

import blind_helper
import blind_days
import contextlib
import http.client
import importlib.util
import io
import json
import os
import re
import tempfile
import threading
import unittest.mock

import day_playground
import readable_days
import simulator_rounds

DAY = blind_helper.day("BTC", "2024-03-05")
T0 = readable_days.midnight("2024-03-05")
HOUR = 3600000
FULL = 288  # the 5 minute candles of a 24 hour Berlin day


class Words(unittest.TestCase):
    def test_the_words_under_the_candles_are_whole_or_refused_never_cut(self):
        # 25 Dec 2026: "Asia is ope" stood on the chart
        line = "Over price, 103.49: P4HH, stays until the next 4H candle and PDH, stays until the next day. Under price: P4HL 99.42, stays until the next 4H candle. Asia is open."  # fmt: skip
        self.assertEqual(day_playground.one_line(line), line)
        self.assertEqual(day_playground.one_line(" Over  price.\n\n Under price. "), "Over price.\nUnder price.")  # fmt: skip
        with self.assertRaises(day_playground.HttpError):
            day_playground.one_line("a" * (day_playground.LETTERS + 1))


class DayPlayground(base.ServerCase):
    def setUp(self):
        super().setUp()
        idx = simulator_rounds.INDEX()
        # BTC: three readable weekdays, a weekend day and a day with gaps. ETH: one day. A market outside his 7 is never dealt
        readable_days.write_days(
            idx,
            "BTC",
            {
                "2024-03-04": FULL,
                "2024-03-05": FULL,
                "2024-03-07": FULL,
                "2024-03-09": FULL,
                "2024-03-06": 100,
            },
        )
        readable_days.write_days(idx, "ETH", {"2024-03-05": FULL})
        readable_days.write_days(idx, "PEPE", {"2024-03-05": FULL})
        day_playground._cache["key"] = None
        with contextlib.suppress(OSError):  # each test deals from a new record
            os.remove(blind_days.path())
        blind_helper.day("BTC", "2024-03-05")
        with contextlib.suppress(OSError):  # no command of another test
            os.remove(os.path.join(day_playground._dir(), "go.json"))

    def raw(self, path):
        host, port = self.httpd.server_address[:2]
        c = http.client.HTTPConnection(host, port, timeout=10)
        try:
            c.request("GET", path)
            r = c.getresponse()
            return r.status, r.getheader("Location")
        finally:
            c.close()

    def test_only_readable_weekdays_of_his_markets(self):
        self.assertEqual(
            day_playground.pool()["BTC"], ["2024-03-04", "2024-03-05", "2024-03-07"]
        )
        self.assertEqual(day_playground.pool()["ETH"], ["2024-03-05"])
        self.assertNotIn("PEPE", day_playground.pool())

    def test_a_dealt_day_names_no_market_and_no_date_anywhere(self):
        self.market()
        status, body = self.api.call("GET", "/api/playground/day")
        self.assertEqual(status, 200, body)
        self.assertEqual(sorted(body), ["href", "id", "weekday"])
        r = blind_days.one(body["id"])
        # an id, the shown day and the minute: 1996 to 2005, on the true weekday and hour
        m = re.fullmatch(
            r"/chart/BLIND/5m\?play=1&b=([0-9a-f]{10})&d=([0-9a-z]+)&t=60",
            body["href"],
        )
        shown, true = int(m[2], 36) * 60000, readable_days.midnight(r["date"])
        self.assertEqual((m[1], shown), (r["id"], true + r["shift"]))
        self.assertEqual((shown - true) % (7 * 24 * HOUR), 0)
        self.assertIn(readable_days.date_of(shown)[:4], map(str, range(1996, 2006)))
        kept = ""
        for root, _, names in os.walk(os.path.join(base.TMP, "playground")):
            for n in names:
                with open(os.path.join(root, n), encoding="utf-8") as f:
                    kept += n + f.read()
        self.assertNotRegex(kept, r"BTC|ETH|2024-03")

    def market(self):
        """Made up candles in place of the store: a price of 50 before every day, so 50 reads 100."""
        B = blind_days.B
        was = (B.fetch, B.minutes, dict(blind_days._firsts))
        B.fetch = lambda c, tf, a, b: [[max(a, 1500000000000), 50, 51, 49, 50, 4]]
        B.minutes = lambda c, a, b: [[b, 50, 51, 49, 50, 1]]
        blind_days._firsts.clear()

        def back():
            B.fetch, B.minutes = was[:2]
            blind_days._firsts.clear()
            blind_days._firsts.update(was[2])

        self.addCleanup(back)

    def test_a_random_day_is_never_near_one_he_knows(self):
        self.market()
        # BTC's 5 March is sealed (DAY), so its other days are near it. ETH's only day is left, then nothing
        ids = set()
        while True:
            status, body = self.api.call("GET", "/api/playground/day")
            if status != 200:
                break
            ids.add(body["id"])
            self.assertEqual(blind_days.one(body["id"])["coin"], "ETH")
            self.assertLess(len(ids), 3)
        self.assertEqual((status, body["code"]), (409, "no_day"))
        self.assertEqual(self.raw("/play"), (302, "/trials"))

    def test_a_date_that_was_shown_before_is_never_dealt(self):
        self.market()
        path = os.path.join(day_playground._dir(), "days.jsonl")
        with open(path, "w", encoding="utf-8") as f:
            f.write('{"coin": "XRP", "date": "2024-03-05"}\nnot a line\n')
        self.addCleanup(os.remove, path)
        self.assertEqual(self.api.call("GET", "/api/playground/day")[0], 409)

    def test_a_market_younger_than_a_year_before_the_day_is_not_dealt(self):
        self.market()
        first = T0 - blind_days.LEFT + 30 * 24 * HOUR
        blind_days.B.fetch = lambda c, tf, a, b: [[first, 50, 51, 49, 50, 4]]
        self.assertEqual(self.api.call("GET", "/api/playground/day")[0], 409)

    def test_previous_and_next_stay_on_the_market_and_come_back_to_the_same_day(self):
        self.market()
        go = lambda how, i: self.api.call(  # noqa: E731
            "GET", f"/api/playground/day?go={how}&id={i}"
        )
        status, after = go("next", DAY)
        self.assertEqual((status, after["weekday"]), (200, "Thursday"))
        r = blind_days.one(after["id"])
        self.assertEqual((r["coin"], r["date"]), ("BTC", "2024-03-07"))
        self.assertEqual(go("prev", after["id"])[1]["id"], DAY)
        self.assertEqual(go("next", DAY)[1]["id"], after["id"])
        status, body = go("next", after["id"])
        self.assertEqual(status, 409)
        self.assertNotIn("BTC", json.dumps(body))
        self.assertEqual(go("next", "0000000000")[0], 404)

    def test_an_address_of_before_leads_to_its_blind_day_with_its_drawings(self):
        self.market()
        old = os.path.join(
            day_playground._dir(), "drawings", "BTC-2024-03-04.mine.json"
        )
        os.makedirs(os.path.dirname(old), exist_ok=True)
        t = readable_days.midnight("2024-03-04") + 9 * HOUR
        run = {"n": 1, "last": t, "o": 40, "c": 60}
        two = [{"t": t, "p": 60}, {"t": t + HOUR, "p": 40}]
        with open(old, "w", encoding="utf-8") as f:
            json.dump(
                {
                    "drawings": [
                        {"id": "rect-1", "tool": "rect", "points": two, "seen": t},
                        {"id": "s", "tool": "select", "points": two, "run": run},
                    ]
                },
                f,
            )
        self.addCleanup(os.remove, old)
        code = day_playground._base36(readable_days.midnight("2024-03-04") // 60000)
        ask = f"/chart/BTC/1h?play=1&d={code}&t=540&draw=rect-1"
        status, to = self.raw(ask)
        self.assertEqual(status, 302)
        self.assertRegex(to, r"^/chart/BLIND/1h\?play=1&b=\w+&d=\w+&t=540&draw=rect-1$")
        self.assertEqual(self.raw(ask), (302, to))  # the same day every time
        i = re.search(r"b=(\w+)", to)[1]
        s = blind_days.one(i)["shift"]
        rect, sel = day_playground.drawings(i)["mine"]
        self.assertEqual(rect["points"][0], {"t": t + s, "p": 120.0})
        self.assertEqual(rect["seen"], t + s)
        self.assertEqual(sel["run"], {"n": 1, "last": t + s, "o": 80.0, "c": 120.0})
        for bad in ("/chart/PEPE/5m?play=1&d=" + code, "/chart/BTC/5m?play=1&d=!"):
            self.assertEqual(self.raw(bad), (302, "/trials"))

    def test_the_candles_are_the_true_ones_in_disguise_and_stop_at_a_cut(self):
        week = 7 * 24 * HOUR
        blind_helper.day("ETH", "2024-03-05", "cccccccccc", shift=-week, base=50, vol=4)
        blind_helper.day("ETH", "2024-03-05", "dddddddddd", cut=T0 + 5 * 60000)
        rows = [[T0 + i * 60000, 25 + i, 30 + i, 20 + i, 26 + i, 2] for i in range(10)]

        class Store:
            local = None

            def get(self, coin, tf, a, b, **_):
                ms = blind_days.B.TF_MS[tf]
                got = {}
                for r in rows:
                    got.setdefault(r[0] // ms * ms, []).append(r)
                return {
                    "candles": [
                        [t, x[0][1], max(r[2] for r in x), min(r[3] for r in x)]
                        + [x[-1][4], sum(r[5] for r in x)]
                        for t, x in got.items()
                        if a <= t <= b
                    ],
                    "holes": [[T0, T0 + 60000]],
                }

        import market_candles

        was = market_candles.candles
        market_candles.candles = lambda: Store()
        self.addCleanup(setattr, market_candles, "candles", was)
        ask = lambda i, tf, a, b: self.api.call(  # noqa: E731
            "GET", f"/api/playground/candles?id={i}&tf={tf}&from={a}&to={b}"
        )
        status, body = ask("cccccccccc", "1m", T0 - week, T0 - week + 60000)
        self.assertEqual(status, 200)
        self.assertEqual(body["candles"][0], [T0 - week, 50, 60, 40, 52, 50])
        self.assertEqual(len(body["candles"]), 2)
        self.assertEqual(body["holes"], [[T0 - week, T0 - week + 60000]])
        # the cut: nothing at or after it, the open candle from its minutes before it
        status, body = ask("dddddddddd", "5m", T0 - HOUR, T0 + HOUR)
        self.assertEqual(body["candles"], [[T0, 25, 34, 20, 30, 10]])
        status, body = ask("dddddddddd", "15m", T0 - HOUR, T0 + HOUR)
        self.assertEqual(body["candles"], [[T0, 25, 34, 20, 30, 10]])
        # as they stood at a moment, asked by the command: the same rule
        got = blind_days.candles(
            "cccccccccc", "15m", 0, 2**42, until=T0 - week + 120000
        )
        self.assertEqual(got["candles"][0][:5], [T0 - week, 50, 62, 40, 54])
        # older than a year: nothing, and a month names itself
        old = T0 - week - 2 * blind_days.LEFT
        self.assertEqual(ask("cccccccccc", "1d", old, old + week)[1]["candles"], [])
        self.assertEqual(ask("cccccccccc", "1M", 0, 1)[0], 400)
        self.assertEqual(ask("nope", "5m", 0, 1)[0], 404)
        self.assertEqual(ask("cccccccccc", "5m", "x", 1)[0], 400)

    def test_every_day_ends_26_weeks_after_its_start_and_none_reaches_the_exam_year(
        self,
    ):
        # up to the present, the distance to the last candle was the day's date (a fresh agent, 23 Dec 2026)
        import history_split

        last = readable_days.midnight(blind_days.last_date())
        self.assertLess(
            last + blind_days.RIGHT,
            readable_days.midnight(history_split.exam_dates()[0]),
        )
        asked = []

        class Store:
            def get(self, coin, tf, a, b, **_):
                asked.append(b)
                return {
                    "candles": [[t, 1, 1, 1, 1, 1] for t in range(a, b, 1440 * 60000)]
                }

        import market_candles

        self.addCleanup(setattr, market_candles, "candles", market_candles.candles)
        market_candles.candles = lambda: Store()
        end = T0 + blind_days.RIGHT
        got = blind_days.candles(DAY, "1d", end - 5 * 24 * HOUR, end + 900 * 24 * HOUR)
        self.assertLess(max(asked), end)
        self.assertLess(got["candles"][-1][0], end)
        self.assertEqual(blind_days.candles(DAY, "1m", end, end + HOUR)["candles"], [])

    def test_a_wrong_address_of_a_day_leads_to_the_day_or_to_the_trials(self):
        right = f"/chart/BLIND/5m?play=1&b={DAY}&d=gypic&t=60"
        for ok in (right, right.replace("t=60", "t=-600"), right + "&draw=x"):
            self.assertIsNone(day_playground.right_address(*ok.split("?")), ok)
        for bad in ("t=9000000", "t=-900000", "t=x", ""):
            self.assertEqual(self.raw(right.replace("t=60", bad)), (302, right), bad)
        self.assertEqual(self.raw(right.replace("gypic", "gypid")), (302, right))
        self.assertEqual(self.raw(f"/chart/BLIND/1h?b={DAY}"), (302, right))
        for gone in ("/chart/BLIND/5m", right.replace(DAY, "0000000000")):
            self.assertEqual(self.raw(gone), (302, "/trials"), gone)
        self.assertIsNone(day_playground.right_address("/chart/BTC/5m", "at=1"))

    def test_a_broken_line_in_the_record_loses_that_day_only(self):
        with open(blind_days.path(), "a", encoding="ascii") as f:
            f.write("eJyrV\n@@@\ncut short")
        blind_helper.day("BTC", "2024-03-07", "eeeeeeeeee")
        self.assertIn("eeeeeeeeee", blind_days.rows())
        self.assertIn(DAY, blind_days.rows())

    def test_where_he_is_and_how_far_the_day_was_played(self):
        t = T0 + 9 * HOUR
        say = lambda **b: self.api.call(  # noqa: E731
            "POST", "/api/playground/where", {"id": DAY, "tf": "15m", **b}
        )
        self.assertEqual(say(moment=t + HOUR)[0], 200)
        self.assertEqual(say(moment=t)[0], 200)
        status, body = self.api.call("GET", "/api/playground/where")
        got = {k: body[k] for k in ("id", "start", "moment", "tf")}
        self.assertEqual(got, {"id": DAY, "start": T0, "moment": t, "tf": "15m"})
        self.assertGreaterEqual(body["far"], t + HOUR)
        for bad in ({"moment": "x"}, {"moment": True}, {"id": "../../x", "moment": t}):
            self.assertEqual(say(**bad)[0], 400, bad)

    def test_where_of_before_the_days_were_blind_is_not_said(self):
        path = os.path.join(day_playground._dir(), "where.json")
        with open(path, "w", encoding="utf-8") as f:
            json.dump({"coin": "BTC", "date": "2024-03-05", "moment": 1}, f)
        self.assertEqual(day_playground.where(), {})

    def test_his_drawings_stay_with_the_day_and_the_skills_are_apart(self):
        i = blind_helper.day("BTC", "2024-03-05", "abababab01")
        t = T0 + 9 * HOUR
        two = [{"t": t, "p": 1}, {"t": t + 60000, "p": 2}]
        mine = [{"id": "rect-1", "tool": "rect", "points": two}]
        send = lambda d: self.api.call(  # noqa: E731
            "POST", "/api/playground/drawings", {"id": i, "drawings": d}
        )
        self.assertEqual(send(mine)[0], 200)
        ray = {"id": "skill-1", "tool": "horzray", "points": two[:1], "at": t}
        day_playground.save_skill(i, [ray])
        status, body = self.api.call("GET", f"/api/playground/drawings?id={i}")
        self.assertEqual([d["id"] for d in body["mine"]], ["rect-1"])
        self.assertEqual([d["id"] for d in body["skill"]], ["skill-1"])
        other = blind_helper.day("BTC", "2024-03-05", "abababab02")
        status, body = self.api.call("GET", f"/api/playground/drawings?id={other}")
        self.assertEqual((body["skill"], body["mine"]), ([], []))
        for bad in (
            [{"tool": "laser", "points": [{"t": t, "p": 1}]}],
            [{"tool": "rect", "points": "x"}],
            "nope",
        ):
            self.assertEqual(send(bad)[0], 400, bad)

    def test_two_pages_on_one_day_never_write_over_each_other(self):
        i = blind_helper.day("BTC", "2024-03-07", "abababab03")
        t = readable_days.midnight("2024-03-07") + 9 * HOUR
        ray = lambda i, p: {"id": i, "tool": "horzray", "points": [{"t": t, "p": p}]}  # noqa: E731
        call = lambda body: self.api.call(  # noqa: E731
            "POST", "/api/playground/drawings", {"id": i, **body}
        )
        call({"put": [ray("a", 1)], "drop": []})  # page one
        # page two, which never saw "a"
        status, body = call({"put": [ray("b", 2)], "drop": []})
        self.assertEqual([d["id"] for d in body["drawings"]], ["a", "b"])
        # "a" moved, "b" taken away
        status, body = call({"put": [ray("a", 5)], "drop": ["b"]})
        self.assertEqual(body["drawings"], [ray("a", 5)])
        for bad in (
            {"put": [{"tool": "horzray", "points": [{"t": t, "p": 1}]}]},
            {"drop": "b"},
        ):
            self.assertEqual(call(bad)[0], 400, bad)


def tool():
    spec = importlib.util.spec_from_file_location(
        "playground_tool",
        os.path.join(os.path.dirname(__file__), "..", "tools", "playground.py"),
    )
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


class SchoolDay(base.ServerCase):
    """A day of the school: stretched, half of them upside down, calm, and Claude may look at it."""

    def test_the_disguise_keeps_a_candle_a_candle_and_turns_the_highest_wick_into_the_lowest(self):  # fmt: skip
        r = {"base": 50.0, "vol": 10, "shift": 0, "date": "2024-03-05"}
        c = [0, 50, 55, 48, 52, 20]
        plain = blind_days.show(r, c)
        self.assertEqual(plain[1:5], [100, 110, 96, 104])
        for k in (2.0, -2.0, -0.5):
            x = blind_days.show({**r, "stretch": k}, c)
            self.assertAlmostEqual(x[1], 100)
            self.assertTrue(x[3] <= min(x[1], x[4]) <= max(x[1], x[4]) <= x[2], x)
            self.assertAlmostEqual(x[2 if k > 0 else 3], 100 * 1.1**k, 3)
            self.assertAlmostEqual(x[4], 100 * 1.04**k, 3)

    def test_only_a_calm_day_is_dealt_and_its_usual_day_is_five_percent(self):
        start = readable_days.midnight("2024-06-05")
        day0 = start - start % 86400000
        rows = [[day0 + (i - 28) * 86400000, 100, 102, 100, 101, 1] for i in range(36)]
        fetch = lambda rs: lambda _c, _tf, a, b: [x for x in rs if a <= x[0] <= b]  # noqa: E731, E501  # fmt: skip
        with unittest.mock.patch.object(blind_days.B, "fetch", fetch(rows)):
            seen = {blind_days.disguise("BTC", start) for _ in range(40)}
        self.assertEqual(len(seen), 2, "some stand upside down")
        self.assertEqual(sum(seen), 0)
        self.assertAlmostEqual(1.02 ** max(seen), 1.0513, 3)
        for wild in (27, 31):  # the day before, and one it is played into
            shock = [list(x) for x in rows]
            shock[wild][2] = 112
            with unittest.mock.patch.object(blind_days.B, "fetch", fetch(shock)):
                self.assertIsNone(blind_days.disguise("BTC", start))
        with unittest.mock.patch.object(blind_days.B, "fetch", fetch(rows[:10])):
            self.assertIsNone(blind_days.disguise("BTC", start), "too few days to say")

    def test_a_calm_day_is_looked_for_among_all_and_a_near_one_stands_the_other_way_up(self):  # fmt: skip
        dates = [f"2024-03-{d:02d}" for d in range(1, 31)]
        asked = []

        def make(coin, date, how, school=False, way=None):
            asked.append((date, way))
            return {"id": "ab" * 5, "date": date, "shift": 0} if date == calm else None

        def deal(rows, school=True, played=()):
            asked.clear()
            with (
                unittest.mock.patch.object(day_playground, "MARKETS", ["BTC"]),
                unittest.mock.patch.object(
                    day_playground, "pool", lambda: {"BTC": dates}
                ),  # fmt: skip
                unittest.mock.patch.object(
                    day_playground, "_dealable", lambda _c, d: d
                ),  # fmt: skip
                unittest.mock.patch.object(day_playground, "_dates_named", set),
                unittest.mock.patch.object(
                    blind_days, "rows", lambda: dict(enumerate(rows))
                ),  # fmt: skip
                unittest.mock.patch.object(blind_days, "make", make),
            ):
                return day_playground.day("random", school=school, played=played)

        calm = "2024-03-29"  # one of thirty: twenty tries miss it one time in three
        for _ in range(12):
            deal([])
        self.assertEqual(asked[-1], (calm, None))
        seen = {"coin": "BTC", "date": "2024-03-20", "stretch": 2.0}
        deal([seen])
        self.assertEqual(asked[-1], (calm, -1), "nine days from a school day: upside down")  # fmt: skip
        no_day = day_playground.HttpError
        for rows in (
            [{**seen, "date": "2024-03-23"}],  # too near
            [seen, {**seen, "date": "2024-04-08", "stretch": -2.0}],  # seen both ways
            [{**seen, "stretch": None}],  # near a day he played himself
        ):
            with self.assertRaisesRegex(no_day, "No calm training day is left"):
                deal(rows)
        with self.assertRaises(no_day):
            deal([seen], school=False)
        self.assertTrue(all(w is None for _, w in asked), "his own days keep their distance")  # fmt: skip
        # every calm day was shown: one of another concept comes back the other way up, never to the round that had it (25 Dec 2026)
        shown = [{**seen, "id": "one", "date": calm}]
        self.assertTrue(deal(shown, played=["other"])["again"])
        self.assertEqual(asked[-1], (calm, -1))
        for rows, played in (
            (shown, ["one"]),  # this round had it
            (shown + [{**seen, "id": "two", "date": "2024-04-05"}], ["two"]),
            (shown + [{**seen, "id": "his", "stretch": None}], []),  # near his own
        ):
            with self.assertRaisesRegex(no_day, "No calm training day is left"):
                deal(rows, played=played)
        with self.assertRaises(no_day):
            deal(shown, school=False)

    def test_a_day_dealt_and_passed_over_is_kept_for_the_next_chart(self):
        row = {"coin": "BTC", "date": "2024-03-20", "stretch": 2.0}
        rows = {
            "opened": row,
            "spare": {**row, "date": "2024-06-20"},
            "near": {**row, "date": "2024-03-25"},
            "his": {**row, "date": "2024-08-20", "stretch": None},
        }
        with (
            tempfile.TemporaryDirectory() as home,
            unittest.mock.patch.object(day_playground.shared, "JOURNAL_DIR", home),
            unittest.mock.patch.object(blind_days, "rows", lambda: rows),
        ):
            path = day_playground._file("opened", "skill")
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8") as f:
                f.write("{}")
            self.assertEqual(day_playground.unopened(), ["spare", "near"])
            self.assertEqual(day_playground.unopened(["opened"]), ["spare"])

    def test_claude_may_look_at_a_school_day_and_at_no_other_blind_one(self):
        t = tool()
        for rows, may in (({"a": {"stretch": -2.0}}, True), ({"a": {}}, False), ({}, False)):  # fmt: skip
            with unittest.mock.patch.object(blind_days, "rows", return_value=rows):
                self.assertEqual(t.may_look("a"), may)


class ClaudesCommands(base.ServerCase):
    """tools/playground.py: Claude reads, moves and draws by a command, in the day's own words, never past its moment."""

    ID = "abababab10"
    NOW = T0 + 9 * HOUR

    def setUp(self):
        super().setUp()
        blind_helper.day("BTC", "2024-03-05", self.ID)
        for who in ("skill", "far"):
            with contextlib.suppress(OSError):
                os.remove(day_playground._file(self.ID, who))
        with contextlib.suppress(OSError):
            os.remove(os.path.join(day_playground._dir(), "played.jsonl"))
        day_playground.set_where({"id": self.ID, "moment": self.NOW, "tf": "5m"})
        self.t = tool()
        # a made up market: every minute the test knows. Up to 09:00 it stands at 100, then rises one a minute
        self.minutes = []
        for i in range(-2880, 2880):
            t = self.NOW + i * 60000
            p = 100 + max(0, i)
            self.minutes.append([t, p, p + 0.5, p - 0.5, p, 1])

        def candles(day_id, tf, a, b, until=None):
            ms, got = blind_days.B.TF_MS[tf], {}
            for m in self.minutes:
                if until is None or m[0] < until:
                    got.setdefault(m[0] // ms * ms, []).append(m)
            rows = [
                [t, x[0][1], max(m[2] for m in x), min(m[3] for m in x), x[-1][4], 1]
                for t, x in sorted(got.items())
                if a <= t <= b
            ]
            return {"candles": rows, "forming": None, "holes": []}

        for name, f in (("candles", candles), ("tick", lambda _: 0.01)):
            self.addCleanup(setattr, blind_days, name, getattr(blind_days, name))
            setattr(blind_days, name, f)

    def said(self, *args):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.t.main(list(args))
        return out.getvalue()

    def skill(self):
        return day_playground.drawings(self.ID)["skill"]

    def test_a_reading_is_drawn_by_purpose_and_a_messy_one_never_reaches_the_chart(self):  # fmt: skip
        show = lambda tf="15m", **k: self.said("show", json.dumps(k), "--tf", tf)  # noqa: E731
        layers = lambda: sorted((d["layer"], d["style"].get("text", "")) for d in self.skill())  # noqa: E731, E501  # fmt: skip
        with self.assertRaises(
            SystemExit
        ):  # an ordinary blind day is not for Claude's eyes
            show(places=[])
        look = unittest.mock.patch.object(self.t, "may_look", return_value=True)
        look.start()
        self.addCleanup(look.stop)
        bars = [[0, 100, 110, 90, 100, 1]]
        rows = unittest.mock.patch.object(self.t.blind_days, "candles", return_value={"candles": bars})  # fmt: skip
        rows.start()
        self.addCleanup(rows.stop)
        self.said("line", "101", "an old one")
        places = [
            ["supply", "4h", "02:00", 108, 106],
            ["demand", "1h", "03:00", 95, 93],
        ]
        show(places=places)
        both = [("places", "1H demand"), ("places", "4H supply")]
        self.assertEqual(layers(), both, "what no layer owns is gone")
        vis = {d["style"]["text"]: d["vis"] for d in self.skill()}
        self.assertEqual(vis["1H demand"], {"1w": False, "1d": False, "4h": False})
        ways = [["A", "up first", [10, 106]], ["B", "down first", [10, 95], [30, 100]]]
        show(ways=ways)
        self.assertEqual(layers(), [*both, ("ways", "A. up first"), ("ways", "B. down first")])  # fmt: skip
        way = next(d for d in self.skill() if d["layer"] == "ways")
        self.assertNotIn("15m", way["vis"])
        self.assertIs(way["vis"]["5m"], False)
        # "you delete elements fast especially the A/B like you can keep them until confirmation no?" (24 Dec 2026)
        open_ways = [("ways", "A. up first"), ("ways", "B. down first")]
        ids = [d["id"] for d in self.skill() if d["layer"] == "ways"]
        show(places=places)
        self.assertEqual(layers(), [*both, *open_ways], "new places take no way")
        show(entry=[101, 100, "gap, half"])
        self.assertEqual(layers(), [("entry", "gap, half"), *both, *open_ways])
        self.assertEqual([d["id"] for d in self.skill() if d["layer"] == "ways"], ids)
        show(trade=["long", 100, 98, 105])
        self.assertEqual(layers(), [*both, ("trade", ""), open_ways[0]], "the way price took stays")  # fmt: skip
        before = self.skill()
        for bad, why in (
            ({"places": [*places, ["demand", "4h", "02:00", 94, 92]]}, "lie on each other"),
            ({"places": [["supply", "1h", "02:00", 104, 103], ["supply", "1h", "02:00", 103, 102.5]]}, "names of"),
            ({"places": [["supply", "1h", "02:00", 104, 103.95]]}, "is a line"),
            ({"places": [["supply", "1h", "02:00", 109 - 2 * i, 108 - 2 * i] for i in range(4)]}, "3 at the most"),
            ({"entry": [101, 100, "a name that goes on and on and on"]}, "too long"),
            ({"ways": [*ways, ways[0]]}, "Two ways"),
            ({"ways": [["A", "up", [60, 106]]]}, "candles ahead"),
            ({"mess": []}, "The layers"),
            ({"places": [["supply", "4h"]]}, "does not read"),
        ):  # fmt: skip
            with self.assertRaisesRegex(SystemExit, why, msg=bad):
                show(**bad)
        self.assertEqual(self.skill(), before, "a refused picture changes nothing")
        show(places=[])
        self.assertEqual(layers(), [("trade", ""), open_ways[0]])

    def test_a_way_stays_in_the_view_and_moves_as_price_does(self):
        clean = self.t.clean
        bars = [[i * 10, 100 + i % 2, 102 + i % 2, 99, 101, 1] for i in range(50)]
        way = lambda *p: {"tool": "path", "layer": "ways", "style": {"text": "A"}, "vis": {}, "points": [{"t": 500 + t * 10, "p": x} for t, x in p]}  # noqa: E731, E501  # fmt: skip
        said = lambda d, view=(90, 110): " ".join(clean.faults([d], {"15m": view}, {"15m": (bars, 10)}))  # noqa: E731, E501  # fmt: skip
        self.assertEqual(said(way((0, 100), (5, 103), (9, 101))), "")
        self.assertIn("a leg of 5 candles goes 1.5 times as far", said(way((0, 100), (5, 106))))  # fmt: skip
        self.assertIn("runs out of the 15m view", said(way((0, 100), (5, 103)), (99, 101)))  # fmt: skip

    def test_a_day_dealt_before_opens_again_by_its_id(self):
        other = "cdcdcdcd20"
        blind_helper.day("BTC", "2024-03-07", other)
        day_playground.send_to(other, self.NOW, "1d")
        self.assertIn(f"Day {self.ID}", self.said("deal", "again", self.ID))
        self.assertIn(self.ID, self.said("where"))
        with self.assertRaises((SystemExit, day_playground.HttpError)):
            self.said("deal", "again", "0000000000")

    def test_the_script_reads_a_school_day_and_nothing_after_his_moment(self):
        with self.assertRaises(SystemExit):
            self.said("script")  # an ordinary blind day stays shut
        asked = []
        turn = {"t": self.NOW, "dir": 1, "kind": "skip", "why": "hours", "line": 1.0, "low": 1.0, "higherLow": 1.0, "place": None, "taken": [], "bias": {}, "order": None}  # fmt: skip

        def his_way(ask, script="read-chart.js"):
            asked.append(ask)
            return json.dumps([turn])

        T = self.t
        w = T.here()
        with (
            unittest.mock.patch.object(T, "ask_node", his_way),
            unittest.mock.patch.object(T, "may_look", lambda _: True),
        ):
            self.assertIn('"why": "hours"', self.said("script", "--to", "d+3 22:00"))
        for tf, ms in (("15m", 15), ("1h", 60), ("4h", 240)):
            ends = [c[0] + ms * 60000 for c in asked[0]["bars"][tf]]
            self.assertTrue(ends and max(ends) <= max(w["moment"], w.get("far", 0)))

    def test_the_script_stops_where_a_trade_ended_until_he_says_go_on(self):
        T, q = self.t, 15 * 60000
        eight = T.moment("d+0 08:00", T.here()["start"], None)
        turn = lambda k: {"t": eight + k * q, "tf": "15m", "dir": 1, "place": None, "order": {"entry": 1, "stop": 0, "target": 2}}  # noqa: E731  # fmt: skip
        turns, played, maps = [turn(1), turn(6)], [], []

        def play(_):
            w = T.here()
            played.append(w["moment"])
            T.P.send_to(w["id"], w["moment"] + 2 * q, "15m")

        def on(w, t):
            T.P.send_to(w["id"], t, "15m")
            return T.here()

        fakes = {
            "his_turns": lambda *_: turns,
            "play_on": on,
            "cmd_play": play,
            "script_map": lambda w, *_: maps.append(w["moment"]),
        }
        for name in ("draw_turn", "draw_order", "tell", "shown", "wipe", "on_tf"):
            fakes[name] = lambda *_: None
        for name in ("turn_words", "order_words"):
            fakes[name] = lambda *_: ""
        with unittest.mock.patch.multiple(T, **fakes):
            self.said("script", "--show")
            self.assertEqual(played, [eight + q])
            self.assertEqual(T.here()["moment"], eight + 3 * q)
            self.assertEqual(maps, [eight])  # nothing is redrawn over the trade
            self.said("script", "--show", "--on")
            self.assertEqual(played, [eight + q, eight + 6 * q])
            self.assertEqual(maps, [eight, eight + 3 * q])

    def test_liquidity_is_drawn_step_by_step_and_reads_nothing_after_the_moment(self):
        T, q, asked = self.t, 15 * 60000, []
        self.said("go", "d+0 12:00", "--tf", "15m")
        w = T.here()
        now = w["moment"]
        with self.assertRaises(SystemExit):
            self.said("liquidity")  # an ordinary blind day stays shut
        story = {
            "t": now, "tf": "15m", "dir": -1, "from": now - 40 * q, "point": {"t": now - 5 * q, "p": 110.0},
            "choch": {"t": now - q, "level": 105.0, "from": now - 7 * q}, "gap": {"lo": 103.0, "hi": 104.0, "t": now - 3 * q, "knownAt": now}, "missing": [], "why": None,
            "taken": [{"name": "a 15m swing high", "p": 108.0, "at": now - 20 * q, "takenAt": now - 6 * q}, {"name": "yesterday's high", "p": 109.0, "at": now - 60 * q, "takenAt": now - 6 * q}, {"name": "the London high", "p": 109.0, "at": now - 50 * q, "takenAt": now - 6 * q}],
            "facts": {"place": None, "killzone": "NYAM", "ema": 1, "swing": -1, "15m": 1, "1h": -1, "4h": 0, "1d": 1, "leg": 3.0},
            "order": {"entry": 103.0, "stop": 110.2, "target": 90.0, "r": 1.8, "at": "gap", "with": ["line"]},
            "v": {"word": "slow back", "from": now - 9 * q, "to": now - 2 * q, "level": 105.0},
        }  # fmt: skip

        def node(ask, script="read-chart.js"):
            asked.append(ask)
            return json.dumps([story])

        with (
            unittest.mock.patch.object(T, "ask_node", node),
            unittest.mock.patch.object(T, "may_look", lambda _: True),
        ):
            said = self.said("liquidity")
            self.assertIn("For it: 15m EMAs, daily, New York AM session. Against: 15m swing, 1H.", said)  # fmt: skip
            for tf, ms in (("5m", 5), ("15m", 15), ("1h", 60), ("4h", 240)):
                self.assertTrue(max(c[0] + ms * 60000 for c in asked[0]["bars"][tf]) <= now)  # fmt: skip
            drawn = T.on_day(T.here())
            words = [d["style"].get("text") for d in drawn]
            self.assertIn("15m FVG", words)
            self.assertEqual([w for w in words if w and "taken" in w], ["Yesterday's high, taken"])  # fmt: skip
            self.assertEqual([d["points"][0]["p"] for d in drawn if d["tool"] == "short"], [103.0])  # fmt: skip
            v = [d["points"] for d in drawn if len(d["points"]) == 3 and d["points"][1]["p"] == 110.0]  # fmt: skip
            self.assertEqual([(p[0]["p"], p[2]["p"]) for p in v], [(105.0, 105.0)])  # a V with two arms of one height, never a checkmark  # fmt: skip
            # told again it takes its own drawings along, never two of one
            self.said("liquidity")
            self.assertEqual(len(T.on_day(T.here())), len(drawn))
            # not ready: what is missing is said, and no order is drawn
            story["used"] = {"tf": "4h", "lo": 95.0, "hi": 99.0, "t": now - 90 * q}
            self.assertIn(
                "the 4H demand at 99.00 twice in the day before, so the target is the next zone",
                self.said("liquidity"),
            )
            story.update(gap=None, order={**story["order"], "at": "line", "with": []})
            self.said(
                "liquidity"
            )  # no gap: the order waits at the line, and no FVG is drawn
            self.assertNotIn("15m FVG", [d["style"].get("text") for d in T.on_day(T.here())])  # fmt: skip
            # A and B stay beside the sweep, and with no level and no zone swept there is no V and no order
            way = T.made("path", [{"t": now, "p": 104.0}, {"t": now + 9 * q, "p": 120.0}], now, "A. up", mark=False, seen=now)  # fmt: skip
            T.add(T.here(), {**way, "way": True})
            story.update(missing=["taken"], order=None)
            self.assertIn(
                "No V: no level and no zone was swept", self.said("liquidity")
            )
            left = T.on_day(T.here())
            self.assertTrue([d for d in left if d.get("way")])
            self.assertFalse([d for d in left if len(d["points"]) == 3 and d["points"][1]["p"] == 110.0])  # fmt: skip
            story.update(missing=["back"])
            self.assertIn(
                "Not ready: price has not closed back", self.said("liquidity")
            )
            self.assertFalse([d for d in T.on_day(T.here()) if d["tool"] == "short"])

    def test_the_day_by_code_takes_the_first_strong_story_and_stops_at_its_end(self):
        T, q = self.t, 15 * 60000
        self.said("go", "d+0 08:00", "--tf", "15m")
        eight = T.here()["moment"]
        price = T.blind_days.candles(T.here()["id"], "15m", eight - q, eight - 1, until=eight)["candles"][-1][4]  # fmt: skip

        def story(t, good, entry):
            return {
                "t": t, "tf": "15m", "dir": -1, "from": t - 40 * q, "point": {"t": t - 5 * q, "p": entry * 1.01}, "good": good, "missing": [], "why": None,
                "choch": {"t": t - q, "level": entry, "from": t - 7 * q}, "gap": {"lo": entry, "hi": entry * 1.001, "t": t - 3 * q, "knownAt": t}, "taken": [],
                "facts": {"place": None, "killzone": None, "ema": 0, "swing": 0, "15m": 0, "1h": 0, "4h": 0, "1d": 0, "leg": 3.0},
                "order": {"entry": entry, "stop": entry * 1.02, "target": entry * 0.9, "r": 5.0, "at": "gap", "with": []},
                "v": {"word": "V", "from": t - 8 * q, "to": t - 2 * q, "level": entry},
            }  # fmt: skip

        weak, strong = story(eight + 4 * q, ["level"], price * 1.001), story(eight + 8 * q, ["level", "place", "bias"], price * 1.001)  # fmt: skip
        late = {**strong, "t": strong["t"] + 2 * q, "moved": True}
        never = {**story(eight + 6 * q, [], price), "missing": ["back"], "order": None}
        real, played = T.ask_node, []

        def node(ask, script="read-chart.js"):
            if "liquidity" not in script:
                return real(ask, script)
            return json.dumps([weak, never, strong, late] if len(ask["tfs"]) == 2 else [late if ask["bars"]["15m"][-1][0] + q >= late["t"] else strong])  # fmt: skip

        with (
            unittest.mock.patch.object(T, "ask_node", node),
            unittest.mock.patch.object(T, "may_look", lambda _: True),
            unittest.mock.patch.object(
                T, "cmd_play", lambda a: played.append(T.here()["moment"])
            ),  # fmt: skip
        ):
            said = self.said("day", "--walk", "0")
            self.assertIn("no trade: a big level behind it, we wait for more", said)
            self.assertEqual(said.count("a warning, not yet an entry"), 3)  # one that never came good is told as every other  # fmt: skip
            self.assertIn("15m short with a big level, a zone, the 4H with it.", said)
            self.assertIn("an FVG was left, the order moves to it", said)
            self.assertIn("On his word: day --on", said)
            self.assertEqual(played, [late["t"]])
            self.assertEqual(len([d for d in T.on_day(T.here()) if d["tool"] == "short"]), 1)  # fmt: skip
            # on his word it goes on: the trade before is gone from the chart, and none before the moment comes again
            self.assertIn("His chart: 15m", self.said("day", "--on", "--to", "d+0 10:15"))  # fmt: skip

    def test_a_jump_opens_wide_and_a_step_keeps_his_zoom(self):
        asked = []
        send = self.t.P.send_to
        with unittest.mock.patch.object(self.t.P, "send_to", side_effect=lambda i, m, tf, fit=None, *r: asked.append(fit) or send(i, m, tf, fit)):  # fmt: skip
            self.said("go", "10:00", "--tf", "15m")
            self.said("go", "+1")
            self.said("go", "11:00")
            self.said("go", "d+0 08:00")
        self.assertTrue(asked[0] and asked[3])
        self.assertEqual(asked[1:3], [None, None])

    def test_a_page_still_on_the_day_before_never_takes_the_new_one_back(self):
        other = "cdcdcdcd20"
        blind_helper.day("BTC", "2024-03-07", other)
        day_playground.send_to(self.ID, self.NOW, "1d")
        old = {"id": other, "moment": self.NOW + 2 * 86400000, "tf": "5m"}
        day_playground.set_where(old, page=True)
        day_playground.set_where({"id": self.ID, "moment": self.NOW - HOUR, "tf": "5m"}, page=True)  # fmt: skip
        self.assertEqual(day_playground.where()["id"], self.ID)
        self.assertEqual(day_playground.where()["moment"], self.NOW)
        go = os.path.join(day_playground._dir(), "go.json")
        long_ago = {**day_playground._read(go, {}), "at": 1}
        day_playground._write(go, long_ago)
        day_playground.set_where(old, page=True)  # he went there himself
        self.assertEqual(day_playground.where()["id"], other)

    def test_a_time_reads_back_as_it_was_said(self):
        for ms in (0, 13 * HOUR, -HOUR, -14 * 24 * HOUR, 5 * 24 * HOUR):
            words = self.t.clock(T0 + ms, T0)
            self.assertRegex(words, r"^d[+-]\d+ [A-Z][a-z]{2} \d\d:\d\d$")
            self.assertEqual(self.t.moment(words, T0, self.NOW), T0 + ms)
        m = lambda v: self.t.moment(v, T0, self.NOW) - T0  # noqa: E731
        self.assertEqual(m("08:30"), 8.5 * HOUR)
        self.assertEqual(m("Tue 08:30"), 8.5 * HOUR)
        self.assertEqual(m("Tue 10:00"), 10 * HOUR - 7 * 24 * HOUR)  # after the moment
        self.assertEqual(m("Mon 21:00"), -3 * HOUR)
        self.assertEqual(m("d-1 21:00"), -3 * HOUR)
        for bad in ("d-1 Fri 21:00", "25:00", "2024-03-05 09:00", "soon", None, True):
            with self.assertRaises(SystemExit, msg=bad):
                self.t.moment(bad, T0, self.NOW)

    def test_the_light_keeps_what_is_pointed_at_and_goes_out(self):
        """The flashlight, 24 Dec 2026: one step, its words, and what the page said stood there."""
        P = day_playground
        no_page = unittest.mock.patch.object(self.t.P, "watched", lambda: False)
        no_page.start()
        self.addCleanup(no_page.stop)
        self.said("light", "level PDH", "candle 08:00 part=lower_wick", "table tf=4H col=Swing", "--say", "Here  it is.")  # fmt: skip
        step = P.drawings(self.ID)["light"]
        self.assertEqual(step["say"], "Here it is.")
        self.assertEqual(step["on"][0], {"on": "level", "name": "PDH"})
        eight = self.t.moment("d+0 08:00", self.t.here()["start"], None)
        self.assertEqual(step["on"][1], {"on": "candle", "t": eight, "part": "lower wick"})  # fmt: skip
        self.assertEqual(step["on"][2], {"on": "table", "tf": "4H", "col": "Swing"})
        self.said("light")
        self.assertEqual(P.drawings(self.ID)["light"]["on"], [])

    def test_no_light_after_the_moment_nor_on_a_thing_without_a_name(self):
        for thing in ("candle 23:00", "moon", "candle 08:00 to=23:00"):
            with self.subTest(thing), self.assertRaises(SystemExit):
                self.said("light", thing)

    def test_words_never_stand_for_a_thing_the_chart_did_not_show(self):
        T = self.t
        w = T.here()
        for answer in ([{"on": "level", "missing": "The chart shows no level PWH."}], [], None):  # fmt: skip
            with self.subTest(answer), unittest.mock.patch.multiple(T.P, watched=lambda: True, lit=lambda _id, _light, a=answer: a), unittest.mock.patch.object(T, "shown"), self.assertRaises(SystemExit):  # fmt: skip
                T.light(
                    w, [{"on": "level", "name": "PWH"}], "Last week's high.", read=False
                )

    def test_an_older_answer_never_counts_for_a_newer_light(self):
        # 24 Dec 2026: "lights out" was asked, the answer to the light before it was read, and the play broke off
        P = day_playground
        P.seen_page(self.ID, 5, [{"on": "level", "price": 1.5}], 5)
        self.assertIsNone(P.lit(self.ID, 9, limit=0.1))
        later = threading.Timer(0.2, P.seen_page, (self.ID, 9, [], 9))
        later.start()
        self.assertEqual(P.lit(self.ID, 9), [])
        later.join()

    def test_the_desk_keeps_a_short_list_of_what_was_lit_and_only_of_this_day(self):
        P = day_playground
        P.seen_page(self.ID, 5, [{"on": "level", "price": 1.5}])
        self.assertEqual(P.lit(self.ID), [{"on": "level", "price": 1.5}])
        P.seen_page(
            self.ID, 6
        )  # the next sign of the page says nothing of a light: the last one stays
        self.assertEqual(P.lit(self.ID), [{"on": "level", "price": 1.5}])
        self.assertIsNone(P.lit("bbbbbbbb10"))
        for on in ("x", [{}] * 7, ["level"]):
            with self.subTest(on), self.assertRaises(P.HttpError):
                P.light(self.ID, on)

    def test_he_is_told_where_and_a_day_seen_further_says_so(self):
        out = self.said("where")
        self.assertIn(f"Day {self.ID}, 5m, at d+0 Tue 09:00 Berlin", out)
        self.assertNotIn("NOT BLIND", out)
        self.said("go", "11:00")
        out = self.said("go", "09:00")
        self.assertIn("NOT BLIND: this day was already seen up to d+0 Tue 11:00", out)
        self.assertIn("NOT BLIND", self.said("pos", "long", "100", "99", "102"))
        self.assertFalse(self.skill()[-1]["blind"])

    def test_a_stretch_asked_is_kept_until_the_page_has_shown_it(self):
        # 24 Dec 2026: a dark screen held the page up, the next step came first, and a blind daily opened over 200 candles instead of 40
        P, fit = day_playground, lambda: day_playground.drawings(self.ID)["go"].get("fit")  # fmt: skip
        P.seen_page(self.ID, shown=1)
        P.send_to(self.ID, self.NOW, "1d", 40 * 24 * HOUR)
        P.send_to(self.ID, self.NOW + 24 * HOUR, "1d")
        P.send_to(self.ID, self.NOW + 48 * HOUR, "1d")
        self.assertEqual(fit(), 40 * 24 * HOUR)
        P.seen_page(self.ID, shown=P.drawings(self.ID)["go"]["at"])
        P.send_to(self.ID, self.NOW + 72 * HOUR, "1d")
        self.assertIsNone(fit(), "shown: from now on the zoom is the page's own")
        P.send_to(self.ID, self.NOW, "1d", 40 * 24 * HOUR)
        P.send_to(self.ID, self.NOW, "1h")
        self.assertIsNone(fit(), "another timeframe: the stretch was not asked for it")

    def test_the_chart_moves_by_time_by_candles_and_by_timeframe(self):
        go = lambda *a: (self.said("go", *a), day_playground.where())[1]  # noqa: E731
        self.assertEqual(go("+3")["moment"], self.NOW + 15 * 60000)
        self.assertEqual(go("-3")["moment"], self.NOW)
        self.assertEqual(go("--tf", "1h")["tf"], "1h")
        self.assertEqual(go("09:20")["moment"], self.NOW + 20 * 60000)
        self.assertEqual(go("+1")["moment"], self.NOW + HOUR)  # on a candle's close
        go("d+0 09:20")
        self.assertEqual(go("-1")["moment"], self.NOW)
        got = day_playground.drawings(self.ID)["go"]
        self.assertEqual((got["id"], got["moment"]), (self.ID, self.NOW))
        self.said("go", "--show", "50")
        fit = lambda: day_playground.drawings(self.ID)["go"].get("fit")  # noqa: E731
        self.assertEqual(fit(), 50 * HOUR)
        # "why you always have to zoom in like that?": a new timeframe opens wide, a step leaves his own zoom alone
        for tf, step in (("4h", 4 * HOUR), ("1d", 24 * HOUR), ("15m", HOUR / 4), ("1h", HOUR)):  # fmt: skip
            self.said("go", "--tf", tf)
            self.assertEqual(fit(), 190 * step, tf)
        self.said("go", "+0")
        self.assertIsNone(fit())
        for bad in (("d+9 09:00",), ("--tf", "7m"), ("--show", "0"), ("x",)):
            with self.assertRaises(SystemExit, msg=bad):
                self.said("go", *bad)
        self.assertEqual(day_playground.where()["moment"], self.NOW)

    def test_each_candle_is_printed_with_the_average_candle_of_its_close(self):
        """Round 8: two readers took the plain mean and the script Wilder's, so one turn was big enough for one of them only."""
        self.school()
        lines = self.said("candles", "1d", "3").splitlines()
        self.assertTrue(lines[-1].endswith("open"), "today is not closed at 09:00")
        rows, average = self.t.bars_at(self.t.here(), "1d", 253), None
        for i, c in enumerate(rows[:-1]):
            true = c[2] - c[3]
            if i:
                last = rows[i - 1][4]
                true = max(true, abs(c[2] - last), abs(c[3] - last))
            average = true if average is None else (average * 13 + true) / 14
        self.assertAlmostEqual(float(lines[-2].split()[-1]), average, places=2)

    def test_a_picture_drawn_for_a_timeframe_opens_it(self):
        self.school()
        self.said("go", "--tf", "4h")
        place = {"places": [["supply", "1h", "08:00", 150, 140]]}
        self.said("show", json.dumps(place))
        self.assertEqual(self.t.here()["tf"], "4h")
        self.said("show", json.dumps(place), "--tf", "1h")
        self.assertEqual(self.t.here()["tf"], "1h")

    def test_nothing_after_the_moment_is_read_or_drawn_on(self):
        self.open_day()
        self.minutes = [
            m if m[0] < self.NOW else [m[0], 777, 777, 777, 777, 1]
            for m in self.minutes
        ]
        out = self.said("candles", "4h", "3") + self.said("read") + self.said("where")
        self.assertNotIn("777", out)
        for bad in (
            ("zone", "1h", "demand", "d+0 09:00"),
            ("select", "5m", "08:00", "d+0 10:00"),
            ("note", "d+0 09:30", "100", "later"),
        ):
            with self.assertRaises(SystemExit, msg=bad):
                self.said(*bad)
        with self.assertRaises(SystemExit):  # price has not closed out of a pause yet
            self.said("zone", "4h", "supply", "05:00")
        self.said("zone", "4h", "supply", "05:00", "05:00")  # as it is, up to now
        self.assertEqual(self.skill()[-1]["points"][0]["p"], 100.5)

    def test_every_quick_drawing_is_its_own_and_undo_takes_the_last(self):
        self.said("zone", "1h", "demand", "07:00", "08:00")
        self.said("line", "101", "Asia", "high")
        self.said("note", "08:30", "100", "the", "sweep")
        self.said("select", "5m", "08:00", "08:20", "B")
        self.said("pos", "short", "100", "101", "98")
        got = self.skill()
        self.assertEqual(
            [d["tool"] for d in got], ["rect", "hline", "note", "select", "short"]
        )
        self.assertEqual(len({d["id"] for d in got}), 5)
        self.assertEqual(got[0]["style"]["text"], "1. 1H demand")
        self.assertEqual(got[1]["style"]["text"], "Asia high")
        self.assertTrue(all(d["at"] == self.NOW for d in got))
        self.said("undo")
        self.assertEqual([d["id"] for d in self.skill()], [d["id"] for d in got[:4]])
        # the zone he corrected: said with what Claude drew, never undone or cleared by Claude (23 Dec 2026)
        self.assertEqual(got[0]["style"]["fill"], "rgba(8, 153, 129, 0.2)")
        day = day_playground.where()["id"]
        his = {**got[0], "points": [{**q, "p": q["p"] + 1} for q in got[0]["points"]]}
        day_playground.change_skill({"id": day, "edit": [his]})
        self.assertIn("HE CHANGED IT, Claude drew", self.said("where"))
        self.said("clear")
        self.assertEqual([d["id"] for d in self.skill()], [got[0]["id"]])
        with self.assertRaises(SystemExit):
            self.said("undo")
        day_playground.save_skill(day, [])
        with self.assertRaises(SystemExit):
            self.said("undo")

    def open_day(self):
        self.said("open")
        self.addCleanup(os.remove, self.t._opened())

    def test_a_blind_day_shows_claude_no_candle_and_no_price_until_he_is_done_with_it(
        self,
    ):
        day, old = day_playground.where()["id"], self.NOW - 40 * 24 * HOUR
        for tf in ("5m", "15m", "1h", "4h", "1d", "1w"):
            with self.assertRaises(SystemExit, msg=tf):
                self.said("candles", tf, "3")
        d = {"id": "skill-old", "tool": "rect", "style": {}, "at": self.NOW}
        d["points"] = [{"t": old, "p": 163.21}, {"t": self.NOW, "p": 101.77}]
        day_playground.save_skill(day, [d])
        out = self.said("where") + self.said("read") + self.said("go", "--tf", "1h")
        self.assertIn("no screenshot", out)
        self.assertIn("an earlier candle at 63% over price", out)
        self.assertNotIn("d-40", out)
        # every number with decimals is a distance, never a price
        self.assertEqual(re.findall(r"\d+\.\d+(?!\d*%)", out), [], out)
        self.open_day()
        self.assertEqual(len(self.said("candles", "1h", "3").splitlines()), 4)
        out = self.said("where")
        self.assertIn("at 163.21", out)
        self.assertIn("NOT BLIND: Claude opened this day", out)
        self.said("pos", "short", "100", "101", "98")
        self.assertFalse(self.skill()[-1]["blind"])

    def test_near_draws_the_closest_zones_or_says_there_is_none(self):
        out = self.said("near", "1h")  # quiet candles: nothing to draw
        self.assertIn("1h: no supply still standing.", out)
        self.assertEqual(self.skill(), [])
        shape = {-20: (100, 103, 99, 102), -19: (102, 103, 101, 102)}  # in, a pause
        shape[-18] = (102, 104, 95, 96)  # out
        for m in self.minutes:
            h = (m[0] - self.NOW) // HOUR
            if h in shape:
                m[1:5] = shape[h]
        out = self.said("near", "1h")
        d = next(d for d in self.skill() if d["zone"]["side"] == "supply")
        self.assertEqual(sorted(q["p"] for q in d["points"]), [101, 104], out)
        n = len(self.skill())
        self.said("near", "1h")  # in place of the ones before, never stacked
        self.assertEqual(len(self.skill()), n)
        with self.assertRaises(SystemExit):
            self.said("near", "7m")
        # "let's keep the 1h supply?": one side alone, in its old place and number, the other side stays as it is
        other = {
            "tool": "rect",
            "at": 0,
            "points": [{"t": self.NOW - 5 * HOUR, "p": 99}, {"t": self.NOW, "p": 98}],
        }
        other.update(
            id="skill-other",
            style={"text": "2. 15m demand"},
            zone={"tf": "15m", "side": "demand"},
        )
        old = next(d for d in self.skill() if d["zone"]["side"] == "supply")
        self.t.P.save_skill(self.ID, [old, other])
        self.said("yes", "1")
        judged = len(self.t.judged())
        self.said("near", "1h", "supply")
        got = self.skill()
        self.assertEqual(
            [d["style"]["text"] for d in got], ["1. 1H supply", "2. 15m demand"]
        )
        self.assertEqual(got[1]["id"], "skill-other")
        self.assertNotEqual(got[0]["id"], old["id"])
        self.assertEqual(len(self.t.judged()), judged)
        self.said("yes", "1")  # the same zone drawn again is one zone, not two
        self.assertEqual(len(self.t.judged()), judged)

    def test_the_map_holds_every_zone_once_and_the_two_ways_of_price(self):
        """23 Dec 2026: "have all supply and demand, but we can expect zones collapse", "use path tool for either or"."""
        shape = {-20: (100, 103, 99, 102), -19: (102, 103, 101, 102)}
        shape[-18] = (102, 104, 95, 96)
        for m in self.minutes:
            h = (m[0] - self.NOW) // HOUR
            if h in shape:
                m[1:5] = shape[h]
        self.said("near", "1h")
        self.said("map")
        got, now = self.skill(), self.NOW
        zones, ways = (
            [d for d in got if d.get("zone")],
            [d for d in got if d.get("way")],
        )
        self.assertTrue(zones)
        # "is there a bug now you only draw A without B?" (24 Dec 2026): always both, one up, one down, half of the leg back
        self.assertEqual([d["way"] for d in ways], ["A", "B"])
        edges = [p["p"] for d in zones for p in d["points"]]
        for d in ways:
            self.assertEqual((d["tool"], d["seen"], d["points"][0]["t"]), ("path", now, now))  # fmt: skip
            a, b, c, e = (q["p"] for q in d["points"])
            self.assertTrue(e in edges or "open air" in d["style"]["text"])
            self.assertAlmostEqual(c, (a + b) / 2, 6)
            self.assertEqual(e > a, d["way"] == "A")
        first = zones[0]
        first["style"]["text"] = "1. 4H supply in the 1H"  # a name of before
        day_playground.save_skill(self.ID, [*zones, *ways])
        out = self.said("map")
        self.assertNotIn("in the 1H", str([d["style"]["text"] for d in self.skill()]))
        self.assertEqual({d["id"] for d in zones}, {d["id"] for d in self.skill() if d.get("zone")}, "a zone that stands is not drawn anew")  # fmt: skip
        # the wall: no price is said, and a second map takes the place of the first
        self.assertNotRegex(out, r"\b(9|10)\d\.\d\d\b")
        self.said("map", "--tf", "1h")
        self.assertEqual(len(self.skill()), len(got))
        self.assertEqual(self.t.here()["tf"], "1h")

    def test_the_chart_plays_on_to_the_next_step_by_code_and_notes_it(self):
        """23 Dec 2026: "draw the A/B scenarios and wait for confirmation", "we have to be clear where you taking them"."""
        now, T = self.NOW, self.t
        with self.assertRaises(SystemExit):
            self.said("watch", "--pace", "0")  # no map, no read
        self.said("map", "--walk", "0.01")
        price = [m for m in self.minutes if m[0] < now][-1][4]
        zone = lambda lo, hi, dir_, from_="4h": {  # noqa: E731
            "tf": "4h", "from": from_, "t": now - 8 * HOUR,
            "lo": price * lo, "hi": price * hi, "dir": dir_,
        }  # fmt: skip
        zones = {
            "supply": [zone(1.02, 1.03, -1), zone(1.08, 1.09, -1)],
            "demand": [zone(0.97, 0.98, 1)],
        }
        t1, t2, t3 = (now + n * 15 * 60000 for n in (4, 6, 9))
        order = {"entry": price, "stop": price * 1.031, "target": price * 0.981}
        order["r"] = 1.2
        at = {"zones": zones, "way": "hold", "dir": -1, "level": price, "from": now}
        box = lambda z: {"box": {**z, "tested": 0, "far": 1}, "magnet": None}  # noqa: E731
        near = {"supply": box(zones["supply"][1]), "demand": box(zones["demand"][0]), "here": None, "m15": price * 0.002, "h4": price * 0.01,
                "goals": {"A": {"p": price * 1.08, "tf": "4h", "open": False}, "B": {"p": price * 0.98, "tf": "4h", "open": False}}}  # fmt: skip
        at["near"] = near
        steps = [
            {"t": now, "kind": "map", "zones": zones, "near": near, "price": price},
            {"t": t1, "kind": "reach", "side": "supply", "zone": zones["supply"][0], "zones": zones, "near": near, "price": price * 1.02,
             "goals": {"A": zones["demand"][0], "B": zones["supply"][1]}},
            {**at, "t": t2, "kind": "skip", "why": "under 1R", "r": 0.5},
            {**at, "t": t3, "kind": "order", "order": order, "behind": {**zones["supply"][0], "side": "supply"}},
        ]  # fmt: skip
        asked = []

        def reader(ask, script="read-chart.js"):
            asked.append((ask, script))
            return json.dumps(steps)

        with unittest.mock.patch.object(T, "ask_node", reader):
            out = self.said("watch", "--pace", "0")
            self.assertIn("price came into the supply", out)
            self.assertEqual(T.here()["moment"], t1)
            ways = {d["way"]: d for d in self.skill() if d.get("way")}
            ends = {k: round(d["points"][-1]["p"] / price, 2) for k, d in ways.items()}
            self.assertEqual(ends, {"A": 0.98, "B": 1.08}, "back from it, or on")
            out = self.said("watch", "--order", "--pace", "0")
            self.assertIn("less than 1R away. The read goes on", out.replace("\n", " "))
            self.assertIn("A short limit at the level that broke, 1.2R", out)
            with self.assertRaises(SystemExit):
                self.said("watch", "--pace", "0")  # its order comes first
            # the trade over, the read goes on after it: a zone reached on the way is still said, once
            self.said("play", "1")
            t4 = T.reading()["said"] + 15 * 60000
            steps.append({**steps[1], "t": t4})
            out = self.said("watch", "--pace", "0")
            self.assertIn("price came into the supply", out)
            self.assertEqual([d["way"] for d in self.skill() if d.get("way")], ["A", "B"])  # fmt: skip
            self.assertGreaterEqual(T.here()["moment"], t4)
            self.assertIn("nothing to do", self.said("watch", "--pace", "0"))
        ask, script = asked[0]
        self.assertTrue(script.endswith("reader.js"))
        self.assertEqual((ask["from"], set(ask["bars"])), (now, {"1w", "1d", "4h", "1h", "15m"}))  # fmt: skip
        got = self.skill()
        short = next(d for d in got if d["tool"] == "short")
        self.assertEqual([q["p"] for q in short["points"][:3]], [order[k] for k in ("entry", "stop", "target")])  # fmt: skip
        self.assertEqual(sum(bool(d.get("zone")) for d in got), 2, "one box a side, the picture of the last zone reached")  # fmt: skip
        self.assertNotRegex(out, r"\b(9|10)\d\.\d\d\b")
        with open(T.reads_path(), encoding="utf-8") as f:
            notes = [json.loads(x) for x in f]
        self.assertEqual([(n["way"], n["kind"]) for n in notes], [("reach", "reach"), ("hold", "skip"), ("hold", "order"), ("reach", "reach")])  # fmt: skip
        self.assertEqual([z["lo"] for z in notes[0]["zones"]], [2.0, 8.0, -3.0], "percent from the price, never a price")  # fmt: skip

    def test_nothing_is_drawn_before_the_chart_is_on_its_own_timeframe(self):
        """24 Dec 2026: "drawn only when you moved to that specific timeframe, and not see 1h drawn when we're still on daily first"."""
        now, T, P = self.NOW, self.t, day_playground
        self.addCleanup(lambda: os.path.exists(T.reading_path()) and os.remove(T.reading_path()))  # fmt: skip

        def z(tf, side, lo, from_=None, far=1):
            return {"tf": tf, "from": from_ or tf, "t": now - 48 * HOUR, "lo": lo, "hi": lo + 1,
                    "dir": 1 if side == "demand" else -1, "side": side, "tested": 0, "far": far}  # fmt: skip

        near = {"supply": {"box": z("1h", "supply", 104, "1d"), "magnet": z("1w", "supply", 106)},
                "demand": {"box": z("4h", "demand", 95), "magnet": z("1w", "demand", 80)},
                "here": z("1d", "demand", 99.5, far=0), "m15": 0.3, "h4": 1,
                "goals": {"A": {"p": 104, "tf": "1d", "open": False}, "B": {"p": 96, "tf": "4h", "open": False}}}  # fmt: skip
        steps = [{"t": now, "kind": "map", "zones": {}, "near": near, "price": 100}]
        seen, real = [], P.save_skill

        def save(day, items):
            seen.append((T.here().get("tf"), {(d.get("zone") or d.get("magnet"))["tf"] for d in items if d.get("zone") or d.get("magnet")}, any(d.get("way") for d in items)))  # fmt: skip
            return real(day, items)

        patch = unittest.mock.patch.object
        with patch(T, "read_steps", lambda *a: steps), patch(P, "watched", lambda: True), patch(P, "await_page", lambda *a, **k: True), \
             patch(T.time, "sleep", lambda s: None), patch(P, "save_skill", save):  # fmt: skip
            self.said("map", "--walk", "0.01")
        rank = ["1w", "1d", "4h", "1h", "15m"]
        for tf, drawn, ways in seen:
            for x in drawn:
                self.assertLessEqual(rank.index(x), rank.index(tf) if tf in rank else 9, f"a {x} zone came while the chart stood on {tf}")  # fmt: skip
            self.assertTrue(tf == "15m" or not ways, "A and B come on the 15m")
        self.assertEqual([tf for tf, drawn, _ in seen if drawn][:4], ["1w", "1d", "4h", "1h"])  # fmt: skip
        self.assertEqual(seen[-1][::2], ("15m", True))
        texts = [d["style"].get("text") for d in self.skill()]
        self.assertIn("Daily demand, price is in it", texts)
        self.assertEqual(
            sum(bool(d.get("magnet")) for d in self.skill()), 2, "one outline a side"
        )
        self.assertIn("A. up, 1H supply", texts)

    def test_a_way_price_took_to_its_end_is_said_and_the_picture_is_read_anew(self):
        """24 Dec 2026: "keep them until confirmation", then a new A and B from there, never the old ones on candles of later."""
        T, now = self.t, self.NOW
        w = T.here()
        until = now + 6 * HOUR
        rows = blind_days.candles(self.ID, "15m", now, until, until=until)["candles"]
        at = next(i for i in range(3, len(rows)) if rows[i][2] > max(c[2] for c in rows[:i]))  # fmt: skip
        goal, first = rows[at][2], rows[at][0] + 15 * 60000

        def way(name, p):
            pts = [{"t": now, "p": rows[0][1]}, {"t": now + HOUR, "p": p}]
            return {**T.made("path", pts, now, f"{name}. up, 4H supply"), "way": name}

        T.keep(w, [way("A", goal), way("B", 1)])
        asked = []

        def new_map(w, walk, held=None):
            asked.append((T.here()["moment"], [d["way"] for d in T.on_day(w)]))
            T.keep(w, [])

        with unittest.mock.patch.object(T, "script_map", new_map), contextlib.redirect_stdout(io.StringIO()) as out:  # fmt: skip
            T.play_on(w, until)
        self.assertEqual(asked, [(first, ["A"])], "it stops at that candle's close, the way taken still stands")  # fmt: skip
        self.assertIn("came to the end of A", out.getvalue())
        self.assertEqual(T.here()["moment"], until)

    def test_a_break_is_called_only_what_nexus_calls_it(self):
        """24 Dec 2026: "was a bos in 15min not a choch". And an order is told by where it stands."""
        T = self.t
        e = {"dir": -1, "tf": "15m", "kind": "skip", "why": "a BOS, the change came before", "line": 5, "gapAt": None,
             "t": 9, "turnAt": 9, "nexus": {"kind": "bos", "level": 5, "from": 1}, "order": None, "place": None}  # fmt: skip
        self.assertEqual(T.turn_name(e), "15m BOS")
        self.assertEqual(T.turn_words(e), "15m BOS: it goes on down. No new trade: the change came before.")  # fmt: skip
        up = {**e, "dir": 1, "kind": "order", "nexus": {"kind": "choch", "level": 5, "from": 1}, "order": {"entry": 5, "r": 1.5},
              "place": {"tf": "4h", "what": "gap", "entered": True}}  # fmt: skip
        self.assertEqual((T.turn_name(up), T.turn_words(up)), ("15m CHoCH", "15m CHoCH: it changed up."))  # fmt: skip
        self.assertNotRegex(T.turn_name({**up, "nexus": None}), "CHoCH|BOS")
        self.assertIn("at the line that broke. The stop behind the 4H gap", T.order_words(up))  # fmt: skip
        half = {**up, "order": {"entry": 4.5, "r": 1.5}, "place": {**up["place"], "entered": False}}  # fmt: skip
        self.assertIn("halfway back into the move. The stop behind the low", T.order_words(half))  # fmt: skip

    def test_the_reader_itself_answers_the_command(self):
        self.said("map")
        out = self.said("watch", "--pace", "0", "--days", "1")
        self.assertRegex(out, r"nothing to do|price came into|turned|broke")

    def test_a_zone_his_way_and_his_word_on_it_is_kept(self):
        """The near wick of the pause, the furthest wick of the whole turn (his rule, 23 Dec 2026)."""
        for m in (
            self.minutes
        ):  # 06:00 comes in, 07:00 pauses, 08:00 drops, with the highest wick
            h = (m[0] - self.NOW) // HOUR
            if h in (-3, -2, -1):
                hi, lo, close = {
                    -3: (103, 95, 102),
                    -2: (102, 98, 101),
                    -1: (104, 90, 91),
                }[h]
                m[1:5] = [100, hi, lo, close]
        self.said("zone", "1h", "supply", "07:00")
        self.said("zone", "1h", "demand", "08:00", "08:59")
        self.said("line", "101", "no", "zone")
        edges = lambda d: sorted(q["p"] for q in d["points"])  # noqa: E731
        supply, demand = self.skill()[:2]
        self.assertEqual((edges(supply), edges(demand)), ([98, 104], [90, 104]))
        self.assertIn("no zone", self.said("zones"))
        his = {**demand, "points": [{**q, "p": q["p"] + 1} for q in demand["points"]]}
        day_playground.change_skill({"id": self.ID, "edit": [his]})
        out = self.said("yes")
        self.assertIn("1 right the first time, 1 corrected, 0 wrong", out)
        with self.assertRaises(SystemExit):
            self.said("yes")  # both have his word
        with self.assertRaises(SystemExit):
            self.said("yes", "3")  # a line is no zone
        self.said("no", "1", "price", "never", "paused", "there")
        self.assertIn(
            "0 right the first time, 1 corrected, 1 wrong", self.said("zones")
        )
        kept = {r["side"]: r for r in self.t.judged()}
        self.assertEqual(kept["demand"]["claude"], [90, 104])
        self.assertEqual(kept["demand"]["his"], [91, 105])
        self.assertIsNone(kept["supply"]["his"])
        self.assertTrue(all(c[0] < self.NOW for c in kept["supply"]["candles"]))
        self.assertNotRegex(json.dumps(list(kept.values())), "BTC|2024")

    def test_a_position_is_played_by_the_strict_player_and_counted_once(self):
        with self.assertRaises(SystemExit):
            self.said("play")
        with self.assertRaises(SystemExit):
            self.said("pos", "long", "100", "101", "102")
        self.said("pos", "long", "100", "98", "104")
        out = self.said("play")
        self.assertIn("long, at the market: filled d+0 Tue 09:00.", out)
        self.assertIn("Ended at the target, d+0 Tue 09:04: +2.00R.", out)
        self.assertGreaterEqual(day_playground.where()["moment"], self.NOW + 5 * 60000)
        self.said("play")
        self.assertIn("Set blind: 1 played, 1 won, +2.00R in all.", self.said("score"))

    def test_a_trade_over_a_silence_of_the_exchange_is_played_but_not_counted(self):
        """23 Dec 2026: play said -1.00R over 5 hours without candles, where the backtest knows no result."""
        self.said("pos", "long", "100", "98", "104")
        real, a = blind_days.candles, self.NOW + 60000

        def silent(*args, **kw):
            return {**real(*args, **kw), "holes": [[a, a + 60000]]}

        blind_days.candles = silent
        self.addCleanup(setattr, blind_days, "candles", real)
        self.assertIn("Not counted: no candles from d+0 Tue 09:01", self.said("play"))
        out = self.said("score")
        self.assertIn("silent meanwhile: 1.", out)
        self.assertIn("Set blind: 0 played", out)

    def test_a_limit_never_reached_is_no_trade(self):
        self.said("pos", "long", "90", "88", "5000")
        said = self.said("play", "1")
        self.assertIn("not filled by 22:00, taken off d+0 Tue 22:00", said)
        self.assertEqual(self.t.clock(self.t.here()["moment"], self.t.here()["start"]), "d+0 Tue 22:00")  # fmt: skip
        self.assertIn("Set blind: 0 played", self.said("score"))

    def test_a_target_reached_first_ends_the_order_and_says_nothing_of_a_later_fill(self):  # fmt: skip
        """A reader of the school, 23 Dec 2026: play said when the limit would have filled, hours after its target was reached."""
        self.said("pos", "long", "90", "88", "96")
        said = self.said("play", "1")
        self.assertIn("reached the target before the order filled", said)
        self.assertNotIn("filled d+", said)

    def test_a_trade_runs_to_its_stop_or_target_however_many_days(self):
        """The trader, 23 Dec 2026: "closing is only when hits TP/SL"."""
        flat = [[self.NOW + i * 60000, 100, 100.5, 99.5, 100, 1] for i in range(8 * 1440)]  # fmt: skip
        end = self.NOW + 8 * 1440 * 60000
        self.minutes = [m for m in self.minutes if m[0] < self.NOW] + flat
        self.minutes.append([end, 100, 105, 100, 105, 1])
        self.said("pos", "long", "100", "98", "104")
        out = self.said("play")
        self.assertIn("Ended at the target, d+8 Wed 09:00: +2.00R.", out)

    def test_a_step_goes_candle_by_candle_and_stops_where_a_reader_must_look(self):
        self.open_day()
        # from 09:00 price rises one a minute: 100 to 115 in the first candle, and it closes over every swing before it
        place = [["supply", "1h", "08:00", 150, 140]]
        self.said("show", json.dumps({"places": place}), "--tf", "15m")
        out = self.said("step", "8")
        self.assertIn("price came into the 1h place 150.00 to 140.00", out)
        self.assertEqual(out.count("d+0 Tue 09:"), 4, "three candles and the moment")
        self.assertEqual(self.t.here()["moment"], self.NOW + 45 * 60000)
        self.said("go", "21:30")
        self.assertIn("22:00, no entry after this", self.said("step", "16"))
        self.assertEqual(self.t.here()["moment"], self.NOW + 13 * HOUR)

    def test_a_step_stops_at_every_4h_close(self):
        """Rounds 7 to 11: readers ran past a 4H close, where a 4H place or a 4H turn is first known."""
        self.open_day()
        flat = [[self.NOW + i * 60000, 100, 100.5, 99.5, 100, 1] for i in range(1440)]
        self.minutes = [m for m in self.minutes if m[0] < self.NOW] + flat
        self.said(
            "step", "1"
        )  # past the first candle, which closes past what came before
        for _ in range(2):
            out = self.said("step", "16")
            self.assertIn("a 4H candle closed", out)
            self.assertEqual(self.t.here()["moment"] % (4 * HOUR), 0)

    def school(self):
        """A day Claude may look at that nobody opened."""
        may, self.t.may_look = self.t.may_look, lambda _id: True
        self.addCleanup(setattr, self.t, "may_look", may)
        with contextlib.suppress(FileNotFoundError):
            os.remove(self.t._decisions())

    def refused(self, words, *args):
        with self.assertRaises(SystemExit) as e:
            self.said(*args)
        self.assertIn(words, str(e.exception))

    def test_a_school_day_goes_on_only_after_the_decision_was_written(self):
        """Round 5: a reader ran five steps in one go and wrote each decision with the later candles seen."""
        self.school()
        place = [["supply", "1h", "08:00", 150, 140]]
        self.said("show", json.dumps({"places": place}), "--tf", "15m")
        self.said("step", "8")
        at = self.t.here()["moment"]
        close = f"{self.t.bars_at(self.t.here(), '15m', 1)[-1][4]:.2f}"
        self.refused("First the decision at 09:45", "step")
        self.refused("First the decision", "go", "10:15")
        self.refused("not the close", "decide", str(float(close) + 0.05), '{"kind": "look"}')  # fmt: skip
        self.refused("kind", "decide", close, "{}")
        self.refused("added here", "decide", close, '{"kind": "look", "at": "09:00"}')
        self.assertEqual(self.t.here()["moment"], at, "nothing moved")
        self.said("decide", close, '{"kind": "look", "why": "no turn"}')
        self.said("go", "09:15")
        self.said("go", "09:45")
        self.refused("candle by candle", "go", "22:00")
        self.said("step", "1")
        self.assertEqual(self.t.here()["moment"], at + 15 * 60000)
        rows = self.t.decided(self.t.here()["id"])
        self.assertEqual([r["kind"] for r in rows][:2], ["stop", "look"])
        self.assertEqual({r["at"] for r in rows[:2]}, {"09:45"})

    def test_a_day_that_is_over_runs_to_its_end_without_more_decisions(self):
        self.school()
        self.said("step", "1")
        close = f"{self.t.bars_at(self.t.here(), '15m', 1)[-1][4]:.2f}"
        self.said("decide", close, '{"kind": "end", "result": "-1R"}')
        self.said("go", "22:00")
        self.assertTrue(self.t.day_over(self.t.here()))
        self.assertIn("No position on this day. At 22:00 price stood at", self.said("after"))  # fmt: skip
        self.said("deal", "again", self.t.here()["id"])
        self.assertFalse(self.t.day_over(self.t.here()), "a new reading")

    def test_a_step_stops_where_the_order_fills_and_where_the_trade_ends(self):
        """Round 6: a reader stepped seven candles past the target."""
        self.open_day()
        self.said("pos", "long", "100", "98", "104")
        out = self.said("step", "8")
        self.assertIn("the order is filled", out)
        self.assertIn("the trade ended at its target", out)
        self.assertEqual(self.t.here()["moment"], self.NOW + 15 * 60000)
        self.assertNotIn("the trade ended", self.said("step", "1"))
        self.assertIn("The position went too", self.said("clear"))

    def test_the_look_back_is_written_wherever_it_left_the_chart(self):
        self.school()
        self.said("step", "1")
        close = f"{self.t.bars_at(self.t.here(), '15m', 1)[-1][4]:.2f}"
        self.said("decide", close, '{"kind": "end", "result": "-1R"}')
        self.said("go", "22:00")
        self.said("after")
        self.assertIn("after", self.said("decide", "0", '{"kind": "after", "name": "wrong way"}'))  # fmt: skip

    def test_the_look_back_finds_a_trade_whose_drawing_is_gone(self):
        """Rounds 14 and 16: new ways took the finished trade away, and the look back said there had been none."""
        self.school()
        self.said("step", "1")
        close = self.t.bars_at(self.t.here(), "15m", 1)[-1][4]
        order = {"kind": "order", "side": "long", "entry": close, "stop": close - 2, "target": close + 4}  # fmt: skip
        self.said("decide", f"{close:.2f}", json.dumps([order, {"kind": "end", "result": "-1R"}]))  # fmt: skip
        self.said("go", "22:00")
        said = self.said("after")
        self.assertNotIn("No position on this day", said)
        self.assertRegex(said, "stop|target")

    def test_the_way_back_and_the_close_past_it_in_one_candle_is_a_stop(self):
        """Round 5, the shape of a turn step ran past: the candle dips and closes over the high before it."""
        rows = [[0, 99.63, 99.67, 99.47, 99.59], [1, 99.62, 99.76, 99.59, 99.75], [2, 99.77, 100.21, 99.7, 100.16]]  # fmt: skip
        c = [3, 100.16, 100.24, 99.97, 100.24]
        self.assertEqual(self.t.bounces_passed(rows, c), ([100.21], []))
        self.assertEqual(self.t.bounces_passed(rows, [3, 100.16, 100.24, 100.15, 100.24]), ([], []))  # fmt: skip

    def test_a_close_that_prints_like_an_older_low_says_which_side_it_is(self):
        """Round 27: 99.07 under a low of 99.07. A 4H zone and the 4H trend rested on it, and the reader could not see it."""
        px = lambda p: f"{p:.2f}"  # noqa: E731
        low = [0, 99.3, 100.2, 99.071, 99.7]
        said = lambda close: [(b[0], word, way) for _, b, word, way in self.t.ties([low, [1, 99.7, 100, 99, close]], px)]  # noqa: E731  # fmt: skip
        self.assertEqual(said(99.068), [(0, "low", "under")])
        self.assertEqual(said(99.074), [(0, "low", "over")])
        self.assertEqual(said(99.071), [(0, "low", "equal to")])
        self.assertEqual(said(99.06), [], "the two decimals say it")
        gone = [[0, 99.3, 100.2, 99.071, 99.7], [1, 99.7, 100, 98, 98.5], [2, 98.5, 100, 98, 99.068]]  # fmt: skip
        self.assertEqual(self.t.ties(gone, px), [], "a close went past that low before")

    def test_a_place_price_goes_through_is_a_stop(self):
        self.open_day()
        self.said("show", json.dumps({"places": [["supply", "1h", "08:00", 125, 118]]}), "--tf", "15m")  # fmt: skip
        said = [self.said("step", "1") for _ in range(4)]
        self.assertEqual(sum("price went through the 1h supply 125.00 to 118.00" in x for x in said), 1)  # fmt: skip

    def test_the_places_stay_when_only_a_way_does_not_fit(self):
        self.open_day()
        ask = {"places": [["supply", "1h", "08:00", 101, 97]], "ways": [["A", "up", [5, 900]]]}  # fmt: skip
        said = self.said("show", json.dumps(ask), "--tf", "15m")
        self.assertIn("The ways are not drawn, the rest is", said)
        self.assertEqual([d["tool"] for d in self.skill()], ["rect"])

    def test_a_close_past_a_bounce_is_named_once_and_both_ways(self):
        """Round 3 of the training: step ran past turns whose bounce had a higher candle beside it. The shape of his own selection."""
        rows = [(109, 109.4, 104, 104.2), (104.2, 104.4, 100, 101), (101, 103, 100.8, 102.6)]  # fmt: skip
        rows += [(102.6, 102.8, 101.4, 101.6), (101.6, 102.4, 101.3, 102.2)]
        rows = [[i, *r] for i, r in enumerate(rows)]
        down = lambda r: [r[0], *(200 - v for v in (r[1], r[3], r[2], r[4]))]  # noqa: E731
        c = [5, 102.2, 104.2, 102, 104]
        self.assertEqual(self.t.bounces_passed(rows, c), ([102.8, 103], []))
        self.assertEqual(
            self.t.bounces_passed([*map(down, rows)], down(c)), ([], [97.2, 97])
        )
        again = [6, 104, 105, 103.8, 104.3]
        self.assertEqual(self.t.bounces_passed([*rows, c], again), ([], []))

    def test_the_look_back_waits_until_the_day_is_read(self):
        """The trader, 23 Dec 2026: "learning from seeing what the price did after hitting TP/SL"."""
        self.said("pos", "long", "100", "98", "104")
        self.said("play")
        with self.assertRaises(SystemExit) as e:
            self.said("after")
        self.assertIn("the day to 22:00", str(e.exception))
        self.said("go", "22:00")
        self.assertIn("target early", self.said("after"))
        self.assertGreater(self.t.here()["moment"], self.NOW + 24 * HOUR)
        self.said("go", "09:00")
        self.said("pos", "long", "100", "98", "104")
        self.assertFalse(self.skill()[-1].get("blind"), "the day was seen")

    def test_a_quiet_hour_before_the_moment_still_has_its_last_candle(self):
        self.open_day()
        self.minutes = [m for m in self.minutes if m[0] < self.NOW - HOUR]
        self.assertIn("d+0 Tue 07:55", self.said("candles", "5m", "1"))
        self.assertIn("No candles since d+0 Tue 08:00", self.said("candles", "5m", "1"))
        self.assertEqual(len(self.said("candles", "5m", "3").splitlines()), 5)

    def test_what_cannot_be_done_is_said_in_words(self):
        for args, words in (
            (("draw", "nofile.json"), "No file nofile.json."),
            (("draw", __file__), "no JSON"),
            (("play", "0"), "1 or more"),
            (("go", "--show", "5000"), "1 to 1000"),
            (("go", "d-400 09:00"), "No candles there"),
        ):
            if args[0] == "play":
                self.said("pos", "long", "100", "98", "104")
            with self.assertRaises(SystemExit) as e:
                self.said(*args)
            self.assertIn(words, str(e.exception))

    def test_a_time_inside_a_candle_means_that_candle_and_a_letter_is_free(self):
        self.said("zone", "1h", "demand", "07:20", "07:40")
        self.assertEqual(self.skill()[-1]["points"][0]["t"], self.NOW - 2 * HOUR)
        self.said("select", "5m", "08:03", "08:21", "A")
        self.said("select", "5m", "08:30", "08:40")
        self.assertEqual([d["style"]["text"] for d in self.skill()[1:]], ["A", "B"])
        monday = self.t.opened(T0 + 9 * HOUR, 10080 * 60000)
        self.assertEqual(monday, T0 + HOUR - 24 * HOUR)  # Monday 01:00 in Berlin

    def test_a_position_says_its_order_and_how_far_it_is(self):
        self.assertIn(
            "limit, 1.0% away.",
            self.said("pos", "long", "99", "98", "102"),
        )
        self.assertIn("stop order", self.said("pos", "long", "150", "140", "170"))
        self.assertIn("at the market", self.said("pos", "short", "100", "101", "98"))

    def test_the_skill_draws_a_file_in_berlin_time(self):
        self.open_day()
        pts = [{"t": "09:00", "p": p} for p in (100, 99, 102)]
        items = {"drawings": [{"tool": "long", "points": pts, "at": "09:05"}]}
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as f:
            json.dump(items, f)
        try:
            self.said("draw", f.name)
        finally:
            os.unlink(f.name)
        out = self.said("where")
        self.assertEqual(self.skill()[0]["points"][0]["t"], self.NOW)
        # at 09:00 it is not on his chart yet, so where only counts it. At 09:05 it is
        self.assertIn("1 drawing lies after this moment.", out)
        self.assertNotIn("102.0", out)
        self.said("go", "+1")
        self.assertIn(
            "long at d+0 Tue 09:00: entry 100.00, stop 99.00, target 102.00 (2.00R), shown from d+0 Tue 09:05",
            self.said("where"),
        )


class HisZones(unittest.TestCase):
    """A zone he drew counts before the script's, and no outline lies across a box (24 Dec 2026)."""

    def near(self):
        z = lambda tf, lo, hi: {"tf": tf, "from": tf, "lo": lo, "hi": hi, "t": 0, "n": 3, "tested": 0, "far": 1}  # noqa: E731  # fmt: skip
        return {
            "supply": {"box": z("4h", 111.69, 113.21), "magnet": None},
            "demand": {"box": z("4h", 99.06, 101.54), "magnet": z("4h", 97.17, 99.2)},
            "held": {**z("1d", 105.45, 109.73), "side": "supply"},
            "here": {**z("4h", 103.62, 106.69), "side": "supply"},
            "goals": {"A": {"p": 111.69, "tf": "4h", "open": False}, "B": {"p": 101.54, "tf": "4h", "open": False}},
        }  # fmt: skip

    def test_near_a_zone_is_not_at_it(self):
        # the trader, 24 Dec 2026, of the words "Price is at the 4H demand" with price above the box: "candle didn't touch 4h demand"
        playground = tool()
        zone = {"lo": 95.01, "hi": 99.64, "side": "demand", "tf": "4h"}
        c = lambda n, lo, close: [n * 15 * 60000, close, max(close, lo) + 0.1, lo, close]  # noqa: E731  # fmt: skip
        night = [c(0, 99.08, 99.14), c(1, 100.67, 101.03)]  # in it, then far away
        self.assertFalse(playground.touched([*night, c(2, 99.89, 99.94)], zone, 0.7))
        self.assertTrue(playground.touched([*night, c(2, 99.60, 99.94), c(3, 99.8, 100.0)], zone, 0.7))  # fmt: skip
        over = {**zone, "lo": 101.2, "hi": 103, "side": "supply"}
        self.assertFalse(playground.touched([c(0, 100.5, 101.0)], over, 0.7))
        self.assertTrue(playground.touched([c(0, 100.5, 101.15)], over, 0.7))
        # no word that it holds before price was in it
        way = lambda name, end: {"way": name, "at": 0, "h4": 1.4, "held": {**zone, "touched": False}, "points": [{"t": 0, "p": 99.94}, {"t": 1, "p": end}]}  # noqa: E731  # fmt: skip
        ways = [way("A", 105.77), way("B", 91.32)]
        w = {"id": "x", "moment": 0}
        with (
            unittest.mock.patch.object(playground, "on_day", return_value=ways),
            unittest.mock.patch.object(playground.blind_days, "candles") as candles,
        ):
            candles.return_value = {"candles": [c(0, 99.9, 100.6)]}
            self.assertIsNone(playground.next_event(w, 10**9))
            rows = [c(0, 99.5, 99.8), c(1, 99.8, 100.6)]
            candles.return_value = {"candles": rows}
            self.assertEqual(playground.next_event(w, 10**9)[:2], (30 * 60000, "holds"))
            # the touch came before the replay's moment: it still counts
            self.assertEqual(playground.next_event({**w, "moment": 15 * 60000}, 10**9)[1], "holds")  # fmt: skip

    def test_a_way_through_a_zone_comes_back_to_the_edge_it_broke(self):
        # the trader, 24 Dec 2026: "the way you draw has to be flawless ... apply all improvements to any chart or condition"
        legs = tool().way_legs
        zone = {"lo": 95.01, "hi": 99.64, "side": "demand"}
        down = [p for _, p in legs(99.98, 91.32, {**zone, "touched": False})]
        self.assertEqual([down[0], down[1], down[-2], down[-1]], [99.98, 99.64, 95.01, 91.32])  # fmt: skip
        self.assertLess(down[2], 95.01)
        up = [p for _, p in legs(99.98, 105.77, {**zone, "touched": False})]
        self.assertEqual(up[1], 99.64)
        self.assertGreater(up[3], 99.64)
        # from inside it: the step back of the way that holds stays out of it
        self.assertGreaterEqual(legs(96, 101, {**zone, "touched": True})[-2][1], 99.64)
        # a supply is the same turned over
        over = {"lo": 100.36, "hi": 104.99, "side": "supply", "touched": False}
        for (_, p), q in zip(legs(100.02, 108.68, over), down, strict=True):
            self.assertAlmostEqual(p, 200 - q)
        # without a zone: half of the first leg back
        self.assertEqual([p for _, p in legs(100, 110)], [100, 106.2, 103.1, 110])

    def test_words_of_before_go_when_the_replay_moves(self):
        playground = tool()
        seen = []
        with (
            unittest.mock.patch.object(playground.P, "say", side_effect=lambda i, t: seen.append(t)),
            unittest.mock.patch.object(playground.P, "send_to", side_effect=lambda *a, **k: seen.append("moves") or {}),
            unittest.mock.patch.object(playground.P, "await_page", return_value=True),
            unittest.mock.patch.object(playground.P, "watched", return_value=False),
        ):  # fmt: skip
            playground.play_to({"id": "x", "moment": 0}, 900000)
        self.assertEqual(seen, ["", "moves"])
        start = 1704668400000  # a Monday, 00:00 Berlin
        self.assertEqual(playground.said_at(start + 465 * 60000, start), "07:45")
        self.assertEqual(playground.said_at(start - 60000, start), "Sun 23:59")

    def test_an_outline_across_a_box_goes(self):
        playground = tool()
        got = playground.picture_of(self.near())
        self.assertNotIn(103.62, [z["lo"] for _, z, _ in got])
        self.assertNotIn(97.17, [z["lo"] for _, z, _ in got])
        self.assertIn(105.45, [z["lo"] for _, z, _ in got])

    def test_his_own_box_counts_and_nothing_is_drawn_on_it(self):
        playground = tool()
        mine = [{"tool": "rect", "points": [{"t": 1, "p": a}, {"t": 2, "p": b}]} for a, b in ((105.45, 109.73), (101.19, 99.07))]  # fmt: skip
        with unittest.mock.patch.object(playground.P, "drawings", return_value={"mine": mine, "skill": []}):  # fmt: skip
            near = playground.his_zones({"id": "x"}, self.near(), 105.14)
        self.assertEqual(near["goals"]["B"]["p"], 101.19)
        self.assertEqual([z["lo"] for _, z, _ in playground.picture_of(near)], [111.69])

    def test_a_weekly_box_is_an_outline(self):
        playground = tool()
        near = self.near()
        near["supply"]["box"] = {**near["supply"]["box"], "tf": "1w"}
        near["held"] = near["here"] = None
        self.assertIn(
            "magnet", [m for _, z, m in playground.picture_of(near) if z["tf"] == "1w"]
        )

    def told(self, near):
        playground = tool()
        said = []
        quiet = {k: unittest.mock.DEFAULT for k in ("still", "draw_near", "on_tf", "one_picture")}  # fmt: skip
        with (
            unittest.mock.patch.multiple(playground, **quiet) as m,
            unittest.mock.patch.object(playground, "on_day", return_value=[]),
            unittest.mock.patch.object(playground, "in_school", return_value=True),
            unittest.mock.patch.object(playground, "tell", lambda w, words: said.append(words)),
            unittest.mock.patch.object(playground.time, "sleep"),
        ):  # fmt: skip
            m["one_picture"].return_value = contextlib.nullcontext()
            m["one_picture"].side_effect = lambda w: contextlib.nullcontext()
            playground.tell_zones({"id": "x"}, near, 105.14, 0, full=True)
        return said

    def test_only_what_is_drawn_is_said_and_his_zones_are_his(self):
        near = self.near()
        near["held"]["his"] = near["demand"]["box"]["his"] = True
        said = " ".join(self.told(near))
        self.assertIn("Daily: your supply", said)
        self.assertIn("your demand", said)
        self.assertNotIn("price stands in", said)


class TrainingLight(base.unittest.TestCase):
    """The training's check of the light (lab/train.py `seen`): a page still loading is waited for, never called wrong."""

    def setUp(self):
        lab = os.path.join(os.path.dirname(__file__), "..", "lab", "train.py")
        spec = importlib.util.spec_from_file_location("train_under_test", lab)
        self.train = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.train)

    def test_a_page_still_on_its_way_is_waited_for(self):
        fact = [{"on": "swing", "word": "HL", "price": 98.41}]
        with unittest.mock.patch.object(self.train.G, "light", side_effect=[None, None, fact]):  # fmt: skip
            self.assertEqual(self.train.seen({}, [{"on": "swing"}], "words"), fact)

    def test_no_page_at_all_is_said_not_counted(self):
        with unittest.mock.patch.object(self.train.G, "light", return_value=None):
            with self.assertRaises(SystemExit) as said:
                self.train.seen({}, [{"on": "swing"}], "words", wait=0)
        self.assertIn("nothing was checked", str(said.exception))


if __name__ == "__main__":
    import unittest

    unittest.main()
