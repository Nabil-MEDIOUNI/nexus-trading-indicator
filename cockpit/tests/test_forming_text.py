"""The forming alert of a one-order card (autolab/questioner/forming.md). The trader, 19 Dec 2026: about 5 minutes before a
trade enters, the platform warns him that a trade is forming and names the level, the stop and the target, so he opens
Kraken and sets the limit order himself. It must be accurate and reliable.

- the alert's words, exact, the same list of strings the page is held to (fixtures/forming-text-cases.json)
- the steps it rings: set up, near (once a reading), told again when the plan moved, never for a market plan
- an order waiting and an order filled: "a limit order stands" only before the fill, the server plays a filled limit as one
- the store keeps the card's plan, and a plan read again takes its new levels with where it moved from
- the defaults from his words: the near warning at 5 minutes of travel, the phone's hours 08:00 to 22:00 Berlin
Run with: npm run test:server"""

import test_server as base  # first: the tests never touch the real cockpit/data

import json
import os
import shutil
import tempfile
import unittest
from unittest import mock

import notify
import reviews_replies
from http_utils import HttpError

server = base.server
backtest_store = server.backtest_store
settings_store = server.settings_store
HERE = os.path.dirname(os.path.abspath(__file__))
MIN = 60000
with open(
    os.path.join(HERE, "fixtures", "forming-text-cases.json"), encoding="utf-8"
) as fh:
    CASES = json.load(fh)["cases"]
FORMED = 1797687300000  # Saturday 19 December 2026, 14:35 Berlin
MIDNIGHT = 1797634800000  # its 00:00 Berlin


def card(**plan):
    p = {
        "key": "limit",
        "expected": True,
        "entry": 97250.0,
        "stop": 96900.0,
        "target": 97950.0,
        "formedAt": FORMED,
        "readAt": FORMED,
        "endsBy": FORMED + 18 * 60 * MIN + 30 * MIN,
    }
    p.update(plan)
    return {
        "id": "live|BTC|c1|" + str(FORMED),
        "coin": "BTC",
        "side": 1,
        "setup": "Pullback limit",
        "entry": None,
        "orderAt": FORMED,
        "foundAt": FORMED,
        "live": {"state": "forming", "since": p["readAt"]},
        "book": {"book": "next"},
        "plan": p,
    }


class Words(unittest.TestCase):
    def test_every_case_word_for_word_and_plain(self):
        n = 0
        for c in CASES:
            for step in ("next", "near"):
                if step not in c:
                    continue
                n += 1
                f = c["row"]
                self.assertTrue(notify.one_order(f), c["name"])
                got = [notify._said(f, step), notify._detail(f, step)]
                self.assertEqual(got, c[step], c["name"])
                for s in got:
                    self.assertEqual(reviews_replies.plain_text(s), s, c["name"])
                    self.assertNotRegex(s, r"[;\u2012-\u2015]|[Ff]ee")
        self.assertEqual(n, 7)

    def test_a_row_of_no_card_keeps_its_words(self):
        f = dict(card(), plan={"need5": 100.0})
        self.assertFalse(notify.one_order(f))
        self.assertEqual(notify._said(f, "next"), "BTC long: setting up")


class Steps(unittest.TestCase):
    def setUp(self):
        notify.pages_reset()
        self.now = [FORMED + 2 * MIN]
        self.told = []
        self.n = notify.Notifier(
            tempfile.mkdtemp(),
            send=lambda t, b, **k: self.told.append((t, b)),
            clock=lambda: self.now[0] / 1000,
            ready=lambda coin, at: True,
            wake=lambda: {"lastWake": None, "run": None},
        )
        self.n.skip = lambda *a, **k: None
        self.n.after_book([], {})

    def test_set_up_then_near_once_then_moved(self):
        self.n.after_book([card()], {})
        self.assertEqual(
            self.told[-1][0], "BTC long: set a buy limit at 97250", "it formed"
        )
        self.assertIn("2R to target. Plan formed at 14:35 Berlin", self.told[-1][1])
        near = card(nearAt=FORMED + 30 * MIN, nearMin=4.0, nearPrice=97300.0)
        self.now[0] = FORMED + 31 * MIN
        self.n.after_book([near], {})
        self.n.after_book([near], {})
        self.assertEqual(len(self.told), 2, "near is told once")
        self.assertEqual(
            self.told[-1][0], "BTC long: price near the buy limit at 97250"
        )
        self.assertTrue(
            self.told[-1][1].startswith("Price 97300 is about 4 minutes away.")
        )
        # the next day the plan is read again at a new level: told again, with where it moved from
        day2 = FORMED + 18 * 60 * MIN + 30 * MIN
        moved = card(
            entry=97400.0, stop=97000.0, target=98200.0, readAt=day2, movedFrom=97250.0
        )
        self.now[0] = day2 + MIN
        self.n.after_book([moved], {})
        self.assertEqual(self.told[-1][0], "BTC long: set a buy limit at 97400")
        self.assertTrue(
            self.told[-1][1].startswith("Plan moved from 97250 to 97400. Stop 97000")
        )

    def test_a_plan_formed_near_is_told_once_by_its_near(self):
        self.n.after_book([card(nearAt=FORMED, nearMin=2.0, nearPrice=97280.0)], {})
        self.assertEqual(len(self.told), 1)
        self.assertEqual(self.told[0][0], "BTC long: price near the buy limit at 97250")

    def test_a_market_plan_says_nothing_before_it_enters(self):
        self.n.after_book([card(atMarket=True, nearAt=FORMED)], {})
        self.assertEqual(self.told, [])

    def test_a_limit_stands_only_before_its_fill(self):
        f = dict(
            card(), entry=97250.0, stop=96900.0, target=97950.0, book={"book": True}
        )
        waits = dict(f, live={"state": "entry", "since": FORMED})
        filled = dict(
            f, live={"state": "active", "since": FORMED + 9 * MIN, "order": "limit"}
        )
        self.assertEqual(
            notify._said(waits, "enter"), "BTC long: a limit order stands at 97250"
        )
        self.assertEqual(notify._said(filled, "enter"), "BTC long: entered at 97250")


class OrderStates(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()

    def tearDown(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def row(self, **kw):
        f = {
            "id": "live|BTC|c1|" + str(FORMED),
            "coin": "BTC",
            "tf": "5m",
            "kz": "London",
            "side": 1,
            "setup": "Pullback limit",
            "orderAt": FORMED,
            "entry": 100.0,
            "stop": 99.0,
            "target": 102.0,
            "live": {"state": "forming", "since": FORMED},
            "plan": card(entry=100.0, stop=99.0, target=102.0)["plan"],
        }
        f.update(kw)
        return f

    def stored(self):
        return backtest_store.backtest_trades(self.dir)[0]

    def test_a_filled_limit_is_played_as_a_limit_from_its_order(self):
        # the order minute opens well above the entry: a market order would be in at 100.6, the limit fills at 100.0
        rows = [
            [FORMED, 100.6, 100.7, 100.5, 100.6, 1],
            [FORMED + MIN, 100.6, 100.6, 100.3, 100.4, 1],
            [FORMED + 2 * MIN, 100.4, 100.4, 99.9, 100.1, 1],
            [FORMED + 3 * MIN, 100.1, 102.2, 100.1, 102.1, 1],
        ]
        f = self.row(
            live={"state": "active", "since": FORMED + 2 * MIN, "order": "limit"}
        )
        got = backtest_store.outcome_from_minutes(f, rows, FORMED + 4 * MIN, 0.01)
        self.assertEqual((got["exit"], got["filledAt"]), ("target", FORMED + 2 * MIN))
        self.assertAlmostEqual(got["R"], 2.0, places=6)
        market = dict(f, live={"state": "active", "since": FORMED})
        self.assertNotAlmostEqual(
            backtest_store.outcome_from_minutes(market, rows, FORMED + 4 * MIN, 0.01)[
                "R"
            ],
            2.0,
        )

    def test_the_store_keeps_the_limit_and_the_card(self):
        backtest_store.import_backtest_trades(
            self.dir,
            [
                self.row(
                    live={
                        "state": "active",
                        "since": FORMED + 2 * MIN,
                        "order": "limit",
                    }
                )
            ],
            "live",
        )
        self.assertEqual(self.stored()["live"]["order"], "limit")
        shutil.rmtree(self.dir)
        near = self.row()
        near["plan"] = dict(
            near["plan"],
            nearAt=FORMED + 5 * MIN,
            nearMin=3.5,
            nearAtr=0.4,
            nearPrice=100.2,
            atMarket=True,
        )
        backtest_store.import_backtest_trades(self.dir, [near], "live")
        p = self.stored()["plan"]
        for k in (
            "formedAt",
            "readAt",
            "endsBy",
            "nearAt",
            "nearMin",
            "nearAtr",
            "nearPrice",
            "atMarket",
        ):
            self.assertEqual(p[k], near["plan"][k], k)

    def test_the_store_keeps_the_candidates_and_the_alert_names_them(self):
        # setups/near7: one stop order a session, the coin decided at its order minute. The plan that rings carries every
        # candidate nearest first with both prices, and the alert says the coin is not decided yet
        good = [
            {"coin": "BTC", "side": 1, "buy": 100.2, "sell": 99.0},
            {"coin": "ETH", "side": -1, "buy": 3440.25, "sell": 3412.5},
        ]
        bad = [
            {"coin": "SOL", "side": 1, "buy": 99.0, "sell": 100.2},  # buy under sell
            {"coin": "XRP", "side": True, "buy": 2.1, "sell": 2.0},
            {"coin": "", "side": 1, "buy": 2.1, "sell": 2.0},
            "ADA",
        ]
        f = self.row(entry=None, stop=None, target=None)
        f["plan"] = dict(
            f["plan"],
            key="stop",
            entry=100.2,
            stop=99.0,
            target=102.6,
            decideAt=FORMED + 3 * MIN,
            candidates=good + bad,
        )
        backtest_store.import_backtest_trades(self.dir, [f], "live")
        got = self.stored()
        self.assertEqual(got["plan"]["candidates"], good)
        self.assertEqual(got["plan"]["decideAt"], FORMED + 3 * MIN)
        self.assertEqual(
            notify._said(got, "next"),
            "2 coins for one stop order at 14:38 Berlin, the coin not decided yet",
        )
        self.assertTrue(
            notify._detail(got, "next").startswith(
                "Nearest its edge now: BTC buy 100.2 or sell 99, ETH sell 3412.5 or buy 3440.25. "
                "The stop is the coin's other price, the target 2R from the fill."
            ),
            notify._detail(got, "next"),
        )
        # without the minute that decides, no candidates are kept and the alert names the one card as before
        shutil.rmtree(self.dir)
        del f["plan"]["decideAt"]
        backtest_store.import_backtest_trades(self.dir, [f], "live")
        got = self.stored()
        self.assertNotIn("candidates", got["plan"])
        self.assertEqual(notify._said(got, "next"), "BTC long: set a buy stop at 100.2")

    def test_a_plan_read_again_takes_its_new_levels_and_says_where_it_moved_from(self):
        backtest_store.import_backtest_trades(self.dir, [self.row()], "live")
        day2 = FORMED + 19 * 60 * MIN
        again = self.row(live={"state": "forming", "since": day2})
        again["plan"] = dict(
            again["plan"],
            entry=99.5,
            stop=98.2,
            target=102.1,
            readAt=day2,
            movedFrom=100.0,
        )
        backtest_store.import_backtest_trades(self.dir, [again], "live")
        x = self.stored()
        self.assertEqual(
            x["live"]["state"], "forming", "a lower stop read again does not end it"
        )
        self.assertEqual(
            (x["plan"]["entry"], x["plan"]["stop"], x["plan"]["movedFrom"]),
            (99.5, 98.2, 100.0),
        )
        # the same reading again keeps what was shown
        backtest_store.import_backtest_trades(self.dir, [again], "live")
        self.assertEqual(self.stored()["plan"]["entry"], 99.5)


class Defaults(unittest.TestCase):
    def test_his_defaults_near_at_five_minutes_and_the_phone_from_8_to_22(self):
        d = settings_store.SETTINGS_DEFAULTS
        self.assertEqual(d["near"], {"min": 5})
        self.assertEqual(d["alertHours"], {"from": "08:00", "to": "22:00"})
        with mock.patch.object(
            settings_store,
            "SETTINGS_FILE",
            os.path.join(tempfile.mkdtemp(), "settings.json"),
        ):
            got = settings_store.load_settings()
            self.assertEqual(
                (got["near"], got["alertHours"]), (d["near"], d["alertHours"])
            )
            s = settings_store.set_settings(
                {"near": {"atr": 1.5}, "alertHours": {"from": "07:30", "to": "23:00"}}
            )
            self.assertEqual(
                (s["near"], s["alertHours"]),
                ({"atr": 1.5}, {"from": "07:30", "to": "23:00"}),
            )
            s = settings_store.set_settings({"near": None, "alertHours": None})
            self.assertEqual(
                (s["near"], s["alertHours"]), (None, None), "both can be turned off"
            )
            for bad in (
                {"near": {"min": 0}},
                {"near": {"min": 5, "atr": 1}},
                {"alertHours": {"from": "8", "to": "22:00"}},
                {"alertHours": {"from": "08:00", "to": "08:00"}},
            ):
                with self.assertRaises(HttpError):
                    settings_store.set_settings(bad)

    def test_the_hours_hold_the_phone_by_the_berlin_minute(self):
        h = {"from": "08:00", "to": "22:00"}
        at = lambda hh, mm: MIDNIGHT + (hh * 60 + mm) * MIN  # noqa: E731
        self.assertEqual(notify.hm(at(1, 5)), "01:05")
        self.assertEqual(
            notify.held_outside_hours(at(3, 10), h),
            "Outside your alert hours, 08:00 to 22:00 Berlin. Kept in the list of alerts for the morning.",
        )
        self.assertIsNone(notify.held_outside_hours(at(8, 0), h))
        self.assertIsNone(notify.held_outside_hours(at(21, 59), h))
        self.assertIsNotNone(notify.held_outside_hours(at(22, 0), h))
        self.assertIsNone(
            notify.held_outside_hours(at(3, 10), None), "no hours: every hour"
        )
        night = {"from": "22:00", "to": "06:00"}
        self.assertIsNone(notify.held_outside_hours(at(23, 0), night))
        self.assertIsNotNone(notify.held_outside_hours(at(12, 0), night))

    def test_a_trade_alert_at_night_never_reaches_the_phone_and_the_line_says_so(self):
        night = MIDNIGHT + 190 * MIN  # 03:10 Berlin
        pushed = []
        with (
            mock.patch.object(
                notify,
                "phone_push",
                lambda *a, **k: (
                    pushed.append(a)
                    or {"way": "phone", "state": "sent", "at": 1, "why": None}
                ),
            ),
            mock.patch.object(notify, "windows_toast", lambda *a, **k: (True, None)),
            mock.patch.object(
                notify, "_alert_hours", lambda: {"from": "08:00", "to": "22:00"}
            ),
            mock.patch.dict(os.environ, {"NEXUS_NOTIFY": "1"}),
        ):
            line = notify.deliver(
                "BTC long: set a buy limit at 97250",
                "x",
                kind="trade",
                due=night,
                wait=True,
            )
            self.assertEqual(pushed, [])
            phone = [w for w in line["ways"] if w["way"] == "phone"][0]
            self.assertEqual(phone["state"], "held")
            self.assertIn("Outside your alert hours", phone["why"])
            day = night + 7 * 60 * MIN  # 10:10
            notify.deliver(
                "BTC long: set a buy limit at 97250",
                "x",
                kind="trade",
                due=day,
                wait=True,
            )
            self.assertEqual(len(pushed), 1, "inside the hours it rings")
            notify.deliver("Test", "x", kind="test", due=night, wait=True)
            self.assertEqual(len(pushed), 2, "the test alert always goes")


class StopEntry(unittest.TestCase):
    """NEAR7 (setups/near7): one stop order a session. Its alerts say a stop order, never a limit."""

    def row(self, **o):
        f = {
            "coin": "ETH",
            "side": -1,
            "setup": "NEAR7",
            "entry": 3412.5,
            "stop": 3440.25,
            "target": 3357.0,
            "stopEntry": True,
            "order": 3412.5,
            "live": {"state": "entry", "since": 1797687480000},
        }
        f.update(o)
        return f

    def test_an_order_that_stands_is_a_stop_order(self):
        self.assertEqual(
            notify._said(self.row(), "enter"),
            "ETH short: a stop order stands at 3412.5",
        )
        limit = self.row(stopEntry=None)
        self.assertEqual(
            notify._said(limit, "enter"), "ETH short: a limit order stands at 3412.5"
        )
        filled = self.row(live={"state": "active", "since": 1797687540000})
        self.assertEqual(notify._said(filled, "enter"), "ETH short: entered at 3412.5")

    def test_the_summary_after_a_break_names_the_order_by_its_kind(self):
        stop = notify.away_text([], [], [self.row(orderAt=None)])
        self.assertIn("ETH short has a stop order at 3412.5", stop)
        self.assertNotIn("limit", stop)
        self.assertNotIn("since", stop)  # no order time known, none made up
        limit = notify.away_text([], [], [self.row(stopEntry=None, orderAt=None)])
        self.assertIn("ETH short has a limit order at 3412.5", limit)

    def test_the_forming_card_of_a_stop_order(self):
        f = self.row(
            live={"state": "forming", "since": 1797687300000},
            plan={
                "key": "stop",
                "expected": True,
                "entry": 3412.5,
                "stop": 3440.25,
                "target": 3357.0,
            },
        )
        self.assertTrue(notify.one_order(f))
        self.assertEqual(
            notify.forming_title(f, "next"), "ETH short: set a sell stop at 3412.5"
        )


if __name__ == "__main__":
    unittest.main()
