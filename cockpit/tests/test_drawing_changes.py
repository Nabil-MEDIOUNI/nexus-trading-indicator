"""A drawing he deleted never comes back, in every store of drawings (server/drawing_changes.py): a coin's, a playground
day's, a review's and a Simulator day's. A trial's and a lab day's live in the browser alone (e2e/chart-controls.spec.js).
Run: python -m unittest cockpit.tests.test_drawing_changes
"""

import os
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_server  # noqa: F401  (first: it keeps the tests away from cockpit/data)
import blind_helper
import chart_drawings
import day_playground
import drawing_changes as D
import reviews_files
import reviews_store
import test_simulator_positions as TP
from http_utils import HttpError

MIN = 60000
T = 1705298400000


def ray(name, p=99.5):
    return {
        "id": name,
        "tool": "horzray",
        "points": [{"t": T, "p": p}],
        "style": {"color": "rgba(247, 82, 95, 1)"},
    }


def changes(put, drop, ages, back):
    got = {"put": list(put), "drop": list(drop), "ages": ages}
    return got if back is None else {**got, "back": back}


class Kept:
    """What each store must do. ask(put, drop, ages) saves and list() reads, both by the store's own way."""

    def names(self):
        return [d["id"] for d in self.list()]

    def test_a_kept_change_older_than_the_delete_never_brings_the_drawing_back(self):
        self.ask(put=[ray("a"), ray("b")])
        self.ask(drop=["a"], ages={"a": 0})  # deleted on another device
        # this browser was away: it drew (or moved) the ray five minutes before
        self.ask(put=[ray("a", 98.0)], ages={"a": 5 * MIN})
        self.assertEqual(self.names(), ["b"])
        # and again, with something new beside it: the new one goes in
        self.ask(put=[ray("a", 98.0), ray("c")], ages={"a": 6 * MIN, "c": 0})
        self.assertEqual(self.names(), ["b", "c"])

    def test_an_undo_of_the_delete_puts_it_back(self):
        self.ask(put=[ray("a"), ray("b")])
        self.ask(drop=["a"], ages={"a": 2 * MIN})
        self.ask(put=[ray("a")], ages={"a": MIN})  # the undo, a minute after the delete
        self.assertEqual(sorted(self.names()), ["a", "b"])
        # a change from before the delete does not reach over the undo either
        self.ask(put=[ray("a", 97.0)], ages={"a": 9 * MIN})
        self.assertEqual(
            [d["points"][0]["p"] for d in self.list() if d["id"] == "a"], [99.5]
        )

    def test_a_change_of_a_drawing_deleted_elsewhere_never_brings_it_back(self):
        self.ask(put=[ray("a"), ray("b")], back=[])
        self.ask(drop=["a"], ages={"a": MIN}, back=[])  # deleted in the first tab
        # the second still shows it, and he moves the ghost: newer than the delete, and still gone
        self.ask(put=[ray("a", 98.0), ray("c")], ages={"a": 0, "c": 0}, back=[])
        self.assertEqual(self.names(), ["b", "c"])
        # only the undo of a delete, which the page names, brings it back
        self.ask(put=[ray("a", 98.5)], ages={"a": 0}, back=["a"])
        self.assertEqual(sorted(self.names()), ["a", "b", "c"])
        self.ask(put=[ray("a", 97.0)], ages={"a": 0}, back=[])  # and it moves again
        self.assertIn(97.0, [d["points"][0]["p"] for d in self.list()])

    def test_a_page_of_before_sends_no_ages_and_still_saves(self):
        self.ask(put=[ray("a")])
        self.ask(drop=["a"])
        self.assertEqual(self.names(), [])


class Coin(Kept, unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        p = mock.patch.object(chart_drawings, "DRAWINGS_DIR", tmp.name)
        p.start()
        self.addCleanup(p.stop)

    def ask(self, put=(), drop=(), ages=None, back=None):
        return chart_drawings.merge_drawings("BTC", list(put), list(drop), ages, back)

    def list(self):
        return chart_drawings.load_drawings("BTC")

    def test_the_answer_says_what_was_not_taken(self):
        self.ask(put=[ray("a"), ray("b")])
        self.ask(drop=["a"])
        got = self.ask(put=[ray("a"), ray("c")], ages={"a": MIN, "c": 0})
        self.assertEqual(got, {"saved": 2, "stale": {"a": None}})

    def test_a_whole_list_without_a_drawing_counts_as_its_delete(self):
        self.ask(put=[ray("a"), ray("b")])
        chart_drawings.save_drawings("BTC", [ray("b")])
        self.ask(put=[ray("a")], ages={"a": MIN})
        self.assertEqual(self.names(), ["b"])
        chart_drawings.save_drawings("BTC", [ray("a")])  # and with it, it is back
        self.ask(put=[ray("a", 90.0)], ages={"a": 0})
        self.assertEqual(self.list(), [ray("a", 90.0)])

    def test_another_coin_forgets_nothing_of_this_one(self):
        self.ask(put=[ray("a")])
        self.ask(drop=["a"])
        chart_drawings.merge_drawings("ETH", [ray("a")], [], {"a": MIN})
        self.assertEqual([d["id"] for d in chart_drawings.load_drawings("ETH")], ["a"])

    def test_the_ids_brought_back_must_be_a_list_of_ids(self):
        for bad in ("a", {"a": 1}, [1], [""]):
            with self.assertRaises(HttpError):
                self.ask(put=[ray("a")], back=bad)
        self.assertEqual(self.list(), [])

    def test_ages_that_cannot_be_read_are_refused(self):
        for bad in ([], {"a": -1}, {"a": "now"}, {"a": True}, {"a": float("nan")}):
            with self.assertRaises(HttpError):
                self.ask(put=[ray("a")], ages=bad)
        self.assertEqual(self.list(), [])


class PlaygroundDay(Kept, unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        p = mock.patch.object(day_playground, "_dir", lambda: tmp.name)
        p.start()
        self.addCleanup(p.stop)

        self.day = {"id": blind_helper.day("BTC", "2024-03-07")}

    def ask(self, put=(), drop=(), ages=None, back=None):
        return day_playground.save_mine({**self.day, **changes(put, drop, ages, back)})

    def list(self):
        return day_playground.drawings(self.day["id"])["mine"]


class ClaudesDrawing(unittest.TestCase):
    """A zone of Claude's that he corrects keeps its id, and says what Claude drew (23 Dec 2026: his correction was lost)."""

    def setUp(self):
        PlaygroundDay.setUp(self)
        self.id = self.day["id"]
        day_playground.save_skill(self.id, [{**ray("skill-1"), "at": T}])

    def edit(self, p):
        got = day_playground.change_skill({"id": self.id, "edit": [ray("skill-1", p)]})
        return got["skill"][0]

    def test_his_change_is_kept_with_what_claude_drew(self):
        self.assertEqual(self.edit(101)["points"][0]["p"], 101)
        d = self.edit(102)
        self.assertEqual((d["points"][0]["p"], d["was"][0]["p"]), (102, 99.5))
        self.assertEqual((d["id"], d["at"]), ("skill-1", T))
        self.assertNotIn("was", self.edit(99.5))  # moved back: as it was

    def test_a_drawing_that_left_and_one_of_his_own_are_not_edited(self):
        got = day_playground.change_skill({"id": self.id, "edit": [ray("skill-9")]})
        self.assertEqual([d["id"] for d in got["skill"]], ["skill-1"])
        with self.assertRaises(HttpError):
            day_playground.change_skill({"id": self.id, "edit": [ray("mine-1")]})


class Review(Kept, unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = tmp.name
        self.id = reviews_store.create(
            self.dir,
            {
                "coin": "BTC",
                "tf": "5m",
                "side": 1,
                "entryTime": T,
                "entry": 100,
                "stop": 99,
                "target": 102,
            },
        )["id"]

    def ask(self, put=(), drop=(), ages=None, back=None):
        return reviews_store.update(
            self.dir,
            self.id,
            {"drawn": changes(put, drop, ages, back)},
        )

    def list(self):
        return reviews_store.get(self.dir, self.id)["drawings"]

    def test_two_pages_on_one_review_never_write_over_each_other(self):
        self.ask(put=[ray("a")])
        self.ask(put=[ray("b")])  # a page that never saw "a"
        self.assertEqual(self.names(), ["a", "b"])

    def test_the_bin_and_the_versions_keep_their_drawings(self):
        self.ask(put=[ray("a")])
        reviews_store.restart(self.dir, self.id, "review")
        self.assertEqual(self.names(), ["a"])
        reviews_store.delete(self.dir, self.id)
        reviews_store.restore(self.dir, self.id)
        self.assertEqual(self.names(), ["a"])

    def test_a_drawing_kept_without_an_id_has_one_the_page_and_the_store_share(self):
        t = reviews_store.get(self.dir, self.id)
        bare = {k: v for k, v in ray("x").items() if k != "id"}
        reviews_store._write(
            self.dir, [dict(t, drawings=[bare, dict(bare)])], {"what": "of before"}
        )
        a, b = self.names()
        self.assertNotEqual(a, b)
        self.ask(drop=[a])
        self.assertEqual(self.names(), [b])

    def test_too_many_or_unreadable_are_refused_and_nothing_changes(self):
        self.ask(put=[ray("a")])
        for bad in (
            {"put": [ray(f"n{i}") for i in range(300)]},
            {"put": [{"tool": "horzray"}]},
            {"drop": "a"},
        ):
            with self.assertRaises(reviews_files.StoreError):
                reviews_store.update(self.dir, self.id, {"drawn": bad})
        self.assertEqual(self.names(), ["a"])


class SimulatorDay(Kept, TP.DayBase):
    def setUp(self):
        super().setUp()
        self.c = self.course()
        self.r = self.deal_one(self.c)
        self.url = f"/api/v1/courses/{self.c['id']}/rounds/{self.r['id']}"
        self.n = 0

    def send(self, body, key=None):
        self.n += 1
        return self.req("PUT", self.url + "/drawings", body, key=key or f"draw{self.n}")

    def ask(self, put=(), drop=(), ages=None, back=None):
        st, _, body = self.send(changes(put, drop, ages, back))
        self.assertEqual(st, 200, body)
        return body

    def list(self):
        return self.req("GET", self.url)[2]["drawings"]

    def test_a_retry_with_its_key_changes_nothing_and_another_request_is_refused(self):
        a = {"put": [ray("a")], "drop": [], "ages": {"a": 0}}
        self.assertEqual(self.send(a, "k")[0], 200)
        self.ask(drop=["a"])
        st, _, body = self.send(a, "k")
        self.assertEqual((st, body["drawings"]), (200, []))
        self.assertEqual(self.send({"put": [ray("b")]}, "k")[0], 422)


class Remembered(unittest.TestCase):
    def test_a_delete_is_forgotten_after_half_a_year_and_past_the_most(self):
        now = 10**12
        old = {"a": now - D.KEEP_MS, "b": now - D.KEEP_MS + 1}
        self.assertEqual(list(D.pruned(old, now)), ["b"])
        many = {f"d{i}": now - i for i in range(D.KEEP_MOST + 5)}
        left = D.pruned(many, now)
        self.assertEqual(len(left), D.KEEP_MOST)
        self.assertIn("d0", left)
        self.assertNotIn(f"d{D.KEEP_MOST}", left)


if __name__ == "__main__":
    unittest.main()
