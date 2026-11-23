"""Stress and edge cases of the Simulator's path (the until-done stress reference, docs/simulator.md, The path).

Covered elsewhere and named here so the list is whole: a data gap under a position (test_simulator_positions, played over
a gap), a position past 23:59 and the days it runs into (test_simulator_positions, test_simulator_blind), a retry of
every write (Idempotent-Replayed in the courses, rounds, positions and path tests), the clock change weeks
(test_simulator_times), a course of 20,000 events (test_simulator_courses SpeedBudgets), Claude stopped or failing in a
talk (test_simulator_talk), a rule that crashes, hangs or reaches past its fence (test_system_rules).

Here: hundreds of trades on the path, Claude failing on every new call with nothing kept, two tabs at once, a retried
check while Claude still answers. Run with: npm run test:server"""

import threading
import time
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_path as TPA
import test_simulator_positions as TP

import simulator_courses as C
import simulator_path as P

M, H = 60000, 3600000
FAIL = r"""import sys
sys.stdin.read()
sys.stderr.write("the model is down")
sys.exit(3)
"""
SLOW = r"""import sys, time
sys.stdin.read()
time.sleep(2)
print("FOLLOWS: yes")
print("NOTE: As you wrote.")
"""


class Hundreds(unittest.TestCase):
    def test_a_path_of_600_trades_reads_in_a_blink(self):
        rs = [[TPA.wid(i % 40)] for i in range(600)]
        checks = [None] * 15 + [{"setup": "sa", "follows": True}] * 585
        c = TPA.made_up(
            600, rs, R=[1.0 if i % 2 else -0.5 for i in range(600)], checks=checks
        )
        keys = [P.trade_key(f"r{i + 1}", 0) for i in range(600)]
        c["setups"] = {
            "sa": {
                "id": "sa",
                "name": "A",
                "parts": {},
                "trades": keys[:15],
                "n": 155,
                "retired": False,
            }
        }
        account = {
            "riskPct": 1.0,
            "floorPct": -6.0,
            "targetPct": 10.0,
            "dayLossPct": 3.0,
        }
        t0 = time.perf_counter()
        for _ in range(5):
            p = P.path(c, account)
        ms = (time.perf_counter() - t0) * 1000 / 5
        self.assertEqual(p["trades"], 600)
        self.assertLess(ms, 250, f"the path of 600 trades: {ms:.0f} ms")
        t0 = time.perf_counter()
        P.summary(c)
        self.assertLess(
            (time.perf_counter() - t0) * 1000, 150, "the list's summary of it"
        )


class ClaudeDown(TPA.PathBase):
    """Claude failing on every call the path makes: a plain refusal, his words kept, nothing of Claude's kept."""

    def test_claude_down_keeps_his_words_and_keeps_nothing_of_claudes(self):
        c, r, start = self.placed()
        self.answer_with("ok")
        self.talk(c, r, start, "The London low was swept.", "t1")
        self.to(c, r, start + 4 * H, "m1")
        self.use(FAIL)
        st, _, body = self.req("POST", self.base(c, r) + "/reasons/read", {"at": start})
        self.assertEqual(
            (st, body["type"].rsplit("/", 1)[-1]), (502, "claude-unavailable")
        )
        st, _, body = self.req(
            "POST",
            self.base(c, r) + "/reasons",
            {"at": start, "reasons": [{"words": "Low swept"}]},
            key="w1",
        )
        self.assertEqual(st, 201, body)  # his word never needs Claude
        st, _, body = self.req("POST", f"/api/v1/courses/{c['id']}/setups/draft")
        self.assertEqual(
            (st, body["type"].rsplit("/", 1)[-1]), (502, "claude-unavailable")
        )
        self.assertEqual(self.path_of(c)["setups"], [])
        st, _, body = self.talk(c, r, start, "And the 15m gap?", "t2")
        self.assertEqual(st, 502, body)
        said = [
            x["words"]
            for x in C.course(c["id"])["rounds"][r["id"]]["positions"][0]["lesson"][
                "said"
            ]
        ]
        self.assertIn(
            "And the 15m gap?", said, "his words are kept when Claude is down"
        )

    def test_a_check_with_claude_down_writes_nothing(self):
        c, r, start = self.placed()
        st, _, p = self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/setups",
            {"name": "Sweep", "parts": {"entry": "e"}, "trades": []},
            key="s1",
        )
        self.use(FAIL)
        st, _, body = self.req(
            "POST",
            self.base(c, r) + "/checks",
            {"at": start, "setup": p["setups"][0]["id"]},
            key="k1",
        )
        self.assertEqual(st, 502, body)
        self.assertIsNone(
            C.course(c["id"])["rounds"][r["id"]]["positions"][0].get("check")
        )


class TwoTabs(TPA.PathBase):
    """Two tabs of the same day: one position at the moment, one setup named, a retry answered once."""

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

    def test_a_retried_check_while_claude_answers_writes_once(self):
        c, r, start = self.placed()
        st, _, p = self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/setups",
            {"name": "Sweep", "parts": {"entry": "e"}, "trades": []},
            key="s1",
        )
        sid = p["setups"][0]["id"]
        self.use(SLOW)
        got = []

        def check():
            got.append(
                self.req(
                    "POST",
                    self.base(c, r) + "/checks",
                    {"at": start, "setup": sid},
                    key="same",
                )[0]
            )

        ts = [threading.Thread(target=check) for _ in range(2)]
        for t in ts:
            t.start()
        for t in ts:
            t.join()
        self.assertEqual(sorted(got), [200, 201], "the retry answers the first")
        self.assertEqual(
            len(
                [
                    e
                    for e in C.LOG.read(c["id"])["events"]
                    if e["type"] == "trade.checked"
                ]
            ),
            1,
            "one event",
        )


if __name__ == "__main__":
    unittest.main()
