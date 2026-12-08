"""Block J, alerts that arrive: an alert rings only while it is news. No alert from old candles: a setting up or an entry
rings only once its market's candles reach the 5m close of the run. No alert for a step of the past: a step from before the
last wake, or older than 15 minutes (three runs), does not ring. After a break, one summary, once, on the phone and the
computer: what ended during it, the price alerts it touched with their minute, and what stands now. Every step that does
not ring is written down with why. The table: page visible, hidden or none, a step fresh or old, candles whole or behind.
Run with: npm run test:server"""

import test_server as base  # first: the tests never touch the real cockpit/data

import itertools
import os
import tempfile
import unittest
from unittest import mock

import notify

server = base.server
MIN = 60000
T3 = 1_796_695_200_000  # Tuesday 8 December 2026, 03:00 Berlin
WAKE = T3 + 5 * 60 * MIN + 30 * MIN  # 08:30, the lid opened


def row(id="eth", coin="ETH", side=-1, k="enter", at=None, **kw):
    f = {
        "id": id,
        "coin": coin,
        "side": side,
        "setup": "Fam A",
        "entry": 2374.23,
        "stop": 2414.87,
        "target": 2307.98,
        "orderAt": at,
        "foundAt": at,
        "live": {"state": "active", "since": at},
        "book": {"book": True},
    }
    if k == "next":
        f.update(
            entry=None,
            orderAt=None,
            live={"state": "forming", "since": at},
            book={"book": "next"},
        )
    if k == "closed":
        f.update(
            result={"exit": "target", "R": 2.0, "at": at}, live={"state": "closed"}
        )
    f.update(kw)
    return f


class Steps(unittest.TestCase):
    def setUp(self):
        notify.pages_reset()
        self.now = [WAKE + 60 * MIN]
        self.behind = set()
        self.wake = {"lastWake": None, "run": None}
        self.told, self.skipped = [], []
        self.n = notify.Notifier(
            tempfile.mkdtemp(),
            send=lambda t, b, **k: self.told.append(dict(k, title=t, body=b)),
            clock=lambda: self.now[0] / 1000,
            ready=lambda coin, at: coin not in self.behind,
            wake=lambda: self.wake,
        )
        self.n.skip = lambda t, b, **k: self.skipped.append(dict(k, title=t))
        self.n.after_book([], {})  # the first run marks what is there

    def test_the_whole_table(self):
        """Page visible, hidden or none; a step fresh or old; candles whole or behind: each cell rings as it should."""
        n = 0
        for page, age, candles, k in itertools.product(
            ("visible", "hidden", "none"),
            ("fresh", "old"),
            ("whole", "behind"),
            ("next", "enter", "closed"),
        ):
            n += 1
            self.told.clear()
            self.skipped.clear()
            notify.pages_reset()
            if page in ("visible", "hidden"):
                notify.page_seen("tab", self.now[0] - 10_000)
            if page == "hidden":
                notify.page_hidden("tab")
            self.behind = {"ETH"} if candles == "behind" else set()
            at = self.now[0] - (4 * MIN if age == "fresh" else 16 * MIN)
            self.n.after_book([row(id=f"r{n}", k=k, at=at)], {})
            cell = (page, age, candles, k)
            rings = age == "fresh" and (candles == "whole" or k == "closed")
            self.assertEqual(len(self.told), 1 if rings else 0, cell)
            self.assertEqual(len(self.skipped), 0 if rings else 1, cell)
            if rings:
                self.assertEqual(self.told[0]["computer"], page != "visible", cell)
                self.assertEqual(self.told[0]["due"], self.now[0], cell)
            elif age == "old":
                self.assertEqual(
                    self.skipped[0]["why"], "It is older than 15 minutes.", cell
                )
            else:
                self.assertIn(
                    "candles do not reach the 5m close of", self.skipped[0]["why"], cell
                )

    def test_one_failed_run_does_not_silence_a_true_alert(self):
        self.n.after_book([row(k="enter", at=self.now[0] - 11 * MIN)], {})
        self.assertEqual(len(self.told), 1)

    def test_a_step_held_for_its_candles_rings_once_they_reach_the_close_and_is_written_once(
        self,
    ):
        self.behind = {"ETH"}
        f = row(k="next", at=self.now[0] - 2 * MIN)
        self.n.after_book([f], {})
        self.n.after_book([f], {})
        self.assertEqual((len(self.told), len(self.skipped)), (0, 1))
        self.behind = set()
        self.now[0] += MIN
        self.n.after_book([f], {})
        self.assertEqual(len(self.told), 1)
        self.assertEqual(self.told[0]["title"], "ETH short: setting up")

    def test_a_step_from_before_the_last_wake_does_not_ring(self):
        self.wake = {"lastWake": WAKE, "run": None}
        self.now[0] = WAKE + 3 * MIN
        self.n.after_book([row(k="enter", at=WAKE - 2 * MIN)], {})
        self.assertEqual(self.told, [])
        self.assertEqual(
            self.skipped[0]["why"], "It happened during a break. The summary names it."
        )
        self.n.after_book([row(id="b", k="enter", at=WAKE + MIN)], {})
        self.assertEqual(len(self.told), 1)

    def test_after_a_break_one_summary_on_the_phone_and_the_computer(self):
        notify.page_seen("tab")  # even with a visible page: the page shows no summary
        self.n.alerts = lambda: [
            {
                "coin": "BTC",
                "price": 80000,
                "firedAt": T3 + 70 * MIN,
            },  # 04:10, in the break
            {
                "coin": "SOL",
                "price": 120,
                "firedAt": T3 - 600 * MIN,
            },  # before the break
        ]
        self.wake = {"lastWake": WAKE, "run": {"from": T3, "to": WAKE, "final": False}}
        self.now[0] = WAKE + MIN
        btc = row(id="btc", coin="BTC", side=1, k="closed", at=T3 + 12 * MIN)  # 03:12
        eth = row(id="eth", k="enter", at=T3 + 160 * MIN)  # 05:40
        sol = row(
            id="sol", coin="SOL", side=1, k="next", at=T3 + 300 * MIN
        )  # forming since 08:00
        self.n.after_book([btc, eth, sol], {})
        self.assertEqual(
            self.told, [], "nothing rings as new while the break is read back"
        )
        self.wake = {"lastWake": WAKE, "run": {"from": T3, "to": WAKE, "final": True}}
        self.now[0] = WAKE + 6 * MIN
        self.n.after_book([btc, eth, sol], {})
        self.assertEqual(len(self.told), 1)
        s = self.told[0]
        self.assertEqual(
            (s["title"], s["kind"], s["computer"]),
            ("While you were away", "summary", True),
        )
        self.assertEqual(
            s["body"],
            "BTC long ended at +2.00R, at 03:12. BTC reached 80000 at 04:10. "
            "Now: ETH short is open since 05:40. SOL long is setting up.",
        )
        self.assertEqual(
            len(self.skipped), 3, "each step of the break written down with why"
        )
        # the run after it: no second summary, nothing rings
        self.wake = {"lastWake": WAKE, "run": None}
        self.now[0] = WAKE + 11 * MIN
        self.n.after_book([btc, eth, sol], {})
        self.assertEqual(len(self.told), 1)

    def test_a_break_with_nothing_to_say_sends_no_summary(self):
        self.wake = {"lastWake": WAKE, "run": {"from": T3, "to": WAKE, "final": True}}
        self.n.after_book([], {})
        self.assertEqual(self.told, [])


class DetectorWake(unittest.TestCase):
    """The detector keeps its last wake, and says the break a run reads back, final once the candles are complete."""

    def test_the_wake_and_the_break_a_run_reads_back(self):
        import live_detect

        d_dir = tempfile.mkdtemp()
        t = [WAKE / 1000]
        seen = []
        fresh = [False]
        d = live_detect.Detector(
            os.path.join(os.path.dirname(__file__), ".."),
            d_dir,
            run=lambda: {"trades": [], "errors": []},
            clock=lambda: t[0],
            fresh=lambda: fresh[0],
            after=lambda rows: seen.append(
                dict(notify_wake=dict(d.run_break or {}), last=d.last_wake)
            ),
        )
        self.assertEqual(d.last_wake, WAKE, "a start with no run kept is a wake")
        d.catch_tries = 1  # the keeper's wait is done
        self.assertFalse(d.catch_up())
        fresh[0] = True
        self.assertTrue(d.catch_up())
        self.assertEqual([s["notify_wake"]["final"] for s in seen], [False, True])
        self.assertEqual(seen[-1]["notify_wake"]["to"], WAKE)
        self.assertIsNone(d.run_break)
        self.assertEqual(d.last_wake, WAKE, "kept after the catch up ends")
        self.assertIsNone(d.woke_at)


class PriceAlertsOfTheBreak(unittest.TestCase):
    def setUp(self):
        server.price_alerts._write_alerts([])
        notify.pages_reset()

    def check(self, hit, now, last_wake):
        a = server.price_alerts.set_alert(
            {"coin": "BTC", "price": 80000, "name": "the high"}
        )
        server.price_alerts._write_alerts([dict(a, createdAt=T3)])
        rows = {"BTC": [[hit, 1, 80100, 79900, 1]]}
        said, skipped = [], []
        fake = mock.Mock(last_wake=last_wake, run_break=None)
        with (
            mock.patch.object(server.shared, "DETECTOR", fake),
            mock.patch.object(notify, "not_rung", lambda t, b, **k: skipped.append(k)),
        ):
            got = server.price_alerts.check_alerts(
                lambda coin, frm, to: [
                    r for r in rows.get(coin, []) if frm <= r[0] < to
                ],
                now=now,
                toast=lambda t, b, **k: said.append(k),
            )
        self.assertEqual(len(got), 1, "fired and kept fired either way")
        return said, skipped

    def test_a_price_alert_touched_during_the_break_does_not_ring(self):
        said, skipped = self.check(T3 + 70 * MIN, WAKE + MIN, WAKE)
        self.assertEqual(said, [])
        self.assertEqual(skipped[0]["due"], T3 + 70 * MIN)
        self.assertIn("during a break", skipped[0]["why"])

    def test_a_price_alert_touched_more_than_15_minutes_ago_does_not_ring(self):
        said, skipped = self.check(T3 + 10 * MIN, T3 + 30 * MIN, None)
        self.assertEqual(said, [])
        self.assertIn("more than 15 minutes", skipped[0]["why"])

    def test_a_fresh_touch_after_the_wake_rings_with_its_minute(self):
        said, skipped = self.check(WAKE + 2 * MIN, WAKE + 3 * MIN, WAKE)
        self.assertEqual((len(said), skipped), (1, []))
        self.assertEqual(said[0]["due"], WAKE + 2 * MIN)


if __name__ == "__main__":
    unittest.main()
