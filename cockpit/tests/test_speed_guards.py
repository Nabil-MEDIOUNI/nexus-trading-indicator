"""What a faster path must still give (stage 3, speed): a store's file is the one json.dump wrote before, and an answer
that is kept is never the old one after a write. Run with: npm run test:server"""

import io
import json
import os
import shutil
import tempfile
import unittest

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


if __name__ == "__main__":
    unittest.main()
