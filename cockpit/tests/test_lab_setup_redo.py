"""Claude redoes a whole setup (D119; the trader, 2026-10-12: "I would prefer London Asia sweep ... the reverse could happen
... you have to redo them with Claude and apply"). A stand-in for Claude keeps every prompt; the test reads what Claude was told
and checks what was applied: the name, one script replacing the old lines, each trade redone and used, nothing left over.
Run with: npm run test:server"""

import pathlib
import json
import os
import unittest

import test_server as base  # the shared server setup (never the real cockpit/data)

server = base.server

FAKE = r"""import sys, os
prompt = sys.stdin.read()
d = os.path.dirname(os.path.abspath(__file__))
n = len([f for f in os.listdir(d) if f.startswith("prompt-")])
open(os.path.join(d, f"prompt-{n:04d}.txt"), "w", encoding="utf-8").write(prompt)
if "WRITE THE ONE SCRIPT" in prompt:
    if "NO SCRIPT PLEASE" in prompt:
        print("I cannot.")
        sys.exit(0)
    print("STEP: must | In London before 10:59 price touches the Asia high or low, a touch to the tick counts | | session level")
    print("STEP: must | Within six 5m candles a 5m internal change of character closes the other way | | structure")
    print("STEP: must | Entry a few pips past the 0.5 of the fib, toward the sweep | | the trader's fib")
    print("STEP: nice | The 1m internal turns with the 5m change of character | | structure")
    print("VALID: It counts against the higher timeframe bias")
    print("INVALID: London closes before the order fills")
    sys.exit(0)
if "REDO THIS REVIEW" in prompt:
    print("STORY: 09:25 | London touched the Asia high and closed back below it")
    print("STORY: 09:30 | The 5m changed character down")
    print("RIGHT: Asia high touched")
    print("RIGHT: Entry at the 0.5")
    print("GRADE: A+ | The sweep and the turn inside London")
    print("NAME: London Asia Sweep, 5m CHoCH 0.5")
    print("STEP: must | ignored | | structure")
    sys.exit(0)
print("a talk answer")
"""

MINE = {
    "source": "mine",
    "coin": "SOL",
    "tf": "5m",
    "side": -1,
    "entry": 121.11,
    "stop": 121.28,
    "target": 120.86,
}


class SetupRedo(base.ServerCase):
    def setUp(self):
        super().setUp()
        os.makedirs(server.LAB_DIR, exist_ok=True)
        for f in os.listdir(server.LAB_DIR):
            if f.endswith((".json", ".jsonl")):
                os.remove(os.path.join(server.LAB_DIR, f))
        self.fake_dir = os.path.join(server.LAB_DIR, "fake")
        os.makedirs(self.fake_dir, exist_ok=True)
        for f in os.listdir(self.fake_dir):
            os.remove(os.path.join(self.fake_dir, f))
        fake = os.path.join(self.fake_dir, "fake_claude.py")
        with open(fake, "w", encoding="utf-8") as f:
            f.write(FAKE)
        server.CLAUDE_CMD = fake
        self.ids = []
        for k, at in enumerate((1791145161070, 1791660836615)):
            t = self.api.call(
                "POST", "/api/lab/trades", dict(MINE, entryTime=at - at % 300000)
            )[1]["trade"]
            self.api.call(
                "POST",
                "/api/lab/trades/update",
                {
                    "id": t["id"],
                    "changes": {
                        "name": "Asia High Touch, 5min CHoCH 0.5",
                        "grade": "A",
                        "dialog": [
                            {
                                "from": "trader",
                                "text": f"trade {k}: London swept the Asia high",
                            },
                            {
                                "from": "claude",
                                "text": "Done.",
                                "done": "All there.",
                                "wrapped": True,
                                "settled": [
                                    {"kind": "must", "text": "The touch counts"}
                                ],
                            },
                        ],
                    },
                },
            )
            self.ids.append(t["id"])
        for text in (
            "The touch counts",
            "The touch counts.",
            "A touch to the tick counts",
        ):
            self.api.call(
                "POST",
                "/api/lab/ground",
                {
                    "text": text,
                    "setup": "Asia High Touch, 5min CHoCH 0.5",
                    "kind": "step",
                },
            )
        self.api.call(
            "POST",
            "/api/lab/ground",
            {"text": "An agreed line for every trade", "setup": "", "kind": "step"},
        )

    def tearDown(self):
        server.CLAUDE_CMD = "claude"
        super().tearDown()

    def prompts(self):
        return [
            pathlib.Path(os.path.join(self.fake_dir, f)).read_text(encoding="utf-8")
            for f in sorted(os.listdir(self.fake_dir))
            if f.startswith("prompt-")
        ]

    def body(self, **over):
        return dict(
            {
                "name": "London Asia Sweep, 5m CHoCH 0.5",
                "ids": self.ids,
                "brief": "The quick trade: only the 5m and 1m matter.",
                "retire": ["Asia High Touch, 5min CHoCH 0.5"],
            },
            **over,
        )

    def test_the_setup_is_renamed_scripted_once_for_both_ways_and_each_trade_redone(
        self,
    ):
        status, got = self.api.call("POST", "/api/lab/setups/redo", self.body())
        self.assertEqual(status, 200, got)
        self.assertEqual(got["script"], 6)
        trades = {
            t["id"]: t for t in self.api.call("GET", "/api/lab/trades")[1]["trades"]
        }
        for i in self.ids:
            t = trades[i]
            self.assertEqual(t["name"], "London Asia Sweep, 5m CHoCH 0.5")
            self.assertEqual(t["grade"], "A+")  # Claude's redo applied, without a click
            self.assertEqual(t["tags"], ["Asia high touched", "Entry at the 0.5"])
            self.assertEqual(len(t["story"]), 2)
            self.assertTrue(t["filledAt"])
            self.assertIsNone(t.get("redo"))  # nothing left over on the page
            self.assertEqual(
                t["versions"][-1]["why"], "before Claude's new review was used"
            )  # the review before is kept
        ground = self.api.call("GET", "/api/lab/ground")[1]["ground"]
        mine = [
            g["text"] for g in ground if g["setup"] == "London Asia Sweep, 5m CHoCH 0.5"
        ]
        self.assertEqual(
            len(mine), 6
        )  # one script, the redo's own script lines not added
        self.assertNotIn("ignored", mine)
        self.assertEqual(
            [g for g in ground if g["setup"] == "Asia High Touch, 5min CHoCH 0.5"], []
        )  # the old lines gone
        self.assertIn(
            "An agreed line for every trade", [g["text"] for g in ground]
        )  # lines of every trade stay
        ps = self.prompts()
        script = [p for p in ps if "WRITE THE ONE SCRIPT" in p][0]
        for want in (
            "BOTH DIRECTIONS",
            "The quick trade: only the 5m and 1m matter.",
            "trade 0: London swept",
            "trade 1: London swept",
            "A touch to the tick counts",
            "An agreed line for every trade",
            "never judges the trader",
        ):
            self.assertIn(want, script)
        redos = [p for p in ps if "REDO THIS REVIEW" in p]
        self.assertEqual(len(redos), 2)
        for p in redos:
            self.assertIn("THIS TRADE'S SETUP, IN THE TRADER'S WORDS", p)
            self.assertIn("The setup is London Asia Sweep, 5m CHoCH 0.5", p)

    def test_no_script_from_claude_changes_nothing(self):
        before = self.api.call("GET", "/api/lab/trades")[1]["trades"]
        g0 = self.api.call("GET", "/api/lab/ground")[1]["ground"]
        status, got = self.api.call(
            "POST", "/api/lab/setups/redo", self.body(brief="NO SCRIPT PLEASE")
        )
        self.assertEqual(status, 502)
        self.assertEqual(
            json.dumps(
                self.api.call("GET", "/api/lab/trades")[1]["trades"], sort_keys=True
            ),
            json.dumps(before, sort_keys=True),
        )
        self.assertEqual(self.api.call("GET", "/api/lab/ground")[1]["ground"], g0)

    def test_the_request_needs_a_name_trades_and_the_traders_words(self):
        for bad in ({"name": ""}, {"ids": []}, {"brief": ""}):
            self.assertEqual(
                self.api.call("POST", "/api/lab/setups/redo", self.body(**bad))[0], 400
            )


if __name__ == "__main__":
    unittest.main()
