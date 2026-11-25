"""Mine or not mine (docs/simulator-design.md, The measures, 2. the old plan (git 118643b9^), phase 9).

A sample of the backtest's trades, each without its result, marked for good. The totals of mine against not mine appear
only once every trade is marked, never a trade's own result. On the made up history's backtest of the planted sweep.
Run with: npm run test:server"""

import json

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_scout as TS

import simulator_courses as C
import simulator_mine as M


class Marks(TS.ScoutBase):
    def ran(self):
        sid = self.planted()
        self.act(f"/setups/{sid}/backtest/bar", {"avg_r": 0, "win_rate": 0}, "bar")
        self.act(f"/setups/{sid}/backtest", {}, "bt")
        self.wait_done(sid)
        return sid

    def mine(self, sid):
        return next(s for s in self.how()["setups"] if s["id"] == sid)["mine"]

    def test_a_sample_without_results_marked_for_good_the_totals_only_once_all_are_marked(
        self,
    ):
        sid = self.ran()
        m = self.mine(sid)
        items = m["items"]
        self.assertTrue(0 < len(items) <= M.SIZE)
        text = json.dumps(m)
        for k in ('"R"', '"exit"', '"entry"', '"stop"', '"target"', '"at"'):
            self.assertNotIn(k, text, f"{k}: nothing of a trade's result or levels")
        self.assertTrue(
            all("cut=1" in x["chart"] for x in items),
            "each chart cut at its order moment",
        )
        self.assertEqual(self.mine(sid)["items"], items, "the same sample each time")
        # nowhere else in the answer either: the backtest's newest trades leave the sample out until it is marked
        whole = next(s for s in self.how()["setups"] if s["id"] == sid)
        newest = whole["backtest"]["run"]["report"]["newest"]
        self.assertFalse(
            {(x["market"], x["formed"]) for x in items}
            & {(t["market"], t["formed"]) for t in newest},
            "no sample trade's result in the newest list",
        )
        st, _, got = self.act(
            f"/setups/{sid}/mine", {"item": items[0]["item"], "mark": "not-mine"}, "m0"
        )
        self.assertEqual(
            (st, self.kind(got)), (422, "invalid"), "a not mine says what he saw"
        )
        for n, x in enumerate(items):
            mark = "mine" if n % 2 == 0 else "not-mine"
            st, _, got = self.act(
                f"/setups/{sid}/mine",
                {
                    "item": x["item"],
                    "mark": mark,
                    "why": "The 4H was against it." if mark == "not-mine" else None,
                },
                f"mark{n + 1}",
            )
            self.assertEqual(st, 200, got)
            if n < len(items) - 1:
                self.assertIsNone(
                    self.mine(sid)["totals"], "no total before the last mark"
                )
        st, _, got = self.act(
            f"/setups/{sid}/mine",
            {"item": items[0]["item"], "mark": "not-mine", "why": "x"},
            "again",
        )
        self.assertEqual((st, self.kind(got)), (409, "marked"), "a mark is final")
        totals = self.mine(sid)["totals"]
        picks = dict(M.sample(self.mine(sid)["run"]))
        want = {
            "mine": [picks[x["item"]]["R"] for n, x in enumerate(items) if n % 2 == 0],
            "not-mine": [picks[x["item"]]["R"] for n, x in enumerate(items) if n % 2],
        }
        for k in ("mine", "not-mine"):
            self.assertEqual(
                (totals[k]["n"], totals[k]["R"]), (len(want[k]), round(sum(want[k]), 2))
            )

    def test_a_trade_outside_the_sample_and_a_sample_before_its_backtest_are_refused(
        self,
    ):
        sid = self.planted()
        st, _, got = self.act(
            f"/setups/{sid}/mine", {"item": 0, "mark": "mine"}, "mark0"
        )
        self.assertEqual((st, self.kind(got)), (409, "backtest-first"))
        self.act(f"/setups/{sid}/backtest/bar", {"avg_r": 0, "win_rate": 0}, "bar")
        self.act(f"/setups/{sid}/backtest", {}, "bt")
        self.wait_done(sid)
        st, _, got = self.act(
            f"/setups/{sid}/mine", {"item": 99999, "mark": "mine"}, "m1"
        )
        self.assertEqual((st, self.kind(got)), (422, "invalid"))

    def test_a_sample_marked_in_one_simulation_is_marked_in_every_other(self):
        sid = self.ran()
        m = self.mine(sid)
        item = m["items"][0]["item"]
        c2, _ = self.create("Another simulation")
        C._write(
            c2["id"],
            "elsewhere",
            "mine.marked",
            {"run": m["run"], "item": item, "mark": "mine", "why": ""},
        )
        self.assertEqual(
            self.mine(sid)["items"][0]["mark"],
            "mine",
            "the mark of the other simulation is his",
        )
        st, _, got = self.act(
            f"/setups/{sid}/mine",
            {"item": item, "mark": "not-mine", "why": "x"},
            "again",
        )
        self.assertEqual(
            (st, self.kind(got)), (409, "marked"), "never marked a second time"
        )
