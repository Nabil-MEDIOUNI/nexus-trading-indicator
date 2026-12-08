"""Block J, alerts that arrive: the phone gets every alert, page or no page. The computer stays quiet only for a page that
is visible and can ring: it says so with each request of the live list (?ring=<its id>), and says at once when it becomes
hidden (POST /api/alerts/page). A hidden tab counts as no page. Run with: npm run test:server"""

import test_server as base  # first: the tests never touch the real cockpit/data

import os
import tempfile
import unittest
from unittest import mock

import notify

server = base.server
MIN = 60000
T0 = 1_792_000_000_000 - (1_792_000_000_000 % MIN)


def mine(**k):
    f = {
        "id": "eth-1",
        "coin": "ETH",
        "side": -1,
        "setup": "Fam A",
        "entry": 2374.23,
        "stop": 2414.87,
        "target": 2307.98,
        "orderAt": T0 + 50 * MIN,
        "live": {"state": "active"},
        "book": {"book": True},
    }
    f.update(k)
    return f


class Notifier(unittest.TestCase):
    def setUp(self):
        self.told = []
        notify.pages_reset()
        self.n = notify.Notifier(
            tempfile.mkdtemp(),
            send=lambda t, b, **k: self.told.append((t, k)),
            clock=lambda: (T0 + 55 * MIN) / 1000,
        )
        self.n.after_book([], {"state": {}})  # the first run marks what is there

    def test_no_page_rings_the_computer_and_the_phone(self):
        self.n.after_book([mine()], {"state": {}})
        self.assertEqual(len(self.told), 1)
        self.assertTrue(self.told[0][1]["computer"])

    def test_a_visible_page_keeps_the_computer_quiet_and_the_phone_still_hears_it(self):
        notify.page_seen("tab-1", T0 + 54 * MIN)
        self.n.after_book([mine()], {"state": {}})
        self.assertEqual(len(self.told), 1, "the phone gets every alert")
        self.assertFalse(self.told[0][1]["computer"])
        self.assertEqual(self.told[0][1]["quiet_why"], notify.QUIET_WHY)

    def test_a_page_that_became_hidden_counts_as_no_page(self):
        notify.page_seen("tab-1", T0 + 54 * MIN)
        notify.page_hidden("tab-1")
        self.n.after_book([mine()], {"state": {}})
        self.assertTrue(self.told[0][1]["computer"])

    def test_one_hidden_tab_does_not_silence_another_visible_one(self):
        notify.page_seen("tab-1", T0 + 54 * MIN)
        notify.page_seen("tab-2", T0 + 54 * MIN)
        notify.page_hidden("tab-2")
        self.assertTrue(notify.page_open(T0 + 55 * MIN))

    def test_a_page_silent_for_90_seconds_counts_as_no_page(self):
        notify.page_seen("tab-1", T0)
        self.assertTrue(notify.page_open(T0 + 89_000))
        self.assertFalse(notify.page_open(T0 + 90_000))


class PriceAlertsFiredByThePage(base.ServerCase):
    def setUp(self):
        super().setUp()
        notify.pages_reset()
        server.price_alerts._write_alerts([])

    def test_a_price_alert_the_page_fired_reaches_the_phone(self):
        a = server.price_alerts.set_alert({"coin": "SOL", "price": 121.5, "name": "x"})
        said = []
        with mock.patch.object(
            notify, "deliver", lambda t, b, **k: said.append((t, k))
        ):
            notify.page_seen("tab-1")
            self.api.call(
                "POST", "/api/alerts/fired", {"id": a["id"], "at": T0, "price": 121.5}
            )
            # fired again by a second tab: said once
            self.api.call(
                "POST", "/api/alerts/fired", {"id": a["id"], "at": T0, "price": 121.5}
            )
        self.assertEqual(len(said), 1)
        self.assertEqual(said[0][0], "SOL reached 121.5")
        self.assertEqual((said[0][1]["due"], said[0][1]["computer"]), (T0, False))


class Routes(base.ServerCase):
    def setUp(self):
        super().setUp()
        notify.pages_reset()

    def rings(self):
        return self.api.call("GET", "/api/live/status")[1]["pageRings"]

    def test_only_a_request_that_says_it_rings_keeps_the_computer_quiet(self):
        # Live, the Chart's desk and the plan read the live list too, without ringing: they never silence the computer
        self.api.call("GET", "/api/backtest/trades?live=1&brief=1")
        self.assertFalse(self.rings())
        self.api.call("GET", "/api/backtest/trades?live=1&brief=1&ring=tab-1")
        self.assertTrue(self.rings())

    def test_a_page_that_becomes_hidden_says_so_at_once(self):
        self.api.call("GET", "/api/backtest/trades?live=1&brief=1&ring=tab-1")
        status, got = self.api.call(
            "POST", "/api/alerts/page", {"page": "tab-1", "visible": False}
        )
        self.assertEqual((status, got["pageRings"]), (200, False))
        self.assertFalse(self.rings())
        self.api.call("POST", "/api/alerts/page", {"page": "tab-1", "visible": True})
        self.assertTrue(self.rings())
        self.assertEqual(self.api.call("POST", "/api/alerts/page", {})[0], 400)


class StartLine(unittest.TestCase):
    def alerts(self, env):
        with mock.patch.dict(os.environ, env):
            for k in ("NEXUS_NOTIFY", "NEXUS_NTFY_TOPIC"):
                if k not in env:
                    os.environ.pop(k, None)
            return dict(server.start_rows(1111, "source files", False, False))["Alerts"]

    def test_the_start_line_says_where_the_alerts_go(self):
        self.assertEqual(
            self.alerts({"NEXUS_NTFY_TOPIC": "secret-topic"}),
            "Windows notifications when no visible page rings them, and every alert to the phone by ntfy",
        )
        self.assertIn("no phone topic set so the phone gets nothing", self.alerts({}))
        self.assertEqual(self.alerts({"NEXUS_NOTIFY": "0"}), "off (NEXUS_NOTIFY=0)")
        self.assertNotIn(
            "secret-topic", str(server.start_rows(1111, "x", False, False))
        )


class AlertsOff(unittest.TestCase):
    def test_nexus_notify_0_sends_nothing_and_says_why(self):
        toasts = []
        with (
            mock.patch.dict(os.environ, {"NEXUS_NOTIFY": "0", "NEXUS_NTFY_TOPIC": "t"}),
            mock.patch.object(
                notify, "_run_toast", lambda env: toasts.append(env) or (True, None)
            ),
            mock.patch.object(notify, "_ntfy_post", lambda *a: toasts.append(a)),
        ):
            line = notify.deliver("x", "y", due=T0, wait=True)
        self.assertEqual(toasts, [])
        self.assertEqual([w["state"] for w in line["ways"]], ["off", "off"])
        self.assertFalse(line["rung"])


if __name__ == "__main__":
    unittest.main()
