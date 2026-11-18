"""What a faster path must still give (stage 3, speed): a store's file is the one json.dump wrote before, and an answer
that is kept is never the old one after a write. Each cache has its test here: write, then read gives the new value.
Run with: npm run test:server"""

import gzip
import io
import json
import os
import shutil
import tempfile
import unittest
import urllib.request
from unittest import mock

import test_server as base  # the shared server setup first, never the real cockpit/data

import backtest_store
import journal_api
import reviews_store
import server


def as_dump_wrote_it(value, indent):
    """The text json.dump writes, the way every store wrote its file before."""
    out = io.StringIO()
    json.dump(value, out, indent=indent)
    return out.getvalue()


VALUES = [
    {
        "id": "mine|1|100001",
        "name": 'a "name" with a \\ and an é and a line\nbreak',
        "entry": 0.1,
        "stop": 1e-9,
        "target": 1.5e300,
        "side": -1,
        "tags": [],
        "dialog": [{"from": "trader", "text": "", "at": 12345678901234567890}],
        "rules": None,
        "ready": False,
        "nested": {"empty": {}, "list": [[], [1, [2, [3]]]]},
    },
    {"id": "mine|2|100002", "orderAt": 2, "coin": "BTC"},
]


class TheStoresWriteTheSameFiles(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="nexus-speed-", dir=base.TMP)

    def tearDown(self):
        backtest_store._backtest_trades_cache.clear()
        shutil.rmtree(self.dir, True)

    def text(self, name):
        with open(os.path.join(self.dir, name), encoding="utf-8") as f:
            return f.read()

    def test_the_review_trades_file_is_the_text_json_dump_wrote(self):
        reviews_store._write(self.dir, VALUES, {"what": "test"})
        self.assertEqual(self.text("trades.json"), as_dump_wrote_it(VALUES, 1))

    def test_the_backtest_trades_file_is_the_text_json_dump_wrote(self):
        backtest_store._write_backtest_trades(self.dir, VALUES)
        self.assertEqual(self.text("backtest-trades.json"), as_dump_wrote_it(VALUES, 1))

    def test_the_journal_file_is_the_text_json_dump_wrote(self):
        was = server.shared.JOURNAL_DIR, server.shared.JOURNAL_FILE
        server.shared.JOURNAL_DIR = self.dir
        server.shared.JOURNAL_FILE = os.path.join(self.dir, "journal.json")
        try:
            journal_api.save_journal(VALUES)
            journal_api.save_journal(VALUES)  # the second save keeps one step back
            self.assertEqual(self.text("journal.json"), as_dump_wrote_it(VALUES, 2))
            self.assertEqual(self.text("journal.json.bak"), as_dump_wrote_it(VALUES, 2))
        finally:
            server.shared.JOURNAL_DIR, server.shared.JOURNAL_FILE = was


MINE = {
    "coin": "BTC",
    "tf": "5m",
    "side": 1,
    "entryTime": 5000,
    "entry": 50.0,
    "stop": 49.0,
    "target": 53.0,
}


class TheReviewTradesAreNeverTheOldOnes(base.ServerCase):
    """reviews_store keeps trades.json parsed and reviews_api keeps the list's answer, both until the file changes."""

    def setUp(self):
        super().setUp()
        self.dir = server.shared.REVIEWS_DIR
        os.makedirs(self.dir, exist_ok=True)
        for f in (
            "trades.json",
            "trades-log.jsonl",
            "labels.json",
            "review-sample.json",
        ):
            p = os.path.join(self.dir, f)
            if os.path.exists(p):
                os.remove(p)
        reviews_store._trades_cache.clear()
        server.reviews_api._list_answer.clear()

    def listed(self):
        return self.api.call("GET", "/api/reviews/trades")[1]["trades"]

    def test_a_save_is_read_at_once_by_the_store_and_by_the_list(self):
        t = reviews_store.create(self.dir, MINE)
        self.assertEqual([x["id"] for x in self.listed()], [t["id"]])
        for k in range(5):
            name = f"name {k}"
            status, got = self.api.call(
                "POST",
                "/api/reviews/trades/update",
                {"id": t["id"], "changes": {"name": name}},
            )
            self.assertEqual((status, got["trade"]["name"]), (200, name))
            self.assertEqual(reviews_store.get(self.dir, t["id"])["name"], name)
            self.assertEqual([x["name"] for x in self.listed()], [name])
            self.assertEqual([x["name"] for x in self.listed()], [name], "again")
        second = reviews_store.create(self.dir, dict(MINE, entryTime=6000))
        self.assertEqual(len(self.listed()), 2)
        reviews_store.delete(self.dir, second["id"])
        self.assertTrue(
            [x for x in self.listed() if x["id"] == second["id"]][0]["deletedAt"]
        )
        reviews_store.purge(self.dir, second["id"])
        self.assertEqual([x["id"] for x in self.listed()], [t["id"]])

    def test_two_saves_on_one_tick_of_the_file_clock_are_both_read(self):
        # Windows can give two quick saves the same file time: with the time frozen and the size the same, the version
        # the caches go by must still change on a save by this server
        t = reviews_store.create(self.dir, MINE)
        path = os.path.join(self.dir, "trades.json")
        frozen = os.stat(path).st_mtime_ns
        real_replace = reviews_store.reviews_files.replace_file

        def replace_on_one_tick(tmp, dst):
            real_replace(tmp, dst)
            os.utime(dst, ns=(frozen, frozen))

        with mock.patch.object(
            reviews_store.reviews_files, "replace_file", replace_on_one_tick
        ):
            for name in ("aa", "bb", "cc"):  # the same size each time
                self.api.call(
                    "POST",
                    "/api/reviews/trades/update",
                    {"id": t["id"], "changes": {"name": name}},
                )
                self.assertEqual(os.stat(path).st_mtime_ns, frozen)
                self.assertEqual(self.listed()[0]["name"], name)

    def test_a_file_another_program_wrote_is_read_at_once(self):
        t = reviews_store.create(self.dir, MINE)
        self.assertEqual(self.listed()[0]["name"], "")
        path = os.path.join(self.dir, "trades.json")
        for name in (
            "one",
            "two",
            "six",
        ):  # the same size three times: the time alone says it changed
            rows = reviews_store.load(self.dir)
            rows[0]["name"] = name
            with open(path + ".other", "w", encoding="utf-8") as f:
                json.dump(rows, f, indent=1)
            os.replace(path + ".other", path)
            self.assertEqual(reviews_store.get(self.dir, t["id"])["name"], name)
            self.assertEqual(self.listed()[0]["name"], name)
        os.remove(path)  # the trader deleted everything
        self.assertEqual(reviews_store.load(self.dir), [])
        self.assertEqual(self.listed(), [])

    def test_what_a_caller_changes_never_reaches_the_next_caller(self):
        t = reviews_store.create(
            self.dir, dict(MINE, dialog=[{"from": "trader", "text": "why"}])
        )
        first = reviews_store.load(self.dir)
        first[0]["name"] = "changed in memory only"
        first[0]["dialog"].append({"from": "claude", "text": "never saved"})
        first.append({"id": "never saved"})
        again = reviews_store.load(self.dir)
        self.assertEqual(
            (len(again), again[0]["name"], len(again[0]["dialog"])), (1, "", 1)
        )
        self.assertEqual(reviews_store.get(self.dir, t["id"])["name"], "")

    def test_the_kept_answer_is_the_answer_made_fresh(self):
        talk = [{"from": "trader", "text": "x" * 8000} for _ in range(40)]
        reviews_store.create(
            self.dir, dict(MINE, dialog=talk)
        )  # large: it goes compressed
        fresh = json.dumps({"trades": reviews_store.load(self.dir)}).encode()
        for _ in range(3):
            body, packed = server.reviews_api.reviews_trades_answer()
            self.assertEqual(body, fresh)
            self.assertEqual(gzip.decompress(packed), fresh)
        self.assertIn("trades", server.reviews_api._list_answer)
        req = urllib.request.Request(
            self.api.base + "/api/reviews/trades", headers={"Accept-Encoding": "gzip"}
        )
        with urllib.request.urlopen(req, timeout=10) as res:
            self.assertEqual(res.headers["Content-Encoding"], "gzip")
            self.assertEqual(res.headers["Cache-Control"], "no-store")
            self.assertEqual(gzip.decompress(res.read()), fresh)
        with urllib.request.urlopen(
            self.api.base + "/api/reviews/trades", timeout=10
        ) as res:
            self.assertIsNone(res.headers["Content-Encoding"])
            self.assertEqual(res.read(), fresh)

    def test_a_rules_setup_that_waits_for_its_result_is_tried_again_on_every_call(self):
        with open(
            os.path.join(self.dir, "review-sample.json"), "w", encoding="utf-8"
        ) as f:
            json.dump({"madeAt": "x", "setups": [SETUP]}, f)
        calls = []

        def no_candles(coin, p, market=False):
            calls.append(coin)
            raise RuntimeError("no candles yet")

        with (
            mock.patch.object(server.market_candles, "has_history", lambda: True),
            mock.patch.object(server.reviews_api, "play_position", no_candles),
        ):
            for _ in range(3):
                [t] = self.listed()
                self.assertNotIn("result", t)
        self.assertEqual(calls, ["SOL", "SOL", "SOL"])
        self.assertNotIn("trades", server.reviews_api._list_answer)


SETUP = {
    "id": "sweep|SOL|15m|1000",
    "set": "sweep",
    "setTitle": "Sweep then CHoCH",
    "coin": "SOL",
    "kz": "London",
    "trigTf": "15m",
    "t": 1000,
    "side": -1,
    "entry": 100.0,
    "stop": 101.0,
    "target": 97.0,
    "targetName": "PDL",
    "plannedR": 3.0,
    "outcome": {"R": -1.0, "exit": "stop", "mins": 30},
}


if __name__ == "__main__":
    unittest.main()
