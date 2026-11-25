"""From a line to a condition, and locking a learning (docs/simulator-design.md, From a line to a condition, Locking a
learning. the old plan (git 118643b9^), phase 6).

A kept line gets one condition from Claude, checked and said back by the reader. He keeps it or corrects it. A line the
facts cannot express is a gap, never approximated. His bar comes before the count. The count runs the reader on the made
up history. A lock is a fingerprint: the same one again is nothing new, a changed condition is the next version, and a
count is a try, exploring when the setup is not locked as it stands. Claude is a script. Run with: npm run test:server"""

import os
import time
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_how as TH

import simulator_conditions as K

# Claude as a script: the readings of test_simulator_how, the lines of every part of a setup, and a condition for each
# line from its words
FAKE = TH.FAKE.replace(
    'if "READ HIS DAYS" in prompt:',
    r"""if "WRITE THE CONDITION" in prompt:
    part = re.search(r"^PART: (.*)$", prompt, re.M).group(1)
    line = re.search(r"^LINE: (.*)$", prompt, re.M).group(1).lower()
    fixed = "HIS CORRECTION" in prompt
    SW = {"tf": "5m", "fact": "taken", "where": {"key": "Asia", "side": "low"}}
    if "well tested" in line:
        print("CANNOT: a well tested level is not a fact the engine gives")
    elif "moon" in line:
        print(json.dumps({"steps": [{"checks": [{"ref": {"tf": "5m", "fact": "moon"}, "exists": True}]}]}))
    elif "THE FAMILY LEAVES OPEN" in prompt:
        tf = "15m" if fixed else "5m"
        print(json.dumps({"steps": [{"checks": [{"ref": {"tf": tf, "fact": "taken", "where": {"key": "Asia", "side": "{open}"}}, "exists": True}]}]}))
    elif part == "context" and "london" in line:
        print("Here it is: " + json.dumps({"steps": [{"checks": [{"ref": {"fact": "session"}, "is": "London"}, {"ref": SW, "exists": True}], "keep": {"swept": SW}}]}))
    elif part == "context":
        print(json.dumps({"steps": [{"checks": [{"ref": {"tf": "4h", "fact": "swingBias"}, "is": 1}]}]}))
    elif part == "entry":
        print(json.dumps({"level": {"ref": {"kept": "swept", "field": "price"}, "pct": -0.5}}))
    elif part == "stop":
        print(json.dumps({"level": {"ref": {"kept": "swept", "field": "price"}, "pct": -2 if fixed else -1}}))
    elif part == "target":
        print(json.dumps({"level": {"r": 2}}))
    elif part == "invalidation":
        print(json.dumps({"checks": [{"ref": {"fact": "session"}, "is": "Out1"}]}))
    sys.exit(0)
if "READ HIS DAYS" in prompt:""",
).replace(
    """    print("LINE stop | Your stop goes under the low that was taken | trades: " + ", ".join(p for p, _, _ in trades) + " | passes: ")""",
    """    print("LINE stop | Your stop goes under the low that was taken | trades: " + ", ".join(p for p, _, _ in trades) + " | passes: ")
    every = ", ".join(p for p, _, _ in trades)
    print("LINE entry | Your entry waits under the low that was taken | trades: " + every + " | passes: ")
    print("LINE target | Your target is twice your risk | trades: " + every + " | passes: ")
    print("LINE invalidation | You call it off once London is over | trades: " + every + " | passes: ")
    print("LINE point of interest | You want a level that is well tested | trades: " + every + " | passes: ")
    print("LINE point of interest | You look at the moon | trades: " + every + " | passes: ")""",
)
assert "WRITE THE CONDITION" in FAKE and "LINE entry" in FAKE


class ConditionsBase(TH.HowBase):
    FAKE = FAKE

    def setUp(self):
        super().setUp()
        self.saved_db = os.environ.get("NEXUS_KRAKEN_DB")
        os.environ["NEXUS_KRAKEN_DB"] = self.known[
            "file"
        ]  # the count reads the made up history

    def tearDown(self):
        if self.saved_db is None:
            os.environ.pop("NEXUS_KRAKEN_DB", None)
        else:
            os.environ["NEXUS_KRAKEN_DB"] = self.saved_db
        super().tearDown()

    def line(self, got, start):
        return next(x for x in got["lines"] if x["words"].startswith(start))

    def setup_ready(
        self,
        keep=(
            "You trade when London",
            "Your stop",
            "Your entry",
            "Your target",
            "You call it off",
        ),
    ):
        """The London longs named, the lines of its parts kept, each line's condition asked and kept: (setup id, lines)."""
        self.a_day_of_trades()
        got = self.read_all()
        ids = {}
        for i, start in enumerate(keep):
            lid = self.line(got, start)["id"]
            self.assertEqual(self.act(f"/lines/{lid}/keep", {}, f"k{i}")[0], 200)
            ids[start] = lid
        longs = next(
            s
            for s in got["setups"]
            if s["status"] == "proposed" and s["side"] == "long"
        )
        self.assertEqual(
            self.act(f"/setups/{longs['id']}/name", {"name": "Sweep long"}, "n1")[0],
            200,
        )
        for i, lid in enumerate(ids.values()):
            st, _, got = self.act(f"/lines/{lid}/condition", {}, f"c{i}")
            self.assertEqual(st, 200, got)
            if not next(x for x in got["lines"] if x["id"] == lid)["condition"][
                "gap"
            ]:  # a gap has nothing to keep
                self.assertEqual(
                    self.act(f"/lines/{lid}/condition/keep", {}, f"ck{i}")[0], 200
                )
        return longs["id"], ids

    def setup(self, sid):
        return next(s for s in self.how()["setups"] if s["id"] == sid)

    def wait_count(self, sid, n, limit=120):
        t0 = time.time()
        while time.time() - t0 < limit:
            s = self.setup(sid)
            job = s["check"]["job"]
            if job and job.get("state") == "failed":
                self.fail(job)
            if not job and s["check"]["count"] and s["check"]["tries"] >= n:
                return s["check"]
            time.sleep(0.3)
        self.fail("the count did not end")


class LineToCondition(ConditionsBase):
    def test_a_kept_line_gets_one_condition_said_back_by_the_reader_and_he_keeps_it(
        self,
    ):
        self.a_day_of_trades()
        got = self.read_all()
        lid = self.line(got, "You trade when London")["id"]
        st, _, got = self.act(f"/lines/{lid}/condition", {}, "c0")
        self.assertEqual((st, self.kind(got)), (409, "line-not-kept"))
        self.act(f"/lines/{lid}/keep", {}, "k1")
        st, _, got = self.act(f"/lines/{lid}/condition", {}, "c1")
        self.assertEqual(st, 200, got)
        cond = self.line(got, "You trade when London")["condition"]
        self.assertEqual(cond["status"], "proposed")
        self.assertEqual(
            cond["words"],
            "First, the window is London, and the 5m Asia low was taken. That level is kept as swept.",
        )
        self.assertIsNone(cond["gap"])
        st, h, again = self.act(f"/lines/{lid}/condition", {}, "c1")
        self.assertEqual((st, h.get("Idempotent-Replayed")), (200, "true"))
        st, _, got = self.act(f"/lines/{lid}/condition", {}, "c2")
        self.assertEqual(
            (st, self.kind(got)), (409, "condition-there"), "proposed once"
        )
        st, _, got = self.act(f"/lines/{lid}/condition/keep", {}, "ck")
        self.assertEqual(
            self.line(got, "You trade when London")["condition"]["status"], "kept"
        )

    def test_correct_it_in_his_words_and_claude_proposes_again_the_earlier_kept(self):
        self.a_day_of_trades()
        got = self.read_all()
        for i, start in enumerate(("You trade when London", "Your stop")):
            lid = self.line(got, start)["id"]
            self.act(f"/lines/{lid}/keep", {}, f"k{i}")
            self.act(f"/lines/{lid}/condition", {}, f"c{i}")
        lid = self.line(got, "Your stop")["id"]
        self.assertEqual(
            self.line(self.how(), "Your stop")["condition"]["words"],
            "The stop is the price of swept minus 1 percent.",
        )
        st, _, got = self.act(
            f"/lines/{lid}/condition/correct",
            {"words": "Two percent under it, not one."},
            "fix",
        )
        self.assertEqual(st, 200, got)
        cond = self.line(got, "Your stop")["condition"]
        self.assertEqual(
            (cond["words"], cond["asked"]),
            (
                "The stop is the price of swept minus 2 percent.",
                "Two percent under it, not one.",
            ),
        )
        self.assertEqual(
            cond["earlier"][0]["words"],
            "The stop is the price of swept minus 1 percent.",
        )
        prompts = open(
            os.path.join(self.fake_dir, "prompts.jsonl"), encoding="utf-8"
        ).read()
        self.assertIn(
            "NAMES KEPT BY HIS OTHER LINES: swept",
            prompts,
            "the stop may sit on what the context kept",
        )

    def test_a_line_the_facts_cannot_express_is_a_gap_and_a_proposal_the_reader_refuses_too(
        self,
    ):
        self.a_day_of_trades()
        got = self.read_all()
        for i, start in enumerate(
            ("You want a level that is well tested", "You look at the moon")
        ):
            lid = self.line(got, start)["id"]
            self.act(f"/lines/{lid}/keep", {}, f"k{i}")
            st, _, got2 = self.act(f"/lines/{lid}/condition", {}, f"c{i}")
            self.assertEqual(st, 200, got2)
            cond = self.line(got2, start)["condition"]
            self.assertEqual(cond["words"], "The system cannot check this yet.")
            self.assertTrue(cond["gap"])
        self.assertIn(
            "moon", self.line(self.how(), "You look at the moon")["condition"]["gap"]
        )
        lid = self.line(self.how(), "You look at the moon")["id"]
        st, _, got = self.act(f"/lines/{lid}/condition/keep", {}, "ckgap")
        self.assertEqual(
            (st, self.kind(got)), (409, "condition-gap"), "a gap has nothing to keep"
        )

    def test_a_setup_whose_only_open_line_is_a_gap_is_ready_and_says_its_gap(self):
        sid, _ = self.setup_ready()
        got = self.read_all("rd2")
        lid = self.line(got, "You want a level that is well tested")["id"]
        self.act(f"/lines/{lid}/keep", {}, "kg")
        self.act(f"/lines/{lid}/condition", {}, "cg")
        check = next(s for s in self.how()["setups"] if s["id"] == sid)["check"]
        self.assertEqual(
            (check["gaps"], check["waiting"], check["ready"]), (1, 0, True)
        )

    def test_claude_down_writes_nothing(self):
        self.a_day_of_trades()
        got = self.read_all()
        lid = self.line(got, "Your stop")["id"]
        self.act(f"/lines/{lid}/keep", {}, "k1")
        broken = os.path.join(self.fake_dir, "broken.py")
        with open(broken, "w", encoding="utf-8") as f:
            f.write("import sys\nsys.stdin.read()\nsys.exit(1)\n")
        import claude_runner

        claude_runner.CLAUDE_CMD = broken
        st, _, got = self.act(f"/lines/{lid}/condition", {}, "c1")
        self.assertEqual((st, self.kind(got)), (502, "claude-unavailable"))
        self.assertIsNone(self.line(self.how(), "Your stop")["condition"])


class BarCountLock(ConditionsBase):
    def test_his_bar_before_the_count_then_the_count_on_the_history_a_year_and_a_market(
        self,
    ):
        sid, _ = self.setup_ready()
        st, _, got = self.act(f"/setups/{sid}/count", {}, "cn0")
        self.assertEqual((st, self.kind(got)), (409, "bar-first"))
        st, _, got = self.act(f"/setups/{sid}/bar", {"low": 5, "high": 60}, "bar1")
        self.assertEqual(st, 200, got)
        st, _, got = self.act(f"/setups/{sid}/count", {}, "cn1")
        self.assertEqual(st, 202, got)
        check = self.wait_count(sid, 1)
        # what the made up history says: one plan a taken day of the market dealt, from its readable day on. Called off
        # when London ends, the plan never stands into the next taken day
        day = self.known["days"]
        dealt = TH.TD.TP.date_of(
            [d for d in day if d["coin"] == "BTC" and d["kind"] == "taken"][1]
        )  # the day dealt (DayBase.day)
        from_ms = K.readable_days.midnight(dealt)
        want = len(
            [
                d
                for d in day
                if d["coin"] == "BTC" and d["kind"] == "taken" and d["start"] >= from_ms
            ]
        )
        self.assertEqual(
            (check["count"]["formings"], check["count"]["markets"]), (want, 1)
        )
        self.assertEqual(
            check["count"]["rate"], round(want / check["count"]["days"] * 365, 2)
        )
        self.assertIs(check["count"]["exploring"], True, "not locked: exploring")
        self.assertEqual(
            (check["tries"], check["bar"]["low"], check["bar"]["high"]), (1, 5, 60)
        )
        # a new bar keeps the old one and its date beside it
        self.act(f"/setups/{sid}/bar", {"low": 10, "high": 40}, "bar2")
        check = self.setup(sid)["check"]
        self.assertEqual(
            (check["bar"]["low"], check["bars_earlier"][0]["low"]), (10, 5)
        )

    def test_a_setup_not_ready_is_not_counted_or_locked_and_says_what_it_lacks(self):
        sid, _ = self.setup_ready(keep=("You trade when London", "Your stop"))
        self.act(f"/setups/{sid}/bar", {"low": 1, "high": 2}, "bar")
        st, _, got = self.act(f"/setups/{sid}/count", {}, "cn")
        self.assertEqual((st, self.kind(got)), (409, "conditions-not-kept"))
        self.assertIn("entry", got["detail"])
        self.assertEqual(self.setup(sid)["check"]["missing"], ["entry", "target"])

    def test_the_lock_is_a_fingerprint_the_same_again_is_nothing_new_a_change_is_the_next_version(
        self,
    ):
        sid, ids = self.setup_ready()
        st, _, got = self.act(f"/setups/{sid}/lock", {}, "lk0")
        self.assertEqual((st, self.kind(got)), (409, "not-settled"))
        self.settle(sid)
        st, _, got = self.act(f"/setups/{sid}/lock", {}, "lk1")
        self.assertEqual(st, 200, got)
        locks = next(s for s in got["setups"] if s["id"] == sid)["check"]["locks"]
        self.assertEqual([x["version"] for x in locks], [1])
        self.assertIn(
            "The stop is the price of swept minus 1 percent.", locks[0]["words"]
        )
        self.assertIs(
            self.setup(sid)["check"]["locked_now"],
            True,
            "locked as it stands: a lock now adds nothing",
        )
        st, _, got = self.act(f"/setups/{sid}/lock", {}, "lk2")
        self.assertEqual(
            [
                x["version"]
                for x in next(s for s in got["setups"] if s["id"] == sid)["check"][
                    "locks"
                ]
            ],
            [1],
            "nothing new",
        )
        # a count of the locked fingerprint is that version's, not exploring
        self.act(f"/setups/{sid}/bar", {"low": 1, "high": 50}, "bar")
        self.act(f"/setups/{sid}/count", {}, "cn1")
        check = self.wait_count(sid, 1)
        self.assertEqual(
            (check["count"]["exploring"], check["count"]["version"]), (False, 1)
        )
        # a corrected condition: the next lock is version 2, the first kept as it was. The count of it is a second try
        self.act(
            f"/lines/{ids['Your stop']}/condition/correct",
            {"words": "Two percent under it."},
            "fix",
        )
        self.act(f"/lines/{ids['Your stop']}/condition/keep", {}, "fixk")
        self.assertIs(
            self.setup(sid)["check"]["locked_now"], False, "changed since its lock"
        )
        self.act(f"/setups/{sid}/count", {}, "cn2")
        check = self.wait_count(sid, 2)
        self.assertEqual(
            (check["count"]["exploring"], check["tries"]),
            (True, 2),
            "a changed setup counted unlocked is exploring, a try",
        )
        # a corrected condition changes no line: the setup stays settled, and is locked again at once
        st, _, got = self.act(f"/setups/{sid}/lock", {}, "lk3")
        locks = next(s for s in got["setups"] if s["id"] == sid)["check"]["locks"]
        self.assertEqual([x["version"] for x in locks], [1, 2])
        self.assertNotEqual(locks[0]["fingerprint"], locks[1]["fingerprint"])
        self.assertIn(
            "minus 1 percent", locks[0]["words"], "the first version kept as it was"
        )
        # the same fingerprint counted twice is one try
        self.act(f"/setups/{sid}/count", {}, "cn3")
        self.assertEqual(self.wait_count(sid, 2)["tries"], 2)

    def settle(self, sid, key="first"):
        """Two later trades pointed to the setup, read, and its lines settled by him."""
        story = "London took the Asia low and closed back above it, so I wanted the 15m gap."
        later = [
            self.trade("long", story, 420, f"{key}b1"),
            self.trade("long", story, 420, f"{key}b2"),
        ]
        for i, pid in enumerate(later):
            self.post(f"/positions/{pid}/point", {"to": sid}, f"{key}pt{i}")
        self.ids += later
        self.read_all(f"{key}rd")
        st, _, got = self.act(f"/setups/{sid}/settle", {}, f"{key}st")
        self.assertEqual(st, 200, got)


class Family(ConditionsBase):
    def test_a_familys_line_has_one_open_value_each_setup_fills_and_its_correction_changes_every_fingerprint(
        self,
    ):
        self.a_day_of_trades()
        got = self.read_all()
        props = {s["side"]: s for s in got["setups"] if s["status"] == "proposed"}
        L, S = props["long"]["id"], props["short"]["id"]
        self.act(f"/setups/{L}/name", {"name": "Sweep long"}, "n1")
        self.act(f"/setups/{S}/name", {"name": "Sweep short"}, "n2")
        fam = next(
            f for f in self.read_all("rd2")["families"] if f["status"] == "proposed"
        )
        st, _, got = self.act(f"/families/{fam['id']}/condition", {}, "fc0")
        self.assertEqual((st, self.kind(got)), (409, "family-not-named"))
        self.act(f"/families/{fam['id']}/name", {"name": "Sweeps"}, "fn")
        st, _, got = self.act(f"/families/{fam['id']}/condition", {}, "fc1")
        self.assertEqual(st, 200, got)
        self.assertIn(
            "{open}",
            next(f for f in got["families"] if f["id"] == fam["id"])["condition"][
                "words"
            ],
        )
        self.act(f"/families/{fam['id']}/condition/keep", {}, "fck")
        st, _, got = self.act(f"/setups/{L}/fill", {"value": "low"}, "fl")
        self.assertEqual(st, 200, got)
        self.act(f"/setups/{S}/fill", {"value": "high"}, "fs")
        c = K._blank(K.C.course(self.c["id"]))
        long_steps = K.setup_of(c, L)["setup"]["steps"]
        short_steps = K.setup_of(c, S)["setup"]["steps"]
        self.assertEqual(long_steps[0]["checks"][0]["ref"]["where"]["side"], "low")
        self.assertEqual(short_steps[0]["checks"][0]["ref"]["where"]["side"], "high")
        st, _, got = self.act(f"/setups/{S}/fill", {"value": "x" * 30}, "fbad")
        self.assertEqual((st, self.kind(got)), (422, "invalid"))
        # a corrected family line: every setup under it has a new fingerprint, so its next lock is a new version
        before = {x: K.fingerprint(c, K.setup_of(c, x)["setup"]) for x in (L, S)}
        st, _, got = self.act(
            f"/families/{fam['id']}/condition/correct",
            {"words": "On the 15m, not the 5m."},
            "fcx",
        )
        self.assertEqual(st, 200, got)
        self.act(f"/families/{fam['id']}/condition/keep", {}, "fck2")
        c = K._blank(K.C.course(self.c["id"]))
        after = {x: K.fingerprint(c, K.setup_of(c, x)["setup"]) for x in (L, S)}
        self.assertTrue(all(before[x] != after[x] for x in (L, S)), (before, after))


if __name__ == "__main__":
    unittest.main()


class ReviewOne(ConditionsBase):
    """The fresh review of phase 6: each finding with its test."""

    def family(self):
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
        self.act(f"/families/{fam['id']}/condition", {}, "fc")
        self.act(f"/families/{fam['id']}/condition/keep", {}, "fck")
        return L, S, fam["id"]

    def test_a_family_value_is_one_the_place_can_take_and_never_breaks_the_page(self):
        L, S, _ = self.family()
        for i, bad in enumerate(['5m"', "lo\w", "somewhere"]):
            st, _, got = self.act(f"/setups/{L}/fill", {"value": bad}, f"bad{i}")
            self.assertEqual((st, self.kind(got)), (422, "invalid"), bad)
        # one written past the API (a hand edit) is passed over by the fold, and the page still reads
        K.C._write(self.c["id"], "hand", "setup.filled", {"setup": L, "value": '5m"'})
        self.assertEqual(self.req("GET", f"/api/v1/courses/{self.c['id']}/how")[0], 200)
        self.assertEqual(self.act(f"/setups/{L}/fill", {"value": "low"}, "ok")[0], 200)

    def test_a_setup_in_a_family_waits_for_its_own_value(self):
        L, S, fid = self.family()
        c = K._blank(K.C.course(self.c["id"]))
        famline = next(x for x in K.setup_of(c, L)["lines"] if x.get("family"))
        self.assertEqual(
            famline["status"],
            "proposed",
            "kept by the family, waiting for this setup's value",
        )
        self.act(f"/setups/{L}/fill", {"value": "low"}, "fl")
        c = K._blank(K.C.course(self.c["id"]))
        self.assertEqual(
            next(x for x in K.setup_of(c, L)["lines"] if x.get("family"))["status"],
            "kept",
        )

    def test_the_same_setup_counted_again_on_a_later_day_is_a_new_count_and_the_same_try(
        self,
    ):
        sid, _ = self.setup_ready()
        self.act(f"/setups/{sid}/bar", {"low": 1, "high": 300}, "bar")
        self.assertEqual(self.act(f"/setups/{sid}/count", {}, "cn1")[0], 202)
        self.wait_count(sid, 1)
        st, h, got = self.act(f"/setups/{sid}/count", {}, "cn1")
        self.assertEqual(
            (st, h.get("Idempotent-Replayed")),
            (200, "true"),
            "a retry of its key: no second count",
        )
        import simulator_rounds as S

        S.TODAY = lambda: "2025-04-01"  # a month later: the span moved
        self.assertEqual(self.act(f"/setups/{sid}/count", {}, "cn2")[0], 202)
        t0 = time.time()
        while len(K._blank(K.C.course(self.c["id"]))["counts"].get(sid) or []) < 2:
            job = self.setup(sid)["check"]["job"]
            if job and job.get("state") == "failed":
                self.fail(job)
            self.assertLess(time.time() - t0, 120)
            time.sleep(0.3)
        self.assertEqual(
            self.setup(sid)["check"]["tries"], 1, "one fingerprint, one try"
        )

    def test_a_count_that_ends_after_the_simulation_was_archived_writes_nothing(self):
        sid, _ = self.setup_ready()
        c = K._blank(K.C.course(self.c["id"]))
        setup, fp, _ = K._current(c, sid)
        sp = K.span(c)
        K.C._write(self.c["id"], "arch", "course.archived", {})
        K._jobs[(self.c["id"], sid)] = {"state": "running", "done": 0, "of": len(sp)}
        K._count(self.c["id"], sid, fp, setup, sp, "cnx")
        self.assertEqual(K._blank(K.C.course(self.c["id"]))["counts"].get(sid), None)
        self.assertNotIn((self.c["id"], sid), K._jobs)

    def test_a_condition_written_by_another_request_while_claude_answered_refuses_this_one(
        self,
    ):
        self.a_day_of_trades()
        got = self.read_all()
        lid = self.line(got, "Your stop")["id"]
        self.act(f"/lines/{lid}/keep", {}, "k1")
        real = K.ask

        def meanwhile(*a, **k):
            text = real(*a, **k)
            K.C._write(
                self.c["id"],
                "other",
                "condition.proposed",
                {"line": lid, "condition": None, "words": "x", "gap": "y"},
            )
            return text

        K.ask = meanwhile
        try:
            st, _, got = self.act(f"/lines/{lid}/condition", {}, "c1")
        finally:
            K.ask = real
        self.assertEqual((st, self.kind(got)), (409, "condition-changed"))
        self.assertEqual(
            self.line(self.how(), "Your stop")["condition"]["words"],
            "x",
            "the other one stands alone",
        )
