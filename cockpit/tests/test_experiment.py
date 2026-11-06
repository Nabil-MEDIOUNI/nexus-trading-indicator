"""The research memory (cockpit/tools/experiment.py): a record is appended once with its fingerprint, shown again, and its
trades are played again through the one player with the exchange's silences as holes. Run:
python -m unittest discover -s cockpit/tests -p "test_experiment.py"
"""

import test_server as base  # noqa: F401  (the shared server setup: never the real cockpit/data)

import json
import os
import sqlite3
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "tools"))
import experiment  # noqa: E402

MIN = 60000
T0 = 1790000000000 - 1790000000000 % MIN


def rec(rid, trades="x.json"):
    return {
        "id": rid,
        "question": "does a test record hold?",
        "rule": {"take": "Asia high", "side": -1},
        "build": 1,
        "sets": ["discovery"],
        "commit": "abc",
        "seed": 1,
        "tries": 1,
        "result": {"n": 0},
        "random": 0.42,
        "shuffled": 0.42,
        "verdict": "null",
        "trades": trades,
    }


class Ledger(unittest.TestCase):
    def setUp(self):
        self.ledger = os.path.join(
            tempfile.mkdtemp(prefix="nexus-exp-"), "experiments.jsonl"
        )

    def test_a_record_is_appended_once_with_its_fingerprint(self):
        got = experiment.record(rec("E1"), self.ledger)
        self.assertEqual(
            got["fingerprint"],
            experiment.fingerprint({"side": -1, "take": "Asia high"}),
        )
        self.assertEqual(
            experiment.find("E1", self.ledger)["question"], "does a test record hold?"
        )
        with self.assertRaises(ValueError):
            experiment.record(rec("E1"), self.ledger)  # a new try needs a new id
        with self.assertRaises(ValueError):
            experiment.record({"id": "E2"}, self.ledger)
        experiment.record(rec("E2"), self.ledger)
        with open(self.ledger, encoding="utf-8") as f:
            self.assertEqual([json.loads(x)["id"] for x in f], ["E1", "E2"])

    def test_the_backtest_rows(self):
        t = {
            "coin": "BTC",
            "side": -1,
            "kz": "London",
            "orderAt": T0,
            "entry": 100,
            "stop": 102,
            "target": 97,
            "result": {"exit": "target", "R": 1.5},
        }
        (row,) = experiment.finding_rows("E1", [t])
        self.assertEqual(
            (row["id"], row["tf"], row["outcome"]["filled"]), ("exp|E1|0", "5m", True)
        )


class Replay(unittest.TestCase):
    def history(self, eth_minutes, btc_minutes):
        path = os.path.join(tempfile.mkdtemp(prefix="nexus-exp-"), "h.sqlite")
        db = sqlite3.connect(path)
        db.execute(
            "CREATE TABLE m1 (pair TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL, v REAL, n INTEGER)"
        )
        for m, o, h, lo, c in eth_minutes:
            db.execute(
                "INSERT INTO m1 VALUES ('ETH', ?, ?, ?, ?, ?, 1, 1)",
                (T0 + m * MIN, o, h, lo, c),
            )
        for m in btc_minutes:
            db.execute(
                "INSERT INTO m1 VALUES ('BTC', ?, 1, 1, 1, 1, 1, 1)", (T0 + m * MIN,)
            )
        db.commit()
        db.close()
        return path

    def test_a_trade_counted_as_the_player_says_has_no_difference(self):
        eth = [(0, 99.5, 100.3, 99.4, 100.1), (1, 100.1, 100.4, 96.5, 96.6)]
        path = self.history(eth, [0, 1, 2])
        t = {
            "coin": "ETH",
            "side": -1,
            "orderAt": T0,
            "entry": 100,
            "stop": 102,
            "target": 97,
            "play": {"tick": 0.1},
            "result": {"exit": "target", "R": 1.5},
        }
        self.assertEqual(experiment.replay([t], path), [])
        self.assertEqual(
            experiment.replay([dict(t, result={"exit": "stop", "R": -1})], path)[0][
                "player"
            ]["exit"],
            "target",
        )

    def test_a_silence_before_the_trade_is_decided_makes_it_unknown(self):
        eth = (
            [(0, 99.5, 100.3, 99.4, 100.1)]
            + [(m, 100, 100.2, 99.9, 100) for m in range(1, 40)]
            + [(40, 100, 100.1, 96.5, 96.6)]
        )
        path = self.history(
            eth, [0, 1, 2] + list(range(25, 41))
        )  # BTC silent from minute 3 to 24
        t = {
            "coin": "ETH",
            "side": -1,
            "orderAt": T0,
            "entry": 100,
            "stop": 102,
            "target": 97,
            "play": {"tick": 0.1},
            "result": {"exit": "target", "R": 1.5},
        }
        (d,) = experiment.replay([t], path)
        self.assertEqual(
            (d["player"]["exit"], d["player"]["from"]), ("unknown", T0 + 3 * MIN)
        )

    def test_three_minutes_with_btc_and_eth_both_silent_make_it_unknown(self):
        """rules.md 2026-10-31 22:00 point 3: 3 minutes or more with neither BTC nor ETH trading is a silence, a BTC gap of 10
        minutes with ETH trading is not."""
        both = [m for m in range(41) if m not in (3, 4, 5)]
        eth = (
            [(0, 99.5, 100.3, 99.4, 100.1)]
            + [(m, 100, 100.2, 99.9, 100) for m in both if 0 < m < 40]
            + [(40, 100, 100.1, 96.5, 96.6)]
        )
        t = {
            "coin": "ETH",
            "side": -1,
            "orderAt": T0,
            "entry": 100,
            "stop": 102,
            "target": 97,
            "play": {"tick": 0.1},
            "result": {"exit": "target", "R": 1.5},
        }
        (d,) = experiment.replay([t], self.history(eth, both))
        self.assertEqual(
            (d["player"]["exit"], d["player"]["from"]), ("unknown", T0 + 3 * MIN)
        )
        eth_all = (
            [(0, 99.5, 100.3, 99.4, 100.1)]
            + [(m, 100, 100.2, 99.9, 100) for m in range(1, 40)]
            + [(40, 100, 100.1, 96.5, 96.6)]
        )
        btc_gap = [m for m in range(41) if not 10 <= m < 20]
        self.assertEqual(experiment.replay([t], self.history(eth_all, btc_gap)), [])


if __name__ == "__main__":
    unittest.main()
