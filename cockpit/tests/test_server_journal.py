"""Journal edge cases of server.py: races, corrupt files, results set by hand, bad input.
Run with: npm run test:server"""

import json
import os
import threading
import time
import unittest

import test_server as base  # the shared server setup; only its module is imported so its tests are not run twice

server = base.server


def entries(api):
    return api.call("GET", "/api/journal")[1]["entries"]


class JournalGuards(base.ServerCase):
    def test_two_writers_racing_on_one_id_leave_one_entry(self):
        errors = []

        def write():
            try:
                self.open_trade("race-1", source="manual")
            except Exception as err:  # noqa: BLE001
                errors.append(err)

        threads = [threading.Thread(target=write) for _ in range(12)]
        [t.start() for t in threads]
        [t.join() for t in threads]
        self.assertEqual(errors, [])
        self.assertEqual([e["id"] for e in entries(self.api)], ["race-1"])

    # ---- settling and results set by hand
    def test_settling_closes_an_open_entry_and_keeps_where_the_candle_was(self):
        self.open_trade("s-1", source="manual")
        body = {
            "id": "s-1",
            "status": "closed",
            "autoSettled": True,
            "outcome": "loss",
            "rMultiple": -1.1,
            "resolvedTime": 1789807200000,
            "exitPrice": 0.9,
        }
        status, res = self.api.call("POST", "/api/journal", body)
        self.assertEqual(status, 200)
        e = entries(self.api)[0]
        self.assertEqual(
            (e["status"], e["outcome"], e["resolvedTime"], e["exitPrice"]),
            ("closed", "loss", 1789807200000, 0.9),
        )
        self.assertTrue(e["autoSettled"])
        self.assertFalse(e.get("manualOverride"))

    def test_settling_never_overwrites_a_result_set_by_hand(self):
        self.open_trade("h-1", source="manual")
        self.api.call(
            "POST",
            "/api/journal",
            {"id": "h-1", "status": "closed", "outcome": "win", "rMultiple": 1.4},
        )
        e = entries(self.api)[0]
        self.assertTrue(e["manualOverride"])
        self.api.call(
            "POST",
            "/api/journal",
            {
                "id": "h-1",
                "status": "closed",
                "autoSettled": True,
                "outcome": "loss",
                "rMultiple": -1.1,
            },
        )
        e = entries(self.api)[0]
        self.assertEqual((e["outcome"], e["rMultiple"]), ("win", 1.4))

    def test_settling_never_changes_a_closed_entry_or_a_missing_one(self):
        self.open_trade("c-1", source="manual")
        self.api.call(
            "POST",
            "/api/journal",
            {
                "id": "c-1",
                "status": "closed",
                "autoSettled": True,
                "outcome": "win",
                "rMultiple": 1.4,
            },
        )
        self.api.call(
            "POST",
            "/api/journal",
            {
                "id": "c-1",
                "status": "closed",
                "autoSettled": True,
                "outcome": "loss",
                "rMultiple": -1.1,
            },
        )
        self.assertEqual(entries(self.api)[0]["outcome"], "win")
        status, _ = self.api.call(
            "POST",
            "/api/journal",
            {"id": "nope", "status": "closed", "autoSettled": True, "outcome": "loss"},
        )
        self.assertEqual(status, 404)
        self.assertEqual(len(entries(self.api)), 1)

    def test_editing_the_result_by_hand_sets_the_override_and_reopening_clears_it(self):
        self.open_trade("e-1", source="manual")
        self.api.call(
            "POST",
            "/api/journal",
            {
                "id": "e-1",
                "edit": True,
                "fields": {"status": "closed", "outcome": "win", "rMultiple": 1.2},
            },
        )
        self.assertTrue(entries(self.api)[0]["manualOverride"])
        self.api.call(
            "POST",
            "/api/journal",
            {"id": "e-1", "edit": True, "fields": {"status": "open"}},
        )
        e = entries(self.api)[0]
        self.assertEqual(e["status"], "open")
        self.assertFalse(e.get("manualOverride"))

    def test_editing_only_a_note_keeps_settling_switched_on(self):
        self.open_trade("n-1", source="manual")
        self.api.call(
            "POST",
            "/api/journal",
            {"id": "n-1", "edit": True, "fields": {"entryNote": "checked the 1H"}},
        )
        self.assertFalse(entries(self.api)[0].get("manualOverride"))
        self.api.call(
            "POST",
            "/api/journal",
            {
                "id": "n-1",
                "status": "closed",
                "autoSettled": True,
                "outcome": "win",
                "rMultiple": 1.4,
            },
        )
        self.assertEqual(entries(self.api)[0]["status"], "closed")

    # ---- files
    def _corrupt(self, path, text="{ not json"):
        with open(path, "w", encoding="utf-8") as f:
            f.write(text)

    def test_a_corrupt_journal_is_restored_from_the_backup_and_the_broken_file_is_kept(
        self,
    ):
        self.open_trade("k-1", source="manual")
        self.open_trade(
            "k-2", source="manual"
        )  # the second save makes the backup hold k-1
        self._corrupt(server.shared.JOURNAL_FILE)
        status, body = self.api.call("GET", "/api/journal")
        self.assertEqual(status, 200)
        self.assertEqual([e["id"] for e in body["entries"]], ["k-1"])
        kept = [
            n
            for n in os.listdir(server.shared.JOURNAL_DIR)
            if n.startswith("journal.corrupt-")
        ]
        self.assertEqual(len(kept), 1)
        self.open_trade("k-3", source="manual")  # and saving works again
        self.assertEqual(sorted(e["id"] for e in entries(self.api)), ["k-1", "k-3"])

    def test_an_empty_journal_file_with_a_backup_is_restored(self):
        self.open_trade("z-1", source="manual")
        self.open_trade("z-2", source="manual")
        self._corrupt(server.shared.JOURNAL_FILE, "")
        self.assertEqual([e["id"] for e in entries(self.api)], ["z-1"])

    def test_both_files_unreadable_starts_empty_and_keeps_both_broken_files(self):
        self.open_trade("y-1", source="manual")
        self.open_trade("y-2", source="manual")
        self._corrupt(server.shared.JOURNAL_FILE)
        self._corrupt(server.shared.JOURNAL_FILE + ".bak")
        status, body = self.api.call("GET", "/api/journal")
        self.assertEqual((status, body["entries"]), (200, []))
        kept = [
            n
            for n in os.listdir(server.shared.JOURNAL_DIR)
            if n.startswith("journal.corrupt-")
            or n.startswith("journal.json.bak.corrupt-")
        ]
        self.assertGreaterEqual(len(kept), 2)
        self.assertEqual(self.open_trade("y-3", source="manual")[0], 200)

    def test_a_journal_that_is_not_a_list_is_treated_as_corrupt(self):
        self.open_trade("l-1", source="manual")
        self.open_trade("l-2", source="manual")
        self._corrupt(server.shared.JOURNAL_FILE, json.dumps({"entries": []}))
        self.assertEqual([e["id"] for e in entries(self.api)], ["l-1"])

    # ---- bad input
    def test_a_time_far_in_the_future_is_refused(self):
        status, body = self.open_trade(
            "f-1", source="manual", time=int((time.time() + 86400) * 1000)
        )
        self.assertEqual(status, 400)
        self.assertIn("future", json.dumps(body))
        self.assertEqual(entries(self.api), [])

    def test_prices_must_be_real_and_on_the_right_sides(self):
        for over in (
            {"entry": 0},
            {"stop": -1},
            {"target": None},
            {"dir": 1, "stop": 1.2},  # a long with the stop above the entry
            {"dir": -1},  # a short with the stop below the entry
            {"stop": 1.0},  # entry equals the stop
        ):
            status, _ = self.open_trade("p-1", source="manual", **over)
            self.assertEqual(status, 400, over)
        self.assertEqual(entries(self.api), [])

    def test_nan_and_text_prices_are_refused(self):
        raw = json.dumps(
            {
                "id": "n-2",
                "status": "open",
                "source": "manual",
                "coin": "ALGO",
                "dir": 1,
                "entry": "abc",
                "stop": 0.9,
                "target": 1.2,
                "time": 1789806600000,
            }
        )
        import urllib.request

        req = urllib.request.Request(
            self.api.base + "/api/journal",
            data=raw.encode(),
            method="POST",
            headers={"Content-Type": "application/json"},
        )
        with self.assertRaises(Exception) as ctx:
            urllib.request.urlopen(req, timeout=5)
        if hasattr(ctx.exception, "close"):
            ctx.exception.close()  # its connection closed (no ResourceWarning)
        self.assertEqual(entries(self.api), [])

    def test_a_coin_that_is_not_on_the_watchlist_is_kept(self):
        self.assertEqual(self.open_trade("x-1", source="manual", coin="PEPE")[0], 200)
        self.assertEqual(entries(self.api)[0]["coin"], "PEPE")

    def test_a_weird_coin_name_is_refused(self):
        self.assertEqual(self.open_trade("x-2", source="manual", coin="../etc")[0], 400)

    # ---- size
    def test_a_journal_of_two_thousand_entries_saves_and_loads_fast(self):
        big = []
        for i in range(2000):
            big.append(
                {
                    "id": f"big-{i}",
                    "coin": "ALGO",
                    "status": "closed",
                    "outcome": "win",
                    "source": "manual",
                    "time": 1789806600000 + i * 300000,
                    "entry": 1,
                    "stop": 0.9,
                    "target": 1.15,
                    "dir": 1,
                    "snapshot": {"style": "x", "confluences": ["a", "b", "c"]},
                }
            )
        server.journal_api.save_journal(big)
        t0 = time.time()
        self.open_trade("big-new", source="manual")
        save_s = time.time() - t0
        t0 = time.time()
        n = len(entries(self.api))
        load_s = time.time() - t0
        self.assertEqual(n, 2001)
        self.assertLess(save_s, 1.5)
        self.assertLess(load_s, 1.5)


if __name__ == "__main__":
    unittest.main()


class YourData(base.ServerCase):
    """everything personal exported as one file, deleted for good on a typed word; the market data stays."""

    def test_export_holds_everything_personal_and_delete_needs_the_word(self):
        import json as j

        self.open_trade("mine-1", source="manual")
        os.makedirs(server.shared.REVIEWS_DIR, exist_ok=True)
        with open(
            os.path.join(server.shared.REVIEWS_DIR, "trades.json"),
            "w",
            encoding="utf-8",
        ) as f:
            j.dump([{"id": "r1", "source": "mine"}], f)
        with open(
            os.path.join(server.shared.REVIEWS_DIR, "common-ground.json"),
            "w",
            encoding="utf-8",
        ) as f:
            j.dump([{"id": "g1", "text": "a step"}], f)
        os.makedirs(server.shared.SCREENSHOT_DIR, exist_ok=True)
        with open(os.path.join(server.shared.SCREENSHOT_DIR, "a.png"), "wb") as f:
            f.write(b"x")
        os.makedirs(os.path.join(server.shared.JOURNAL_DIR, "backups"), exist_ok=True)
        market = os.path.join(
            server.shared.JOURNAL_DIR, "candles-market.sqlite"
        )  # stands for the market data, which stays
        with open(market, "wb") as f:
            f.write(b"x")
        status, body = self.api.call("GET", "/api/data/export")
        self.assertEqual(status, 200)
        self.assertEqual([e["id"] for e in body["journal"]], ["mine-1"])
        self.assertEqual(body["review"]["trades"], [{"id": "r1", "source": "mine"}])
        self.assertEqual(
            body["review"]["common-ground"], [{"id": "g1", "text": "a step"}]
        )
        # no word, the wrong word: nothing goes
        self.assertEqual(self.api.call("POST", "/api/data/delete", {})[0], 400)
        self.assertEqual(
            self.api.call("POST", "/api/data/delete", {"confirm": "delete"})[0], 400
        )
        self.assertTrue(os.path.exists(server.shared.JOURNAL_FILE))
        status, body = self.api.call("POST", "/api/data/delete", {"confirm": "DELETE"})
        self.assertEqual(status, 200, body)
        for path in (
            server.shared.JOURNAL_FILE,
            server.shared.SCREENSHOT_DIR,
            os.path.join(server.shared.JOURNAL_DIR, "backups"),
            os.path.join(server.shared.REVIEWS_DIR, "trades.json"),
            os.path.join(server.shared.REVIEWS_DIR, "common-ground.json"),
        ):
            self.assertFalse(os.path.exists(path), path)
        self.assertTrue(os.path.exists(market))  # public market data stays
        self.assertEqual(entries(self.api), [])
        os.remove(market)
