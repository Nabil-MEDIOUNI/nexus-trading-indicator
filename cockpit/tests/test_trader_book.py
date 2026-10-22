"""D177, the trader's book: a trade is taken when its coin is free, the day's losses plus the open risk plus its own stay inside
the day's budget, and the account minus that risk stays over its floor; the risk halves under the brake; of the forming trades
that fit, the best one per coin and as many as the day's room holds are next."""

import unittest

import test_server as base  # noqa: F401  (the shared server setup first, never the real cockpit/data)

import trader_book as TB

M = 60000
DAY0 = (
    1792000000000 - (1792000000000 - TB.PROP_DAY) % TB.DAY + 60 * M
)  # an hour into a prop day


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
        # at 23 minutes: 0.5 lost (BTC), 1.5 open (SOL, XRP, ADA): the day is full
        self.assertEqual(
            [b["marks"][r["id"]]["book"] for r in rows],
            [True, True, True, True, True, False],
        )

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
        )  # six losses fit the 3% day (-3.0, the brake on), the next risks 0.25: -3.25
        self.assertEqual(floor["marks"][later["id"]]["why"]["code"], "floor")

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


if __name__ == "__main__":
    unittest.main()
