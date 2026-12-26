"""What a faster path must still give (stage 3, speed): a store's file is the one json.dump wrote before, and an answer
that is kept is never the old one after a write. Each cache has its test here: write, then read gives the new value.
Run with: npm run test:server"""

import gzip
import io
import json
import os
import shutil
import tempfile
import time
import unittest
import urllib.request
from unittest import mock

import test_server as base  # the shared server setup first, never the real cockpit/data

import accounts_api
import backtest_store
import history_state
import live_choices
import live_shown
import reviews_store
import server
import settings_store
import shared
import test_live_choices as LC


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


class TheBacktestTradesAreNeverTheOldOnes(unittest.TestCase):
    """backtest_store keeps backtest-trades.json parsed until the file changes. Windows can give two quick writes the same
    time (its file clock ticks every 15.6 ms unless a program asks for a finer one): the file's id still changes."""

    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.dir, True)
        backtest_store._backtest_trades_cache.clear()

    def test_a_file_another_program_wrote_is_read_at_once(self):
        path = os.path.join(self.dir, "backtest-trades.json")
        for coin in (
            "AAA",
            "BBB",
            "CCC",
            "DDD",
            "EEE",
            "FFF",
        ):  # the same size each time
            with open(path + ".other", "w", encoding="utf-8") as f:
                json.dump([{"id": "bt|1", "coin": coin}], f, indent=1)
            os.replace(path + ".other", path)
            self.assertEqual(backtest_store.backtest_trades(self.dir)[0]["coin"], coin)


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


class TheBookIsNeverTheOldOne(LC.Base):
    """accounts_api keeps the present book until the rows, his choices, the shown trades or his settings change, or the
    minute turns: write, then read gives the new value."""

    def setUp(self):
        super().setUp()
        settings_store.set_settings({"account": {"count": 2}})
        self.addCleanup(settings_store.set_settings, {"account": {"count": 1}})
        accounts_api._book_kept.clear()
        self.now = LC.T0 + 30 * LC.H
        tick = mock.patch.object(accounts_api.clock, "now_ms", lambda: self.now)
        tick.start()
        self.addCleanup(tick.stop)
        self.played = 0
        real = accounts_api.live_guard.play_confirmed

        def counted(*a, **k):
            self.played += 1
            return real(*a, **k)

        guard = mock.patch.object(accounts_api.live_guard, "play_confirmed", counted)
        guard.start()
        self.addCleanup(guard.stop)

    def book(self):
        return accounts_api.book_of(backtest_store.backtest_trades(shared.REVIEWS_DIR))

    def test_each_file_and_the_minute_give_a_new_book_and_a_read_between_keeps_it(self):
        self.put([LC.live(1), LC.live(2)])
        a = "live|BTC|k1|1|1"
        self.book()  # the first reading writes the shown trades: their file changes once
        n = self.played
        first = self.book()
        self.assertEqual(self.played, n)  # kept: nothing changed
        self.assertEqual(first, self.book())
        self.assertEqual(first["marks"][a]["accountId"], "1.1")
        # a caller that changes its copy never reaches the next caller
        first["marks"][a]["book"] = "changed in memory only"
        self.assertEqual(self.book()["marks"][a]["book"], "next")
        # his choice
        live_choices.choose(
            {"id": a, "choice": "take", "reason": "Other", "account": "1.1"}
        )
        self.assertTrue(self.book()["marks"][a].get("confirmed"))
        # his settings
        settings_store.set_settings({"account": {"count": 3}})
        self.assertEqual(self.book()["state"]["slots"], 3)
        # the rows
        self.put([LC.played(1, 1.5), LC.live(2)])
        lanes = self.book()["state"]["lanes"]
        self.assertEqual(lanes[0]["equityPct"], 1.5)
        # the shown trades
        n = self.played
        live_shown.add(["live|BTC|k1|99|1"], self.now)
        self.book()
        self.assertEqual(self.played, n + 1)
        # the minute
        self.now += 60000
        self.book()
        self.assertEqual(self.played, n + 2)
        self.book()
        self.assertEqual(self.played, n + 2)
        # a reading of another minute or other ids is never kept
        accounts_api.book_of(
            backtest_store.backtest_trades(shared.REVIEWS_DIR), now_ms=self.now
        )
        self.assertEqual(self.played, n + 3)


class TheStatusIsGivenAtOnce(unittest.TestCase):
    """26 December 2026: once a minute the page stood grey for two seconds, while the whole history was read again."""

    def ask(self, now_key, facts=None):
        M, slow = server.market_candles, lambda *a, **k: time.sleep(0.8) or {}
        kept = {"answer": {"state": "current"}, "at": time.time() - 70}
        with (
            mock.patch.dict(M._status, {**kept, "key": ((1, 1), (1, 1), None)}),
            mock.patch.object(M, "_status_key", lambda: now_key),
            mock.patch.object(M, "has_history", lambda: False),
            mock.patch.object(history_state, "read_facts", slow),
            mock.patch.object(history_state, "answer", lambda *a: {"state": "new"}),
        ):
            t = time.monotonic()
            got = M.history_status()["state"]
            took = time.monotonic() - t
            time.sleep(1.1)
            return got, took < 0.4, M._status["answer"]["state"]

    def test_a_history_that_only_grew_is_read_beside(self):
        self.assertEqual(self.ask(((2, 2), (3, 3), None)), ("current", True, "new"))

    def test_a_load_that_began_and_a_history_that_went_are_waited_for(self):
        self.assertEqual(self.ask(((2, 2), (3, 3), (5, 5), True))[:2], ("new", False))
        self.assertEqual(self.ask((None, None, None))[:2], ("new", False))


if __name__ == "__main__":
    unittest.main()
