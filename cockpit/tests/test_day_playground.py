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

    def test_the_address_of_a_day_is_berlin_midnight_to_midnight(self):
        # 2024-03-05 is winter time: Berlin 00:00 is 23:00 UTC the day before
        self.assertEqual(
            day_playground.href("BTC", "2024-03-05"),
            "/chart/BTC/5m?at=2024-03-05T00:00Z&from=2024-03-04T23:00Z&cut=2024-03-05T22:59Z&play=1",
        )
        # 2024-07-02 is summer time: two hours
        self.assertIn(
            "from=2024-07-01T22:00Z&cut=2024-07-02T21:59Z",
            day_playground.href("BTC", "2024-07-02"),
        )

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
        self.assertTrue(to.startswith("/chart/") and to.endswith("&play=1"), to)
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


if __name__ == "__main__":
    import unittest

    unittest.main()
