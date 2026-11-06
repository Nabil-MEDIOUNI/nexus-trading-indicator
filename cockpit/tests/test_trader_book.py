"""D177, the trader's book: a trade is taken when its coin is free, the day's losses plus the open risk plus its own stay inside
the day's budget, and the account minus that risk stays over its floor; the risk halves under the brake; of the forming trades
that fit, the best one per coin and as many as the day's room holds are next."""

import unittest

import test_server as base  # noqa: F401  (the shared server setup first, never the real cockpit/data)

import trader_book as TB

M = 60000
DAY0 = (
    TB.day_start(1792000000000) + 60 * M
)  # an hour into a day (D179: from midnight Berlin time)


def t(i, coin, start, R=None, end=None, side=1):
    o = DAY0 + start * M
    return {
        "id": f"live|{coin}|autopsy|L{i}|{o}|{side}",
        "coin": coin,
        "side": side,
        "orderAt": o,
        "entry": 1.0,
        "result": {"R": R, "at": DAY0 + end * M} if R is not None else None,
        "live": {"state": "closed" if R is not None else "active"},
    }


def forming(i, coin, setup="A, x"):
    return {
        "id": f"live|{coin}|autopsy-forming|{i}|1|{setup}",
        "coin": coin,
        "side": 1,
        "setup": setup,
        "orderAt": DAY0,
        "plan": {"expected": True, "entry": 1, "stop": 0.99, "target": 1.015},
        "live": {"state": "forming"},
    }


CFG = {
    "riskPct": 0.5,
    "dayBudgetPct": 2.0,
    "maxOpen": 10,
}  # several open, the budget decides


class Budget(unittest.TestCase):
    def test_open_trades_at_their_stops_fill_the_day(self):
        rows = [t(i, c, i) for i, c in enumerate(["BTC", "ETH", "SOL", "XRP", "ADA"])]
        b = TB.book(rows, CFG)
        self.assertEqual(
            [b["marks"][r["id"]]["book"] for r in rows], [True, True, True, True, False]
        )
        self.assertEqual(b["marks"][rows[4]["id"]]["why"]["code"], "budget")

    def test_a_closed_loss_counts_against_the_day_and_a_closed_win_frees_its_place(
        self,
    ):
        rows = [
            t(1, "BTC", 0, -1, 10),
            t(2, "ETH", 1, 1.5, 11),
            t(3, "SOL", 20),
            t(4, "XRP", 21),
            t(5, "ADA", 22),
            t(6, "DOT", 23),
        ]
        b = TB.book(rows, CFG)
        # D179: the day's loss is net: BTC lost 0.5, ETH won 0.75, the day is up; at 23 minutes 1.5 open (SOL, XRP, ADA)
        # and DOT's 0.5 fill the 2 percent exactly
        self.assertEqual(
            [b["marks"][r["id"]]["book"] for r in rows],
            [True, True, True, True, True, True],
        )
        rows.append(t(7, "LINK", 24))
        b = TB.book(rows, CFG)
        self.assertEqual(b["marks"][rows[-1]["id"]]["why"]["code"], "budget")

    def test_one_trade_per_coin_until_it_closes(self):
        rows = [t(1, "BTC", 0, 1.5, 30), t(2, "BTC", 10), t(3, "BTC", 40)]
        b = TB.book(rows, CFG)
        self.assertEqual(b["marks"][rows[1]["id"]]["why"]["code"], "coin")
        self.assertTrue(b["marks"][rows[2]["id"]]["book"])

    def test_a_skipped_trade_takes_no_place(self):
        rows = [
            t(i, c, i) for i, c in enumerate(["BTC", "ETH", "SOL", "XRP", "ADA"])
        ] + [t(9, "ADA", 6)]  # one a minute: same-minute trades go in by id
        b = TB.book(rows, CFG)
        self.assertEqual(
            b["marks"][rows[5]["id"]]["why"]["code"],
            "budget",
            "ADA was skipped, it holds no coin",
        )


class Account(unittest.TestCase):
    def test_the_brake_halves_the_risk_and_the_floor_stops_new_trades(self):
        losses = [
            t(i, f"C{i}", i * 60, -1, i * 60 + 1) for i in range(7)
        ]  # 7 losses of 0.5: -3.5, past the brake of -3
        later = t(99, "BTC", 2 * 24 * 60)
        b = TB.book(losses + [later], dict(CFG, dayBudgetPct=3.0))
        self.assertEqual(b["marks"][later["id"]]["risk"], 0.25)
        self.assertTrue(b["state"]["brake"])
        floor = TB.book(
            losses + [later], dict(CFG, dayBudgetPct=3.0, floorPct=-3.2)
        )  # six losses fit the 3% day (-3.0, the brake on): 0.2 is left above the floor, so the next risks 0.2, never past it
        self.assertEqual(floor["marks"][later["id"]]["risk"], 0.2)

    def test_the_state_says_the_room_left_today(self):
        rows = [t(1, "BTC", 0), t(2, "ETH", 1)]
        s = TB.book(rows, CFG, now=DAY0 + 5 * M)["state"]
        self.assertEqual(
            (s["today"]["openRiskPct"], s["today"]["leftPct"], s["today"]["canTake"]),
            (1.0, 1.0, 2),
        )


class Next(unittest.TestCase):
    def test_the_best_forming_trade_per_coin_and_only_as_many_as_the_room(self):
        rows = [t(1, "BTC", 0), t(2, "ETH", 1), t(3, "SOL", 2)]  # 1.5 open: room for 1
        f1, f2, f3 = (
            forming(1, "XRP", "B, x"),
            forming(2, "XRP", "A, x"),
            forming(3, "ADA", "C, x"),
        )
        rank = lambda f: str(f.get("setup"))  # noqa: E731  A before B before C
        b = TB.book(rows + [f1, f2, f3], CFG, now=DAY0 + 5 * M, rank=rank)
        self.assertEqual(b["marks"][f2["id"]]["book"], "next")
        self.assertEqual(b["marks"][f1["id"]]["why"]["code"], "better")
        self.assertEqual(b["marks"][f3["id"]]["why"]["code"], "room")

    def test_a_wide_or_positionless_forming_trade_is_never_next(self):
        f = forming(1, "XRP")
        f["plan"]["wide"] = True
        self.assertNotIn(f["id"], TB.book([f], CFG, now=DAY0)["marks"])


class OneAtATime(unittest.TestCase):
    """The trader (2026-10-22): one trade open at a time, the next only after it closes."""

    ONE = {"riskPct": 1.0, "dayBudgetPct": 1.0, "maxOpen": 1}

    def test_a_second_trade_waits_until_the_first_closes(self):
        rows = [t(1, "BTC", 0, 1.5, 30), t(2, "ETH", 10), t(3, "SOL", 40)]
        b = TB.book(rows, dict(self.ONE, dayBudgetPct=3.0))
        self.assertEqual(b["marks"][rows[1]["id"]]["why"]["code"], "open")
        self.assertTrue(b["marks"][rows[2]["id"]]["book"])

    def test_forming_trades_come_after_the_open_trade(self):
        rows = [t(1, "BTC", 0)]
        fs = [
            forming(i, c, f"{k}, x")
            for i, (c, k) in enumerate(
                [("ETH", "A"), ("SOL", "B"), ("XRP", "C"), ("ADA", "D"), ("ETH", "E")]
            )
        ]
        rank = lambda f: str(f.get("setup"))  # noqa: E731
        b = TB.book(rows + fs, self.ONE, now=DAY0 + 5 * M, rank=rank)
        marks = [b["marks"][f["id"]]["book"] for f in fs]
        self.assertEqual(marks, ["after", "after", "after", False, False])
        self.assertEqual((b["state"]["open"], b["state"]["today"]["canTake"]), (1, 0))

    def test_with_no_trade_open_the_best_forming_trade_is_next(self):
        fs = [forming(1, "ETH", "B, x"), forming(2, "SOL", "A, x")]
        b = TB.book(fs, self.ONE, now=DAY0, rank=lambda f: str(f.get("setup")))
        self.assertEqual([b["marks"][f["id"]]["book"] for f in fs], [False, "next"])
        self.assertEqual(b["marks"][fs[0]["id"]]["why"]["code"], "room")

    def test_after_a_loss_the_day_is_done(self):
        rows = [t(1, "BTC", 0, -1, 10)]
        f = forming(1, "ETH")
        b = TB.book(rows + [f], self.ONE, now=DAY0 + 20 * M)
        self.assertEqual(b["marks"][f["id"]]["why"]["code"], "budget")
        self.assertTrue(b["state"]["today"]["stopped"])


class TheAccountGuard(unittest.TestCase):
    """D179: the day from midnight Berlin, the day's loss net of the balance it started with, an account that passes or touches
    its floor closed and the next one started at that minute, the floor never crossed."""

    ONE = {"riskPct": 1.0, "dayBudgetPct": 1.0, "maxOpen": 1, "brakeAtPct": -99}

    def test_the_day_starts_at_midnight_berlin(self):
        mid = TB.next_day(DAY0)  # the next midnight in Berlin
        self.assertEqual(TB._day(mid - 1) + 1, TB._day(mid))
        # a loss closed at 23:50 Berlin stops that day; a trade at 00:10 Berlin the next day fits
        loss = t(1, "BTC", (mid - 30 * M - DAY0) // M, -1, (mid - 10 * M - DAY0) // M)
        nxt = t(2, "ETH", (mid + 10 * M - DAY0) // M)
        b = TB.book([loss, nxt], self.ONE)
        self.assertTrue(b["marks"][nxt["id"]]["book"])
        late = t(3, "SOL", (mid - 5 * M - DAY0) // M)
        b = TB.book([loss, late], self.ONE)
        self.assertEqual(b["marks"][late["id"]]["why"]["code"], "budget")

    def test_a_win_then_a_loss_leaves_the_day_open(self):
        rows = [t(1, "BTC", 0, 1.5, 10), t(2, "ETH", 20, -1, 30), t(3, "SOL", 40)]
        b = TB.book(rows, self.ONE)
        self.assertTrue(
            b["marks"][rows[2]["id"]]["book"], "the day is up 0.5: not stopped"
        )

    def test_an_account_that_passes_closes_and_the_next_starts(self):
        wins = [
            t(i, f"C{i}", i * 30, 2.5, i * 30 + 10) for i in range(4)
        ]  # +2.5 each: +10 at the fourth
        later = t(9, "BTC", 5 * 30)
        b = TB.book(wins + [later], dict(self.ONE, dayBudgetPct=3.0))
        a = b["accounts"]
        self.assertEqual(a[0]["result"], "passed")
        self.assertEqual(a[0]["end"], wins[3]["result"]["at"])
        self.assertEqual(len(a[0]["trades"]), 4)
        self.assertEqual(a[1]["start"], a[0]["end"])
        self.assertEqual(b["marks"][later["id"]]["account"], 2)
        self.assertEqual(b["state"]["account"], 2)
        self.assertEqual(b["state"]["equityPct"], 0.0)

    def test_the_floor_is_never_crossed_and_touching_it_starts_a_new_account(self):
        # one loss a day for nine days: at -6 the account ends, never below it
        rows = [t(i, "BTC", i * 24 * 60, -1, i * 24 * 60 + 5) for i in range(9)]
        b = TB.book(rows, self.ONE)
        a0 = b["accounts"][0]
        self.assertEqual(a0["result"], "failed")
        self.assertEqual(a0["lowPct"], -6.0)
        self.assertGreaterEqual(min(x["lowPct"] for x in b["accounts"]), -6.0)
        self.assertEqual(b["accounts"][1]["start"], rows[5]["result"]["at"])

    def test_with_less_room_than_a_risk_the_trade_risks_what_is_left_and_the_account_can_end(
        self,
    ):
        # D179, found by the stop check: the account sat at -5.5, and a 1 percent trade could
        # cross the floor: it was refused, every trade after it too, and the account froze for good
        rows = [t(i, "BTC", i * 24 * 60, -1, i * 24 * 60 + 5) for i in range(5)]
        rows.append(
            t(5, "BTC", 5 * 24 * 60, -0.5, 5 * 24 * 60 + 5)
        )  # a trade closed at half its stop: -5.5
        nxt = t(6, "ETH", 6 * 24 * 60, -1, 6 * 24 * 60 + 5)
        later = t(7, "SOL", 7 * 24 * 60)
        b = TB.book(rows + [nxt, later], self.ONE)
        self.assertEqual(
            b["marks"][nxt["id"]]["risk"], 0.5
        )  # what was left above the floor
        self.assertEqual(b["accounts"][0]["result"], "failed")
        self.assertEqual(b["accounts"][0]["lowPct"], -6.0)  # touched, never crossed
        self.assertEqual(
            b["marks"][later["id"]]["account"], 2
        )  # and a new account started

    def test_the_book_never_changes_the_rows_it_reads(self):
        import json

        rows = [t(1, "BTC", 0, 1.5, 10), forming(2, "ETH")]
        before = json.dumps(rows, sort_keys=True)
        TB.book(rows, self.ONE, now=DAY0 + 20 * M)
        self.assertEqual(json.dumps(rows, sort_keys=True), before)


class TheBestTrade(unittest.TestCase):
    """D179: the value of a candidate and the ways of choosing (best_trade.py plays them over the four years)."""

    AVG = {"p": 0.6, "winR": 1.5, "lossR": 1.0, "hours": 3.0}

    def test_a_small_lucky_record_cannot_beat_a_long_good_one(self):
        lucky = TB.value(
            {"n": 3, "won": 3, "winR": 1.5, "lossR": None, "hours": 3}, self.AVG
        )
        long = TB.value(
            {"n": 820, "won": 525, "winR": 1.5, "lossR": 1, "hours": 3}, self.AVG
        )
        self.assertLess(lucky["p"], 0.66)
        self.assertGreater(long["value"], lucky["value"])

    def test_value_is_chance_times_expected_r_over_hours(self):
        v = TB.value(
            {"n": 30, "won": 18, "winR": 1.5, "lossR": 1.0, "hours": 2},
            self.AVG,
            chance=0.5,
        )
        self.assertAlmostEqual(v["value"], 0.5 * (0.6 * 1.5 - 0.4) / 2)

    def c(self, value, rank=(0,), t=0):
        return {"value": value, "rank": rank, "t": t}

    def test_first_come_takes_by_rank_best_takes_by_value(self):
        a, b = self.c(0.1, (1,)), self.c(0.3, (2,))
        self.assertIs(TB.choose([a, b], [], "A")[1], a)
        self.assertIs(TB.choose([a, b], [], "B")[1], b)

    def test_the_waiting_rule_waits_only_for_one_clearly_worth_more(self):
        x, y_small, y_big = self.c(0.2), self.c(0.24, t=1000), self.c(0.26, t=1000)
        self.assertEqual(TB.choose([x], [y_small], "C")[0], "take")
        got = TB.choose([x], [y_big], "C", wait_min=30)
        self.assertEqual((got[0], got[1], got[2]), ("wait", y_big, 1000 + 30 * M))

    def test_nothing_entering_means_no_choice(self):
        self.assertIsNone(TB.choose([], [self.c(1.0)], "C"))

    def test_random_is_repeatable_with_its_seed(self):
        import random

        pool = [self.c(i / 10) for i in range(5)]
        a = [
            TB.choose(pool[:2], pool[2:], "D", rng=random.Random(7))[1]["value"]
            for _ in range(3)
        ]
        b = [
            TB.choose(pool[:2], pool[2:], "D", rng=random.Random(7))[1]["value"]
            for _ in range(3)
        ]
        self.assertEqual(a, b)

    def test_the_brakes(self):
        bands = {"band": 0.2, "top": 0.4}
        low, mid, top = self.c(0.1), self.c(0.3), self.c(0.5)
        self.assertTrue(TB.brake_allows(low, 2.0, "none", bands, 0))
        self.assertFalse(TB.brake_allows(low, 2.0, "gentle", bands, 0))
        self.assertTrue(TB.brake_allows(mid, 2.0, "gentle", bands, 0))
        self.assertTrue(TB.brake_allows(low, 3.5, "gentle", bands, 0))
        self.assertFalse(TB.brake_allows(mid, 2.0, "strict", bands, 0))
        self.assertTrue(TB.brake_allows(top, 2.0, "strict", bands, 0))
        self.assertFalse(
            TB.brake_allows(top, 2.0, "strict", bands, 1), "one trade a day under 3"
        )
        self.assertFalse(TB.brake_allows(low, 4.0, "strict", bands, 0))
        self.assertTrue(TB.brake_allows(mid, 4.0, "strict", bands, 0))


class TheScoutIsNeverWritten(unittest.TestCase):
    """D179: the bodyguard only reads what the scout produced: running every reader of the book leaves each scout file byte for
    byte as it was."""

    def test_the_book_leaves_every_scout_file_unchanged(self):
        import hashlib
        import json
        import os
        import time

        import server

        os.makedirs(server.LAB_DIR, exist_ok=True)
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
        path = os.path.join(server.LAB_DIR, "findings.json")
        with open(path, "w", encoding="utf-8") as f:
            json.dump(rows, f)
        sdir = os.path.dirname(server.SETUPS_FILE)
        os.makedirs(sdir, exist_ok=True)
        if not os.path.exists(server.SETUPS_FILE):
            with open(server.SETUPS_FILE, "w", encoding="utf-8") as f:
                json.dump({"setups": []}, f)
        fb = os.path.join(sdir, "family-backtest.json")
        if not os.path.exists(fb):
            with open(fb, "w", encoding="utf-8") as f:
                json.dump({"families": []}, f)
        files = [path, server.SETUPS_FILE, fb]

        def digest():
            out = []
            for p in files:
                with open(p, "rb") as f:
                    out.append(hashlib.sha256(f.read()).hexdigest())
            return out

        before = digest()
        try:
            server.book_now()
            server.accounts_api()
            server._brief["at"] = 0
            server.account_brief()
            server.day_log()
            server.watch_items(server.visible_findings())  # D179: Live's Closes today
            self.assertEqual(digest(), before)
        finally:
            os.remove(path)


class PauseAndStartFresh(unittest.TestCase):
    """D179: Pause stops the detector looking (open trades still settle, the paused time is never looked back over); Start fresh
    takes the forward test, the reviews, the bin and the logs away after a backup, keeps the backtest and starts a new account."""

    def test_a_paused_detector_runs_nothing_and_settles_on(self):
        import threading
        import time

        import live_detect
        import server

        calls, t = [], [2_000_000.0]
        d = live_detect.Detector(
            server.COCKPIT_DIR,
            server.LAB_DIR,
            run=lambda since=None: (
                calls.append("run") or {"findings": [], "errors": []}
            ),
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

        server.set_settings({"paused": True})
        try:
            self.assertTrue(server.load_settings()["paused"])
            self.assertTrue(server.live_status()["paused"])
        finally:
            server.set_settings({"paused": False})
        self.assertFalse(server.live_status()["paused"])

    def test_start_fresh_backs_up_then_clears_the_forward_test_and_the_reviews(self):
        import json
        import os

        import server

        os.makedirs(server.LAB_DIR, exist_ok=True)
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
                "source": "autopsy",
                "coin": "ALGO",
                "orderAt": DAY0 - 86400000,
                "entry": 1.0,
            },
        ]
        with open(
            os.path.join(server.LAB_DIR, "findings.json"), "w", encoding="utf-8"
        ) as f:
            json.dump(rows, f)
        with open(
            os.path.join(server.LAB_DIR, "trades.json"), "w", encoding="utf-8"
        ) as f:
            json.dump([{"id": "TRADE|ALGO|x", "name": "a review"}], f)
        with open(
            os.path.join(server.LAB_DIR, "live-moments.jsonl"), "w", encoding="utf-8"
        ) as f:
            f.write("{}\n")
        with self.assertRaises(server.HttpError):
            server.start_fresh({"confirm": "yes"})
        got = server.start_fresh({"confirm": "start fresh"})
        self.assertEqual((got["forward"], got["reviews"]), (1, 1))
        self.assertEqual(
            [x["id"] for x in server.lab_store.findings(server.LAB_DIR)],
            ["found|ALGO|1|1"],
        )
        with open(os.path.join(server.LAB_DIR, "trades.json"), encoding="utf-8") as f:
            self.assertEqual(json.load(f), [])
        self.assertFalse(
            os.path.exists(os.path.join(server.LAB_DIR, "live-moments.jsonl"))
        )
        for name in ("findings.json", "trades.json", "live-moments.jsonl"):
            self.assertTrue(os.path.exists(os.path.join(got["backup"], name)), name)
        self.assertEqual(server.load_settings()["account"]["startAt"], got["startAt"])


if __name__ == "__main__":
    unittest.main()
