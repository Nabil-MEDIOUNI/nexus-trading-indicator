"""Price alerts (D143, Part 2 of the edge program): the trader sets an alert at a price on a coin with a name, lists, edits and
deletes them, and the page marks one fired when the live price crosses it. The store is one file, `data/alerts.json`, per coin
by its coin field. Run with: npm run test:server"""

import os
import unittest

import test_server as base  # the shared server setup (never the real cockpit/data)

server = base.server


class Alerts(base.ServerCase):
    def setUp(self):
        super().setUp()
        path = os.path.join(server.JOURNAL_DIR, "alerts.json")
        if os.path.exists(path):
            os.remove(path)

    def post(self, path, body):
        return self.api.call("POST", path, body)

    def listed(self):
        return self.api.call("GET", "/api/alerts")[1]["alerts"]

    def test_set_list_edit_delete(self):
        status, got = self.post(
            "/api/alerts", {"coin": "SOL", "price": 121.5, "name": "Asia high"}
        )
        self.assertEqual(status, 200)
        a = got["alert"]
        self.assertEqual(
            (a["coin"], a["price"], a["name"], a["firedAt"]),
            ("SOL", 121.5, "Asia high", None),
        )
        self.assertTrue(a["id"])
        self.assertEqual([x["id"] for x in self.listed()], [a["id"]])
        # edit: the same id, a new price and name
        status, got = self.post(
            "/api/alerts", {"id": a["id"], "coin": "SOL", "price": 122, "name": "PDH"}
        )
        self.assertEqual(
            (status, got["alert"]["price"], got["alert"]["name"]), (200, 122, "PDH")
        )
        self.assertEqual(len(self.listed()), 1)
        # fired: the page says when and at what price
        status, got = self.post(
            "/api/alerts/fired", {"id": a["id"], "at": 1792000000000, "price": 122.01}
        )
        self.assertEqual(
            (status, got["alert"]["firedAt"], got["alert"]["firedPrice"]),
            (200, 1792000000000, 122.01),
        )
        # delete
        status, _ = self.post("/api/alerts/delete", {"id": a["id"]})
        self.assertEqual(status, 200)
        self.assertEqual(self.listed(), [])

    def test_a_bad_alert_is_refused_and_the_text_is_plain(self):
        self.assertEqual(
            self.post("/api/alerts", {"coin": "XYZ", "price": 1, "name": "x"})[0], 400
        )
        self.assertEqual(
            self.post("/api/alerts", {"coin": "SOL", "price": -1, "name": "x"})[0], 400
        )
        self.assertEqual(
            self.post("/api/alerts", {"coin": "SOL", "price": "abc", "name": "x"})[0],
            400,
        )
        status, got = self.post(
            "/api/alerts", {"coin": "SOL", "price": 100, "name": "a - b; c"}
        )
        self.assertEqual(status, 200)
        self.assertNotRegex(
            got["alert"]["name"], r";| - "
        )  # D105: no dash as punctuation, no semicolon shown
        self.assertEqual(self.post("/api/alerts/delete", {"id": "nope"})[0], 404)
        self.assertEqual(
            self.post("/api/alerts/fired", {"id": "nope", "at": 1, "price": 1})[0], 404
        )

    def test_at_most_two_hundred_alerts(self):
        for k in range(200):
            self.assertEqual(
                self.post(
                    "/api/alerts", {"coin": "BTC", "price": 1000 + k, "name": ""}
                )[0],
                200,
            )
        self.assertEqual(
            self.post("/api/alerts", {"coin": "BTC", "price": 5000, "name": ""})[0], 400
        )


if __name__ == "__main__":
    unittest.main()
