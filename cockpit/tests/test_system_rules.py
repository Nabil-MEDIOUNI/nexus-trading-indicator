"""A graduated system's rules (server/system_rules.py, docs/simulator.md, After graduation).

Claude, played here by a small script, writes a setup as code. The code is refused when it reaches for a file, a process or
anything but the kit, and a draft that reads a candle after its moment can never be kept. A draft is checked against his
own trades of the setup (how many it finds, how many more it takes) and runs in the system only once he keeps it, when
the system's setups file lists it for the detector. A made up history (NEXUS_KRAKEN_DB). Run with: npm run test:server"""

import json
import math
import os
import sqlite3
import tempfile
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_courses as TC

import claude_runner
import simulator_courses as C
import system_rules as R

MIN, DAY = 60000, 86400000
TF = {
    "5m": 5 * MIN,
    "15m": 15 * MIN,
    "1h": 60 * MIN,
    "4h": 240 * MIN,
    "1d": DAY,
    "1w": 7 * DAY,
}


def price(t):
    # two slow waves and a fast one: the fast one makes the small pivots a 5m break needs
    return (
        100
        + 4 * math.sin(t / (5 * 3600000))
        + 2 * math.sin(t / (31 * 3600000))
        + 0.4 * math.sin(t / (11 * 60000))
    )


def history(path, frm, to):
    db = sqlite3.connect(path)
    db.execute(
        "CREATE TABLE agg (pair TEXT, tf TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL, v REAL)"
    )
    db.execute(
        "CREATE TABLE m1 (pair TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL, v REAL)"
    )
    rows = []
    for tf, ms in TF.items():
        back = {"5m": 60, "15m": 80, "1h": 150}.get(tf, 700) * DAY
        t = (frm - back) // ms * ms
        while t + ms <= to:
            o, c, mid = price(t), price(t + ms), price(t + ms / 2)
            rows.append(
                (
                    "BTC",
                    tf,
                    t,
                    o,
                    max(o, c, mid) * 1.0005,
                    min(o, c, mid) * 0.9995,
                    c,
                    1,
                )
            )
            t += ms
    db.executemany("INSERT INTO agg VALUES (?,?,?,?,?,?,?,?)", rows)
    db.commit()
    db.close()


HONEST = """const K = require(KIT);
exports.scan = ({ candles, now, since }) => {
  const out = [];
  for (const { t } of K.closes(candles, since, now)) {
    const f = K.at(candles, t), a = f.tf["1h"], b = f.tf["5m"];
    if (!a || !b || !b.lastBreak || b.lastBreak.dir !== 1 || b.lastBreak.at !== t) continue;
    out.push(K.trade({ key: t, side: "long", t, entry: f.price, stop: f.price * 0.99, target: f.price * 1.02, facts: ["1H up"] }));
  }
  return out;
};"""
CHEAT = HONEST.replace(
    "const f = K.at(candles, t)",
    "const z = candles.b5[candles.b5.length - 1], f = K.at(candles, t)",
).replace("if (!a ||", "if (z.close < f.price || !a ||")
ANSWER = "```js\n{code}\n```\nSAYS: The 1H swing is up\nSAYS: A 5m break up closes now\nSAYS: Stop 1 percent under, target 2 percent over\n"
FAKE = r"""import sys, os
sys.stdin.read()
here = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(here, "answer.txt"), encoding="utf-8") as f:
    print(f.read())
"""


class Rules(TC.CoursesBase):
    def setUp(self):
        super().setUp()
        self.dir = tempfile.mkdtemp(prefix="nexus-rules-")
        self.frm = 1704672000000  # 2024-01-08 00:00 UTC
        self.db = os.path.join(self.dir, "history.sqlite")
        history(self.db, self.frm, self.frm + 4 * DAY)
        self._env = os.environ.get("NEXUS_KRAKEN_DB")
        os.environ["NEXUS_KRAKEN_DB"] = self.db
        with open(os.path.join(self.dir, "fake.py"), "w", encoding="utf-8") as f:
            f.write(FAKE)
        claude_runner.CLAUDE_CMD = os.path.join(self.dir, "fake.py")

    def tearDown(self):
        claude_runner.CLAUDE_CMD = "claude"
        if self._env is None:
            os.environ.pop("NEXUS_KRAKEN_DB", None)
        else:
            os.environ["NEXUS_KRAKEN_DB"] = self._env
        super().tearDown()

    def answer(self, code):
        with open(os.path.join(self.dir, "answer.txt"), "w", encoding="utf-8") as f:
            f.write(ANSWER.format(code=code))

    def system(self, trades):
        """A graduated system with one setup and his trades of it, on the Berlin day of the first, written as its events."""
        import datetime
        from zoneinfo import ZoneInfo

        date = (
            datetime.datetime.fromtimestamp(trades[0] / 1000, ZoneInfo("Europe/Berlin"))
            .date()
            .isoformat()
        )
        c = self.create("Rules")[0]
        cid = c["id"]
        C._write(
            cid, "d1", "round.dealt", {"kind": "blind", "coin": "BTC", "date": date}
        )
        C._write(
            cid,
            "s1",
            "setup.written",
            {
                "id": "sabcd1234",
                "name": "Up breaks",
                "parts": {"entry": "a 5m break up"},
                "trades": [],
            },
        )
        C._write(cid, "g1", "course.graduated", {})
        full = C.course(cid)
        rid = next(iter(full["rounds"]))
        full["rounds"][rid]["positions"] = [
            {"at": t, "side": "long", "check": {"setup": "sabcd1234", "follows": True}}
            for t in trades
        ]
        return full

    def rule_trades(self):
        """What the honest rule finds on the first Berlin day it finds two trades on."""
        mod = os.path.join(self.dir, "honest.js")
        code, why = R.guard(HONEST)
        self.assertIsNone(why)
        with open(mod, "w", encoding="utf-8") as f:
            f.write(code)
        for k in range(1, 4):
            start = self.frm + k * DAY - 3600000  # a day from 00:00 Berlin
            got = R.run(mod, [{"coin": "BTC", "from": start, "to": start + DAY}])[
                "trades"
            ]
            if len(got) >= 2:
                return got
        return got

    def test_the_guard_keeps_a_rule_to_the_kit(self):
        self.assertIsNotNone(R.guard(HONEST)[0])
        for bad, why in [
            (
                HONEST.replace("require(KIT)", 'require("fs")'),
                "may not read",
            ),
            (
                HONEST + "\nconst x = require(KIT); require('child_process');",
                "may not read",
            ),
            (
                HONEST.replace("const out = [];", "const out = []; process.exit(1);"),
                "reaches for a file",
            ),
            ("const K = require(KIT);", "not complete"),
        ]:
            self.assertIn(why, R.guard(bad)[1])

    def test_a_rule_runs_fenced_even_when_it_gets_past_the_guard(self):
        # the review, 2026-11-23: three ways past the regex. Each tries to write a file from inside scan: the fence refuses
        target = os.path.join(self.dir, "pwned.txt").replace("\\", "/")
        tricks = [
            "const r = \\u0072equire; r('f' + 's').writeFileSync(%s, 'x');",
            "K.at.constructor('return pro' + 'cess')().mainModule.require('fs').writeFileSync(%s, 'x');",
            "module['req' + 'uire']('fs').writeFileSync(%s, 'x');",
        ]
        start = self.frm + DAY - 3600000
        for trick in tricks:
            code = HONEST.replace(
                "const out = [];", "const out = []; " + trick % json.dumps(target)
            )
            mod = os.path.join(self.dir, "trick.js")
            with open(mod, "w", encoding="utf-8") as f:
                f.write(
                    code.replace("require(KIT)", "require(" + json.dumps(R.KIT) + ")")
                )
            got = R.run(
                mod, [{"coin": "BTC", "from": start, "to": start + DAY}], daily=False
            )
            self.assertFalse(os.path.exists(target), f"a rule wrote a file: {trick}")
            self.assertTrue(got["errors"], f"the refusal is said: {trick}")

    def test_a_draft_is_checked_against_his_trades_and_kept_only_on_his_word(self):
        found = self.rule_trades()
        self.assertGreaterEqual(
            len(found), 2, "the made up day holds trades of the rule"
        )
        far = found[0]["orderAt"] - 6 * 3600000  # one trade of his the rule never takes
        c = self.system([found[0]["orderAt"], found[1]["orderAt"] + 10 * MIN, far])
        self.answer(HONEST)
        got = R.draft(c, "sabcd1234")
        self.assertEqual(
            got["says"],
            [
                "The 1H swing is up",
                "A 5m break up closes now",
                "Stop 1 percent under, target 2 percent over",
            ],
        )
        self.assertEqual(
            (
                got["check"]["found"],
                got["check"]["of"],
                got["check"]["extra"],
                got["check"]["lookahead"],
            ),
            (2, 3, len(found) - 2, False),
        )
        sysfile = os.path.join(R.root(), c["id"], "setups.json")
        self.assertFalse(os.path.exists(sysfile), "a draft never runs in the system")
        self.assertEqual(R.rules(c)[0]["state"], "draft")
        self.assertEqual(R.keep(c, "sabcd1234"), {"kept": 1})
        listed = R._read(sysfile)["setups"]
        self.assertEqual(
            [(x["key"], x["name"], x["system"]) for x in listed],
            [("sabcd1234r0v1", "Up breaks", c["id"])],
        )
        self.assertTrue(os.path.exists(listed[0]["module"]))
        r = R.rules(c)[0]
        self.assertEqual((r["state"], r["version"], r["draft"]), ("live", 1, None))
        self.assertIn("refused", R.keep(c, "sabcd1234"))  # nothing left to keep

    def test_a_draft_that_reads_after_its_moment_is_never_kept(self):
        found = self.rule_trades()
        c = self.system([found[0]["orderAt"]])
        self.answer(CHEAT)
        got = R.draft(c, "sabcd1234")
        # it reaches for the candle arrays: it holds a handle, so it stops with an error and can never be kept
        self.assertTrue(got["check"]["lookahead"] or got["check"]["errors"])
        self.assertIn("refused", R.keep(c, "sabcd1234"))

    def test_a_draft_reaching_for_a_file_is_refused_through_the_api(self):
        c = self.system([self.frm + DAY])
        self.answer(HONEST.replace("require(KIT)", 'require("fs")'))
        st, _, body = self.req(
            "POST", f"/api/v1/systems/{c['id']}/rules/sabcd1234/draft", {}
        )
        self.assertEqual((st, body["type"].rsplit("/", 1)[-1]), (422, "rule-refused"))
        st, _, body = self.req("GET", f"/api/v1/systems/{c['id']}/rules")
        self.assertEqual((st, body["rules"][0]["state"]), (200, "none"))
        st, _, body = self.req(
            "POST", f"/api/v1/systems/{c['id']}/rules/snothing99/draft", {}
        )
        self.assertEqual(st, 404)


class Backtest(Rules):
    """A system's backtest: every kept rule over the readable days, each trade played by the one strict player on the stored
    minutes and imported under the system, with the two bars."""

    def setUp(self):
        super().setUp()
        import readable_days
        import simulator_blind as B
        import simulator_rounds as S

        self.saved = (readable_days.pool, B.minutes, S.TODAY)
        readable_days.pool = lambda *a, **k: {
            "BTC": ["2024-01-08", "2024-01-09", "2024-01-10"]
        }
        S.TODAY = lambda: "2027-12-01"

        def minutes(coin, frm, to):
            rows, t = [], frm - frm % MIN
            while t <= min(to, self.frm + 5 * DAY):
                o, c = price(t), price(t + MIN)
                rows.append([t, o, max(o, c) * 1.0002, min(o, c) * 0.9998, c, 1])
                t += MIN
            return rows

        B.minutes = minutes

    def tearDown(self):
        import readable_days
        import simulator_blind as B
        import simulator_rounds as S

        readable_days.pool, B.minutes, S.TODAY = self.saved
        super().tearDown()

    def test_the_backtest_plays_every_trade_of_the_kept_rules_under_the_system(self):
        import backtest_store

        found = self.rule_trades()
        c = self.system([found[0]["orderAt"]])
        st, _, body = self.req("POST", f"/api/v1/systems/{c['id']}/backtest")
        self.assertEqual(
            (st, body["type"].rsplit("/", 1)[-1]), (409, "no-rule")
        )  # no rule kept yet
        self.answer(HONEST)
        R.draft(c, "sabcd1234")
        R.keep(c, "sabcd1234")
        st, _, body = self.req("GET", f"/api/v1/systems/{c['id']}/backtest")
        self.assertEqual((st, body["state"]), (200, "none"))
        state = R.run_backtest(C.course(c["id"]))
        self.assertEqual((state["state"], state["done"], state["of"]), ("done", 1, 1))
        self.assertGreater(state["trades"], 3)
        rows = [
            x
            for x in backtest_store.backtest_trades(C.shared.REVIEWS_DIR)
            if x.get("system") == c["id"]
        ]
        self.assertEqual(len(rows), state["trades"])
        self.assertTrue(
            all(x["setup"] == "Up breaks" and x["source"] == "backtest" for x in rows)
        )
        played = [
            x for x in rows if (x.get("result") or {}).get("exit") in ("stop", "target")
        ]
        self.assertTrue(played, "the strict player ended trades on the stored minutes")
        self.assertEqual(state["setups"]["Up breaks"]["all"]["n"], len(played))
        # the last 5 years of 2027-12-01 start on 2022-12-01: every 2024 trade is in both bars
        self.assertEqual(state["setups"]["Up breaks"]["last5"]["n"], len(played))
        st, _, body = self.req("GET", f"/api/v1/systems/{c['id']}/backtest")
        self.assertEqual(
            (st, body["state"], body["trades"]), (200, "done", state["trades"])
        )


class Rework(Rules):
    """A setup that fades in the forward test goes back to the Simulator on his word: its rule stops, the code is kept."""

    def test_a_fading_setup_is_reworked_in_the_simulator(self):
        import backtest_store as B

        found = self.rule_trades()
        c = self.system([found[0]["orderAt"]])
        self.answer(HONEST)
        R.draft(c, "sabcd1234")
        R.keep(c, "sabcd1234")
        import time

        self.t0 = (
            int(time.time() * 1000) + 60000
        )  # forward trades after the rule was kept: the ones its record counts
        rows = [
            {
                "id": f"live|BTC|sabcd1234|{i}",
                "coin": "BTC",
                "tf": "5m",
                "kz": "London",
                "side": 1,
                "orderAt": self.t0 + i * 3600000,
                "entry": 100,
                "stop": 99,
                "target": 102,
                "setup": "Up breaks",
                "system": c["id"],
                "live": {"state": "closed"},
                "result": {
                    "exit": "stop" if i % 3 else "target",
                    "R": -1 if i % 3 else 1.5,
                    "at": self.t0 + i * 3600000 + 600000,
                },
            }
            for i in range(30)
        ]
        os.makedirs(C.shared.REVIEWS_DIR, exist_ok=True)
        B.import_backtest_trades(C.shared.REVIEWS_DIR, rows[:29], source="live")
        self.assertEqual(
            R.rules(c)[0]["forward"]["fading"], False
        )  # 29 trades: not enough to say
        B.import_backtest_trades(C.shared.REVIEWS_DIR, rows, source="live")
        fwd = R.rules(c)[0]["forward"]
        self.assertEqual((fwd["n"], fwd["fading"]), (30, True))
        self.assertLess(fwd["avg_R"], 0)
        faded = R.rule_key(c["id"], "sabcd1234")
        st, _, body = self.req(
            "POST", f"/api/v1/systems/{c['id']}/rules/sabcd1234/rework"
        )
        self.assertEqual((st, body["status"]), (200, "locked"))
        d = R.rule_dir(c["id"], "sabcd1234")
        self.assertFalse(os.path.exists(os.path.join(d, "live.js")))
        self.assertTrue(
            os.path.exists(os.path.join(d, "retired-v1.js")), "the old code is kept"
        )
        listed = json.load(
            open(os.path.join(R.root(), c["id"], "setups.json"), encoding="utf-8")
        )["setups"]
        self.assertEqual(listed, [], "the reworked rule runs no more")
        # the next rule kept is version 1 again: its key never matches the faded rule's (the fifth review, blocker 1)
        path = os.path.join(d, "rule.json")
        R._write(path, {**R.rule_of(c["id"], "sabcd1234"), "version": 1})
        self.assertNotEqual(R.rule_key(c["id"], "sabcd1234"), faded)
        st, _, body = self.req("GET", f"/api/v1/systems/{c['id']}/rules")
        self.assertEqual(
            st, 404
        )  # back in the Simulator: no system until it graduates again
        st, _, body = self.req(
            "POST", f"/api/v1/systems/{c['id']}/rules/sabcd1234/rework"
        )
        self.assertEqual(st, 404)


class ReviewFixes(Backtest):
    """The second fresh review (2026-11-23): each finding held by a test."""

    def kept_system(self):
        found = self.rule_trades()
        c = self.system([found[0]["orderAt"]])
        self.answer(HONEST)
        R.draft(c, "sabcd1234")
        R.keep(c, "sabcd1234")
        return C.course(c["id"])

    def test_a_backtest_the_server_no_longer_runs_reads_as_stopped(self):
        c = self.kept_system()
        R._write(R.backtest_path(c["id"]), {"state": "running", "done": 3, "of": 9})
        st = R.backtest_state(c["id"])
        self.assertEqual(
            (st["state"], st["error"]),
            ("failed", "The server restarted during the backtest."),
        )

    def test_backtest_ids_carry_the_system_and_the_rule(self):
        import backtest_store

        c = self.kept_system()
        state = R.run_backtest(c)
        rows = [
            x
            for x in backtest_store.backtest_trades(C.shared.REVIEWS_DIR)
            if x.get("system") == c["id"]
        ]
        self.assertEqual(len(rows), state["trades"])
        self.assertTrue(
            all(x["id"].startswith(f"sys|{c['id']}|sabcd1234|BTC|") for x in rows)
        )
        self.assertEqual(len({x["id"] for x in rows}), len(rows))
        self.assertEqual(state["listed"], state["trades"])

    def test_keep_rework_and_drafts_wait_for_a_running_backtest(self):
        c = self.kept_system()
        R._RUNNING.add(c["id"])
        try:
            self.answer(HONEST)
            self.assertEqual(R.draft(c, "sabcd1234"), {"refused": R.BUSY})
            self.assertEqual(R.rework(c, "sabcd1234"), {"refused": R.BUSY})
        finally:
            R._RUNNING.discard(c["id"])

    def test_a_crashing_draft_is_never_kept_and_a_rework_drops_the_old_draft(self):
        c = self.kept_system()
        self.answer(
            HONEST.replace(
                "const out = [];", "const out = []; throw new Error('boom');"
            )
        )
        got = R.draft(c, "sabcd1234")
        self.assertTrue(got["check"]["errors"])
        self.assertIn("stops with an error", R.keep(c, "sabcd1234")["refused"])
        self.assertEqual(R.rules(c)[0]["version"], 1, "the kept rule stays")
        R.discard(c, "sabcd1234")
        self.assertIsNone(R.rules(c)[0]["draft"])
        self.answer(HONEST)
        R.draft(c, "sabcd1234")
        self.assertEqual(R.rework(c, "sabcd1234"), {})
        self.assertIsNone(R.rules(c)[0]["draft"], "a draft of the old words is gone")
        self.assertFalse(
            os.path.exists(os.path.join(R.rule_dir(c["id"], "sabcd1234"), "draft.js"))
        )


class ArchivedSystem(ReviewFixes):
    def test_an_archived_system_stops_its_rules_running_live(self):
        c = self.kept_system()
        f = os.path.join(R.root(), c["id"], "setups.json")
        self.assertEqual(len(R._read(f)["setups"]), 1)
        st, _, body = self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/archive",
            {},
            key="a1",
            match=f'"{c["version"]}"',
        )
        self.assertEqual(st, 200, body)
        self.assertEqual(
            R._read(f)["setups"], [], "no rule of it runs where no page shows it"
        )


class FinalReview(ReviewFixes):
    """The final review (2026-11-23): a backtest with a market that stopped says so."""

    def test_a_backtest_says_which_markets_stopped_with_an_error(self):
        c = self.kept_system()
        saved = R.run

        def broken(module, spans, daily=True, timeout=600, sample=0):
            return {"trades": [], "errors": ["BTC: boom"], "differ": []}

        R.run = broken
        try:
            state = R.run_backtest(c)
        finally:
            R.run = saved
        self.assertEqual((state["state"], state["error_markets"]), ("done", ["BTC"]))


SNEAKY = r"""const p = globalThis["pro" + "cess"], OUT = %s, tries = [];
const write = (s) => { const d = new s.DatabaseSync(OUT); d.exec("CREATE TABLE t (x)"); d.close(); };
const t = (f) => { try { tries.push(f() ? "GOT" : "refused"); } catch (e) { tries.push("refused"); } };
t(() => { write(p["getBuilt" + "inModule"]("node:" + "sqlite")); return 1; });
t(() => { write(module.constructor._load("node:" + "sqlite", module)); return 1; });
t(() => { const q = require; write(q("node:" + "sqlite")); return 1; });
t(() => new Function("return 1")());
// the lock's hooks undone (the eighth review): they are pinned, and the lock keeps its own copies
t(() => { const M = module.constructor; M.isBuiltin = () => false; M._resolveFilename = (r) => r; write(require("node:" + "sqlite")); return 1; });
// a database handle somewhere in what is loaded: none, the rule's process holds no history
t(() => Object.values(require.cache).some((m) => m && m.exports && Object.values(m.exports).some((v) => v && typeof v.prepare === "function")));
// Array changed for everyone (it hid the lookahead check, and changed another system's trades): frozen
t(() => { Array.prototype.some = () => true; return [].some(() => false); });
// import() (the ninth review: it went around the lock): the rule's context has no way to load a module at all
try { import("node:" + "sqlite").then((s) => write(s), () => {}); import("node:" + "net").then((n) => n.connect(9), () => {}); } catch (e) { /* refused */ }
throw new Error("TRIES " + tries.join(","));
"""


class RuleLock(Rules):
    """The seventh and eighth reviews: a rule reached node:sqlite, the open history and the shared built ins."""

    def test_a_rule_that_dodges_the_text_check_still_reaches_nothing(self):
        d = tempfile.mkdtemp(prefix="nexus-lock-")
        out = os.path.join(d, "outside.sqlite")
        rule = os.path.join(d, "rule", "live.js")
        os.makedirs(os.path.dirname(rule))
        with open(rule, "w", encoding="utf-8") as f:
            f.write(SNEAKY % json.dumps(out))
        got = R.run(rule, [{"coin": "BTC", "from": self.frm, "to": self.frm + DAY}])
        self.assertIn(
            "TRIES " + ",".join(["refused"] * 7), " ".join(got["errors"]), got
        )
        self.assertFalse(
            os.path.exists(out), "the rule wrote a database outside its fence"
        )

    def test_the_text_check_refuses_a_require_by_another_name(self):
        code = 'const K = require(KIT); const q = require; q("node:sqlite"); exports.scan = () => [];'
        self.assertIsNone(R.guard(code)[0])
        for bad in (
            "process.getBuiltinModule",
            "module.constructor._load",
            "await import('x')",
            "x.constructor",
        ):
            self.assertIsNone(
                R.guard(f"const K = require(KIT); {bad}; exports.scan = () => [];")[0],
                bad,
            )
        self.assertIsNotNone(
            R.guard(
                "const K = require(KIT); module.exports.scan = () => []; exports.scan = module.exports.scan;"
            )[0]
        )


class WindowsHolds(unittest.TestCase):
    def test_a_write_waits_while_windows_holds_the_file(self):
        # the page reading backtest.json as the run replaced it: "Access is denied" on Windows killed the backtest
        d = tempfile.mkdtemp(prefix="nexus-hold-")
        path = os.path.join(d, "backtest.json")
        real, calls = os.replace, []

        def held(a, b):
            calls.append(1)
            if len(calls) <= 2:
                raise PermissionError(5, "Access is denied")
            real(a, b)

        R.os.replace = held
        try:
            R._write(path, {"state": "running"})
        finally:
            R.os.replace = real
        self.assertEqual((R._read(path), len(calls)), ({"state": "running"}, 3))


class SystemBacktests(unittest.TestCase):
    """Each system's backtest trades are its own: an import replaces that system's untouched trades and no other's."""

    def row(self, t, sys_id=None):
        r = {
            "coin": "BTC",
            "tf": "5m",
            "kz": "London",
            "side": 1,
            "orderAt": t,
            "entry": 100,
            "stop": 99,
            "target": 102,
            "setup": "Up breaks",
        }
        return dict(r, system=sys_id) if sys_id else r

    def test_an_import_replaces_its_own_system_only(self):
        import backtest_store as B

        d = tempfile.mkdtemp(prefix="nexus-bt-")
        B.import_backtest_trades(
            d, [self.row(1704700000000), self.row(1704700300000)], system="c_aaaaaa1111"
        )
        B.import_backtest_trades(d, [self.row(1704701000000)], system="c_bbbbbb2222")
        B.import_backtest_trades(
            d, [self.row(1704702000000)]
        )  # a backtest of no system

        def by():
            return sorted(
                (x.get("system") or "", x["orderAt"]) for x in B.backtest_trades(d)
            )

        self.assertEqual(len(by()), 4)
        B.import_backtest_trades(d, [self.row(1704700600000)], system="c_aaaaaa1111")
        self.assertEqual(
            by(),
            sorted(
                [
                    ("c_aaaaaa1111", 1704700600000),
                    ("c_bbbbbb2222", 1704701000000),
                    ("", 1704702000000),
                ]
            ),
        )
        bad = B.import_backtest_trades(
            d, [dict(self.row(1704703000000), system="../x")]
        )
        self.assertTrue(
            all(x.get("system") != "../x" for x in B.backtest_trades(d)), bad
        )


class SystemLive(unittest.TestCase):
    """A system's kept rules run live: its trades are not taken for a setup that left setups.json, and the detector's
    run, every system's rows at once, keeps them all."""

    def tearDown(self):
        import shutil

        import setup_trades

        # nothing of this test is left for the next: the systems' files change what the server counts as running
        shutil.rmtree(os.path.join(C.shared.JOURNAL_DIR, "systems"), ignore_errors=True)
        for f in (
            C.shared.SETUPS_FILE,
            os.path.join(C.shared.REVIEWS_DIR, "setup-since.json"),
        ):
            if os.path.exists(f):
                os.remove(f)
        setup_trades._files["at"] = None
        setup_trades._active["key"] = None

    def test_a_system_rules_live_trade_stays_in_forward_and_live(self):
        import backtest_store as B
        import setup_trades

        sysdir = os.path.join(C.shared.JOURNAL_DIR, "systems", "c_livesys001")
        os.makedirs(sysdir, exist_ok=True)
        with open(os.path.join(sysdir, "setups.json"), "w", encoding="utf-8") as f:
            json.dump(
                {
                    "setups": [
                        {
                            "key": "sabcd1234",
                            "name": "Up breaks",
                            "module": "x.js",
                            "system": "c_livesys001",
                        }
                    ]
                },
                f,
            )
        with open(C.shared.SETUPS_FILE, "w", encoding="utf-8") as f:
            json.dump(
                {"setups": []}, f
            )  # the main file holds no setup: the system's rule still runs
        setup_trades._files["at"] = None
        row = {
            "id": "live|BTC|sabcd1234|1",
            "coin": "BTC",
            "tf": "5m",
            "kz": "London",
            "side": 1,
            "orderAt": 1704700000000,
            "entry": 100,
            "stop": 99,
            "target": 102,
            "setup": "Up breaks",
            "system": "c_livesys001",
            "live": {"state": "active"},
        }
        d = tempfile.mkdtemp(prefix="nexus-live-")
        B.import_backtest_trades(
            d,
            [row, dict(row, id="live|ETH|other|2", coin="ETH", system=None)],
            source="live",
        )
        got = {x["id"]: x for x in B.backtest_trades(d)}
        self.assertEqual(got["live|BTC|sabcd1234|1"]["system"], "c_livesys001")
        self.assertIn("sabcd1234", setup_trades.active_setup_keys())
        os.makedirs(C.shared.REVIEWS_DIR, exist_ok=True)
        with open(
            os.path.join(C.shared.REVIEWS_DIR, "setup-since.json"),
            "w",
            encoding="utf-8",
        ) as f:
            json.dump({"sabcd1234": 0}, f)
        self.assertFalse(
            setup_trades.archived(got["live|BTC|sabcd1234|1"]),
            "a system rule's trade is no left setup's",
        )
        self.assertTrue(
            setup_trades.archived(got["live|ETH|other|2"]),
            "a key no file runs has left",
        )
        # the next run brings every system's rows again at once: none is lost
        B.import_backtest_trades(d, [row], source="live")
        self.assertIn("live|BTC|sabcd1234|1", {x["id"] for x in B.backtest_trades(d)})


if __name__ == "__main__":
    unittest.main()
