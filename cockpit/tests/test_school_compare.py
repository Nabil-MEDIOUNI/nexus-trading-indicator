"""Two readers and the code laid side by side (lab/school_compare.py): what counts as the same trade, and what does not."""

import json
import os
import sys
import tempfile
import unittest

import test_server  # noqa: F401  never the trader's data

sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "lab")
)
import school_compare as S

HOUR = 3600000


def order(t, side="long", entry=100, stop=98, target=103):
    return {"t": t, "side": side, "entry": entry, "stop": stop, "target": target}


class Compare(unittest.TestCase):
    def test_the_same_trade_is_the_same_side_within_an_hour(self):
        a = order(0)
        self.assertEqual(S.same(a, order(HOUR)), [])
        self.assertIsNone(S.same(a, order(HOUR + 1)))
        self.assertIsNone(S.same(a, order(0, "short")))
        self.assertEqual(S.same(a, order(0, entry=100.19)), [])
        self.assertEqual(
            S.same(a, order(0, stop=97.7, target=103.3)), ["stop", "target"]
        )

    def test_a_day_dealt_again_keeps_its_first_blind_reading(self):
        """Round 6: a reader dealt a chart again to write its look back, and its order was gone from the comparison."""
        start = S.G.moment("d+0 00:00", 1709593200000, None)
        one = {"day": "x", "at": "10:00", "kind": "order", "side": "long"}
        rows = [{"day": "x", "kind": "again"}, {"day": "x", "kind": "recall"}, {**one, "entry": 1}]  # fmt: skip
        rows += [{"day": "x", "kind": "again"}, {**one, "entry": 2}, {"day": "x", "at": "22:00", "kind": "after"}]  # fmt: skip
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "log.jsonl")
            with open(path, "w", encoding="utf-8") as f:
                f.write("\n".join(map(json.dumps, rows)))
            got = S.of_log(path, "x", start)
        self.assertEqual([o["entry"] for o in got["orders"]], [1])

    def test_each_order_is_paired_once(self):
        got = S.agree({"orders": [order(0), order(HOUR // 2)]}, {"orders": [order(0)]})
        self.assertEqual(got, {"same": 1, "exact": 1, "alone": [1, 0]})
        self.assertEqual(
            S.agree({"orders": []}, {"orders": []}),
            {"same": 0, "exact": 0, "alone": [0, 0]},
        )

    def test_a_log_gives_its_orders_with_their_results(self):
        start = S.G.moment("d+0 00:00", 1709593200000, None)
        rows = [
            {"day": "x", "at": "10:00", "kind": "turn", "side": "long", "why": "w"},
            {
                "day": "x",
                "at": "10:00",
                "kind": "order",
                "side": "long",
                "entry": 1,
                "stop": 0.9,
                "target": 1.2,
            },
            {
                "day": "y",
                "at": "11:00",
                "kind": "order",
                "side": "long",
                "entry": 1,
                "stop": 0.9,
                "target": 1.2,
            },
            {"day": "x", "at": "01:15 (Friday)", "kind": "end", "result": "-1R"},
        ]
        f = tempfile.NamedTemporaryFile(
            "w", suffix=".jsonl", delete=False, encoding="utf-8"
        )  # noqa: SIM115
        self.addCleanup(os.unlink, f.name)
        f.write("\n".join(map(json.dumps, rows)))
        f.close()
        got = S.of_log(f.name, "x", start)
        self.assertEqual(
            [(o["t"] - start, o["result"]) for o in got["orders"]], [(10 * HOUR, "-1R")]
        )
        self.assertEqual(len(got["turns"]), 1)


if __name__ == "__main__":
    unittest.main()
