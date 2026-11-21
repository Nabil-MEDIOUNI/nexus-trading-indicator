"""Level 2 step 4, the measures and the exit (docs/simulator-level2-plan.md). The bars are the plan's, written before any read
existed: 100 blind checkpoints read from 20 days with a prediction, 8 repeated days with 40 repeated checkpoints, the mirror
within 5 points of his own agreement and 5 points above his most common side. Run with: npm run test:server"""

import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_leans as TL

import simulator_games as G
import simulator_rounds as S


def agree(n, right, days=20, sides=("up", "down")):
    """n blind stops spread over `days` rounds: his side alternates, the mirror is right on the first `right` of them."""
    out = []
    for i in range(n):
        his = sides[i % len(sides)]
        other = "neither" if his != "neither" else "up"
        out.append([his if i < right else other, his, f"r{i % days}"])
    return out


def selfp(n, same, days=8):
    out = []
    for i in range(n):
        his = ("up", "down")[i % 2]
        out.append([his if i < same else "neither", his, f"q{i % days}"])
    return out


class Measures(unittest.TestCase):
    def test_the_measures_equal_a_hand_count(self):
        got = S.reading_measures(agree(10, 7, days=3), selfp(6, 5, days=2))
        self.assertEqual((got["reads"], got["days"]), (10, 3))
        self.assertEqual((got["mirror"], got["base"]), (70.0, 50.0))
        self.assertEqual(
            (got["repeat_reads"], got["repeat_days"], got["self"]), (6, 2, 83.3)
        )
        self.assertFalse(got["opens"])

    def test_only_his_last_100_stops_count_for_the_mirror(self):
        old = agree(50, 0)  # 50 early misses fall out of the window
        got = S.reading_measures(old + agree(100, 90), selfp(40, 36))
        self.assertEqual((got["reads"], got["mirror"]), (150, 90.0))

    def test_the_exit_opens_exactly_when_its_last_part_holds(self):
        full = S.reading_measures(
            agree(100, 80), selfp(40, 34)
        )  # mirror 80, himself 85, his top side 50
        self.assertTrue(full["opens"], full["missing"])
        self.assertEqual(full["missing"], [])
        for short, part in (
            (S.reading_measures(agree(99, 79), selfp(40, 34)), "reads"),
            (S.reading_measures(agree(100, 80, days=19), selfp(40, 34)), "days"),
            (S.reading_measures(agree(100, 80), selfp(39, 33)), "repeat_reads"),
            (S.reading_measures(agree(100, 80), selfp(40, 34, days=7)), "repeat_days"),
        ):
            self.assertFalse(short["opens"], part)
            self.assertIn(part, short["missing"])

    def test_within_five_points_means_five_exactly(self):
        self.assertTrue(
            S.reading_measures(agree(100, 80), selfp(40, 34))["opens"]
        )  # 80 against 85: 5 points
        got = S.reading_measures(
            agree(100, 79), selfp(40, 34)
        )  # 79 against 85: 6 points
        self.assertEqual(got["missing"], ["close"])

    def test_a_mirror_that_only_guesses_his_most_common_side_never_passes(self):
        his = [
            ("up" if i % 3 else "down") for i in range(100)
        ]  # up two thirds of the time
        rows = [["up", h, f"r{i % 20}"] for i, h in enumerate(his)]  # always up
        got = S.reading_measures(
            rows, selfp(40, 26)
        )  # himself 65: the mirror's 67 is within 5
        self.assertEqual(got["mirror"], got["base"])
        self.assertEqual(got["missing"], ["above"])

    def test_kappa_by_hand(self):
        pairs = [["up", "up"], ["up", "down"], ["down", "down"], ["down", "down"]]
        self.assertEqual(S.kappa(pairs), 0.5)  # agreement 0.75, by chance 0.5
        self.assertIsNone(
            S.kappa([["up", "up"], ["up", "up"]])
        )  # one side only: kappa says nothing
        self.assertIsNone(S.kappa([]))


class ExitOnTheServer(TL.LeansBase):
    """The exit from the events: level 3 opens once, when the last part holds, and never closes."""

    def play(self, gid, date, sides, mirror, of=None, end=True, skip=()):
        """A day written to the log as the server writes it: at each stop the mirror's prediction, then his read."""
        kind = {"kind": "repeat", "of": of} if of else {"kind": "blind"}
        G._write(
            gid, f"d-{date}-{of}", "round.dealt", {**kind, "coin": "BTC", "date": date}
        )
        rid = f"r{G.LOG.event_of(gid, f'd-{date}-{of}')['n']}"
        g = G.game(gid)
        stops = S.stops(g, g["rounds"][rid])
        for i, at in enumerate(stops):
            if i:
                G._write(gid, f"m-{rid}-{i}", "round.moved", {"round": rid, "to": at})
            if i in skip:
                continue  # no read at this stop (a day with no price there, a hand edit)
            p = {"up": 0.2, "down": 0.2, "neither": 0.2, mirror[i]: 0.6}
            G._write(
                gid,
                f"p-{rid}-{i}",
                "round.predicted",
                {
                    "round": rid,
                    "at": at,
                    "facts": {"1h ema": "up"},
                    "p": p,
                    "side": mirror[i],
                    "basis": "neighbours",
                    "near": [],
                    "reads": 0,
                },
            )
            G._write(
                gid,
                f"l-{rid}-{i}",
                "round.leaned",
                {
                    "round": rid,
                    "at": at,
                    "side": sides[i],
                    "sure": 2,
                    "words": "plan" if not i else "",
                },
            )
        if end:
            self.end(gid, rid)
        return rid

    def end(self, gid, rid):
        G._write(
            gid,
            f"e-{rid}",
            "round.moved",
            {"round": rid, "to": G.game(gid)["rounds"][rid]["end"]},
        )

    def twenty(self, gid, his, mirror):
        import datetime

        first = {}
        for n in range(20):
            date = (datetime.date(2023, 2, 6) + datetime.timedelta(days=n)).isoformat()
            first[date] = self.play(gid, date, his, mirror)
        return first

    def test_level_3_opens_once_when_the_last_part_holds_and_never_closes(self):
        import datetime

        g = self.level2()
        gid = g["id"]
        first = {}
        day = datetime.date(2023, 2, 6)
        his = ["up", "down", "up", "down", "up", "down"]
        right = ["up", "down", "up", "down", "up", "neither"]  # the mirror: 5 of 6
        for n in range(
            20
        ):  # 20 days of 6 stops: 120 blind reads. Its last 100: 16 days of 5 and 4, 84 percent
            date = (day + datetime.timedelta(days=n)).isoformat()
            first[date] = self.play(gid, date, his, right)
        self.assertEqual(G.game(gid)["level"], 2)  # no repeat yet
        repeat = [
            "up",
            "down",
            "up",
            "down",
            "neither",
            "down",
        ]  # himself: 5 of 6, 83 percent
        dates = sorted(first)
        for n in range(7):
            self.play(gid, dates[n], repeat, right, of=first[dates[n]])
        self.assertEqual(G.game(gid)["level"], 2)  # 7 repeated days
        self.play(gid, dates[7], repeat, right, of=first[dates[7]])
        got = G.game(gid)
        self.assertEqual(
            got["level"], 3
        )  # the eighth day: the mirror's 84 within 5 of his 83, 34 above his top side
        st, _, body = self.req("GET", f"/api/v1/games/{gid}/reading")
        self.assertEqual(st, 200, body)
        self.assertTrue(body["opens"])

    def test_a_mirror_too_far_from_him_keeps_level_2_and_says_which_part(self):
        import datetime

        g = self.level2()
        gid = g["id"]
        first = {}
        day = datetime.date(2023, 2, 6)
        his = ["up", "down", "up", "down", "up", "down"]
        poor = [
            "up",
            "down",
            "neither",
            "neither",
            "neither",
            "neither",
        ]  # the mirror: 2 of 6
        for n in range(20):
            date = (day + datetime.timedelta(days=n)).isoformat()
            first[date] = self.play(gid, date, his, poor)
        for date in sorted(first)[:8]:
            self.play(
                gid, date, his, poor, of=first[date]
            )  # himself: every stop the same
        self.assertEqual(G.game(gid)["level"], 2)
        body = self.req("GET", f"/api/v1/games/{gid}/reading")[2]
        self.assertFalse(body["opens"])
        self.assertEqual(body["missing"], ["close", "above"])
        self.assertEqual(
            (body["reads"], body["days"], body["repeat_days"]), (120, 20, 8)
        )

    def test_held_scores_how_sure_he_was_and_never_a_stop_the_day_has_not_passed(self):
        g = self.level2()
        gid = g["id"]
        # the market rises 1 percent of the open an hour from 07:00: up holds at every stop, down never
        start = S.day_bounds("2023-02-06")[0]
        self.B.minutes = lambda coin, frm, to: [
            [to - 60000, 0, 0, 0, 100 + (to - start) / 3600000, 0]
        ]
        sides = ["up", "up", "up", "down", "down", "up"]
        rid = self.play(gid, "2023-02-06", sides, sides)
        G._write(
            gid,
            "sure-x",
            "round.dealt",
            {"kind": "blind", "coin": "BTC", "date": "2023-02-07"},
        )
        open_rid = f"r{G.LOG.event_of(gid, 'sure-x')['n']}"
        got = G.game(gid)
        at = S.stops(got, got["rounds"][open_rid])[0]
        G._write(
            gid,
            "sure-p",
            "round.predicted",
            {
                "round": open_rid,
                "at": at,
                "facts": {"1h ema": "up"},
                "p": {"up": 0.6, "down": 0.2, "neither": 0.2},
                "side": "up",
                "basis": "neighbours",
                "near": [],
                "reads": 0,
            },
        )
        G._write(
            gid,
            "sure-l",
            "round.leaned",
            {"round": open_rid, "at": at, "side": "up", "sure": 3, "words": "plan"},
        )
        body = self.req("GET", f"/api/v1/games/{gid}/reading")[2]
        held = {x["sure"]: (x["reads"], x["held"]) for x in body["held"]}
        self.assertEqual(
            held, {2: (6, 4)}
        )  # the open day's 07:00 read is not scored: its next stop is still ahead
        self.assertIn(rid, G.game(gid)["rounds"])

    def test_a_move_under_a_tenth_of_a_percent_is_neither(self):
        self.assertEqual(S.held_side(100.0, 100.05, 100.0), "neither")
        self.assertEqual(S.held_side(100.0, 100.2, 100.0), "up")
        self.assertEqual(S.held_side(100.0, 99.8, 100.0), "down")
        self.assertIsNone(S.held_side(None, 100.0, 100.0))

    # ---- a fresh review of step 4, 2026-11-21
    def test_a_read_on_an_open_day_moves_no_measure_of_either_kind(self):
        """B1: the home showed his counts grow on a blind day and not on a repeat, so it told him the open day was one."""
        g = self.level2()
        gid = g["id"]
        his, right = (
            ["up", "down", "up", "down", "up", "down"],
            ["up", "down", "up", "down", "up", "neither"],
        )
        first = self.twenty(gid, his, right)
        dates = sorted(first)
        self.play(gid, dates[0], his, right, of=first[dates[0]])  # one ended repeat
        before = self.req("GET", f"/api/v1/games/{gid}/reading")[2]
        self.play(
            gid, "2023-03-06", his, right, end=False
        )  # an open blind day, read through every stop
        self.assertEqual(self.req("GET", f"/api/v1/games/{gid}/reading")[2], before)
        open_repeat = self.play(
            gid, dates[1], his, right, of=first[dates[1]], end=False
        )
        self.assertEqual(self.req("GET", f"/api/v1/games/{gid}/reading")[2], before)
        self.end(gid, open_repeat)  # ended: now it counts
        after = self.req("GET", f"/api/v1/games/{gid}/reading")[2]
        self.assertEqual((after["repeat_days"], after["reads"]), (2, 120))

    def test_level_3_opens_at_the_move_that_ends_the_day_that_completes_the_exit(self):
        g = self.level2()
        gid = g["id"]
        his, right = (
            ["up", "down", "up", "down", "up", "down"],
            ["up", "down", "up", "down", "up", "neither"],
        )
        repeat = ["up", "down", "up", "down", "neither", "down"]
        first = self.twenty(gid, his, right)
        dates = sorted(first)
        for date in dates[:7]:
            self.play(gid, date, repeat, right, of=first[date])
        last = self.play(gid, dates[7], repeat, right, of=first[dates[7]], end=False)
        self.assertEqual(G.game(gid)["level"], 2)  # every read in, the day still open
        self.end(gid, last)
        self.assertEqual(G.game(gid)["level"], 3)
        # never closes: later days that miss bring the measures down, the level stays
        import datetime

        for n in range(
            6
        ):  # new blind days where the mirror misses every stop: its last 100 fall to 53, under 50 + 5
            date = (datetime.date(2023, 3, 10) + datetime.timedelta(days=n)).isoformat()
            self.play(gid, date, his, ["neither"] * 6)
        got = self.req("GET", f"/api/v1/games/{gid}/reading")[2]
        self.assertFalse(got["opens"])
        self.assertEqual(G.game(gid)["level"], 3)

    def test_a_repeat_stop_the_first_play_did_not_read_is_left_out(self):
        g = self.level2()
        gid = g["id"]
        his = ["up", "down", "up", "down", "up", "down"]
        rid = self.play(
            gid, "2023-02-06", his, his, skip=(3,)
        )  # 5 reads on the first play
        self.play(gid, "2023-02-06", his, his, of=rid)
        got = self.req("GET", f"/api/v1/games/{gid}/reading")[2]
        self.assertEqual(got["repeat_reads"], 5)

    def test_a_game_that_can_never_deal_a_repeat_says_so(self):
        """B2: with no repeat share, or the market, the date or the prices shown, no day ever comes back."""
        for i, part in enumerate(
            (
                {"repeat_pct": 0},
                {"date_hidden": False},
                {"coin_hidden": False},
                {"prices_as_percent": False},
            )
        ):
            g = self.locked(
                f"No repeat {i}",
                blindness={**G.first_game("x", "day")["config"]["blindness"], **part},
            )
            body = self.req("GET", f"/api/v1/games/{g['id']}/reading")[2]
            self.assertFalse(body["repeats_possible"], part)
        g = self.locked("With repeats")
        self.assertTrue(
            self.req("GET", f"/api/v1/games/{g['id']}/reading")[2]["repeats_possible"]
        )


if __name__ == "__main__":
    unittest.main()
