"""Stress and edge cases of a simulation's day (docs/simulator-design.md, Edge cases and Stress tests).

Covered elsewhere and named here so the list is whole: a data gap under a position (test_simulator_positions, played over
a gap), a position past 23:59 and the days it runs into (test_simulator_positions, test_simulator_blind), a retry of
every write (Idempotent-Replayed in the courses, rounds and positions tests), the clock change weeks
(test_simulator_times), a course of 20,000 events (test_simulator_courses SpeedBudgets), Claude stopped in a talk
(test_simulator_talk).

Here: Claude failing while he talks, with his words kept, and two tabs placing at once.
Run with: npm run test:server"""

import threading
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_positions as TP
import test_simulator_talk as TT

import simulator_courses as C

M, H = 60000, 3600000
FAIL = r"""import sys
sys.stdin.read()
sys.stderr.write("the model is down")
sys.exit(3)
"""


class ClaudeDown(TT.AnswersBase):
    """Claude failing in a talk: a plain refusal, and his words kept."""

    def test_claude_down_keeps_his_words(self):
        c, r, start = self.placed()
        self.answer_with("ok")
        self.talk(c, r, start, "The London low was swept.", "t1")
        self.to(c, r, start + 4 * H, "m1")
        self.use(FAIL)
        st, _, body = self.talk(c, r, start, "And the 15m gap?", "t2")
        self.assertEqual(st, 502, body)
        self.assertEqual(body["type"].rsplit("/", 1)[-1], "claude-unavailable")
        said = [
            x["words"]
            for x in C.course(c["id"])["rounds"][r["id"]]["positions"][0]["lesson"][
                "said"
            ]
        ]
        self.assertIn(
            "And the 15m gap?", said, "his words are kept when Claude is down"
        )
        # the day goes on without Claude: it still moves, and the position keeps its result
        got = self.to(c, r, start + 5 * H, "m2")
        self.assertEqual(got["positions"][0]["result"]["exit"], "target")


class TwoTabs(TT.AnswersBase):
    """Two tabs of the same day: one position at the moment."""

    def test_two_tabs_place_at_once_and_one_position_is_placed(self):
        c = self.course()
        r = self.deal_one(c)
        start = r["moment"]
        rise = lambda t: 1.0 + (t - start) / H * 0.01  # noqa: E731
        self.B.minutes = TP.path(rise)
        got = []

        def place(k):
            got.append(self.place(c, r, k)[0])

        ts = [threading.Thread(target=place, args=(f"p{i}",)) for i in range(4)]
        for t in ts:
            t.start()
        for t in ts:
            t.join()
        self.assertEqual(sorted(got).count(201), 1, got)
        self.assertEqual(len(C.course(c["id"])["rounds"][r["id"]]["positions"]), 1)


if __name__ == "__main__":
    unittest.main()
