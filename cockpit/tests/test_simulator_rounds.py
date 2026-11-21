"""The dealer of the Simulator's days (docs/simulator-level1-plan.md step 1, server/simulator_rounds.py).

A locked game deals a round: a readable date of one of its learning markets, before its sealed months, a weekday unless it
deals weekends, never a date it has seen, never from its watched live date on. The same key deals the same round, the answer
never names what the game hides, and a game with no day left says so. Run with: npm run test:server"""

import os
import tempfile
import time

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_games as T  # the games API's helpers (GamesBase) and its test server
from test_readable_days import History, utc

import readable_days as R
import simulator_games as G
import simulator_rounds as S


class RoundsBase(T.GamesBase):
    """The helpers: a small history, its index, a locked game, a deal. No test of its own."""

    def setUp(self):
        super().setUp()
        self.h = History()
        fd, self.index = tempfile.mkstemp(suffix=".sqlite")
        os.close(fd)
        os.remove(self.index)
        self.saved = S.INDEX, S.TODAY
        S.INDEX = lambda: self.index
        S.TODAY = lambda: (
            "2025-03-01"
        )  # the sealed months count back from this Berlin date

    def tearDown(self):
        S.INDEX, S.TODAY = self.saved
        self.h.close()
        if os.path.exists(self.index):
            os.remove(self.index)
        super().tearDown()

    def days(self, coin, dates, every=1):
        """Whole Berlin days of 5 minute candles (winter: from 23:00 UTC the day before)."""
        for d in dates:
            y, m, dd = (int(x) for x in d.split("-"))
            self.h.candles(coin, utc(y, m, dd, 0) - 3600000, 288, every)
        R.build(
            self.h.path,
            self.index,
            (
                "BTC",
                "ETH",
                "SOL",
                "XRP",
                "LTC",
                "DOGE",
                "ADA",
                "XLM",
                "SUI",
                "LINK",
                "AAVE",
            ),
        )

    def locked(self, name="Dealt", **parts):
        g, _ = self.create(name)
        for part, value in parts.items():
            v = self.req("GET", f"/api/v1/games/{g['id']}")[2]
            st, _, _ = self.req(
                "PUT",
                f"/api/v1/games/{g['id']}/config/{part}",
                {**v["config"][part], **value},
                key=f"{name}-{part}",
                match=f'"{v["version"]}"',
            )
            self.assertEqual(st, 200)
        v = self.req("GET", f"/api/v1/games/{g['id']}")[2]
        st, _, lk = self.req(
            "POST",
            f"/api/v1/games/{g['id']}/lock",
            {},
            key=f"{name}-lock",
            match=f'"{v["version"]}"',
        )
        self.assertEqual(st, 200, lk)
        return lk

    def dealt(self, gid):
        """The market and date of the game's newest round, as the server keeps them (the answers never show them)."""
        rounds = G.game(gid)["rounds"]
        last = rounds[max(rounds, key=lambda r: int(r[1:]))]
        return (last["coin"], last["date"])

    def deal(self, gid, key, kind="blind"):
        return self.req("POST", f"/api/v1/games/{gid}/rounds", {"kind": kind}, key=key)


class Rounds(RoundsBase):
    def test_a_round_is_a_readable_unseen_weekday_of_a_learning_market_before_the_sealed_months(
        self,
    ):
        # Tue 2024-01-09 to Thu 2024-01-11 readable on BTC, Sat 2024-01-13 too, the 12th thin, March 2024 inside 12 sealed months
        self.days(
            "BTC",
            ["2024-01-09", "2024-01-10", "2024-01-11", "2024-01-13", "2024-03-05"],
        )
        self.days("BTC", ["2024-01-12"], every=3)
        self.days(
            "AAVE", ["2024-01-16"]
        )  # a test market of the first game: never dealt
        g = self.locked(days={"sealed_months": 12})
        got = set()
        for i in range(3):
            st, _, r = self.deal(g["id"], f"k{i}")
            self.assertEqual(st, 201, r)
            got.add(self.dealt(g["id"]))
        self.assertEqual(
            got, {("BTC", "2024-01-09"), ("BTC", "2024-01-10"), ("BTC", "2024-01-11")}
        )
        self.problem(self.deal(g["id"], "k3"), 409, "no-day-left")

    def test_a_date_dealt_is_seen_on_every_market_and_never_dealt_blind_again(self):
        self.days("BTC", ["2024-01-09", "2024-01-10"])
        self.days("ETH", ["2024-01-09", "2024-01-10"])
        g = self.locked()
        dates = []
        for i in range(2):
            st, _, r = self.deal(g["id"], f"s{i}")
            self.assertEqual(st, 201, r)
            dates.append(self.dealt(g["id"])[1])
        self.assertEqual(
            sorted(dates), ["2024-01-09", "2024-01-10"]
        )  # each date once, whatever the market
        self.problem(self.deal(g["id"], "s2"), 409, "no-day-left")

    def test_the_same_key_deals_the_same_round_another_key_another(self):
        self.days("BTC", ["2024-01-09", "2024-01-10", "2024-01-11", "2024-01-12"])
        g = self.locked()
        st, h, a = self.deal(g["id"], "same")
        self.assertEqual(st, 201)
        st, h, again = self.deal(g["id"], "same")  # a retry after a dropped answer
        self.assertEqual(h.get("Idempotent-Replayed"), "true")
        self.assertEqual(again["id"], a["id"])
        st, _, b = self.deal(g["id"], "other")
        self.assertNotEqual(b["id"], a["id"])
        self.assertEqual(self.req("GET", f"/api/v1/games/{g['id']}")[2]["rounds"], 2)

    def test_what_the_game_hides_is_never_in_the_answer(self):
        self.days("BTC", ["2024-01-09"])
        self.days("ETH", ["2024-01-10"])
        g = self.locked("Hidden")
        st, _, r = self.deal(g["id"], "h1")
        self.assertEqual(st, 201)
        self.assertNotIn("coin", r)
        self.assertNotIn("date", r)
        game_answer = self.req("GET", f"/api/v1/games/{g['id']}")[2]
        game_answer.pop(
            "config"
        )  # the game's own settings list its learning markets: no leak
        text = (
            str(r)
            + str(self.req("GET", f"/api/v1/games/{g['id']}/rounds")[2])
            + str(self.req("GET", f"/api/v1/games/{g['id']}/rounds/{r['id']}")[2])
            + str(game_answer)
        )
        for word in ("BTC", "ETH", "2024-01-09", "2024-01-10"):
            self.assertNotIn(word, text)
        shown = self.locked(
            "Shown", blindness={"coin_hidden": False, "date_hidden": False}
        )
        st, _, r = self.deal(shown["id"], "h2")
        self.assertIn(r["coin"], ("BTC", "ETH"))
        self.assertIn(r["date"], ("2024-01-09", "2024-01-10"))

    def test_from_the_watched_live_date_on_nothing_is_dealt_blind(self):
        self.days("BTC", ["2024-01-09", "2024-01-10", "2024-01-11"])
        g = self.locked(days={"watched_live_from": "2024-01-10"})
        st, _, _ = self.deal(g["id"], "w1")
        self.assertEqual(self.dealt(g["id"]), ("BTC", "2024-01-09"))
        self.problem(self.deal(g["id"], "w2"), 409, "no-day-left")

    def test_only_a_locked_game_deals_and_a_wrong_kind_or_no_key_is_refused(self):
        self.days("BTC", ["2024-01-09"])
        d, _ = self.create("Draft")
        self.problem(self.deal(d["id"], "d1"), 409, "game-not-locked")
        g = self.locked()
        self.problem(self.deal(g["id"], "d2", kind="sideways"), 422, "invalid")
        self.problem(
            self.req("POST", f"/api/v1/games/{g['id']}/rounds", {"kind": "blind"}),
            400,
            "idempotency-key-missing",
        )
        self.problem(self.deal("g_nosuchgame", "d3"), 404, "game-not-found")

    def test_without_the_index_the_game_says_the_days_are_not_ready(self):
        g = self.locked()
        S.INDEX = lambda: os.path.join(tempfile.gettempdir(), "no-such-index.sqlite")
        self.problem(self.deal(g["id"], "n1"), 503, "days-not-ready")

    def test_while_a_learning_market_is_still_being_counted_the_days_are_not_ready(
        self,
    ):
        # a fresh review, 2026-11-21: during the first count the dealer drew from the markets counted so far, or said no day
        # was left when none was counted yet
        self.h.candles("BTC", utc(2024, 1, 8, 23), 288)
        R.build(
            self.h.path, self.index, ("BTC",)
        )  # ETH, SOL and the others not counted yet
        g = self.locked()
        self.problem(self.deal(g["id"], "nr1"), 503, "days-not-ready")

    def test_a_date_dealt_in_one_game_is_never_dealt_blind_in_another(self):
        # the trader is one person: what he saw in one game he has seen (docs/simulator.md, Seen)
        self.days("BTC", ["2024-01-09", "2024-01-10"])
        a = self.locked("First")
        self.assertEqual(self.deal(a["id"], "x1")[0], 201)
        first = self.dealt(a["id"])[1]
        b = self.locked("Second")
        self.assertEqual(self.deal(b["id"], "y1")[0], 201)
        self.assertNotEqual(self.dealt(b["id"])[1], first)
        self.problem(self.deal(b["id"], "y2"), 409, "no-day-left")

    def test_a_deal_is_fast_on_a_game_of_many_rounds(self):
        dates = []
        t = utc(2023, 1, 2, 0)
        for i in range(400):
            dates.append(time.strftime("%Y-%m-%d", time.gmtime(t / 1000 + i * 86400)))
        self.days("BTC", dates)
        g = self.locked(days={"weekends": True})
        for i in range(200):
            self.assertEqual(self.deal(g["id"], f"m{i}")[0], 201)
        t0 = time.perf_counter()
        self.assertEqual(self.deal(g["id"], "last")[0], 201)
        self.assertLess(time.perf_counter() - t0, 0.5)
