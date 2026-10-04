"""The Lab's trades (docs/cockpit.md D45): the store, its log and its bin, and the move-in of the review sample and the labels.
Run with: npm run test:server"""

import json
import os
import unittest
import urllib.parse

import test_server as base  # the shared server setup (never the real cockpit/data)

server = base.server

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
MINE = {
    "coin": "BTC",
    "tf": "5m",
    "side": 1,
    "entryTime": 5000,
    "entry": 50.0,
    "stop": 49.0,
    "target": 53.0,
}


class Trades(base.ServerCase):
    def setUp(self):
        super().setUp()
        os.makedirs(server.LAB_DIR, exist_ok=True)
        for f in ("trades.json", "trades-log.jsonl", "labels.json"):
            p = os.path.join(server.LAB_DIR, f)
            if os.path.exists(p):
                os.remove(p)
        with open(
            os.path.join(server.LAB_DIR, "review-sample.json"), "w", encoding="utf-8"
        ) as f:
            json.dump({"madeAt": "x", "setups": [SETUP]}, f)

    def trades(self):
        return self.api.call("GET", "/api/lab/trades")[1]["trades"]

    def upd(self, tid, changes):
        return self.api.call(
            "POST", "/api/lab/trades/update", {"id": tid, "changes": changes}
        )

    def log(self):
        with open(
            os.path.join(server.LAB_DIR, "trades-log.jsonl"), encoding="utf-8"
        ) as f:
            return [json.loads(x) for x in f if x.strip()]

    def test_the_review_sample_and_the_labels_move_in_once(self):
        with open(server.LABELS_FILE, "w", encoding="utf-8") as f:
            json.dump(
                {
                    SETUP["id"]: {
                        "decision": "skip",
                        "reason": "Not real liquidity",
                        "notes": "the 1H swept below",
                        "dialog": [
                            {"from": "trader", "text": "the 1H swept below", "at": 1},
                            {
                                "from": "claude",
                                "text": "What I understood: ...",
                                "at": 2,
                            },
                        ],
                    }
                },
                f,
            )
        [t] = self.trades()
        self.assertEqual(t["id"], "rules|" + SETUP["id"])
        self.assertEqual(
            (t["source"], t["coin"], t["side"], t["grade"]),
            ("rules", "SOL", -1, "Skip"),
        )
        self.assertEqual(t["tags"], ["Not real liquidity"])
        self.assertEqual(
            [m["from"] for m in t["dialog"]], ["trader", "claude"]
        )  # the conversation kept, the why its start
        self.assertEqual(t["rules"]["outcome"]["R"], -1.0)
        self.assertEqual(len(self.trades()), 1)  # once: the second read is the file
        self.assertEqual(self.log()[0]["what"], "moved in")

    def test_a_drawn_trade_is_created_reviewed_submitted_deleted_and_restored(self):
        status, body = self.api.call("POST", "/api/lab/trades", MINE)
        self.assertEqual(status, 200, body)
        t = body["trade"]
        self.assertEqual(t["source"], "mine")
        tid = t["id"]
        # submit needs a grade
        self.assertEqual(self.upd(tid, {"submitted": True})[0], 400)
        dialog = [{"id": "a", "from": "trader", "text": "clean sweep of the Asia low"}]
        self.assertEqual(
            self.upd(
                tid,
                {
                    "name": "Asia sweep",
                    "grade": "A+",
                    "dialog": dialog,
                    "tags": ["Asia low"],
                },
            )[0],
            200,
        )
        got = self.upd(tid, {"submitted": True})[1]["trade"]
        self.assertTrue(got["submitted"])
        self.assertIsNotNone(got["submittedAt"])
        # a change after the submit makes it a draft again
        self.assertFalse(
            self.upd(tid, {"tags": ["Asia low", "4H with"]})[1]["trade"]["submitted"]
        )
        # the trader moves the position: checked (the stop below a buy)
        self.assertEqual(self.upd(tid, {"stop": 51.0})[0], 400)
        self.assertEqual(self.upd(tid, {"stop": 48.5})[1]["trade"]["stop"], 48.5)
        # delete: to the bin, restore brings it back
        q = urllib.parse.quote(t["id"], safe="")
        self.assertEqual(self.api.call("DELETE", f"/api/lab/trades?id={q}")[0], 200)
        mine = [x for x in self.trades() if x["id"] == t["id"]][0]
        self.assertIsNotNone(mine["deletedAt"])
        self.api.call("POST", "/api/lab/trades/restore", {"id": t["id"]})
        mine = [x for x in self.trades() if x["id"] == t["id"]][0]
        self.assertIsNone(mine["deletedAt"])
        self.assertEqual(mine["name"], "Asia sweep")
        # every move is in the log
        whats = [x["what"] for x in self.log()]
        self.assertEqual(whats[-2:], ["deleted", "restored"])
        self.assertIn("created", whats)

    def test_a_rules_setup_keeps_its_position_and_bad_input_is_refused(self):
        rid = self.trades()[0]["id"]
        tid = rid
        self.assertEqual(self.upd(tid, {"entry": 99.0})[0], 400)
        self.assertEqual(self.upd(tid, {"grade": "B"})[0], 400)
        self.assertEqual(
            self.upd(tid, {"dialog": [{"from": "bot", "text": "x"}]})[0], 400
        )
        self.assertEqual(self.upd(tid, {"deletedAt": 1})[0], 400)
        self.assertEqual(
            self.api.call(
                "POST",
                "/api/lab/trades/update",
                {"id": "nope", "changes": {"grade": "A"}},
            )[0],
            404,
        )
        for bad in (
            {},
            dict(MINE, coin="XYZ"),
            dict(MINE, stop=51.0),
            dict(MINE, entry="x"),
            dict(MINE, side=0),
        ):
            self.assertEqual(self.api.call("POST", "/api/lab/trades", bad)[0], 400, bad)


if __name__ == "__main__":
    unittest.main()
