"""The scout on history (docs/simulator-design.md, The backtest, step by step. the old plan (git 118643b9^), phase 8).

A locked setup run on the simulation's markets before the exam's months, from its bar first, the history's stamp
recorded. Its trades and its report known from the made up history's answer key. Run twice it is computed once, a run
stopped half way picks up where it was, a lost market is said, a newer version makes the report out of date.
Run with: npm run test:server"""

import json
import os
import shutil
import sqlite3
import subprocess
import tempfile
import time
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_check as TK

import simulator_courses as C
import simulator_scout as B

HERE = os.path.dirname(os.path.abspath(__file__))
SWEPT = {"tf": "5m", "fact": "taken", "where": {"key": "Asia", "side": "low"}}
# the planted sweep of tests/scout.test.js: its trades fill at the evening's open away and reach their target the next morning
SETUP = {
    "side": "long",
    "bind": {"windows": ["London", "Out1"], "weekdays": [1, 2, 3, 4, 5]},
    "steps": [
        {
            "checks": [
                {"ref": {"fact": "session"}, "is": "London"},
                {"ref": SWEPT, "exists": True},
            ],
            "keep": {"swept": SWEPT},
        },
        {
            "checks": [
                {
                    "ref": {
                        "tf": "5m",
                        "fact": "taken",
                        "where": {"key": "Asia", "side": "high"},
                    },
                    "exists": True,
                }
            ],
            "wait": 60,
        },
    ],
    "entry": {"ref": {"kept": "swept", "field": "price"}, "pct": 0.25},
    "stop": {"ref": {"kept": "swept", "field": "price"}, "pct": -0.1},
    "target": {"r": 0.5},
    "cancel": [],
}


def started_alone(args):
    """A child in its own session, as the scout starts a run: on macOS and Linux stop kills its group, never the runner's."""
    p = subprocess.Popen(args, start_new_session=True)
    if os.name != "nt" and os.getpgid(p.pid) == os.getpgrp():
        p.kill()
        raise AssertionError("the child shares the test runner's group")
    return p


class ScoutBase(TK.CheckBase):
    def setUp(self):
        super().setUp()
        self.saved_few = B.TOO_FEW
        B.TOO_FEW = 3  # the made up history holds a handful of trades a market
        shutil.rmtree(
            B.home(), ignore_errors=True
        )  # each test's runs its own: nothing kept from the one before
        with B._lock:
            B._jobs.clear()

    def tearDown(self):
        B.TOO_FEW = self.saved_few
        super().tearDown()

    def planted(self):
        """A locked setup whose version 2 is the planted sweep, written as the lock writes it: its id."""
        sid, _ = self.locked()
        C._write(
            self.c["id"],
            "planted",
            "setup.locked",
            {
                "setup": sid,
                "fingerprint": "planted00000001",
                "conditions": SETUP,
                "words": "The planted sweep.",
                "checked_on": {},
                "versions": {},
            },
        )
        return sid

    def backtest(self, sid):
        return next(s for s in self.how()["setups"] if s["id"] == sid)["backtest"]

    def wait_done(self, sid, limit=180):
        t0 = time.time()
        while time.time() - t0 < limit:
            run = self.backtest(sid)["run"]
            if run and run["state"] == "failed":
                self.fail(run)
            if run and run["state"] == "done":
                return run
            time.sleep(0.5)
        self.fail("the backtest did not end")


class TheRun(ScoutBase):
    def test_its_bar_first_then_every_planted_trade_by_year_market_and_window_his_days_apart(
        self,
    ):
        sid = self.planted()
        st, _, got = self.act(f"/setups/{sid}/backtest", {}, "bt0")
        self.assertEqual((st, self.kind(got)), (409, "bar-first"))
        self.assertEqual(
            self.act(
                f"/setups/{sid}/backtest/bar", {"avg_r": 0.2, "win_rate": 40}, "bar"
            )[0],
            200,
        )
        st, _, got = self.act(f"/setups/{sid}/backtest", {}, "bt1")
        self.assertEqual(st, 202, got)
        run = self.wait_done(sid)
        rep = run["report"]
        # BTC is the market with readable days, from the dealt day on: every taken day of it from then is a trade
        dealt = TK.TC.TH.TD.TP.date_of(
            [
                d
                for d in self.known["days"]
                if d["coin"] == "BTC" and d["kind"] == "taken"
            ][1]
        )
        taken = [
            d
            for d in self.known["days"]
            if d["coin"] == "BTC"
            and d["kind"] == "taken"
            and TK.TC.TH.TD.TP.date_of(d) >= dealt
        ]
        self.assertEqual((rep["markets"], rep["whole"]["n"]), (1, len(taken)))
        self.assertEqual(
            rep["whole"]["win_rate"], 100.0, "every one reaches its target"
        )
        self.assertEqual(sorted(rep["by_year"]), ["2024"])
        self.assertEqual(sorted(rep["by_window"]), ["Out1"])
        self.assertEqual(rep["by_market"]["BTC"]["n"], len(taken))
        self.assertTrue(
            rep["his_days"]["too_few"],
            "his one dealt day: apart, and too few for a number",
        )
        self.assertEqual(rep["his_days"]["n"], 1)
        self.assertEqual(rep["lost"], [])
        self.assertTrue(rep["chance"]["sets"] > 0)
        self.assertEqual((run["version"], run["out_of_date"]), (2, False))

    def test_the_same_locked_setup_on_the_same_history_is_computed_once(self):
        sid = self.planted()
        self.act(f"/setups/{sid}/backtest/bar", {"avg_r": 0, "win_rate": 0}, "bar")
        self.act(f"/setups/{sid}/backtest", {}, "bt1")
        run = self.wait_done(sid)
        out = os.path.join(B.home(), run["report"]["run"])
        before = os.path.getmtime(os.path.join(out, "BTC.json"))
        st, _, got = self.act(f"/setups/{sid}/backtest", {}, "bt2")
        self.assertEqual(st, 202, got)
        self.assertEqual(self.backtest(sid)["run"]["state"], "done", "nothing to run")
        self.assertEqual(os.path.getmtime(os.path.join(out, "BTC.json")), before)

    def test_a_newer_version_makes_the_report_out_of_date(self):
        sid = self.planted()
        self.act(f"/setups/{sid}/backtest/bar", {"avg_r": 0, "win_rate": 0}, "bar")
        self.act(f"/setups/{sid}/backtest", {}, "bt1")
        self.wait_done(sid)
        C._write(
            self.c["id"],
            "v3",
            "setup.locked",
            {
                "setup": sid,
                "fingerprint": "planted00000003",
                "conditions": {**SETUP, "target": {"r": 1}},
                "words": "x",
                "checked_on": {},
                "versions": {},
            },
        )
        self.assertIs(self.backtest(sid)["run"]["out_of_date"], True)

    def test_an_unlocked_setup_is_never_backtested_and_its_bar_is_checked(self):
        sid, _ = self.setup_ready()
        st, _, got = self.act(f"/setups/{sid}/backtest", {}, "bt")
        self.assertEqual((st, self.kind(got)), (409, "setup-not-locked"))
        self.settle(sid)
        self.assertEqual(self.act(f"/setups/{sid}/lock", {}, "lock1")[0], 200)
        st, _, got = self.act(
            f"/setups/{sid}/backtest/bar", {"avg_r": "x", "win_rate": 40}, "bad"
        )
        self.assertEqual((st, self.kind(got)), (422, "invalid"))


class StampAndPickUp(unittest.TestCase):
    def test_a_minute_added_to_the_history_makes_a_new_stamp_and_a_new_run(self):
        d = tempfile.mkdtemp()
        try:
            db = os.path.join(d, "h.sqlite")
            con = sqlite3.connect(db)
            con.execute(
                "CREATE TABLE m1 (pair TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL, v REAL)"
            )
            con.executemany(
                "INSERT INTO m1 VALUES ('BTC', ?, 1, 1, 1, 1, 1)",
                [(t * 60000,) for t in range(100)],
            )
            con.commit()
            saved = os.environ.get("NEXUS_KRAKEN_DB")
            os.environ["NEXUS_KRAKEN_DB"] = db
            try:
                sp = {"BTC": (0, 200 * 60000)}
                a = B.stamp(sp, "2024-03-01")
                con.execute(
                    "INSERT INTO m1 VALUES ('BTC', ?, 1, 1, 1, 1, 1)", (150 * 60000,)
                )
                con.commit()
                b = B.stamp(sp, "2024-03-01")
            finally:
                con.close()
                os.environ.pop(
                    "NEXUS_KRAKEN_DB"
                ) if saved is None else os.environ.__setitem__("NEXUS_KRAKEN_DB", saved)
            self.assertEqual((a["minutes"]["BTC"], b["minutes"]["BTC"]), (100, 101))
            self.assertNotEqual(B.run_id("fp", a), B.run_id("fp", b))
        finally:
            shutil.rmtree(d, ignore_errors=True)

    def test_a_run_stopped_half_way_picks_up_where_it_was_and_a_lost_market_is_said(
        self,
    ):
        d = tempfile.mkdtemp()
        try:
            out = os.path.join(d, "run")
            os.makedirs(out)
            done = {
                "coin": "BTC",
                "trades": [],
                "formings": 0,
                "days": 1,
                "sets": {"done": 0, "sums": [], "counts": []},
            }
            with open(os.path.join(out, "BTC.json"), "w", encoding="utf-8") as f:
                json.dump(done, f)
            # its own small history: the run never opens the machine's
            db = os.path.join(d, "h.sqlite")
            con = sqlite3.connect(db)
            con.execute(
                "CREATE TABLE m1 (pair TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL, v REAL)"
            )
            con.executemany(
                "INSERT INTO m1 VALUES (?, ?, 1, 1, 1, 1, 1)",
                [(k, t * 60000) for k in ("BTC", "ETH") for t in range(10)],
            )
            con.commit()
            con.close()
            job = {
                "setup": {"side": "long"},
                "markets": [
                    {"coin": "BTC", "from": 0, "to": 1},
                    {"coin": "ETH", "from": 0, "to": 1},
                ],
                "sets": 1,
                "seed": 1,
                "budget": 10,
                "out": out,
                "floor": 0,
                "size": 1,
            }
            p = subprocess.run(
                [
                    "node",
                    "--no-warnings",
                    os.path.join(HERE, "..", "tools", "scout-run.js"),
                ],
                input=json.dumps(job),
                env={**os.environ, "NEXUS_KRAKEN_DB": db},
                capture_output=True,
                text=True,
                timeout=120,
            )
            lines = [json.loads(x) for x in p.stdout.splitlines() if x.strip()]
            self.assertEqual(
                [(x["coin"], x["done"], x["of"]) for x in lines],
                [("ETH", 2, 2)],
                "BTC was done: only ETH runs",
            )
            self.assertFalse(
                lines[0]["ok"],
                "a setup the reader refuses: the market is lost, and said",
            )
            self.assertTrue(os.path.exists(os.path.join(out, "ETH.error.json")))
            saved = B.home
            B.home = lambda: d
            try:
                rep = B.report({"rounds": {}}, "s1", "run", 1)
            finally:
                B.home = saved
            self.assertEqual([x["market"] for x in rep["lost"]], ["ETH"])
            self.assertTrue(rep["whole"]["too_few"])
        finally:
            shutil.rmtree(d, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()


class Stress(unittest.TestCase):
    def test_fifty_thousand_trades_counted_every_one_listed_the_newest_inside_its_budget(
        self,
    ):
        d = tempfile.mkdtemp()
        try:
            out = os.path.join(d, "big")
            os.makedirs(out)
            day = 86400000
            trades = [
                {
                    "formed": 1704067200000 + i * 3600000,
                    "filled": 1704067200000 + i * 3600000 + 60000,
                    "side": "long",
                    "entry": 1,
                    "stop": 0.9,
                    "target": 1.2,
                    "exit": "target" if i % 3 else "stop",
                    "R": 2.0 if i % 3 else -1.0,
                    "at": 0,
                    "mins": 5,
                    "year": 2024 + i // 20000,
                    "window": "London",
                }
                for i in range(50000)
            ]
            with open(os.path.join(out, "BTC.json"), "w", encoding="utf-8") as f:
                json.dump(
                    {
                        "coin": "BTC",
                        "trades": trades,
                        "formings": 50000,
                        "days": 2000,
                        "sets": {
                            "done": 10,
                            "sums": [0.0] * 10,
                            "counts": [50000] * 10,
                        },
                    },
                    f,
                )
            saved = B.home
            B.home = lambda: d
            try:
                t0 = time.perf_counter()
                rep = B.report({"rounds": {}}, "s1", "big", 1)
                ms = (time.perf_counter() - t0) * 1000
                t1 = time.perf_counter()
                B.report({"rounds": {}}, "s1", "big", 1)
                again = (time.perf_counter() - t1) * 1000
            finally:
                B.home = saved
            self.assertEqual(
                (rep["whole"]["n"], rep["trades"], len(rep["newest"])),
                (50000, 50000, 50),
            )
            self.assertEqual(
                rep["newest"][0]["formed"], trades[-1]["formed"], "the newest first"
            )
            self.assertEqual(sorted(rep["by_year"]), ["2024", "2025", "2026"])
            self.assertLess(ms, 3000, f"read in {ms:.0f} ms")
            self.assertLess(
                again, 50, f"read again from what it kept in {again:.0f} ms"
            )
            del day
        finally:
            shutil.rmtree(d, ignore_errors=True)

    def test_a_run_stopped_half_way_says_so_and_its_process_ends(self):
        p = started_alone(["python", "-c", "import time; time.sleep(60)"])
        with B._lock:
            B._jobs["r-stop"] = {"state": "running", "done": 2, "of": 5, "proc": p}
        try:
            self.assertTrue(B.stop("r-stop"))
            p.wait(timeout=10)
            self.assertIsNotNone(p.returncode, "its process ended")
            self.assertEqual(B._jobs["r-stop"]["state"], "stopped")
            self.assertFalse(B.stop("r-stop"), "nothing to stop twice")
        finally:
            B._jobs.pop("r-stop", None)
            if p.poll() is None:
                p.kill()


class ReviewOne(ScoutBase):
    """The fresh review of phase 8: each finding with its test."""

    def test_a_run_keeps_its_id_the_next_day_and_the_bar_it_ran_under(self):
        sid = self.planted()
        self.act(f"/setups/{sid}/backtest/bar", {"avg_r": 0.1, "win_rate": 30}, "bar1")
        self.act(f"/setups/{sid}/backtest", {}, "bt1")
        run = self.wait_done(sid)
        self.act(f"/setups/{sid}/backtest/bar", {"avg_r": 0.5, "win_rate": 60}, "bar2")
        self.assertEqual(
            self.backtest(sid)["run"]["bar"]["avg_r"],
            0.1,
            "the bar it ran under, never the later one",
        )
        import simulator_rounds as S

        S.TODAY = lambda: (
            "2025-04-15"
        )  # weeks later: the exam's dates were written at the lock
        st, _, got = self.act(f"/setups/{sid}/backtest", {}, "bt2")
        self.assertEqual(st, 202, got)
        again = self.backtest(sid)["run"]
        self.assertEqual(
            (again["report"]["run"], again["state"]), (run["report"]["run"], "done")
        )

    def test_a_run_whose_process_still_runs_is_never_started_beside_it(self):
        sid = self.planted()
        self.act(f"/setups/{sid}/backtest/bar", {"avg_r": 0, "win_rate": 0}, "bar")
        self.act(f"/setups/{sid}/backtest", {}, "bt1")
        rid = self.wait_done(sid)["report"]["run"]
        out = os.path.join(B.home(), rid)
        os.remove(
            os.path.join(out, "done")
        )  # as if a server restart left it half way, its process alive
        with open(os.path.join(out, "run.pid"), "w", encoding="utf-8") as f:
            f.write(str(os.getpid()))
        st, _, got = self.act(f"/setups/{sid}/backtest", {}, "bt2")
        self.assertEqual((st, self.kind(got)), (409, "backtest-running"))

    def test_done_waits_for_every_market_a_lost_one_is_run_again(self):
        d = tempfile.mkdtemp()
        try:
            with open(os.path.join(d, "BTC.json"), "w", encoding="utf-8") as f:
                f.write("{}")
            with open(os.path.join(d, "ETH.error.json"), "w", encoding="utf-8") as f:
                f.write("{}")
            B.finish(d)
            self.assertFalse(
                os.path.exists(os.path.join(d, "done")), "ETH was lost: not done"
            )
            os.remove(os.path.join(d, "ETH.error.json"))
            B.finish(d)
            self.assertTrue(os.path.exists(os.path.join(d, "done")))
        finally:
            shutil.rmtree(d, ignore_errors=True)

    def test_stop_ends_the_run_and_every_worker_it_started(self):
        d = tempfile.mkdtemp()
        try:
            child = os.path.join(d, "child.pid")
            code = f"import subprocess, sys, time; p = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(60)']); open(r'{child}', 'w').write(str(p.pid)); time.sleep(60)"
            p = started_alone(["python", "-c", code])
            t0 = time.time()
            while not os.path.exists(child) and time.time() - t0 < 20:
                time.sleep(0.1)
            kid = int(open(child, encoding="utf-8").read())
            with B._lock:
                B._jobs["r-tree"] = {"state": "running", "done": 0, "of": 2, "proc": p}
            self.assertTrue(B.stop("r-tree"))
            p.wait(timeout=10)
            t0 = time.time()
            while B.alive(kid) and time.time() - t0 < 10:
                time.sleep(0.2)
            self.assertFalse(B.alive(kid), "its worker ended too")
        finally:
            B._jobs.pop("r-tree", None)
            shutil.rmtree(d, ignore_errors=True)


class AYear(unittest.TestCase):
    def test_each_cell_counts_its_trades_over_its_own_years(self):
        d = tempfile.mkdtemp()
        try:
            out = os.path.join(d, "two")
            os.makedirs(out)
            t2021 = 1609459200000 + 30 * 86400000  # in 2021
            trades = [
                {
                    "formed": t2021 + i * 3600000,
                    "filled": t2021 + i * 3600000,
                    "side": "long",
                    "entry": 1,
                    "stop": 0.9,
                    "target": 1.2,
                    "exit": "target",
                    "R": 2.0,
                    "at": 0,
                    "mins": 1,
                    "year": 2021,
                    "window": "London",
                }
                for i in range(60)
            ]
            three = {"2021": 365, "2022": 365, "2023": 365}
            for coin, ts in (("BTC", trades), ("ETH", [])):
                with open(
                    os.path.join(out, f"{coin}.json"), "w", encoding="utf-8"
                ) as f:
                    json.dump(
                        {
                            "coin": coin,
                            "trades": ts,
                            "formings": len(ts),
                            "days": 1095,
                            "daysByYear": three,
                            "sets": {"done": 0, "sums": [], "counts": []},
                        },
                        f,
                    )
            saved = B.home
            B.home = lambda: d
            try:
                rep = B.report({"rounds": {}}, "s1", "two", 1)
            finally:
                B.home = saved
            self.assertEqual(
                rep["by_year"]["2021"]["a_year"],
                60.0,
                "a year's cell: its trades over that year",
            )
            self.assertEqual(
                rep["by_market"]["BTC"]["a_year"],
                20.0,
                "a market's: over its own three years",
            )
            self.assertEqual(
                rep["whole"]["a_year"],
                20.0,
                "the whole setup: over the span, never the markets' years summed",
            )
        finally:
            shutil.rmtree(d, ignore_errors=True)


class OwnGroup(unittest.TestCase):
    """On macOS and Linux a stopped run's group is killed: the server must never be in it."""

    def test_a_run_starts_in_its_own_session(self):
        got = {}

        class Started(Exception):
            pass

        def fake(args, **kw):
            got.update(kw)
            raise Started

        saved = B.subprocess.Popen
        B.subprocess.Popen = fake
        rid = "abcdef0123456789"
        try:
            with self.assertRaises(Started):
                B._start(rid, {"side": "long"}, {"BTC": (0, 1)})
        finally:
            B.subprocess.Popen = saved
            shutil.rmtree(os.path.join(B.home(), rid), ignore_errors=True)
        self.assertIs(got.get("start_new_session"), True, got)

    def test_a_process_in_the_servers_group_is_killed_alone_never_the_group(self):
        calls = []
        own = 4242
        fakes = {
            "getpgrp": lambda: own,
            "getpgid": lambda pid: own if pid == 7 else 900,
            "killpg": lambda g, s: calls.append(("group", g)),
            "kill": lambda pid, s: calls.append(("one", pid)),
        }
        saved = {k: getattr(B.os, k, None) for k in fakes}
        for k, f in fakes.items():
            setattr(B.os, k, f)
        try:
            B.kill_group(7)  # started in the server's group
            B.kill_group(8)  # started in its own
        finally:
            for k, f in saved.items():
                if f is None:
                    delattr(B.os, k)
                else:
                    setattr(B.os, k, f)
        self.assertEqual(calls, [("one", 7), ("group", 900)])

    def test_the_stop_tests_start_their_child_in_its_own_session(self):
        got = {}

        class Started:
            pid = 1

        def fake(args, **kw):
            got.update(kw)
            return Started()

        saved = (
            subprocess.Popen,
            getattr(os, "getpgid", None),
            getattr(os, "getpgrp", None),
        )
        subprocess.Popen = fake
        os.getpgid, os.getpgrp = (lambda pid: 2), (lambda: 3)
        try:
            started_alone(["python", "-c", "pass"])
        finally:
            subprocess.Popen = saved[0]
            for k, f in (("getpgid", saved[1]), ("getpgrp", saved[2])):
                if f is None:
                    delattr(os, k)
                else:
                    setattr(os, k, f)
        self.assertIs(got.get("start_new_session"), True, got)
