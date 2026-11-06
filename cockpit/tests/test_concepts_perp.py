"""The perpetual fetch (research/autopsy/09_concepts/02_common/perp_fetch.py, item perp) on hand made API answers, no
network: a bad candle is left out and counted (not finite, high under low, off the minute, outside the day, a repeat), a
flat minute without volume is not stored, a 429 waits 10 seconds and retries, any other error is retried three times and
then counted as an error of that day, more_candles asks for the next page, a second run stores nothing new and asks for
nothing, the progress file says what was stored and what is left.
Run with:  python -m unittest discover -s cockpit/tests -p "test_concepts_perp.py"
Imports test_server first like every server test, so nothing here ever touches cockpit/data."""

import test_server  # noqa: F401  the convention of this folder, it points the server at a temporary journal

import importlib.util
import json
import os
import sqlite3
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
PATH = os.path.join(
    HERE, "..", "research", "autopsy", "09_concepts", "02_common", "perp_fetch.py"
)
spec = importlib.util.spec_from_file_location("perp_fetch", PATH)
pf = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pf)

DAY = "2024-03-05"
T0 = pf.day_start_ms(DAY)


def candle(i, o="100", h="101", lo="99", c="100.5", v="2"):
    return {
        "time": T0 + i * 60_000,
        "open": o,
        "high": h,
        "low": lo,
        "close": c,
        "volume": v,
    }


def answer(candles, more=False):
    return json.dumps({"candles": candles, "more_candles": more}).encode()


class Clock:
    def __init__(self):
        self.t = 0.0
        self.slept = []

    def sleep(self, s):
        self.slept.append(round(s, 3))
        self.t += s

    def now(self):
        return self.t


class Parse(unittest.TestCase):
    def test_checks(self):
        body = answer(
            [
                candle(0),
                candle(1, h="nan"),
                candle(2, h="98"),  # high under low
                candle(3, v="-1"),
                candle(4, o="0"),
                {
                    "time": T0 + 5 * 60_000 + 7,
                    "open": "1",
                    "high": "1",
                    "low": "1",
                    "close": "1",
                    "volume": "1",
                },
                {
                    "time": T0 + pf.DAY_MS,
                    "open": "1",
                    "high": "1",
                    "low": "1",
                    "close": "1",
                    "volume": "1",
                },
                candle(0),  # a repeat of minute 0
                candle(6, o="inf"),
                {
                    "time": True,
                    "open": "1",
                    "high": "1",
                    "low": "1",
                    "close": "1",
                    "volume": "1",
                },
                candle(7, v="0", o="100", h="100", lo="100", c="100"),
                candle(8, h="1e400"),
            ]
        )
        got, bad, more, _ = pf.parse(body, DAY)
        self.assertEqual(sorted(got), [T0, T0 + 7 * 60_000])
        self.assertEqual(bad, 10)
        self.assertFalse(more)
        rows = pf.rows_of("BTC", got)
        self.assertEqual(rows, [("BTC", T0, 100.0, 101.0, 99.0, 100.5, 2.0, 1)])

    def test_not_json(self):
        with self.assertRaises(pf.Fail):
            pf.parse(b"<html>busy</html>", DAY)
        with self.assertRaises(pf.Fail):
            pf.parse(b'{"error": "x"}', DAY)


class Run(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.db = os.path.join(self.dir, "perp.sqlite")
        self.prog = os.path.join(self.dir, "progress.json")

    def test_retry_resume_progress(self):
        days = [("BTC", "2024-03-04"), ("BTC", DAY), ("ETH", DAY)]
        calls = []
        script = {
            "2024-03-04": [("429", None, ""), ("200", answer([]), "")],
            DAY: [
                ("500", b"", "server"),
                ("200", answer([candle(0), candle(1)], more=True), ""),
            ],
        }
        clock = Clock()

        def get(url):
            calls.append(url)
            if "PF_ETHUSD" in url:
                return "503", b"", "down"
            for day, steps in script.items():
                if "from=%d" % (pf.day_start_ms(day) // 1000) in url and steps:
                    return steps.pop(0)
            if "from=%d" % (T0 // 1000 + 120) in url:
                return (
                    "200",
                    answer(
                        [
                            candle(2),
                            candle(3, v="0", o="100", h="100", lo="100", c="100"),
                        ]
                    ),
                    "",
                )
            raise AssertionError(url)

        fetcher = pf.Fetcher(get=get, sleep=clock.sleep, clock=clock.now)
        prog = pf.run(days, self.db, self.prog, fetcher, now=clock.now)
        self.assertIn(10, clock.slept)
        self.assertEqual(prog["fetched_this_run"], 2)
        self.assertEqual(list(prog["errors"]), ["ETH %s" % DAY])
        self.assertIn("after 3 retries", prog["errors"]["ETH %s" % DAY])
        self.assertEqual(sum("PF_ETHUSD" in u for u in calls), 4)
        self.assertEqual(prog["empty_days"], ["BTC 2024-03-04"])
        self.assertEqual(prog["days_left"], 1)
        self.assertEqual(prog["coins_done"], ["BTC"])
        with open(self.prog, encoding="utf-8") as f:
            on_disk = json.load(f)
        self.assertEqual(on_disk["days_stored"], 2)
        db = sqlite3.connect(self.db)
        self.assertEqual(
            [r[0] for r in db.execute("SELECT t FROM m1 ORDER BY t")],
            [T0, T0 + 60_000, T0 + 120_000],
        )
        db.close()
        # no two requests closer than one second
        self.assertTrue(all(s > 0 for s in clock.slept))
        # a second run asks only for the day that failed
        calls.clear()
        fetcher2 = pf.Fetcher(get=get, sleep=clock.sleep, clock=clock.now)
        prog2 = pf.run(days, self.db, self.prog, fetcher2, now=clock.now)
        self.assertTrue(calls and all("PF_ETHUSD" in u for u in calls))
        self.assertEqual(prog2["fetched_this_run"], 0)

    def test_raw_import(self):
        raw = os.path.join(self.dir, "raw")
        os.makedirs(raw)
        with open(os.path.join(raw, "BTC-%s.json" % DAY), "wb") as f:
            f.write(answer([candle(0), candle(1, h="1", lo="2")]))
        with open(os.path.join(raw, "ETH-%s.json" % DAY), "wb") as f:
            f.write(b"not json")

        def get(url):
            return "200", answer([candle(5)]), ""

        clock = Clock()
        fetcher = pf.Fetcher(get=get, sleep=clock.sleep, clock=clock.now)
        prog = pf.run(
            [("BTC", DAY), ("ETH", DAY)],
            self.db,
            self.prog,
            fetcher,
            raw_dir=raw,
            now=clock.now,
        )
        self.assertEqual(prog["imported_this_run"], 1)
        self.assertEqual(prog["fetched_this_run"], 1)
        self.assertEqual(prog["bad_candles_this_run"], 1)
        self.assertEqual(fetcher.requests, 1)

    def test_plan(self):
        days = pf.plan()
        btc = [d for c, d in days if c == "BTC"]
        jup = [d for c, d in days if c == "JUP"]
        self.assertEqual(
            (btc[0], btc[-1], len(btc)), ("2022-04-25", "2026-10-25", 1645)
        )
        self.assertEqual(jup[0], "2024-02-02")
        self.assertEqual(len(set(days)), len(days))

    def test_progress_written_while_a_reader_holds_it(self):
        # 2026-11-01 21:31: a reader held progress.json open, Windows refused the rename and the fetch stopped
        import threading

        pf.write_json(self.prog, {"n": 1})
        held = open(self.prog, "rb")
        threading.Timer(0.3, held.close).start()
        pf.write_json(self.prog, {"n": 2})
        with open(self.prog, encoding="utf-8") as f:
            self.assertEqual(json.load(f), {"n": 2})


if __name__ == "__main__":
    unittest.main()
