"""The account: every trade the system entered is played in entry order against the firm's three limits, the target
that passes the account, its static floor and its daily loss limit. Nothing else decides: no limit of the trader's own, no
cap on open trades, no brake."""

import unittest

import test_server as base  # noqa: F401  (the shared server setup first, never the real cockpit/data)

import trader_book as TB

M = 60000
DAY0 = (
    TB.firm_day_start(1792000000000) + 60 * M
)  # an hour into a firm's day (from 00:30 UTC)


def t(i, coin, start, R=None, end=None, side=1):
    o = DAY0 + start * M
    return {
        "id": f"live|{coin}|L{i}|{o}|{side}",
        "coin": coin,
        "side": side,
        "orderAt": o,
        "entry": 1.0,
        "result": {"R": R, "at": DAY0 + end * M} if R is not None else None,
        "live": {"state": "closed" if R is not None else "active"},
    }


def forming(i, coin, setup="A, x"):
    return {
        "id": f"live|{coin}|forming|{i}|1|{setup}",
        "coin": coin,
        "side": 1,
        "setup": setup,
        "orderAt": DAY0,
        "plan": {"expected": True, "entry": 1, "stop": 0.99, "target": 1.015},
        "live": {"state": "forming"},
    }


ONE = {"riskPct": 1.0}
LATE = DAY0 + 200 * M  # later the same day, after every trade of a test closed


class EveryTradeIsPlayed(unittest.TestCase):
    """The trader, 2026-11-17: "keep only the firm's limits". The account takes every trade it is given."""

    def test_trades_open_together_on_one_coin_and_after_a_losing_day_are_all_in(self):
        rows = [
            t(1, "BTC", 0, -1, 30),
            t(2, "BTC", 5, -1, 40),  # the same coin, while the first runs
            t(3, "ETH", 6),  # a third open at once
            t(4, "SOL", 50),  # after two losses today
            t(5, "XRP", 60),
        ]
        b = TB.book(rows, ONE)
        self.assertEqual(
            [b["marks"][r["id"]]["book"] for r in rows], [True] * 5, b["marks"]
        )
        self.assertTrue(all(b["marks"][r["id"]]["risk"] == 1.0 for r in rows))
        self.assertEqual(b["state"]["taken"], 5)
        self.assertEqual(b["state"]["open"], 3)
        self.assertEqual(b["state"]["equityPct"], -2.0)
        self.assertEqual(b["state"]["today"]["resultPct"], -2.0)

    def test_the_risk_is_the_settings_and_never_halves(self):
        rows = [t(i, "BTC", i * 30, -1, i * 30 + 10) for i in range(5)]
        b = TB.book(rows + [t(9, "ETH", 200)], {"riskPct": 0.5})
        self.assertEqual({m["risk"] for m in b["marks"].values()}, {0.5})
        self.assertEqual(b["state"]["equityPct"], -2.5)
        self.assertEqual(b["state"]["riskPct"], 0.5)

    def test_the_state_holds_the_firms_numbers_and_no_limit_of_the_trader(self):
        b = TB.book([t(1, "BTC", 0)], ONE)
        st = b["state"]
        self.assertEqual(
            (st["targetPct"], st["floorPct"], st["dayLossPct"]), (10.0, -6.0, 3.0)
        )
        for gone in ("brake", "".join(("max", "Open"))):
            self.assertNotIn(gone, st)
        self.assertEqual(
            sorted(st["today"]),
            [
                "dayStart",
                "firmDayStart",
                "firmNextDay",
                "lostPct",
                "nextDay",
                "resultPct",
            ],
        )

    def test_old_settings_keys_are_ignored(self):
        old = {
            "riskPct": 1.0,
            "".join(("dayBudget", "Pct")): 0.1,
            "".join(("max", "Open")): 1,
            "brakeAtPct": -1,
            "brakeRiskPct": 0.1,
            "hardDayPct": 0.1,  # the daily loss limit's old name: only dayLossPct is read
        }
        rows = [t(1, "BTC", 0, -1, 30), t(2, "ETH", 5), t(3, "SOL", 40)]
        b = TB.book(rows, old)
        self.assertEqual([b["marks"][r["id"]]["book"] for r in rows], [True] * 3)
        self.assertEqual(
            TB.settings(old),
            {"riskPct": 1.0, "floorPct": -6.0, "targetPct": 10.0, "dayLossPct": 3.0},
        )

    def test_every_forming_trade_with_a_position_is_next(self):
        wide = dict(forming(3, "SOL"), plan={"expected": True, "wide": True})
        bare = dict(forming(4, "XRP"), plan={"level": 1.0})
        rows = [t(1, "BTC", 0), forming(1, "BTC"), forming(2, "ETH"), wide, bare]
        b = TB.book(rows, ONE, now=DAY0 + 20 * M)
        # each names the account it would go to: one account, so the first
        acct = {"account": 1, "slot": 1, "accountId": "1.1"}
        self.assertEqual(b["marks"][rows[1]["id"]], dict(book="next", risk=1.0, **acct))
        self.assertEqual(b["marks"][rows[2]["id"]], dict(book="next", risk=1.0, **acct))
        self.assertNotIn(wide["id"], b["marks"])
        self.assertNotIn(bare["id"], b["marks"])


class PassAndFloor(unittest.TestCase):
    """The firm's day from 00:30 UTC, an account that reaches its target or its floor closed and the next one started at
    that minute."""

    def test_the_firms_day_turns_at_00_30_utc(self):
        # Kraken's program rules, read 20 December 2026: "This calculation takes place every day at 12:30AM/0030 UTC"
        turn = TB.firm_day_start(DAY0) + TB.DAY  # the next 00:30 UTC
        self.assertEqual(turn % TB.DAY, 30 * M)
        self.assertEqual(TB.firm_day(turn - 1) + 1, TB.firm_day(turn))
        loss = t(1, "BTC", (turn - 30 * M - DAY0) // M, -1, (turn - 10 * M - DAY0) // M)
        nxt = t(2, "ETH", (turn + 10 * M - DAY0) // M)
        b = TB.book([loss, nxt], ONE)
        self.assertEqual(b["state"]["today"]["firmDayStart"], turn)
        self.assertEqual(b["state"]["today"]["firmNextDay"], turn + TB.DAY)
        self.assertEqual(
            b["state"]["today"]["resultPct"], 0.0
        )  # the loss is the firm's day before
        self.assertEqual(b["state"]["equityPct"], -1.0)

    def test_a_loss_after_berlin_midnight_and_before_00_30_utc_is_the_firms_day_before(
        self,
    ):
        # two losses before Berlin midnight and one after it, all before 00:30 UTC: one firm's day of 3 percent ends the
        # account. On the Berlin day they would be two days (2 and 1) and the account would go on
        turn = TB.firm_day_start(DAY0) + TB.DAY
        mid = TB.next_day(turn - 3 * 60 * M)  # the Berlin midnight before that turn
        self.assertLess(mid, turn)
        self.assertNotEqual(TB._day(mid - M), TB._day(turn - M))  # two Berlin days
        rows = [
            t(1, "BTC", (mid - 50 * M - DAY0) // M, -1, (mid - 40 * M - DAY0) // M),
            t(2, "ETH", (mid - 30 * M - DAY0) // M, -1, (mid - 20 * M - DAY0) // M),
            t(3, "SOL", (mid + 5 * M - DAY0) // M, -1, (mid + 10 * M - DAY0) // M),
        ]
        self.assertTrue(rows[2]["result"]["at"] < turn)
        b = TB.book(rows, ONE, now=turn - M)
        a0 = b["accounts"][0]
        self.assertEqual((a0["result"], a0["endedBy"]), ("failed", "dayLoss"))
        self.assertEqual(a0["end"], rows[2]["result"]["at"])

    def test_an_account_that_passes_closes_and_the_next_starts(self):
        wins = [
            t(i, f"C{i}", i * 30, 2.5, i * 30 + 10) for i in range(4)
        ]  # +2.5 each: +10 at the fourth
        later = t(9, "BTC", 5 * 30)
        b = TB.book(wins + [later], ONE)
        a = b["accounts"]
        self.assertEqual((a[0]["result"], a[0]["endedBy"]), ("passed", "target"))
        self.assertEqual(a[0]["end"], wins[3]["result"]["at"])
        self.assertEqual(len(a[0]["trades"]), 4)
        self.assertEqual(a[1]["start"], a[0]["end"])
        self.assertEqual(b["marks"][later["id"]]["account"], 2)
        self.assertEqual(b["state"]["account"], 2)
        self.assertEqual(b["state"]["equityPct"], 0.0)

    def test_an_account_that_reaches_its_floor_closes_and_the_next_starts(self):
        # six losses, one a day: at -6 the account ends, and the seventh trade is the next account's
        rows = [t(i, "BTC", i * 1440, -1, i * 1440 + 5) for i in range(9)]
        b = TB.book(rows, ONE)
        a0 = b["accounts"][0]
        self.assertEqual((a0["result"], a0["endedBy"]), ("failed", "floor"))
        self.assertEqual(a0["lowPct"], -6.0)
        self.assertEqual(len(a0["trades"]), 6)
        self.assertEqual(b["accounts"][1]["start"], rows[5]["result"]["at"])
        self.assertEqual(b["marks"][rows[6]["id"]]["account"], 2)

    def test_a_day_that_loses_the_daily_limit_ends_the_account_and_the_next_starts(
        self,
    ):
        # three losses of 1 percent in one firm's day: the day lost 3 percent of the balance it started with
        rows = [t(i, "BTC", i * 30, -1, i * 30 + 5) for i in range(5)]
        b = TB.book(rows, ONE, now=LATE)
        a0 = b["accounts"][0]
        self.assertEqual((a0["result"], a0["endedBy"]), ("failed", "dayLoss"))
        self.assertEqual(a0["equityPct"], -3.0)
        self.assertEqual(a0["end"], rows[2]["result"]["at"])
        self.assertEqual(len(a0["trades"]), 3)
        self.assertEqual(b["accounts"][1]["start"], a0["end"])
        self.assertEqual(b["marks"][rows[3]["id"]]["account"], 2)
        # the next account starts its own day at zero: two more losses do not end it
        self.assertEqual(b["state"]["account"], 2)
        self.assertEqual(b["state"]["equityPct"], -2.0)
        self.assertEqual(b["state"]["today"]["lostPct"], 2.0)

    def test_the_daily_loss_is_measured_from_the_balance_the_day_started_with(self):
        mid = (
            TB.firm_day_start(DAY0) + TB.DAY - DAY0
        ) // M  # minutes to the next 00:30 UTC
        # the day before: two losses (2 percent, under the limit). The new day: two wins, then losses
        before = [
            t(i, "BTC", mid - 200 + i * 30, -1, mid - 190 + i * 30) for i in range(2)
        ]
        wins = [
            t(10 + i, "ETH", mid + 10 + i * 30, 2, mid + 20 + i * 30) for i in range(2)
        ]
        # the day started at -2 and stands at +2: three losses bring it to -1, which is 1.02 percent under its start
        losses = [
            t(20 + i, "SOL", mid + 100 + i * 30, -1, mid + 110 + i * 30)
            for i in range(3)
        ]
        b = TB.book(before + wins + losses, ONE, now=DAY0 + (mid + 600) * M)
        self.assertEqual(len(b["accounts"]), 1)
        self.assertEqual(b["state"]["equityPct"], -1.0)
        self.assertEqual(b["state"]["today"]["lostPct"], 0.0)  # the day is up 1 point
        # two more losses: -3 against a day that started at -2 is 1.0204 percent of 98, still the same account
        more = [
            t(30 + i, "XRP", mid + 300 + i * 30, -1, mid + 310 + i * 30)
            for i in range(2)
        ]
        b = TB.book(before + wins + losses + more, ONE, now=DAY0 + (mid + 600) * M)
        self.assertEqual(len(b["accounts"]), 1)
        self.assertEqual(b["state"]["today"]["lostPct"], 1.0204)
        # a loss spread over two days never counts as one day: 2 yesterday and 2 today is the same account
        two = [
            t(40 + i, "ADA", mid + 10 + i * 30, -1, mid + 20 + i * 30) for i in range(2)
        ]
        b = TB.book(before + two, ONE, now=DAY0 + (mid + 600) * M)
        self.assertEqual(len(b["accounts"]), 1)
        self.assertEqual(b["state"]["equityPct"], -4.0)

    def test_the_daily_limit_is_the_settings_number(self):
        rows = [t(i, "BTC", i * 30, -1, i * 30 + 5) for i in range(5)]
        b = TB.book(rows, {"riskPct": 1.0, "dayLossPct": 5.0}, now=LATE)
        self.assertEqual(b["accounts"][0]["endedBy"], "dayLoss")
        self.assertEqual(len(b["accounts"][0]["trades"]), 5)
        b = TB.book(rows[:4], {"riskPct": 1.0, "dayLossPct": 5.0}, now=LATE)
        self.assertEqual(len(b["accounts"]), 1)

    def test_a_trade_still_open_when_its_account_ends_settles_into_that_account(self):
        rows = [t(i, f"C{i}", i * 30, 2.5, i * 30 + 10) for i in range(4)]
        late = t(8, "ETH", 5, -1, 500)  # entered in account 1, closed after it passed
        b = TB.book(rows + [late], ONE, now=DAY0 + 600 * M)
        self.assertEqual(b["marks"][late["id"]]["account"], 1)
        self.assertEqual(b["accounts"][0]["equityPct"], 9.0)
        self.assertEqual(b["state"]["equityPct"], 0.0)

    def test_the_book_never_changes_the_rows_it_reads(self):
        import json

        rows = [t(1, "BTC", 0, 1.5, 10), forming(2, "ETH")]
        before = json.dumps(rows, sort_keys=True)
        TB.book(rows, ONE, now=DAY0 + 20 * M)
        self.assertEqual(json.dumps(rows, sort_keys=True), before)


class TheScoutIsNeverWritten(unittest.TestCase):
    """The account only reads what the detector produced: running every reader of it leaves each of the detector's files
    byte for byte as it was."""

    def test_the_book_leaves_every_scout_file_unchanged(self):
        import hashlib
        import json
        import os
        import time

        import server

        os.makedirs(server.shared.REVIEWS_DIR, exist_ok=True)
        now = int(time.time() * 1000)
        rows = [
            dict(
                t(1, "BTC", 0, 1.5, 10),
                source="live",
                setup="A: x high or low break, y",
                tf="5m",
                kz="London",
                stop=0.99,
                target=1.015,
                touchAt=DAY0 - 30 * M,
            ),
            dict(
                forming(2, "ETH"),
                source="live",
                tf="5m",
                kz="London",
                touchAt=now - 10 * M,
            ),
        ]
        path = os.path.join(server.shared.REVIEWS_DIR, "backtest-trades.json")
        with open(path, "w", encoding="utf-8") as f:
            json.dump(rows, f)
        sdir = os.path.dirname(server.shared.SETUPS_FILE)
        os.makedirs(sdir, exist_ok=True)
        # a setups file that holds no setup archives every live trade (setup_trades.archived): one made here is taken
        # away at the end, or the tests after this one (test_live_choices) find no alert on Live
        made_setups = not os.path.exists(server.shared.SETUPS_FILE)
        if made_setups:
            with open(server.shared.SETUPS_FILE, "w", encoding="utf-8") as f:
                json.dump({"setups": []}, f)
        files = [path, server.shared.SETUPS_FILE]

        def digest():
            out = []
            for p in files:
                with open(p, "rb") as f:
                    out.append(hashlib.sha256(f.read()).hexdigest())
            return out

        before = digest()
        try:
            server.accounts_api.book_now()
            server.accounts_api.accounts_api()
            server.live_runner._brief["at"] = 0
            server.live_runner.account_brief()
            server.live_runner.day_log()
            self.assertEqual(digest(), before)
        finally:
            os.remove(path)
            if made_setups:
                os.remove(server.shared.SETUPS_FILE)


class PauseAndStartFresh(unittest.TestCase):
    """Pause stops the detector looking (open trades still settle, the paused time is never looked back over); Start fresh
    takes the forward test, the reviews, the bin and the logs away after a backup, keeps the backtest and starts a new account."""

    def test_a_paused_detector_runs_nothing_and_settles_on(self):
        import threading
        import time

        import live_detect
        import server

        calls, t = [], [2_000_000.0]
        d = live_detect.Detector(
            server.shared.COCKPIT_DIR,
            server.shared.REVIEWS_DIR,
            run=lambda since=None: calls.append("run") or {"trades": [], "errors": []},
            settle=lambda: calls.append("settle"),
            tick=0.01,
            clock=lambda: t[0],
            paused=lambda: True,
        )
        th = threading.Thread(target=d.run, daemon=True)
        th.start()
        for _ in range(30):  # ten minutes of the detector's clock, a minute a step
            t[0] += 61
            time.sleep(0.02)
        d.stop()
        th.join(2)
        self.assertNotIn("run", calls)
        self.assertIn("settle", calls)
        self.assertFalse(
            d.status()["catchingUp"], "the paused time is never looked back over"
        )

    def test_pause_is_a_setting_and_the_status_says_it(self):
        import server

        server.settings_store.set_settings({"paused": True})
        try:
            self.assertTrue(server.settings_store.load_settings()["paused"])
            self.assertTrue(server.live_runner.live_status()["paused"])
        finally:
            server.settings_store.set_settings({"paused": False})
        self.assertFalse(server.live_runner.live_status()["paused"])

    def test_start_fresh_backs_up_then_clears_the_forward_test_and_the_reviews(self):
        import json
        import os

        import server

        os.makedirs(server.shared.REVIEWS_DIR, exist_ok=True)
        rows = [
            {
                "id": "live|ALGO|a|1|1",
                "source": "live",
                "coin": "ALGO",
                "orderAt": DAY0,
                "entry": 1.0,
            },
            {
                "id": "found|ALGO|1|1",
                "source": "backtest",
                "coin": "ALGO",
                "orderAt": DAY0 - 86400000,
                "entry": 1.0,
            },
        ]
        with open(
            os.path.join(server.shared.REVIEWS_DIR, "backtest-trades.json"),
            "w",
            encoding="utf-8",
        ) as f:
            json.dump(rows, f)
        with open(
            os.path.join(server.shared.REVIEWS_DIR, "trades.json"),
            "w",
            encoding="utf-8",
        ) as f:
            json.dump([{"id": "TRADE|ALGO|x", "name": "a review"}], f)
        with open(
            os.path.join(server.shared.REVIEWS_DIR, "live-moments.jsonl"),
            "w",
            encoding="utf-8",
        ) as f:
            f.write("{}\n")
        with self.assertRaises(server.HttpError):
            server.accounts_api.start_fresh({"confirm": "yes"})
        got = server.accounts_api.start_fresh({"confirm": "start fresh"})
        self.assertEqual((got["forward"], got["reviews"]), (1, 1))
        self.assertEqual(
            [
                x["id"]
                for x in server.backtest_store.backtest_trades(
                    server.shared.REVIEWS_DIR
                )
            ],
            ["found|ALGO|1|1"],
        )
        with open(
            os.path.join(server.shared.REVIEWS_DIR, "trades.json"), encoding="utf-8"
        ) as f:
            self.assertEqual(json.load(f), [])
        self.assertFalse(
            os.path.exists(
                os.path.join(server.shared.REVIEWS_DIR, "live-moments.jsonl")
            )
        )
        for name in ("backtest-trades.json", "trades.json", "live-moments.jsonl"):
            self.assertTrue(os.path.exists(os.path.join(got["backup"], name)), name)
        self.assertEqual(
            server.settings_store.load_settings()["account"]["startAt"], got["startAt"]
        )


if __name__ == "__main__":
    unittest.main()
