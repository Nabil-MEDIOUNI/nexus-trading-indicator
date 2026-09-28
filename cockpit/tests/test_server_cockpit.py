"""The journal fields the Cockpit adds (exit kind, after-exit verdict, entry context, blocked trades) and the candle endpoint.
Run with: npm run test:server"""

import os
import shutil
import tempfile
import unittest

import test_server as base  # the shared server setup; only its module is imported so its tests are not run twice

server = base.server
MS5 = 300000


def entry_of(api, eid):
    return next(
        e for e in api.call("GET", "/api/journal")[1]["entries"] if e["id"] == eid
    )


class ExitKindAndAnnotations(base.ServerCase):
    def settle(self, eid, kind="stop", **extra):
        body = {
            "id": eid,
            "status": "closed",
            "autoSettled": True,
            "outcome": "loss" if kind == "stop" else "win",
            "rMultiple": -1.1 if kind == "stop" else 1.4,
            "exitKind": kind,
            "exitPrice": 0.9 if kind == "stop" else 1.15,
            "resolvedTime": 1789806900000,
        }
        body.update(extra)
        return self.api.call("POST", "/api/journal", body)

    def test_a_settle_with_its_exit_kind_is_saved(self):
        self.open_trade("k-1", source="auto")
        status, body = self.settle("k-1", "target")
        self.assertEqual(status, 200)
        self.assertEqual(body["entry"]["exitKind"], "target")

    def test_an_unknown_exit_kind_is_refused(self):
        self.open_trade("k-2", source="auto")
        status, body = self.settle("k-2", "dayend")
        self.assertEqual(status, 400)
        self.assertIn("exitKind", body["error"])

    def test_the_after_exit_verdict_is_added_to_a_closed_trade_only(self):
        self.open_trade("k-3", source="auto")
        verdict = {
            "verdict": "stop-too-tight",
            "verdictAt": 1789810000000,
            "endAt": 1789810300000,
            "text": "Stop too tight",
        }
        status, _ = self.api.call(
            "POST", "/api/journal/annotate", {"id": "k-3", "afterExit": verdict}
        )
        self.assertEqual(status, 409)
        self.settle("k-3")
        status, body = self.api.call(
            "POST", "/api/journal/annotate", {"id": "k-3", "afterExit": verdict}
        )
        self.assertEqual(status, 200)
        e = entry_of(self.api, "k-3")
        self.assertEqual(e["afterExit"]["verdict"], "stop-too-tight")
        self.assertEqual(e["outcome"], "loss")  # the result is untouched
        self.assertEqual(e["exitKind"], "stop")

    def test_annotate_sets_and_clears_the_blocked_mark_and_the_context(self):
        self.open_trade("k-4", source="auto")
        self.api.call(
            "POST",
            "/api/journal/annotate",
            {"id": "k-4", "blockedBy": "k-0", "context": {"atr5m": 0.01}},
        )
        e = entry_of(self.api, "k-4")
        self.assertEqual((e["blockedBy"], e["context"]["atr5m"]), ("k-0", 0.01))
        self.api.call("POST", "/api/journal/annotate", {"id": "k-4", "blockedBy": None})
        self.assertNotIn("blockedBy", entry_of(self.api, "k-4"))

    def test_annotate_refuses_bad_input(self):
        self.open_trade("k-5", source="auto")
        for body in (
            {"id": "k-5"},
            {"id": "nope", "blockedBy": "x"},
            {"id": "k-5", "afterExit": "text"},
            {"id": "k-5", "blockedBy": ""},
        ):
            status, _ = self.api.call("POST", "/api/journal/annotate", body)
            self.assertIn(status, (400, 404), body)

    def test_reopening_a_trade_drops_its_after_exit_verdict(self):
        self.open_trade("k-6", source="manual")
        self.settle("k-6")
        self.api.call(
            "POST",
            "/api/journal/annotate",
            {"id": "k-6", "afterExit": {"verdict": "stop-was-right"}},
        )
        self.api.call(
            "POST",
            "/api/journal",
            {"edit": True, "id": "k-6", "fields": {"status": "open"}},
        )
        self.assertNotIn("afterExit", entry_of(self.api, "k-6"))

    def test_the_exit_context_is_added_to_a_closed_trade_and_dropped_on_reopen(self):
        self.open_trade("k-9", source="auto")
        xc = {"at": 1789806900000, "changed": [{"tf": "m15", "field": "internal"}]}
        status, _ = self.api.call(
            "POST", "/api/journal/annotate", {"id": "k-9", "exitContext": xc}
        )
        self.assertEqual(status, 409)  # an open trade has no exit yet
        self.settle("k-9")
        status, _ = self.api.call(
            "POST",
            "/api/journal/annotate",
            {
                "id": "k-9",
                "afterExit": {"verdict": "stop-was-right"},
                "exitContext": xc,
            },
        )
        self.assertEqual(status, 200)
        self.assertEqual(
            entry_of(self.api, "k-9")["exitContext"]["changed"][0]["tf"], "m15"
        )
        self.api.call(
            "POST",
            "/api/journal",
            {"edit": True, "id": "k-9", "fields": {"status": "open"}},
        )
        self.assertNotIn("exitContext", entry_of(self.api, "k-9"))

    def test_saving_the_edit_form_unchanged_keeps_the_automatic_exit(self):
        self.open_trade("k-10", source="manual")
        self.settle("k-10", "target")
        e = entry_of(self.api, "k-10")
        same = {
            k: e[k]
            for k in (
                "entry",
                "stop",
                "target",
                "time",
                "dir",
                "outcome",
                "status",
                "rMultiple",
            )
        }
        self.api.call(
            "POST",
            "/api/journal",
            {"edit": True, "id": "k-10", "fields": dict(same, exitNote="a note")},
        )
        after = entry_of(self.api, "k-10")
        self.assertEqual(
            (after["exitKind"], after["resolvedTime"]), ("target", 1789806900000)
        )
        self.assertNotIn("manualOverride", after)
        self.assertEqual(after["exitNote"], "a note")

    def test_editing_the_result_by_hand_drops_the_settled_exit_kind(self):
        self.open_trade("k-8", source="auto")
        self.settle("k-8", "target")
        self.api.call(
            "POST",
            "/api/journal",
            {"edit": True, "id": "k-8", "fields": {"outcome": "loss"}},
        )
        e = entry_of(self.api, "k-8")
        self.assertNotIn("exitKind", e)
        self.assertTrue(e["manualOverride"])

    def test_the_context_is_saved_with_a_new_trade(self):
        status, body = self.open_trade(
            "k-7", source="auto", context={"swings": {"m15": {"low": 0.95}}}
        )
        self.assertEqual(status, 200)
        self.assertEqual(body["entry"]["context"]["swings"]["m15"]["low"], 0.95)


class CandleEndpoint(base.ServerCase):
    def setUp(self):
        super().setUp()
        self.calls = []
        base_t = 1789800000  # seconds, a 5m boundary

        def fake(pair, interval, since):
            self.calls.append((pair, interval, since))
            return [
                [base_t + i * 300, "1", "1.2", "0.9", "1.1", "1.1", "5", 3]
                for i in range(10)
            ]

        self.db = tempfile.mkdtemp(prefix="nexus-candles-")
        self.old = server._candles["store"]
        server._candles["store"] = server.candle_store.CandleStore(
            os.path.join(self.db, "c.sqlite"),
            fetch=fake,
            clock=lambda: base_t + 3000,
            min_gap=0,
        )
        self.t0 = base_t * 1000

    def tearDown(self):
        server._candles["store"].close()
        server._candles["store"] = self.old

    def test_a_range_is_answered_from_the_store_and_asked_from_kraken_once(self):
        q = f"/api/candles?coin=ALGO&tf=5m&from={self.t0}&to={self.t0 + 4 * MS5}&forming=0"
        status, body = self.api.call("GET", q)
        self.assertEqual(status, 200)
        self.assertEqual(
            [c[0] for c in body["candles"]], [self.t0 + i * MS5 for i in range(5)]
        )
        self.api.call("GET", q)
        self.assertEqual(len(self.calls), 1)  # the second answer came from the store

    def test_bad_requests_are_refused(self):
        for q in (
            "coin=NOPE&tf=5m&from=1&to=2",
            "coin=ALGO&tf=2h&from=1&to=2",
            "coin=ALGO&tf=5m&from=x&to=2",
            f"coin=ALGO&tf=5m&from={self.t0}&to={self.t0 - 1}",
            f"coin=ALGO&tf=5m&from=0&to={self.t0}",
        ):
            status, _ = self.api.call("GET", "/api/candles?" + q)
            self.assertEqual(status, 400, q)


class HistoryFallback(unittest.TestCase):
    """A range Kraken no longer has is filled from the history source (Binance in the server), marked approx."""

    def test_old_candles_come_from_history_and_kraken_wins_where_both_exist(self):
        now_s = 1789800000 + 800 * 300
        first = 1789800000 + 80 * 300  # Kraken's window starts here

        def kraken(pair, interval, since):
            return [
                [first + i * 300, "2", "2.2", "1.9", "2.1", "2.1", "5", 3]
                for i in range(720)
            ]

        asked = []

        def history(pair, tf, start_ms, end_ms):
            asked.append((start_ms, end_ms))
            return [
                [t, 1.0, 1.2, 0.9, 1.1, 7.0] for t in range(start_ms, end_ms + 1, MS5)
            ]

        d = tempfile.mkdtemp(prefix="nexus-hist-")
        store = server.candle_store.CandleStore(
            os.path.join(d, "c.sqlite"),
            fetch=kraken,
            clock=lambda: now_s,
            min_gap=0,
            history=history,
        )
        frm = 1789800000 * 1000
        body = store.get("ALGO", "5m", frm, frm + 100 * MS5, with_forming=False)
        self.assertTrue(body["approx"])
        self.assertFalse(body["gone"])
        times = [c[0] for c in body["candles"]]
        self.assertEqual(times, [frm + i * MS5 for i in range(101)])
        self.assertEqual(body["candles"][0][4], 1.1)  # from history
        self.assertEqual(
            body["candles"][-1][4], 2.1
        )  # Kraken wins where it has the candle
        n = len(asked)
        store.get("ALGO", "5m", frm, frm + 100 * MS5, with_forming=False)
        self.assertEqual(len(asked), n)  # asked once, then served from the store
        store.close()


class Progress(base.ServerCase):
    def test_progress_and_improvements_are_served_and_missing_files_give_empty_lists(
        self,
    ):
        status, body = self.api.call("GET", "/api/progress")
        self.assertEqual(status, 200)
        self.assertIsInstance(body["progress"], list)
        self.assertIsInstance(body["improvements"], list)
        self.assertNotIn("findings", body)

    def test_the_newest_nightly_findings_and_study_are_served(self):
        base_dir = os.path.join(server.JOURNAL_DIR, "nightly")
        for day, text in (
            ("2026-09-23", "# Old"),
            ("2026-09-24", "# Findings 2026-09-24"),
        ):
            os.makedirs(os.path.join(base_dir, day), exist_ok=True)
            with open(
                os.path.join(base_dir, day, "findings.md"), "w", encoding="utf-8"
            ) as fh:
                fh.write(text)
        with open(
            os.path.join(base_dir, "2026-09-24", "improvement-study.json"),
            "w",
            encoding="utf-8",
        ) as fh:
            fh.write('{"candidates": [], "summary": {"ready": [], "promising": []}}')
        status, body = self.api.call("GET", "/api/progress")
        self.assertEqual(status, 200)
        self.assertEqual(
            body["findings"], {"date": "2026-09-24", "text": "# Findings 2026-09-24"}
        )
        self.assertEqual(body["study"]["date"], "2026-09-24")
        shutil.rmtree(base_dir)  # the other tests see no nightly run


class NightAndBacktest(base.ServerCase):
    def test_a_night_brings_its_findings_study_and_every_report(self):
        d = os.path.join(server.JOURNAL_DIR, "nightly", "2026-09-20")
        os.makedirs(d, exist_ok=True)
        for name, text in (
            ("findings.md", "# F"),
            ("review.md", "# R"),
            ("agent-prompt.md", "x"),
        ):
            with open(os.path.join(d, name), "w", encoding="utf-8") as fh:
                fh.write(text)
        status, body = self.api.call("GET", "/api/nightly?date=2026-09-20")
        self.assertEqual(status, 200)
        self.assertEqual(
            (body["findings"], body["reports"]), ("# F", {"review": "# R"})
        )
        self.assertEqual(self.api.call("GET", "/api/nightly?date=../x")[0], 400)
        shutil.rmtree(os.path.join(server.JOURNAL_DIR, "nightly"))

    def test_the_server_backtest_checks_its_input_and_can_be_off(self):
        self.assertEqual(
            self.api.call("POST", "/api/backtest", {"coins": "DOGE2", "days": 100})[0],
            400,
        )
        self.assertEqual(
            self.api.call("POST", "/api/backtest", {"coins": "all", "days": 5})[0], 400
        )
        old = os.environ.get("NEXUS_BACKTEST_SERVER")
        os.environ["NEXUS_BACKTEST_SERVER"] = "0"
        try:
            self.assertEqual(
                self.api.call("POST", "/api/backtest", {"coins": "BTC", "days": 100})[
                    0
                ],
                503,
            )
        finally:
            if old is None:
                os.environ.pop("NEXUS_BACKTEST_SERVER")
            else:
                os.environ["NEXUS_BACKTEST_SERVER"] = old

    def test_the_live_candidates_are_listed_and_the_backtest_knows_their_ids(self):
        status, body = self.api.call("GET", "/api/candidates")
        self.assertEqual(status, 200)
        ids = [c["specId"] for c in body["candidates"]]
        self.assertEqual(len(ids), 3, "one live candidate per killzone")
        self.assertEqual(
            sorted(c["session"] for c in body["candidates"]), ["London", "NYAM", "NYPM"]
        )
        for c in body["candidates"]:
            self.assertTrue(c["livePattern"].endswith("(provisional)"))
        # the backtest accepts a candidate id as a style: with the server backtest off it answers 503, not a bad request
        old = os.environ.get("NEXUS_BACKTEST_SERVER")
        os.environ["NEXUS_BACKTEST_SERVER"] = "0"
        try:
            self.assertEqual(
                self.api.call(
                    "POST",
                    "/api/backtest",
                    {"coins": "BTC", "days": 100, "styles": [ids[0]]},
                )[0],
                503,
            )
        finally:
            if old is None:
                os.environ.pop("NEXUS_BACKTEST_SERVER")
            else:
                os.environ["NEXUS_BACKTEST_SERVER"] = old


class Decisions(base.ServerCase):
    def tearDown(self):
        for name in ("approved-settings.json", "decisions.json"):
            path = os.path.join(server.JOURNAL_DIR, name)
            if os.path.exists(path):
                os.remove(path)

    def test_a_valid_idea_becomes_the_approved_settings_and_is_logged(self):
        status, body = self.api.call(
            "POST",
            "/api/decision",
            {
                "date": "2026-09-24",
                "name": "only A+",
                "set": "skipWhen=grade-A+trend4h-mixed",
                "verdict": "valid",
            },
        )
        self.assertEqual(status, 200)
        self.assertEqual(
            body["approved"]["options"]["skipWhen"], ["grade-A", "trend4h-mixed"]
        )
        self.api.call(
            "POST",
            "/api/decision",
            {
                "name": "add continuation",
                "set": "styles=killzone-sweep+continuation",
                "verdict": "valid",
            },
        )
        status, settings = self.api.call("GET", "/api/settings")
        self.assertEqual(settings["styles"], ["killzone-sweep", "continuation"])
        self.assertEqual(
            settings["options"]["skipWhen"], ["grade-A", "trend4h-mixed"]
        )  # the earlier approval stays
        _, progress = self.api.call("GET", "/api/progress")
        self.assertEqual(
            [d["name"] for d in progress["decisions"]], ["only A+", "add continuation"]
        )

    def test_not_valid_needs_a_note_and_changes_nothing(self):
        status, _ = self.api.call(
            "POST",
            "/api/decision",
            {"name": "x", "set": "entryMode=level", "verdict": "not-valid"},
        )
        self.assertEqual(status, 400)
        status, body = self.api.call(
            "POST",
            "/api/decision",
            {
                "name": "x",
                "set": "entryMode=level",
                "verdict": "not-valid",
                "note": "chasing",
            },
        )
        self.assertEqual((status, body["decision"]["applied"]), (200, False))
        self.assertEqual(self.api.call("GET", "/api/settings")[1], {})

    def test_what_cannot_be_applied_is_refused(self):
        for setting in (
            "skip entry-at-level",
            "minRR=1.2",
            "fixedRR=1.2",
            "skipWhen=not a name!",
            "styles=leg-retest-4h",
            "onlyWhen=h4-with&bad name",
        ):
            status, _ = self.api.call(
                "POST",
                "/api/decision",
                {"name": "x", "set": setting, "verdict": "valid"},
            )
            self.assertEqual(status, 400, setting)
        self.assertEqual(self.api.call("GET", "/api/settings")[1], {})


if __name__ == "__main__":
    unittest.main()
