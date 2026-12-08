"""The trader: "the application should be able to function fully without the browser": the server checks the price
alerts itself, on the newest minutes, and says a fired one with no page open."""

import test_server  # noqa: F401  (first: the tests never touch the real cockpit/data)

import unittest

import notify
import server

MIN = 60000
T0 = 1_792_000_000_000 - (1_792_000_000_000 % MIN)


class ServerChecksPriceAlerts(unittest.TestCase):
    def setUp(self):
        server.price_alerts._write_alerts([])
        notify.pages_reset()  # no page open

    def minutes(self, rows):
        return lambda coin, frm, to: [r for r in rows.get(coin, []) if frm <= r[0] < to]

    def test_a_wick_that_reaches_the_price_after_it_was_set_fires_it_once_and_says_it(
        self,
    ):
        a = server.price_alerts.set_alert(
            {"coin": "BTC", "price": 80000, "name": "the high"}
        )
        server.price_alerts._write_alerts([dict(a, createdAt=T0 + 10_000)])
        said = []
        rows = {
            "BTC": [
                [
                    T0,
                    1,
                    80100,
                    79900,
                    1,
                ],  # the minute it was set in: it reached the price, but before or as it was set
                [T0 + MIN, 1, 79990, 79800, 1],
                [T0 + 2 * MIN, 1, 80003, 79950, 1],  # the wick reaches 80000
            ]
        }
        got = server.price_alerts.check_alerts(
            self.minutes(rows),
            now=T0 + 3 * MIN,
            toast=lambda t, b, **k: said.append((t, b)),
        )
        self.assertEqual([x["id"] for x in got], [a["id"]])
        stored = server.price_alerts.load_alerts()[0]
        self.assertEqual(
            (stored["firedAt"], stored["firedBy"]), (T0 + 2 * MIN, "server")
        )
        self.assertEqual(said, [("BTC reached 80000", "the high")])
        self.assertEqual(
            server.price_alerts.check_alerts(
                self.minutes(rows),
                now=T0 + 4 * MIN,
                toast=lambda t, b, **k: said.append((t, k["computer"])),
            ),
            [],
        )
        self.assertEqual(len(said), 1, "fired once")

    def test_a_price_not_reached_waits_and_a_visible_page_rings_the_computer_itself(
        self,
    ):
        a = server.price_alerts.set_alert({"coin": "ETH", "price": 2500})
        server.price_alerts._write_alerts([dict(a, createdAt=T0)])
        said = []
        rows = {"ETH": [[T0 + MIN, 1, 2490, 2480, 1]]}
        self.assertEqual(
            server.price_alerts.check_alerts(
                self.minutes(rows),
                now=T0 + 2 * MIN,
                toast=lambda t, b, **k: said.append((t, k["computer"])),
            ),
            [],
        )
        rows["ETH"].append([T0 + 2 * MIN, 1, 2501, 2489, 1])
        notify.page_seen(
            "p1", T0 + 3 * MIN
        )  # a visible page: it rings the computer itself
        got = server.price_alerts.check_alerts(
            self.minutes(rows),
            now=T0 + 3 * MIN,
            toast=lambda t, b, **k: said.append((t, k["computer"])),
        )
        self.assertEqual(len(got), 1)
        self.assertEqual(
            said, [("ETH reached 2500", False)], "the phone still hears it"
        )


if __name__ == "__main__":
    unittest.main()
