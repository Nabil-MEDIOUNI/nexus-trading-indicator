"""The server enforces the split of the history (PLAN.md Chapter 2, c2-003): blind days come from Study only, the
backtest of a frozen setup reads Check, the Exam is the split's Exam, and a span given to a route that leaves its part is
refused. The tools' own routes are tests/split-routes.test.js. Run with: npm run test:server"""

import datetime
import json
import os
import tempfile
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_conditions as TC
import test_simulator_rounds as TR
import test_simulator_scout as TS

import history_split
import simulator_exam as E
import simulator_rounds as S
import simulator_scout as B

DAY = 86400000


def a_split(
    study,
    check,
    exam_from="2030-01-07",
    exam_to="2030-07-01",
    forward_from="2030-07-02",
):
    fd, path = tempfile.mkstemp(suffix=".json")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(
            {
                "seed": 1,
                "from": min(study + check),
                "exam": {"from": exam_from, "to": exam_to},
                "buildDay": exam_to,
                "forwardFrom": forward_from,
                "weeks": {"study": study, "check": check},
            },
            f,
        )
    return path


class TheSplitOnTheServer(TR.RoundsBase):
    def use(self, path):
        self.saved_split = os.environ.get("NEXUS_SPLIT_FILE")
        os.environ["NEXUS_SPLIT_FILE"] = path
        history_split.reset()

    def tearDown(self):
        if hasattr(self, "saved_split"):
            os.environ["NEXUS_SPLIT_FILE"] = self.saved_split
            history_split.reset()
        super().tearDown()

    def test_blind_days_come_from_study_only(self):
        # the week of 8 January 2024 is Study, the week of 15 January is Check
        self.use(a_split(["2024-01-08"], ["2024-01-15"]))
        for coin in ("BTC", "ETH"):
            self.days(coin, ["2024-01-09", "2024-01-10", "2024-01-16", "2024-01-17"])
        course = self.made()
        dates = []
        for i in range(2):
            st, _, r = self.deal(course["id"], f"s{i}")
            self.assertEqual(st, 201, r)
            dates.append(self.dealt(course["id"])[1])
        self.assertEqual(
            sorted(dates), ["2024-01-09", "2024-01-10"], "the Study week's days only"
        )
        self.problem(self.deal(course["id"], "s2"), 409, "no-day-left")

    def test_the_backtest_of_a_frozen_setup_reads_check(self):
        started = {}

        class Fake:
            def __init__(self, *a, **k):
                started["args"] = a

            pid = 1

        real = B.subprocess.Popen
        B.subprocess.Popen = Fake
        saved = os.environ.pop(
            "NEXUS_BACKTEST_PART", None
        )  # the trader's server: no setting, so Check
        try:
            B._start("abc123", {"side": "long"}, {"BTC": (1, 2)})
        finally:
            B.subprocess.Popen = real
            if saved is not None:
                os.environ["NEXUS_BACKTEST_PART"] = saved
        with open(os.path.join(B.home(), "abc123", "job.json"), encoding="utf-8") as f:
            self.assertEqual(json.load(f)["part"], "check")

    def test_the_exam_is_the_splits_exam_and_stops_where_he_watched_live(self):
        self.use(
            a_split(
                ["2024-01-08"], ["2024-01-15"], "2025-11-01", "2026-11-01", "2026-11-26"
            )
        )
        saved, S.TODAY = (
            S.TODAY,
            lambda: "2026-11-25",
        )  # his server's today: the split's Exam is over
        self.addCleanup(setattr, S, "TODAY", saved)
        self.assertEqual(E.window("2026-11-25", 12, None), ("2025-11-01", "2026-11-01"))
        # a setup locked before the Exam ended takes the same Exam, never a window counted back across Study and Check
        self.assertEqual(E.window("2026-10-10", 12, None), ("2025-11-01", "2026-11-01"))
        self.assertEqual(
            E.window("2026-11-25", 12, "2026-06-01"), ("2025-11-01", "2026-06-01")
        )

    def test_a_span_that_leaves_its_part_is_refused_with_the_first_day_outside_it(self):
        self.use(a_split(["2024-01-08"], ["2024-01-15"]))

        def jan(d):
            return int(
                datetime.datetime(2024, 1, d, tzinfo=datetime.timezone.utc).timestamp()
                * 1000
            )

        history_split.refuse_outside("study", jan(9), jan(11))
        with self.assertRaisesRegex(
            ValueError, "2024-01-15 is not in study \\(it is check\\)"
        ):
            history_split.refuse_outside("study", jan(13), jan(16))
        with self.assertRaisesRegex(ValueError, "not a part"):
            history_split.refuse_outside("everywhere", jan(9), jan(10))
        self.assertFalse(history_split.in_part("check", jan(9), jan(10)))


class TheRoutesKeepToTheirPart(TS.ScoutBase):
    """The routes, run for real on the made up history, whose test split is every week Study."""

    def setUp(self):
        super().setUp()
        self.saved_part = os.environ.get("NEXUS_BACKTEST_PART")

    def tearDown(self):
        if self.saved_part is None:
            os.environ.pop("NEXUS_BACKTEST_PART", None)
        else:
            os.environ["NEXUS_BACKTEST_PART"] = self.saved_part
        super().tearDown()

    def test_a_backtest_on_check_keeps_no_study_trade_and_is_never_the_run_made_without_a_part(
        self,
    ):
        sid = self.planted()
        self.act(f"/setups/{sid}/backtest/bar", {"avg_r": 0, "win_rate": 0}, "bar")
        os.environ["NEXUS_BACKTEST_PART"] = ""  # a run made before the split: no part
        self.act(f"/setups/{sid}/backtest", {}, "bt-none")
        before = self.wait_done(sid)["report"]
        self.assertGreater(before["whole"]["n"], 0, "the made up history has trades")
        os.environ["NEXUS_BACKTEST_PART"] = "check"  # his server
        st, _, got = self.act(f"/setups/{sid}/backtest", {}, "bt-check")
        self.assertEqual(st, 202, got)
        after = self.wait_done(sid)["report"]
        self.assertNotEqual(
            after["run"],
            before["run"],
            "another part is another run, never the old one served again",
        )
        self.assertEqual(
            after["whole"]["n"], 0, "every week is Study: on Check there is no trade"
        )
        os.environ["NEXUS_BACKTEST_PART"] = "study"
        st, _, got = self.act(f"/setups/{sid}/backtest", {}, "bt-study")
        self.assertEqual(
            (st, self.kind(got)), (500, "backtest-part"), "a backtest never reads Study"
        )


class TheCountKeepsToItsPart(TC.ConditionsBase):
    def test_the_count_on_check_finds_nothing_in_study_weeks_and_a_part_that_is_none_is_refused(
        self,
    ):
        sid, _ = self.setup_ready()
        self.act(f"/setups/{sid}/bar", {"low": 5, "high": 60}, "bar1")
        st, _, got = self.act(f"/setups/{sid}/count", {"part": "everywhere"}, "cn-bad")
        self.assertEqual((st, self.kind(got)), (422, "invalid"))
        st, _, got = self.act(f"/setups/{sid}/count", {"part": "check"}, "cn-check")
        self.assertEqual(st, 202, got)
        check = self.wait_count(sid, 1)
        self.assertEqual(
            (check["count"]["formings"], check["count"]["days"]),
            (0, 0),
            "every week is Study",
        )
        st, _, got = self.act(f"/setups/{sid}/count", {}, "cn-study")
        self.assertEqual(st, 202, got)
        check = self.wait_count(sid, 1)
        self.assertGreater(
            check["count"]["formings"],
            0,
            "Study by default: the made up history's plans",
        )


if __name__ == "__main__":
    unittest.main()
