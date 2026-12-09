"""The one status of the desk (server/desk_status.py): one level and one headline, in the same words on the page and on the
icon. Every short form fits the icon's tooltip."""

import datetime as dt
import tempfile
import unittest
import zoneinfo

import test_server  # noqa: F401  (first: the temporary data folder)
import desk_status as S

B = zoneinfo.ZoneInfo("Europe/Berlin")
NOW = int(dt.datetime(2026, 12, 13, 21, 10, tzinfo=B).timestamp() * 1000)  # a Sunday
T1405 = int(dt.datetime(2026, 12, 13, 14, 5, tzinfo=B).timestamp() * 1000)
FRI = int(dt.datetime(2026, 12, 11, 18, 2, tzinfo=B).timestamp() * 1000)
OK = {
    "history": {"state": "current"},
    "detector": {"everResumed": True, "lastCheck": T1405},
}


def facts(**kw):
    f = {**OK, **kw}
    f["detector"] = {**OK["detector"], **kw.get("detector", {})}
    return f


EVERY = {
    "current": facts(),
    "loading": facts(history={"state": "loading", "done": 31, "total": 73}),
    "absent": facts(history={"state": "absent", "done": 0, "total": 73}),
    "behind": facts(history={"state": "behind", "behind": 12}),
    "offline": facts(line="offline", lineSince=T1405),
    "kraken": facts(line="kraken", lineSince=FRI),
    "map": facts(map={"building": True, "done": 40, "total": 73}),
    "failed": facts(detector={"lastFailed": True, "nextCheck": T1405 + 300000}),
    "paused": facts(detector={"paused": True, "pausedSince": FRI}),
    "not started": facts(detector={"paused": True, "everResumed": False}),
    "disk": facts(stopped="the disk is full", stoppedSince=T1405),
    "long reason": facts(
        stopped="Kraken refused the archive for longer than an hour, run it again later"
    ),
}


class When(unittest.TestCase):
    def test_a_day_less_than_a_week_away_is_its_weekday_further_its_date_past_or_to_come(
        self,
    ):
        day = 86400000
        self.assertEqual(S.when(NOW - 60000, NOW), "21:09")
        self.assertEqual(S.when(FRI, NOW), "Fri 18:02")
        self.assertEqual(S.when(NOW + 2 * day, NOW), "Tue 21:10")
        # a week ahead: the same weekday as today, so its date (2026-12-09: "The next on Wed 21:04" said on a Wednesday)
        self.assertEqual(S.when(NOW + 7 * day, NOW), "20 Dec 21:10")
        self.assertEqual(S.when(NOW - 7 * day, NOW), "6 Dec 21:10")


class Headlines(unittest.TestCase):
    def test_a_first_load_names_its_step_so_a_count_from_zero_never_looks_like_going_back(
        self,
    ):
        # 2026-12-09, the walk of a fresh clone: "70 of 73 markets", then "0 of 73" when the trades began
        for step, words in (
            ("archives", "the archives, 70 of 73"),
            ("trades", "the last weeks, 0 of 73"),
            ("repair", "the check with Kraken's own candles, 5 of 73"),
        ):
            done = int(words.split(", ")[-1].split(" ")[0])
            got = S.headline(
                facts(
                    history={
                        "state": "loading",
                        "step": step,
                        "done": done,
                        "total": 73,
                    }
                ),
                NOW,
            )
            self.assertEqual(
                got["headline"],
                f"Loading the history for the first time: {words} markets.",
            )

    def test_the_words_of_the_plan(self):
        said = {k: S.headline(f, NOW)["headline"] for k, f in EVERY.items()}
        self.assertEqual(said["current"], "Current. 73 markets. Last check 14:05.")
        self.assertEqual(
            said["loading"], "Loading the history for the first time: 31 of 73 markets."
        )
        self.assertEqual(
            said["behind"], "Catching up after a break: 12 of 73 markets are behind."
        )
        self.assertEqual(
            said["offline"], "This laptop has no internet since 14:05. Nothing is lost."
        )
        self.assertEqual(
            said["kraken"], "Kraken does not answer since Fri 18:02. Nothing is lost."
        )
        self.assertEqual(
            said["map"],
            "The history is current. The market map is building: 40 of 73 markets.",
        )
        # 2026-12-09: a try of the map that failed is said, with the next one, and the short line keeps its 48 characters
        m = S.headline(
            facts(
                map={
                    "building": True,
                    "done": 0,
                    "total": 73,
                    "retry": {"at": NOW, "next": NOW + 480000},
                }
            ),
            NOW,
        )
        self.assertRegex(
            m["headline"],
            r"^The history is current\. The market map is building: 0 of 73 markets\. Its last try failed at \d\d:\d\d, the next is at \d\d:\d\d\.$",
        )
        self.assertRegex(
            m["short"], r"^History current\. Map 0 of 73, retry \d\d:\d\d$"
        )
        self.assertLessEqual(len(m["short"]), 48)
        self.assertEqual(
            said["failed"], "The last check failed at 14:05. The next one is at 14:10."
        )
        self.assertEqual(
            said["paused"],
            "Paused by you since Fri 18:02. The candles stay current. No alert is sent.",
        )
        self.assertEqual(
            said["not started"], "Not started yet. Read the settings, then resume."
        )
        self.assertEqual(said["disk"], "Stopped: the disk is full.")

    def test_every_short_form_fits_the_icon(self):
        for k, f in EVERY.items():
            s = S.headline(f, NOW)["short"]
            self.assertLessEqual(len(s), S.SHORT_MAX, f"{k}: {s!r}")
            self.assertLessEqual(len("Nexus Cockpit: " + s), 63, k)

    def test_the_level_of_each(self):
        lv = {k: S.headline(f, NOW)["level"] for k, f in EVERY.items()}
        self.assertEqual(lv["current"], "current")
        for k in ("loading", "absent", "behind", "offline", "kraken", "map", "failed"):
            self.assertEqual(lv[k], "working", k)
        self.assertEqual(lv["paused"], "paused")
        self.assertEqual(
            lv["not started"],
            "paused",
            "a fresh desk is not paused by him, but it waits for him",
        )
        self.assertEqual(lv["disk"], "stopped")

    def test_the_order_stopped_first_then_the_line_then_the_history(self):
        both = facts(
            stopped="the disk is full",
            line="offline",
            lineSince=T1405,
            history={"state": "loading"},
        )
        self.assertEqual(S.headline(both, NOW)["level"], "stopped")
        line = facts(
            line="offline", lineSince=T1405, history={"state": "behind", "behind": 3}
        )
        self.assertIn("no internet", S.headline(line, NOW)["headline"])
        paused_behind = facts(
            history={"state": "behind", "behind": 3}, detector={"paused": True}
        )
        self.assertIn(
            "Catching up",
            S.headline(paused_behind, NOW)["headline"],
            "the candles catch up while paused",
        )

    def test_a_state_that_is_not_current_says_since_when(self):
        for k in ("offline", "kraken", "paused", "disk", "failed"):
            self.assertIsNotNone(S.headline(EVERY[k], NOW)["since"], k)

    def test_each_level_has_a_shape_and_a_word(self):
        for lv in S.LEVELS:
            self.assertTrue(S.SHAPE[lv] and S.WORD[lv])
        self.assertEqual(
            len(set(S.SHAPE.values())), len(S.LEVELS), "never colour alone"
        )


class JobFiles(unittest.TestCase):
    def test_a_job_writes_its_state_whole_and_the_status_reads_it(self):
        with tempfile.TemporaryDirectory() as d:
            st = {
                "job": "first-load",
                "pid": 1,
                "state": "running",
                "step": "archives",
                "done": 3,
                "total": 73,
            }
            S.write_job(st, d)
            with open(f"{d}/broken.json", "w") as fh:
                fh.write("{half")
            self.assertEqual(S.read_jobs(d), [st])

    def test_a_state_or_step_outside_the_contract_is_refused(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaises(ValueError):
                S.write_job({"job": "x", "state": "sleeping"}, d)
            with self.assertRaises(ValueError):
                S.write_job({"job": "x", "state": "running", "step": "dreaming"}, d)

    def test_no_jobs_folder_is_no_job(self):
        self.assertEqual(S.read_jobs("/no/such/folder/here"), [])


if __name__ == "__main__":
    unittest.main()
