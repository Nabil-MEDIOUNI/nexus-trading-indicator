"""The page says where the history stands (block E, server/history_state.py, GET /api/history/status): the five states,
each in one plain sentence, a file with no candle is no history, and the server's banner says the same.
Run with: npm run test:server"""

import datetime as dt
import os
import tempfile
import unittest
import zoneinfo

import test_server as base  # noqa: F401  (first: the temporary data folder)

import history_state as H
import kraken_history
import market_candles
import server

B = zoneinfo.ZoneInfo("Europe/Berlin")
NOW = int(dt.datetime(2026, 12, 13, 21, 10, tzinfo=B).timestamp() * 1000)  # a Sunday
T1405 = int(dt.datetime(2026, 12, 13, 14, 5, tzinfo=B).timestamp() * 1000)
FRI = int(dt.datetime(2026, 12, 11, 18, 2, tzinfo=B).timestamp() * 1000)
COINS = list(kraken_history.PAIRS)
MIN = 60000


def ends(at, **some):
    out = {c: at for c in COINS}
    out.update(some)
    return out


def facts(**kw):
    f = {
        "off": False,
        "present": True,
        "ends": ends(NOW - MIN),
        "job": None,
        "jobRunning": False,
        "autoStart": True,
    }
    f.update(kw)
    return f


def job(**kw):
    j = {
        "job": "first-load",
        "state": "running",
        "step": "trades",
        "startedAt": FRI,
        "updatedAt": NOW,
        "done": 31,
        "total": 73,
        "current": "BTC",
        "markets": {},
        "pace": None,
        "eta": None,
    }
    j.update(kw)
    return j


class FiveStates(unittest.TestCase):
    """Block E: each state in one plain sentence."""

    def test_not_on_this_computer_no_file_or_a_file_without_a_candle(self):
        for present in (False, True):  # an empty file is not a history
            got = H.history_line(facts(present=present, ends=ends(None)), NOW)
            self.assertEqual(got["state"], "absent")
            self.assertEqual(
                got["text"],
                "The history is not on this computer yet. The first load starts by itself.",
            )
        got = H.history_line(facts(ends=ends(None), autoStart=False), NOW)
        self.assertEqual(
            got["text"],
            "The history is not on this computer yet. Start the first load with npm run first-load.",
        )

    def test_loading_names_its_step_the_markets_done_the_market_in_work(self):
        names = {
            "archives": "the archives",
            "trades": "the last weeks",
        }
        for step, name in names.items():
            got = H.history_line(facts(job=job(step=step), jobRunning=True), NOW)
            self.assertEqual(got["state"], "loading")
            self.assertEqual(
                got["text"],
                f"Loading the history: {name}, 31 of 73 markets, BTC in work.",
            )
        # the map step: every market is in, said as such (the map's own row of the panel says its count)
        got = H.history_line(facts(job=job(step="map"), jobRunning=True), NOW)
        self.assertEqual(got["state"], "loading")
        self.assertEqual(
            got["text"],
            "Current: every market is in and checked against Kraken's own candles. The map is building.",
        )

    def test_the_time_left_only_from_a_measured_pace(self):
        got = H.history_line(
            facts(job=job(eta=NOW + 125 * MIN, pace={"perHour": 12}), jobRunning=True),
            NOW,
        )
        self.assertEqual(
            got["text"],
            "Loading the history: the last weeks, 31 of 73 markets, BTC in work, about 2 hours left, until 23:15.",
        )
        self.assertEqual(got["eta"], NOW + 125 * MIN)
        got = H.history_line(facts(job=job(eta=None), jobRunning=True), NOW)
        self.assertNotIn("left", got["text"])
        self.assertIsNone(got["eta"])

    def test_a_market_whose_last_weeks_are_not_in_is_loading(self):
        # it ends at the last archive's end: the hole from there to today is not read across
        got = H.history_line(
            facts(ends=ends(NOW - MIN, ALGO=H.ARCHIVE_END - MIN, SUI=None)), NOW
        )
        self.assertEqual(got["state"], "loading")
        self.assertEqual(got["loading"], ["ALGO", "SUI"])
        self.assertEqual(
            got["text"],
            f"Loading the history: {len(COINS) - 2} of {len(COINS)} markets.",
        )

    def test_catching_up_says_how_many_and_how_far(self):
        got = H.history_line(
            facts(ends=ends(NOW - MIN, ALGO=FRI, SUI=NOW - 3 * 3600000)), NOW
        )
        self.assertEqual(got["state"], "behind")
        self.assertEqual(got["behind"], ["ALGO", "SUI"])
        self.assertEqual(
            got["text"],
            f"Catching up: 2 of {len(COINS)} markets are behind. The candles reach Fri 18:02.",
        )
        got = H.history_line(facts(ends=ends(NOW - MIN, ALGO=FRI)), NOW)
        self.assertEqual(
            got["text"],
            f"Catching up: 1 of {len(COINS)} markets is behind. The candles reach Fri 18:02.",
        )
        self.assertEqual(got["since"], FRI)

    def test_current(self):
        got = H.history_line(facts(ends=ends(T1405)), T1405 + 5 * MIN)
        self.assertEqual(got["state"], "current")
        self.assertEqual(got["text"], "Current: every market has its candles to 14:05.")

    def test_stopped_with_its_reason(self):
        got = H.history_line(
            facts(job=job(state="stopped", reason="the disk is nearly full.")), NOW
        )
        self.assertEqual(
            (got["state"], got["text"]),
            ("stopped", "Stopped: the disk is nearly full."),
        )
        got = H.history_line(facts(job=job(state="paused")), NOW)
        self.assertEqual(got["text"], "Stopped: you paused the first load.")
        # begun, not running, and nothing starts it again
        got = H.history_line(facts(job=job(), jobRunning=False, autoStart=False), NOW)
        self.assertEqual(got["state"], "stopped")
        self.assertIn("npm run first-load", got["text"])
        # the server starts it again by itself: still loading
        got = H.history_line(facts(job=job(), jobRunning=False, autoStart=True), NOW)
        self.assertEqual(got["state"], "loading")

    def test_a_done_job_leaves_the_candles_to_say(self):
        got = H.history_line(facts(job=job(state="done")), NOW)
        self.assertEqual(got["state"], "current")

    def test_the_time_left_in_words(self):
        self.assertEqual(H.time_left(25 * MIN), "about 25 minutes")
        self.assertEqual(H.time_left(MIN), "about 1 minute")
        self.assertEqual(H.time_left(3 * 3600000), "about 3 hours")
        # as fine as the estimate is true: "about 2 hours" no longer stands for anything from 1 h 31 to 2 h 29
        self.assertEqual(H.time_left(112 * MIN), "about 1 hour 50 minutes")
        self.assertEqual(H.time_left(93 * MIN), "about 1 hour 30 minutes")
        self.assertEqual(H.time_left(47 * MIN), "about 45 minutes")
        self.assertEqual(H.time_left(7 * MIN), "about 7 minutes")
        self.assertEqual(H.time_left(59 * MIN), "about 1 hour")
        self.assertEqual(H.time_left(14 * 3600000), "about 14 hours")
        self.assertEqual(H.time_left(5 * 86400000), "about 5 days")

    def test_the_route_keeps_its_name_and_its_fields_of_before(self):
        a = H.answer(facts(ends=ends(NOW - MIN, ALGO=FRI)), NOW)
        for k in ("available", "until", "behind", "markets"):
            self.assertIn(k, a)
        self.assertEqual(
            (a["state"], a["behind"], a["ends"]), ("behind", ["ALGO"], {"ALGO": FRI})
        )


class TheHistoryFile(unittest.TestCase):
    """read_facts on a real history file: a file with no span is no history, a span makes it one."""

    def test_an_empty_file_is_not_a_history_and_a_candle_makes_one(self):
        d = tempfile.mkdtemp(prefix="nexus-hist-")
        h = kraken_history.History(os.path.join(d, "h.sqlite"))
        try:
            got = H.history_line(dict(H.read_facts(h), autoStart=False, job=None), NOW)
            self.assertEqual(got["state"], "absent")
            for c in COINS:
                h.add_span(c, "test", NOW - 10 * MIN, NOW - MIN)
            got = H.history_line(
                dict(H.read_facts(h), autoStart=False, job=None, jobRunning=False), NOW
            )
            self.assertEqual(got["state"], "current")
        finally:
            h.close()


class AJobThatAppears(unittest.TestCase):
    """2026-12-08, the browser walk of the five states: the first load's state file written after a first answer was not
    seen for 5 seconds (first_load_state keeps its read that long), so the page said "not on this computer" while the
    load ran. The answer read again on a change reads the job again too."""

    def test_the_route_sees_a_job_written_after_its_last_answer(self):
        import desk_status
        import first_load_state

        d = tempfile.mkdtemp(prefix="nexus-hist-job-")
        saved = {
            k: os.environ.get(k)
            for k in ("NEXUS_JOBS_DIR", "NEXUS_KRAKEN_DB", "NEXUS_HISTORY")
        }
        os.environ.update(NEXUS_JOBS_DIR=d, NEXUS_KRAKEN_DB=os.path.join(d, "h.sqlite"))
        os.environ.pop("NEXUS_HISTORY", None)
        market_candles._status.update(answer=None, at=0, key=None)
        first_load_state._cache.update(at=0, path=None, state=None)
        try:
            self.assertEqual(market_candles.history_status()["state"], "absent")
            desk_status.write_job(
                {
                    "job": "first-load",
                    "pid": 1,
                    "state": "running",
                    "step": "archives",
                    "reason": None,
                    "startedAt": 0,
                    "updatedAt": 0,
                    "done": 12,
                    "total": len(COINS),
                    "current": "BTC",
                    "markets": {},
                    "pace": None,
                    "eta": None,
                },
                d,
            )
            held = first_load_state.history_keeper.take_lock(
                first_load_state.lock_path()
            )
            try:
                got = market_candles.history_status()
            finally:
                held.close()
            self.assertEqual(
                (got["state"], got["step"], got["done"]), ("loading", "archives", 12)
            )
        finally:
            for k, v in saved.items():
                os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
            market_candles._status.update(answer=None, at=0, key=None)
            first_load_state._cache.update(at=0, path=None, state=None)


def answer_of(**kw):
    return H.answer(facts(**kw), NOW)


class TheBanner(base.ServerCase):
    def setUp(self):
        super().setUp()
        self.saved = market_candles.history_status

    def tearDown(self):
        market_candles.history_status = self.saved
        super().tearDown()

    def test_the_banner_says_where_the_history_stands(self):
        market_candles.history_status = lambda now_ms=None: answer_of(ends=ends(None))
        rows = dict(server.start_rows(1111, "source files", True, False))
        self.assertIn(
            "The history is not on this computer yet. The first load starts by itself.",
            rows["History"],
        )
        self.assertEqual(
            rows["Detector"], "nothing runs yet: it starts when the history is here"
        )


if __name__ == "__main__":
    unittest.main()
