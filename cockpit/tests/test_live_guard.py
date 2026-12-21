"""The bodyguard's own rules on what it proposes and what the account takes (live_guard.py over trader_book.py).

Every way it could propose a trade it should not, each with made up trades: a setup that has not earned its place, a day
already at -1R, a stop that would reach the firm's floor or its day line (at the halved risk too), a stale proposal, one
trade in two accounts, a trade left out taken later by the next account, 5 a day and 3 a side, one at a time, an order
outside 08:00 to 22:00 Berlin, a Berlin midnight and both clock changes, and a restart in the middle of a day. Then a
random stress run that checks every rule again from the outside."""

import datetime as dt
import random
import unittest

import test_server as base  # noqa: F401  (the shared server setup first, never the real cockpit/data)

import live_guard as LG
import trader_book as TB

M = 60000
BER = TB.BERLIN
ONE = {"riskPct": 1.0}
HIS = {
    "oneAtATime": True,
    "dayStopR": 1,
    "maxDay": 5,
    "maxSide": 3,
    "halfAtPct": -3,
    "hours": {"from": "08:00", "to": "22:00"},
}


def at(y, mo, d, h, mi=0, fold=0):
    """The minute (ms) of a Berlin wall clock time."""
    return int(dt.datetime(y, mo, d, h, mi, tzinfo=BER, fold=fold).timestamp() * 1000)


D = at(2026, 1, 14, 10)  # a Wednesday in winter, 10:00 Berlin
_n = [0]


def row(o, R=None, end=None, side=1, setup="A", coin="BTC"):
    """An entered trade ordered at minute o (ms), closed at `end` (ms) with R, or still open."""
    _n[0] += 1
    return {
        "id": f"live|{coin}|{_n[0]}|{o}",
        "coin": coin,
        "side": side,
        "setup": setup,
        "orderAt": o,
        "entry": 1.0,
        "result": {"R": R, "at": end} if R is not None else None,
        "live": {"state": "closed" if R is not None else "active"},
    }


def forming(setup="A", side=1, **plan):
    _n[0] += 1
    return {
        "id": f"live|ETH|forming|{_n[0]}",
        "coin": "ETH",
        "side": side,
        "setup": setup,
        "plan": dict({"expected": True, "entry": 1, "stop": 0.99}, **plan),
        "live": {"state": "forming"},
    }


def marks(b, rows):
    return [(b["marks"][r["id"]]["book"], b["marks"][r["id"]].get("why")) for r in rows]


class NoRulesIsTheBookAlone(unittest.TestCase):
    def test_without_rules_every_trade_is_taken_as_before(self):
        rows = [row(D, -1, D + 5 * M), row(D + M), row(D + 2 * M, setup="B")]
        self.assertEqual(LG.play(rows, ONE), TB.book(rows, ONE))
        b = LG.play(
            rows, ONE, {"fitLimits": False}
        )  # every rule off: the firm's limits only
        self.assertEqual([m for m, _ in marks(b, rows)], [True] * 3)


class Earned(unittest.TestCase):
    def test_a_setup_that_has_not_earned_its_place_is_never_proposed_or_taken(self):
        a, b_ = row(D, 1, D + 10 * M), row(D + 20 * M, 1, D + 30 * M, setup="B")
        fa, fb = forming("A"), forming("B")
        b = LG.play([a, b_, fa, fb], ONE, {"earned": ["A"]}, now=D + 40 * M)
        self.assertEqual(
            marks(b, [a, b_, fa, fb]),
            [(True, None), ("left", "earned"), ("next", None), ("left", "earned")],
        )
        self.assertEqual([t["id"] for t in b["accounts"][0]["trades"]], [a["id"]])
        # an empty list: nothing has earned its place, nothing is proposed
        b = LG.play([a, fa], ONE, {"earned": []}, now=D + 40 * M)
        self.assertEqual([m for m, _ in marks(b, [a, fa])], ["left", "left"])


class DayStop(unittest.TestCase):
    def test_a_day_at_minus_1R_proposes_nothing_more_that_day(self):
        loss = row(D, -1, D + 30 * M)
        after = row(D + 60 * M, 2, D + 90 * M)
        f = forming()
        b = LG.play([loss, after, f], ONE, HIS, now=D + 120 * M)
        self.assertEqual(marks(b, [loss, after, f])[1:], [("left", "dayStop")] * 2)
        # the next morning at 08:00 the day starts again
        nxt = row(at(2026, 1, 15, 8), 1, at(2026, 1, 15, 9))
        b = LG.play([loss, after, nxt], ONE, HIS)
        self.assertEqual(b["marks"][nxt["id"]]["book"], True)

    def test_a_part_loss_already_stops_the_day_and_a_win_first_gives_room(self):
        part = row(D, -0.3, D + 30 * M)
        nxt = row(D + 60 * M)
        b = LG.play([part, nxt], ONE, HIS)
        self.assertEqual(b["marks"][nxt["id"]]["why"], "dayStop")
        win, loss, third, fourth = (
            row(D, 1, D + 30 * M),
            row(D + 60 * M, -1, D + 90 * M),
            row(D + 120 * M, -1, D + 150 * M),
            row(D + 180 * M),
        )
        b = LG.play([win, loss, third, fourth], ONE, HIS)
        self.assertEqual(
            [m for m, _ in marks(b, [win, loss, third, fourth])],
            [True, True, True, "left"],
            "+1 then -1 is a day at 0: one more loss may still come, then the day is at -1R",
        )

    def test_the_day_stop_counts_the_risk_still_open_when_trades_may_overlap(self):
        rules = dict(HIS, oneAtATime=False)
        a, b_ = row(D), row(D + 5 * M)
        b = LG.play([a, b_], ONE, rules)
        self.assertEqual(
            b["marks"][b_["id"]]["why"], "dayStop", "two open stops are -2R together"
        )

    def test_the_day_stop_holds_across_an_account_that_ended_that_day(self):
        # five losses on five days take the balance to -5, the risk was halved from -3. The day the sixth (0.5) loss
        # comes, the account is not ended (-5.5). The day stop then stops the day
        rows = [
            row(at(2026, 1, 12 + i, 10), -1, at(2026, 1, 12 + i, 11)) for i in range(4)
        ]
        b = LG.play(rows, ONE, HIS, now=at(2026, 1, 20, 12))
        self.assertEqual(
            [b["marks"][r["id"]]["risk"] for r in rows], [1.0, 1.0, 1.0, 0.5]
        )
        self.assertEqual(b["state"]["equityPct"], -3.5)
        self.assertEqual(b["state"]["riskPct"], 0.5)


class FirmLimits(unittest.TestCase):
    def days_of_losses(self, n, R=-1):
        return [
            row(at(2026, 2, 2 + i, 10), R, at(2026, 2, 2 + i, 11)) for i in range(n)
        ]

    def test_a_stop_that_would_reach_the_floor_is_not_proposed_at_the_halved_risk(self):
        # -1 -1 -1 (full), then -0.5 five times: -5.5. A 0.5 stop more is -6.0, the floor
        rows = self.days_of_losses(8)
        b = LG.play(rows, ONE, HIS, now=at(2026, 2, 12, 9))
        self.assertEqual([b["marks"][r["id"]]["book"] for r in rows], [True] * 8)
        self.assertEqual(b["state"]["equityPct"], -5.5)
        nxt, f = row(at(2026, 2, 12, 10), -1, at(2026, 2, 12, 11)), forming()
        b = LG.play(rows + [nxt, f], ONE, HIS, now=at(2026, 2, 12, 12))
        self.assertEqual(
            marks(b, [nxt, f]), [("left", "floor"), ("left", "floor")], b["state"]
        )
        self.assertEqual(len(b["accounts"]), 1, "the account is never ended by it")
        self.assertEqual(b["state"]["equityPct"], -5.5)
        # at -5.4 a 0.5 stop is -5.9: proposed
        near = rows[:7] + [row(at(2026, 2, 9, 10), -0.8, at(2026, 2, 9, 11))]
        b = LG.play(near + [f], ONE, HIS, now=at(2026, 2, 12, 12))
        self.assertEqual(b["state"]["equityPct"], -5.4)
        self.assertEqual(b["marks"][f["id"]]["book"], "next")
        # without the halving the full 1 percent stop is checked: from -5.0 it reaches -6
        rows = self.days_of_losses(5)
        f2 = forming()
        b = LG.play(rows + [f2], ONE, dict(HIS, halfAtPct=None), now=at(2026, 2, 12, 9))
        self.assertEqual(b["marks"][f2["id"]]["why"], "floor")

    def test_a_stop_that_would_cross_the_firms_day_line_is_not_proposed(self):
        # his day stop off: two losses today are 2 percent, a third stop would be 3 percent of the day's start
        rules = dict(HIS, dayStopR=None)
        rows = [row(D + i * 30 * M, -1, D + i * 30 * M + 10 * M) for i in range(3)]
        later = D + 200 * M
        b = LG.play(rows, ONE, rules, now=later)
        self.assertEqual(
            marks(b, rows), [(True, None), (True, None), ("left", "dayLine")]
        )
        self.assertEqual(b["accounts"][0]["result"], None)
        # the book alone takes it and the firm ends the account
        self.assertEqual(
            TB.book(rows, ONE, now=later)["accounts"][0]["endedBy"], "dayLoss"
        )

    def test_the_day_line_counts_open_risk_and_a_bigger_risk(self):
        rules = {"oneAtATime": False}
        rows = [row(D), row(D + M), row(D + 2 * M)]
        b = LG.play(rows, ONE, rules)
        self.assertEqual(marks(b, rows)[2], ("left", "dayLine"))
        b = LG.play(rows[:1], {"riskPct": 3.0}, {})
        self.assertEqual(marks(b, rows[:1]), [("left", "dayLine")])

    def test_fit_limits_off_takes_it_and_the_firm_ends_the_account(self):
        rows = [row(D + i * 30 * M, -1, D + i * 30 * M + 10 * M) for i in range(3)]
        b = LG.play(rows, ONE, {"fitLimits": False}, now=D + 200 * M)
        self.assertEqual(b["accounts"][0]["endedBy"], "dayLoss")


class Stale(unittest.TestCase):
    def test_a_forming_trade_whose_order_time_passed_is_not_proposed(self):
        now = D + 60 * M
        gone = forming(endsBy=now - M)
        edge = forming(endsBy=now)
        live = forming(endsBy=now + M)
        old = dict(forming(), expiresAt=now - 5 * M)
        b = LG.play([gone, edge, live, old], ONE, HIS, now=now)
        self.assertEqual(
            marks(b, [gone, edge, live, old]),
            [("left", "stale"), ("left", "stale"), ("next", None), ("left", "stale")],
        )
        # stale is checked with any rule set, even with every other rule off
        b = LG.play([gone], ONE, {}, now=now)
        self.assertEqual(b["marks"][gone["id"]]["why"], "stale")


class OneAtATime(unittest.TestCase):
    def test_an_order_while_a_trade_is_open_is_left_and_the_exit_minute_is_free(self):
        a = row(D, 1, D + 30 * M)
        inside = row(D + 29 * M, 1, D + 40 * M)
        exact = row(D + 30 * M, 1, D + 60 * M)
        f = forming()
        b = LG.play([a, inside, exact, f], ONE, HIS, now=D + 45 * M)
        self.assertEqual(
            marks(b, [a, inside, exact, f]),
            [(True, None), ("left", "open"), (True, None), ("left", "open")],
        )
        b = LG.play([a, inside, exact, f], ONE, HIS, now=D + 61 * M)
        self.assertEqual(b["marks"][f["id"]]["book"], "next")

    def test_two_orders_of_one_minute_take_one_by_id_order(self):
        a, b_ = row(D, 1, D + 30 * M, coin="BTC"), row(D, 1, D + 30 * M, coin="ETH")
        b = LG.play([b_, a], ONE, HIS)
        took = [r for r in (a, b_) if b["marks"][r["id"]]["book"] is True]
        self.assertEqual(len(took), 1)


class Counts(unittest.TestCase):
    def test_five_a_day_and_three_a_side_counted_on_the_order_day(self):
        rules = dict(HIS, hours=None)
        sides = [1, 1, 1, 1, -1, -1, -1]
        rows = [
            row(D + i * 60 * M, 0, D + i * 60 * M + 10 * M, side=s)
            for i, s in enumerate(sides)
        ]
        b = LG.play(rows, ONE, rules)
        self.assertEqual(
            [w for _, w in marks(b, rows)],
            [None, None, None, "maxSide", None, None, "maxDay"],
        )

    def test_a_trade_that_ends_after_midnight_counts_in_the_day_it_was_ordered(self):
        rules = dict(HIS, hours=None, maxSide=None)
        late = at(2026, 1, 14, 23, 50)
        day1 = [
            row(at(2026, 1, 14, 18 + i), 0, at(2026, 1, 14, 18 + i, 30))
            for i in range(4)
        ]
        over = row(late, -1, at(2026, 1, 15, 0, 20))
        b = LG.play(day1 + [over], ONE, rules)
        self.assertTrue(b["marks"][over["id"]]["book"] is True)
        # the next day: 0 trades ordered yet, but its loss ended today: his day stop holds today
        nxt = row(at(2026, 1, 15, 1))
        b = LG.play(day1 + [over, nxt], ONE, rules)
        self.assertEqual(b["marks"][nxt["id"]]["why"], "dayStop")
        # a sixth trade the day before is over 5
        six = row(at(2026, 1, 14, 23, 55))
        b = LG.play(
            day1 + [over, six], ONE, dict(rules, oneAtATime=False, dayStopR=None)
        )
        self.assertEqual(b["marks"][six["id"]]["why"], "maxDay")


class Hours(unittest.TestCase):
    def test_orders_from_08_00_to_before_22_00_berlin(self):
        for y, mo, d in ((2026, 1, 14), (2026, 3, 29), (2026, 7, 1), (2026, 10, 25)):
            got = []
            for h, mi in ((7, 59), (8, 0), (21, 59), (22, 0)):
                r = row(at(y, mo, d, h, mi), 0, at(y, mo, d, h, mi) + M)
                got.append(LG.play([r], ONE, HIS)["marks"][r["id"]]["book"])
            self.assertEqual(got, ["left", True, True, "left"], (y, mo, d))

    def test_a_forming_trade_is_judged_at_its_order_minute(self):
        now = at(2026, 3, 29, 7, 55)  # the morning the clocks go forward
        early = forming(decideAt=at(2026, 3, 29, 8))
        plain = forming()
        b = LG.play([early, plain], ONE, HIS, now=now)
        self.assertEqual(marks(b, [early, plain]), [("next", None), ("left", "hours")])
        b = LG.play([plain], ONE, HIS, now=at(2026, 3, 29, 22))
        self.assertEqual(b["marks"][plain["id"]]["why"], "hours")

    def test_an_overnight_span_wraps(self):
        h = {"from": "22:00", "to": "02:00"}
        self.assertTrue(LG.in_hours(at(2026, 1, 14, 23), h))
        self.assertTrue(LG.in_hours(at(2026, 1, 14, 1), h))
        self.assertFalse(LG.in_hours(at(2026, 1, 14, 2), h))


class MidnightAndClockChanges(unittest.TestCase):
    def test_his_day_turns_at_berlin_midnight_on_the_long_and_the_short_day(self):
        rules = dict(HIS, hours=None)
        for y, mo, d in ((2026, 3, 28), (2026, 10, 24)):
            loss = row(at(y, mo, d, 23), -1, at(y, mo, d, 23, 30))
            before = row(at(y, mo, d, 23, 59), 1, at(y, mo, d, 23, 59) + M)
            after = row(at(y, mo, d + 1, 0, 1), 1, at(y, mo, d + 1, 0, 2))
            b = LG.play([loss, before, after], ONE, rules)
            self.assertEqual(
                [m for m, _ in marks(b, [loss, before, after])],
                [True, "left", True],
                (y, mo, d),
            )

    def test_the_hour_that_comes_twice_is_one_day(self):
        # 25 October 2026: 02:30 comes twice in Berlin. A loss in the first, an order in the second, the same day
        rules = dict(HIS, hours=None)
        first, second = at(2026, 10, 25, 2, 30, 0), at(2026, 10, 25, 2, 30, 1)
        self.assertEqual(second - first, 60 * M)
        loss, nxt = row(first, -1, first + 10 * M), row(second)
        b = LG.play([loss, nxt], ONE, rules)
        self.assertEqual(b["marks"][nxt["id"]]["why"], "dayStop")
        # 25 hours: five trades from 00:30 to 23:30 still one day
        t0 = at(2026, 10, 25, 0, 30)
        xs = [row(t0 + i * 270 * M, 0, t0 + i * 270 * M + M) for i in range(6)]
        self.assertGreater(xs[-1]["orderAt"] - t0, 22 * 60 * M)
        self.assertEqual(TB._day(xs[0]["orderAt"]), TB._day(xs[-1]["orderAt"]))
        b = LG.play(xs, ONE, dict(rules, maxSide=None))
        self.assertEqual([w for _, w in marks(b, xs)][-1], "maxDay")


class Accounts(unittest.TestCase):
    def test_a_trade_is_in_one_account_and_a_left_trade_never_in_the_next(self):
        rules = dict(HIS, fitLimits=False, dayStopR=None, halfAtPct=None)
        # six losing days end account 1 at its floor. Trade B was ordered while the last loss ran: left, and still
        # running when account 2 starts. It must never show in account 2
        rows = [
            row(at(2026, 2, 2 + i, 10), -1, at(2026, 2, 2 + i, 12)) for i in range(6)
        ]
        b_ = row(at(2026, 2, 7, 11), 2, at(2026, 2, 7, 15))
        c = row(at(2026, 2, 7, 13), 1, at(2026, 2, 7, 14))
        b = LG.play(rows + [b_, c], ONE, rules)
        a1, a2 = b["accounts"][0], b["accounts"][1]
        self.assertEqual(a1["endedBy"], "floor")
        self.assertEqual(b["marks"][b_["id"]]["why"], "open")
        ids1 = {t["id"] for t in a1["trades"]}
        ids2 = {t["id"] for t in a2["trades"]}
        self.assertFalse(ids1 & ids2)
        self.assertNotIn(b_["id"], ids1 | ids2)
        self.assertEqual(ids2, {c["id"]})
        self.assertEqual(b["marks"][c["id"]]["account"], 2)


def world(seed, days=70, per_day=9):
    """Random trades over 70 days across the spring clock change: any hour, two setups, both sides, losses of at most
    1R."""
    rnd = random.Random(seed)
    first = at(2026, 3, 1, 0)
    rows = []
    for d in range(days):
        for _ in range(rnd.randint(0, per_day)):
            o = first + d * TB.DAY + rnd.randint(0, 1439) * M
            hold = rnd.choice([5, 30, 90, 240, 600, 1500])
            R = rnd.choice([-1, -1, -1, -0.5, 0, 1, 2, 3])
            rows.append(
                row(
                    o,
                    R,
                    o + hold * M,
                    side=rnd.choice([1, -1]),
                    setup=rnd.choice(["A", "A", "B"]),
                    coin=rnd.choice(["BTC", "ETH", "SOL"]),
                )
            )
    return rows


def cut(rows, t):
    """What a server restarted at minute t knows: the trades ordered by then, a result only once its exit has passed."""
    out = []
    for r in rows:
        if r["orderAt"] > t:
            continue
        if r["result"] and r["result"]["at"] > t:
            r = dict(r, result=None, live={"state": "active"})
        out.append(r)
    return out


class Stress(unittest.TestCase):
    """Every rule checked again from the outside, on random worlds, and a restart at any minute."""

    RULES = dict(HIS, earned=["A"])

    def check(self, rows, b):
        by = {r["id"]: r for r in rows}
        took = sorted(
            (by[i] for i, m in b["marks"].items() if m["book"] is True),
            key=lambda r: (r["orderAt"], r["id"]),
        )
        acct_of = {t["id"]: a for a in b["accounts"] for t in a["trades"]}
        risk_of = {t["id"]: t["riskPct"] for a in b["accounts"] for t in a["trades"]}
        seen = set()
        for a in b["accounts"]:
            for t in a["trades"]:
                self.assertNotIn(t["id"], seen, "a trade in two accounts")
                seen.add(t["id"])
            # the firm never ends an account: no stop can reach a limit
            self.assertIn(a["endedBy"], (None, "target"), a["endedBy"])
        for i, f in enumerate(took):
            o = f["orderAt"]
            self.assertEqual(f["setup"], "A")
            self.assertTrue(LG.in_hours(o, HIS["hours"]))
            a = acct_of[f["id"]]
            mine = [
                g for g in took[:i] if acct_of[g["id"]] is a and g["result"]["at"] > o
            ]
            self.assertFalse(mine, "one at a time")
            day = TB._day(o)
            same = [g for g in took[:i] if TB._day(g["orderAt"]) == day]
            self.assertLess(len(same), 5)
            self.assertLess(len([g for g in same if g["side"] == f["side"]]), 3)
            closed = sum(
                g["result"]["R"] * risk_of[g["id"]]
                for g in took[:i]
                if g["result"]["at"] <= o and TB._day(g["result"]["at"]) == day
            )
            eq = sum(
                g["result"]["R"] * risk_of[g["id"]]
                for g in took[:i]
                if acct_of[g["id"]] is a and g["result"]["at"] <= o
            )
            r = risk_of[f["id"]]
            self.assertEqual(r, 0.5 if eq <= -3 + 1e-9 else 1.0, (eq, r))
            self.assertGreaterEqual(closed - r, -r - 1e-9, "his day stop")
            self.assertGreater(eq - r, -6 + 1e-9, "the floor")
        for i, m in b["marks"].items():
            if m["book"] == "left":
                self.assertIn(m["why"], LG.WHY)
                self.assertNotIn(i, seen)
        return took

    def test_random_worlds_keep_every_rule_and_the_book_alone_does_not(self):
        ended_alone = 0
        for seed in range(12):
            rows = world(seed)
            b = LG.play(rows, ONE, self.RULES)
            took = self.check(rows, b)
            self.assertGreater(len(took), 10, seed)
            self.assertEqual(LG.play(rows, ONE, self.RULES), b, "the same answer twice")
            alone = TB.book(rows, ONE)
            ended_alone += sum(
                a["endedBy"] in ("floor", "dayLoss") for a in alone["accounts"]
            )
        self.assertGreater(ended_alone, 0, "the worlds are dangerous without the rules")

    def test_a_restart_at_any_minute_gives_the_same_decisions_so_far(self):
        for seed in range(4):
            rows = world(100 + seed, days=30)
            full = LG.play(rows, ONE, self.RULES)
            rnd = random.Random(seed)
            for _ in range(8):
                t = rows[rnd.randrange(len(rows))]["orderAt"] + rnd.randint(0, 300) * M
                part = cut(rows, t)
                b = LG.play(part, ONE, self.RULES, now=t)
                for r in part:
                    self.assertEqual(
                        (b["marks"][r["id"]]["book"], b["marks"][r["id"]].get("why")),
                        (
                            full["marks"][r["id"]]["book"],
                            full["marks"][r["id"]].get("why"),
                        ),
                        (seed, t, r["id"]),
                    )


class Settings(unittest.TestCase):
    def test_his_rules_are_checked_and_off_by_default(self):
        import settings_store

        self.assertIsNone(settings_store.SETTINGS_DEFAULTS["guard"])
        self.assertEqual(LG.check(dict(HIS, earned=["A"])), dict(HIS, earned=["A"]))
        for bad in (
            {"maxDay": 0},
            {"maxDay": 2.5},
            {"hours": {"from": "8:00", "to": "22:00"}},
            {"halfAtPct": 3},
            {"oneAtATime": 1},
            {"brake": 1},
            {"earned": "A"},
            [],
        ):
            with self.assertRaises(ValueError, msg=bad):
                LG.check(bad)


def sized(o, entry, stop, coin="BTC", R=None, end=None):
    """An entered trade with its stop, for the size check and the widest stop."""
    return dict(row(o, R, end, coin=coin), entry=entry, stop=stop)


class SizeAndWidestStop(unittest.TestCase):
    """As the lab does (autolab/bodyguard.js): a stop further than his widest is no trade, and a size that needs more
    leverage than Kraken allows on the market is no trade. The size is the risk in percent over the stop in percent."""

    def test_a_stop_further_than_his_widest_is_never_proposed(self):
        wide = sized(D, 100.0, 96.0)  # 4 percent
        ok = sized(D + 60 * M, 100.0, 97.5)  # 2.5 percent
        b = LG.play([wide, ok], ONE, {"maxStopPct": 3})
        self.assertEqual(marks(b, [wide, ok]), [("left", "stopWide"), (True, None)])
        # off when he has not set it
        b = LG.play([wide, ok], ONE, {})
        self.assertEqual([m for m, _ in marks(b, [wide, ok])], [True, True])

    def test_a_size_that_needs_more_leverage_than_the_market_allows_is_never_proposed(
        self,
    ):
        # 1 percent risk on a 0.05 percent stop is 20 times the account: BTC allows 10
        tight = sized(D, 100.0, 99.95)
        # 1 percent on 0.1 percent is exactly 10: it fits
        edge = sized(D + 60 * M, 100.0, 99.9)
        b = LG.play([tight, edge], ONE, {})
        self.assertEqual(marks(b, [tight, edge]), [("left", "size"), (True, None)])
        # ETH allows 5: 1 percent on 0.1 percent does not fit there
        eth = sized(D + 120 * M, 100.0, 99.9, coin="ETH")
        self.assertEqual(marks(LG.play([eth], ONE, {}), [eth]), [("left", "size")])
        # a market not in the list gets 2, the lowest
        odd = sized(D, 100.0, 99.6, coin="NOTACOIN")
        self.assertEqual(marks(LG.play([odd], ONE, {}), [odd]), [("left", "size")])
        self.assertEqual(LG.leverage_of("NOTACOIN"), 2)
        # he can turn it off
        b = LG.play([tight], ONE, {"sizeFit": False})
        self.assertEqual(marks(b, [tight]), [(True, None)])

    def test_the_halved_risk_is_the_size_it_is_checked_at(self):
        # three losses take the balance to -3: the risk halves to 0.5, and 0.5 on 0.06 percent fits BTC's 10 (8.3)
        losses = [
            row(
                D - 3 * 1440 * M + i * 1440 * M,
                -1,
                D - 3 * 1440 * M + i * 1440 * M + 5 * M,
            )
            for i in range(3)
        ]
        tight = sized(D, 100.0, 99.94)
        b = LG.play(losses + [tight], ONE, {"halfAtPct": -3})
        self.assertEqual(b["marks"][tight["id"]]["book"], True)
        self.assertEqual(b["marks"][tight["id"]]["risk"], 0.5)
        b = LG.play(losses + [tight], ONE, {})
        self.assertEqual(b["marks"][tight["id"]]["why"], "size")

    def test_a_forming_proposal_is_checked_on_its_plan(self):
        f = dict(
            forming(), coin="BTC", plan={"expected": True, "entry": 100.0, "stop": 96.0}
        )
        b = LG.play([f], ONE, {"maxStopPct": 3}, now=D)
        self.assertEqual(
            b["marks"][f["id"]], {"book": "left", "why": "stopWide", "risk": 1.0}
        )

    def test_his_settings_are_checked(self):
        self.assertEqual(
            LG.check({"maxStopPct": 3, "sizeFit": False}),
            {"maxStopPct": 3.0, "sizeFit": False},
        )
        for bad in ({"maxStopPct": 0}, {"maxStopPct": "3"}, {"sizeFit": 1}):
            with self.assertRaises(ValueError):
                LG.check(bad)


class LiveReadsHisSetting(unittest.TestCase):
    def test_the_live_book_plays_his_guard_setting_and_refuses_a_bad_one(self):
        import accounts_api
        import settings_store
        from http_utils import HttpError

        self.addCleanup(settings_store.set_settings, {"guard": None})
        settings_store.set_settings({"account": {"startAt": TB.day_start(D)}})
        loss = dict(row(D, -1, D + 30 * M), source="live")
        nxt = dict(row(D + 60 * M), source="live")
        # he confirmed the loss, Live showed him the next one: with no rules it is proposed, with his day stop it is not
        mine = dict(confirmed={loss["id"]}, shown={loss["id"], nxt["id"]})
        b = accounts_api.book_of([loss, nxt], now_ms=D + 90 * M, **mine)
        self.assertIs(b["marks"][loss["id"]]["book"], True)
        self.assertEqual(b["marks"][nxt["id"]]["book"], "proposed")
        settings_store.set_settings({"guard": {"dayStopR": 1}})
        b = accounts_api.book_of([loss, nxt], now_ms=D + 90 * M, **mine)
        self.assertEqual(b["marks"][nxt["id"]]["why"], "dayStop")
        with self.assertRaises(HttpError):
            settings_store.set_settings({"guard": {"maxDay": -1}})
        self.assertEqual(settings_store.load_settings()["guard"], {"dayStopR": 1.0})


if __name__ == "__main__":
    unittest.main()
