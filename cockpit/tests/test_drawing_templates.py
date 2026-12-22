"""The trader's own drawing templates (server/drawing_templates.py): written then read, a name taken, names and styles that
are refused, the built in ones hidden and brought back, and the routes on a desk of its own.
Run: python -m unittest cockpit.tests.test_drawing_templates
"""

import json
import os
import sys
import tempfile
import threading
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_server  # noqa: F401  (first: it keeps the tests away from cockpit/data)
import drawing_templates as T
import shared
from http_utils import HttpError

FILE = T.FILE  # as the module was loaded, before a test points it elsewhere
LOOK = {"color": "rgba(1, 2, 3, 1)", "width": 2, "text": "FVG"}


def one(name="My level", tool="horzray", **more):
    return {"tool": tool, "name": name, "style": LOOK, **more}


class Templates(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.file = os.path.join(self.tmp.name, "chart-templates.json")
        p = mock.patch.object(T, "FILE", self.file)
        p.start()
        self.addCleanup(p.stop)

    def refused(self, status, fn, body):
        with self.assertRaises(HttpError) as e:
            fn(body)
        self.assertEqual(e.exception.status, status)
        return e.exception

    def test_the_tests_never_reach_his_own_file(self):
        his = os.path.join(shared.COCKPIT_DIR, "data")
        self.assertNotEqual(os.path.dirname(FILE), his)
        self.assertEqual(os.path.dirname(FILE), shared.JOURNAL_DIR)

    def test_written_then_read_by_its_tool(self):
        self.assertEqual(T.load(), {"own": {}, "hidden": {}})
        self.assertEqual(T.save(one("  My \n level "))["name"], "My level")
        T.save(one(tool="rect"))
        self.assertEqual(
            T.load()["own"],
            {
                "horzray": [{"name": "My level", "style": LOOK}],
                "rect": [{"name": "My level", "style": LOOK}],
            },
        )

    def test_a_name_taken_is_replaced_only_when_the_page_says_so(self):
        T.save(one())
        new = {**LOOK, "width": 4}
        e = self.refused(409, T.save, one("MY LEVEL", style=new))
        self.assertEqual(e.code, "taken")
        self.assertEqual(T.load()["own"]["horzray"][0]["style"], LOOK)
        T.save(one("MY LEVEL", style=new, replace=True))
        self.assertEqual(
            T.load()["own"]["horzray"], [{"name": "MY LEVEL", "style": new}]
        )

    def test_what_is_no_template_is_refused_and_writes_nothing(self):
        for name in [
            "",
            "   ",
            None,
            5,
            "x" * 41,
            "Default",
            "reset DEFAULT",
            "__save",
        ]:
            self.refused(400, T.save, one(name))
        for body in [
            one(tool="spaceship"),
            one(tool=None),
            one(style=None),
            one(style={}),
            one(style=[1]),
            one(style={"text": "x" * 11_000}),
            [],
            None,
        ]:
            self.refused(400, T.save, body)
        self.assertFalse(os.path.exists(self.file))

    def test_a_tool_holds_a_hundred_at_most(self):
        with mock.patch.object(T, "MOST", 2):
            T.save(one("a"))
            T.save(one("b"))
            self.refused(400, T.save, one("c"))
            T.save(one("b", replace=True))

    def test_deleted_is_gone_and_the_others_stay(self):
        T.save(one("a"))
        T.save(one("b"))
        T.save(one("a", tool="rect"))
        T.delete({"tool": "horzray", "name": "A"})
        self.assertEqual([t["name"] for t in T.load()["own"]["horzray"]], ["b"])
        self.assertEqual(len(T.load()["own"]["rect"]), 1)
        self.refused(404, T.delete, {"tool": "horzray", "name": "a"})

    def test_a_built_in_one_is_hidden_once_and_comes_back(self):
        hide = {"tool": "rect", "name": "Demand Zone", "hide": True}
        T.delete(hide)
        T.delete(hide)
        self.assertEqual(T.load()["hidden"], {"rect": ["Demand Zone"]})
        T.restore({"tool": "rect"})
        self.assertEqual(T.load()["hidden"], {})

    def test_twenty_pages_at_once_lose_nothing(self):
        ts = [threading.Thread(target=T.save, args=(one(f"t{i}"),)) for i in range(20)]
        for t in ts:
            t.start()
        for t in ts:
            t.join()
        self.assertEqual(len(T.load()["own"]["horzray"]), 20)

    def test_a_broken_file_is_never_written_over(self):
        with open(self.file, "w", encoding="utf-8") as f:
            f.write('{"own": {"horz')
        with self.assertRaises(Exception):
            T.save(one())
        with open(self.file, encoding="utf-8") as f:
            self.assertEqual(f.read(), '{"own": {"horz')

    def test_what_is_no_template_in_the_file_is_left_out(self):
        with open(self.file, "w", encoding="utf-8") as f:
            json.dump({"own": {"rect": [5, {"name": "a"}], "no": []}, "hidden": []}, f)
        self.assertEqual(T.load(), {"own": {}, "hidden": {}})


if __name__ == "__main__":
    unittest.main()
