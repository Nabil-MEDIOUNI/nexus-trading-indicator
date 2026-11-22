"""Settings, Your data (the trader, 2026-11-22: Settings current with the Simulator). Export everything holds the
Simulator's games, each game's events as its log keeps them: his reads, positions, skips and words are his data. Delete
everything leaves the games, as Settings says: a game is archived, never deleted."""

import json
import os

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_rounds as TR

import simulator_games as G


class Export(TR.RoundsBase):
    def test_export_holds_every_game_with_its_events(self):
        a = self.locked("Exported one")
        b = self.locked("Exported two")
        st, _, body = self.req("GET", "/api/data/export")
        self.assertEqual(st, 200, body)
        games = body["simulator"]["games"]
        self.assertEqual(sorted(games), sorted([a["id"], b["id"]]))
        with open(os.path.join(G.ROOT, a["id"], "events.jsonl"), encoding="utf-8") as f:
            logged = [json.loads(x) for x in f if x.strip()]
        self.assertEqual(games[a["id"]], logged)  # as the log keeps them, every one
        self.assertTrue(len(logged) >= 2)  # made and locked, at least

    def test_a_line_cut_in_half_a_character_is_left_out_never_the_export(self):
        """A review of 1c, N9: a crash mid write can cut a line inside a character. Read as text it broke the export."""
        g = self.locked("Cut")
        path = os.path.join(G.ROOT, g["id"], "events.jsonl")
        with open(path, "ab") as f:
            # "caf" and the first of the two bytes of an e with an accent in UTF-8: a line cut inside a character
            f.write(b'{"type": "round.read", "data": {"note": "caf' + bytes([0xC3]))
        st, _, body = self.req("GET", "/api/data/export")
        self.assertEqual(st, 200, body)
        self.assertTrue(
            len(body["simulator"]["games"][g["id"]]) >= 2
        )  # the lines before it are all there

    def test_delete_everything_leaves_the_games(self):
        g = self.locked("Kept")
        st, _, body = self.req("POST", "/api/data/delete", {"confirm": "DELETE"})
        self.assertEqual(st, 200, body)
        self.assertEqual(self.req("GET", f"/api/v1/games/{g['id']}")[0], 200)
