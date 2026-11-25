"""The exam ledger (docs/simulator-design.md, Validation, in order: one exam ledger for the trader, across simulations.
the old plan (git 118643b9^), phase 9, the deciding test).

The exam's 12 months are taken once. The ledger is the trader's, keyed by the conditions, never by a name: the same
setup again, a later version of it, a rename, a merge and a second simulation of the same conditions are refused on those
months. The exam's dates are written at the lock, so they never move with today, and the days he watched live are left
out. On the made up history, a setup locked on 15 January 2025 so its exam starts inside the history's January 2024.
Run with: npm run test:server"""

import datetime
import time

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_scout as TS

import simulator_courses as C
import simulator_exam as E

LOCKED_ON = int(
    datetime.datetime(2025, 1, 15, 12, tzinfo=datetime.timezone.utc).timestamp() * 1000
)


class ExamBase(TS.ScoutBase):
    def setUp(self):
        super().setUp()
        self.saved_clock = C.LOG.clock
        E.reset()  # the ledger is the trader's: each test starts with an empty one

    def tearDown(self):
        C.LOG.clock = self.saved_clock
        super().tearDown()

    def planted_on(self, conditions=TS.SETUP, fp="planted00000001"):
        """The planted sweep locked on 15 January 2025, its backtest run: its exam starts on 15 January 2024."""
        sid, _ = self.locked()
        C.LOG.clock = lambda: LOCKED_ON
        C._write(
            self.c["id"],
            f"planted{fp}",
            "setup.locked",
            {
                "setup": sid,
                "fingerprint": fp,
                "conditions": conditions,
                "words": "The planted sweep.",
                "checked_on": {},
                "versions": {},
            },
        )
        C.LOG.clock = self.saved_clock
        self.act(
            f"/setups/{sid}/backtest/bar", {"avg_r": 0.1, "win_rate": 30}, f"bar{fp}"
        )
        self.act(f"/setups/{sid}/backtest", {}, f"bt{fp}")
        self.wait_done(sid)
        return sid

    def exam(self, sid):
        return next(s for s in self.how()["setups"] if s["id"] == sid)["exam"]

    def take(self, sid, key):
        st, _, got = self.act(f"/setups/{sid}/exam", {}, key)
        return st, got

    def wait_taken(self, sid, limit=180):
        t0 = time.time()
        while time.time() - t0 < limit:
            x = self.exam(sid)
            if x and x["state"] == "failed":
                self.fail(x)
            if x and x["state"] == "taken":
                return x
            time.sleep(0.5)
        self.fail("the exam did not end")


class TheLedger(ExamBase):
    def test_the_exam_is_judged_by_the_bar_its_backtest_ran_under(self):
        sid = self.planted_on()
        # a bar written after the backtest's number was seen is never the exam's
        self.act(f"/setups/{sid}/backtest/bar", {"avg_r": -10, "win_rate": 0}, "low")
        seen = {}
        real = E._run
        E._run = lambda eid, cond, sp, bar, out: seen.update(bar=bar)
        try:
            self.take(sid, "exbar")
        finally:
            E._run = real
        time.sleep(0.2)
        self.assertEqual((seen["bar"]["avg_r"], seen["bar"]["win_rate"]), (0.1, 30))

    def test_the_exams_months_are_taken_once_and_its_dates_were_written_at_the_lock(
        self,
    ):
        sid = self.planted_on()
        st, got = self.take(sid, "ex1")
        self.assertEqual(st, 202, got)
        x = self.wait_taken(sid)
        self.assertEqual(
            (x["from"], x["to"]),
            ("2024-01-15", "2025-01-15"),
            "twelve months back from the lock's day",
        )
        self.assertEqual(
            x["result"]["n"] > 0, True, "the planted trades of January 2024"
        )
        self.assertIn(x["result"]["passed"], (True, False))
        st, got = self.take(sid, "ex2")
        self.assertEqual((st, self.kind(got)), (409, "exam-taken"))
        import simulator_rounds as S

        saved = S.TODAY
        S.TODAY = lambda: "2026-06-01"  # months later: the exam's dates do not move
        try:
            self.assertEqual(self.exam(sid)["from"], "2024-01-15")
        finally:
            S.TODAY = saved

    def test_a_later_version_a_rename_and_a_merge_are_refused_on_the_same_months(self):
        sid = self.planted_on()
        self.take(sid, "ex1")
        self.wait_taken(sid)
        # a later version of it, locked the same day: its exam months are the same, and spent
        C.LOG.clock = lambda: LOCKED_ON
        C._write(
            self.c["id"],
            "v3",
            "setup.locked",
            {
                "setup": sid,
                "fingerprint": "planted00000003",
                "conditions": {**TS.SETUP, "target": {"r": 1}},
                "words": "x",
                "checked_on": {},
                "versions": {},
            },
        )
        C.LOG.clock = self.saved_clock
        st, got = self.take(sid, "ex3")
        self.assertEqual(
            (st, self.kind(got)),
            (409, "exam-taken"),
            "a changed setup cannot take the same months again",
        )
        # a rename changes nothing the ledger keys by
        self.act(f"/setups/{sid}", {"name": "Another name"}, "rn", "PUT")
        st, got = self.take(sid, "ex4")
        self.assertEqual((st, self.kind(got)), (409, "exam-taken"))
        self.assertEqual(
            self.exam(sid)["refused"],
            "Its exam's months were spent by version 2, locked on 15 Jan 2025.",
        )

    def test_a_new_version_shows_its_own_exam_and_keeps_the_earlier_one_apart(self):
        sid = self.planted_on()
        self.take(sid, "ex1")
        self.wait_taken(sid)
        C.LOG.clock = lambda: LOCKED_ON
        C._write(
            self.c["id"],
            "v3b",
            "setup.locked",
            {
                "setup": sid,
                "fingerprint": "planted00000004",
                "conditions": {**TS.SETUP, "target": {"r": 1}},
                "words": "x",
                "checked_on": {},
                "versions": {},
            },
        )
        C.LOG.clock = self.saved_clock
        x = self.exam(sid)
        self.assertEqual(
            (x["state"], x["result"], x["version"]),
            ("open", None, None),
            "the newest version has taken no exam",
        )
        self.assertEqual(
            [e["version"] for e in x["earlier"]], [2], "the earlier one apart"
        )
        self.assertTrue(x["refused"], "and its months are spent by the earlier one")

    def test_a_lost_or_broken_ledger_is_rebuilt_and_its_months_stay_spent(self):
        import os

        sid = self.planted_on()
        self.take(sid, "ex1")
        self.wait_taken(sid)
        os.remove(E.path())  # lost
        st, got = self.take(sid, "ex2")
        self.assertEqual(
            (st, self.kind(got)), (409, "exam-taken"), "rebuilt from the events"
        )
        with open(E.path(), "w", encoding="utf-8") as f:
            f.write("{ broken")  # broken
        st, got = self.take(sid, "ex3")
        self.assertEqual((st, self.kind(got)), (409, "exam-taken"))
        aside = [n for n in os.listdir(os.path.dirname(E.path())) if ".broken-" in n]
        self.assertEqual(len(aside), 1, "the broken file kept aside, never overwritten")
        self.assertNotEqual(
            E._new_id(), "x1", "a new id never lands on an old exam's folder"
        )

    def test_a_double_click_runs_one_exam_and_replays_the_other(self):
        import threading

        sid = self.planted_on()
        got = []
        ts = [
            threading.Thread(target=lambda: got.append(self.take(sid, "same")[0]))
            for _ in range(2)
        ]
        for t in ts:
            t.start()
        for t in ts:
            t.join()
        self.assertEqual(sorted(got), [200, 202], "one runs, the same key replays")
        self.assertEqual(len([x for x in E.read()["exams"] if x["setup"] == sid]), 1)
        self.wait_taken(sid)

    def test_an_exam_cut_off_by_a_restart_runs_again_on_the_same_months(self):
        sid = self.planted_on()
        real = E._run
        E._run = lambda *a: None  # the server stops before the result is written
        try:
            self.take(sid, "cut")
            time.sleep(0.2)
        finally:
            E._run = real
        E._jobs.clear()  # a restart forgets its job
        self.assertEqual(self.exam(sid)["state"], "stopped")
        st, _ = self.take(sid, "again")
        self.assertEqual(st, 202)
        x = self.wait_taken(sid)
        self.assertEqual(
            len([e for e in E.read()["exams"] if e["setup"] == sid]),
            1,
            "the same entry, nothing new spent",
        )
        self.assertEqual((x["from"], x["to"]), ("2024-01-15", "2025-01-15"))

    def test_a_second_simulation_of_the_same_conditions_is_refused(self):
        sid = self.planted_on()
        self.take(sid, "ex1")
        self.wait_taken(sid)
        first = self.c
        # a second simulation, the same conditions locked in it: the ledger is the trader's, keyed by the conditions
        c2, _ = self.create("A second one")
        lineage = E.lineage(C.course(first["id"]), sid)
        self.assertTrue(E.spent(lineage, "2024-01-15", "2025-01-15"))
        self.assertTrue(
            E.spent([E.key(TS.SETUP)], "2024-06-01", "2025-06-01"),
            "the same conditions from anywhere, the months overlapping",
        )
        self.assertFalse(
            E.spent([E.key(TS.SETUP)], "2025-01-15", "2026-01-15"),
            "months after the exam are its next honest test",
        )
        del c2

    def test_a_merged_setup_carries_the_exams_of_both(self):
        c = {
            "setups": {
                "s1": {"status": "merged", "into": "s2"},
                "s2": {"status": "named"},
            },
            "locks": {
                "s1": [{"conditions": {"a": 1}}],
                "s2": [{"conditions": {"b": 2}}],
            },
        }
        self.assertEqual(
            sorted(E.lineage(c, "s2")), sorted([E.key({"a": 1}), E.key({"b": 2})])
        )

    def test_the_days_he_watched_live_are_left_out_of_an_exam(self):
        self.assertEqual(E.window("2025-01-29", 12, None), ("2024-01-29", "2025-01-29"))
        self.assertEqual(
            E.window("2025-01-29", 12, "2024-09-01"), ("2024-01-29", "2024-09-01")
        )
        self.assertEqual(
            E.window("2024-03-31", 1, None),
            ("2024-02-29", "2024-03-31"),
            "a shorter month ends on its last day",
        )

    def test_an_exam_waits_for_the_lock_and_the_backtest_of_its_version(self):
        sid, _ = self.setup_ready()
        st, got = self.take(sid, "ex0")
        self.assertEqual((st, self.kind(got)), (409, "setup-not-locked"))
        self.settle(sid)
        self.act(f"/setups/{sid}/lock", {}, "lock1")
        st, got = self.take(sid, "ex1")
        self.assertEqual((st, self.kind(got)), (409, "backtest-first"))


if __name__ == "__main__":
    import unittest

    unittest.main()
