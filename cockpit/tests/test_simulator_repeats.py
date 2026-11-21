"""Level 2 step 3, repeats unannounced (docs/simulator-level2-plan.md): a day he played comes back as a blind day, to measure
how often he agrees with himself. Run with: npm run test:server"""

import json

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_leans as TL

import simulator_games as G
import simulator_rounds as S


def played(
    n,
    at="2026-01-05T09:00:00+01:00",
    level=2,
    reads=True,
    kind="blind",
    of=None,
    given=None,
):
    r = {
        "kind": kind,
        "coin": "BTC",
        "date": f"2024-0{1 + n % 9}-1{n % 10}",
        "at": at,
        "moment": 2,
        "end": 2,
        "level": level,
    }
    if reads:
        r["leans"] = [
            {"at": 1, "side": "up", "sure": 2, "words": "plan", "given": given or at}
        ]
    if of:
        r["of"] = of
    return f"r{n}", r


def game(
    rounds, pct=10, level=2, coin_hidden=True, date_hidden=True, prices_as_percent=True
):
    blind = {
        "repeat_pct": pct,
        "coin_hidden": coin_hidden,
        "date_hidden": date_hidden,
        "prices_as_percent": prices_as_percent,
    }
    return {
        "id": "g_test",
        "level": level,
        "config": {"blindness": blind},
        "rounds": dict(rounds),
    }


def twenty(extra=()):
    """21 ended level 2 days with reads, dealt long ago, then the rounds given."""
    rs = [played(n) for n in range(1, 22)]
    return rs + list(extra)


class Picker(TL.unittest.TestCase):
    TODAY = "2026-03-01"

    def pick(self, g, key="k"):
        return S.repeat_pick(g, key, self.TODAY)

    def always(self, rounds, **kw):
        """The pick with the share at 100: the rules alone decide."""
        return self.pick(game(rounds, pct=100, **kw))

    def test_a_day_comes_back_only_when_every_rule_holds(self):
        self.assertIn(
            self.always(twenty()), [f"r{n}" for n in range(1, 12)]
        )  # 10 or more rounds dealt since

    def test_never_in_the_first_20_blind_days(self):
        self.assertIsNone(self.always([played(n) for n in range(1, 20)]))  # 19 days

    def test_never_before_10_rounds_were_dealt_since(self):
        got = {self.pick(game(twenty(), pct=100), key=f"k{i}") for i in range(200)}
        self.assertTrue(
            got <= {f"r{n}" for n in range(1, 12)}, got
        )  # r12 to r21 have fewer than 10 since

    def test_never_before_30_days(self):
        rounds = [
            played(n, at="2026-02-01T09:00:00+01:00") for n in range(1, 22)
        ]  # 28 days before 1 March
        self.assertIsNone(self.always(rounds))
        rounds = [
            played(n, at="2026-01-30T09:00:00+01:00") for n in range(1, 22)
        ]  # 30 days
        self.assertIsNotNone(self.always(rounds))

    def test_only_a_level_2_day_he_ended_and_read(self):
        no_reads = [played(n, reads=False) for n in range(1, 22)]
        self.assertIsNone(self.always(no_reads))
        level1 = [played(n, level=1) for n in range(1, 22)]
        self.assertIsNone(self.always(level1))
        open_day = dict(twenty())
        for rid in list(open_day):
            open_day[rid] = {**open_day[rid], "moment": 1}
        self.assertIsNone(self.always(open_day.items()))

    def test_a_day_comes_back_once_and_a_repeat_never_comes_back(self):
        rounds = twenty() + [
            played(30 + n, kind="repeat", of=f"r{n}") for n in range(2, 12)
        ]  # r2 to r11 came back already
        got = {self.pick(game(rounds, pct=100), key=f"k{i}") for i in range(300)}
        self.assertIn("r1", got)
        self.assertFalse(
            got & {f"r{n}" for n in range(2, 12)}, got
        )  # back once already
        self.assertFalse(
            got & {f"r{30 + n}" for n in range(2, 12)}, got
        )  # a repeat never comes back

    def test_a_game_below_level_2_never_repeats(self):
        self.assertIsNone(self.always(twenty(), level=1))

    def test_the_same_key_gives_the_same_answer(self):
        g = game(twenty(), pct=50)
        self.assertEqual(
            [self.pick(g, f"k{i}") for i in range(50)],
            [self.pick(g, f"k{i}") for i in range(50)],
        )

    def test_the_share_of_repeats_is_the_games_within_chance(self):
        g = game(twenty(), pct=10)
        n = sum(1 for i in range(1000) if self.pick(g, f"deal-{i}"))
        self.assertTrue(
            70 <= n <= 130, n
        )  # 10 percent of 1,000, three standard deviations either way
        self.assertEqual(
            sum(
                1 for i in range(1000) if self.pick(game(twenty(), pct=0), f"deal-{i}")
            ),
            0,
        )

    # ---- a fresh review of step 3, 2026-11-21
    def test_no_repeat_when_the_game_shows_the_date_the_market_or_the_prices(self):
        for shown in (
            {"date_hidden": False},
            {"coin_hidden": False},
            {"prices_as_percent": False},
        ):
            self.assertIsNone(
                self.pick(game(twenty(), pct=100, **shown)), shown
            )  # two rounds of one date: announced (B1)

    def test_exactly_twenty_blind_days_is_enough(self):
        self.assertIsNotNone(
            self.always([played(n) for n in range(1, 21)])
        )  # N6: the boundary itself

    def test_a_day_with_exactly_ten_rounds_since_can_come_back(self):
        got = {self.pick(game(twenty(), pct=100), key=f"k{i}") for i in range(400)}
        self.assertIn("r11", got)  # N6: r12 to r21 are ten rounds after it

    def test_the_30_days_count_from_his_last_read_not_from_the_deal(self):
        rounds = [
            played(n, given="2026-02-25T18:00:00+01:00") for n in range(1, 22)
        ]  # dealt in January, played 4 days ago
        self.assertIsNone(self.always(rounds))  # N3


class OnTheServer(TL.LeansBase):
    """A repeat through the API: it looks like any blind day, and it teaches the mirror nothing."""

    def setUp(self):
        super().setUp()
        import simulator_mirror as M

        self.M, self.saved_facts = M, M.facts_at
        M.facts_at = lambda coin, at, price=None: {"1h": {"ema": {"state": "up"}}}
        self.saved_pick = S.repeat_pick

    def tearDown(self):
        self.M.facts_at = self.saved_facts
        S.repeat_pick = self.saved_pick
        super().tearDown()

    def play_one(self, g, key):
        """A day dealt and played: its 07:00 read, then to its end through the stops."""
        self.gid = g["id"]
        r = self.deal_one(g, key)
        for i, s in enumerate(self.stops(r)):
            if i:
                self.assertEqual(self.move(g, r, s, f"{key}-m{i}")[0], 200)
            self.assertEqual(
                self.lean(
                    g, {**r, "moment": s}, f"{key}-a{i}", words="plan" if not i else ""
                )[0],
                201,
            )
        self.assertEqual(self.move(g, r, r["end"], f"{key}-end")[0], 200)
        return r

    def test_a_repeat_on_the_wire_is_a_blind_day_and_keeps_its_first_plays_moments(
        self,
    ):
        g = self.level2()
        first = self.play_one(g, "p1")
        S.repeat_pick = lambda game_, key, today: first[
            "id"
        ]  # the rules are the picker's tests: here it always repeats
        st, _, again = self.deal(g["id"], "p2")
        self.assertEqual(st, 201, again)
        self.assertNotEqual(again["id"], first["id"])
        self.assertEqual(again["kind"], "blind")
        self.assertEqual(again["moment"], first["moment"])
        self.assertEqual(
            sorted(again), sorted(first)
        )  # the same fields: nothing tells it apart
        self.assertEqual(again["leans"], [])
        self.assertNotIn("of", json.dumps(again))
        listed = self.req("GET", f"/api/v1/games/{g['id']}/rounds")[2]["rounds"]
        self.assertEqual({x["kind"] for x in listed}, {"blind"})
        kept = G.game(g["id"])["rounds"][again["id"]]
        self.assertEqual(
            (kept["kind"], kept["of"], kept["date"]),
            ("repeat", first["id"], G.game(g["id"])["rounds"][first["id"]]["date"]),
        )

    def test_a_repeat_is_predicted_but_its_reads_never_teach_the_mirror(self):
        g = self.level2()
        first = self.play_one(g, "p1")
        rows = len(G.game(g["id"])["mirror"])
        S.repeat_pick = lambda game_, key, today: first["id"]
        again = self.play_one(g, "p2")
        got = G.game(g["id"])
        self.assertEqual(
            len(got["mirror"]), rows
        )  # it would learn an answer it has seen
        self.assertEqual(
            len(got["rounds"][again["id"]]["predictions"]), len(self.stops(again))
        )

    def test_a_repeat_changes_no_seen_date(self):
        g = self.level2()
        first = self.play_one(g, "p1")
        seen = dict(G.game(g["id"])["seen"])
        S.repeat_pick = lambda game_, key, today: first["id"]
        self.deal_one(g, "p2")
        self.assertEqual(G.game(g["id"])["seen"], seen)

    def test_the_fold_passes_over_a_repeat_of_no_played_day(self):
        g = self.level2()
        G._write(
            g["id"],
            "bad-repeat",
            "round.dealt",
            {"kind": "repeat", "coin": "BTC", "date": "2024-01-15", "of": "r999"},
        )
        self.assertFalse(
            any(r["kind"] == "repeat" for r in G.game(g["id"])["rounds"].values())
        )

    def test_marks_on_a_repeat_never_count_in_the_exam(self):
        g = self.level2()
        first = self.play_one(g, "p1")
        S.repeat_pick = lambda game_, key, today: first["id"]
        again = self.deal_one(g, "p2")
        self.assertEqual(self.lean(g, again, "a1")[0], 201)
        before = len(G.game(g["id"])["marks"]["structure"])
        mark = {
            "unit": "structure",
            "tf": "1h",
            "shown": "1h structure is up.",
            "verdict": "wrong",
            "note": "seen before",
            "at": again["moment"],
        }
        self.assertEqual(
            self.req(
                "POST",
                f"/api/v1/games/{g['id']}/rounds/{again['id']}/reads",
                mark,
                key="mk",
            )[0],
            201,
        )
        got = G.game(g["id"])
        self.assertEqual(
            len(got["marks"]["structure"]), before
        )  # N2: a seen date is never an exam day
        self.assertEqual(
            len(got["rounds"][again["id"]]["reads"]), 1
        )  # kept with the day all the same

    def test_while_the_days_are_counted_no_deal_answers_not_even_a_repeat(self):
        import os

        g = self.level2()
        first = self.play_one(g, "p1")
        S.repeat_pick = lambda game_, key, today: first["id"]
        saved = S.INDEX
        S.INDEX = lambda: os.path.join(
            os.path.dirname(self.index), "no-index-here.sqlite"
        )
        try:
            st, _, body = self.deal(g["id"], "p2")
        finally:
            S.INDEX = saved
        self.assertEqual(
            (st, body["type"].rsplit("/", 1)[-1]), (503, "days-not-ready")
        )  # N5: one answer for every deal


class TheRealPicker(OnTheServer):
    """N6: the picker itself through the server, on real events: 21 days written to the log as the page writes them, the
    server's today 40 days ahead. A key it picks deals the repeat, and a retry of that key answers the same round."""

    test_a_repeat_on_the_wire_is_a_blind_day_and_keeps_its_first_plays_moments = None
    test_a_repeat_is_predicted_but_its_reads_never_teach_the_mirror = None
    test_a_repeat_changes_no_seen_date = None
    test_the_fold_passes_over_a_repeat_of_no_played_day = None
    test_marks_on_a_repeat_never_count_in_the_exam = None
    test_while_the_days_are_counted_no_deal_answers_not_even_a_repeat = None

    def test_the_real_picker_deals_a_repeat_and_a_retry_answers_it_again(self):
        import datetime

        g = self.level2("Repeats")
        gid = g["id"]
        for n in range(21):
            date = (datetime.date(2023, 1, 2) + datetime.timedelta(days=n)).isoformat()
            G._write(
                gid,
                f"w-deal-{n}",
                "round.dealt",
                {"kind": "blind", "coin": "BTC", "date": date},
            )
            rid = f"r{G.LOG.event_of(gid, f'w-deal-{n}')['n']}"
            start, end = S.day_bounds(date)
            G._write(
                gid,
                f"w-read-{n}",
                "round.leaned",
                {"round": rid, "at": start, "side": "up", "sure": 2, "words": "plan"},
            )
            G._write(gid, f"w-end-{n}", "round.moved", {"round": rid, "to": end})
        later = (datetime.date.today() + datetime.timedelta(days=40)).isoformat()
        S.TODAY = lambda: later
        now = G.game(gid)
        key = next(
            f"rk{k}" for k in range(2000) if self.saved_pick(now, f"rk{k}", later)
        )
        st, _, again = self.deal(gid, key)
        self.assertEqual(st, 201, again)
        kept = G.game(gid)["rounds"][again["id"]]
        self.assertEqual((kept["kind"], again["kind"]), ("repeat", "blind"))
        st, h, same = self.deal(gid, key)
        self.assertEqual(
            (st, h.get("Idempotent-Replayed"), same["id"]), (200, "true", again["id"])
        )


if __name__ == "__main__":
    TL.unittest.main()
