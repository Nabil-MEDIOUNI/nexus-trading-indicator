"""A file of the desk's own that another program holds for a moment (server/reviews_files.py). 24 Dec 2026: while one part of the desk
saved a file, 322 of 154,738 reads of it came back empty. A page on the screen counted as closed, and a save could have begun from
no drawings and written that over the trader's own."""

import builtins
import os
import tempfile
import unittest
from unittest import mock

import test_server as base  # noqa: F401  the test data, never the trader's

import chart_drawings
import day_playground
import notify
import reviews_files


def held(path, times):
    """open() refuses this one file so many times, as Windows does while it is replaced."""
    real, left = builtins.open, [times]

    def opened(p, *a, **k):
        if os.path.abspath(str(p)) == os.path.abspath(path) and left[0]:
            left[0] -= 1
            raise PermissionError(13, "held", p)
        return real(p, *a, **k)

    return mock.patch.object(builtins, "open", opened)


class HeldFiles(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.path = os.path.join(self.dir, "x.json")
        reviews_files_write(self.path, ["a"])

    def test_a_file_held_for_a_moment_is_read_not_taken_for_missing(self):
        with held(self.path, 5):
            self.assertEqual(reviews_files.read_json(self.path, []), ["a"])
        self.assertIs(reviews_files.read_json(self.path + "none", None), None)

    def test_the_playground_reads_its_page_so(self):
        with held(self.path, 5):
            self.assertEqual(day_playground._read(self.path, {}), ["a"])

    def test_an_alert_is_not_old_news_because_the_list_was_held(self):
        n = notify.Notifier.__new__(notify.Notifier)
        n.path = self.path
        with held(self.path, 5):
            self.assertEqual(n._read(), {"a"})

    def test_a_save_on_a_chart_never_begins_from_no_drawings(self):
        line = lambda i: {"id": i, "tool": "horzray", "points": [{"t": 1, "p": 2}]}  # noqa: E731
        with mock.patch.object(chart_drawings, "DRAWINGS_DIR", self.dir):
            chart_drawings.save_drawings("BTC", [line("mine")])
            path = chart_drawings._drawings_file("BTC")
            with held(path, 5):
                chart_drawings.merge_drawings("BTC", [line("new")], [])
            self.assertEqual({d["id"] for d in chart_drawings.load_drawings("BTC")}, {"mine", "new"})  # fmt: skip
            with held(path, 999), self.assertRaises(reviews_files.StoreUnavailable):
                chart_drawings.merge_drawings("BTC", [line("third")], [])
            self.assertEqual({d["id"] for d in chart_drawings.load_drawings("BTC")}, {"mine", "new"})  # fmt: skip


def reviews_files_write(path, data):
    import json

    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f)


if __name__ == "__main__":
    unittest.main()
