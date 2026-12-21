"""The five checks of PLAN.md Chapter 1, run as tests. The first (no answer from after the cursor) is test_simulator_leak.py.
These are the other four, each pinned to what the code does today, so a change shows. What each answer means for the
later chapters is written in docs/build/DECISIONS.md, Answers. Run with: npm run test:server"""

import json
import os
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_day as TD
import test_simulator_plan as TP

import position_result as P
import simulator_blind as B
import simulator_courses as C

M = 60000
T0 = 1_736_834_400_000  # a minute boundary


def rows(*bars):
    """1m rows from (o, h, l, c), one a minute from T0."""
    return [[T0 + i * M, o, h, lo, c, 1.0] for i, (o, h, lo, c) in enumerate(bars)]


class MadeUpCandles:
    """The day's candles from the made up history, as the other simulator tests take them: never the candle store, which
    would stay open in the test folder and break every later test that clears it."""

    candles = TD.TheTalks.candles

    def setUp(self):
        super().setUp()
        self.real_fetch, B.fetch = B.fetch, self.candles

    def tearDown(self):
        B.fetch = self.real_fetch
        super().tearDown()


class TheStrictPlayer(unittest.TestCase):
    """Check 3: stop and target in one 1m candle, how a limit fills, and whether it can close a trade at a set time."""

    def play(self, rs, entry, market, **k):
        return P.play_strict(
            rs, 1, T0, entry, 99.0, 101.0, market, None, 0.01, None, **k
        )

    def test_a_minute_touching_the_stop_and_the_target_counts_the_stop(self):
        got = self.play(
            rows((100, 100.1, 99.9, 100), (100, 101.5, 98.5, 100)), 100.0, True
        )
        self.assertEqual((got["exit"], got["R"]), ("stop", -1.0))

    def test_a_limit_fills_only_on_a_trade_through_its_price(self):
        touched = self.play(rows((100.5, 100.6, 100.0, 100.4)), 100.0, False)
        self.assertEqual(
            touched["exit"], "not triggered", "a touch of the price is not a fill"
        )
        through = self.play(
            rows((100.5, 100.6, 99.99, 100.4), (100.4, 101.2, 100.3, 101)),
            100.0,
            False,
        )
        self.assertEqual((through["exit"], through["R"]), ("target", 1.0))

    def test_a_limit_that_expires_unfilled_is_not_triggered(self):
        got = self.play(
            rows((100.5, 100.6, 100.4, 100.5), (100.5, 100.6, 99.5, 100)),
            100.0,
            False,
            expires_at=T0 + M,
        )
        self.assertEqual(got["exit"], "not triggered")

    def test_there_is_no_close_at_a_set_time_today_a_trade_cut_short_is_open(self):
        """Chapter 4 needs the time exit at the max holding time. Today the player ends a trade only at its stop, its
        target, or the end of the rows given, where it is "open" with no R. The time exit is built in Chapter 4."""
        got = self.play(
            rows((100, 100.2, 99.8, 100), (100, 100.3, 99.9, 100.1)), 100.0, True
        )
        self.assertEqual((got["exit"], got["R"]), ("open", None))


class WhatATakeAndASkipSave(MadeUpCandles, TD.DayBase):
    """Check 4: what the simulator saves for a take and for a skip, beside the decision record of Chapter 4."""

    def test_a_take_saves_the_order_its_moment_and_its_grade(self):
        c, r, d = self.day("near")
        e = d["evening"]
        self.to(1290, "m1")
        body = {
            "side": "long",
            "entry": self.price(e["from"] - 0.05),
            "stop": self.price(e["from"] - 0.15),
            "target": self.price(e["from"] + 0.3),
            "at": self.at(1290),
            "grade": "A",
        }
        st, _, got = self.post("/positions", body, "p1")
        self.assertEqual(st, 201, got)
        events = C.LOG.read(self.c["id"])["events"]
        placed = next(x for x in events if x["type"] == "round.placed")["data"]
        for k in ("side", "stop", "target", "entry", "at"):
            self.assertIn(k, placed, k)
        self.assertEqual(placed.get("grade"), "A", "the grade is saved with the take")
        self.assertEqual(got["positions"][-1].get("grade"), "A", "and shown")
        # Chapter 4's record adds what is not saved today: the why as the first message, the drawings and the engine's
        # entry state at commit, the limit's end time
        for k in ("entry_state", "drawings", "valid_until"):
            self.assertNotIn(k, placed, f"{k} is a field of Chapter 4's record")

    def test_a_skip_is_a_day_ended_with_no_position_and_its_why_is_kept(self):
        c, r, d = self.day("near")
        self.to(1379, "m1")
        st, _, got = self.post("/end", {}, "e0")
        self.assertNotEqual(
            st, 200, "a day with no position is not ended without its why"
        )
        st, _, got = self.post("/end", {"why": "No sweep of the Asia low."}, "e1")
        self.assertEqual(st, 200, got)
        day = self.true_round()
        self.assertEqual(
            (day["status"], day["pass"], day["why"]),
            ("done", True, "No sweep of the Asia low."),
        )
        events = C.LOG.read(self.c["id"])["events"]
        self.assertNotIn(
            "round.skipped", {x["type"] for x in events}, "no event of its own"
        )


class TheSameREverywhere(MadeUpCandles, TD.DayBase):
    """Check 5: one trade gives the same R on every answer that shows it."""

    def test_a_stopped_trade_reads_minus_one_r_on_the_day_the_simulation_and_the_list(
        self,
    ):
        c, r, d = self.day("near")
        e = d["evening"]
        self.to(1290, "m1")
        st, _, got = self.plan(
            "p1", "long", e["from"] - 0.05, e["from"] - 0.15, e["from"] + 0.3, 1290
        )
        self.assertEqual(st, 201, got)
        got = self.to(1305, "m2")
        on_the_day = got["positions"][0]["result"]["R"]
        self.assertEqual(on_the_day, -1.0)
        pid = got["positions"][0]["id"]
        self.assertEqual(self.submit(pid, "s1")[0], 200)
        self.to(1379, "m3")
        st, _, got = self.post("/end", {}, "end")
        self.assertEqual(st, 200, got)
        cid = self.c["id"]
        one = self.req("GET", f"/api/v1/courses/{cid}")[2]
        listed = next(
            x
            for x in self.req("GET", "/api/v1/courses")[2]["courses"]
            if x["id"] == cid
        )
        day = self.req("GET", self.url(""))[2]
        self.assertEqual(day["positions"][0]["result"]["R"], on_the_day)
        self.assertEqual(one["R"], on_the_day, "the simulation's R")
        self.assertEqual(listed["R"], on_the_day, "the first page's R")

    def test_one_committed_trade_gives_the_same_r_in_the_simulator_the_chart_backtest_and_accounts(
        self,
    ):
        """PLAN.md Chapter 4, c4-002: the day's R (the server's play_strict), the chart's player (engine/position-play.js) and
        the backtest's (tools/scout.js play) on the same minutes, and the account's row for that trade. What it proves: the
        three players agree on this trade. Their agreement on gaps, limits filled inside a minute, expiry and a target
        reached before the fill is the 20 shared strict cases (fixtures/position-play-strict-cases.json, held by
        test_position_play.py StrictCases and position-play.test.js). The account plays no trade: it reads the R the scout
        gives it (trader_book, by design), so its line checks that the R arrives whole and moves the account by R times
        its risk (the review of Chapter 4, M5)."""
        import subprocess

        import trader_book

        c, r, d = self.day("near")
        e = d["evening"]
        self.to(1290, "m1")
        st, _, got = self.plan(
            "p1", "long", e["from"] - 0.05, e["from"] - 0.15, e["from"] + 0.3, 1290
        )
        self.assertEqual(st, 201, got)
        got = self.to(1305, "m2")
        pid = got["positions"][0]["id"]
        self.assertEqual(self.submit(pid, "s1")[0], 200)
        self.to(1379, "m3")
        self.assertEqual(self.post("/end", {}, "end")[0], 200)
        cid = self.c["id"]
        on_the_day = self.req("GET", self.url(""))[2]["positions"][0]["result"]["R"]
        rd = C.course(cid)["rounds"][r["id"]]
        pos = rd["positions"][0]
        rows = self.minutes(rd["coin"], rd["start"] - 86400000, rd["end"])
        trade = {
            "side": 1 if pos["side"] == "long" else -1,
            "entryTime": pos.get("from", pos["at"]),
            "entry": pos["entry"],
            "stop": pos["stop"],
            "target": pos["target"],
            "market": not pos.get("plan"),
        }
        js = """
const P = require(process.argv[1] + "/engine/position-play.js"), S = require(process.argv[1] + "/tools/scout.js");
let raw = ""; process.stdin.on("data", (x) => { raw += x; }); process.stdin.on("end", () => {
  const { rows, trade } = JSON.parse(raw), n = rows.length;
  const M = { n, t: Float64Array.from(rows.map((r) => r[0])), o: Float64Array.from(rows.map((r) => r[1])), h: Float64Array.from(rows.map((r) => r[2])), l: Float64Array.from(rows.map((r) => r[3])), c: Float64Array.from(rows.map((r) => r[4])) };
  const backtest = S.play(M, trade);
  const from = rows.findIndex((r) => r[0] >= trade.entryTime);
  const bars = rows.slice(from).map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4] }));
  const chart = P.play(bars, trade, [], { strict: true, tick: S.tickBefore(M, trade.entryTime, {}) });
  console.log(JSON.stringify({ backtest: backtest.R, chart: chart.R }));
});"""
        cockpit = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
        out = subprocess.run(
            ["node", "--no-warnings", "-e", js, cockpit],
            input=json.dumps({"rows": [list(x[:5]) for x in rows], "trade": trade}),
            capture_output=True,
            text=True,
            check=True,
        )
        got = json.loads(out.stdout.strip().splitlines()[-1])
        book = trader_book.book(
            [
                {
                    "id": pid,
                    "entry": True,
                    "orderAt": pos["at"],
                    "result": {"R": on_the_day, "at": rd["end"]},
                }
            ],
            now=rd["end"] + 1,
        )["accounts"][0]["trades"][0]
        self.assertEqual(on_the_day, -1.0)
        self.assertEqual(
            {"chart": got["chart"], "backtest": got["backtest"], "accounts": book["R"]},
            {"chart": on_the_day, "backtest": on_the_day, "accounts": on_the_day},
            "one trade, one R",
        )
        self.assertEqual(
            book["pnlPct"],
            on_the_day * book["riskPct"],
            "the account moves by R times its risk",
        )


class WhatTheChatReceives(MadeUpCandles, TP.KnownDays):
    """Check 2: what the chat receives, and that it is cut at the cursor. The cut is proven by test_simulator_leak.py
    (both talk prompts unchanged when the future changes). Here: what the prompt holds at all."""

    def test_the_prompt_holds_the_day_hidden_the_candles_closed_by_the_cursor_and_no_picture(
        self,
    ):
        import simulator_talk as T

        c, r, d = self.day("taken")
        self.to(420, "m1")
        course = C.course(self.c["id"])
        text = T.prompt(course, course["rounds"][self.r["id"]], None, start=True)
        self.assertIn("name and date hidden", text)
        self.assertNotIn("BTC", text, "the market is never named")
        self.assertNotIn(".png", text, "no picture of the chart")


if __name__ == "__main__":
    unittest.main()
