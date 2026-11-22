"""Level 3 step 3, the Simulator's own accounts (docs/simulator-level3-plan.md): his closed positions played by
server/trader_book.py book, the firm's three limits and nothing else, on the game's own clock. Run with: npm run test:server
"""

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_positions as TP

import simulator_games as G
import simulator_rounds as S
import trader_book

H, M = TP.H, TP.M


class Accounts(TP.Playing):
    """Positions played through the API on level 3 days, then the game's accounts."""

    # the parent's tests run once, in the parent
    for _name in [n for n in dir(TP.Playing) if n.startswith("test_")]:
        locals()[_name] = None
    del _name

    def day_of_trades(self, g, key, outcomes, step=40):
        """One level 3 day: a long at 07:00 and after each exit another, `outcomes` "target" (2R) or "stop" (-1R) in order,
        the price path built so each one ends `step` minutes after it is placed. The day is then ended."""
        self.gid = g["id"]
        r = self.deal_one(g, key)
        start = r["moment"]
        legs, t, level = [], start, 1.0
        for o in outcomes:
            legs.append(
                (t, t + step * M, level, level * (1.03 if o == "target" else 0.98))
            )
            t, level = t + (step + 5) * M, level * (1.03 if o == "target" else 0.98)

        def price(x):
            for a, b, p0, p1 in legs:
                if a <= x < b:
                    return p0 if x < b - M else p1
                if x < a:
                    return p0
            return legs[-1][3] if legs else 1.0

        self.B.minutes = TP.path(price)
        self.assertEqual(self.lean(g, r, f"{key}-plan")[0], 201)
        for i, (a, b, p0, _) in enumerate(legs):
            r = self.walk(g, r, a, f"{key}-w{i}")
            got = self.place(
                g,
                r,
                f"{key}-p{i}",
                stop=p0 * 98.99,
                target=p0 * 102.02,  # 1 percent and 2 percent from the price now
            )  # a 1 percent stop, a 2 percent target
            self.assertEqual(got[0], 201, got[2])
            r = self.walk(g, r, b + M, f"{key}-x{i}")
        self.walk(g, r, r["end"], f"{key}-end")
        return r

    def accounts(self, g):
        st, _, body = self.req("GET", f"/api/v1/games/{g['id']}/accounts")
        self.assertEqual(st, 200, body)
        return body

    def test_the_accounts_equal_the_book_on_the_same_trades(self):
        g = self.level3()
        self.day_of_trades(g, "d1", ["target", "stop"])
        body = self.accounts(g)
        trades = [t for a in body["accounts"] for t in a["trades"]]
        self.assertEqual([t["R"] for t in trades], [2.0, -1.0])
        items = [
            {
                "id": t["id"],
                "entry": 1,
                "orderAt": t["orderAt"],
                "result": {"R": t["R"], "at": t["exitAt"]},
            }
            for t in trades
        ]
        want = trader_book.book(
            items,
            body["settings"],
            now=max(
                t["exitAt"] for t in trades
            ),  # asked at its last exit, as the Simulator asks it
            start=body["accounts"][0]["start"],
        )
        self.assertEqual(body["accounts"], want["accounts"])

    def test_three_losses_in_a_day_end_the_account_and_no_position_comes_that_day(self):
        g = self.level3()
        self.day_of_trades(g, "d1", ["stop", "stop", "stop"])
        body = self.accounts(g)
        first = body["accounts"][0]
        self.assertEqual((first["result"], first["endedBy"]), ("failed", "dayLoss"))
        self.assertEqual(
            len(body["accounts"]), 2
        )  # a new account starts at that minute
        # the day is over: no day is open, so none is stopped (the refusal on the day itself has its own test)
        self.assertFalse(body["day_stopped"])

    def test_a_new_position_is_refused_on_the_day_the_day_loss_ended_the_account(self):
        g = self.level3()
        self.gid = g["id"]
        r = self.deal_one(g, "d1")
        start = r["moment"]
        legs = [(start + i * 45 * M, start + i * 45 * M + 40 * M) for i in range(3)]
        self.B.minutes = TP.path(
            lambda x: 1.0 * (0.98 ** sum(1 for a, b in legs if x >= b - M))
        )
        self.assertEqual(self.lean(g, r, "plan")[0], 201)
        for i, (a, b) in enumerate(legs):
            r = self.walk(g, r, a, f"w{i}")
            self.assertEqual(
                self.place(
                    g, r, f"p{i}", stop=98.99 * 0.98**i, target=102.02 * 0.98**i
                )[0],
                201,
            )
            r = self.walk(g, r, b + M, f"x{i}")
        st, _, body = self.place(
            g, r, "p9", stop=98.99 * 0.98**3, target=102.02 * 0.98**3
        )
        self.assertEqual((st, self.kind(body)), (409, "day-loss"))
        # the round's own answer says it, so a reload shows why there is no form (the review of the whole level 3, N2)
        got = self.req("GET", f"/api/v1/games/{g['id']}/rounds/{r['id']}")[2]
        self.assertIs(got["day_stopped"], True)
        # a move's answer says it too, so the page never draws the form once more (a review of level 4 step 0, F2)
        st, _, moved = self.move(g, r, r["moment"] + 5 * M, "after-stop")
        self.assertEqual(st, 200, moved)
        self.assertIs(moved["day_stopped"], True)

    def test_a_day_not_stopped_says_so(self):
        g = self.level3()
        r = self.deal_one(g, "d1")
        got = self.req("GET", f"/api/v1/games/{g['id']}/rounds/{r['id']}")[2]
        self.assertIs(got["day_stopped"], False)

    def test_the_accounts_pass_at_ten_percent_and_the_next_starts(self):
        g = self.level3()
        self.day_of_trades(g, "d1", ["target"] * 5)  # 5 trades of 2R at 1 percent: +10
        body = self.accounts(g)
        self.assertEqual(
            (body["accounts"][0]["result"], body["accounts"][0]["endedBy"]),
            ("passed", "target"),
        )
        self.assertEqual(body["accounts"][1]["trades"], [])

    def test_repeats_and_trades_with_no_r_never_enter_the_accounts(self):
        g = self.level3()
        first = self.day_of_trades(g, "d1", ["target"])
        S.repeat_pick, saved = (lambda game_, key, today: first["id"]), S.repeat_pick
        try:
            self.day_of_trades(
                g, "d2", ["target"]
            )  # the same day, come back: he may remember it
        finally:
            S.repeat_pick = saved
        body = self.accounts(g)
        self.assertEqual(len([t for a in body["accounts"] for t in a["trades"]]), 1)

    def test_the_game_clock_keeps_the_days_in_the_order_he_played_them(self):
        g = self.level3()
        self.day_of_trades(g, "d1", ["stop"])
        self.day_of_trades(g, "d2", ["stop"])
        body = self.accounts(g)
        trades = [t for a in body["accounts"] for t in a["trades"]]
        rounds = sorted(G.game(g["id"])["rounds"], key=lambda x: int(x[1:]))
        played = [
            rid for rid in rounds if G.game(g["id"])["rounds"][rid].get("positions")
        ]
        self.assertEqual([t["id"].split("|")[0] for t in trades], played)
        self.assertLess(
            trades[0]["exitAt"], trades[1]["orderAt"]
        )  # the second day after the first, on his clock
        self.assertEqual(
            trader_book._day(trades[1]["orderAt"])
            - trader_book._day(trades[0]["orderAt"]),
            1,
        )

    # ---- a fresh review of step 3, 2026-11-21
    def test_the_next_day_takes_positions_again(self):
        """N4: a refusal that held for good once any account ended by its day loss would have passed."""
        g = self.level3()
        self.day_of_trades(g, "d1", ["stop", "stop", "stop"])
        r = self.deal_one(g, "d2")
        self.assertEqual(self.lean(g, r, "plan2")[0], 201)
        self.assertEqual(
            self.place(g, r, "q1", stop=98.99, target=102.02)[
                0
            ],  # a new day: its 07:00 price reads 100
            201,
        )

    def test_an_open_day_moves_nothing_in_the_accounts_blind_or_repeat(self):
        """B2: the answer moved on a blind day and not on a repeat, so it told him a day came back."""
        g = self.level3()
        first = self.day_of_trades(g, "d1", ["target"])

        def one_loss(r, tag):
            """A long that stops out 40 minutes in, the day left open."""
            start = r["moment"]
            self.B.minutes = TP.path(lambda x: 1.0 if x < start + 40 * M else 0.98)
            self.assertEqual(self.lean(g, r, f"{tag}p")[0], 201)
            self.assertEqual(
                self.place(g, r, f"{tag}q", stop=98.99, target=102.02)[0], 201
            )
            return self.walk(g, r, start + 50 * M, f"{tag}w")

        before = self.accounts(g)
        self.gid = g["id"]
        blind = one_loss(
            self.deal_one(g, "b2"), "b"
        )  # a blind day, its trade closed, the day still open
        self.assertEqual(self.accounts(g), before)
        self.walk(g, blind, blind["end"], "bend")
        after = self.accounts(g)
        self.assertNotEqual(after, before)  # ended: now it counts
        S.repeat_pick, saved = (lambda game_, key, today: first["id"]), S.repeat_pick
        try:
            r = self.deal_one(g, "rep")
        finally:
            S.repeat_pick = saved
        one_loss(r, "r")
        self.assertEqual(
            self.accounts(g), after
        )  # an open repeat shows nothing either: the two look alike

    def test_three_losses_on_a_repeat_stop_the_day_as_on_a_blind_one(self):
        """B2: the refusal looked at blind days only, so a fourth position on a repeat was taken."""
        g = self.level3()
        # a loss first: the repeat's day then starts at 99, and three losses of 1 lose 3.03 percent of it (after a gain of
        # 2 they would lose 2.94 percent of 102, under the limit)
        first = self.day_of_trades(g, "d1", ["stop"])
        S.repeat_pick, saved = (lambda game_, key, today: first["id"]), S.repeat_pick
        try:
            self.gid = g["id"]
            r = self.deal_one(g, "rep")
        finally:
            S.repeat_pick = saved
        start = r["moment"]
        legs = [(start + i * 45 * M, start + i * 45 * M + 40 * M) for i in range(3)]
        self.B.minutes = TP.path(
            lambda x: 1.0 * (0.98 ** sum(1 for a, b in legs if x >= b - M))
        )
        self.assertEqual(self.lean(g, r, "rplan")[0], 201)
        for i, (a, b) in enumerate(legs):
            r = self.walk(g, r, a, f"rw{i}")
            self.assertEqual(
                self.place(
                    g, r, f"rp{i}", stop=98.99 * 0.98**i, target=102.02 * 0.98**i
                )[0],
                201,
            )
            r = self.walk(g, r, b + M, f"rx{i}")
        st, _, body = self.place(
            g, r, "rp9", stop=98.99 * 0.98**3, target=102.02 * 0.98**3
        )
        self.assertEqual((st, self.kind(body)), (409, "day-loss"))


class Clock(TP.TL.unittest.TestCase):
    """B1: the clock lined up Berlin midnights, so on a 23 hour clock day (2001-03-25) real 23:30 fell on the next date."""

    def test_a_played_day_stays_on_its_clock_day_across_a_clock_change(self):
        start, end = S.day_bounds("2024-01-16")
        g = {
            "rounds": {
                "r1": {
                    "kind": "blind",
                    "level": 3,
                    "date": "2024-01-16",
                    "moment": end,
                    "end": end,
                    "positions": [],
                }
            }
        }
        saved = G.CLOCK_START
        try:
            G.CLOCK_START = (
                "2001-03-25"  # 23 hours long: the clocks go forward at 02:00
            )
            ((_, _, shift),) = G._clock(g)
        finally:
            G.CLOCK_START = saved
        late = start + 16 * H + 30 * M  # 23:30 on the real day
        self.assertEqual(
            trader_book._day(late + shift), trader_book._day(start + shift)
        )
        self.assertEqual(S.readable_days.date_of(start + shift), "2001-03-25")


if __name__ == "__main__":
    TP.TL.unittest.main()
