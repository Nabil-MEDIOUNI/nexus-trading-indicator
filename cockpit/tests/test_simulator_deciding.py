"""Level 3 step 4, the measures and the exit (docs/simulator-level3-plan.md). The bars, written before any position
existed: level 4 opens once 40 level 3 blind days are played to their end with at least the game's setup_min_trades (30)
positions closed with an R. Repeats never count, nor "open" or "no trade". Run with: npm run test:server"""

import datetime

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_positions as TP

import simulator_games as G
import simulator_rounds as S

M = 60000


def write_day(
    gid,
    date,
    exit_=None,
    R=None,
    of=None,
    skip=False,
    end=True,
    close_after_end=False,
    gap=False,
):
    """A level 3 day written to the log as the server writes it: dealt, a long at 07:00 closed 30 minutes later (or after
    the day's end), or a skip at 07:00, then 23:59."""
    kind = {"kind": "repeat", "of": of} if of else {"kind": "blind"}
    key = f"d3-{date}-{of}"
    G._write(gid, key, "round.dealt", {**kind, "coin": "BTC", "date": date})
    rid = f"r{G.LOG.event_of(gid, key)['n']}"
    start, last = S.day_bounds(date)
    if skip:
        G._write(
            gid,
            f"s-{rid}",
            "round.skipped",
            {"round": rid, "at": start, "words": "nothing there"},
        )
    if exit_:
        G._write(
            gid,
            f"p-{rid}",
            "round.placed",
            {
                "round": rid,
                "at": start,
                "side": "long",
                "entry": 1.0,
                "stop": 0.99,
                "target": 1.02,
                "base": 1.0,
                "tick": 0.0005,
                "given": [99, 102],
            },
        )
        if not close_after_end:
            G._write(
                gid, f"m-{rid}", "round.moved", {"round": rid, "to": start + 60 * M}
            )
            G._write(
                gid,
                f"c-{rid}",
                "round.closed",
                {
                    "round": rid,
                    "at": start,
                    "exit": exit_,
                    "R": R,
                    "closed_at": start + 30 * M,
                    "ran_to": start + 30 * M,
                    "mins": 30,
                    "gap": gap,
                },
            )
    if end:
        G._write(gid, f"e-{rid}", "round.moved", {"round": rid, "to": last})
    if exit_ and close_after_end:
        G._write(
            gid,
            f"c-{rid}",
            "round.closed",
            {
                "round": rid,
                "at": start,
                "exit": exit_,
                "R": R,
                "closed_at": last + 60 * M,
                "ran_to": last + 60 * M,
                "mins": 1000,
                "gap": gap,
            },
        )
    return rid


def dates(n, first=datetime.date(2022, 1, 3)):
    return [(first + datetime.timedelta(days=i)).isoformat() for i in range(n)]


class Exit(TP.Level3Base):
    def test_level_4_opens_at_the_move_that_ends_the_fortieth_day(self):
        g = self.level3()
        gid = g["id"]
        days = dates(40)
        for d in days[:39]:
            write_day(gid, d, "target", 2.0)
        self.assertEqual(G.game(gid)["level"], 3)  # 39 days
        write_day(gid, days[39], "stop", -1.0, end=False)
        self.assertEqual(G.game(gid)["level"], 3)  # the fortieth day, still open
        rid = max(G.game(gid)["rounds"], key=lambda x: int(x[1:]))
        G._write(
            gid,
            "last-end",
            "round.moved",
            {"round": rid, "to": G.game(gid)["rounds"][rid]["end"]},
        )
        self.assertEqual(G.game(gid)["level"], 4)

    def test_level_3s_accounts_stay_as_they_were_once_level_4_opens(self):
        """The review of the whole level 3, N3: the accounts took every day from level 3 on, so level 3's Results measure
        kept moving with level 4's trades."""
        g = self.level3()
        gid = g["id"]
        days = dates(41)
        for d in days[:40]:
            write_day(gid, d, "target", 2.0)
        self.assertEqual(G.game(gid)["level"], 4)
        before = self.req("GET", f"/api/v1/games/{gid}/deciding")[2]["accounts"]
        answer = self.req("GET", f"/api/v1/games/{gid}/accounts")[2]["accounts"]
        write_day(gid, days[40], "target", 2.0)  # a level 4 day with a winning trade
        rid = max(G.game(gid)["rounds"], key=lambda x: int(x[1:]))
        self.assertEqual(G.game(gid)["rounds"][rid]["level"], 4)
        after = self.req("GET", f"/api/v1/games/{gid}/deciding")[2]["accounts"]
        self.assertEqual(after, before)
        self.assertEqual(
            self.req("GET", f"/api/v1/games/{gid}/accounts")[2]["accounts"], answer
        )  # level 3's accounts answer takes no trade of the level 4 day

    def test_level_3s_consistency_takes_no_repeat_dealt_on_level_4(self):
        """A review of level 4 step 0, F3: a level 4 repeat of a level 3 day still moved level 3's consistency."""
        g = self.level3()
        gid = g["id"]
        days = dates(40)
        first = [write_day(gid, d, "target", 2.0) for d in days]
        self.assertEqual(G.game(gid)["level"], 4)
        before = self.req("GET", f"/api/v1/games/{gid}/deciding")[2]["consistency"]
        write_day(
            gid, days[0], of=first[0], skip=True
        )  # dealt on level 4: skipped where he took
        after = self.req("GET", f"/api/v1/games/{gid}/deciding")[2]["consistency"]
        self.assertEqual(after, before)

    def test_a_trade_that_closes_after_23_59_completes_the_exit_when_it_closes(self):
        """The move to 23:59 is written before the day's last result. Here that result is the thirtieth trade: the exit must
        open at it, not wait for another day."""
        g = self.level3()
        gid = g["id"]
        days = dates(40)
        for i, d in enumerate(days[:39]):
            write_day(gid, d, "target", 2.0) if i >= 10 else write_day(
                gid, d
            )  # 29 trades on 39 days
        last = days[39]
        G._write(
            gid,
            "late-deal",
            "round.dealt",
            {"kind": "blind", "coin": "BTC", "date": last},
        )
        rid = f"r{G.LOG.event_of(gid, 'late-deal')['n']}"
        start, end = S.day_bounds(last)
        G._write(
            gid,
            "late-place",
            "round.placed",
            {
                "round": rid,
                "at": start,
                "side": "long",
                "entry": 1.0,
                "stop": 0.99,
                "target": 1.02,
                "base": 1.0,
                "tick": 0.0005,
                "given": [99, 102],
            },
        )
        G._write(gid, "late-end", "round.moved", {"round": rid, "to": end})
        self.assertEqual(
            G.game(gid)["level"], 3
        )  # 40 days, 29 trades: the last still open past 23:59
        G._write(
            gid,
            "late-close",
            "round.closed",
            {
                "round": rid,
                "at": start,
                "exit": "target",
                "R": 2.0,
                "closed_at": end + 60 * M,
                "ran_to": end + 60 * M,
                "mins": 1000,
                "gap": False,
            },
        )
        self.assertEqual(G.game(gid)["level"], 4)  # opened at the close

    def test_trades_with_no_r_and_repeats_never_count(self):
        g = self.level3()
        gid = g["id"]
        days = dates(40)
        first = None
        for i, d in enumerate(days):
            if i < 11:
                rid = write_day(gid, d, "no trade" if i % 2 else "open", None)
            else:
                rid = write_day(gid, d, "target", 2.0)  # 29 trades with an R
            first = first or rid
        self.assertEqual(G.game(gid)["level"], 3)
        write_day(gid, days[0], "target", 2.0, of=first)  # a repeat: never counts
        self.assertEqual(G.game(gid)["level"], 3)
        write_day(
            gid, "2022-03-01", "stop", -1.0
        )  # a forty first blind day, the thirtieth trade
        self.assertEqual(G.game(gid)["level"], 4)

    def test_level_4_never_closes(self):
        g = self.level3()
        gid = g["id"]
        for d in dates(40):
            write_day(gid, d, "stop", -1.0)
        self.assertEqual(G.game(gid)["level"], 4)
        for d in dates(5, datetime.date(2022, 5, 2)):
            write_day(gid, d, "stop", -1.0)
        self.assertEqual(G.game(gid)["level"], 4)


class Measures(TP.Level3Base):
    def deciding(self, g):
        st, _, body = self.req("GET", f"/api/v1/games/{g['id']}/deciding")
        self.assertEqual(st, 200, body)
        return body

    def test_his_results_equal_a_hand_count(self):
        g = self.level3()
        gid = g["id"]
        for d, (x, R) in zip(
            dates(7),
            [
                ("target", 2.0),
                ("stop", -1.0),
                ("target", 2.0),
                ("stop", -1.0),
                ("stop", -1.0),
                ("no trade", None),
                ("open", None),
            ],
        ):
            write_day(gid, d, x, R)
        write_day(gid, "2022-02-01")  # a day with no position: a decision too
        got = self.deciding(g)
        self.assertEqual((got["days"], got["trades"]), (8, 5))
        self.assertEqual(
            (got["total_r"], got["expectancy"], got["win_rate"]), (1.0, 0.2, 40.0)
        )
        self.assertEqual(got["each"], [2.0, -1.0, 2.0, -1.0, -1.0])
        self.assertEqual(got["needed"], {"days": 40, "trades": 30})
        self.assertEqual(got["missing"], ["days", "trades"])

    def test_the_random_entry_is_beside_them_the_same_every_time(self):
        g = self.level3()
        gid = g["id"]
        self.B.minutes = TP.path(
            lambda t: 1.0 + 0.02 * (((t // (17 * M)) % 7) - 3) / 3
        )  # a market that moves both ways
        for d, (x, R) in zip(dates(6), [("target", 2.0), ("stop", -1.0)] * 3):
            write_day(gid, d, x, R)
        a = self.deciding(g)["random"]
        G._RANDOM.clear()  # worked out again from nothing: the seed, not the cache, makes it the same (a review, N6)
        b = self.deciding(g)["random"]
        self.assertTrue(
            any(x is not None for x in a["each"]), a["each"]
        )  # some random entry played to an R
        self.assertEqual(a, b)  # seeded by the game and the day: the same every time
        self.assertEqual(a["days"], 6)  # one random entry a counted day
        self.assertTrue(
            all(r is None or r == 2.0 or r <= -1.0 for r in a["each"]), a["each"]
        )  # his target R, or the stop: at the stop or worse when a minute opens beyond it

    # ---- the review of the whole level 3, 2026-11-22
    def test_a_random_entry_played_over_a_gap_is_left_out_as_his_own(self):
        """N4: his own trade over a gap was left out of the results, the random entry's was counted."""
        g = self.level3()
        gid = g["id"]
        moving = TP.path(lambda t: 1.0 + 0.02 * (((t // (17 * M)) % 7) - 3) / 3)

        def holed(coin, frm, to):
            out = moving(coin, frm, to)
            out.holes = [
                [frm, to]
            ]  # the store says it has no candle there: whatever rows came are over a gap
            return out

        self.B.minutes = holed
        for d, (x, R) in zip(dates(6), [("target", 2.0), ("stop", -1.0)] * 3):
            write_day(gid, d, x, R)
        got = self.deciding(g)["random"]
        self.assertEqual(got["each"], [None] * 6)

    def test_a_random_entry_never_reads_past_the_days_he_has_seen(self):
        """N5: it played up to 8 weeks past its day, into days never dealt and never marked seen."""
        g = self.level3()
        gid = g["id"]
        days = dates(6)
        bounds = [
            S.day_bounds(d) for d in days
        ]  # worked out once: the market below is asked for every minute
        # flat all day, a jump after each day's end: an R only if it reads into the next days (its last minute closes flat)
        self.B.minutes = TP.path(
            lambda t: 1.0 if any(a <= t <= b for a, b in bounds) else 1.05
        )
        for d in days[:3]:
            write_day(
                gid, d, "target", 2.0
            )  # closed at 07:30: nothing after the day is seen
        for d in days[3:]:
            write_day(
                gid, d, "target", 2.0, close_after_end=True
            )  # ran an hour past 23:59
        each = self.deciding(g)["random"]["each"]
        self.assertEqual(each[:3], [None] * 3)  # still open at its day's end: no R
        self.assertTrue(
            all(x is not None for x in each[3:]), each
        )  # the hour after 23:59 he saw is read: the jump fills it

    def test_on_a_day_that_came_back_his_take_or_skip_is_counted_against_the_first(
        self,
    ):
        g = self.level3()
        gid = g["id"]
        a = write_day(gid, "2022-01-03", skip=True)
        b = write_day(gid, "2022-01-04", "target", 2.0)
        write_day(gid, "2022-01-03", of=a, skip=True)  # skipped again: the same
        write_day(gid, "2022-01-04", "stop", -1.0, of=b)  # took again: the same
        c = write_day(gid, "2022-01-05", skip=True)
        write_day(
            gid, "2022-01-05", "target", 2.0, of=c
        )  # took where he had skipped: not the same
        got = self.deciding(g)["consistency"]
        # every stop where both plays could act: 3 days of 6 stops, the one change at the third day's 07:00
        self.assertEqual((got["stops"], got["same"]), (18, 17))

    # ---- a fresh review of step 4, 2026-11-22
    def test_a_gap_trade_counts_neither_in_his_results_nor_for_the_exit(self):
        """B1: the accounts left a trade played over a gap out, the results and the exit did not."""
        g = self.level3()
        gid = g["id"]
        days = dates(40)
        for i, d in enumerate(days):
            if i < 29:
                write_day(gid, d, "target", 2.0)
            elif i == 29:
                write_day(
                    gid, d, "stop", -1.0, gap=True
                )  # the thirtieth trade, played over a hole
            else:
                write_day(gid, d)
        self.assertEqual(G.game(gid)["level"], 3)
        got = self.deciding(g)
        self.assertEqual(got["trades"], 29)

    def test_a_stop_where_either_play_was_still_in_a_position_is_not_counted(self):
        """B2: a stop he could not act at (one position at a time) counted as a changed mind."""
        g = self.level3()
        gid = g["id"]

        def day(of=None, close_after=30):
            key = f"x-{of}-{close_after}"
            kind = {"kind": "repeat", "of": of} if of else {"kind": "blind"}
            G._write(
                gid, key, "round.dealt", {**kind, "coin": "BTC", "date": "2022-01-03"}
            )
            rid = f"r{G.LOG.event_of(gid, key)['n']}"
            start, end = S.day_bounds("2022-01-03")
            G._write(
                gid,
                key + "p",
                "round.placed",
                {
                    "round": rid,
                    "at": start,
                    "side": "long",
                    "entry": 1.0,
                    "stop": 0.99,
                    "target": 1.02,
                    "base": 1.0,
                    "tick": 0.0005,
                    "given": [99, 102],
                },
            )
            G._write(
                gid,
                key + "m",
                "round.moved",
                {"round": rid, "to": start + (close_after + 10) * M},
            )
            G._write(
                gid,
                key + "c",
                "round.closed",
                {
                    "round": rid,
                    "at": start,
                    "exit": "stop",
                    "R": -1.0,
                    "closed_at": start + close_after * M,
                    "ran_to": start + close_after * M,
                    "mins": close_after,
                    "gap": False,
                },
            )
            G._write(gid, key + "e", "round.moved", {"round": rid, "to": end})
            return rid

        first = day(close_after=30)  # took at 07:00, out by 07:30: free at London
        day(
            of=first, close_after=90
        )  # took at 07:00 again, still in at London (08:00): London cannot be compared
        got = self.deciding(g)["consistency"]
        self.assertEqual((got["stops"], got["same"]), (5, 5))  # 6 stops less London

    def test_a_repeat_of_a_level_2_day_adds_nothing_to_consistency(self):
        """B3: on level 2 he could place no position, so a not-take there was no decision to compare with."""
        g = self.level3()
        gid = g["id"]
        rounds = G.game(gid)["rounds"]
        old = next(
            rid
            for rid in sorted(rounds, key=lambda x: int(x[1:]))
            if rounds[rid].get("level") == 2 and rounds[rid]["kind"] == "blind"
        )
        write_day(
            gid, rounds[old]["date"], "target", 2.0, of=old
        )  # it came back on level 3, and he took a trade
        got = self.deciding(g)["consistency"]
        self.assertEqual(got["stops"], 0)

    def test_on_level_3_only_a_day_of_level_3_comes_back(self):
        """B3: the dealer picked any ended level 2 or 3 day."""
        g = self.level3()
        gid = g["id"]
        game = G.game(gid)
        self.assertIsNone(
            S.repeat_pick(
                {
                    **game,
                    "config": {
                        **game["config"],
                        "blindness": {**game["config"]["blindness"], "repeat_pct": 100},
                    },
                },
                "k",
                "2030-01-01",
            )
        )  # only level 2 days so far


if __name__ == "__main__":
    TP.TL.unittest.main()
