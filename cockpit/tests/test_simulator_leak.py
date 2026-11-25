"""The leak test of PLAN.md Chapter 1, point 1: during a blind window, no request returns anything from after the cursor.

It is a test by change, not by reading: every answer is taken once, then every minute of the history after the day's
moment is replaced by wild prices, and every answer is taken again. An answer that changed read something after the
cursor. It covers every GET route a blind day answers, every timeframe of the chart, and what the talk sends Claude. The routes
of a locked setup (its check, variants and state) read the history before the exam by design and are not blind.
Run with: npm run test:server"""

import json
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_day as TD

import simulator_blind as B
import simulator_courses as C


class Leak(TD.DayBase):
    candles = (
        TD.TheTalks.candles
    )  # the candles of the made up history, built from its minutes below

    def setUp(self):
        super().setUp()
        self.real_fetch, B.fetch = B.fetch, self.candles
        self.cut = None  # when set, every minute after it is replaced: the future changes, the past does not

    def tearDown(self):
        B.fetch = self.real_fetch
        super().tearDown()

    def minutes(self, coin, frm, to):
        rows = super().minutes(coin, frm, to)
        if self.cut is None:
            return rows
        return [
            r if r[0] + B.M <= self.cut else [r[0], 1e6, 2e6, 1.0, 5e5, 9e9]
            for r in rows
        ]

    def answers(self):
        """Every GET of the simulation and of its day, each timeframe's candles, and the talk's prompt to Claude."""
        cid, rid = self.c["id"], self.r["id"]
        base = f"/api/v1/courses/{cid}"
        paths = [
            base,
            f"{base}/rounds",
            f"{base}/rounds/{rid}",
            f"{base}/how",
            f"{base}/account",
            "/api/v1/courses",
        ]
        # the candles asked from ten days before the moment to two days after it: the server must stop at the moment
        shown = self.req("GET", f"{base}/rounds/{rid}")[2]["moment"]
        frm, to = shown - 10 * B.DAY, shown + 2 * B.DAY
        tfs = C.course(cid)["config"]["chart"]["timeframes"]
        paths += [
            f"{base}/rounds/{rid}/candles?tf={tf}&from={frm}&to={to}" for tf in tfs
        ]
        out = {}
        for p in paths:
            st, _, body = self.req("GET", p)
            self.assertEqual(st, 200, f"{p}: {body}")
            out[p] = (st, json.dumps(body, sort_keys=True, default=str))
        import simulator_talk as T

        course = C.course(cid)
        out["talk prompt"] = (
            200,
            T.prompt(course, course["rounds"][rid], None, start=True),
        )
        return out

    def test_no_answer_changes_when_the_minutes_after_the_moment_change(self):
        c, r, d = self.day("taken")
        self.to(420, "m1")  # 08:00 Berlin: the day is open, most of it still to come
        moment = self.true_round()["moment"]
        before = self.answers()
        candles = [p for p in before if "/candles?" in p]
        self.assertTrue(candles, "the candles are among the answers")
        for p in candles:
            self.assertGreater(len(json.loads(before[p][1])["candles"]), 0, p)
        self.cut = moment
        after = self.answers()
        changed = sorted(p for p in before if before[p] != after[p])
        self.assertEqual(changed, [], "these answers read past the cursor")

    def test_the_test_catches_a_leak(self):
        """Proof that the test can fail: a cut one hour before the moment changes what the day has already shown."""
        c, r, d = self.day("taken")
        self.to(420, "m1")
        before = self.answers()
        self.cut = self.true_round()["moment"] - 60 * B.M
        after = self.answers()
        self.assertTrue(any(before[p] != after[p] for p in before))


if __name__ == "__main__":
    unittest.main()
