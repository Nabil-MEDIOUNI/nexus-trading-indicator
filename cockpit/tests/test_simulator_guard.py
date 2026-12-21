"""The bodyguard (the old plan (git 118643b9^), phase 11, the deciding test), on a known trade list: one trade at a time, only
earned setups, two at one moment to the stronger record, each trade left out with its reason, and accounts started on
every day giving the known share passed, played by trader_book itself. Run with: npm run test:server"""

import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data

import simulator_guard as G

H = 3600000
DAY = 86400000


def t(i, setup, filled, hours, r):
    return {
        "id": i,
        "setup": setup,
        "market": "BTC",
        "formed": filled,
        "filled": filled,
        "at": filled + hours * H,
        "exit": "target" if r > 0 else "stop",
        "R": r,
    }


STATES = {"a": "earned", "b": "watch", "c": "earned"}
RECORDS = {"a": 0.5, "c": 0.2}


class Choosing(unittest.TestCase):
    def test_one_at_a_time_only_earned_the_stronger_record_and_every_left_trade_with_its_reason(
        self,
    ):
        trades = [
            t("1", "a", 0, 10, 2),  # taken
            t("2", "b", 1 * H, 1, 2),  # on watch: left
            t("3", "c", 5 * H, 1, 2),  # the first still open: left
            t(
                "4", "a", 20 * H, 1, 2
            ),  # the same minute as 5, a has the stronger record: taken
            t("5", "c", 20 * H, 1, -1),  # ranked lower: left
        ]
        taken, left = G.choose(trades, STATES, RECORDS)
        self.assertEqual([x["id"] for x in taken], ["1", "4"])
        self.assertEqual(
            sorted((x["id"], x["why"]) for x in left),
            [("2", "state"), ("3", "open"), ("5", "ranked")],
        )
        rows = {r["why"]: r for r in G.left_summary(left)}
        self.assertEqual(
            (rows["ranked"]["n"], rows["ranked"]["avg_r"]),
            (1, -1.0),
            "what a left trade did is shown",
        )
        # without one at a time, the open slot is no reason to leave a trade
        taken, _ = G.choose(trades, STATES, RECORDS, one_at_a_time=False)
        self.assertEqual([x["id"] for x in taken], ["1", "3", "4"])

    def test_a_setup_with_no_record_ranks_below_one_with_a_record_of_0_or_less(self):
        # bodyguard-deep: a missing record counted as 0 and outranked a setup whose record is below 0
        trades = [t("1", "a", 0, 1, 2), t("2", "c", 0, 1, 2)]
        taken, left = G.choose(trades, {"a": "earned", "c": "earned"}, {"a": -0.2})
        self.assertEqual(([x["id"] for x in taken], left[0]["why"]), (["1"], "ranked"))
        taken, _ = G.choose(trades, {"a": "earned", "c": "earned"}, {"a": 0.0})
        self.assertEqual([x["id"] for x in taken], ["1"])

    def test_a_trade_still_running_at_the_end_keeps_the_account_busy(self):
        # bodyguard-deep: a running trade was neither taken nor marked busy, so a later trade was taken beside it
        running = dict(t("1", "a", 0, 1, 2), exit="open", R=None, at=None)
        later = t("2", "a", 5 * H, 1, 2)
        taken, left = G.choose([running, later], STATES, RECORDS)
        self.assertEqual(
            (taken, [(x["id"], x["why"]) for x in left]), ([], [("2", "open")])
        )
        taken, _ = G.choose([running, later], STATES, RECORDS, one_at_a_time=False)
        self.assertEqual([x["id"] for x in taken], ["2"])

    def test_his_rules_above_the_book_on_history(self):
        # a loss, then a trade the same day: his day stop leaves it out, the book alone takes it
        day = G.trader_book.day_start(1768000000000) + 9 * H
        trades = [t("1", "a", day, 1, -1), t("2", "a", day + 3 * H, 1, 11)]
        starts = [day - H]
        alone = G.accounts(trades, starts)
        ruled = G.accounts(trades, starts, None, {"dayStopR": 1})
        self.assertEqual((alone["passed"], ruled["passed"]), (1, 0))
        first = G.live_guard.play(
            G._items(trades), None, {"dayStopR": 1}, now=day + DAY, start=day - H
        )
        self.assertEqual(first["marks"]["2"]["why"], "dayStop")

    def test_no_setup_earned_takes_nothing_and_leaves_every_trade_with_its_reason(self):
        trades = [t("1", "b", 0, 1, 2), t("2", "b", 2 * H, 1, -1)]
        taken, left = G.choose(trades, {"b": "watch"}, {})
        self.assertEqual((taken, [x["why"] for x in left]), ([], ["state", "state"]))


class Accounts(unittest.TestCase):
    def test_accounts_started_on_every_day_give_the_known_share_passed(self):
        # five winners of +2R a day apart pass an account (+10 percent at 1 percent a trade); a start on day 1 meets
        # only four of them and stays open, a start after them meets none
        trades = [t(str(i), "a", i * DAY + 9 * H, 2, 2) for i in range(5)]
        got = G.accounts(trades, [0, DAY, 10 * DAY])
        self.assertEqual((got["started"], got["passed"], got["open"]), (3, 1, 2))
        self.assertEqual(got["trades_to_pass"], [5])
        self.assertEqual(G.rate(got), 100.0)

    def test_an_account_ends_on_a_days_loss_and_on_the_floor(self):
        # three losers of -1R in one day: 3 percent of the day's balance, the firm's daily limit
        day = [t(str(i), "a", 9 * H + i * H, 0.5, -1) for i in range(3)]
        got = G.accounts(day, [0])
        self.assertEqual((got["day_loss"], got["floor"]), (1, 0))
        # six losers on six days: the static floor of -6 percent
        floor = [t(str(i), "a", i * DAY + 9 * H, 1, -1) for i in range(6)]
        self.assertEqual(G.accounts(floor, [0])["floor"], 1)

    def test_the_checks_against_no_choice_shuffled_orders_and_later_years(self):
        trades = [
            t(str(i), "a" if i % 2 else "b", i * DAY + 9 * H, 2, 2 if i % 3 else -1)
            for i in range(40)
        ]
        starts = [i * DAY for i in range(30)]
        free = G.against_no_choice(trades, starts)
        self.assertEqual(free["started"], 30)
        taken, _ = G.choose(trades, {"a": "earned"}, {"a": 1})
        a = G.shuffled(taken, starts, n=20, seed=7)
        self.assertEqual(
            a,
            G.shuffled(taken, starts, n=20, seed=7),
            "a seeded shuffle, the same answer twice",
        )
        self.assertTrue(a[0] <= a[1])
        later = G.later_years(
            trades, {"a": "earned", "b": "earned"}, starts, split=20 * DAY
        )
        self.assertEqual(later["started"], len([s for s in starts if s >= 20 * DAY]))


if __name__ == "__main__":
    unittest.main()


import test_exam_ledger as TE  # noqa: E402

import simulator_courses as C  # noqa: E402


class States(TE.ExamBase):
    def state(self, sid):
        return next(s for s in self.how()["setups"] if s["id"] == sid)["state"]

    def test_his_word_on_a_state_and_the_account_on_history(self):
        sid = self.planted_on()
        self.assertEqual(self.state(sid)["now"], "learning")
        st, _, got = self.act(f"/setups/{sid}/state", {"state": "earned"}, "e0")
        self.assertEqual(
            (st, self.kind(got)),
            (409, "exam-first"),
            "earned only once its exam passed",
        )
        st, _, got = self.act(f"/setups/{sid}/state", {"state": "watch"}, "w1")
        self.assertEqual(st, 200, got)
        self.assertEqual(self.state(sid)["now"], "watch")
        st, _, got = self.act(f"/setups/{sid}/state", {"state": "best"}, "x")
        self.assertEqual((st, self.kind(got)), (422, "invalid"))
        # no setup earned: the account has nothing to play
        st, _, got = self.act("/account", None, None, "GET")
        self.assertEqual((st, got["ready"]), (200, False))
        # earned (written as his word would write it): the account plays its trades on history
        C._write(self.c["id"], "earn", "setup.state", {"setup": sid, "state": "earned"})
        st, _, got = self.act("/account", None, None, "GET")
        self.assertEqual((st, got["ready"]), (200, True), got)
        self.assertGreater(got["taken"], 0)
        self.assertEqual(
            got["accounts"]["started"],
            got["accounts"]["passed"]
            + got["accounts"]["floor"]
            + got["accounts"]["day_loss"]
            + got["accounts"]["open"],
        )
        self.assertEqual({r["why"] for r in got["left"]}, {"state", "open", "ranked"})

    def test_the_account_plays_on_the_copy_of_his_rules_a_change_of_settings_never_rewrites_it(
        self,
    ):
        sid = self.planted_on()
        C._write(self.c["id"], "earn", "setup.state", {"setup": sid, "state": "earned"})
        # the copy saved with it, as a new simulation saves it: 2 percent a trade, so a result differs from the defaults
        c = C.course(self.c["id"])
        c["rules"] = {
            "size": 5000,
            "passPct": 10,
            "floorPct": 6,
            "dayLossPct": 3,
            "riskPct": 2,
        }
        seen = []
        real = G.accounts

        def spy(trades, starts, settings=None, guard=None):
            seen.append(settings)
            return real(trades, starts, settings, guard)

        G.accounts = spy
        self.addCleanup(setattr, G, "accounts", real)
        with G._CACHE_LOCK:
            G._CACHE.clear()
        first = G.account(c)
        self.assertEqual(
            seen[0],
            {"riskPct": 2.0, "targetPct": 10.0, "floorPct": -6.0, "dayLossPct": 3.0},
            "played on its copy: the floor said as the book says it",
        )
        # Settings changed the way he changes them: the account, read again from scratch, is the same
        st, _, got = self.req("POST", "/api/settings", {"riskPct": 0.25})
        self.assertEqual(st, 200, got)
        with G._CACHE_LOCK:
            G._CACHE.clear()
        seen.clear()
        self.assertEqual(G.account(c)["accounts"], first["accounts"])
        self.assertTrue(all(x["riskPct"] == 2.0 for x in seen if x), seen)
        # one made before has no copy: the book's own numbers, as before
        self.assertIsNone(G.rules_of({"rules": None}))

    def test_make_it_a_system_needs_an_earned_setup_and_names_its_release(self):
        sid = self.planted_on()
        st, _, got = self.req(
            "POST", f"/api/v1/courses/{self.c['id']}/system", {}, key="g0"
        )
        self.assertEqual((st, self.kind(got)), (409, "nothing-earned"))
        C._write(
            self.c["id"], "earn2", "setup.state", {"setup": sid, "state": "earned"}
        )
        st, _, got = self.req(
            "POST", f"/api/v1/courses/{self.c['id']}/system", {}, key="g1"
        )
        self.assertEqual((st, got["status"]), (200, "graduated"), got)
        self.assertEqual(
            [(x["setup"], x["version"]) for x in got["release"]], [(sid, 2)]
        )
        st, h, _ = self.req(
            "POST", f"/api/v1/courses/{self.c['id']}/system", {}, key="g1"
        )
        self.assertEqual((st, h.get("Idempotent-Replayed")), (200, "true"))


class Stress(unittest.TestCase):
    """An account started on every day of ten years, inside its time budget, the same result twice, and the window each
    start is played on gives what the whole list would."""

    def ten_years(self):
        import random

        rnd, out = random.Random(3), []
        for d in range(3650):
            for k in range(rnd.choice([0, 0, 1, 1, 2])):
                f = d * DAY + rnd.randint(1, 20) * H
                r = 2 if rnd.random() < 0.4 else -1
                out.append(
                    {
                        "id": f"{d}-{k}",
                        "setup": rnd.choice(["a", "b"]),
                        "market": "X",
                        "formed": f,
                        "filled": f,
                        "at": f + rnd.randint(1, 30) * H,
                        "exit": "target" if r > 0 else "stop",
                        "R": r,
                    }
                )
        return out

    def test_ten_years_inside_the_budget_the_same_twice_and_the_same_as_the_whole_list(
        self,
    ):
        import time

        import trader_book

        trades, starts = self.ten_years(), [d * DAY for d in range(3650)]
        t0 = time.time()
        taken, _ = G.choose(trades, {"a": "earned", "b": "watch"}, {"a": 0.2})
        a = G.accounts(taken, starts)
        G.against_no_choice(trades, starts)
        G.shuffled(taken, starts[::30], n=100)
        self.assertLess(
            time.time() - t0, 30, "the whole account on ten years inside 30 s"
        )
        self.assertEqual(a, G.accounts(taken, starts), "the same result twice")
        items = sorted(G._items(taken), key=lambda f: f["orderAt"])
        for s in starts[
            ::250
        ]:  # the whole list, as the book would play it without the window
            mine = [f for f in items if f["orderAt"] >= s]
            first = trader_book.book(
                mine, None, now=max(f["result"]["at"] for f in mine) + 1, start=s
            )["accounts"][0]
            one = G.accounts(taken, [s])
            want = {
                "target": "passed",
                "floor": "floor",
                "dayLoss": "day_loss",
                None: "open",
            }[first.get("endedBy")]
            self.assertEqual(one[want], 1, f"the start {s}")
