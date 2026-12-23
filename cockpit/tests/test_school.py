"""The school (lab/school.py) and the count's fair comparison (lab/reader_count.py): what a reader sees holds no candle after the
moment, no market and no date, an upside down case is the same chart, and an answer is written once, before anything is shown."""

import test_server  # noqa: F401  first: the tests never touch the real cockpit/data

import contextlib
import io
import json
import os
import random
import sqlite3
import sys
import tempfile
import unittest
import unittest.mock

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "lab"))  # fmt: skip
import reader_count as C
import school as S

WEEK = next(w for w in C.study_weeks() if w[:4] == "2021" and C.half(w) == "learn")
START = C.ms_of(WEEK)
HOUR = 3600000


def walk(seed=7):
    """Five years are too many: 1,000 days of made up minutes in 15 minute steps, the week itself minute by minute."""
    rnd, p, out = random.Random(seed), 250.0, []
    t, end = START - 420 * 86400000, START + 7 * 86400000
    while t < end:
        step = 60000 if t >= START - 86400000 else 300000
        o = p
        p = max(20, p * (1 + rnd.gauss(0, 0.0004 if step == 60000 else 0.0010)))
        hi, lo = max(o, p) * (1 + abs(rnd.gauss(0, 0.0002))), min(o, p) * (1 - abs(rnd.gauss(0, 0.0002)))  # fmt: skip
        out.append((t, o, hi, lo, p))
        t += step
    return out


class School(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        cls.db = os.path.join(cls.dir.name, "history.sqlite")
        rows, db = walk(), sqlite3.connect(cls.db)
        db.execute("CREATE TABLE m1 (pair, t INTEGER, o, h, l, c, v)")
        db.execute("CREATE TABLE agg (pair, tf, t INTEGER, o, h, l, c, v)")
        coin = "SOL"
        db.executemany("INSERT INTO m1 VALUES (?,?,?,?,?,?,1)", [(coin, *r) for r in rows if r[0] >= START - 86400000])  # fmt: skip
        for tf, ms in S.TF.items():
            got = {}
            for t, o, h, lo, c in rows:
                k = t - (t - START) % ms
                x = got.get(k)
                got[k] = (o, h, lo, c) if not x else (x[0], max(x[1], h), min(x[2], lo), c)  # fmt: skip
            db.executemany("INSERT INTO agg VALUES (?,?,?,?,?,?,?,1)", [(coin, tf, k, *x) for k, x in got.items()])  # fmt: skip
        db.commit()
        db.close()
        cls.rows = rows

    @classmethod
    def tearDownClass(cls):
        cls.dir.cleanup()

    def setUp(self):
        home = os.path.join(self.dir.name, self.id().split(".")[-1])
        for patch in (
            unittest.mock.patch.object(S.data_home, "history_db", lambda: self.db),
            unittest.mock.patch.object(
                S.data_home, "data_home", lambda *p: os.path.join(home, *p)
            ),  # fmt: skip
        ):
            patch.start()
            self.addCleanup(patch.stop)

    def said(self, *args):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            out.reconfigure = lambda **_: None
            S.main(list(args))
        return out.getvalue()

    def case(self, name="t", turned=False, hours=34, exam=False, script=None):
        t = START + hours * HOUR
        p = [r for r in self.rows if r[0] < t][-1][4]
        c = {"t": t, "first": t, "coin": "SOL", "week": WEEK, "turned": turned, "looks": 1, "price": p, "script": script}  # fmt: skip
        S.save(name, "sealed.json", {"exam": exam, "cases": [c]})
        S.save(name, "answers.json", {})
        return c

    def test_what_is_shown_holds_nothing_after_the_moment_and_no_name(self):
        c = self.case()
        before = self.said("show", "t", "1")
        with contextlib.closing(sqlite3.connect(self.db)) as db:
            db.execute("CREATE TABLE keep AS SELECT * FROM agg")
            db.execute("CREATE TABLE keep1 AS SELECT * FROM m1")
            # everything that was not closed by the moment becomes another market
            for tf, ms in S.TF.items():
                db.execute("UPDATE agg SET o=o*9, h=h*9, l=l*9, c=c*9 WHERE tf=? AND t+?>?", (tf, ms, c["t"]))  # fmt: skip
            db.execute("UPDATE m1 SET o=o*9, h=h*9, l=l*9, c=c*9 WHERE t>=?", (c["t"],))
            db.commit()
            try:
                after = self.said("show", "t", "1")
            finally:
                db.executescript("DELETE FROM agg; INSERT INTO agg SELECT * FROM keep; DELETE FROM m1; INSERT INTO m1 SELECT * FROM keep1; DROP TABLE keep; DROP TABLE keep1")  # fmt: skip
        self.assertEqual(before, after)
        self.assertIn("price 100.00", before)
        self.assertNotRegex(before, r"SOL|20\d\d-|2021")
        self.assertNotIn(f"{c['price']:.2f}", before)

    def test_an_upside_down_case_is_the_same_chart_and_the_same_trade(self):
        c, db = self.case(), sqlite3.connect(self.db)
        self.addCleanup(db.close)
        up, down = (S.bars(db, dict(c, turned=x), "1h", 50) for x in (False, True))
        for a, b in zip(up, down):
            self.assertAlmostEqual(
                a[2] * b[3], 10000, 6
            )  # the highest wick is the lowest
            self.assertAlmostEqual(a[4] * b[4], 10000, 6)
            self.assertGreaterEqual(b[2], max(b[1], b[4]))
        order = {"entry": 100.0, "stop": 99.0, "target": 101.5}
        turned = {k: 10000 / v for k, v in order.items()}
        a = S.result(db, c, c["t"], 1, order)
        b = S.result(db, dict(c, turned=True), c["t"], -1, turned)
        self.assertEqual((a["state"], a["end"]), (b["state"], b["end"]))
        if a["R"] is not None:
            self.assertAlmostEqual(a["R"], b["R"], delta=0.05)

    def test_a_stretched_case_has_no_weekday_and_its_order_is_the_real_one(self):
        c = self.case()
        c["stretch"] = 3.0
        S.save("t", "sealed.json", {"exam": False, "cases": [c]})
        text = self.said("show", "t", "1")
        self.assertNotRegex(text, r"\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b|Last \d+ candles")
        db = sqlite3.connect(self.db)
        self.addCleanup(db.close)
        plain = {"entry": 100.0, "stop": 99.0, "target": 101.5}
        for turned in (False, True):
            x = dict(c, turned=turned)
            self.assertAlmostEqual(S.real(x, S.shown(x, 7.5)), 7.5, 9)
            order = {k: S.shown(x, v * c["price"] / 100) for k, v in plain.items()}
            got = S.result(db, x, c["t"], -1 if turned else 1, order)
            want = S.result(db, {**c, "stretch": 1}, c["t"], 1, plain)
            self.assertEqual(got, want)
            for r in S.bars(db, x, "1h", 40):
                self.assertTrue(r[3] <= min(r[1], r[4]) and r[2] >= max(r[1], r[4]))

    def test_a_famous_week_is_left_out_and_a_known_case_is_not_counted(self):
        c, db = self.case(), sqlite3.connect(self.db)
        self.addCleanup(db.close)
        t = c["t"]
        calm = [(t - k * S.DAY, 100, 105, 100, 102) for k in range(28, 0, -1)]
        wild = [*calm[:-3], (0, 100, 125, 100, 102), *calm[-2:]]
        noon = lambda *d: S.datetime.datetime(*d, 12, tzinfo=S.C.BERLIN).timestamp() * 1000  # noqa: E731  # fmt: skip
        with unittest.mock.patch.object(S, "bars", return_value=calm):
            self.assertFalse(S.famous({**c, "t": noon(2021, 6, 9)}, db))
            self.assertTrue(S.famous({**c, "t": noon(2021, 3, 24)}, db))  # only New York changed  # fmt: skip
        with unittest.mock.patch.object(S, "bars", return_value=wild):
            self.assertTrue(S.famous({**c, "t": noon(2021, 6, 9)}, db))
        self.said("answer", "t", "1", '{"do": "long", "entry": 99.95, "stop": 99, "target": 101.5, "why": "x", "known": "SOL 2021"}')  # fmt: skip
        out = self.said("score", "t")
        self.assertIn("1 believed known, 1 of them rightly", out)
        self.assertRegex(out, r"The reader's trades +none")

    def test_an_answer_is_his_rules_and_is_written_once(self):
        self.case()
        good = {"do": "long", "entry": 99.9, "stop": 99, "target": 102, "sure": 60, "why": "x"}  # fmt: skip
        for bad in ("no json", '{"do": "long"}', '{"do": "buy", "why": "x"}', '{"do": "skip"}', '{"do": "wait", "why": "x", "hours": 90}',
                    json.dumps({**good, "target": 100}), json.dumps({**good, "stop": 101}), json.dumps({**good, "entry": "nan"}), json.dumps({**good, "entry": 60, "stop": 50})):  # fmt: skip
            with self.assertRaises(SystemExit, msg=bad):
                self.said("answer", "t", "1", bad)
        self.assertFalse(S.load("t", "answers.json")["1"]["done"])
        out = self.said("answer", "t", "1", json.dumps(good))
        self.assertIn("In the 2 days after", out)
        with self.assertRaises(SystemExit):
            self.said("answer", "t", "1", '{"do": "skip", "why": "x"}')
        self.assertIn("1 of 1 answered", self.said("score", "t"))

    def test_outside_his_hours_nothing_is_entered_and_waiting_moves_the_moment(self):
        c = self.case(hours=26)  # 03:00 or 04:00 Berlin
        good = json.dumps({"do": "long", "entry": 100, "stop": 99, "target": 102, "why": "x"})  # fmt: skip
        with self.assertRaises(SystemExit) as e:
            self.said("answer", "t", "1", good)
        self.assertIn("08:00 to 22:00", str(e.exception))
        self.said("answer", "t", "1", '{"do": "wait", "hours": 8, "why": "his hours"}')
        self.assertEqual(S.one("t", 1)["t"], c["t"] + 8 * HOUR)
        self.assertIn("look 2 of 4", self.said("show", "t", "1"))
        for _ in range(2):
            self.said("answer", "t", "1", '{"do": "wait", "hours": 1, "why": "x"}')
        with self.assertRaises(SystemExit):
            self.said("answer", "t", "1", '{"do": "wait", "hours": 1, "why": "x"}')
        self.assertEqual(S.one("t", 1)["price"], c["price"], "100 stays the first look's price")  # fmt: skip

    def test_an_exam_says_nothing_and_a_like_class_starts_from_the_first_look(self):
        o = {"entry": 1.0, "stop": 0.9, "target": 1.2}
        c = self.case("e", exam=True)
        o = {k: v * c["price"] for k, v in o.items()}
        self.case("e", exam=True, script={"way": "hold", "dir": 1, "order": o})
        self.said("answer", "e", "1", '{"do": "wait", "hours": 2, "why": "x"}')
        self.assertEqual(self.said("answer", "e", "1", '{"do": "skip", "why": "x"}').strip(), "Noted.")  # fmt: skip
        self.said("deal", "f", "--like", "e", "--exam")
        self.assertEqual((S.one("f", 1)["t"], S.one("f", 1)["looks"]), (c["t"], 1))
        with self.assertRaises(SystemExit):
            self.said("deal", "f")

    def test_the_random_entries_never_come_from_the_trades_own_week(self):
        weeks = [w for w in C.study_weeks() if w[:4] == "2021"][:3]
        lines = []
        for w in weeks:
            lines.append({"coin": "SOL", "week": w, "read": True})
            t = C.ms_of(w) + 34 * HOUR
            order = {"entry": 100.0, "stop": 99.0, "target": 101.5, "r": 1.5}
            lines.append({"coin": "SOL", "week": w, "t": t, "price": 100.0, "way": "hold", "dir": 1, "bias": {"1d": 1, "4h": 1}, "facts": {}, "order": order})  # fmt: skip
        opened, plays = [], []

        class Made:
            def __init__(self, _db, _coin, week, _part):
                a = C.ms_of(week)
                self.week, self.tick, self.move = week, 0.01, 0.01
                opened.append(week)
                self.rows = [(a + i * 60000, 100, 100, 100, 100) for i in range(0, 5000)]  # fmt: skip
                self.times = [r[0] for r in self.rows]
                self.moments = [a + 34 * HOUR]
                self.closes = {self.moments[0]: 100.0}

        def play(rows, times, t, *_):
            plays.append((times[0], t))
            return 0.0, t + HOUR

        done = unittest.mock.Mock(stdout="\n".join(json.dumps(x) for x in lines))
        with (
            unittest.mock.patch.object(C.subprocess, "run", return_value=done),
            unittest.mock.patch.object(C, "Week", Made),
            unittest.mock.patch.object(C, "played", play),
            unittest.mock.patch.object(C.data_home, "history_db", lambda: self.db),
        ):
            _, read, _, _, out = C.market("SOL")
        self.assertEqual((read, len(out)), (3, 3))
        self.assertEqual(len(plays), 3 + 3 * C.RANDOM)
        self.assertTrue(all(0 <= t - a < C.WEEK for a, t in plays))
        # the random ones of a trade are asked of other weeks: with one trade, none of them is played in its own
        lines[3:] = [x for x in lines[3:] if x.get("read")]
        del lines[1:2]
        plays.clear()
        done.stdout = "\n".join(json.dumps(x) for x in [*lines, {**json.loads(done.stdout.splitlines()[1])}])  # fmt: skip
        with (
            unittest.mock.patch.object(C.subprocess, "run", return_value=done),
            unittest.mock.patch.object(C, "Week", Made),
            unittest.mock.patch.object(C, "played", play),
            unittest.mock.patch.object(C.data_home, "history_db", lambda: self.db),
        ):
            C.market("SOL")
        own = [a for a, _ in plays].count(C.ms_of(weeks[0]))
        self.assertEqual(own, 1, "the trade itself, no random one")

    def test_a_trade_runs_on_into_the_next_week_of_its_part_and_never_into_another(self):  # fmt: skip
        """The trader, 23 Dec 2026: "closing is only when hits TP/SL". No trade is closed because its week is over."""
        a, db = C.ms_of("2021-01-04"), sqlite3.connect(":memory:")
        db.execute("CREATE TABLE m1 (pair, t, o, h, l, c)")
        flat = [("SOL", t, 100, 100.2, 99.8, 100) for t in range(a, a + 2 * C.WEEK, 60000)]  # fmt: skip
        hit = a + C.WEEK + 30 * HOUR
        db.executemany("INSERT INTO m1 VALUES (?,?,?,?,?,?)", [r if r[1] != hit else ("SOL", hit, 100, 105, 100, 100) for r in flat])  # fmt: skip
        order = {"entry": 100.0, "stop": 98.0, "target": 104.0, "r": 2.0}

        def ends(part):
            w = C.Week(db, "SOL", "2021-01-04", part)
            self.assertTrue(all(a <= t < a + C.WEEK for t in w.moments))
            return C.played(w.rows, w.times, a + 100 * HOUR, 1, 100.0, order, w.tick)

        r, end = ends({a, a + C.WEEK})
        self.assertAlmostEqual(r, 2.0)
        self.assertGreaterEqual(end, hit)
        self.assertEqual(ends({a})[0], C.OPEN)

    def test_a_coin_turns_an_order_over_and_keeps_its_r(self):
        o = {"price": 100, "dir": 1, "order": {"entry": 99, "stop": 97, "target": 104, "r": 2.5}}  # fmt: skip
        got = [C.flipped(o, random.Random(i)) for i in range(40)]
        self.assertEqual({x["dir"] for x in got}, {1, -1})
        x = next(x for x in got if x["dir"] == -1)["order"]
        self.assertEqual((x["entry"], x["stop"], x["target"]), (101, 103, 96))

        self.assertEqual({C.flipped(o)["dir"] for _ in range(20)}, {-1}, "without a coin always turned")  # fmt: skip

    def test_at_once_keeps_the_stop_and_the_target_and_counts_its_r_from_the_price(
        self,
    ):
        o = {"price": 100, "dir": 1, "order": {"entry": 98, "stop": 97, "target": 106, "r": 8}}  # fmt: skip
        got = C.at_once(o)["order"]
        self.assertEqual((got["entry"], got["stop"], got["target"], got["r"]), (100, 97, 106, 2))  # fmt: skip
        past = C.at_once({**o, "price": 107})["order"]
        self.assertEqual(past["r"], 0, "price is past the target: no trade")
        down = {"price": 100, "dir": -1, "order": {"entry": 102, "stop": 104, "target": 92, "r": 5}}  # fmt: skip
        self.assertEqual(C.at_once(down)["order"]["r"], 2)


if __name__ == "__main__":
    unittest.main()
