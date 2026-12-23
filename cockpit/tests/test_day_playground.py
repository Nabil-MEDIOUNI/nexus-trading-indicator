"""The day playground (server/day_playground.py): a random readable weekday of his 7 markets, the same market's previous and
next days, the chart's address of a day (01:00 to start, back to 00:00, never past 23:59 Berlin), every day dealt logged as
seen, and his marks of a day. Run with: npm run test:server"""

import test_server as base  # first: the tests never touch the real cockpit/data

import http.client
import json
import os

import day_playground
import readable_days
import simulator_rounds

FULL = 288  # the 5 minute candles of a 24 hour Berlin day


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

    def test_the_address_of_a_day_names_no_date_and_has_no_edge(self):
        # the day's Berlin 00:00 in minutes, base 36, and the replay at minute 60 (01:00). No cut and no first moment: the
        # replay runs back and forward past the day (21 Dec 2026, a swing trade)
        for date in ("2024-03-05", "2024-07-02"):  # winter and summer time
            href = day_playground.href("BTC", date)
            self.assertNotIn("2024", href)
            code = href.split("&d=")[1].split("&")[0]
            self.assertEqual(int(code, 36) * 60000, readable_days.midnight(date))
            self.assertTrue(href.endswith("&t=60"), href)
            self.assertNotIn("cut=", href)

    def test_previous_and_next_skip_the_days_that_cannot_be_dealt(self):
        frm = "2024-03-04T23:00Z"  # BTC's 2024-03-05
        status, body = self.api.call(
            "GET", "/api/playground/day?go=next&coin=BTC&from=" + frm
        )
        self.assertEqual(
            (status, body["date"]), (200, "2024-03-07")
        )  # the 6th has gaps
        status, body = self.api.call(
            "GET", "/api/playground/day?go=prev&coin=BTC&from=" + frm
        )
        self.assertEqual(
            (status, body["date"], body["weekday"]), (200, "2024-03-04", "Monday")
        )
        status, body = self.api.call(
            "GET", "/api/playground/day?go=prev&coin=BTC&from=2024-03-03T23:00Z"
        )
        self.assertEqual(status, 409)
        self.assertIn("No earlier day of BTC", body["error"])

    def test_a_random_day_and_play_lead_to_a_day_of_the_pool_and_are_logged_as_seen(
        self,
    ):
        status, body = self.api.call("GET", "/api/playground/day")
        self.assertEqual(status, 200)
        self.assertIn(
            (body["coin"], body["date"]),
            {("BTC", d) for d in ("2024-03-04", "2024-03-05", "2024-03-07")}
            | {("ETH", "2024-03-05")},
        )
        status, to = self.raw("/play")
        self.assertEqual(status, 302)
        self.assertRegex(to, r"^/chart/[A-Z]+/5m\?play=1&d=[0-9a-z]+&t=60$")
        with open(
            os.path.join(base.TMP, "playground", "days.jsonl"), encoding="utf-8"
        ) as f:
            self.assertEqual(len([json.loads(x) for x in f if x.strip()]), 2)

    def test_with_no_day_to_deal_play_leads_to_trials(self):
        os.remove(simulator_rounds.INDEX())
        day_playground._cache["key"] = None
        self.assertEqual(self.raw("/play"), (302, "/trials"))
        status, body = self.api.call("GET", "/api/playground/day")
        self.assertEqual((status, body["code"]), (409, "no_day"))

    def test_a_mark_is_saved_and_read_back_by_its_day_only(self):
        frm = "2024-03-04T23:00Z"
        t = readable_days.midnight("2024-03-05") + 9 * 3600000
        status, body = self.api.call(
            "POST",
            "/api/playground/marks",
            {
                "coin": "BTC",
                "from": frm,
                "moment": t,
                "tf": "5m",
                "note": "London takes the Asia low",
            },
        )
        self.assertEqual(status, 200)
        status, body = self.api.call(
            "GET", "/api/playground/marks?coin=BTC&from=" + frm
        )
        self.assertEqual(
            [m["note"] for m in body["marks"]], ["London takes the Asia low"]
        )
        status, body = self.api.call(
            "GET", "/api/playground/marks?coin=ETH&from=" + frm
        )
        self.assertEqual(body["marks"], [])

    def test_a_mark_outside_its_day_or_of_another_market_is_refused(self):
        frm = "2024-03-04T23:00Z"
        late = readable_days.midnight("2024-03-06") + 60000
        for body in (
            {"coin": "BTC", "from": frm, "moment": late},
            {"coin": "PEPE", "from": frm, "moment": late - 3600000},
            {"coin": "BTC", "from": "nope", "moment": 1},
        ):
            status, _ = self.api.call("POST", "/api/playground/marks", body)
            self.assertEqual(status, 400, body)

    def test_where_he_is_is_said_and_read_back(self):
        frm = "2024-03-04T23:00Z"
        t = readable_days.midnight("2024-03-05") + 9 * 3600000
        status, body = self.api.call(
            "POST",
            "/api/playground/where",
            {"coin": "BTC", "from": frm, "moment": t, "tf": "15m"},
        )
        self.assertEqual(status, 200)
        status, body = self.api.call("GET", "/api/playground/where")
        self.assertEqual(
            (body["coin"], body["date"], body["moment"], body["tf"]),
            ("BTC", "2024-03-05", t, "15m"),
        )
        status, _ = self.api.call(
            "POST", "/api/playground/where", {"coin": "PEPE", "from": frm, "moment": t}
        )
        self.assertEqual(status, 400)

    def test_his_drawings_stay_with_the_day_and_the_skills_are_apart(self):
        frm = "2024-03-04T23:00Z"
        t = readable_days.midnight("2024-03-05") + 9 * 3600000
        mine = [
            {
                "id": "rect-1",
                "tool": "rect",
                "points": [{"t": t, "p": 1}, {"t": t + 60000, "p": 2}],
            }
        ]
        status, _ = self.api.call(
            "POST",
            "/api/playground/drawings",
            {"coin": "BTC", "from": frm, "drawings": mine},
        )
        self.assertEqual(status, 200)
        day_playground.save_skill(
            "BTC",
            "2024-03-05",
            [
                {
                    "id": "skill-1",
                    "tool": "horzray",
                    "points": [{"t": t, "p": 3}],
                    "at": t,
                }
            ],
        )
        status, body = self.api.call(
            "GET", "/api/playground/drawings?coin=BTC&from=" + frm
        )
        self.assertEqual([d["id"] for d in body["mine"]], ["rect-1"])
        self.assertEqual([d["id"] for d in body["skill"]], ["skill-1"])
        status, body = self.api.call(
            "GET", "/api/playground/drawings?coin=ETH&from=" + frm
        )
        self.assertEqual(body, {"skill": [], "mine": []})
        for bad in (
            [{"tool": "laser", "points": [{"t": t, "p": 1}]}],
            [{"tool": "rect", "points": "x"}],
            "nope",
        ):
            status, _ = self.api.call(
                "POST",
                "/api/playground/drawings",
                {"coin": "BTC", "from": frm, "drawings": bad},
            )
            self.assertEqual(status, 400, bad)

    def test_a_drawing_of_weeks_back_is_read_by_its_own_date(self):
        # his weekly zone from 2022 on a day of 2024 read "01:00 the day before" (22 Dec 2026)
        import importlib.util

        spec = importlib.util.spec_from_file_location(
            "playground_tool",
            os.path.join(os.path.dirname(__file__), "..", "tools", "playground.py"),
        )
        tool = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(tool)
        day = "2024-01-19"
        start = readable_days.midnight(day)
        self.assertEqual(tool.clock(start + 13 * 3600000, day), "13:00")
        self.assertEqual(tool.clock(start - 3600000, day), "23:00 the day before")
        self.assertEqual(tool.clock(start + 25 * 3600000, day), "01:00 the day after")
        self.assertEqual(
            tool.clock(readable_days.midnight("2022-03-28") + 3600000, day),
            "2022-03-28 01:00",
        )
        self.assertEqual(
            tool.clock(readable_days.midnight("2024-01-25"), day), "2024-01-25 00:00"
        )

    def test_the_skill_draws_on_his_day_in_berlin_time(self):
        import contextlib
        import importlib.util
        import io
        import tempfile

        spec = importlib.util.spec_from_file_location(
            "playground_tool",
            os.path.join(os.path.dirname(__file__), "..", "tools", "playground.py"),
        )
        tool = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(tool)
        frm = "2024-03-04T23:00Z"
        nine = readable_days.midnight("2024-03-05") + 9 * 3600000
        self.api.call(
            "POST",
            "/api/playground/where",
            {"coin": "BTC", "from": frm, "moment": nine, "tf": "5m"},
        )
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as f:
            json.dump(
                {
                    "drawings": [
                        {
                            "tool": "long",
                            "points": [
                                {"t": "09:00", "p": 100},
                                {"t": "09:00", "p": 99},
                                {"t": "09:00", "p": 102},
                            ],
                            "at": "09:05",
                        }
                    ]
                },
                f,
            )
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                tool.main(["draw", f.name])
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                tool.main(["where"])
        finally:
            os.unlink(f.name)
        got = day_playground.drawings("BTC", frm)["skill"]
        self.assertEqual(got[0]["points"][0]["t"], nine)
        self.assertEqual(got[0]["at"], nine + 5 * 60000)
        self.assertIn("BTC, 2024-03-05 (Tuesday), 5m, at 09:00 Berlin", out.getvalue())
        # at 09:00 it is not on his chart yet, so where only counts it. At 09:05 it is
        self.assertIn("1 drawing lies after this moment.", out.getvalue())
        self.assertNotIn("102.0", out.getvalue())
        self.api.call(
            "POST",
            "/api/playground/where",
            {"coin": "BTC", "from": frm, "moment": nine + 5 * 60000, "tf": "5m"},
        )
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            tool.main(["where"])
        self.assertIn(
            "long at 09:00: entry 100.0, stop 99.0, target 102.0 (2.00R), shown from 09:05",
            out.getvalue(),
        )

    def test_two_pages_on_one_day_never_write_over_each_other(self):
        frm = "2024-03-06T23:00Z"  # a day no other test draws on
        t = readable_days.midnight("2024-03-07") + 9 * 3600000
        ray = lambda i, p: {"id": i, "tool": "horzray", "points": [{"t": t, "p": p}]}  # noqa: E731
        call = lambda body: self.api.call(  # noqa: E731
            "POST",
            "/api/playground/drawings",
            dict({"coin": "BTC", "from": frm}, **body),
        )
        call({"put": [ray("a", 1)], "drop": []})  # page one
        status, body = call(
            {"put": [ray("b", 2)], "drop": []}
        )  # page two, which never saw "a"
        self.assertEqual([d["id"] for d in body["drawings"]], ["a", "b"])
        status, body = call(
            {"put": [ray("a", 5)], "drop": ["b"]}
        )  # "a" moved, "b" taken away
        self.assertEqual(body["drawings"], [ray("a", 5)])
        for bad in (
            {"put": [{"tool": "horzray", "points": [{"t": t, "p": 1}]}]},
            {"drop": "b"},
        ):
            status, _ = call(bad)
            self.assertEqual(status, 400, bad)


if __name__ == "__main__":
    import unittest

    unittest.main()
