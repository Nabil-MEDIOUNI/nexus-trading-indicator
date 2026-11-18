"""GET /api/map (cockpit/server/market_map.py): the events drawn in a range, only those known by `at`, and bad input refused.
Run with: npm run test:server"""

import json
import os
import shutil
import sqlite3
import tempfile

import test_server as base  # the shared server setup; only its module is imported so its tests are not run twice

server = base.server


class MapEndpoint(base.ServerCase):
    def setUp(self):
        super().setUp()
        self.dir = tempfile.mkdtemp(prefix="nexus-map-")
        path = os.path.join(self.dir, "m.sqlite")
        db = sqlite3.connect(path)
        db.executescript(
            "CREATE TABLE events (coin TEXT, tf TEXT, id TEXT, layer TEXT, kind TEXT, drawn_at INTEGER, known_at INTEGER, data TEXT);"
            "CREATE TABLE series (coin TEXT, tf TEXT, t INTEGER, known_at INTEGER, fast REAL, slow REAL, state INTEGER, rsi REAL);"
            "CREATE TABLE built (coin TEXT, tf TEXT, version TEXT, to_t INTEGER);"
        )
        # a swing high drawn at 1000 but only confirmed at 5000, and a break drawn and known at 3000
        db.execute(
            "INSERT INTO events VALUES ('BTC','1h','swing|1h|1000|h','swing','swing',1000,5000,?)",
            (json.dumps({"side": "high", "label": "HH", "price": 10}),),
        )
        db.execute(
            "INSERT INTO events VALUES ('BTC','1h','internal|1h|3000|1','internal','bos',3000,3000,?)",
            (json.dumps({"dir": 1, "level": 9}),),
        )
        db.execute("INSERT INTO series VALUES ('BTC','1h',1000,2000,1,2,1,55)")
        db.execute("INSERT INTO built VALUES ('BTC','1h','v1',3000)")
        db.commit()
        db.close()
        self.old = server.shared.MAP
        server.shared.MAP = server.market_map.MarketMap(path)

    def tearDown(self):
        if server.shared.MAP.db is not None:
            server.shared.MAP.db.close()
        server.shared.MAP = self.old
        shutil.rmtree(self.dir, ignore_errors=True)
        super().tearDown()

    def get(self, q):
        return self.api.call("GET", "/api/map?" + q)

    def test_only_what_was_known_by_at_is_answered(self):
        status, body = self.get("coin=BTC&tf=1h&from=0&to=10000&at=4000")
        self.assertEqual(status, 200)
        self.assertEqual(
            [e["id"] for e in body["events"]], ["internal|1h|3000|1"]
        )  # the swing was not confirmed yet at 4000
        status, body = self.get("coin=BTC&tf=1h&from=0&to=10000&at=6000")
        self.assertEqual(
            [e["id"] for e in body["events"]], ["internal|1h|3000|1", "swing|1h|1000|h"]
        )
        self.assertEqual(body["events"][1]["label"], "HH")
        self.assertNotIn("rsi", body["series"][0])  # the map gives no RSI to any reader
        self.assertEqual(body["builtTo"], 3000)

    def test_layer_filter_and_range(self):
        _, body = self.get("coin=BTC&tf=1h&from=0&to=10000&at=6000&events=swing")
        self.assertEqual([e["layer"] for e in body["events"]], ["swing"])
        _, body = self.get("coin=BTC&tf=1h&from=2000&to=10000&at=6000")
        self.assertEqual([e["id"] for e in body["events"]], ["internal|1h|3000|1"])

    def test_fvgs_are_answered_only_when_asked_for(self):
        # the map holds every FVG; the Review asks for them, the default answer stays as it was
        db = sqlite3.connect(server.shared.MAP.path)
        db.execute(
            "INSERT INTO events VALUES ('BTC','1h','fvg|1h|2000|-1','fvg','fvg',2000,4000,?)",
            (json.dumps({"dir": -1, "lo": 9, "hi": 10}),),
        )
        db.commit()
        db.close()
        _, body = self.get("coin=BTC&tf=1h&from=0&to=10000&at=6000")
        self.assertNotIn("fvg", [e["layer"] for e in body["events"]])
        _, body = self.get("coin=BTC&tf=1h&from=0&to=10000&at=6000&events=fvg")
        self.assertEqual([e["id"] for e in body["events"]], ["fvg|1h|2000|-1"])
        self.assertEqual(body["events"][0]["hi"], 10)

    def test_a_map_whose_layer_column_has_another_name_still_answers(self):
        # a map built before the builder named the column "layer" keeps its old name until the builder next opens it
        db = sqlite3.connect(server.shared.MAP.path)
        db.execute("ALTER TABLE events RENAME COLUMN layer TO old_name")
        db.commit()
        db.close()
        _, body = self.get("coin=BTC&tf=1h&from=0&to=10000&at=6000&events=swing")
        self.assertEqual(
            [(e["id"], e["layer"]) for e in body["events"]],
            [("swing|1h|1000|h", "swing")],
        )

    def test_bad_requests_are_refused(self):
        for q in (
            "coin=NOPE&tf=1h&from=0&to=1",
            "coin=BTC&tf=2h&from=0&to=1",
            "coin=BTC&tf=1h&from=x&to=1",
            "coin=BTC&tf=1h&from=5&to=1",
        ):
            status, _ = self.get(q)
            self.assertEqual(status, 400, q)

    def test_no_map_yet_answers_empty_and_says_so(self):
        server.shared.MAP = server.market_map.MarketMap(
            os.path.join(self.dir, "none.sqlite")
        )
        status, body = self.get("coin=BTC&tf=1h&from=0&to=10000")
        self.assertEqual((status, body["available"], body["events"]), (200, False, []))
