"""The Chart page's drawings (server/chart_drawings.py): each its own id, and two pages that never write over each other.
Run: python -m unittest cockpit.tests.test_chart_drawings
"""

import os
import sys
import tempfile
import threading
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_server  # noqa: F401  (first: it keeps the tests away from cockpit/data)
import chart_drawings as C
import day_playground
import simulator_rounds
from http_utils import HttpError


def ray(name, p=1.0, **more):
    return {"id": name, "tool": "horzray", "points": [{"t": 1, "p": p}], **more}


class Drawings(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        p = mock.patch.object(C, "DRAWINGS_DIR", self.tmp.name)
        p.start()
        self.addCleanup(p.stop)

    def ids(self, coin="BTC"):
        return [d["id"] for d in C.load_drawings(coin)]

    def test_a_merge_changes_only_what_it_names(self):
        C.save_drawings("BTC", [ray("a"), ray("b"), ray("c")])
        C.merge_drawings("BTC", [ray("b", 2.0), ray("d")], ["a"])
        self.assertEqual(self.ids(), ["b", "c", "d"])
        self.assertEqual(C.load_drawings("BTC")[0]["points"][0]["p"], 2.0)
        self.assertEqual(C.load_drawings("BTC")[1], ray("c"))
        self.assertEqual(self.ids("ETH"), [])

    def test_twenty_pages_at_once_lose_nothing(self):
        ts = [
            threading.Thread(target=C.merge_drawings, args=("BTC", [ray(f"p{i}")], []))
            for i in range(20)
        ]
        for t in ts:
            t.start()
        for t in ts:
            t.join()
        self.assertEqual(sorted(self.ids()), sorted(f"p{i}" for i in range(20)))

    def test_an_id_missing_or_shared_becomes_its_own_and_stays_the_same(self):
        no_id = ray("x")
        del no_id["id"]
        C.save_drawings("BTC", [ray("a"), ray("a", 2.0), no_id])
        first = self.ids()
        self.assertEqual(len(set(first)), 3)
        self.assertEqual(first, self.ids())
        C.merge_drawings(
            "BTC", [], [first[1]]
        )  # the second of the two goes, the first stays
        self.assertEqual(self.ids(), [first[0], first[2]])

    def test_a_bad_merge_is_refused_and_changes_nothing(self):
        C.save_drawings("BTC", [ray("a")])
        for put, drop in (
            ([{"tool": "rect"}], []),
            ([ray("z", None)], []),
            ("x", []),
            ([], "x"),
        ):
            with self.assertRaises(HttpError):
                C.merge_drawings("BTC", put, drop)
        self.assertEqual(self.ids(), ["a"])

    def test_every_page_takes_every_tool(self):
        for tool in C.DRAWING_TOOLS:
            d = {"id": tool, "tool": tool, "points": [{"t": 1, "p": 1.0}] * 200}
            self.assertEqual(day_playground.check_drawings([d]), [d])
            self.assertEqual(simulator_rounds.drawings_of([d])[1], [])

    def test_a_simulator_day_keeps_a_drawing_whole(self):
        d = ray(
            "a",
            50.0,
            style={},
            template="T",
            hidden=True,
            pane="rsi",
            vis={"1h": False},
            tf="1M",
        )
        self.assertEqual(simulator_rounds.drawings_of([d]), ([d], []))


if __name__ == "__main__":
    unittest.main()
