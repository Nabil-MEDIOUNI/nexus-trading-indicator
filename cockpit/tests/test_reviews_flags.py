"""The flags of Claude's as a loop: each flag grouped by the check it names, fixed with its proof, checked again by Claude
on the trade as the code reads it now, and kept fed to Claude while it still holds. A stand-in for Claude keeps every prompt.
Run with: npm run test:server"""

import pathlib
import os
import unittest

import test_server as base  # the shared server setup (never the real cockpit/data)

server = base.server
reviews_flags = server.reviews_flags

FAKE = r"""import sys, os
prompt = sys.stdin.read()
d = os.path.dirname(os.path.abspath(__file__))
n = len([f for f in os.listdir(d) if f.startswith("prompt-")])
open(os.path.join(d, f"prompt-{n:04d}.txt"), "w", encoding="utf-8").write(prompt)
if "CHECK THE FLAG" in prompt:
    if "SAY NOTHING" in prompt:
        print("I am not sure.")
    elif "The sweep check" in prompt:
        print("GONE: the sweep check now reads the Asia low taken at 08:05.")
    else:
        print("HOLDS: the trigger check still misses the 5m change of character at 08:45.")
    sys.exit(0)
print("a talk answer")
"""

MINE = {
    "source": "mine",
    "coin": "ALGO",
    "tf": "5m",
    "side": 1,
    "entry": 0.2,
    "stop": 0.19,
    "target": 0.22,
    "entryTime": 1791145161070 - 1791145161070 % 300000,
}


class Flags(base.ServerCase):
    def setUp(self):
        super().setUp()
        os.makedirs(server.shared.REVIEWS_DIR, exist_ok=True)
        for f in os.listdir(server.shared.REVIEWS_DIR):
            if f.endswith((".json", ".jsonl")):
                os.remove(os.path.join(server.shared.REVIEWS_DIR, f))
        self.fake_dir = os.path.join(server.shared.REVIEWS_DIR, "fake")
        os.makedirs(self.fake_dir, exist_ok=True)
        for f in os.listdir(self.fake_dir):
            os.remove(os.path.join(self.fake_dir, f))
        fake = os.path.join(self.fake_dir, "fake_claude.py")
        with open(fake, "w", encoding="utf-8") as f:
            f.write(FAKE)
        server.claude_runner.CLAUDE_CMD = fake
        self.trade = self.api.call("POST", "/api/reviews/trades", MINE)[1]["trade"]
        reviews_flags.add_system_notes(
            server.shared.REVIEWS_DIR,
            self.trade["id"],
            [
                {
                    "t": 1,
                    "clock": "09:00",
                    "text": "The sweep check misses the Asia low taken at 08:05",
                },
                {
                    "t": 2,
                    "clock": "09:00",
                    "text": "The trigger check misses the 5m CHoCH up at 08:45",
                },
                {"t": 3, "clock": "09:00", "text": "SAY NOTHING about the 1H internal"},
            ],
            msg_id="c1",
        )

    def tearDown(self):
        server.claude_runner.CLAUDE_CMD = "claude"
        super().tearDown()

    def flags(self):
        status, got = self.api.call("GET", "/api/reviews/flags")
        self.assertEqual(status, 200, got)
        return got["flags"]

    def prompts(self):
        return [
            pathlib.Path(os.path.join(self.fake_dir, f)).read_text(encoding="utf-8")
            for f in sorted(os.listdir(self.fake_dir))
            if f.startswith("prompt-")
        ]

    def test_each_flag_has_a_lasting_id_its_group_and_its_trade(self):
        a, b = self.flags(), self.flags()
        self.assertEqual([f["id"] for f in a], [f["id"] for f in b])
        self.assertEqual(len({f["id"] for f in a}), 3)
        self.assertEqual([f["group"] for f in a], ["sweep", "trigger", "structure"])
        self.assertTrue(
            all(f["coin"] == "ALGO" and f["side"] == 1 and not f["gone"] for f in a)
        )
        self.assertTrue(all(f["status"] == "open" for f in a))

    def test_fixed_then_checked_again_confirms_or_keeps_it_open_for_claude(self):
        ids = [f["id"] for f in self.flags()[:2]]
        self.assertEqual(
            self.api.call("POST", "/api/reviews/flags/fixed", {"ids": ids})[0], 400
        )  # a fix says what was done
        status, got = self.api.call(
            "POST",
            "/api/reviews/flags/fixed",
            {
                "ids": ids,
                "fix": "the sweep and trigger read the 5m, tests in test_reviews_eyes",
            },
        )
        self.assertEqual(status, 200, got)
        self.assertEqual([f["status"] for f in got["flags"]], ["fixed", "fixed"])
        self.assertEqual(
            len(reviews_flags.system_notes(server.shared.REVIEWS_DIR)), 1
        )  # fixed flags are no longer fed as known misses

        status, got = self.api.call("POST", "/api/reviews/flags/check", {"id": ids[0]})
        self.assertEqual(status, 200, got)
        self.assertEqual(got["flags"][0]["status"], "confirmed")
        self.assertIn("08:05", got["flags"][0]["checked"])
        status, got = self.api.call("POST", "/api/reviews/flags/check", {"id": ids[1]})
        self.assertEqual(got["flags"][0]["status"], "still there")
        self.assertEqual(
            [n["text"] for n in reviews_flags.system_notes(server.shared.REVIEWS_DIR)][
                0
            ],
            "The trigger check misses the 5m CHoCH up at 08:45",
        )  # a fix that did not hold is fed to Claude again

        p = [x for x in self.prompts() if "CHECK THE FLAG" in x][0]
        for want in (
            "The sweep check misses",
            "the sweep",
            "ALGO buy on the 5m",
            "THE LINE OF MOMENTS",
        ):
            self.assertIn(want, p)
        self.assertNotIn("CHECKLIST", p)

    def test_no_answer_from_claude_changes_nothing(self):
        f = self.flags()[2]
        status, _ = self.api.call("POST", "/api/reviews/flags/check", {"id": f["id"]})
        self.assertEqual(status, 502)
        self.assertEqual(self.flags()[2]["status"], "open")

    def test_not_a_bug_needs_a_reason_and_stops_feeding_it(self):
        f = self.flags()[2]
        self.assertEqual(
            self.api.call("POST", "/api/reviews/flags/not-a-bug", {"ids": [f["id"]]})[
                0
            ],
            400,
        )
        status, got = self.api.call(
            "POST",
            "/api/reviews/flags/not-a-bug",
            {"ids": [f["id"]], "reason": "The 1H internal was read right"},
        )
        self.assertEqual(status, 200, got)
        self.assertEqual(got["flags"][0]["reason"], "The 1H internal was read right")
        self.assertEqual(len(reviews_flags.system_notes(server.shared.REVIEWS_DIR)), 2)
        status, got = self.api.call(
            "POST", "/api/reviews/flags/open", {"ids": [f["id"]]}
        )
        self.assertEqual(got["flags"][0]["status"], "open")  # opened again
        self.assertEqual(len(reviews_flags.system_notes(server.shared.REVIEWS_DIR)), 3)

    def test_a_flag_is_grouped_by_the_check_it_names_first(self):
        # Claude's own words on the trader's trades, 2026-10-04 to 10-13
        for text, want in (
            (
                "The stop check measures from the 09:50 high, but the leg that swept the Asia high peaked at 09:09",
                "stop",
            ),
            (
                "The line says there is no trigger because it takes the 09:42 touch as the sweep",
                "trigger",
            ),
            (
                "The target read found no level at the target and missed the demand zone",
                "target",
            ),
            (
                "The entry zone check takes the 0.5 of the leg to the 08:25 candle's low",
                "entry zone",
            ),
            (
                "The line read the structure as against the sell because of the 5m swing",
                "structure",
            ),
            (
                "THE CHART AT THE ENTRY was kept at 09:55 with five 5m candles after the fill",
                "snapshot",
            ),
            ("The line of moments read the 4H and 1H internal as up", "structure"),
            ("Something else entirely", "other"),
        ):
            self.assertEqual(reviews_flags.flag_group(text), want, text)

    def test_unknown_flags_are_refused(self):
        self.assertEqual(
            self.api.call("POST", "/api/reviews/flags/check", {"id": "nope"})[0], 404
        )
        self.assertEqual(
            self.api.call(
                "POST", "/api/reviews/flags/fixed", {"ids": ["nope"], "fix": "x"}
            )[0],
            400,
        )


if __name__ == "__main__":
    unittest.main()
