"""The review follows what is there now (the trader, 2026-10-11: "i deleted claude's message and mine and i changed the
position place and then locked it again. it seems like the system and claude are not smart to random changes like i did, we
need stress testing stuff like that random ... everything is connected to each other and we need to make sure everything
updates itself by itself"). The trader's own sequence first, then a seeded random run of every action the page has, with what
must hold after each step. A fake Claude keeps every prompt it is given, so the test reads what Claude saw.
Run with: npm run test:server"""

import pathlib
import json
import os
import random
import re
import unittest

import test_server as base  # the shared server setup (never the real cockpit/data)

server = base.server
import trade_picture  # noqa: E402

trade_picture.trade_story = lambda trade: None

FAKE = r"""import sys, os, re
prompt = sys.stdin.read()
d = os.path.dirname(os.path.abspath(__file__))
n = len([f for f in os.listdir(d) if f.startswith("prompt-")])
open(os.path.join(d, f"prompt-{n:04d}.txt"), "w", encoding="utf-8").write(prompt)
if "WRITE WHAT HAPPENED" in prompt:
    print("STORY: 05:00 | Price took the Asia high")
    sys.exit(0)
if "PROPOSE THE VERDICT" in prompt:
    print("RIGHT: Clean sweep")
    print("GRADE: A | A clean sweep")
    sys.exit(0)
tok = re.findall(r"TRADER: [^\n]*?(tok\d+)", prompt)
print("I read " + (tok[-1] if tok else "nothing"))
print("SYSTEM: 05:00 | flag for " + (tok[-1] if tok else "nothing"))
"""

MINE = {
    "coin": "BTC",
    "tf": "5m",
    "side": 1,
    "entryTime": 1791143700000,
    "entry": 50.0,
    "stop": 49.0,
    "target": 53.0,
}


def SNAP(t):
    return {
        "moment": "x",
        "drawings": [
            {
                "tool": "the trade's position (long)",
                "points": [
                    {"price": t["entry"]},
                    {"price": t["stop"]},
                    {"price": t["target"]},
                    {"price": t["entry"]},
                ],
            }
        ],
    }


class Follows(base.ServerCase):
    def setUp(self):
        super().setUp()
        os.makedirs(server.shared.REVIEWS_DIR, exist_ok=True)
        for f in os.listdir(server.shared.REVIEWS_DIR):
            if f.endswith((".json", ".jsonl", ".txt", ".py")):
                os.remove(os.path.join(server.shared.REVIEWS_DIR, f))
        self.fake_dir = os.path.join(server.shared.REVIEWS_DIR, "fake")
        os.makedirs(self.fake_dir, exist_ok=True)
        for f in os.listdir(self.fake_dir):
            os.remove(os.path.join(self.fake_dir, f))
        fake = os.path.join(self.fake_dir, "fake_claude.py")
        with open(fake, "w", encoding="utf-8") as f:
            f.write(FAKE)
        server.claude_runner.CLAUDE_CMD = fake
        self._play = server.reviews_api.play_position
        server.reviews_api.play_position = lambda coin, p, market=False: {
            "exit": "target",
            "R": 3.0,
            "at": p["entryTime"] + 60000,
            "mins": 1,
        }
        self.t = self.api.call(
            "POST", "/api/reviews/trades", dict(MINE, source="mine")
        )[1]["trade"]
        self.tok = 0

    def tearDown(self):
        server.reviews_api.play_position = self._play
        server.claude_runner.CLAUDE_CMD = "claude"
        super().tearDown()

    # ---- the page's actions
    def call(self, path, body=None):
        return self.api.call("POST", path, dict({"id": self.t["id"]}, **(body or {})))

    def trade(self):
        return [
            x
            for x in self.api.call("GET", "/api/reviews/trades")[1]["trades"]
            if x["id"] == self.t["id"]
        ][0]

    def go(self):
        t = self.trade()
        return self.call(
            "/api/reviews/trades/update",
            {"changes": {"ready": True, "entryChart": SNAP(t)}},
        )

    def ask(self):
        self.tok += 1
        return self.call(
            "/api/reviews/trades/ask", {"message": f"tok{self.tok} what do you see"}
        ), f"tok{self.tok}"

    def last_prompt(self):
        files = sorted(f for f in os.listdir(self.fake_dir) if f.startswith("prompt-"))
        with open(os.path.join(self.fake_dir, files[-1]), encoding="utf-8") as f:
            return f.read()

    def delete(self, ids):
        d = [m for m in self.trade()["dialog"] if m["id"] not in ids]
        return self.call("/api/reviews/trades/update", {"changes": {"dialog": d}})

    def move(self, dp):
        t = self.trade()
        return self.call(
            "/api/reviews/trades/update",
            {
                "changes": {
                    "entry": t["entry"] + dp,
                    "stop": t["stop"] + dp,
                    "target": t["target"] + dp,
                }
            },
        )

    def lock(self, on):
        return self.call("/api/reviews/trades/lock", {"locked": on})

    def notes(self):
        p = os.path.join(server.shared.REVIEWS_DIR, "system-notes.json")
        return (
            json.loads(pathlib.Path(p).read_text(encoding="utf-8"))
            if os.path.exists(p)
            else []
        )

    # ---- the trader's own sequence, 2026-10-11
    def test_lock_talk_delete_both_unlock_move_lock_talk_again(self):
        self.assertEqual(self.go()[0], 200)
        self.assertEqual(self.lock(True)[0], 200)
        (st, body), tok1 = self.ask()
        self.assertEqual(st, 200, body)
        d = body["trade"]["dialog"]
        self.assertEqual(len(d), 2)
        self.assertEqual([n["status"] for n in self.notes()], ["open"])
        # both messages deleted: the flag of Claude's goes with them
        self.assertEqual(self.delete([m["id"] for m in d])[0], 200)
        self.assertEqual([n["status"] for n in self.notes()], ["withdrawn"])
        # an undo brings the messages back, and the flag with them; then they are deleted again
        self.assertEqual(
            self.call("/api/reviews/trades/update", {"changes": {"dialog": d}})[0], 200
        )
        self.assertEqual([n["status"] for n in self.notes()], ["open"])
        self.delete([m["id"] for m in d])
        self.assertEqual([n["status"] for n in self.notes()], ["withdrawn"])
        # unlocked and moved: the read of the old position is gone, Go again, a lock is refused until then
        self.assertEqual(self.lock(False)[0], 200)
        self.assertEqual(self.move(0.5)[0], 200)
        t = self.trade()
        self.assertEqual(
            (t["ready"], t.get("entryChart"), len(t["positionLog"])), (False, None, 1)
        )
        self.assertEqual(self.lock(True)[0], 400)
        self.assertEqual(self.go()[0], 200)
        self.assertEqual(self.lock(True)[0], 200)
        # the new talk: nothing of the deleted messages, no withdrawn flag, the new position and the move said
        (st, body), tok2 = self.ask()
        self.assertEqual(st, 200, body)
        p = self.last_prompt()
        self.assertNotIn(tok1, p)
        self.assertIn(tok2, p)
        self.assertNotIn(
            "flag for " + tok1,
            p.split("KNOWN SYSTEM NOTES", 1)[1].split("EVERY TIMEFRAME", 1)[0],
        )
        self.assertIn(
            "THE TRADER MOVED THE POSITION here (it was entry 50, stop 49, target 53", p
        )
        self.assertIn('"entry":50.5', p.replace(" ", ""))

    def test_the_story_and_the_proposal_know_what_they_were_written_from(self):
        self.go()
        (st, body), tok1 = self.ask()
        t = self.call("/api/reviews/trades/story")[1]["trade"]
        ids = [m["id"] for m in t["dialog"]]
        self.assertEqual(
            (t["storyIds"], t["storyPos"]),
            (ids, [1, MINE["entryTime"], 50.0, 49.0, 53.0]),
        )
        t = self.call("/api/reviews/trades/verdict")[1]["trade"]
        self.assertEqual(
            (t["proposal"]["ids"], t["proposal"]["pos"]), (ids, t["storyPos"])
        )
        # a message deleted and the talk going on: the stored ids tell the story's talk from the one now
        self.delete([ids[0]])
        self.ask()
        t = self.trade()
        self.assertNotEqual([m["id"] for m in t["dialog"]], t["storyIds"])

    def test_start_the_talk_over_and_clean_the_review(self):
        self.go()
        self.ask()
        self.call(
            "/api/reviews/trades/update",
            {"changes": {"name": "London sweep", "grade": "A", "gradeWhy": "clean"}},
        )
        self.call("/api/reviews/trades/story")
        self.lock(True)
        t = self.call("/api/reviews/trades/restart", {"kind": "talk"})[1]["trade"]
        self.assertEqual(
            (t["dialog"], t["story"], t.get("proposal"), t.get("redo")),
            ([], [], None, None),
        )
        self.assertEqual(
            (t["name"], t["grade"], t["gradeWhy"], t["locked"], t["ready"]),
            ("London sweep", "A", "clean", True, True),
        )
        self.assertEqual(t["versions"][-1]["why"], "started the talk over")
        t = self.call("/api/reviews/trades/restart", {"kind": "review"})[1]["trade"]
        self.assertEqual(
            (
                t["name"],
                t["grade"],
                t["locked"],
                t["ready"],
                t.get("entryChart"),
                t.get("result"),
            ),
            ("", None, False, False, None, None),
        )
        self.assertEqual((t["entry"], t["stop"], t["target"]), (50.0, 49.0, 53.0))
        self.assertEqual(
            [v["why"] for v in t["versions"]], ["started the talk over", "cleaned"]
        )
        self.assertEqual(
            self.call("/api/reviews/trades/restart", {"kind": "everything"})[0], 400
        )

    # ---- the random run: every action in any order; what must hold after each step
    def test_a_random_run_of_every_action_keeps_everything_in_step(self):
        rnd = random.Random(20261011)
        deleted, withdrawn_flags = set(), set()
        counts = {}
        for step in range(160):
            t = self.trade()
            act = rnd.choice(
                [
                    "go",
                    "ask",
                    "ask",
                    "delete",
                    "move",
                    "lock",
                    "unlock",
                    "story",
                    "verdict",
                    "talk-over",
                    "clean",
                ]
            )
            counts[act] = counts.get(act, 0) + 1
            if act == "go":
                st = self.go()[0]
            elif act == "ask":
                (st, body), tok = self.ask()
                if st == 200:
                    p = self.last_prompt()
                    for gone in deleted:  # nothing deleted reaches Claude
                        self.assertNotRegex(p, rf"TRADER: {gone}\b", f"step {step}")
                    known = p.split("KNOWN SYSTEM NOTES", 1)[1].split(
                        "EVERY TIMEFRAME", 1
                    )[0]
                    for flag in withdrawn_flags:
                        self.assertNotRegex(
                            known, re.escape(flag) + r"\b", f"step {step}"
                        )
                    if self.trade().get("positionLog"):
                        self.assertIn(
                            "THE TRADER MOVED THE POSITION", p, f"step {step}"
                        )
                    now = self.trade()
                    self.assertIn(
                        f'"stop":{now["stop"]:g}',
                        p.replace(" ", ""),
                        f"step {step}: the entry read is the position now",
                    )
            elif act == "delete" and t["dialog"]:
                gone = rnd.sample(t["dialog"], rnd.randint(1, len(t["dialog"])))
                for m in gone:
                    deleted.update(
                        x for x in [m["text"].split()[0]] if x.startswith("tok")
                    )
                    if m["from"] == "claude":
                        withdrawn_flags.update(x["text"] for x in m.get("system") or [])
                st = self.delete({m["id"] for m in gone})[0]
                self.assertEqual(st, 200)
            elif act == "move":
                st = self.move(rnd.choice([-0.3, 0.2, 0.4]))[0]
                self.assertEqual(
                    st,
                    400 if t.get("locked") else 200,
                    f"step {step}: a locked position never moves",
                )
                if st == 200 and t.get("ready") is not False:
                    now = self.trade()
                    self.assertEqual(
                        (now["ready"], now.get("entryChart")),
                        (False, None),
                        f"step {step}: a move clears the read",
                    )
            elif act == "lock":
                st = self.lock(True)[0]
                self.assertEqual(
                    st,
                    400 if t.get("ready") is False else 200,
                    f"step {step}: a lock needs the read of this position",
                )
            elif act == "unlock":
                st = self.lock(False)[0]
            elif act == "story":
                st = self.call("/api/reviews/trades/story")[0]
                if st == 200:
                    now = self.trade()
                    self.assertEqual(now["storyIds"], [m["id"] for m in now["dialog"]])
            elif act == "verdict":
                st = self.call("/api/reviews/trades/verdict")[0]
            elif act == "talk-over":
                st = self.call("/api/reviews/trades/restart", {"kind": "talk"})[0]
                now = self.trade()
                self.assertEqual(
                    (now["dialog"], now["story"], now.get("proposal")), ([], [], None)
                )
                deleted.update(
                    m["text"].split()[0]
                    for m in t["dialog"]
                    if m["text"].startswith("tok")
                )
                # their flags stay open: the talk was started over, its flags were not withdrawn by the trader
            else:  # clean
                st = self.call("/api/reviews/trades/restart", {"kind": "review"})[0]
                now = self.trade()
                self.assertEqual(
                    (now["ready"], now["locked"], now["name"], now["dialog"]),
                    (False, False, "", []),
                )
                deleted.update(
                    m["text"].split()[0]
                    for m in t["dialog"]
                    if m["text"].startswith("tok")
                )
            # always: the open notes are never those of a deleted message
            open_texts = {n["text"] for n in self.notes() if n["status"] == "open"}
            self.assertFalse(open_texts & withdrawn_flags, f"step {step} {act}")
            self.assertIn(st, (200, 400), f"step {step} {act}")
        # every action ran
        self.assertGreaterEqual(min(counts.values()), 5, counts)


if __name__ == "__main__":
    unittest.main()
