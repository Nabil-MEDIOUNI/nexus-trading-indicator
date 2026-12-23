"""What he shows Claude from a chart (server/shown_charts.py), what tools/playground.py says of it, and Claude's own run of
candles and its other new drawings. Run with: npm run test:server"""

import base64
import contextlib
import importlib.util
import io
import json
import os
import sqlite3
import tempfile
import threading
import unittest

import test_server  # first: it points every folder at a temporary one

import blind_days
import blind_helper
import data_home
import day_playground
import drawing_changes
import readable_days
import shown_charts
import simulator_rounds
from http_utils import HttpError

PNG = shown_charts.PNG + b"\0" * 40
DATE = "2024-03-11"  # a Monday no other test uses
DAY = "bbbbbbbbbb"  # its id as a blind day
HOUR = 3600000
NINE = readable_days.midnight(DATE) + 9 * 3600000


_candles = blind_days.candles


def setUpModule():
    """The day's minutes come from the test's own table: a test server opens no candle store."""
    blind_helper.day("BTC", DATE, DAY)
    read = tool().minutes_of
    blind_days.candles = lambda day_id, tf, a, b, until=None: {
        "candles": read("BTC", a, b + 1)
    }


def tearDownModule():
    blind_days.candles = _candles


def tool():
    spec = importlib.util.spec_from_file_location(
        "playground_tool_shown",
        os.path.join(os.path.dirname(__file__), "..", "tools", "playground.py"),
    )
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def said(*args):
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        tool().main(list(args))
    return out.getvalue()


def body(facts=None, png=PNG):
    return {
        "png": base64.b64encode(png).decode(),
        "facts": {"coin": "ETH", "tf": "1h", "drawings": [], **(facts or {})},
    }


RUN = {
    "n": 2,
    "id": "select-1",
    "tool": "select",
    "text": "A",
    "points": [{"t": NINE, "p": 101.5}, {"t": NINE + 600000, "p": 99.5}],
    "run": {
        "tf": "5m",
        "from": NINE,
        "to": NINE + 600000,
        "last": NINE + 300000,
        "n": 2,
        "high": 101.5,
        "low": 99.5,
        "open": 100.0,
        "close": 101.0,
    },
}


class ShownCharts(test_server.ServerCase):
    def test_a_day_keeps_it_beside_the_day_and_any_other_chart_in_the_shared_folder(
        self,
    ):
        shown_charts.save(body())
        f = shown_charts.last()
        self.assertEqual(os.path.dirname(f["png"]), shown_charts.shared_dir())
        self.assertTrue(
            shown_charts.shared_dir().startswith(os.environ["NEXUS_JOURNAL_DIR"])
        )
        shown_charts.save(body({"coin": "BTC", "play": {"id": DAY}}))
        f = shown_charts.last()
        self.assertEqual(os.path.dirname(f["png"]), shown_charts.day_dir())
        self.assertEqual(
            (f["play"], f["coin"]),
            ({"id": DAY, "start": readable_days.midnight(DATE)}, ""),
        )
        with open(f["png"], "rb") as g:
            self.assertEqual(g.read(), PNG)

    def test_without_a_folder_of_its_own_the_shared_folder_is_the_data_homes(self):
        had = os.environ.pop("NEXUS_JOURNAL_DIR")
        try:
            self.assertEqual(shown_charts.shared_dir(), data_home.data_home("shared"))
        finally:
            os.environ["NEXUS_JOURNAL_DIR"] = had

    def test_the_newest_fifty_stay_and_two_at_once_never_mix(self):
        ts = [
            threading.Thread(target=shown_charts.save, args=(body({"i": i}),))
            for i in range(56)
        ]
        for t in ts:
            t.start()
        for t in ts:
            t.join()
        files = os.listdir(shown_charts.shared_dir())
        self.assertEqual(len([n for n in files if n.endswith(".json")]), 50)
        self.assertEqual(len([n for n in files if n.endswith(".png")]), 50)
        self.assertEqual([n for n in files if n.endswith(".tmp")], [])

    def test_what_is_no_picture_or_no_facts_is_refused(self):
        for bad in (
            None,
            {},
            {"png": "x", "facts": {}},
            body(png=b"GIF89a"),
            body(png=shown_charts.PNG + b"\0" * shown_charts.MOST_PNG),
            {**body(), "facts": []},
            body({"drawings": "x"}),
            body({"play": {"id": "../.."}}),
            body({"play": {"id": "0000000000"}}),
            body({"play": "BTC"}),
        ):
            with self.assertRaises(HttpError, msg=str(bad)[:80]):
                shown_charts.save(bad)

    def test_the_route_answers_the_time_and_where_names_the_file_and_the_facts(self):
        api = self.api
        status, got = api.call(
            "POST",
            "/api/chart/shown",
            body(
                {
                    "coin": "BTC",
                    "tf": "5m",
                    "moment": NINE + 900000,
                    "play": {"id": DAY},
                    "selected": "select-1",
                    "drawings": [
                        {
                            "n": 1,
                            "id": "number-1",
                            "tool": "number",
                            "text": "1",
                            "by": "claude",
                            "points": [{"t": NINE, "p": 100}],
                        },
                        RUN,
                    ],
                }
            ),
        )
        self.assertEqual(status, 200)
        self.assertGreater(got["at"], 0)
        png = shown_charts.last()["png"]
        self.assertNotIn(png, said("where"))  # the day is blind: no picture of it
        said("open")
        self.addCleanup(os.remove, os.path.join(day_playground._dir(), "opened.txt"))
        out = said("where")
        self.assertIn("Picture: " + png, out)
        self.assertIn(": 5m, at d+0 Mon 09:15 Berlin", out)
        self.assertIn("#1 Claude's number '1': d+0 Mon 09:00 at 100", out)
        self.assertIn(
            "#2 selected candles A on 5m: 2 candles, first d+0 Mon 09:00, last d+0 Mon 09:05, ends d+0 Mon 09:10, highest wick 101.50, "
            "lowest wick 99.50, open 100.00, close 101.00, the one he picked",
            out,
        )


def minutes(rows):
    """Stored minutes of BTC from 09:00, taken away again by the caller."""
    path = data_home.history_db()
    os.makedirs(os.path.dirname(path), exist_ok=True)
    db = sqlite3.connect(path)
    db.execute(
        "CREATE TABLE IF NOT EXISTS m1 (pair TEXT NOT NULL, t INTEGER NOT NULL, o REAL NOT NULL, h REAL NOT NULL,"
        " l REAL NOT NULL, c REAL NOT NULL, v REAL NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (pair, t)) WITHOUT ROWID"
    )
    db.executemany(
        "INSERT INTO m1 VALUES (?,?,?,?,?,?,1,1)",
        [("BTC", NINE + i * 60000, *r) for i, r in enumerate(rows)],
    )
    db.commit()
    return db


class NothingLater(test_server.ServerCase):
    """In a replay nothing after its moment is kept or said (23 Dec 2026: a band cut in the picture still told its later low)."""

    AT = NINE + 300000

    def test_the_desk_takes_nothing_timed_after_the_moment(self):
        point = {"id": "n", "tool": "number", "n": 1, "text": "1"}
        box = {"id": "b", "tool": "rect", "n": 2}
        early, late = {"t": NINE, "p": 100}, {"t": self.AT + 60000, "p": 77.7}
        shown_charts.save(
            body(
                {
                    "coin": "BTC",
                    "moment": self.AT,
                    "drawings": [
                        {**point, "points": [early]},
                        {**box, "points": [early, late]},
                        {**point, "id": "after", "points": [late]},
                        {**RUN, "points": [early, {"t": NINE + 600000, "p": 66.6}]},
                    ],
                }
            )
        )
        f = shown_charts.last()
        self.assertEqual([d["id"] for d in f["drawings"]], ["n", "b"])
        self.assertEqual(f["drawings"][1]["points"], [early])
        self.assertEqual(f["later"], 2)
        with open(f["png"][:-4] + ".json", encoding="utf-8") as g:
            text = g.read()
        for later in ("77.7", "66.6", "99.5", str(self.AT + 60000)):
            self.assertNotIn(later, text)
        self.assertIn("2 drawings lie after this moment.", said("where"))

    def test_a_file_of_before_is_cut_when_it_is_read(self):
        shown_charts.save(body({"coin": "BTC", "moment": self.AT, "drawings": []}))
        path = shown_charts.last()["png"][:-4] + ".json"
        with open(path, encoding="utf-8") as g:
            f = json.load(g)
        with open(path, "w", encoding="utf-8") as g:
            json.dump({**f, "drawings": [RUN]}, g)
        out = said("where")
        self.assertNotIn("99.5", out)
        self.assertIn("1 drawing lies after this moment.", out)

    def test_live_nothing_is_cut(self):
        shown_charts.save(body({"drawings": [RUN]}))
        self.assertEqual(shown_charts.last()["drawings"], [RUN])

    def test_where_reads_his_drawings_of_the_day_up_to_the_moment(self):
        day_playground.set_where({"id": DAY, "moment": self.AT, "tf": "5m"})
        db = minutes(
            [(100 + i, 101 + i, 99 + i, 100.5 + i) for i in range(5)]
            + [(50, 999, 11, 60)] * 6
        )
        pts = lambda *p: [{"t": NINE + m * 60000, "p": v} for m, v in p]  # noqa: E731
        try:
            day_playground.save_mine(
                {
                    "id": DAY,
                    "put": [
                        {**RUN, "points": pts((0, 999), (10, 11)), "tf": "5m"},
                        {"id": "t", "tool": "trend", "points": pts((0, 100), (9, 888))},
                        {"id": "l", "tool": "rect", "points": pts((6, 777), (9, 666))},
                    ],
                    "drop": [],
                }
            )
            out = said("where")
        finally:
            db.execute("DELETE FROM m1 WHERE pair='BTC'")
            db.commit()
            db.close()
        his = out[out.index("His drawings") : out.index("The chart he copied")]
        self.assertIn("His drawings: 2", his)
        self.assertIn(
            "1 candle, first d+0 Mon 09:00, last d+0 Mon 09:00, ends d+0 Mon 09:05", his
        )
        self.assertIn("highest wick 75% over price, lowest wick 65% over price", his)
        self.assertIn("close 74% over price", his)
        self.assertIn("1 drawing lies after this moment.", his)
        for later in ("999", "888", "777", "666", " 11"):
            self.assertNotIn(later, his)


class ClaudeDrawsAnywhere(test_server.ServerCase):
    """What Claude draws goes onto the chart he copied last, whatever chart it is."""

    def draw(self, items, *args):
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as f:
            json.dump({"drawings": items}, f)
        try:
            return said("draw", f.name, *args)
        finally:
            os.unlink(f.name)

    def test_a_coins_a_reviews_and_a_trials_chart_take_it_in_once(self):
        for chart in ("coin:ETH", "review:ab12", "trial:t1:3"):
            shown_charts.save(body({"chart": chart, "page": chart, "moment": NINE}))
            self.assertIn("the chart he copied last", self.draw([ITEM], "--shown"))
            ask = lambda **b: self.api.call(  # noqa: E731
                "POST", "/api/chart/shown", {"claude": chart, **b}
            )
            status, got = ask()
            self.assertEqual(status, 200)
            [d] = got["drawings"]
            self.assertTrue(d["id"].startswith("skill-"))
            self.assertEqual(d["points"], [{"t": NINE, "p": 100}])
            self.assertEqual(ask(taken="another")[1], {})
            self.assertEqual(ask()[1]["id"], got["id"])
            self.assertEqual(ask(taken=got["id"])[1], {})
            self.assertEqual(ask()[1], {})
            said("clear", "--shown")
            self.assertEqual(ask()[1]["drawings"], [])

    def test_a_day_of_the_playground_keeps_its_own_way(self):
        shown_charts.save(body({"coin": "BTC", "play": {"id": DAY}}))
        day_playground.set_where({"id": DAY, "moment": NINE, "tf": "5m"})
        self.assertIn("1 drawings.", self.draw([ITEM], "--shown"))
        self.assertEqual(
            [d["id"] for d in day_playground.drawings(DAY)["skill"]],
            ["skill-1"],
        )
        said("clear", "--shown")
        self.assertEqual(day_playground.drawings(DAY)["skill"], [])

    def test_a_chart_without_a_name_is_refused(self):
        for bad in (None, "", 5, "x" * 301):
            self.assertEqual(
                self.api.call("POST", "/api/chart/shown", {"claude": bad})[0], 400
            )


ITEM = {"tool": "number", "text": "1", "points": [{"t": "09:00", "p": 100}]}


class ClaudeDraws(test_server.ServerCase):
    def draw(self, items):
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as f:
            json.dump({"drawings": items}, f)
        try:
            day_playground.set_where({"id": DAY, "moment": NINE + HOUR, "tf": "5m"})
            said("draw", f.name)
        finally:
            os.unlink(f.name)
        return day_playground.drawings(DAY)["skill"]

    def test_every_tool_and_these_candles_from_the_stored_minutes(self):
        one = [{"t": "09:00", "p": 100}]
        two = one + [{"t": "10:00", "p": 101}]
        few = {"horzray", "hline", "vline", "cross", "text", "number"}
        tools = sorted(drawing_changes.DRAWING_TOOLS - {"long", "short", "select"})
        got = self.draw(
            [{"tool": t, "points": one if t in few else two, "text": t} for t in tools]
        )
        self.assertEqual([d["tool"] for d in got], tools)
        self.assertEqual(got[0]["id"], "skill-1")
        path = data_home.history_db()
        os.makedirs(os.path.dirname(path), exist_ok=True)
        db = sqlite3.connect(path)
        db.execute(
            "CREATE TABLE IF NOT EXISTS m1 (pair TEXT NOT NULL, t INTEGER NOT NULL, o REAL NOT NULL, h REAL NOT NULL,"
            " l REAL NOT NULL, c REAL NOT NULL, v REAL NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (pair, t)) WITHOUT ROWID"
        )
        rows = [
            ("BTC", NINE + i * 60000, 100 + i, 101 + i, 99 + i, 100.5 + i, 1, 1)
            for i in range(-1, 12)
        ]
        db.executemany("INSERT INTO m1 VALUES (?,?,?,?,?,?,?,?)", rows)
        db.commit()
        try:
            [d] = self.draw(
                [
                    {
                        "tool": "select",
                        "from": "09:00",
                        "to": "09:05",
                        "tf": "5m",
                        "text": "these",
                    }
                ]
            )
        finally:
            db.execute("DELETE FROM m1 WHERE pair='BTC'")
            db.commit()
            db.close()
        self.assertEqual(
            d["points"], [{"t": NINE, "p": 110.0}, {"t": NINE + 600000, "p": 99.0}]
        )
        self.assertEqual(
            d["run"], {"n": 2, "last": NINE + 300000, "o": 100.0, "c": 109.5}
        )
        self.assertEqual(d["at"], NINE + 600000)  # shown once those candles are closed
        for bad in (
            {"tool": "select", "from": "09:00"},
            {"tool": "select", "from": "09:05", "to": "09:00"},
            {"tool": "select", "from": "09:00", "to": "09:05", "tf": "7m"},
        ):
            with self.assertRaises(SystemExit):
                self.draw([bad])

    def test_kept_or_cleared_ones_leave_the_day_and_an_undo_brings_them_back(self):
        got = self.draw(
            [{"tool": "number", "points": [{"t": "09:00", "p": 1}]} for _ in range(3)]
        )
        api = self.api

        def call(**b):
            return api.call("POST", "/api/playground/skill", {"id": DAY, **b})

        ids = [d["id"] for d in call(drop=["skill-2"])[1]["skill"]]
        self.assertEqual(ids, ["skill-1", "skill-3"])
        status, back = call(put=[got[1]])
        self.assertEqual(len(back["skill"]), 3)
        self.assertEqual(call(put=[{**got[1], "id": "mine"}])[0], 400)
        self.assertEqual(call(drop="skill-1")[0], 400)

    def test_the_simulator_keeps_a_run_and_every_tool(self):
        d = {
            "id": "a",
            "tool": "select",
            "points": RUN["points"],
            "style": {"text": "A"},
            "tf": "5m",
            "seen": NINE,
            "run": {"n": 2, "last": NINE, "o": 1, "c": 2, "x": "no"},
        }
        kept, bad = simulator_rounds.drawings_of([d])
        self.assertEqual(bad, [])
        self.assertEqual(kept[0]["run"], {"n": 2, "last": NINE, "o": 1, "c": 2})
        self.assertEqual(kept[0]["seen"], NINE)
        self.assertEqual(simulator_rounds.DRAWING_TOOLS, drawing_changes.DRAWING_TOOLS)


if __name__ == "__main__":
    unittest.main()
