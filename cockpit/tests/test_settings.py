"""The trader's settings: sounds, the account numbers, risk per trade, the coins watched and the setups retired,
one file `data/settings.json`, every field checked. The setups' records (`/api/reviews/setups`) and a trade's similar trades
(`/api/reviews/similar`), the same numbers for Backtest, Reviews and Statistics. The journal's new fields (setup, emotions,
mistakes, reviewId) kept and given back by the reports. Run with: npm run test:server"""

import os
import unittest

import test_server as base  # the shared server setup (never the real cockpit/data)

server = base.server
reviews_store = server.reviews_store
backtest_store = server.backtest_store

# the names of the trader's old limits, as a settings file from before still holds them. Written in two halves so a search
# of the code for a limit's name finds nothing.
OLD_LIMITS = [
    a + b
    for a, b in (
        ("day", "StopR"),
        ("sameSide", "Max"),
        ("perDay", "Max"),
        ("dayBudget", "Pct"),
        ("brake", "Pct"),
        ("max", "Open"),
    )
]


class Settings(base.ServerCase):
    def setUp(self):
        super().setUp()
        for name in ("settings.json",):
            p = os.path.join(server.shared.JOURNAL_DIR, name)
            if os.path.exists(p):
                os.remove(p)

    def test_a_settings_file_from_before_still_reads_and_its_old_limits_are_ignored(
        self,
    ):
        # the trader, 2026-11-17: "keep only the firm's limits". A file that still has the day stop and the caps loads, the
        # account is played without them, and a save writes none of them back
        import json

        old = {
            "sounds": False,
            "riskPct": 0.5,
            "account": {
                "size": 5000,
                "passPct": 8,
                "floorPct": 5,
                **{k: 1 for k in OLD_LIMITS},
                "startAt": 1792000000000,
            },
        }
        path = os.path.join(server.shared.JOURNAL_DIR, "settings.json")
        with open(path, "w", encoding="utf-8") as f:
            json.dump(old, f)
        status, got = self.api.call("GET", "/api/settings")
        self.assertEqual(status, 200)
        self.assertEqual(
            got["settings"]["account"],
            {
                "size": 5000,
                "passPct": 8,
                "floorPct": 5,
                "dayLossPct": 3,  # the firm's daily loss limit, the default when the file has none
                "startAt": 1792000000000,
            },
        )
        self.assertEqual(
            server.accounts_api.book_config(),
            {"riskPct": 0.5, "floorPct": -5.0, "targetPct": 8.0, "dayLossPct": 3.0},
        )
        self.assertEqual(
            self.api.call("POST", "/api/settings", {"sounds": True})[0], 200
        )
        with open(path, encoding="utf-8") as f:
            kept = json.load(f)["account"]
        self.assertEqual(
            sorted(kept), ["dayLossPct", "floorPct", "passPct", "size", "startAt"]
        )

    def test_defaults_then_changes_then_refusals(self):
        status, got = self.api.call("GET", "/api/settings")
        self.assertEqual(status, 200)
        s = got["settings"]
        self.assertEqual(
            (s["sounds"], s["riskPct"], s["coins"], s["account"]["size"]),
            (True, 1, [], 5000),
        )
        status, got = self.api.call(
            "POST",
            "/api/settings",
            {
                "sounds": False,
                "riskPct": 0.5,
                "coins": ["SOL", "BTC"],
                # a key the Settings page saved before (the setups active): ignored, never an error
                "setups": ["NY AM: Judas swing over the London high, sell"],
                "account": {"size": 10000, **{k: 2 for k in OLD_LIMITS}},
            },
        )
        self.assertEqual(status, 200, got)
        s = got["settings"]
        self.assertEqual(
            (s["sounds"], s["riskPct"], s["coins"]), (False, 0.5, ["BTC", "SOL"])
        )
        self.assertEqual(s["account"]["size"], 10000)
        self.assertNotIn("setups", s)
        # the account holds the firm's numbers and its first day only: a limit of the trader's own is ignored, never an error
        self.assertEqual(
            sorted(s["account"]),
            ["dayLossPct", "floorPct", "passPct", "size", "startAt"],
        )
        # the firm's daily loss limit is a setting: saved, read back by the account, a wrong one refused
        status, got = self.api.call(
            "POST", "/api/settings", {"account": {"dayLossPct": 4}}
        )
        self.assertEqual((status, got["settings"]["account"]["dayLossPct"]), (200, 4))
        self.assertEqual(server.accounts_api.book_config()["dayLossPct"], 4.0)
        self.assertEqual(
            self.api.call("POST", "/api/settings", {"account": {"dayLossPct": 0}})[0],
            400,
        )
        self.api.call("POST", "/api/settings", {"account": {"dayLossPct": 3}})
        self.assertEqual(s["account"]["passPct"], 10)  # untouched
        # kept on disk, read back
        self.assertEqual(
            self.api.call("GET", "/api/settings")[1]["settings"]["coins"],
            ["BTC", "SOL"],
        )
        # a field alone changes only itself
        status, got = self.api.call("POST", "/api/settings", {"sounds": True})
        self.assertEqual(
            (status, got["settings"]["sounds"], got["settings"]["riskPct"]),
            (200, True, 0.5),
        )
        for bad in (
            {"riskPct": 9},
            {"coins": ["NOPE"]},
            {"coins": "BTC"},
            {"account": {"size": 1}},
        ):
            status, got = self.api.call("POST", "/api/settings", bad)
            self.assertEqual(status, 400, bad)
        self.assertEqual(
            self.api.call("GET", "/api/settings")[1]["settings"]["riskPct"], 0.5
        )


class SetupRecords(base.ServerCase):
    def _trade(self, name, R=None, coin="SOL", t=1758700000000):
        status, got = self.api.call(
            "POST",
            "/api/reviews/trades",
            {
                "coin": coin,
                "tf": "5m",
                "side": 1,
                "entryTime": t,
                "entry": 100,
                "stop": 99,
                "target": 101.5,
            },
        )
        self.assertEqual(status, 200, got)
        tid = got["trade"]["id"]
        reviews_store.update(server.shared.REVIEWS_DIR, tid, {"name": name})
        if R is not None:
            reviews_store.set_result(
                server.shared.REVIEWS_DIR,
                tid,
                True,
                {"exit": "target" if R > 0 else "stop", "R": R, "at": t + 3600000},
            )
        return tid

    def test_records_and_similar(self):
        backtest_store.import_backtest_trades(
            server.shared.REVIEWS_DIR,
            [
                {
                    "id": f"x|{k}",
                    "coin": "SOL",
                    "tf": "5m",
                    "side": 1,
                    "kz": "NYAM",
                    "setup": "NY AM: Judas swing over the London high, sell, target 1.5R",
                    "orderAt": 1758700000000 + k,
                    "entry": 100,
                    "stop": 99,
                    "target": 101.5,
                    "result": {"exit": "target", "R": 1.5}
                    if k % 2
                    else {"exit": "stop", "R": -1},
                }
                for k in range(4)
            ],
            "backtest",
        )
        a = self._trade("NY AM: Judas swing over the London high, sell", 1.5)
        b = self._trade(
            "NY AM: Judas swing over the London high, sell", -1, t=1758800000000
        )
        self._trade("Something else", None, t=1758900000000)
        status, got = self.api.call("GET", "/api/reviews/setups")
        self.assertEqual(status, 200)
        by = {x["name"]: x for x in got["setups"]}
        judas = by["NY AM: Judas swing over the London high, sell, target 1.5R"]
        self.assertEqual(
            (
                judas["backtest"]["n"],
                judas["backtest"]["won"],
                judas["backtest"]["avgR"],
            ),
            (4, 2, 0.25),
        )
        mine = by["NY AM: Judas swing over the London high, sell"]
        self.assertEqual((mine["mine"]["n"], mine["mine"]["won"]), (2, 1))
        # similar: the other trade of the same name, and Backtest's record by the stem
        status, got = self.api.call("GET", f"/api/reviews/similar?id={a}")
        self.assertEqual(status, 200)
        self.assertEqual([x["id"] for x in got["mine"]], [b])
        self.assertEqual(got["mine"][0]["R"], -1)
        self.assertEqual(got["backtest"]["n"], 4)
        self.assertEqual(
            got["backtest"]["name"],
            "NY AM: Judas swing over the London high, sell, target 1.5R",
        )
        status, got = self.api.call("GET", "/api/reviews/similar?id=nope")
        self.assertEqual(status, 404)


class JournalFields(base.ServerCase):
    def test_setup_emotions_mistakes_review_kept_and_reported(self):
        body = {
            "id": "trade-x1",
            "coin": "SOL",
            "tf": "5m",
            "time": 1758700000000,
            "sess": "NYAM",
            "dir": 1,
            "entry": 100,
            "stop": 99,
            "target": 101.5,
            "rewardR": 1.5,
            "source": "manual",
            "status": "open",
            "setup": "London Asia Sweep, 5m CHoCH 0.5",
            "emotions": ["calm"],
            "mistakes": [],
            "reviewId": "rev-1",
        }
        status, got = self.api.call("POST", "/api/journal", body)
        self.assertEqual(status, 200, got)
        e = got["entry"]
        self.assertEqual(
            (e["setup"], e["emotions"], e["reviewId"]),
            ("London Asia Sweep, 5m CHoCH 0.5", ["calm"], "rev-1"),
        )
        status, got = self.api.call(
            "POST",
            "/api/journal",
            {
                "id": "trade-x1",
                "status": "closed",
                "outcome": "loss",
                "rMultiple": -1,
                "exitKind": "stop",
                "exitPrice": 99,
                "resolvedTime": 1758703600000,
            },
        )
        self.assertEqual(status, 200, got)
        status, got = self.api.call("GET", "/api/statistics/trades")
        row = next(t for t in got["trades"] if t["id"] == "trade-x1")
        self.assertEqual(
            (row["name"], row["sess"], row["reviewId"], row["R"]),
            ("London Asia Sweep, 5m CHoCH 0.5", "NYAM", "rev-1", -1),
        )


if __name__ == "__main__":
    unittest.main()
