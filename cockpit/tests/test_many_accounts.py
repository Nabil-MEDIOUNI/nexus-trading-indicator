"""Many accounts at once (his rule 13, 19 and 20 Dec 2026): "the idea where I can open many accounts ... so we can have
many trades running at the same time", "once an account pass we open a new, but new accounts shall not take same
trades its bodyguard take trades that were parked", and rule 38: a trade counts only when he confirms it, for every
account.

The book holds several accounts side by side, each on its own balance, its own firm's day and his rules. A new trade goes
to the free account that has waited longest, never to two. With no free account it is parked with its reason. An
account that passes starts its funded account, which takes the parked trades that can still be placed. Then the edge
cases: two proposals in one minute, an account that fails mid-day with a trade open, a pass on the minute another
account fills, the firm's day turning at 00:30 UTC, and a restart in the middle of a day. Last, the book over a shared
list matches the lab's own chain() (autolab/bodyguard.js) trade for trade."""

import datetime as dt
import json
import os
import random
import unittest

import test_server as base  # noqa: F401  (the shared server setup first, never the real cockpit/data)

import importlib

import accounts_api
import backtest_store
import live_choices
import live_guard as LG
import live_shown
import settings_store
import shared
import test_live_choices as LC
import trader_book as TB
from http_utils import HttpError

M = 60000
H = 60 * M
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
FIXTURE = os.path.join(
    os.path.dirname(__file__), "fixtures", "many-accounts-chain.json"
)


def at(y, mo, d, h, mi=0):
    """The minute (ms) of a Berlin wall clock time."""
    return int(dt.datetime(y, mo, d, h, mi, tzinfo=BER).timestamp() * 1000)


D = at(2026, 1, 14, 10)  # a Wednesday in winter, 10:00 Berlin
_n = [0]


def row(o, R=None, end=None, side=1, setup="A", coin="BTC", **more):
    """An entered trade ordered at minute o (ms), closed at `end` with R, or still open."""
    _n[0] += 1
    out = {
        "id": f"live|{coin}|{_n[0]}|{o}",
        "coin": coin,
        "side": side,
        "setup": setup,
        "orderAt": o,
        "entry": 1.0,
        "result": {"R": R, "at": end} if R is not None else None,
        "live": {"state": "closed" if R is not None else "active"},
    }
    out.update(more)
    return out


def waiting(o, filled=None, R=None, end=None, **more):
    """A limit order typed at o that waits for its price. `filled`: the minute it filled, None while it still waits."""
    r = row(o, R, end, **more)
    if filled is None:
        r["live"] = {"state": "entry"}
    else:
        r["filledAt"] = filled
        r["live"] = {"state": "closed" if R is not None else "active", "since": filled}
    return r


def forming(setup="A", side=1, coin="ETH", **plan):
    _n[0] += 1
    return {
        "id": f"live|{coin}|forming|{_n[0]}",
        "coin": coin,
        "side": side,
        "setup": setup,
        "plan": dict({"expected": True, "entry": 1, "stop": 0.99}, **plan),
        "live": {"state": "forming"},
    }


def lane_of(b, r):
    m = b["marks"][r["id"]]
    return m.get("slot"), m.get("account")


class SideBySide(unittest.TestCase):
    """Rule 1: each account has the firm's three limits and his rules on its own balance and its own firm's day."""

    def test_one_account_is_the_book_as_before(self):
        rows = [row(D, -1, D + 30 * M), row(D + 60 * M, 2, D + 90 * M), row(D + 2 * H)]
        self.assertEqual(LG.play(rows, ONE, HIS), LG.play(rows, ONE, HIS, slots=1))
        self.assertEqual(TB.book(rows, ONE), TB.book(rows, ONE, slots=1))

    def test_two_trades_at_once_go_to_two_accounts_each_on_its_own_balance(self):
        a = row(D, -1, D + 30 * M, coin="BTC")
        b_ = row(D, 2, D + 40 * M, coin="ETH")
        c = row(D + 60 * M, 1, D + 70 * M, coin="SOL")
        b = LG.play([a, b_, c], ONE, HIS, slots=2, now=D + 2 * H)
        self.assertEqual(lane_of(b, a), (1, 1))
        self.assertEqual(lane_of(b, b_), (2, 1))
        # account 1 is at -1R today: his day stop. Account 2 is up: it takes the next trade
        self.assertEqual(lane_of(b, c), (2, 1))
        lanes = b["state"]["lanes"]
        self.assertEqual([x["equityPct"] for x in lanes], [-1.0, 3.0])
        self.assertEqual(b["state"]["slots"], 2)

    def test_the_risk_halves_only_on_the_account_at_minus_3_percent(self):
        days = [at(2026, 1, 12 + i, 10) for i in range(4)]
        rows = []
        for d in days[:3]:
            # one loss and one win the same minute, a day: account 1 loses, account 2 wins
            rows += [
                row(d, -1, d + 30 * M, coin="BTC"),
                row(d, 1, d + 30 * M, coin="ETH"),
            ]
        x, y = row(days[3], coin="BTC"), row(days[3], coin="ETH")
        b = LG.play(rows + [x, y], ONE, HIS, slots=2)
        self.assertEqual({lane_of(b, x)[0], lane_of(b, y)[0]}, {1, 2})
        risk = {lane_of(b, r)[0]: b["marks"][r["id"]]["risk"] for r in (x, y)}
        self.assertEqual(risk, {1: 0.5, 2: 1.0})

    def test_the_firm_ends_one_account_and_the_other_plays_on(self):
        rules = dict(HIS, dayStopR=None, fitLimits=False)
        rows = []
        for i in range(6):
            d = at(2026, 2, 2 + i, 10)
            rows += [
                row(d, -1, d + 30 * M, coin="BTC"),
                row(d, 0.5, d + 30 * M, coin="ETH"),
            ]
        b = LG.play(
            rows, ONE, dict(rules, halfAtPct=None), slots=2, now=at(2026, 2, 8, 12)
        )
        by_slot = {}
        for a in b["accounts"]:
            by_slot.setdefault(a["slot"], []).append(a)
        self.assertEqual(by_slot[1][0]["endedBy"], "floor")
        self.assertEqual(by_slot[1][1]["phase"], "evaluation")
        self.assertEqual(len(by_slot[2]), 1)
        self.assertIsNone(by_slot[2][0]["endedBy"])
        self.assertEqual(by_slot[2][0]["equityPct"], 3.0)

    def test_his_count_of_trades_a_day_is_per_account(self):
        # twelve short trades in one morning, both sides: five a day and three a side on each of two accounts
        xs = [
            row(D + i * 10 * M, 0, D + i * 10 * M + M, side=1 if i % 2 else -1)
            for i in range(12)
        ]
        b = LG.play(xs, ONE, HIS, slots=2)
        took = [x for x in xs if b["marks"][x["id"]]["book"] is True]
        per = {}
        for x in took:
            per.setdefault(lane_of(b, x)[0], []).append(x)
        self.assertEqual(sorted(len(v) for v in per.values()), [5, 5])
        for v in per.values():
            self.assertLessEqual(sum(1 for x in v if x["side"] == 1), 3)


class Routing(unittest.TestCase):
    """Rule 2: a new trade to the free account that has waited longest. Never one trade in two accounts. No free account:
    parked, with its reason."""

    def test_the_free_account_that_waited_longest_takes_the_new_trade(self):
        rules = dict(HIS, dayStopR=None)
        a = row(D, 1, D + 30 * M, coin="BTC")  # account 1, free from 10:30
        b_ = row(D + M, 1, D + 10 * M, coin="ETH")  # account 2, free from 10:10
        c = row(D + 2 * M, 1, D + 50 * M, coin="SOL")  # account 3, free from 10:50
        d = row(D + 60 * M, 1, D + 70 * M, coin="XRP")
        e = row(D + 61 * M, coin="ADA")
        b = LG.play([a, b_, c, d, e], ONE, rules, slots=3)
        self.assertEqual([lane_of(b, r)[0] for r in (a, b_, c)], [1, 2, 3])
        # at 11:00 all three are free: account 2 has waited since 10:10, the longest
        self.assertEqual(lane_of(b, d)[0], 2)
        # at 11:01 account 2 is busy again: account 1 has waited since 10:30
        self.assertEqual(lane_of(b, e)[0], 1)

    def test_no_free_account_parks_the_trade_with_its_reason(self):
        a, b_ = row(D, 1, D + H, coin="BTC"), row(D, 1, D + H, coin="ETH")
        c = row(D + 5 * M, 1, D + 20 * M, coin="SOL")
        b = LG.play([a, b_, c], ONE, HIS, slots=2, now=D + 2 * H)
        m = b["marks"][c["id"]]
        self.assertEqual((m["book"], m["why"], m["parked"]), ("left", "open", True))
        self.assertEqual(
            [(p["id"], p["why"]) for p in b["state"]["parked"]], [(c["id"], "open")]
        )
        self.assertEqual(LG.WHY["open"], "A trade is still open.")

    def test_a_trade_left_out_by_his_rules_is_not_parked(self):
        rules = dict(HIS, earned=["A"])
        x = row(D, 1, D + H, setup="B")
        b = LG.play([x], ONE, rules, slots=2)
        self.assertEqual(b["marks"][x["id"]]["why"], "earned")
        self.assertNotIn("parked", b["marks"][x["id"]])
        self.assertEqual(b["state"]["parked"], [])

    def test_never_one_trade_in_two_accounts_on_random_worlds(self):
        for seed in range(6):
            rows = world(seed)
            for slots in (1, 2, 3, 5):
                b = LG.play(rows, ONE, HIS, slots=slots)
                check_lanes(self, rows, b, slots)


class Chained(unittest.TestCase):
    """Rule 3: an account that passes starts its funded account on the same rules, and that account takes the parked
    trades that can still be placed. Never a stale one."""

    def test_a_pass_starts_the_funded_account_which_takes_a_parked_trade_still_waiting(
        self,
    ):
        win = row(
            D, 10, D + 30 * M, coin="BTC"
        )  # +10 percent: the evaluation passes at 10:30
        p = waiting(
            D + 10 * M, filled=D + 45 * M, R=2, end=D + 60 * M, coin="ETH"
        )  # fills after the pass
        q = waiting(
            D + 12 * M, filled=D + 20 * M, R=1, end=D + 25 * M, coin="SOL"
        )  # filled before the pass
        s = waiting(
            D + 15 * M, coin="XRP", expiresAt=D + 25 * M
        )  # its order time ended before the pass
        b = LG.play([win, p, q, s], ONE, HIS, now=D + 2 * H)
        a1, a2 = b["accounts"][0], b["accounts"][1]
        self.assertEqual((a1["phase"], a1["result"]), ("evaluation", "passed"))
        self.assertEqual((a2["phase"], a2["start"]), ("funded", D + 30 * M))
        self.assertEqual(b["marks"][p["id"]]["book"], True)
        self.assertEqual(b["marks"][p["id"]]["account"], 2)
        self.assertEqual(b["marks"][p["id"]]["fromParked"], D + 30 * M)
        self.assertEqual([t["id"] for t in a2["trades"]], [p["id"]])
        self.assertEqual(a2["equityPct"], 2.0)
        for stale in (q, s):
            self.assertEqual(b["marks"][stale["id"]]["book"], "left", stale["id"])
            self.assertEqual(b["marks"][stale["id"]]["why"], "open")
        self.assertEqual([x["id"] for x in b["state"]["parked"]], [q["id"], s["id"]])

    def test_a_failed_account_does_not_take_parked_trades(self):
        rules = dict(HIS, dayStopR=None, fitLimits=False, halfAtPct=None)
        rows = [
            row(at(2026, 2, 2 + i, 10), -1, at(2026, 2, 2 + i, 12)) for i in range(6)
        ]
        p = waiting(
            at(2026, 2, 7, 11), filled=at(2026, 2, 7, 13), R=2, end=at(2026, 2, 7, 15)
        )
        b = LG.play(rows + [p], ONE, rules, now=at(2026, 2, 8, 12))
        self.assertEqual(b["accounts"][0]["endedBy"], "floor")
        self.assertEqual(b["marks"][p["id"]]["book"], "left")

    def test_the_funded_account_passes_to_a_payout_and_the_next_funded_starts(self):
        rows = [row(D + i * H, 10, D + i * H + 30 * M, coin="BTC") for i in range(3)]
        b = LG.play(rows, ONE, dict(HIS, maxDay=None, maxSide=None), now=D + 3 * H)
        self.assertEqual(
            [(a["phase"], a["result"]) for a in b["accounts"]],
            [
                ("evaluation", "passed"),
                ("funded", "passed"),
                ("funded", "passed"),
                ("funded", None),
            ],
        )


class ChainMatchesTheLab(unittest.TestCase):
    """Rule 5: the book over a shared list takes the same trades as the lab's chain(), one for one."""

    def test_the_book_matches_chain_trade_for_trade(self):
        with open(FIXTURE, encoding="utf-8") as fh:
            fx = json.load(fh)
        lab = fx["rules"]["lab"]
        rules = {
            "oneAtATime": True,
            "dayStopR": lab["dayStopR"],
            "maxDay": lab["maxDay"],
            "maxSide": lab["maxSide"],
            "halfAtPct": lab["halfAtPct"],
            "maxStopPct": lab["maxStopPct"],
            "sizeFit": True,
            # the lab ends an account at the fill of a trade that would cross a limit (its dip). The platform's own
            # check refuses such a trade first. Off here, so both play the same list to the firm's end
            "fitLimits": False,
        }
        self.assertGreaterEqual(len(fx["cases"]), 8)
        results = set()
        for c in fx["cases"]:
            rows = [lab_row(x) for x in c["trades"]]
            b = LG.play(
                rows,
                {"riskPct": lab["riskPct"]},
                rules,
                now=max(x["at"] for x in c["trades"]) + H,
            )
            accts = b["accounts"]
            ev, fu = c["evaluation"], c["funded"]
            self.assertEqual(
                [t["id"] for t in accts[0]["trades"]], ev["taken"], c["seed"]
            )
            self.assertEqual(
                (accts[0]["result"], accts[0]["endedBy"]),
                (ev["result"], ev["endedBy"]),
                c["seed"],
            )
            results.add(ev["result"])
            if ev["result"] == "passed":
                self.assertEqual(accts[0]["end"], ev["end"], c["seed"])
                self.assertEqual(
                    accts[0]["equityPct"], round(ev["finalPct"], 4), c["seed"]
                )
                self.assertEqual(accts[1]["phase"], "funded")
                self.assertEqual(
                    [t["id"] for t in accts[1]["trades"]], fu["taken"], c["seed"]
                )
                self.assertEqual(accts[1]["result"], fu["result"], c["seed"])
                if fu["result"]:
                    results.add("funded " + fu["result"])
        self.assertTrue({"passed", "failed", "funded passed"} <= results, results)


def lab_row(x):
    """A trade of the lab's list as a row of the detector: entry 100, its stop stopPct away, filled at its order."""
    side = 1 if x["side"] == "long" else -1
    stop = 100.0 * (1 - side * x["stopPct"] / 100.0)
    return {
        "id": x["id"],
        "coin": x["coin"],
        "side": side,
        "setup": "A",
        "orderAt": x["orderAt"],
        "entry": 100.0,
        "stop": stop,
        "result": {"R": x["R"], "at": x["at"]},
        "live": {"state": "closed"},
    }


class EdgeCases(unittest.TestCase):
    """Rule 6."""

    def test_two_proposals_in_one_minute_go_to_two_accounts(self):
        f1, f2, f3 = forming(coin="BTC"), forming(coin="ETH"), forming(coin="SOL")
        b = LG.play([f1, f2, f3], ONE, HIS, slots=2, now=D)
        self.assertEqual(
            [b["marks"][f["id"]]["book"] for f in (f1, f2, f3)], ["next"] * 3
        )
        self.assertEqual([b["marks"][f["id"]]["slot"] for f in (f1, f2)], [1, 2])
        # a third with both accounts held by a proposal goes to the one that waited longest
        self.assertEqual(b["marks"][f3["id"]]["slot"], 1)
        # entered and not confirmed: proposed to two accounts, neither counted
        x, y = row(D, coin="BTC"), row(D, coin="ETH")
        b = LG.play_confirmed(
            [x, y], ONE, HIS, confirmed={}, shown={x["id"], y["id"]}, slots=2
        )
        self.assertEqual(
            [b["marks"][r["id"]]["book"] for r in (x, y)], ["proposed"] * 2
        )
        self.assertEqual([b["marks"][r["id"]]["slot"] for r in (x, y)], [1, 2])

    def test_an_account_failing_mid_day_with_a_trade_open(self):
        # his rules without one at a time: account 1 holds two trades, the second loss ends it at the firm's day line
        rules = {"fitLimits": False}
        a = row(
            D, -1.5, D + 60 * M, coin="BTC"
        )  # open while the next two end the account
        l1 = row(D + 5 * M, -2, D + 20 * M, coin="ETH")
        l2 = row(D + 6 * M, -1, D + 30 * M, coin="SOL")
        later = row(D + 40 * M, 1, D + 50 * M, coin="XRP")
        b = LG.play([a, l1, l2, later], ONE, rules, now=D + 2 * H)
        a1, a2 = b["accounts"][0], b["accounts"][1]
        # -3 at 10:30 ends it. The -1.5 of 11:00 settles into account 1 alone, never into account 2
        self.assertEqual((a1["endedBy"], a1["end"]), ("dayLoss", D + 30 * M))
        self.assertEqual(a1["equityPct"], -4.5)
        self.assertEqual([t["id"] for t in a1["trades"]], [a["id"], l1["id"], l2["id"]])
        self.assertEqual(lane_of(b, later), (1, 2))
        self.assertEqual(a2["equityPct"], 1.0)
        # two accounts: the one that fails mid-day leaves the other untouched
        rows = [row(D, -1, D + 30 * M, coin="BTC"), row(D, 1, D + 90 * M, coin="ETH")]
        rows += [
            row(D + 31 * M, -1, D + 40 * M, coin="SOL"),
            row(D + 41 * M, -1, D + 50 * M, coin="XRP"),
        ]
        b = LG.play(
            rows, ONE, {"oneAtATime": True, "fitLimits": False}, slots=2, now=D + 2 * H
        )
        lanes = b["state"]["lanes"]
        self.assertEqual(lanes[0]["account"], 2)
        self.assertEqual(lanes[1]["account"], 1)
        self.assertEqual(lanes[1]["equityPct"], 1.0)
        self.assertEqual(b["marks"][rows[1]["id"]]["slot"], 2)

    def test_a_pass_on_the_minute_another_account_fills(self):
        rules = dict(HIS, dayStopR=None)
        win = row(D, 10, D + 30 * M, coin="BTC")  # account 1 passes at 10:30
        busy = row(D + M, 1, D + 30 * M, coin="ETH")  # account 2 frees at 10:30 too
        p = waiting(
            D + 5 * M, filled=D + 40 * M, R=1, end=D + 50 * M, coin="SOL"
        )  # parked, waits
        new = row(
            D + 30 * M, 1, D + 45 * M, coin="XRP"
        )  # ordered and filled at the pass minute
        b = LG.play([win, busy, p, new], ONE, rules, slots=2, now=D + 2 * H)
        # the minute's exits first, then the parked trade to the passed account's funded one, then the new order to the
        # account that waited longest
        self.assertEqual(lane_of(b, p), (1, 2))
        self.assertEqual(b["marks"][p["id"]]["fromParked"], D + 30 * M)
        self.assertEqual(lane_of(b, new), (2, 1))
        ids = [t["id"] for a in b["accounts"] for t in a["trades"]]
        self.assertEqual(len(ids), len(set(ids)))

    def test_the_firms_day_turns_at_00_30_utc_for_each_account(self):
        rules = {"oneAtATime": True, "fitLimits": False}
        turn = TB.firm_day_start(D) + TB.DAY  # 01:30 Berlin in winter
        # account 1: 2 percent lost before the turn and 2 after: two days, never 3 in one
        rows = [
            row(
                turn - 3 * H + i * 30 * M,
                -1,
                turn - 3 * H + i * 30 * M + 10 * M,
                coin="BTC",
            )
            for i in range(2)
        ]
        rows += [
            row(turn + i * 30 * M, -1, turn + i * 30 * M + 10 * M, coin="BTC")
            for i in range(2)
        ]
        # he confirmed each one for account 1 of the first slot
        pins = {r["id"]: "1.1" for r in rows}
        b = LG.play_confirmed(
            rows, ONE, rules, confirmed=pins, slots=2, now=turn + 3 * H
        )
        self.assertEqual(len([a for a in b["accounts"] if a["slot"] == 1]), 1)
        self.assertEqual(b["state"]["lanes"][0]["today"]["lostPct"], round(200 / 98, 4))
        # one more loss after the turn: 3 percent of the day's start ends account 1, account 2 never traded
        more = row(turn + 2 * H, -1, turn + 2 * H + 10 * M, coin="BTC")
        pins[more["id"]] = "1.1"
        b = LG.play_confirmed(
            rows + [more], ONE, rules, confirmed=pins, slots=2, now=turn + 3 * H
        )
        a1 = [a for a in b["accounts"] if a["slot"] == 1]
        self.assertEqual([a["endedBy"] for a in a1], ["dayLoss", None])
        self.assertEqual([a["slot"] for a in b["accounts"]].count(2), 1)

    def test_a_restart_mid_day_gives_the_same_accounts_and_decisions(self):
        for seed in range(4):
            rows = world(200 + seed, days=25)
            full = LG.play(rows, ONE, HIS, slots=3)
            rnd = random.Random(seed)
            for _ in range(6):
                t = rows[rnd.randrange(len(rows))]["orderAt"] + rnd.randint(0, 300) * M
                part = cut(rows, t)
                b = LG.play(part, ONE, HIS, slots=3, now=t)
                for r in part:
                    got, want = b["marks"][r["id"]], full["marks"][r["id"]]
                    if want.get("fromParked") and want["fromParked"] > t:
                        continue  # taken from the parked list after the restart minute: not known yet
                    self.assertEqual(
                        (
                            got["book"],
                            got.get("why"),
                            got.get("slot"),
                            got.get("account"),
                        ),
                        (
                            want["book"],
                            want.get("why"),
                            want.get("slot"),
                            want.get("account"),
                        ),
                        (seed, t, r["id"]),
                    )


class ConfirmPerAccount(LC.Base):
    """Rule 4 and his rule 38: a trade counts only when he confirms it, for the account it was proposed to. A cancel
    needs the platform's warning and his confirm, on that account."""

    def setUp(self):
        super().setUp()
        settings_store.set_settings({"account": {"count": 2}})
        self.addCleanup(settings_store.set_settings, {"account": {"count": 1}})

    def rows(self):
        return backtest_store.backtest_trades(shared.REVIEWS_DIR)

    def test_his_setting_says_how_many_accounts_and_is_checked(self):
        self.assertEqual(settings_store.SETTINGS_DEFAULTS["account"]["count"], 1)
        self.assertEqual(settings_store.load_settings()["account"]["count"], 2)
        for bad in (0, 21, 1.5, "2", True):
            with self.assertRaises(HttpError, msg=bad):
                settings_store.set_settings({"account": {"count": bad}})
        self.assertEqual(settings_store.load_settings()["account"]["count"], 2)

    def test_two_alerts_are_proposed_to_two_accounts_and_a_take_names_its_account(self):
        self.put([LC.live(1), LC.live(2)])
        bk = accounts_api.book_of(self.rows())
        a, b_ = "live|BTC|k1|1|1", "live|BTC|k1|2|1"
        self.assertEqual([bk["marks"][k]["accountId"] for k in (a, b_)], ["1.1", "2.1"])
        self.assertEqual(
            live_choices.proposed_accounts(self.rows()), {a: "1.1", b_: "2.1"}
        )
        body = {"id": a, "choice": "take", "reason": "Clean setup"}
        with self.assertRaises(HttpError) as e:
            live_choices.choose(body)
        self.assertEqual((e.exception.status, e.exception.code), (400, "bad_request"))
        with self.assertRaises(HttpError) as e:
            live_choices.choose(dict(body, account="2.1"))
        self.assertEqual(e.exception.code, "not_this_account")
        self.assertEqual(live_choices.load(), [])
        got = live_choices.choose(dict(body, account="1.1"))
        self.assertEqual(got["account"], "1.1")
        got = live_choices.choose(
            {"id": b_, "choice": "take", "reason": "Other", "account": "2.1"}
        )
        self.assertEqual(live_choices.confirmed_accounts(), {a: "1.1", b_: "2.1"})
        # both fill and play: each counts on its own account only
        self.put([LC.played(1, -1), LC.played(2, 1.5)])
        bk = accounts_api.book_of(self.rows(), now_ms=LC.T0 + 9 * H)
        acct = {x["id"]: [t["id"] for t in x["trades"]] for x in bk["accounts"]}
        self.assertEqual(acct, {"1.1": [a], "2.1": [b_]})
        self.assertEqual([x["equityPct"] for x in bk["state"]["lanes"]], [-1.0, 1.5])

    def test_a_cancel_is_on_the_account_he_confirmed_after_the_warning(self):
        self.put([LC.live(1)])
        a = "live|BTC|k1|1|1"
        live_choices.choose(
            {"id": a, "choice": "take", "reason": "Other", "account": "1.1"}
        )
        with self.assertRaises(HttpError) as e:
            live_choices.cancel({"id": a, "account": "1.1"})
        self.assertEqual(e.exception.code, "still_valid")
        self.put(
            [dict(LC.live(1), live={"state": "expired", "why": "the level broke"})]
        )
        warn = live_choices.to_cancel()
        self.assertEqual([(w["id"], w["account"]) for w in warn], [(a, "1.1")])
        with self.assertRaises(HttpError) as e:
            live_choices.cancel({"id": a})
        self.assertEqual(e.exception.status, 400)
        with self.assertRaises(HttpError) as e:
            live_choices.cancel({"id": a, "account": "2.1"})
        self.assertEqual(e.exception.code, "not_this_account")
        got = live_choices.cancel({"id": a, "account": "1.1"})
        self.assertEqual((got["account"], bool(got["cancelledAt"])), ("1.1", True))
        self.assertEqual(live_choices.confirmed_accounts(), {})

    def test_one_account_needs_no_name_and_keeps_its_own(self):
        settings_store.set_settings({"account": {"count": 1}})
        self.put([LC.live(1)])
        got = LC.take(1)
        self.assertEqual(got["account"], "1.1")

    def test_his_accounts_hold_over_a_restart(self):
        self.put([LC.live(1), LC.live(2)])
        for i, acct in ((1, "1.1"), (2, "2.1")):
            live_choices.choose(
                {
                    "id": f"live|BTC|k1|{i}|1",
                    "choice": "take",
                    "reason": "Other",
                    "account": acct,
                }
            )
        self.put([LC.played(1, 2), LC.played(2, -1)])
        before = accounts_api.book_of(self.rows(), now_ms=LC.T0 + 9 * H)
        importlib.reload(live_choices)
        importlib.reload(accounts_api)
        after = accounts_api.book_of(self.rows(), now_ms=LC.T0 + 9 * H)
        self.assertEqual(after["accounts"], before["accounts"])
        self.assertEqual(after["state"]["lanes"], before["state"]["lanes"])

    def test_the_top_bar_names_its_account_and_counts_today_on_it_only(self):
        import live_runner
        from unittest import mock

        self.put([LC.live(1), LC.live(2)])
        for i, acct in ((1, "1.1"), (2, "2.1")):
            live_choices.choose(
                {
                    "id": f"live|BTC|k1|{i}|1",
                    "choice": "take",
                    "reason": "Other",
                    "account": acct,
                }
            )
        self.put([LC.played(1, 1.5), LC.played(2, -1)])
        live_runner._brief.update(at=0.0, v=None)
        self.addCleanup(live_runner._brief.update, at=0.0, v=None)
        with mock.patch.object(accounts_api.clock, "now_ms", lambda: LC.T0 + 3 * H):
            got = live_runner.account_brief()
        # account 1.1 is +1.5% and made +1.5% today. The -1% of account 2.1 is not in its today
        self.assertEqual(
            (got["id"], got["slots"], got["equityPct"], got["todayPct"]),
            ("1.1", 2, 1.5, 1.5),
        )

    def test_the_record_shown_before_a_take_names_its_account(self):
        self.put([LC.live(1), LC.live(2)])
        got = [live_choices.record_of(f"live|BTC|k1|{i}|1") for i in (1, 2)]
        self.assertEqual(
            [(r["proposed"], r["account"]) for r in got], [(True, "1.1"), (True, "2.1")]
        )

    def test_the_accounts_page_reads_every_slot(self):
        self.put([LC.live(1)])
        live_choices.choose(
            {
                "id": "live|BTC|k1|1|1",
                "choice": "take",
                "reason": "Other",
                "account": "1.1",
            }
        )
        got = accounts_api.accounts_api()
        self.assertEqual(got["state"]["slots"], 2)
        self.assertEqual(sorted(a["id"] for a in got["accounts"]), ["1.1", "2.1"])
        self.assertEqual({a["phase"] for a in got["accounts"]}, {"evaluation"})

    def test_the_accounts_page_shows_each_parked_trade_with_its_market_and_reason(self):
        # one at a time, and both accounts hold a trade he took: a third alert that enters finds no free account
        settings_store.set_settings({"guard": {"oneAtATime": True}})
        self.addCleanup(settings_store.set_settings, {"guard": None})
        self.put([LC.live(1), LC.live(2)])
        for i, acct in ((1, "1.1"), (2, "2.1")):
            live_choices.choose(
                {
                    "id": f"live|BTC|k1|{i}|1",
                    "choice": "take",
                    "reason": "Other",
                    "account": acct,
                }
            )
        held = lambda i: LC.live(  # noqa: E731
            i,
            entry=101.0,
            stop=99.0,
            target=104.0,
            live={"state": "active", "since": LC.T0 + i * H},
        )
        self.put([held(1), held(2), held(3)])
        live_shown.add(["live|BTC|k1|3|1"], LC.T0)  # Live showed it to him
        parked = accounts_api.accounts_api()["state"]["parked"]
        self.assertEqual(
            [(p["id"], p["coin"], p["side"], p["whyText"]) for p in parked],
            [("live|BTC|k1|3|1", "BTC", 1, "Every account had a trade open.")],
        )


def world(seed, days=40, per_day=10):
    """Random trades in his hours: two setups, both sides, losses of at most 1R, some orders that wait."""
    rnd = random.Random(seed)
    first = at(2026, 3, 2, 8)
    rows = []
    for d in range(days):
        for _ in range(rnd.randint(0, per_day)):
            o = first + d * TB.DAY + rnd.randint(0, 13 * 60) * M
            hold = rnd.choice([5, 30, 90, 240])
            R = rnd.choice([-1, -1, -1, -0.5, 0, 1, 2, 3, 6])
            kw = dict(
                side=rnd.choice([1, -1]),
                setup="A",
                coin=rnd.choice(["BTC", "ETH", "SOL", "XRP"]),
            )
            if rnd.random() < 0.3:
                fill = o + rnd.choice([3, 20, 60]) * M
                rows.append(waiting(o, filled=fill, R=R, end=fill + hold * M, **kw))
            else:
                rows.append(row(o, R, o + hold * M, **kw))
    return rows


def cut(rows, t):
    """What a server restarted at minute t knows: the trades ordered by then, a fill and a result only once passed."""
    out = []
    for r in rows:
        if r["orderAt"] > t:
            continue
        if r.get("filledAt") and r["filledAt"] > t:
            r = {k: v for k, v in r.items() if k != "filledAt"}
            r = dict(r, result=None, live={"state": "entry"})
        elif r["result"] and r["result"]["at"] > t:
            r = dict(r, result=None, live=dict(r["live"], state="active"))
        out.append(r)
    return out


def check_lanes(tc, rows, b, slots):
    """From the outside: one trade in one account, one at a time on each account, every account inside its slots."""
    by = {r["id"]: r for r in rows}
    seen = set()
    for a in b["accounts"]:
        tc.assertTrue(1 <= a["slot"] <= slots)
        spans = []
        for t in a["trades"]:
            tc.assertNotIn(t["id"], seen, "a trade in two accounts")
            seen.add(t["id"])
            f = by[t["id"]]
            spans.append((t.get("takenAt", f["orderAt"]), f["result"]["at"]))
        spans.sort()
        for (s0, e0), (s1, _) in zip(spans, spans[1:]):
            tc.assertLessEqual(e0, s1, "one at a time on one account")
    for i, m in b["marks"].items():
        if m["book"] is True:
            tc.assertIn(i, seen)
        else:
            tc.assertNotIn(i, seen)
    # his rules on each account: 5 a day and 3 a side on the day taken, in his hours, the risk halved at -3 percent
    for a in b["accounts"]:
        per, eq = {}, 0.0
        for t in sorted(a["trades"], key=lambda t: t.get("takenAt", t["orderAt"])):
            when = t.get("takenAt", t["orderAt"])
            tc.assertTrue(LG.in_hours(when, HIS["hours"]))
            day = per.setdefault(TB._day(when), {"n": 0, 1: 0, -1: 0})
            day["n"] += 1
            day[t["side"]] += 1
            tc.assertLessEqual(day["n"], 5)
            tc.assertLessEqual(day[t["side"]], 3)
            done = sum(
                x["pnlPct"]
                for x in a["trades"]
                if x.get("exitAt") is not None and x["exitAt"] <= when
            )
            tc.assertEqual(
                t["riskPct"], 0.5 if done <= -3 + 1e-9 else 1.0, (a["id"], t["id"])
            )
            eq = done
        tc.assertGreater(eq, -6 - 1e-9)


if __name__ == "__main__":
    unittest.main()
