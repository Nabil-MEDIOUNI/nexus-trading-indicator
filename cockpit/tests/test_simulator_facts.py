"""The chart's facts at a moment (server/simulator_facts.py): the tool that reads them from the history, and its words.
Run with: npm run test:server"""

import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data

import simulator_facts as M

TFS = ["5m", "15m", "1h", "4h", "1d"]


def frame(
    bias="up",
    state="up",
    brk=None,
    ema="up",
    inside=None,
    above=False,
    below=False,
    swept=None,
    vol=1.2,
    legs=None,
):
    return {
        "swing": {"bias": bias, "last": []},
        "internal": {"state": state, "lastBreak": brk},
        "ema": {"state": ema, "fast": 1, "slow": 1},
        "fvg": {
            "inside": inside,
            "above": {"dir": "bearish"} if above else None,
            "below": {"dir": "bullish"} if below else None,
        },
        "liquidity": {"above": None, "below": None, "swept": swept or []},
        "volume": {"lastVsAverage": vol, "legs": legs},
    }


class Words(unittest.TestCase):
    def test_a_frame_becomes_words_of_a_fixed_set_with_no_price(self):
        st = {
            "1h": frame(
                bias="down",
                brk={"kind": "CHoCH", "dir": "up", "level": 101.5},
                inside={"dir": "bullish", "lo": 100, "hi": 101},
                swept=[
                    {"side": "low", "sweptAt": 5, "price": 99},
                    {"side": "high", "sweptAt": 9, "price": 103},
                ],
                vol=0.8,
                legs={"last": "down", "ratio": 1.4},
            ),
            "4h": frame(above=True, below=True, vol=None),
        }
        got = M.words(st, ["1h", "4h", "1d"])
        self.assertEqual(got["1h swing"], "down")
        self.assertEqual(got["1h break"], "CHoCH up")
        self.assertEqual(got["1h gap"], "inside bullish")
        self.assertEqual(got["1h swept"], "high")  # the latest swept
        self.assertEqual(got["1h volume"], "below average")
        self.assertEqual(got["1h legs"], "down leg heavier")
        self.assertEqual(got["4h gap"], "above and below")
        self.assertEqual(got["4h break"], "none")
        self.assertEqual(got["4h volume"], "none")
        self.assertFalse(any(k.startswith("1d") for k in got))  # no frame, no slot
        for v in got.values():  # never a number: no price, no date
            self.assertFalse(any(ch.isdigit() for ch in v), v)

    def test_no_state_gives_no_words(self):
        self.assertEqual(M.words(None, TFS), {})
        self.assertEqual(M.words({"1h": None}, TFS), {})


WORDS = {
    "swing": ["up", "down", "mixed"],
    "internal": ["up", "down", "mixed"],
    "ema": ["up", "down", "mixed"],
    "break": [
        "none",
        "CHoCH up",
        "CHoCH down",
        "BOS up",
        "BOS down",
        "CHoCH mixed",
        "BOS mixed",
    ],
    "gap": [
        "none",
        "above",
        "below",
        "above and below",
        "inside bullish",
        "inside bearish",
    ],
    "swept": ["none", "high", "low"],
    "volume": ["none", "above average", "below average"],
    "legs": [
        "none",
        "up leg heavier",
        "up leg lighter",
        "down leg heavier",
        "down leg lighter",
    ],
}


class TheRealTool(unittest.TestCase):
    """A fresh review, 2026-11-21 (B1): every server test replaced facts_at, so the real path (node, the tool, its
    arguments, the JSON against words) was never run. Here it reads a small history of its own (NEXUS_KRAKEN_DB): the 1m
    table and the six others, a market rising in waves."""

    AT = 1_705_302_000_000  # 2024-01-15 07:00 Berlin
    SPANS = {"1m": 1, "5m": 5, "15m": 15, "1h": 60, "4h": 240, "1d": 1440, "1w": 10080}
    BACK = {
        "1m": 1500,
        "5m": 1200,
        "15m": 900,
        "1h": 800,
        "4h": 700,
        "1d": 700,
        "1w": 400,
    }

    def setUp(self):
        import math
        import os
        import sqlite3
        import tempfile

        fd, self.path = tempfile.mkstemp(suffix=".sqlite")
        os.close(fd)
        db = sqlite3.connect(self.path)
        db.execute(
            "CREATE TABLE m1 (pair TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL, v REAL)"
        )
        db.execute(
            "CREATE TABLE agg (pair TEXT, tf TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL, v REAL, n INTEGER)"
        )

        def price(t):  # minutes since the epoch: a rise with waves of every size
            m = t / 60000
            return (
                100
                + m * 0.0004
                + 3 * math.sin(m / 37)
                + 9 * math.sin(m / 1301)
                + 20 * math.sin(m / 30011)
            )

        for tf, mins in self.SPANS.items():
            ms = mins * 60000
            start = self.AT - (self.BACK[tf] + 5) * ms
            start -= start % ms
            rows = []
            for k in range((self.AT - start) // ms + 1):
                t = start + k * ms
                o, c = price(t), price(t + ms)
                rows.append((t, o, max(o, c) + 0.05, min(o, c) - 0.05, c, 1 + k % 7))
            if tf == "1m":
                db.executemany("INSERT INTO m1 VALUES ('ALGO',?,?,?,?,?,?)", rows)
            else:
                db.executemany(
                    f"INSERT INTO agg VALUES ('ALGO','{tf}',?,?,?,?,?,?,1)", rows
                )
        db.commit()
        db.close()
        self.saved = os.environ.get("NEXUS_KRAKEN_DB")
        os.environ["NEXUS_KRAKEN_DB"] = self.path

    def tearDown(self):
        import os

        if self.saved is None:
            os.environ.pop("NEXUS_KRAKEN_DB", None)
        else:
            os.environ["NEXUS_KRAKEN_DB"] = self.saved
        os.remove(self.path)

    def test_the_tool_answers_every_frame_and_the_words_are_of_the_fixed_set(self):
        state = M.facts_at("ALGO", self.AT, 101.5)
        tfs = list(self.SPANS)
        self.assertEqual(sorted(state), sorted(tfs))
        got = M.words(state, tfs)
        self.assertEqual(len(got), 56)
        for slot, word in got.items():
            kind = slot.split(" ", 1)[1]
            self.assertIn(word, WORDS[kind], slot)

    def test_the_tool_equals_the_engine_called_directly_on_the_same_moment(self):
        import json
        import os
        import subprocess

        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        script = (
            "const T=require('./tools/entry-state.js');"
            f"process.stdout.write(JSON.stringify(T.entryState('ALGO',{self.AT},101.5,{json.dumps(self.path)})));"
        )
        r = subprocess.run(
            ["node", "-e", script],
            cwd=root,
            capture_output=True,
            text=True,
            timeout=60,
            stdin=subprocess.DEVNULL,
        )
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(M.facts_at("ALGO", self.AT, 101.5), json.loads(r.stdout))

    def test_no_history_there_is_a_gap_and_a_missing_tool_fails(self):
        self.assertEqual(M.facts_at("NOPE", self.AT), {})
        saved = M.TOOL
        M.TOOL = M.TOOL + ".missing"
        try:
            with self.assertRaises(M.FactsFailed):
                M.facts_at("ALGO", self.AT)
        finally:
            M.TOOL = saved


if __name__ == "__main__":
    unittest.main()
