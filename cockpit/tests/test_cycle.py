"""The cycle's parts that had no test (D166, the trader, 2026-10-20: "we cannot have parts that are not stress tested and not
have test ... reliable no matter what the setups change"): the system gate (one trade per take, one per coin, the bar in every
year, a setup with no trade never joins), its apply (never an empty detector), the routes the cycle runs on (the detector's
status the top bar reads, the 1m check of a closed trade, the nightly refresh, a setup's change tested and applied as a
version) and a forming row's plan (no position). Run with: npm run test:server"""

import pathlib
import json
import os
import subprocess
import sys
import tempfile
import time
import unittest

import test_server as base  # the shared server setup (never the real cockpit/data)

server = base.server
lab_store = server.lab_store


def dump_file(obj, path):
    """D180: a JSON file written and closed (no ResourceWarning, never read back before it is flushed)."""
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f)


HERE = os.path.dirname(os.path.abspath(__file__))
IMPROVE = os.path.join(HERE, "..", "research", "autopsy", "05_improve")
sys.path.insert(0, IMPROVE)
import system_gate as G  # noqa: E402

YEAR = G.YEAR
END = 1792000000000
M = 60000


def trades(key, n, win, coin="BTC", start=0):
    """n trades of a setup over the four years before END, the first win share winning (1.5R) and the rest losing (-1R)."""
    out = []
    for i in range(n):
        at = END - int((i + 0.5) * (4 * YEAR - 10 * M) / n) - start
        out.append(
            {
                "coin": coin,
                "orderAt": at,
                "take": (coin, at),
                "R": 1.5 if (i % 20) < win * 20 else -1.0,
                "key": key,
                "family": key,
                "side": 1,
                "exitAt": at + M,
            }
        )
    return out


class Gate(unittest.TestCase):
    def test_a_backtest_trades_tag_is_its_setups_key(self):
        self.assertEqual(
            G.trade_key("found|BTC|1|1|a3"), "c3"
        )  # base C's a1..a5 are the setups C1..C5 (D165)
        self.assertEqual(G.trade_key("found|BTC|1|1|L80"), "l80")
        self.assertEqual(G.trade_key("found|BTC|1|1|l80v1"), "l80v1")

    def test_the_bar_holds_in_every_year_or_the_system_fails(self):
        good = trades("a", 400, 0.70)
        self.assertTrue(G.judge(good, END, 0.62)["ok"])
        # the same trades, but the last year loses: 70 percent overall is not enough
        bad = [
            dict(x, R=-1.0) if x["orderAt"] > END - YEAR and i % 2 else x
            for i, x in enumerate(good)
        ]
        j = G.judge(bad, END, 0.62)
        self.assertFalse(j["ok"])
        self.assertLess(j["years"][-1][1], 0.62)
        self.assertFalse(
            G.judge(trades("a", 100, 0.9), END, 0.62)["ok"]
        )  # under 120 trades proves nothing

    def test_one_trade_per_take_the_better_ranked_reading_and_one_per_coin_at_a_time(
        self,
    ):
        a = {
            "coin": "BTC",
            "orderAt": 10,
            "take": ("BTC", 10),
            "R": 1.5,
            "key": "a",
            "exitAt": 100,
        }
        b = dict(a, key="b", R=-1.0)  # the same take, read by b
        later = dict(
            a, orderAt=50, take=("BTC", 50), key="b"
        )  # BTC's trade still runs: skipped
        free = dict(a, coin="ETH", orderAt=50, take=("ETH", 50), key="b")
        setups = {"a": {"n": 10, "win": 0.7}, "b": {"n": 10, "win": 0.6}}
        rank = lambda x: {"a": 1, "b": 2}[x["key"]]  # noqa: E731
        got = G.system_of([b, a, later, free], {"a", "b"}, setups, rank)
        self.assertEqual(
            [(x["coin"], x["key"], x["orderAt"]) for x in got],
            [("BTC", "a", 10), ("ETH", "b", 50)],
        )

    def test_the_gate_adds_while_the_system_holds_drops_the_weakest_and_never_adds_a_setup_without_trades(
        self,
    ):
        rows = (
            trades("a", 400, 0.70, "BTC")
            + trades("d", 400, 0.65, "ETH", start=7 * M)
            + trades("b", 400, 0.40, "SOL", start=3 * M)
        )
        setups = {
            "a": {"n": 400, "win": 0.70},
            "d": {"n": 400, "win": 0.65},
            "b": {"n": 400, "win": 0.40},
            "c": {"n": 300, "win": 0.75},
        }
        rank = lambda x: {"a": 1, "c": 2, "d": 3, "b": 4}[x["key"]]  # noqa: E731
        keep, added, dropped, start, final = G.grow(
            rows, setups, rank, END, {"a"}, ["c", "d", "b"], 0.62
        )
        self.assertEqual(
            (sorted(keep), added, dropped), (["a", "d"], ["d"], [])
        )  # c has no trade, b pulls it under
        self.assertTrue(final["ok"])
        self.assertGreaterEqual(min(w for _, w in final["years"]), 0.62)
        keep, added, dropped, start, final = G.grow(
            rows, setups, rank, END, {"a", "b"}, ["d"], 0.62
        )
        self.assertEqual(
            (dropped, sorted(keep)), (["b"], ["a", "d"])
        )  # a start under the bar loses its weakest first


class Apply(unittest.TestCase):
    def run_apply(self, gate):
        d = tempfile.mkdtemp(prefix="nexus-apply-")
        dump_file(
            {
                "setups": [
                    {"key": "L1", "name": "Fam one, x", "win": 0.7, "n": 200},
                    {"key": "C2", "name": "Fam two, y", "win": 0.65, "n": 150},
                    {"key": "L9", "name": "Fam nine, z", "win": 0.6, "n": 120},
                ]
            },
            os.path.join(d, "pool.json"),
        )
        dump_file(
            [
                {"id": "found|BTC|1|1|L1", "result": {"R": 1.5}},
                {"id": "found|ETH|2|1|a2", "result": {"R": -1}},
                {"id": "found|SOL|3|1|L9", "result": {"R": 1.5}},
            ],
            os.path.join(d, "pool-found.json"),
        )
        dump_file({"setups": [{"key": "OLD"}]}, os.path.join(d, "setups.json"))
        dump_file(gate, os.path.join(d, "gate.json"))
        r = subprocess.run(
            [
                sys.executable,
                os.path.join(IMPROVE, "apply_gate.py"),
                os.path.join(d, "gate.json"),
                "--setups",
                os.path.join(d, "pool.json"),
                "--found",
                os.path.join(d, "pool-found.json"),
            ],
            env={**os.environ, "NEXUS_SETUPS_DIR": d},
            capture_output=True,
            text=True,
            timeout=60,
        )
        return d, r

    def test_apply_writes_the_kept_setups_and_their_trades_and_keeps_the_files_before(
        self,
    ):
        d, r = self.run_apply(
            {"keep": ["L1", "C2"], "system": {"win": 0.66, "ok": True, "years": []}}
        )
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(
            [
                s["key"]
                for s in json.loads(
                    pathlib.Path(os.path.join(d, "setups.json")).read_text(
                        encoding="utf-8"
                    )
                )["setups"]
            ],
            ["L1", "C2"],
        )
        self.assertEqual(
            sorted(
                t["id"]
                for t in json.loads(
                    pathlib.Path(os.path.join(d, "found.json")).read_text(
                        encoding="utf-8"
                    )
                )
            ),
            ["found|BTC|1|1|L1", "found|ETH|2|1|a2"],
        )
        self.assertEqual(
            json.loads(
                pathlib.Path(os.path.join(d, "setups-before.json")).read_text(
                    encoding="utf-8"
                )
            )["setups"],
            [{"key": "OLD"}],
        )

    def test_a_gate_that_kept_nothing_or_failed_never_replaces_the_running_setups(self):
        for gate in (
            {"keep": [], "system": {"win": 0, "ok": True, "years": []}},
            {"keep": ["L1"], "system": {"win": 0.5, "ok": False, "years": []}},
        ):
            d, r = self.run_apply(gate)
            self.assertNotEqual(r.returncode, 0)
            self.assertIn("the running setups stay", r.stderr)
            self.assertEqual(
                json.loads(
                    pathlib.Path(os.path.join(d, "setups.json")).read_text(
                        encoding="utf-8"
                    )
                )["setups"],
                [{"key": "OLD"}],
            )


FAKE_VERSION = r"""
import json, sys, time
what, key = sys.argv[1], sys.argv[2]
if key == "BAD":
    raise SystemExit(json.dumps({"error": "this change does not pass the criteria and beat the setup as it stands"}))
if key == "SLOW":
    time.sleep(2)
print("reading the base")
print(json.dumps({"key": key + "v1", "from": key} if what == "apply" else {"asItStands": {"win": 0.61}, "changes": [{"change": sys.argv[3], "better": True}]}))
"""


class Routes(base.ServerCase):
    def setUp(self):
        super().setUp()
        self.saved = (
            server.DETECTOR,
            server.REFRESHER,
            server.MAKE_VERSION,
            server.IMPORT_FOUND,
            server.minutes_of,
        )
        d = tempfile.mkdtemp(prefix="nexus-cycle-")
        server.MAKE_VERSION = os.path.join(d, "make_version.py")
        pathlib.Path(server.MAKE_VERSION).write_text(FAKE_VERSION, encoding="utf-8")
        self.imp = os.path.join(d, "import.js")
        pathlib.Path(self.imp).write_text(
            "process.exit(process.env.FAKE_IMPORT_FAIL === '1' ? 1 : 0)",
            encoding="utf-8",
        )
        server.IMPORT_FOUND = self.imp
        self.dir = server.LAB_DIR
        os.makedirs(self.dir, exist_ok=True)
        for f in os.listdir(self.dir):
            if f.endswith((".json", ".jsonl")):
                os.remove(os.path.join(self.dir, f))

    def tearDown(self):
        (
            server.DETECTOR,
            server.REFRESHER,
            server.MAKE_VERSION,
            server.IMPORT_FOUND,
            server.minutes_of,
        ) = self.saved
        os.environ.pop("FAKE_IMPORT_FAIL", None)

    def test_the_detectors_status_is_what_the_top_bar_reads(self):
        server.DETECTOR = None
        code, got = self.api.call("GET", "/api/live/status")
        self.assertEqual((code, got["detector"]), (200, False))

        class Det:
            def status(self):
                return {
                    "lastRunAt": 123,
                    "catchingUp": False,
                    "lastError": "the candles could not be read",
                    "behind": False,
                }

        server.DETECTOR = Det()
        code, got = self.api.call("GET", "/api/live/status")
        self.assertEqual(
            (got["detector"], got["lastRunAt"], got["lastError"]),
            (True, 123, "the candles could not be read"),
        )

    def test_a_closed_trade_is_checked_on_its_minutes(self):
        AT = 1791099300000
        f = {
            "id": "live|SOL|autopsy|L1|1|-1",
            "coin": "SOL",
            "tf": "5m",
            "side": -1,
            "kz": "London",
            "setup": "After London: London high or low reversal, 5m entry",
            "orderAt": AT,
            "entry": 100.0,
            "stop": 101.0,
            "target": 98.5,
            "facts": [],
            "live": {"state": "closed", "since": AT},
            "result": {"exit": "target", "R": 1.5, "at": AT + 2 * M},
        }
        lab_store.import_findings(self.dir, [f], source="live")
        server.minutes_of = lambda coin, a, b: [
            [AT, 100, 100.4, 99.6, 100, 1],
            [AT + M, 100, 100.2, 99.9, 100, 1],
            [AT + 2 * M, 100, 100.1, 98.4, 98.6, 1],
        ]
        code, got = self.api.call("GET", "/api/lab/findings/check?id=" + f["id"])
        self.assertEqual(
            (code, got["exit"], got["at"], got["agrees"]),
            (200, "target", AT + 2 * M, True),
        )
        server.minutes_of = lambda coin, a, b: [
            [AT, 100, 101.2, 99.6, 100, 1]
        ]  # the stop came first: the record disagrees
        code, got = self.api.call("GET", "/api/lab/findings/check?id=" + f["id"])
        self.assertEqual((got["exit"], got["agrees"]), ("stop", False))
        code, _ = self.api.call("GET", "/api/lab/findings/check?id=nope")
        self.assertEqual(code, 404)

    def test_the_nightly_refresh_says_its_state_and_runs_only_on_the_server_that_keeps_the_data(
        self,
    ):
        server.REFRESHER = None
        self.assertEqual(
            self.api.call("GET", "/api/backtest/refresh")[1],
            {"on": False, "running": False},
        )
        self.assertEqual(self.api.call("POST", "/api/backtest/refresh", {})[0], 409)
        asked = []

        class Ref:
            def status(self):
                return {"running": False, "last": {"ok": True}}

            def start_now(self, dry=False):
                asked.append(dry)
                return True

        server.REFRESHER = Ref()
        self.assertEqual(self.api.call("GET", "/api/backtest/refresh")[1]["on"], True)
        self.assertEqual(
            self.api.call("POST", "/api/backtest/refresh", {"dry": True}),
            (200, {"started": True}),
        )
        self.assertEqual(asked, [True])

    def test_a_setups_change_is_tested_and_applied_and_a_refusal_is_said_in_words(self):
        code, got = self.api.call(
            "POST", "/api/setups/test", {"key": "L80", "change": "stop past the zone"}
        )
        self.assertEqual((code, got["changes"][0]["better"]), (200, True))
        code, got = self.api.call(
            "POST", "/api/setups/apply", {"key": "BAD", "change": "x"}
        )
        self.assertEqual(code, 400)
        self.assertEqual(
            got["message"] if "message" in got else got.get("error"),
            "this change does not pass the criteria and beat the setup as it stands",
        )
        self.assertEqual(
            self.api.call("POST", "/api/setups/test", {"key": "L80"})[0], 400
        )
        code, got = self.api.call(
            "POST", "/api/setups/apply", {"key": "L80", "change": "stop past the zone"}
        )
        self.assertEqual((code, got["key"]), (200, "L80v1"))

    def test_a_version_whose_trades_could_not_reach_the_backtest_list_says_so(self):
        os.environ["FAKE_IMPORT_FAIL"] = "1"
        code, got = self.api.call(
            "POST", "/api/setups/apply", {"key": "L80", "change": "stop past the zone"}
        )
        self.assertEqual(code, 500)
        self.assertIn(
            "Version L80v1 is made and runs, but the Backtest list could not take its trades",
            json.dumps(got),
        )

    def test_one_test_at_a_time(self):
        import threading

        res = {}
        t = threading.Thread(
            target=lambda: res.setdefault(
                "first",
                self.api.call(
                    "POST", "/api/setups/test", {"key": "SLOW", "change": "x"}
                ),
            )
        )
        t.start()
        time.sleep(0.5)
        code, got = self.api.call(
            "POST", "/api/setups/test", {"key": "L80", "change": "x"}
        )
        t.join()
        self.assertEqual(code, 409)
        self.assertEqual(res["first"][0], 200)


class ReviewHistory(base.ServerCase):
    """The review page's history card: a version deleted for good, Claude's new review dismissed (D88, D109)."""

    def setUp(self):
        super().setUp()
        self.dir = server.LAB_DIR

    def test_a_version_is_deleted_and_a_redo_dismissed_the_review_as_it_stands_untouched(
        self,
    ):
        code, got = self.api.call(
            "POST",
            "/api/lab/trades",
            {
                "coin": "ALGO",
                "tf": "5m",
                "side": 1,
                "entryTime": 1789806600000,
                "entry": 0.0968,
                "stop": 0.0955,
                "target": 0.099,
            },
        )
        self.assertEqual(code, 200, got)
        tid = got["trade"]["id"]
        lab_store._change(
            self.dir,
            tid,
            lambda t: dict(
                t,
                versions=[{"n": 1, "story": "one"}, {"n": 2, "story": "two"}],
                redo={"story": "new"},
                gradeWhy="mine",
            ),
            "seeded",
        )
        code, got = self.api.call(
            "POST", "/api/lab/trades/version/delete", {"id": tid, "n": 1}
        )
        self.assertEqual(
            (
                code,
                [v["n"] for v in got["trade"]["versions"]],
                got["trade"]["gradeWhy"],
            ),
            (200, [2], "mine"),
        )
        self.assertEqual(
            self.api.call(
                "POST", "/api/lab/trades/version/delete", {"id": tid, "n": 9}
            )[0],
            400,
        )
        self.assertEqual(
            self.api.call("POST", "/api/lab/trades/version/delete", {"id": tid})[0], 400
        )
        code, got = self.api.call("POST", "/api/lab/trades/redo/dismiss", {"id": tid})
        self.assertEqual(
            (code, got["trade"]["redo"], got["trade"]["gradeWhy"]), (200, None, "mine")
        )
        self.assertNotEqual(
            self.api.call("POST", "/api/lab/trades/redo/dismiss", {"id": "nope"})[0],
            200,
        )


class Plan(unittest.TestCase):
    def test_a_forming_rows_plan_is_its_level_and_the_closes_it_waits_for_never_a_position(
        self,
    ):
        self.assertEqual(
            lab_store._plan(
                {
                    "level": 0.0975,
                    "entry": 0.097,
                    "stop": 0.0978,
                    "target": 0.0958,
                    "need5": 0.0962,
                },
                -1,
            ),
            {"level": 0.0975, "need5": 0.0962},
        )
        self.assertIsNone(lab_store._plan({"entry": 1}, 1))
        self.assertIsNone(lab_store._plan({"level": 1}, 0))


if __name__ == "__main__":
    unittest.main()


def load_self_check():
    import importlib.util

    spec = importlib.util.spec_from_file_location(
        "self_check", os.path.join(HERE, "..", "tools", "self-check.py")
    )
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


class BacktestAgainstForward(unittest.TestCase):
    """D168: the backtest and the forward test are one engine: the Backtest list holds every forward trade of its days."""

    def test_same_trades_pass_a_differing_exit_or_a_missing_trade_is_named(self):
        sc = load_self_check()
        found = [
            {
                "id": "found|BTC|100|1|l1",
                "coin": "BTC",
                "side": 1,
                "orderAt": 100,
                "result": {"exit": "target", "R": 1.5, "at": 400},
            },
            {
                "id": "found|ETH|200|-1|a2",
                "coin": "ETH",
                "side": -1,
                "orderAt": 200,
                "result": {"exit": "stop", "R": -1, "at": 300},
            },
            {
                "id": "found|SOL|900|1|l1",
                "coin": "SOL",
                "side": 1,
                "orderAt": 900,
                "result": {"exit": "stop", "R": -1, "at": 950},
            },
        ]
        fw = [
            {
                "id": "a",
                "key": "l1",
                "coin": "BTC",
                "side": 1,
                "orderAt": 100,
                "exit": "target",
            },
            {
                "id": "b",
                "key": "c2",
                "coin": "ETH",
                "side": -1,
                "orderAt": 200,
                "exit": "target",
            },  # the C tag a2 is the setup C2
            {
                "id": "c",
                "key": "l1",
                "coin": "BTC",
                "side": 1,
                "orderAt": 250,
                "exit": "stop",
            },  # BTC's l1 trade ran: the research skips it
            {
                "id": "d",
                "key": "l1",
                "coin": "SOL",
                "side": 1,
                "orderAt": 500,
                "exit": "stop",
            },  # nothing ran: missing
            {
                "id": "e",
                "key": "l1",
                "coin": "SOL",
                "side": 1,
                "orderAt": 1000,
                "exit": "stop",
            },  # after the backtest's last day
        ]
        got = sc.backtest_vs_forward(found, fw)
        self.assertEqual(
            (got["same"], got["busy"], got["after"], got["missing"]), (1, 1, 1, ["d"])
        )
        self.assertEqual(got["differ"], ["b: forward target, backtest stop"])


class Jobs(unittest.TestCase):
    """D168: the Improve page's three buttons run one at a time, each leaves its line in the history."""

    def setUp(self):
        import backtest_refresh as BR

        self.BR = BR
        self.was = BR.LOCAL
        self.dir = tempfile.mkdtemp(prefix="nexus-jobs-")
        BR.LOCAL = self.dir
        d = tempfile.mkdtemp(prefix="nexus-jobscripts-")
        for name, body in (
            (
                "refresh.py",
                "import json, os, sys, time\ntime.sleep(0.3)\nuse = '--use' in sys.argv\njson.dump({'end': '2026-10-20', 'now': {'win': 0.61}, 'new': {'win': 0.62}, 'usable': not use, 'why': [], 'used': use, 'added': [{'key': 'L1'}], 'dropped': []}, open(os.path.join(%r, 'candidate.json'), 'w'))\n"
                % self.dir,
            ),
            (
                "check.py",
                "import json, os\njson.dump({'ok': True, 'problems': []}, open(os.path.join(%r, 'self-check-last.json'), 'w'))\n"
                % self.dir,
            ),
        ):
            with open(os.path.join(d, name), "w", encoding="utf-8") as f:
                f.write(body)
        self.r = BR.Refresher(d, 8999, fresh=lambda: True, log=lambda *a: None)
        self.r.script, self.r.check_script = (
            os.path.join(d, "refresh.py"),
            os.path.join(d, "check.py"),
        )
        self.r.history_path = os.path.join(self.dir, "improve-history.jsonl")

    def tearDown(self):
        self.BR.LOCAL = self.was

    def wait(self):
        for _ in range(100):
            if not self.r.running:
                return
            time.sleep(0.05)

    def test_one_job_at_a_time_and_each_in_the_history_newest_first(self):
        self.assertTrue(self.r.start_job("backtest"))
        self.assertFalse(self.r.start_job("check"))  # one at a time
        self.assertEqual(self.r.improve_status()["running"], "backtest")
        self.wait()
        self.assertTrue(self.r.start_job("check"))
        self.wait()
        h = self.r.improve_status()["history"]
        self.assertEqual([x["job"] for x in h], ["check", "backtest"])
        self.assertEqual(
            (h[1]["ok"], h[1]["result"]["added"], h[1]["result"]["usable"]),
            (True, 1, True),
        )
        self.assertEqual(h[0]["result"]["ok"], True)
        with self.assertRaises(ValueError):
            self.r.start_job("nope")


class ImproveRoutes(base.ServerCase):
    def test_the_improve_page_reads_its_state_and_use_is_refused_without_a_usable_candidate(
        self,
    ):
        import backtest_refresh as BR

        was, BR.LOCAL = BR.LOCAL, tempfile.mkdtemp(prefix="nexus-improve-")
        saved = server.REFRESHER
        try:
            server.REFRESHER = None
            self.assertEqual(self.api.call("GET", "/api/improve")[1]["on"], False)
            self.assertEqual(
                self.api.call("POST", "/api/improve/run", {"job": "backtest"})[0], 409
            )
            server.REFRESHER = BR.Refresher(
                HERE, 8999, fresh=lambda: True, log=lambda *a: None
            )
            server.REFRESHER.history_path = os.path.join(BR.LOCAL, "h.jsonl")
            code, got = self.api.call("GET", "/api/improve")
            self.assertEqual(
                (code, got["on"], got["running"], got["candidate"]),
                (200, True, None, None),
            )
            self.assertEqual(
                self.api.call("POST", "/api/improve/run", {"job": "x"})[0], 400
            )
            code, got = self.api.call("POST", "/api/improve/run", {"job": "use"})
            self.assertEqual(code, 409)
            self.assertIn("run the backtest first", json.dumps(got))
        finally:
            server.REFRESHER, BR.LOCAL = saved, was


class ForwardRule(unittest.TestCase):
    """D168: a change is used only when every forward winner stays and every forward loser is gone or won."""

    def test_winners_stay_losers_go_or_win_and_trades_the_backtest_never_held_are_counted_not_judged(
        self,
    ):
        import make_version as MV

        def t(coin, at, r):
            return {"coin": coin, "orderAt": at, "side": 1, "result": {"R": r}}

        as_is = [t("BTC", 1, 1.5), t("ETH", 2, -1), t("SOL", 3, -1), t("XRP", 4, 1.5)]
        fw = [
            dict(id=c, coin=c, orderAt=a, side=1, R=r)
            for c, a, r in (
                ("BTC", 1, 1.5),
                ("ETH", 2, -1),
                ("SOL", 3, -1),
                ("XRP", 4, 1.5),
                ("ADA", 9, 1.5),
            )
        ]
        good = [
            t("BTC", 1, 1.5),
            t("SOL", 3, 1.5),
            t("XRP", 4, 1.5),
        ]  # ETH's loss gone, SOL's loss now wins
        got = MV.forward_rule(as_is, good, fw)
        self.assertEqual(
            (
                got["ok"],
                got["judged"],
                got["outside"],
                got["winnersKept"],
                got["losersGone"],
                got["losersWon"],
            ),
            (True, 4, 1, 2, 1, 1),
        )
        bad = [
            t("BTC", 1, -1),
            t("ETH", 2, -1),
            t("XRP", 4, 1.5),
        ]  # BTC's win lost, ETH still loses
        got = MV.forward_rule(as_is, bad, fw)
        self.assertEqual(
            (got["ok"], got["winnersLost"], got["losersStill"]),
            (False, ["BTC"], ["ETH"]),
        )
        self.assertTrue(
            MV.forward_rule(as_is, as_is, fw)["winnersKept"] == 2
        )  # as it stands every winner stays
        newer = MV.forward_rule(
            as_is, good, fw, end=2
        )  # SOL and XRP closed after the research data's last day
        self.assertEqual((newer["ok"], newer["newer"], newer["judged"]), (False, 3, 2))


class NoBash(unittest.TestCase):
    def test_what_the_server_runs_never_calls_bash(self):
        # D168: in the server, `bash` is Windows' WSL, not Git Bash: the first Run the backtest failed on it
        for rel in (
            "tools/refresh-backtest.py",
            "tools/self-check.py",
            "research/autopsy/05_improve/make_version.py",
            "research/autopsy/05_improve/build_found.py",
            "server/backtest_refresh.py",
        ):
            with open(os.path.join(HERE, "..", rel), encoding="utf-8") as f:
                self.assertNotIn('"bash"', f.read(), rel)


class ImproveFromTheLosses(unittest.TestCase):
    """D169: the autopsy says what stood apart at a loss's entry; the forward rule on the research rows keeps every winner and
    lets a loss go or win. On built in rows: improve's base, outcome and facts stand in for the four years."""

    def setUp(self):
        import numpy as np
        import losses as LO

        self.np, self.LO, self.I = np, LO, LO.improve
        n = 40
        rsi = np.array(
            [5 + (i % 4) for i in range(n)], dtype=float
        )  # the winners' RSI 5 to 8
        R = np.array([1.5] * n)
        rsi[1], R[1] = 20.0, -1.0  # the loss: RSI 20, far from the winners'
        rsi[3], R[3] = 6.0, -1.0  # a loss inside the winners' range
        conf = np.array([1000 + 5 * i for i in range(n)], dtype=float)
        X = np.stack([conf, np.ones(n)], axis=1)
        self.B = {
            "X": X,
            "ci": {"confAt": 0, "side": 1},
            "coin": np.zeros(n, dtype=int),
            "feats": {},
        }
        self.saved = (self.I.base_of, self.I.outcome_of, self.I.feats)
        self.I.base_of = lambda b: self.B
        self.I.outcome_of = lambda b, r: (R, np.ones(n, dtype=bool), conf, conf + 60)
        self.I.feats = lambda B, b, ver: (
            ["5m RSI against the trade"],
            [None],
            rsi.reshape(-1, 1),
        )
        at = lambda i: LO.EPOCH + int(conf[i]) * LO.M  # noqa: E731
        self.trades = [
            {"id": "w", "coin": "BTC", "side": 1, "orderAt": at(0), "R": 1.5},
            {"id": "l", "coin": "BTC", "side": 1, "orderAt": at(1), "R": -1.0},
            {"id": "l2", "coin": "BTC", "side": 1, "orderAt": at(3), "R": -1.0},
            {
                "id": "new",
                "coin": "BTC",
                "side": 1,
                "orderAt": at(39) + 86400000,
                "R": -1.0,
            },
        ]

    def tearDown(self):
        self.I.base_of, self.I.outcome_of, self.I.feats = self.saved

    def test_a_forward_trade_is_found_by_its_coin_side_and_minute(self):
        rows = self.LO.locate("L", {"conds": []}, self.trades, ["BTC"])
        self.assertEqual(rows, [0, 1, 3, None])  # the last one is newer than the data

    def test_the_autopsy_says_the_fact_where_a_loss_stands_apart_from_the_winners(self):
        rows = self.LO.locate("L", {"conds": []}, self.trades, ["BTC"])
        got = {
            a["id"]: a for a in self.LO.autopsy("L", {"conds": []}, rows, self.trades)
        }
        self.assertEqual(
            [f["feature"] for f in got["l"]["facts"]], ["5m RSI against the trade"]
        )
        self.assertIn("20", got["l"]["facts"][0]["say"])
        self.assertEqual(
            got["l2"]["facts"], []
        )  # inside the winners' range: nothing stands apart

    def test_the_forward_rule_on_the_rows_keeps_the_winner_and_lets_the_loss_go(self):
        rows = self.LO.locate("L", {"conds": []}, self.trades, ["BTC"])
        keep = {
            "conds": [
                {"feature": "5m RSI against the trade", "op": "<=", "value": 10.0}
            ]
        }
        got = self.LO.forward_rule_rows("L", keep, rows, self.trades)
        self.assertEqual(
            (got["winnersKept"], got["losersGone"], got["losersStill"], got["outside"]),
            (1, 1, ["l2"], 1),
        )
        self.assertFalse(got["ok"])  # l2 still loses under it
        drop_winner = {
            "conds": [{"feature": "5m RSI against the trade", "op": ">", "value": 10.0}]
        }
        self.assertEqual(
            self.LO.forward_rule_rows("L", drop_winner, rows, self.trades)[
                "winnersLost"
            ],
            ["w"],
        )

    def test_a_rule_that_takes_no_row_is_no_trade_not_a_crash(self):
        none = {
            "conds": [{"feature": "5m RSI against the trade", "op": ">", "value": 99.0}]
        }
        got = self.LO.judge("L", none)
        self.assertEqual((got["n"], got["ok"]), (0, False))


FAKE_PROPOSAL = r"""
import json, sys
what, key = sys.argv[1], sys.argv[2]
if what == "apply-proposal":
    if key == "BAD":
        raise SystemExit(json.dumps({"error": "not used: 1 forward winners would be lost and 0 forward losses would still lose"}))
    print(json.dumps({"key": key + "v1", "from": key, "kind": "condition", "change": "with: x", "n": 130, "win": 0.66, "trades": 130}))
"""


class UseAProposal(base.ServerCase):
    def setUp(self):
        super().setUp()
        import backtest_refresh as BR

        self.BR = BR
        self.saved = (server.MAKE_VERSION, server.IMPORT_FOUND, BR.LOCAL)
        d = tempfile.mkdtemp(prefix="nexus-prop-")
        server.MAKE_VERSION = os.path.join(d, "mv.py")
        with open(server.MAKE_VERSION, "w", encoding="utf-8") as f:
            f.write(FAKE_PROPOSAL)
        server.IMPORT_FOUND = os.path.join(d, "imp.js")
        with open(server.IMPORT_FOUND, "w", encoding="utf-8") as f:
            f.write("process.exit(0)")
        BR.LOCAL = d
        self.hist = os.path.join(server.JOURNAL_DIR, "improve-history.jsonl")
        if os.path.exists(self.hist):
            os.remove(self.hist)

    def tearDown(self):
        server.MAKE_VERSION, server.IMPORT_FOUND, self.BR.LOCAL = self.saved

    def test_use_it_needs_a_run_says_a_refusal_in_words_and_writes_the_history(self):
        self.assertEqual(
            self.api.call("POST", "/api/improve/proposal", {"key": "L1", "index": 0})[
                0
            ],
            409,
        )  # no run yet
        with open(
            os.path.join(self.BR.LOCAL, "losses-last.json"), "w", encoding="utf-8"
        ) as f:
            json.dump({"setups": []}, f)
        self.assertEqual(
            self.api.call("POST", "/api/improve/proposal", {"key": "L1"})[0], 400
        )
        code, got = self.api.call(
            "POST", "/api/improve/proposal", {"key": "BAD", "index": 0}
        )
        self.assertEqual(code, 400)
        self.assertIn("1 forward winners would be lost", json.dumps(got))
        code, got = self.api.call(
            "POST", "/api/improve/proposal", {"key": "L1", "index": 0}
        )
        self.assertEqual((code, got["key"]), (200, "L1v1"))
        with open(self.hist, encoding="utf-8") as f:
            lines = [json.loads(x) for x in f]
        self.assertEqual(
            [(x["job"], x["ok"]) for x in lines],
            [("proposal-use", False), ("proposal-use", True)],
        )


class TraderChoice(unittest.TestCase):
    """D171, the trader on 2026-10-21: the honest system over the forward rule. Use it with --trader-choice switches although
    forward winners leave with their setups (their trades are archived, never deleted), and never a candidate under the bar."""

    def setUp(self):
        import importlib.util

        spec = importlib.util.spec_from_file_location(
            "refresh_backtest", os.path.join(HERE, "..", "tools", "refresh-backtest.py")
        )
        self.R = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.R)
        self.dir = tempfile.mkdtemp()
        self.R.OUT = self.dir
        self.R.leaving = lambda post, keys: {
            "winners": [{"coin": "BTC", "setup": "Fam: b", "orderAt": END}],
            "losers": [],
        }
        self.steps = []

    def cand(self, ok):
        c = {"new": {"ok": ok}, "dropped": [{"key": "L2"}], "used": False}
        dump_file(c, os.path.join(self.dir, "candidate.json"))

    def use(self, choice):
        class A:
            post = "http://x"
            trader_choice = choice

        log = {}
        self.R.use(A, lambda name, fn: self.steps.append(name), log)
        return log

    def read(self):
        return json.loads(
            pathlib.Path(os.path.join(self.dir, "candidate.json")).read_text(
                encoding="utf-8"
            )
        )

    def test_the_forward_rule_refuses_unless_it_is_the_traders_choice(self):
        self.cand(True)
        with self.assertRaises(SystemExit) as e:
            self.use(False)
        self.assertIn("forward winners", str(e.exception))
        self.assertEqual(self.steps, [])
        self.assertFalse(self.read()["used"])
        self.cand(True)
        log = self.use(True)
        self.assertEqual(
            self.steps, ["apply", "records", "import"]
        )  # D174: the records between
        c = self.read()
        self.assertTrue(c["used"] and c["traderChoice"])
        self.assertTrue(log["traderChoice"])
        self.assertEqual(
            len(c["forward"]["winners"]), 1
        )  # the winners that left are said, never hidden

    def test_a_candidate_under_the_bar_is_never_used_whatever_the_choice(self):
        self.cand(False)
        with self.assertRaises(SystemExit):
            self.use(True)
        self.assertEqual(self.steps, [])
        self.assertFalse(self.read()["used"])


class SetupSinceLive(base.ServerCase):
    """D173, the trader: "it was forming since 11 a.m. Then boom, it was added to a trade ... it entered long time ago": a setup
    used during the day filled the forward test with that day's earlier trades. The forward test holds only what a setup took
    after it ran live; a retired family stays out of the detector's own run too (D157 guarded only the HTTP import)."""

    def setUp(self):
        super().setUp()
        self.dir = server.LAB_DIR
        os.makedirs(self.dir, exist_ok=True)
        for f in os.listdir(self.dir):
            if f.endswith((".json", ".jsonl")):
                os.remove(os.path.join(self.dir, f))
        self.setups = server.SETUPS_FILE
        self.write_setups(["L1"])
        self.saved_settings = server.load_settings

    def tearDown(self):
        server.load_settings = self.saved_settings
        if os.path.exists(self.setups):
            os.remove(self.setups)
        server._active.update(key=None, keys=frozenset())
        for f in os.listdir(
            self.dir
        ):  # the shared folder left as it was found: empty of the lab's files
            if f.endswith((".json", ".jsonl")):
                os.remove(os.path.join(self.dir, f))

    def write_setups(self, keys):
        dump_file(
            {"setups": [{"key": k, "name": f"Fam {k}: x, 5m entry"} for k in keys]},
            self.setups,
        )
        server._active.update(key=None, keys=frozenset())

    def trade(self, key, order, coin="BTC"):
        return {
            "id": f"live|{coin}|autopsy|{key}|{order}|1",
            "coin": coin,
            "tf": "5m",
            "kz": "NYAM",
            "side": 1,
            "setup": f"Fam {key}: x, 5m entry",
            "orderAt": order,
            "entry": 1.0,
            "stop": 0.9,
            "target": 1.15,
            "live": {"state": "active", "since": order},
        }

    def test_the_setups_running_first_count_from_the_start_a_later_one_from_its_first_moment_live(
        self,
    ):
        s = server.setup_since(now=END)
        self.assertEqual(s, {"l1": 0})
        self.write_setups(["L1", "L2"])
        s = server.setup_since(now=END + 5 * M)
        self.assertEqual(s, {"l1": 0, "l2": END + 5 * M})
        self.assertEqual(
            server.setup_since(now=END + 99 * M)["l2"], END + 5 * M, "stamped once"
        )

    def test_a_trade_ordered_before_its_setup_ran_live_never_enters_and_is_history_if_it_did(
        self,
    ):
        server.setup_since(now=END)
        self.write_setups(["L1", "L2"])
        server.setup_since(now=END + 60 * M)
        rows = [
            self.trade("L2", END + 30 * M),
            self.trade("L2", END + 65 * M, "ETH"),
            self.trade("L1", END + 30 * M, "SOL"),
            {
                "id": "live|BTC|autopsy-forming|0|1|Fam L2",
                "entry": None,
                "orderAt": END,
            },
        ]
        kept = server.live_keep(rows)
        self.assertEqual(
            [x["id"] for x in kept], [rows[1]["id"], rows[2]["id"], rows[3]["id"]]
        )
        # one that got in before the rule existed is archived: out of Forward, kept in the file
        lab_store.import_findings(self.dir, [rows[0]], "live")
        self.assertTrue(server.archived(dict(rows[0], source="live")))
        self.assertFalse(server.archived(dict(rows[1], source="live")))

    def test_the_detectors_own_run_leaves_a_retired_familys_new_rows_out(self):
        server.setup_since(now=END)
        server.load_settings = lambda: {"retired": ["Fam L1: x"]}
        import live_detect

        d = live_detect.Detector(
            os.path.join(HERE, ".."),
            self.dir,
            run=lambda: {"findings": [self.trade("L1", END + M)], "errors": []},
            keep=server.live_keep,
        )
        d.once()
        self.assertEqual([f["id"] for f in lab_store.findings(self.dir)], [])


class ShownTradeGuards(base.ServerCase):
    """D173, the trader: "forming a trade, it should not be redrawing every time now and then ... it entered long time ago and
    it was never shown": a shown trade keeps its entry, stop and target, and a trade shown late says how late."""

    def setUp(self):
        super().setUp()
        self.dir = tempfile.mkdtemp(
            prefix="nexus-guards-"
        )  # its own folder: the shared one stays as the next test expects
        self.saved_now = lab_store._now

    def tearDown(self):
        lab_store._now = self.saved_now

    def row(self, order, entry=1.0, stop=0.9, target=1.15):
        return {
            "id": f"live|BTC|autopsy|L1|{order}|1",
            "coin": "BTC",
            "tf": "5m",
            "kz": "NYAM",
            "side": 1,
            "setup": "Fam: x, 5m entry",
            "orderAt": order,
            "entry": entry,
            "stop": stop,
            "target": target,
            "live": {"state": "active", "since": order},
        }

    def moments(self):
        p = os.path.join(self.dir, "live-moments.jsonl")
        return (
            [
                json.loads(line)
                for line in pathlib.Path(p).read_text(encoding="utf-8").splitlines()
                if line.strip()
            ]
            if os.path.exists(p)
            else []
        )

    def test_a_shown_trade_keeps_its_levels_and_a_run_that_reads_them_otherwise_is_written_down(
        self,
    ):
        lab_store._now = lambda: END + 5 * M
        lab_store.import_findings(self.dir, [self.row(END)], "live")
        lab_store._now = lambda: END + 10 * M
        lab_store.import_findings(self.dir, [self.row(END, stop=0.95)], "live")
        f = lab_store.findings(self.dir)[0]
        self.assertEqual((f["entry"], f["stop"], f["target"]), (1.0, 0.9, 1.15))
        moved = [m for m in self.moments() if m["kind"] == "moved"]
        self.assertEqual(len(moved), 1)
        self.assertIn("stop", moved[0]["text"])

    def test_a_trade_shown_late_says_how_late_and_one_in_time_says_nothing(self):
        lab_store._now = lambda: END + 5 * M
        lab_store.import_findings(self.dir, [self.row(END)], "live")
        self.assertNotIn("shownLate", lab_store.findings(self.dir)[0])
        lab_store._now = lambda: END + 206 * M  # ATOM L201: ordered 11:40, shown 15:06
        lab_store.import_findings(
            self.dir, [self.row(END), self.row(END + 6 * M)], "live"
        )
        late = {f["orderAt"]: f.get("shownLate") for f in lab_store.findings(self.dir)}
        self.assertEqual(late[END], None, "the one shown in time keeps no mark")
        self.assertEqual(late[END + 6 * M], 200)
        self.assertEqual(
            [m["text"] for m in self.moments() if m["kind"] == "late"],
            ["Shown 200 minutes after its entry"],
        )


class ServerNotifications(unittest.TestCase):
    """D173, the trader: "Do I need the browser to get notifications ... Since I have the server running, so why not?": the
    server tells the setups that start forming (D156: forming only), one per take, one notification a run, never on the first
    run, and stays quiet while a page is open (the page rings itself)."""

    def setUp(self):
        import notify

        self.notify = notify
        self.dir = tempfile.mkdtemp(prefix="nexus-notify-")
        self.told = []
        self.n = notify.Notifier(
            self.dir,
            send=lambda t, b: self.told.append((t, b)),
            clock=lambda: END / 1000,
        )
        notify._page["t"] = 0

    def row(self, coin, touch, fam="London: Asia high or low reversal", side=-1):
        return {
            "id": f"live|{coin}|autopsy-forming|0|{touch}|{fam}",
            "coin": coin,
            "side": side,
            "touchAt": touch,
            "setup": f"{fam} (forming)",
            "live": {"state": "forming"},
        }

    def test_the_first_run_is_quiet_a_new_take_is_told_once_and_a_run_is_one_notification(
        self,
    ):
        self.n.after_run([self.row("BTC", END - M)])
        self.assertEqual(self.told, [], "what forms when the server starts is not news")
        self.n.after_run([self.row("BTC", END - M), self.row("ETH", END)])
        self.assertEqual(
            self.told, [("ETH short forming", "London: Asia high or low reversal")]
        )
        self.n.after_run([self.row("BTC", END - M), self.row("ETH", END)])
        self.assertEqual(len(self.told), 1, "told once")
        two = [
            self.row("SOL", END),
            self.row("SOL", END, "London: Asia high or low break", 1),
            self.row("XRP", END),
        ]
        self.n.after_run(two)
        self.assertEqual(
            self.told[-1],
            ("2 setups forming", "SOL short, XRP short"),
            "one per take, one notification for the run",
        )

    def test_an_open_page_rings_itself_and_the_server_stays_quiet(self):
        self.n.after_run([])
        self.notify.page_seen(END - 30000)
        self.n.after_run([self.row("ETH", END)])
        self.assertEqual(self.told, [])
        self.notify._page["t"] = END - 200000  # the page closed three minutes ago
        self.n.after_run([self.row("ETH", END), self.row("DOT", END)])
        self.assertEqual(
            self.told, [("DOT short forming", "London: Asia high or low reversal")]
        )


class RiskGate(unittest.TestCase):
    """D173 (19.5): a label between a trade and "take it", the forward test keeps every trade. As if every trade shown was taken,
    one a take: BLOCK when the prop day's losses reach the day stop, when the cap of trades is open on its side, or when the
    day already holds the cap of trades."""

    DAY0 = (
        __import__("trader_book").day_start(1792000000000) + 60 * M
    )  # an hour into a day (D179: from midnight Berlin time)

    def t(self, i, coin, side=1, start=0, R=None, at=None, touch=None):
        o = self.DAY0 + start * M
        return {
            "id": f"live|{coin}|autopsy|L{i}|{o}|{side}",
            "source": "live",
            "coin": coin,
            "side": side,
            "orderAt": o,
            "touchAt": touch or o,
            "entry": 1.0,
            "result": {"R": R, "at": self.DAY0 + at * M} if R is not None else None,
        }

    def test_the_day_stop_blocks_once_the_losses_are_known(self):
        g = server.risk_gate(
            [
                self.t(1, "BTC", R=-1.0, at=30),
                self.t(2, "ETH", start=20),
                self.t(3, "SOL", start=40),
            ],
            {"dayStopR": 1, "sameSideMax": 9, "perDayMax": 9},
        )
        self.assertTrue(
            g[f"live|ETH|autopsy|L2|{self.DAY0 + 20 * M}|1"]["ok"],
            "the loss was not known yet",
        )
        self.assertEqual(
            g[f"live|SOL|autopsy|L3|{self.DAY0 + 40 * M}|1"]["why"],
            ["today's loss already reached your limit of 1R"],
        )

    def test_the_same_side_cap_and_the_day_cap(self):
        rows = [self.t(i, c) for i, c in enumerate(["BTC", "ETH", "SOL"])] + [
            self.t(9, "XRP", start=5),
            self.t(8, "ADA", side=-1, start=6),
        ]
        g = server.risk_gate(rows, {"dayStopR": 1, "sameSideMax": 3, "perDayMax": 3})
        self.assertEqual(
            g[rows[3]["id"]]["why"],
            [
                "3 longs were open when it entered (BTC, ETH and SOL) and your limit is 3 at once",
                "3 trades were already taken today and your limit is 3 a day",
            ],
        )
        self.assertEqual(
            g[rows[4]["id"]]["why"],
            ["3 trades were already taken today and your limit is 3 a day"],
            "a short is not on the long side, but the day is full (the blocked XRP takes no place)",
        )

    def test_a_blocked_trade_is_skipped_and_never_counts_as_open(self):
        # D176, the trader: "i really don't understand this blocked": ETH was blocked for 3 shorts open, then counted as open,
        # so LINK in the same minute read 4
        rows = [self.t(i, c, side=-1) for i, c in enumerate(["BTC", "SOL", "DOGE"])] + [
            self.t(7, "ETH", side=-1, start=5),
            self.t(8, "LINK", side=-1, start=5),
        ]
        g = server.risk_gate(rows, {"dayStopR": 9, "sameSideMax": 3, "perDayMax": 9})
        for r in rows[3:]:
            self.assertEqual(
                g[r["id"]]["why"],
                [
                    "3 shorts were open when it entered (BTC, DOGE and SOL) and your limit is 3 at once"
                ],
            )

    def test_one_take_counts_once(self):
        a, b = self.t(1, "BTC", touch=self.DAY0), self.t(2, "BTC", touch=self.DAY0)
        g = server.risk_gate(
            [a, b, self.t(3, "ETH", start=1)],
            {"dayStopR": 1, "sameSideMax": 2, "perDayMax": 9},
        )
        self.assertTrue(
            g[f"live|ETH|autopsy|L3|{self.DAY0 + M}|1"]["ok"],
            "two readings of one take fill one place",
        )


class ExpectedPosition(unittest.TestCase):
    """D173, the trader: "none of them is showing the position drawn ... It has to be certain ... If not, then it's no longer
    forming": a forming row carries its expected position, keeps it as first shown, and ends when price goes past its stop."""

    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="nexus-plan-")

    def row(self, stop, entry=1.0, target=0.97):
        return {
            "id": "live|BTC|autopsy-forming|3|1|NY PM: NY AM high or low break",
            "coin": "BTC",
            "tf": "5m",
            "kz": "NYPM",
            "side": -1,
            "setup": "NY PM: NY AM high or low break (forming)",
            "orderAt": END,
            "touchAt": END,
            "entry": None,
            "stop": None,
            "target": None,
            "plan": {
                "level": 1.01,
                "need5": entry,
                "entry": entry,
                "stop": stop,
                "target": target,
                "expected": True,
                "key": "L99",
            },
            "live": {"state": "forming", "since": END},
        }

    def plan(self):
        f = lab_store.findings(self.dir)[0]
        return f["plan"], f["live"]

    def test_the_first_shown_position_stays_and_a_stop_beyond_it_ends_the_row(self):
        lab_store.import_findings(self.dir, [self.row(1.02)], "live")
        pl, live = self.plan()
        self.assertEqual(
            (pl["entry"], pl["stop"], pl["target"], pl["key"]), (1.0, 1.02, 0.97, "L99")
        )
        lab_store.import_findings(self.dir, [self.row(1.02, target=0.969)], "live")
        self.assertEqual(
            self.plan()[0]["target"],
            0.97,
            "a run that reads it otherwise does not redraw it",
        )
        lab_store.import_findings(
            self.dir, [self.row(1.025)], "live"
        )  # a sell: price went above the expected stop
        pl, live = self.plan()
        self.assertEqual(live["state"], "expired")
        self.assertTrue(
            live["why"].startswith(
                "Price went past the expected stop (1.02) before the entry candle"
            )
        )
        self.assertEqual(
            pl["stop"], 1.02, "the ended row shows the position it promised"
        )
        lab_store.import_findings(self.dir, [self.row(1.025)], "live")
        self.assertEqual(
            self.plan()[1]["state"], "expired", "it does not come back as forming"
        )

    def test_a_newer_swing_point_moves_the_trigger_and_the_position_with_it_said_on_the_row(
        self,
    ):
        # D181, the trader (BNB, 24 Oct): the trigger line followed the newer swing low (719.09, as TradingView's candles have
        # it) while the drawn position stayed at the first one (717.21): the position goes with its trigger
        lab_store.import_findings(self.dir, [self.row(1.02)], "live")
        lab_store.import_findings(
            self.dir, [self.row(1.02, entry=0.995, target=0.96)], "live"
        )
        pl, live = self.plan()
        self.assertEqual(live["state"], "forming")
        self.assertEqual((pl["need5"], pl["entry"], pl["target"]), (0.995, 0.995, 0.96))
        self.assertEqual((pl["movedFrom"], pl["triggerFrom"]), (1.0, 1.0))
        lab_store.import_findings(
            self.dir, [self.row(1.02, entry=0.995, target=0.959)], "live"
        )
        self.assertEqual(
            self.plan()[0]["target"], 0.96, "the same trigger: nothing redrawn"
        )
        self.assertEqual(
            self.plan()[0]["movedFrom"], 1.0, "said as long as the row lasts"
        )

    def test_the_trigger_keeps_the_candle_its_swing_point_was_made_on(self):
        # D181, the trader (BNB, 24 Oct): "the drawing is just floating out there": the store dropped need5At, so the entry
        # line started at the take (17:00) in the air instead of on the candle that made its swing point (19:10)
        r = self.row(1.02)
        r["plan"].update(need5At=END - 600000, need15=0.999, need15At=END - 900000)
        lab_store.import_findings(self.dir, [r], "live")
        pl = self.plan()[0]
        self.assertEqual((pl["need5At"], pl["need15At"]), (END - 600000, END - 900000))
        moved = self.row(1.02, entry=0.995, target=0.96)
        moved["plan"].update(need5At=END - 300000)
        lab_store.import_findings(self.dir, [moved], "live")
        self.assertEqual(
            self.plan()[0]["need5At"],
            END - 300000,
            "a newer swing point: its own candle",
        )

    def test_a_shown_position_that_a_later_run_drops_ends_the_row(self):
        # D173, the trader: "The positions are gone again": a run without a position never wipes the drawing silently
        lab_store.import_findings(self.dir, [self.row(1.02)], "live")
        gone = self.row(1.02)
        gone["plan"] = {
            "level": 1.01,
            "need5": 1.0,
            "noPos": "L99: its stop would be more than 3 percent away",
        }
        lab_store.import_findings(self.dir, [gone], "live")
        pl, live = self.plan()
        self.assertEqual(live["state"], "expired")
        self.assertTrue(live["why"].startswith("The shown position no longer holds"))
        self.assertEqual(pl["stop"], 1.02, "the ended row keeps the position it showed")
        lab_store.import_findings(self.dir, [gone], "live")
        self.assertEqual(
            self.plan()[1]["state"], "expired", "it does not come back as forming"
        )

    def test_a_plan_without_a_real_position_keeps_its_lines_only(self):
        bad = self.row(0.99)  # a sell with its stop under the entry is no position
        lab_store.import_findings(self.dir, [bad], "live")
        self.assertEqual(sorted(self.plan()[0]), ["level", "need5"])


class ForwardFolds(unittest.TestCase):
    """D176, the trader: "two forward tests with same coin and almost same time, make sure we don't have such bugs": the forward
    test counts as the backtest does, one trade per take (the best ranked reading) and one per coin at a time; the other
    readings stay, marked with the trade they gave way to."""

    def t(self, key, coin, touch, order, R=None, exit_at=None):
        return {
            "id": f"live|{coin}|autopsy|{key}|{order}|1",
            "source": "live",
            "coin": coin,
            "setup": "NY PM: NY AM high or low break, x",
            "touchAt": touch,
            "orderAt": order,
            "entry": 100.0,
            "result": {"R": R, "at": exit_at, "exit": "stop"}
            if R is not None
            else None,
        }

    def test_one_trade_per_take_the_other_readings_folded_into_it(self):
        a = self.t("L99", "SOL", END, END + 10 * M, -1, END + 600 * M)
        b = self.t("L57", "SOL", END, END + 15 * M, -1, END + 600 * M)
        c = self.t("L274", "SOL", END, END + 10 * M, -1, END + 600 * M)
        folds = server.forward_folds([a, b, c])
        self.assertEqual(len(folds), 2, "three readings of one take are one trade")
        kept = ({a["id"], b["id"], c["id"]} - set(folds)).pop()
        self.assertTrue(
            all(v == {"into": kept, "why": "same take"} for v in folds.values())
        )

    def test_a_take_while_the_coin_trades_is_skipped_and_the_next_one_after_it_counts(
        self,
    ):
        first = self.t("L1", "LTC", END, END + 5 * M, 1.5, END + 60 * M)
        during = self.t("L2", "LTC", END + 20 * M, END + 30 * M, -1, END + 90 * M)
        after = self.t("L3", "LTC", END + 70 * M, END + 75 * M, -1, END + 120 * M)
        other = self.t("L2", "BTC", END + 20 * M, END + 30 * M, -1, END + 90 * M)
        folds = server.forward_folds([first, during, after, other])
        self.assertEqual(
            folds, {during["id"]: {"into": first["id"], "why": "busy coin"}}
        )

    def test_an_open_trade_holds_its_coin(self):
        open_ = self.t("L1", "ETH", END, END + 5 * M)
        later = self.t("L2", "ETH", END + 100 * M, END + 110 * M, 1.5, END + 200 * M)
        self.assertEqual(
            server.forward_folds([open_, later])[later["id"]]["why"], "busy coin"
        )
