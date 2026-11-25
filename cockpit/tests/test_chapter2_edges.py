"""Chapter 2's edge rules in the backtest's report (PLAN.md Chapter 2, c2-007): a thin window and a market with under 12
months of history before the Exam count in no gate, and are shown. The share the purging step dropped is counted. The
thin check itself is tests/thin-windows.test.js. Run with: npm run test:server"""

import json
import os
import shutil
import tempfile
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_split_routes as TS

import history_split
import simulator_guard as G
import simulator_scout as B

T0 = 1704758400000  # 2024-01-09 UTC


def trade(i, r, **more):
    return {
        "formed": T0 + i * 3600000,
        "filled": T0 + i * 3600000,
        "side": "long",
        "entry": 1,
        "stop": 0.9,
        "target": 1.2,
        "exit": "target" if r > 0 else "stop",
        "R": r,
        "at": T0 + i * 3600000 + 600000,
        "mins": 10,
        "year": 2024,
        "window": "London",
        **more,
    }


class TheEdges(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp()
        self.saved_home = B.home
        B.home = lambda: self.d
        self.saved_split = os.environ.get("NEXUS_SPLIT_FILE")
        # an Exam from 2025-11-01: a market listed after 2024-11-01 is young (PUMP came to Kraken in July 2025)
        os.environ["NEXUS_SPLIT_FILE"] = TS.a_split(
            ["2024-01-08"], ["2024-01-15"], "2025-11-01", "2026-11-01", "2026-11-26"
        )
        history_split.reset()

    def tearDown(self):
        B.home = self.saved_home
        os.environ["NEXUS_SPLIT_FILE"] = self.saved_split
        history_split.reset()
        shutil.rmtree(self.d, ignore_errors=True)

    def run_of(self, markets):
        out = os.path.join(self.d, "r1")
        os.makedirs(out)
        for coin, (ts, purged) in markets.items():
            with open(os.path.join(out, f"{coin}.json"), "w", encoding="utf-8") as f:
                json.dump(
                    {
                        "coin": coin,
                        "trades": ts,
                        "purged": purged,
                        "formings": len(ts),
                        "days": 365,
                        "daysByYear": {"2024": 365},
                        "sets": {"done": 0, "sums": [], "counts": []},
                    },
                    f,
                )
        open(os.path.join(out, "done"), "w").close()
        return B.report({"rounds": {}}, "s1", "r1", 1)

    def test_thin_windows_and_young_markets_count_in_no_gate_and_are_shown(self):
        clean = [trade(i, 1.0) for i in range(30)]
        thin = [trade(100 + i, -1.0, thin=True) for i in range(6)]
        young = [trade(200 + i, -1.0) for i in range(10)]
        rep = self.run_of({"BTC": (clean + thin, 4), "PUMP": (young, 0)})
        self.assertEqual(rep["whole"]["n"], 30, "only BTC's clean trades")
        self.assertEqual(rep["whole"]["win_rate"], 100.0)
        self.assertEqual((rep["thin"], rep["young"]), (6, ["PUMP"]))
        self.assertEqual(
            rep["by_market"]["PUMP"]["n"],
            10,
            "a young market is shown with its own numbers",
        )
        # the purging step: 4 dropped of the 50 it saw
        self.assertEqual(rep["purged"], {"dropped": 4, "of": 50, "share": 0.08})

    def test_the_account_never_plays_a_thin_window(self):
        rep_trades = [trade(i, 1.0) for i in range(3)] + [trade(9, -1.0, thin=True)]
        self.run_of({"BTC": (rep_trades, 0)})
        c = {"scout_runs": {"s1": {"run": "r1"}}}
        rows, record = G._trades_of(c, "s1")
        self.assertEqual(len(rows), 3)
        self.assertEqual(record, 1.0)

    def test_the_account_never_plays_a_young_market(self):
        self.run_of({"BTC": ([trade(0, 1.0)], 0), "PUMP": ([trade(1, -1.0)], 0)})
        rows, record = G._trades_of({"scout_runs": {"s1": {"run": "r1"}}}, "s1")
        self.assertEqual([r["market"] for r in rows], ["BTC"])
        self.assertEqual(record, 1.0)


if __name__ == "__main__":
    unittest.main()
