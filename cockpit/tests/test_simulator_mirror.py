"""Level 2 step 2, the mirror alone (server/simulator_mirror.py): its words, its vote, and what it can learn.
Run with: npm run test:server"""

import random
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data

import simulator_mirror as M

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


def random_facts(rng):
    return {
        f"{tf} {slot}": rng.choice(["up", "down", "mixed"])
        for tf in TFS
        for slot in (
            "swing",
            "internal",
            "ema",
            "break",
            "gap",
            "swept",
            "volume",
            "legs",
        )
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


class Vote(unittest.TestCase):
    def test_before_ten_reads_it_gives_his_shares_and_is_never_sure(self):
        got = M.predict([], {"1h ema": "up"})
        self.assertEqual(got["basis"], "shares")
        self.assertEqual(got["p"], {"up": 0.3333, "down": 0.3333, "neither": 0.3333})
        rows = [[{}, "down", "r1", 1]] * 4 + [[{}, "up", "r1", 2]]
        got = M.predict(rows, {"1h ema": "up"})
        self.assertEqual((got["side"], got["basis"]), ("down", "shares"))
        self.assertGreater(got["p"]["neither"], 0)

    def test_no_facts_says_so_and_gives_the_shares(self):
        rows = [[{"1h ema": "up"}, "up", "r1", i] for i in range(20)]
        got = M.predict(rows, {})
        self.assertEqual(
            (got["side"], got["basis"], got["near"]), ("up", "no facts", [])
        )

    def test_it_names_the_closest_earlier_reads(self):
        rows = [
            [{"1h ema": "down", "4h ema": "down"}, "down", f"r{i}", i]
            for i in range(12)
        ]
        rows.append([{"1h ema": "up", "4h ema": "up"}, "up", "r99", 7])
        got = M.predict(rows, {"1h ema": "up", "4h ema": "up"})
        self.assertEqual(got["near"][0], ["r99", 7])
        self.assertEqual(got["basis"], "neighbours")

    def test_it_learns_a_player_who_follows_one_fact(self):
        rng = random.Random(3)
        rows, right, n = [], 0, 0
        for i in range(400):
            f = random_facts(rng)
            side = "up" if f["1h ema"] == "up" else "down"
            if i >= 150:  # scored only once it has seen enough of him
                n += 1
                right += M.predict(rows, f)["side"] == side
            rows.append([f, side, f"r{i}", i])
        self.assertGreater(right / n, 0.85, right / n)

    def test_a_player_who_answers_at_random_stays_near_the_baseline(self):
        rng = random.Random(5)
        rows, right, n, ups = [], 0, 0, 0
        for i in range(400):
            f = random_facts(rng)
            side = rng.choice(
                ["up", "up", "down", "neither"]
            )  # leans up half the time, follows nothing
            if i >= 150:
                n += 1
                right += M.predict(rows, f)["side"] == side
                ups += side == "up"
            rows.append([f, side, f"r{i}", i])
        self.assertLess(
            right / n, ups / n + 0.08, (right / n, ups / n)
        )  # never above always-up by more than chance

    def test_the_same_case_gets_the_same_answer(self):
        rng = random.Random(9)
        rows = [
            [random_facts(rng), rng.choice(["up", "down", "neither"]), f"r{i}", i]
            for i in range(60)
        ]
        f = random_facts(rng)
        self.assertEqual(M.predict(rows, f), M.predict(rows, f))


# the words each slot really has (simulator_mirror.words): a break and a gap have more than the three sides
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
TF7 = ["1m", "5m", "15m", "1h", "4h", "1d", "1w"]


def real_facts(rng):
    return {f"{tf} {k}": rng.choice(v) for tf in TF7 for k, v in WORDS.items()}


class EarlyReads(unittest.TestCase):
    """A fresh review, 2026-11-21 (N5): mutual information counted from few reads is biased up, about (words - 1)(sides - 1)
    / (2 n ln 2) bits a slot, so at 30 to 60 reads the 55 slots he does not follow could outweigh the one he does. Level 2's
    exit is judged on his first 100 or so reads. Bars written before the run: scored from read 30 to 100, a one-fact player
    above 75 percent, a random player never more than 8 points above his most common side."""

    def score(self, seed, player):
        rng = random.Random(seed)
        rows, right, n, top = [], 0, 0, {}
        for i in range(100):
            f = real_facts(rng)
            side = player(f, rng)
            if i >= 30:
                n += 1
                right += M.predict(rows, f)["side"] == side
                top[side] = top.get(side, 0) + 1
            rows.append([f, side, f"r{i}", i])
        return right / n, max(top.values()) / n

    def test_a_one_fact_player_is_learned_from_his_first_reads(self):
        for seed in (1, 2, 3, 4, 5):
            got, _ = self.score(
                seed, lambda f, rng: "up" if f["1h ema"] == "up" else "down"
            )
            self.assertGreater(got, 0.75, (seed, got))

    def test_a_random_player_is_not_read_into_from_his_first_reads(self):
        for seed in (1, 2, 3, 4, 5):
            got, base = self.score(
                seed, lambda f, rng: rng.choice(["up", "up", "down", "neither"])
            )
            self.assertLess(got, base + 0.08, (seed, got, base))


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


class Speed(unittest.TestCase):
    def test_the_vote_on_300_reads_of_seven_timeframes_within_its_share_of_the_budget(
        self,
    ):
        """The plan's budget: a prediction under 1,500 ms on a game of 300 reads. The facts tool took about 180 ms on the
        real history (2026-11-21), the vote 12 ms. The vote's share, written before this test: under 300 ms."""
        import time

        rng = random.Random(1)
        tfs = ["1m", "5m", "15m", "1h", "4h", "1d", "1w"]
        slots = ("swing", "internal", "ema", "break", "gap", "swept", "volume", "legs")
        rows = [
            [
                {
                    f"{tf} {k}": rng.choice(["up", "down", "mixed"])
                    for tf in tfs
                    for k in slots
                },
                rng.choice(["up", "down", "neither"]),
                f"r{i}",
                i,
            ]
            for i in range(300)
        ]
        t = time.perf_counter()
        M.predict(rows, rows[0][0])
        self.assertLess((time.perf_counter() - t) * 1000, 300)


if __name__ == "__main__":
    unittest.main()
