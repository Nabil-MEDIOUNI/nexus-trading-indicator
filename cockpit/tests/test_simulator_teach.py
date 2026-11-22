"""The Simulator rebuilt for teaching freely (docs/simulator-teach-plan.md). A game made in teach mode deals days where he
places positions from the first day, with no forced read and no fixed questions, his why optional (the game detects what he
used), the talk of a position open from its placement, a talk for the day itself, and his drawings kept with the day. A
game made without the mode keeps the level rules, so old games read as they were."""

import json
import os

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_positions as TP
import test_simulator_talk as TT

import claude_runner
import simulator_games as G

M, H = 60000, 3600000
LINE = {
    "id": "d1",
    "tool": "horzray",
    "points": [{"t": 1705298400000, "p": 99.5}],
    "style": {"color": "rgba(247, 82, 95, 1)"},
}


class Teach(TP.Level3Base):
    def setUp(self):
        super().setUp()
        self.fake_dir = os.path.join(G.shared.JOURNAL_DIR, "fake-claude-teach")
        os.makedirs(self.fake_dir, exist_ok=True)
        for f in os.listdir(self.fake_dir):
            os.remove(os.path.join(self.fake_dir, f))
        path = os.path.join(self.fake_dir, "fake_claude.py")
        with open(path, "w", encoding="utf-8") as f:
            f.write(TT.FAKE)
        claude_runner.CLAUDE_CMD = path
        self.real_fetch = self.B.fetch
        self.B.fetch = lambda coin, tf, frm, to: [
            list(x) for x in self.B.minutes(coin, frm, to)
        ][::15]

    def tearDown(self):
        self.B.fetch = self.real_fetch
        claude_runner.CLAUDE_CMD = "claude"
        super().tearDown()

    def prompts(self):
        path = os.path.join(self.fake_dir, "prompts.jsonl")
        if not os.path.exists(path):
            return []
        with open(path, encoding="utf-8") as f:
            return [json.loads(x) for x in f if x.strip()]

    def teach_game(self, name="Teaching"):
        st, _, g = self.req(
            "POST",
            "/api/v1/games",
            {"name": name, "style": "day", "mode": "teach"},
            key=f"{name}-new",
        )
        self.assertEqual(st, 201, g)
        self.assertEqual(
            (g["mode"], g["status"]), ("teach", "locked")
        )  # made ready: no setup
        return g

    def test_a_teach_day_takes_a_position_at_once_and_asks_nothing(self):
        g = self.teach_game()
        r = self.deal_one(g)
        self.assertIs(r["teach"], True)
        st, _, body = self.place(g, r, "p")  # no read first, no why
        self.assertEqual(st, 201, body)
        self.assertEqual(body["positions"][0]["questions"], [])
        self.assertEqual(
            self.move(g, r, r["moment"] + 5 * M, "m")[0], 200
        )  # no answers to wait for

    def test_a_why_given_on_a_teach_day_is_kept(self):
        g = self.teach_game()
        r = self.deal_one(g)
        why = {"tools": ["liquidity"], "words": "The sweep.", "sure": 2}
        st, _, body = self.place(g, r, "p", why=why)
        self.assertEqual(st, 201, body)
        self.assertEqual(
            body["positions"][0]["why"],
            {"tools": ["liquidity"], "words": "The sweep.", "sure": 2},
        )

    def test_a_positions_talk_opens_at_its_placement_and_claude_never_sees_its_result_early(
        self,
    ):
        g = self.teach_game()
        r = self.deal_one(g)
        self.assertEqual(self.place(g, r, "p")[0], 201)
        st, _, body = self.req(
            "POST",
            f"/api/v1/games/{g['id']}/rounds/{r['id']}/talk",
            {"at": r["moment"], "words": "Is my stop well placed?"},
            key="t1",
        )
        self.assertEqual(st, 201, body)
        self.assertEqual(
            [x["by"] for x in body["positions"][0]["lesson"]["said"]], ["him", "claude"]
        )
        self.assertNotIn("The result:", self.prompts()[0])
        self.assertIsNone(body["positions"][0]["result"])

    def test_a_talk_for_the_day_itself(self):
        g = self.teach_game()
        r = self.deal_one(g)
        st, _, body = self.req(
            "POST",
            f"/api/v1/games/{g['id']}/rounds/{r['id']}/talk",
            {"words": "The weekly is down, the daily pulled back."},
            key="day-talk",
        )
        self.assertEqual(st, 201, body)
        self.assertEqual([x["by"] for x in body["talk"]["said"]], ["him", "claude"])
        self.assertIn("The weekly is down", self.prompts()[0])

    def test_his_drawings_are_kept_with_the_day(self):
        g = self.teach_game()
        r = self.deal_one(g)
        url = f"/api/v1/games/{g['id']}/rounds/{r['id']}/drawings"
        st, _, body = self.req("PUT", url, {"drawings": [LINE]}, key="dr1")
        self.assertEqual(st, 200, body)
        self.assertEqual(
            self.req("GET", f"/api/v1/games/{g['id']}/rounds/{r['id']}")[2]["drawings"],
            [LINE],
        )
        for bad in (
            [{**LINE, "tool": "laser"}],
            [{**LINE, "points": []}],
            [LINE] * 501,
            "lines",
        ):
            self.assertEqual(
                self.req("PUT", url, {"drawings": bad}, key=f"bad-{len(str(bad))}")[0],
                422,
                bad,
            )
        st, _, body = self.req("PUT", url, {"drawings": []}, key="dr2")
        self.assertEqual((st, body["drawings"]), (200, []))

    def test_a_levels_game_keeps_its_rules(self):
        g = self.locked("Levels")  # made without the mode: the levels, as before
        self.assertEqual(
            self.req("GET", f"/api/v1/games/{g['id']}")[2]["mode"], "levels"
        )
        r = self.deal_one(g)
        self.assertIs(r["teach"], False)
        st, _, body = self.place(g, r, "p")
        self.assertEqual((st, self.kind(body)), (409, "not-level-3"), body)

    def test_claude_opens_the_talk_of_a_position_he_just_placed(self):
        g = self.teach_game()
        r = self.deal_one(g)
        self.assertEqual(self.place(g, r, "p")[0], 201)
        url = f"/api/v1/games/{g['id']}/rounds/{r['id']}/talk"
        st, _, body = self.req(
            "POST", url, {"at": r["moment"], "start": True}, key="open"
        )
        self.assertEqual(st, 201, body)
        self.assertEqual(
            [x["by"] for x in body["positions"][0]["lesson"]["said"]], ["claude"]
        )
        self.assertIn("He has not written yet", self.prompts()[0])
        self.assertEqual(
            self.req("POST", url, {"at": r["moment"], "start": True}, key="open")[0],
            200,
        )
        self.assertEqual(len(self.prompts()), 1)  # asked once

    def test_a_start_is_once_per_talk_whatever_the_key_and_never_after_he_spoke(self):
        g = self.teach_game()
        r = self.deal_one(g)
        url = f"/api/v1/games/{g['id']}/rounds/{r['id']}/talk"
        self.assertEqual(self.req("POST", url, {"start": True}, key="s1")[0], 201)
        st, _, body = self.req(
            "POST", url, {"start": True}, key="s2"
        )  # a reload, a new key
        self.assertEqual(st, 200, body)
        self.assertEqual([x["by"] for x in body["talk"]["said"]], ["claude"])
        self.assertEqual(self.place(g, r, "p")[0], 201)
        st, _, body = self.req(
            "POST", url, {"at": r["moment"], "words": "Mine first."}, key="w1"
        )
        self.assertEqual(st, 201, body)
        st, _, body = self.req(
            "POST", url, {"at": r["moment"], "start": True}, key="s3"
        )
        self.assertEqual(st, 200, body)
        self.assertEqual(
            [x["by"] for x in body["positions"][0]["lesson"]["said"]], ["him", "claude"]
        )
        self.assertEqual(
            len(self.prompts()), 2
        )  # the day's start and his words, nothing more
        self.assertIn("teaching freely", self.prompts()[0])
        self.assertNotIn("Its result is", self.prompts()[0])

    def test_a_teach_game_is_made_ready_in_one_step_and_a_retry_is_one_game(self):
        body = {"name": "One step", "style": "day", "mode": "teach"}
        st, _, g = self.req("POST", "/api/v1/games", body, key="one")
        self.assertEqual((st, g["status"]), (201, "locked"))
        st, _, again = self.req("POST", "/api/v1/games", body, key="one")
        self.assertEqual((again["id"], again["status"]), (g["id"], "locked"))
        names = [x["name"] for x in self.req("GET", "/api/v1/games")[2]["games"]]
        self.assertEqual(names.count("One step"), 1)
        self.assertEqual(self.deal_one(g)["teach"], True)
        listed = [
            x
            for x in self.req("GET", "/api/v1/games")[2]["games"]
            if x["id"] == g["id"]
        ][0]
        self.assertEqual(
            (listed["mode"], listed["rounds"]), ("teach", 1)
        )  # the home knows a teach game from the list

    def test_the_sessions_he_trades_are_picked_when_the_game_is_made(self):
        body = {
            "name": "Picked",
            "style": "scalp",
            "mode": "teach",
            "sessions": ["london", "ny_am"],
        }
        st, _, g = self.req("POST", "/api/v1/games", body, key="picked")
        self.assertEqual(st, 201, g)
        self.assertEqual(g["config"]["windows"]["checkpoints"], ["london", "ny_am"])
        self.assertEqual(g["config"]["goal"]["style"], "scalp")
        for bad in ([], ["tokyo"], "london"):
            st, _, b = self.req(
                "POST",
                "/api/v1/games",
                {**body, "name": f"Bad {len(str(bad))}", "sessions": bad},
                key=f"bad-{bad}",
            )
            self.assertEqual(st, 422, b)
        st, _, b = self.req(
            "POST",
            "/api/v1/games",
            {"name": "Lv", "style": "day", "sessions": ["london"]},
            key="lv",
        )
        self.assertEqual(st, 422, b)  # a levels game sets its windows part by part
