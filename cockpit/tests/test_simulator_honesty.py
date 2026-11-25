"""The honesty checks (docs/simulator-design.md, The backtest, step by step, 5 and 6, Locking a learning. the old plan (git 118643b9^),
phase 9): each number of a condition moved one step up and down and backtested, the tries counted a setup and summed a
family that never falls, an edit that never changes a locked version, and 40 versions on one page.
Run with: npm run test:server"""

import time

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_scout as TS

import simulator_courses as C
import simulator_variants as V


class Variants(TS.ScoutBase):
    def test_each_number_moved_one_step_up_and_down(self):
        got = V.variants(TS.SETUP)
        moved = sorted((x["what"], x["to"]) for x in got)
        self.assertEqual(
            moved,
            sorted(
                [
                    ("entry.pct", 0.2),
                    ("entry.pct", 0.3),
                    ("stop.pct", -0.15),
                    ("stop.pct", -0.05),
                    ("target.r", 0.25),
                    ("target.r", 0.75),
                    ("steps.1.wait", 54),
                    ("steps.1.wait", 66),
                ]
            ),
        )
        self.assertTrue(all(x["conditions"] != TS.SETUP for x in got))

    def test_each_variant_is_backtested_and_each_is_a_try(self):
        sid = self.planted()
        st, _, got = self.act(f"/setups/{sid}/variants", {}, "v0")
        self.assertEqual((st, self.kind(got)), (409, "backtest-first"))
        self.act(f"/setups/{sid}/backtest/bar", {"avg_r": 0, "win_rate": 0}, "bar")
        self.act(f"/setups/{sid}/backtest", {}, "bt")
        self.wait_done(sid)
        st, _, got = self.act(f"/setups/{sid}/variants", {}, "v1")
        self.assertEqual(st, 202, got)
        t0 = time.time()
        while True:
            s = next(x for x in self.how()["setups"] if x["id"] == sid)
            if s["variants"]["state"] == "failed":
                self.fail(s["variants"])
            if s["variants"]["state"] == "done":
                break
            self.assertLess(time.time() - t0, 300)
            time.sleep(0.5)
        rows = s["variants"]["rows"]
        self.assertEqual(len(rows), 8)
        self.assertTrue(
            all(r["whole"] is not None for r in rows), "each one backtested"
        )
        self.assertEqual(
            s["tries"]["setup"],
            1 + 8,
            "the backtest and its eight variants, one try each",
        )


class Tries(TS.ScoutBase):
    def test_a_familys_tries_are_every_setup_ever_under_it_and_never_fall(self):
        self.a_day_of_trades()
        got = self.read_all()
        props = {s["side"]: s for s in got["setups"] if s["status"] == "proposed"}
        L, S = props["long"]["id"], props["short"]["id"]
        self.act(f"/setups/{L}/name", {"name": "Sweep long"}, "n1")
        self.act(f"/setups/{S}/name", {"name": "Sweep short"}, "n2")
        fam = next(
            f for f in self.read_all("rd2")["families"] if f["status"] == "proposed"
        )
        self.act(f"/families/{fam['id']}/name", {"name": "Sweeps"}, "fn")
        cid = self.c["id"]
        for i, (sid, fp) in enumerate([(L, "a1"), (L, "a2"), (S, "b1")]):
            C._write(
                cid,
                f"cnt{i}",
                "count.run",
                {
                    "setup": sid,
                    "fingerprint": fp,
                    "exploring": True,
                    "markets": {},
                    "rate": 0,
                    "formings": 0,
                    "days": 0,
                },
            )
        tries = {s["id"]: s["tries"] for s in self.how()["setups"] if s["id"] in (L, S)}
        self.assertEqual(
            (tries[L]["setup"], tries[S]["setup"], tries[L]["family"]), (2, 1, 3)
        )
        self.act(
            f"/setups/{S}/family", {"family": None}, "out"
        )  # the short leaves the family
        tries = {s["id"]: s["tries"] for s in self.how()["setups"] if s["id"] in (L, S)}
        self.assertEqual(tries[L]["family"], 3, "a family's tries never fall")
        self.assertEqual(tries[S]["setup"], 1, "a setup keeps its own when it moves")


class Frozen(TS.ScoutBase):
    def test_an_edit_never_changes_a_locked_version(self):
        sid, ids = self.locked()
        before = C.course(self.c["id"])["locks"][sid][0]
        self.act(
            f"/lines/{ids['Your stop']}/condition/correct",
            {"words": "Two percent under it."},
            "fix",
        )
        self.act(f"/lines/{ids['Your stop']}/condition/keep", {}, "fixk")
        self.act(
            f"/lines/{ids['Your stop']}",
            {"words": "Your stop sits two percent under the low"},
            "corr",
            "PUT",
        )
        after = C.course(self.c["id"])["locks"][sid][0]
        self.assertEqual(
            (after["conditions"], after["fingerprint"], after["version"]),
            (before["conditions"], before["fingerprint"], 1),
        )


class FortyVersions(TS.ScoutBase):
    def test_forty_versions_each_number_says_its_version_and_the_tries_inside_the_budget(
        self,
    ):
        sid, _ = self.locked()
        cid = self.c["id"]
        for v in range(2, 41):
            cond = {**TS.SETUP, "target": {"r": round(0.5 + v / 100, 2)}}
            C._write(
                cid,
                f"lk{v}",
                "setup.locked",
                {
                    "setup": sid,
                    "fingerprint": f"fp{v:04d}",
                    "conditions": cond,
                    "words": f"Version {v}.",
                    "checked_on": {},
                    "versions": {},
                },
            )
            C._write(
                cid,
                f"cn{v}",
                "count.run",
                {
                    "setup": sid,
                    "fingerprint": f"fp{v:04d}",
                    "exploring": False,
                    "markets": {},
                    "rate": v,
                    "formings": v,
                    "days": 365,
                },
            )
        C._FOLD.clear()
        t0 = time.perf_counter()
        s = next(x for x in self.how()["setups"] if x["id"] == sid)
        ms = (time.perf_counter() - t0) * 1000
        self.assertEqual(
            [x["version"] for x in s["check"]["locks"]], list(range(1, 41))
        )
        self.assertEqual(
            (s["check"]["count"]["version"], s["check"]["count"]["rate"]),
            (40, 40),
            "the number names its version",
        )
        self.assertEqual(s["tries"]["setup"], 39)
        self.assertLess(ms, 3000, f"read in {ms:.0f} ms")


if __name__ == "__main__":
    import unittest

    unittest.main()


class Edges(TS.ScoutBase):
    """The review's findings of phase 9 (the old plan (git 118643b9^), phase 10, item 6)."""

    def test_an_offset_is_never_moved_across_zero(self):
        self.assertEqual(V._steps(0.03, "pct"), [0.08])
        self.assertEqual(V._steps(-0.03, "pct"), [-0.08])
        self.assertEqual(V._steps(0.25, "pct"), [0.2, 0.3])

    def test_a_familys_tries_are_its_own_setups_and_a_merged_setups_tries_join_it(self):
        c = {
            "id": "c1",
            "counts": {
                "a": [{"fingerprint": "fa"}],
                "s": [{"fingerprint": "fs"}],
                "b": [{"fingerprint": "fb"}],
                "m": [{"fingerprint": "fm"}],
            },
            "scout_asked_all": {},
            "variants": {
                "s": {
                    "version": 1,
                    "runs": [
                        {
                            "fingerprint": "asked-only",
                            "run": "never-ran",
                            "what": "x",
                            "from": 1,
                            "to": 2,
                        }
                    ],
                }
            },
            "setups": {
                "a": {"status": "named", "family": "f1", "families_ever": ["f1"]},
                "s": {"status": "named", "family": "f2", "families_ever": ["f1", "f2"]},
                "b": {"status": "named", "family": "f2", "families_ever": ["f2"]},
                "m": {"status": "merged", "into": "b"},
            },
        }
        self.assertEqual(V.tries_of(c, "s"), {"fs"}, "a variant only asked is no try")
        self.assertEqual(
            V.tries_of(c, "b"), {"fb", "fm"}, "a merged setup brings its tries"
        )
        v = {
            "setups": [{"id": k, "status": x["status"]} for k, x in c["setups"].items()]
        }
        V.view(c, v)
        fam = {x["id"]: x["tries"]["family"] for x in v["setups"] if x.get("tries")}
        self.assertEqual(fam["s"], 3, "f2 holds s and b (with m): never f1's a")
