"""A scripted batch of 40 (PLAN.md Chapter 4, c4-004): a user trades 40 blind days in a row through the API, a take on every
second one and a pass with its reason on the others, and every record comes out complete: what the commit froze (the
minute, the side, the entry, stop and target, the grade, the engine's entry state) and what the reveal saved (the exit,
R, minutes held, the worst and the best point in R, the stop's distance in percent). On a made up history of 40
weekdays. Run with: npm run test:server"""

import datetime
import math
import time
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_plan as TP
import test_simulator_rounds as TR

import simulator_blind as B
import simulator_courses as C

M = 60000
HOUR = 3600000


def price(t):
    """A made up market: a slow wave and a fast one, the same price for the same minute every time."""
    return 100 * (
        1
        + 0.02 * math.sin(2 * math.pi * t / (6 * HOUR))
        + 0.004 * math.sin(2 * math.pi * t / (47 * M))
    )


def minutes(coin, frm, to):
    out = []
    t = frm - frm % M
    while t <= to:
        o, c = round(price(t), 2), round(price(t + M), 2)
        out.append(
            [t, o, round(max(o, c) + 0.01, 2), round(min(o, c) - 0.01, 2), c, 1.0]
        )
        t += M
    return out


def weekdays(start, n):
    d, out = datetime.date.fromisoformat(start), []
    while len(out) < n:
        if d.weekday() < 5:
            out.append(d.isoformat())
        d += datetime.timedelta(days=1)
    return out


class ScriptedBatch(TR.RoundsBase):
    def setUp(self):
        super().setUp()
        self.saved_minutes, B.minutes = B.minutes, minutes
        # never the candle store: its file would stay open in the test folder and break every later test
        self.saved_fetch, B.fetch = B.fetch, lambda coin, tf, frm, to: []
        self.saved_state = C.ENTRY_STATE
        C.ENTRY_STATE = lambda coin, at, entry: {
            "5m": {"at": at, "price": entry}
        }  # the tool's own test is elsewhere

    def tearDown(self):
        B.minutes = self.saved_minutes
        B.fetch = self.saved_fetch
        C.ENTRY_STATE = self.saved_state
        super().tearDown()

    def test_forty_windows_traded_and_passed_and_every_record_is_complete(self):
        import settings_store

        settings_store.set_settings(
            {"claude": False}
        )  # c5-003: the batch is done with Claude switched off
        self.addCleanup(settings_store.set_settings, {"claude": True})
        self.days("BTC", weekdays("2023-06-05", 42))
        c = self.made(name="Batch", days={"sealed_months": 12})
        cid = c["id"]
        takes, passes = [], []
        for i in range(40):
            st, _, r = self.deal(cid, f"b{i}")
            self.assertEqual(st, 201, r)
            rid = r["id"]
            base = f"/api/v1/courses/{cid}/rounds/{rid}"
            if i % 2:
                st, _, got = self.req(
                    "POST",
                    f"{base}/end",
                    {"why": f"Nothing clean on window {i}."},
                    key=f"pass{i}",
                )
                self.assertEqual(st, 200, got)
                passes.append(rid)
                continue
            day = C.course(cid)["rounds"][rid]
            shift = r["moment"] - day["moment"]  # the page's clock against the true one
            at = r["moment"] + 10 * HOUR  # 10:00 on the day's clock, a whole minute
            st, _, got = self.req("POST", f"{base}/moves", {"to": at}, key=f"m{i}")
            self.assertEqual(st, 200, got)
            true = C.course(cid)["rounds"][rid]
            k = (
                price(true["start"]) / 100
            )  # the page's prices read the day's base as 100
            now = price(true["moment"]) / k
            side = "long" if i % 4 == 0 else "short"
            s = 1 if side == "long" else -1
            body = {
                "side": side,
                "stop": round(now * (1 - s * 0.015), 4),
                "target": round(now * (1 + s * 0.02), 4),
                "at": at,
                "grade": "A",
            }
            st, _, got = self.req("POST", f"{base}/positions", body, key=f"take{i}")
            self.assertEqual(st, 201, got)
            pid = got["positions"][-1]["id"]
            if (
                i == 0
            ):  # Claude is off: the talk says so, and the batch goes on without it (the review of Chapter 5, M7)
                st, _, off = self.req(
                    "POST", f"{base}/talk", {"words": "Why here?"}, key="talk-off"
                )
                self.assertEqual(
                    (st, off.get("type")), (409, "/api/v1/problems/claude-off")
                )
            st, _, got = self.req(
                "POST",
                f"{base}/moves",
                {"to": day["end"] + shift},
                key=f"end-move{i}",
            )
            self.assertEqual(st, 200, got)
            st, _, got = self.req("POST", f"{base}/end", {}, key=f"end{i}")
            if st != 200:  # a trade still to submit first
                self.assertEqual(
                    self.req("POST", f"{base}/positions/{pid}/submit", {}, key=f"s{i}")[
                        0
                    ],
                    200,
                )
                st, _, got = self.req("POST", f"{base}/end", {}, key=f"end{i}b")
            self.assertEqual(st, 200, got)
            takes.append((rid, pid))
        # the frozen states are written beside the takes, in the background
        t0 = time.time()
        while time.time() - t0 < 30:
            rounds = C.course(cid)["rounds"]
            if all(
                "state" in next(p for p in rounds[rid]["positions"] if p["id"] == pid)
                for rid, pid in takes
            ):
                break
            time.sleep(0.2)
        rounds = C.course(cid)["rounds"]
        self.assertEqual((len(takes), len(passes), len(rounds)), (20, 20, 40))
        self.assertEqual(
            len({(x["coin"], x["date"]) for x in rounds.values()}),
            40,
            "never a day twice",
        )
        missing = []
        for rid, pid in takes:
            r = rounds[rid]
            p = next(x for x in r["positions"] if x["id"] == pid)
            res = p.get("closed") or {}
            want = {
                "the day ended": r.get("status") == "done",
                "its minute": isinstance(p.get("at"), int),
                "its prices": all(
                    isinstance(p.get(f), float) for f in ("entry", "stop", "target")
                ),
                "its grade": p.get("grade") == "A",
                "its fill": isinstance(p.get("fill"), float)
                and isinstance(p.get("filled_at"), int),
                "the entry state": isinstance(p.get("state"), dict)
                and p["state"]["5m"]["at"] == p["at"],
                "the exit": res.get("exit") in ("stop", "target", "open"),
                "R": res.get("exit") == "open" or isinstance(res.get("R"), float),
                "minutes held": res.get("exit") == "open"
                or isinstance(res.get("mins"), int),
                "the worst in R": isinstance(res.get("worst_R"), (int, float))
                and res["worst_R"] <= 0,
                "the best in R": isinstance(res.get("best_R"), (int, float))
                and res["best_R"] >= 0,
                "the stop in percent": isinstance(res.get("stop_pct"), float)
                and 1.2 < res["stop_pct"] < 1.8,
            }
            missing += [f"{rid} {k}" for k, ok in want.items() if not ok]
            if res.get("exit") == "target":
                self.assertGreaterEqual(
                    res["best_R"],
                    res["R"] - 0.01,
                    "a target reached is the best it did",
                )
            if res.get("exit") == "stop":
                self.assertEqual(res["worst_R"], res["R"], "a stop is its worst")
        for rid in passes:
            r = rounds[rid]
            if not (r.get("status") == "done" and r.get("pass") and r.get("why")):
                missing.append(f"{rid} the pass and its reason")
        self.assertEqual(missing, [], "every record complete")
        # the page reads the result whole once the day is over, and never the frozen state
        rid, pid = takes[0]
        shown = self.req("GET", f"/api/v1/courses/{cid}/rounds/{rid}")[2]
        p = next(x for x in shown["positions"] if x["id"] == pid)
        self.assertTrue({"worst_R", "best_R", "stop_pct"} <= set(p["result"]))
        self.assertNotIn("state", p)


class Excursions(unittest.TestCase):
    """The worst and the best point in R, by hand: a long from 100, its stop at 99 (the review of Chapter 4, M3, M4, L1)."""

    rows = [
        [0, 100, 100.5, 99.6, 100.2, 1],
        [M, 100.2, 101.8, 100.1, 101.5, 1],
        [2 * M, 101.5, 102.2, 98.5, 99.0, 1],
    ]

    def test_a_stop_counts_no_best_in_its_minute_and_its_worst_is_its_r(self):
        got = C.excursions(self.rows, 1, 100.0, 0, 99.0, 2 * M, "stop", -1.0)
        self.assertEqual(got, {"worst_R": -1.0, "best_R": 1.8, "stop_pct": 1.0})

    def test_a_target_counts_its_minute_s_worst_and_its_best_is_its_r(self):
        got = C.excursions(self.rows, 1, 100.0, 0, 99.0, M, "target", 1.5)
        self.assertEqual(got, {"worst_R": -0.4, "best_R": 1.5, "stop_pct": 1.0})

    def test_a_short_reads_the_other_way(self):
        got = C.excursions(self.rows[:2], -1, 100.0, 0, 101.0, M, "open")
        self.assertEqual(got, {"worst_R": -1.8, "best_R": 0.4, "stop_pct": 1.0})

    def test_a_limit_filled_inside_its_minute_counts_no_best_from_before_the_fill(self):
        # the minute opens at 102.4 and trades down through the entry: its high came before he was in
        rows = [[0, 102.4, 102.4, 99.9, 100.2, 1], [M, 100.2, 100.3, 98.9, 99.0, 1]]
        got = C.excursions(rows, 1, 100.0, 0, 99.0, M, "stop", -1.0)
        self.assertEqual(got, {"worst_R": -1.0, "best_R": 0.0, "stop_pct": 1.0})

    def test_a_stop_through_a_gap_has_its_result_as_its_worst(self):
        rows = [[0, 100, 100.4, 99.5, 99.6, 1], [M, 97.5, 97.6, 97.0, 97.2, 1]]
        got = C.excursions(rows, 1, 100.0, 0, 99.0, M, "stop", -2.5)
        self.assertEqual(got, {"worst_R": -2.5, "best_R": 0.4, "stop_pct": 1.0})


class TheRealEntryState(TP.KnownDays):
    """The entry state freeze through its real path (review 4, L2): tools/entry-state.js read on the planted history, its
    arguments and its JSON, never a stand in."""

    def test_the_tool_answers_every_timeframe_at_the_minute(self):
        import os

        import market_candles

        row = self.known["days"][0]
        at = row["berlinStart"] + 10 * HOUR
        price_now = self.db.execute(
            "SELECT c FROM m1 WHERE pair=? AND t<? ORDER BY t DESC LIMIT 1",
            (row["coin"], at),
        ).fetchone()[0]
        saved = os.environ.get("NEXUS_KRAKEN_DB"), market_candles.has_history
        os.environ["NEXUS_KRAKEN_DB"] = self.known["file"]
        market_candles.has_history = lambda: True
        try:
            got = C._entry_state(row["coin"], at, price_now)
        finally:
            market_candles.has_history = saved[1]
            if saved[0] is None:
                os.environ.pop("NEXUS_KRAKEN_DB", None)
            else:
                os.environ["NEXUS_KRAKEN_DB"] = saved[0]
        self.assertIsInstance(got, dict)
        self.assertTrue({"5m", "15m", "1h"} <= set(got), sorted(got))


if __name__ == "__main__":
    unittest.main()
