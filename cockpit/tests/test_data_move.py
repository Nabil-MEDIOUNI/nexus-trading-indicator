"""The data folder's names of before brought to today's, once, at the server's start: data/lab becomes data/reviews and
findings.json becomes backtest-trades.json. A move never deletes and never writes over a file, the trader's trades read
the same after it, and a move that fails leaves everything where it was. Run with: npm run test:server"""

import json
import os
import shutil
import tempfile
import unittest
from unittest import mock

import test_server  # noqa: F401 - the shared server setup first, never the real cockpit/data

import reviews_store
import backtest_store
import reviews_files
import server

TRADE = {
    "id": "mine|1791099300000|1",
    "source": "mine",
    "name": "Sweep",
    "coin": "SOL",
    "tf": "15m",
    "side": 1,
    "entryTime": 1791099300000,
    "entry": 142.5,
    "stop": 141.0,
    "target": 146.0,
    "ready": True,
    "why": "the 1H swing low was taken",
    "dialog": [{"id": "m1", "from": "trader", "text": "the 1H swing low was taken"}],
    "drawings": [{"id": "d1", "type": "hline", "p": 141.0}],
    "createdAt": 1791099300000,
    "updatedAt": 1791099300000,
}
BACKTEST_TRADE = {
    "id": "found|SOL|1791099300000|-1",
    "source": "backtest",
    "status": "new",
    "setup": "Sweep, 5m entry",
    "coin": "SOL",
    "tf": "5m",
    "kz": "London",
    "side": -1,
    "orderAt": 1791099300000,
    "foundAt": 1791099300000,
    "entry": 142.5,
    "stop": 144.0,
    "target": 139.5,
}


class TheDataMove(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="nexus-move-test-")
        self.old = os.path.join(self.dir, "lab")
        self.new = os.path.join(self.dir, "reviews")
        self.said = []
        backtest_store._backtest_trades_cache.clear()
        backtest_store._backtest_trades_bad.clear()

    def tearDown(self):
        reviews_files._file_now.clear()
        backtest_store._backtest_trades_cache.clear()
        shutil.rmtree(self.dir, ignore_errors=True)

    def say(self, text, level="info"):
        self.said.append((level, text))

    def seed(self, folder, files=None):
        os.makedirs(os.path.join(folder, "eyes"))
        files = files or {
            "trades.json": [TRADE],
            "findings.json": [BACKTEST_TRADE],
            "common-ground.json": [{"id": "g1", "text": "the sweep comes first"}],
        }
        for name, rows in files.items():
            with open(os.path.join(folder, name), "w", encoding="utf-8") as f:
                json.dump(rows, f, indent=1)
        with open(os.path.join(folder, "trades-log.jsonl"), "w", encoding="utf-8") as f:
            f.write(json.dumps({"at": 1, "change": "created", "trade": TRADE}) + "\n")
        with open(os.path.join(folder, "eyes", "one.bin"), "wb") as f:
            f.write(b"\x00\x01picture")

    def whole(self, folder):
        """Every file under the folder with its bytes."""
        out = {}
        for root, _, names in os.walk(folder):
            for name in names:
                full = os.path.join(root, name)
                with open(full, "rb") as f:
                    out[os.path.relpath(full, folder).replace(os.sep, "/")] = f.read()
        return out

    def test_the_old_folder_moves_once_and_every_file_keeps_its_bytes(self):
        self.seed(self.old)
        before = self.whole(self.old)
        use = reviews_files.move_old_data(self.dir, self.say)
        self.assertEqual(use, self.new)
        self.assertFalse(os.path.exists(self.old))
        after = self.whole(self.new)
        # the backtest trades under their file's name of today, everything else under its own
        before["backtest-trades.json"] = before.pop("findings.json")
        self.assertEqual(after, before)
        # the log says both moves, as plain lines
        self.assertEqual([level for level, _ in self.said], ["info", "info"])
        self.assertIn("the reviews folder moved once", self.said[0][1])
        self.assertIn("the backtest trades moved once", self.said[1][1])
        # the next start finds nothing to move and says nothing
        self.said.clear()
        self.assertEqual(reviews_files.move_old_data(self.dir, self.say), self.new)
        self.assertEqual(self.said, [])
        self.assertEqual(self.whole(self.new), before)

    def test_the_trades_read_the_same_after_the_move(self):
        self.seed(self.old)
        mine = reviews_store.load(self.old)
        backtest_store._backtest_trades_cache.clear()
        use = reviews_files.move_old_data(self.dir, self.say)
        self.assertEqual(reviews_store.load(use), mine)
        t = reviews_store.get(use, TRADE["id"])
        self.assertEqual(
            (t["why"], t["dialog"], t["drawings"], t["entry"], t["stop"], t["target"]),
            (
                TRADE["why"],
                TRADE["dialog"],
                TRADE["drawings"],
                TRADE["entry"],
                TRADE["stop"],
                TRADE["target"],
            ),
        )
        self.assertEqual(backtest_store.backtest_trades(use), [BACKTEST_TRADE])
        with open(os.path.join(use, "common-ground.json"), encoding="utf-8") as f:
            self.assertEqual(
                json.load(f)[0]["text"], "the sweep comes first"
            )  # every file moves

    def test_a_new_folder_that_exists_is_never_written_over(self):
        self.seed(self.old)
        self.seed(self.new, {"trades.json": [], "backtest-trades.json": []})
        old, new = self.whole(self.old), self.whole(self.new)
        self.assertEqual(reviews_files.move_old_data(self.dir, self.say), self.new)
        self.assertEqual(self.whole(self.old), old)
        self.assertEqual(self.whole(self.new), new)
        self.assertEqual([level for level, _ in self.said], ["warning"])
        self.assertIn("nothing was moved", self.said[0][1])

    def test_a_backtest_file_that_exists_is_never_written_over(self):
        self.seed(
            self.new, {"findings.json": [BACKTEST_TRADE], "backtest-trades.json": []}
        )
        new = self.whole(self.new)
        self.assertEqual(reviews_files.move_old_data(self.dir, self.say), self.new)
        self.assertEqual(self.whole(self.new), new)
        self.assertEqual([level for level, _ in self.said], ["warning"])
        self.assertEqual(backtest_store.backtest_trades(self.new), [])

    def test_a_clean_folder_stays_clean(self):
        self.assertEqual(reviews_files.move_old_data(self.dir, self.say), self.new)
        self.assertEqual(os.listdir(self.dir), [])
        self.assertEqual(self.said, [])

    def test_a_folder_that_cannot_be_moved_is_read_where_it_is(self):
        self.seed(self.old)
        old = self.whole(self.old)
        with (
            mock.patch.object(
                reviews_files.os, "rename", side_effect=PermissionError("held")
            ),
            mock.patch.object(reviews_files.time, "sleep"),
        ):
            use = reviews_files.move_old_data(self.dir, self.say)
        self.assertEqual(use, self.old)
        self.assertFalse(os.path.exists(self.new))
        self.assertEqual(self.whole(self.old), old)
        self.assertEqual([level for level, _ in self.said], ["warning", "warning"])
        # the store reads the trades and the backtest trades under their names of before for this run
        self.assertEqual(reviews_store.load(use)[0]["id"], TRADE["id"])
        self.assertEqual(backtest_store.backtest_trades(use), [BACKTEST_TRADE])
        # the next start moves both
        self.said.clear()
        self.assertEqual(reviews_files.move_old_data(self.dir, self.say), self.new)
        self.assertEqual(backtest_store.backtest_trades(self.new), [BACKTEST_TRADE])
        self.assertIn("backtest-trades.json", os.listdir(self.new))

    def test_a_move_another_start_made_a_moment_before_reads_the_moved_folder(self):
        self.seed(self.old)
        real = os.rename

        def moved_by_the_other_start(a, b):
            real(a, b)  # the other start wins the race, this one sees the folder gone
            raise FileNotFoundError(a)

        with (
            mock.patch.object(reviews_files.os, "rename", moved_by_the_other_start),
            mock.patch.object(reviews_files.time, "sleep"),
        ):
            use = reviews_files.move_old_data(self.dir, self.say)
        self.assertEqual(use, self.new)
        self.assertFalse(os.path.exists(self.old))
        self.assertEqual(reviews_store.load(use)[0]["id"], TRADE["id"])

    def test_a_fresh_start_backs_up_the_backtest_file_under_the_name_it_has(self):
        self.seed(self.new, {"findings.json": [BACKTEST_TRADE], "trades.json": []})
        reviews_files._file_now["backtest-trades.json"] = "findings.json"
        backup = os.path.join(self.dir, "backup")
        backtest_store.start_fresh(self.new, backup)
        with open(os.path.join(backup, "backtest-trades.json"), encoding="utf-8") as f:
            self.assertEqual(json.load(f), [BACKTEST_TRADE])


class TheServerMovesItAtItsStart(unittest.TestCase):
    def test_a_start_that_cannot_take_its_port_moves_nothing(self):
        import socket

        tmp = tempfile.mkdtemp(prefix="nexus-move-test-")
        was = server.shared.JOURNAL_DIR
        held = socket.socket()
        try:
            os.makedirs(os.path.join(tmp, "lab"))
            server.shared.JOURNAL_DIR = tmp
            held.bind(("127.0.0.1", 0))
            held.listen(1)
            port = held.getsockname()[1]
            with (
                mock.patch.object(server.console_log, "setup", return_value=None),
                mock.patch.object(server.console_log, "flush"),
                mock.patch.object(server, "supervise_enabled", return_value=False),
                self.assertLogs("nexus", level="ERROR"),
            ):
                self.assertEqual(server.main([str(port)]), 1)
            self.assertTrue(os.path.isdir(os.path.join(tmp, "lab")))
            self.assertFalse(os.path.exists(os.path.join(tmp, "reviews")))
        finally:
            held.close()
            server.shared.JOURNAL_DIR = was
            shutil.rmtree(tmp, ignore_errors=True)

    def test_the_server_reads_the_folder_the_move_gives_and_says_it_in_its_log(self):
        tmp = tempfile.mkdtemp(prefix="nexus-move-test-")
        was = (
            server.shared.JOURNAL_DIR,
            server.shared.REVIEWS_DIR,
            server.shared.EYES_DIR,
        )
        try:
            os.makedirs(os.path.join(tmp, "lab"))
            with open(
                os.path.join(tmp, "lab", "trades.json"), "w", encoding="utf-8"
            ) as f:
                json.dump([TRADE], f)
            server.shared.JOURNAL_DIR = tmp
            server.shared.REVIEWS_DIR = os.path.join(tmp, "reviews")
            server.shared.EYES_DIR = os.path.join(tmp, "reviews", "eyes")
            with self.assertLogs("nexus", level="INFO") as logs:
                server.move_old_data()
            self.assertTrue(any("moved once" in line for line in logs.output))
            self.assertEqual(server.shared.REVIEWS_DIR, os.path.join(tmp, "reviews"))
            self.assertEqual(
                [t["id"] for t in reviews_store.load(server.shared.REVIEWS_DIR)],
                [TRADE["id"]],
            )
            # a folder that cannot be moved: the server reads it where it is
            os.rename(os.path.join(tmp, "reviews"), os.path.join(tmp, "lab"))
            with (
                mock.patch.object(
                    reviews_files.os, "rename", side_effect=PermissionError("held")
                ),
                mock.patch.object(reviews_files.time, "sleep"),
                self.assertLogs("nexus", level="WARNING"),
            ):
                server.move_old_data()
            self.assertEqual(server.shared.REVIEWS_DIR, os.path.join(tmp, "lab"))
            self.assertEqual(server.shared.EYES_DIR, os.path.join(tmp, "lab", "eyes"))
        finally:
            (
                server.shared.JOURNAL_DIR,
                server.shared.REVIEWS_DIR,
                server.shared.EYES_DIR,
            ) = was
            reviews_files._file_now.clear()
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
