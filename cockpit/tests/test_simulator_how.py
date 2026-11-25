"""How you trade, setups and families (docs/simulator-design.md, How you trade and How a setup and a family are made.
the old plan (git 118643b9^), phase 5).

A submitted trade's story is read into six parts (Kept from this day), which he fixes. His days are read into lines in his
words, each resting on the trades and passes it names, which he keeps or drops and corrects. When three of his trades are
alike a setup is proposed, which he names or says is not one way of trading. Two named setups of one idea are proposed as a
family. A trade that fits no setup is pointed to one, made a new setup's, or marked not his way. What is on his chart and
never one of his reasons is listed. Claude proposes, he confirms, and nothing Claude judged enters a number.

Claude is played by a script that answers from what the prompt holds. Run with: npm run test:server"""

import os
import time
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_day as TD

import claude_runner
import simulator_courses as C

# Claude as a script: it reads a trade's story into six parts by the words in it, and reads his days into lines, setups and
# families from the ids the prompt lists, the way a reader of those words would
FAKE = r"""import sys, os, re, json
prompt = sys.stdin.read()
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "prompts.jsonl"), "a", encoding="utf-8") as f:
    f.write(json.dumps(prompt) + "\n")
if "READ THE TRADE" in prompt:
    story = prompt.split("HIS STORY", 1)[1].lower()
    if "asia low" in story:
        print("context: London took the Asia low and closed back above it")
        print("point of interest: the 15m gap under the price")
        print("entry: a limit at the gap's top")
        print("stop: under the low that was taken")
        print("target: the Asia high")
        print("invalidation: a 15m close under the gap")
    else:
        print("context: the 4H trend up")
        print("point of interest: the daily level")
        print("entry: not said")
        print("stop: under the level")
        print("target: the next high")
        print("invalidation: not said")
    sys.exit(0)
if "READ HIS DAYS" in prompt:
    trades = re.findall(r"^TRADE (p\d+) \| day \d+ \| (long|short) \| [^\n]*\ncontext: ([^\n]*)", prompt, re.M)
    passes = re.findall(r"^PASS (r\d+) \|", prompt, re.M)
    named = re.findall(r"^SETUP (s\d+) \| [^|]+ \| (long|short) \| trades: ([^\n]*)", prompt, re.M)
    by = {}
    for pid, side, ctx in trades:
        by.setdefault(ctx.strip(), []).append((pid, side))
    for ctx, ts in by.items():
        print("LINE context | You trade when " + ctx + " | trades: " + ", ".join(p for p, _ in ts) + " | passes: ")
    if passes:
        print("LINE context | You pass when London never takes the Asia low | trades: | passes: " + ", ".join(passes))
    print("LINE stop | Your stop goes under the low that was taken | trades: " + ", ".join(p for p, _, _ in trades) + " | passes: ")
    in_setup = set(x for _, _, ts in named for x in re.findall(r"p\d+", ts))
    for ctx, ts in by.items():
        free = [p for p, s in ts if p not in in_setup]
        for side in ("long", "short"):
            group = [p for p, s in ts if p not in in_setup and s == side]
            if len(group) >= 3:
                print("SETUP " + ", ".join(group) + " | varies: the window / the time of the order")
    longs = [sid for sid, side, _ in named if side == "long"]
    shorts = [sid for sid, side, _ in named if side == "short"]
    if longs and shorts:
        print("FAMILY " + longs[0] + ", " + shorts[0] + " | open: side | London takes a session's extreme and closes back inside")
    print("SETUP p1, p2 | varies: nothing")  # a proposal of two trades: the server never takes it
    sys.exit(0)
print("A reply.")
"""


class HowBase(TD.DayBase):
    """A simulation with plans placed, each cancelled with its story and submitted, on one day. No test of its own."""

    FAKE = FAKE  # the Claude script this class writes: a subclass gives its own

    candles = (
        TD.TheTalks.candles
    )  # the talk's candles from the made up history, never the candle store's file

    def setUp(self):
        super().setUp()
        import simulator_blind as B

        self.real_fetch, B.fetch = B.fetch, self.candles
        self.fake_dir = os.path.join(C.shared.JOURNAL_DIR, "fake-claude")
        os.makedirs(self.fake_dir, exist_ok=True)
        for f in os.listdir(self.fake_dir):
            os.remove(os.path.join(self.fake_dir, f))
        path = os.path.join(self.fake_dir, "fake_claude.py")
        with open(path, "w", encoding="utf-8") as f:
            f.write(self.FAKE)
        claude_runner.CLAUDE_CMD = path

    def tearDown(self):
        import simulator_blind as B

        B.fetch = self.real_fetch
        claude_runner.CLAUDE_CMD = "claude"
        super().tearDown()

    def trade(self, side, story, minute, key, grade=None):
        """A plan far from the price, its story told, cancelled and submitted: a finished trade of his with words."""
        base = self.base
        far = 2.0 if side == "long" else -2.0
        st, _, got = self.plan(
            key, side, base - far, base - 1.5 * far, base + far, minute
        )
        self.assertEqual(st, 201, got)
        pid = self.pid(got)
        self.assertEqual(
            self.req(
                "POST", self.url("/talk"), {"id": pid, "words": story}, key=key + "-t"
            )[0],
            201,
        )
        self.assertEqual(self.cancel(pid, "Not this time.", minute, key + "-x")[0], 200)
        self.assertEqual(self.submit(pid, key + "-s")[0], 200)
        return pid

    def a_day_of_trades(self, kind="taken"):
        c, r, d = self.day(kind)
        self.base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        london = "London took the Asia low and closed back above it, so I wanted the 15m gap."
        trend = "The 4H is up and the price came back to the daily level."
        self.ids = [
            self.trade("long", london, 420, "a1"),
            self.trade("long", london, 420, "a2"),
            self.trade("long", london, 420, "a3"),
            self.trade("long", trend, 420, "a4"),
            self.trade("short", london, 420, "a5"),
            self.trade("short", london, 420, "a6"),
            self.trade("short", london, 420, "a7"),
        ]
        return c, r, d

    def how(self):
        st, _, got = self.req("GET", f"/api/v1/courses/{self.c['id']}/how")
        self.assertEqual(st, 200, got)
        return got

    def read_all(self, key="rd"):
        """Each trade read into its parts, then the days read into lines, setups and families."""
        for i, pid in enumerate(self.ids):
            st, _, got = self.post(f"/positions/{pid}/read", {}, f"{key}-{i}")
            self.assertIn(st, (200, 201), got)
        st, _, got = self.req(
            "POST", f"/api/v1/courses/{self.c['id']}/how/read", {}, key=key
        )
        self.assertEqual(st, 200, got)
        return got

    def act(self, tail, body, key, method="POST"):
        return self.req(method, f"/api/v1/courses/{self.c['id']}{tail}", body, key=key)


class KeptFromThisDay(HowBase):
    def test_a_trades_story_is_read_into_six_parts_and_he_fixes_them(self):
        self.a_day_of_trades()
        pid = self.ids[0]
        # Read my days is offered only once there is something to read (the trader, 2026-11-24: a red refusal)
        self.assertFalse(
            self.req("GET", f"/api/v1/courses/{self.c['id']}/how")[2]["readable"]
        )
        st, _, got = self.post(f"/positions/{pid}/read", {}, "r1")
        self.assertEqual(st, 201, got)
        kept = next(p for p in got["positions"] if p["id"] == pid)["kept"]
        self.assertTrue(
            self.req("GET", f"/api/v1/courses/{self.c['id']}/how")[2]["readable"]
        )
        self.assertEqual(kept["by"], "claude")
        self.assertEqual(
            kept["parts"]["context"],
            "London took the Asia low and closed back above it",
        )
        self.assertEqual(
            sorted(kept["parts"]),
            ["context", "entry", "invalidation", "point of interest", "stop", "target"],
        )
        # read again: once a trade, a retry answers the same
        st, h, again = self.post(f"/positions/{pid}/read", {}, "r1")
        self.assertEqual((st, h.get("Idempotent-Replayed")), (200, "true"))
        # Fix this: his words replace a part, the earlier ones are kept
        fixed = dict(kept["parts"], stop="under the swing low of the 15m")
        st, _, got = self.act(
            f"/rounds/{self.r['id']}/positions/{pid}/kept",
            {"parts": fixed},
            "f1",
            "PUT",
        )
        self.assertEqual(st, 200, got)
        kept = next(p for p in got["positions"] if p["id"] == pid)["kept"]
        self.assertEqual(
            (kept["by"], kept["parts"]["stop"]),
            ("him", "under the swing low of the 15m"),
        )
        self.assertEqual(
            kept["earlier"][0]["parts"]["stop"], "under the low that was taken"
        )
        self.assertTrue(kept["earlier"][0]["until"])

    def test_a_trade_with_no_story_or_not_finished_is_not_read(self):
        c, r, d = self.day("taken")
        self.base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        st, _, got = self.plan(
            "p1", "long", self.base - 2.0, self.base - 3.0, self.base + 2.0, 420
        )
        pid = self.pid(got)
        st, _, got = self.post(f"/positions/{pid}/read", {}, "r1")
        self.assertEqual((st, self.kind(got)), (409, "trade-open"))
        self.cancel(pid, "Not now.", 420, "x1")
        self.submit(pid, "s1")
        st, _, got = self.post(f"/positions/{pid}/read", {}, "r2")
        self.assertEqual((st, self.kind(got)), (409, "no-story"))

    def test_claude_down_writes_nothing_and_says_why(self):
        self.a_day_of_trades()
        self.assertEqual(
            self.post(f"/positions/{self.ids[1]}/read", {}, "r0")[0], 201
        )  # one trade read: his days can be read
        broken = os.path.join(self.fake_dir, "broken.py")
        with open(broken, "w", encoding="utf-8") as f:
            f.write("import sys\nsys.stdin.read()\nsys.exit(1)\n")
        claude_runner.CLAUDE_CMD = broken
        n = len(C.LOG.read(self.c["id"])["events"])
        st, _, got = self.post(f"/positions/{self.ids[0]}/read", {}, "r1")
        self.assertEqual((st, self.kind(got)), (502, "claude-unavailable"))
        st, _, got = self.act("/how/read", {}, "rd")
        self.assertEqual((st, self.kind(got)), (502, "claude-unavailable"))
        self.assertEqual(len(C.LOG.read(self.c["id"])["events"]), n, "nothing written")


class HowYouTrade(HowBase):
    def test_his_days_are_read_into_lines_each_resting_on_what_it_names_and_he_keeps_or_drops_each(
        self,
    ):
        self.a_day_of_trades()
        got = self.read_all()
        lines = {x["words"]: x for x in got["lines"]}
        london = lines[
            "You trade when London took the Asia low and closed back above it"
        ]
        self.assertEqual(
            (london["status"], london["part"], london["trades"], london["passes"]),
            ("proposed", "context", 6, 0),
        )
        st, _, got = self.act(f"/lines/{london['id']}/keep", {}, "k1")
        self.assertEqual(st, 200, got)
        trend = next(
            x for x in got["lines"] if x["words"].startswith("You trade when the 4H")
        )
        st, _, got = self.act(f"/lines/{trend['id']}/drop", {}, "dr1")
        self.assertEqual(st, 200, got)
        kept = {x["words"]: x for x in got["lines"]}
        self.assertEqual(kept[london["words"]]["status"], "kept")
        self.assertEqual(kept[trend["words"]]["status"], "dropped")
        self.assertTrue(kept[london["words"]]["changed"], "the day it last changed")

    def test_correct_it_keeps_the_earlier_words_with_their_date(self):
        self.a_day_of_trades()
        got = self.read_all()
        line = next(x for x in got["lines"] if x["part"] == "stop")
        self.act(f"/lines/{line['id']}/keep", {}, "k1")
        st, _, got = self.act(
            f"/lines/{line['id']}",
            {"words": "Your stop goes under the 15m swing low"},
            "c1",
            "PUT",
        )
        self.assertEqual(st, 200, got)
        now = next(x for x in got["lines"] if x["id"] == line["id"])
        self.assertEqual(now["words"], "Your stop goes under the 15m swing low")
        self.assertEqual(
            now["earlier"][0]["words"], "Your stop goes under the low that was taken"
        )
        st, _, got = self.act(f"/lines/{line['id']}", {"words": "  "}, "c2", "PUT")
        self.assertEqual((st, self.kind(got)), (422, "invalid"))

    def test_a_trade_not_his_way_leaves_the_evidence_of_every_line(self):
        self.a_day_of_trades()
        got = self.read_all()
        stop = next(x for x in got["lines"] if x["part"] == "stop")
        self.assertEqual(stop["trades"], 7)
        st, _, got = self.post(
            f"/positions/{self.ids[3]}/point", {"to": "not-mine"}, "nm"
        )
        self.assertEqual(st, 200, got)
        how = self.how()
        self.assertEqual(
            next(x for x in how["lines"] if x["id"] == stop["id"])["trades"],
            6,
            "the count follows his word",
        )

    def test_reading_again_never_writes_over_his_words(self):
        self.a_day_of_trades()
        got = self.read_all()
        line = next(x for x in got["lines"] if x["part"] == "stop")
        self.act(f"/lines/{line['id']}/keep", {}, "k1")
        self.act(
            f"/lines/{line['id']}",
            {"words": "Your stop goes under the 15m swing low"},
            "c1",
            "PUT",
        )
        got = self.read_all("rd2")
        same = [
            x for x in got["lines"] if x["part"] == "stop" and x["status"] != "dropped"
        ]
        self.assertEqual(
            [x["words"] for x in same],
            ["Your stop goes under the 15m swing low"],
            "his kept line stays, a proposal of the same words is not added",
        )


class Setups(HowBase):
    def test_a_setup_is_proposed_at_three_alike_trades_named_by_him_and_counts_its_trades(
        self,
    ):
        self.a_day_of_trades()
        got = self.read_all()
        props = [s for s in got["setups"] if s["status"] == "proposed"]
        self.assertEqual(
            len(props),
            2,
            "the three longs and the three shorts of London, never the two trades",
        )
        longs = next(s for s in props if s["side"] == "long")
        self.assertEqual(sorted(longs["trades"]), sorted(self.ids[:3]))
        self.assertEqual(longs["varies"], ["the window", "the time of the order"])
        st, _, got = self.act(
            f"/setups/{longs['id']}/name", {"name": "London sweep long"}, "n1"
        )
        self.assertEqual(st, 200, got)
        named = next(s for s in got["setups"] if s["id"] == longs["id"])
        self.assertEqual(
            (named["status"], named["name"], named["count"]),
            ("named", "London sweep long", 3),
        )
        # its lines: the kept lines that rest on all its trades
        line = next(x for x in got["lines"] if x["part"] == "stop")
        self.act(f"/lines/{line['id']}/keep", {}, "k1")
        named = next(s for s in self.how()["setups"] if s["id"] == longs["id"])
        self.assertIn(
            "Your stop goes under the low that was taken",
            [x["words"] for x in named["lines"]],
        )
        # the name is his: never two alike, never empty
        shorts = next(s for s in props if s["side"] == "short")
        st, _, got = self.act(
            f"/setups/{shorts['id']}/name", {"name": "london sweep LONG"}, "n2"
        )
        self.assertEqual((st, self.kind(got)), (409, "name-taken"))
        st, _, got = self.act(f"/setups/{shorts['id']}/decline", {}, "dc")
        self.assertEqual(
            next(s for s in got["setups"] if s["id"] == shorts["id"])["status"],
            "declined",
        )

    def test_a_trade_moved_renamed_merged_and_a_family_of_two_setups(self):
        self.a_day_of_trades()
        got = self.read_all()
        props = {s["side"]: s for s in got["setups"] if s["status"] == "proposed"}
        self.act(f"/setups/{props['long']['id']}/name", {"name": "Sweep long"}, "n1")
        self.act(f"/setups/{props['short']['id']}/name", {"name": "Sweep short"}, "n2")
        # the trade that fits none: pointed to a setup, the counts of both follow
        how = self.how()
        self.assertEqual(how["unfit"], [self.ids[3]])
        st, _, got = self.post(
            f"/positions/{self.ids[3]}/point", {"to": props["long"]["id"]}, "pt"
        )
        self.assertEqual(st, 200, got)
        how = self.how()
        self.assertEqual(
            (
                next(s for s in how["setups"] if s["id"] == props["long"]["id"])[
                    "count"
                ],
                how["unfit"],
            ),
            (4, []),
        )
        self.post(
            f"/positions/{self.ids[3]}/point", {"to": props["short"]["id"]}, "pt2"
        )
        how = self.how()
        counts = {
            s["name"]: s["count"] for s in how["setups"] if s["status"] == "named"
        }
        self.assertEqual(
            counts, {"Sweep long": 3, "Sweep short": 4}, "moved: both counted again"
        )
        # renamed: the earlier name kept
        st, _, got = self.act(
            f"/setups/{props['short']['id']}", {"name": "Sweep sell"}, "rn", "PUT"
        )
        named = next(s for s in got["setups"] if s["id"] == props["short"]["id"])
        self.assertEqual(
            (named["name"], named["earlier"][0]["name"]), ("Sweep sell", "Sweep short")
        )
        # the trade that fit neither, waiting for a new setup: both setups one side each again
        st, _, got = self.post(f"/positions/{self.ids[3]}/point", {"to": "new"}, "pt3")
        self.assertEqual((st, got["new"]), (200, [self.ids[3]]))
        # a family proposed from the two named setups, named by him
        got = self.read_all("rd2")
        fam = next(f for f in got["families"] if f["status"] == "proposed")
        self.assertEqual(
            (sorted(fam["setups"]), fam["open"]),
            (sorted([props["long"]["id"], props["short"]["id"]]), "side"),
        )
        st, _, got = self.act(
            f"/families/{fam['id']}/name", {"name": "London sweeps"}, "fn"
        )
        self.assertEqual(st, 200, got)
        self.assertEqual(
            next(s for s in got["setups"] if s["id"] == props["long"]["id"])["family"],
            fam["id"],
        )
        # merged: every trade goes to the setup it is merged into
        st, _, got = self.act(
            f"/setups/{props['long']['id']}/merge", {"into": props["short"]["id"]}, "mg"
        )
        self.assertEqual(st, 200, got)
        how = self.how()
        merged = {s["id"]: s for s in how["setups"]}
        self.assertEqual(
            (
                merged[props["long"]["id"]]["status"],
                merged[props["short"]["id"]]["count"],
            ),
            ("merged", 6),
        )

    def test_a_proposal_of_fewer_than_three_trades_or_of_trades_already_in_a_setup_is_never_taken(
        self,
    ):
        self.a_day_of_trades()
        got = self.read_all()
        self.assertTrue(all(len(s["trades"]) >= 3 for s in got["setups"]))
        props = {s["side"]: s for s in got["setups"] if s["status"] == "proposed"}
        self.act(f"/setups/{props['long']['id']}/name", {"name": "Sweep long"}, "n1")
        got = self.read_all("rd2")
        taken = [
            s
            for s in got["setups"]
            if s["status"] == "proposed" and set(s["trades"]) & set(self.ids[:3])
        ]
        self.assertEqual(
            taken, [], "a trade already in a named setup is not proposed again"
        )

    def test_its_lines_settle_once_two_later_trades_add_nothing_new_and_he_confirms(
        self,
    ):
        self.a_day_of_trades()
        got = self.read_all()
        london = next(
            x for x in got["lines"] if x["words"].startswith("You trade when London")
        )
        self.act(f"/lines/{london['id']}/keep", {}, "k1")
        longs = next(
            s
            for s in got["setups"]
            if s["status"] == "proposed" and s["side"] == "long"
        )
        self.act(f"/setups/{longs['id']}/name", {"name": "Sweep long"}, "n1")
        setup = lambda: next(x for x in self.how()["setups"] if x["id"] == longs["id"])  # noqa: E731
        self.assertIs(setup()["settle"], False)
        st, _, got = self.act(f"/setups/{longs['id']}/settle", {}, "st0")
        self.assertEqual((st, self.kind(got)), (409, "not-settled"))
        # a trade already in it pointed again is no later trade
        for i, pid in enumerate(self.ids[:2]):
            self.post(f"/positions/{pid}/point", {"to": longs["id"]}, f"again{i}")
        self.assertIs(setup()["settle"], False, "pointed where it already was")
        story = "London took the Asia low and closed back above it, so I wanted the 15m gap."
        later = [
            self.trade("long", story, 420, "b1"),
            self.trade("long", story, 420, "b2"),
        ]
        for i, pid in enumerate(later):
            self.post(f"/positions/{pid}/point", {"to": longs["id"]}, f"pt{i}")
        self.assertIs(
            setup()["settle"], False, "the line has not been read on them yet"
        )
        self.ids += later
        got = self.read_all("rd2")
        line = next(x for x in got["lines"] if x["id"] == london["id"])
        self.assertEqual(
            (line["trades"], line["words"]),
            (8, london["words"]),
            "the evidence grows, the words stay",
        )
        self.assertIn(
            london["id"],
            [x["id"] for x in setup()["lines"]],
            "the line still holds for all its trades",
        )
        self.assertIs(
            setup()["settle"],
            True,
            "two later trades, the line holds for them, no line changed since",
        )
        st, _, got = self.act(f"/setups/{longs['id']}/settle", {}, "st1")
        self.assertEqual(st, 200, got)
        self.assertTrue(
            next(x for x in got["setups"] if x["id"] == longs["id"])["settled"]
        )

    def test_a_line_corrected_after_the_later_trades_takes_settle_away(self):
        self.a_day_of_trades()
        got = self.read_all()
        london = next(
            x for x in got["lines"] if x["words"].startswith("You trade when London")
        )
        self.act(f"/lines/{london['id']}/keep", {}, "k1")
        longs = next(
            s
            for s in got["setups"]
            if s["status"] == "proposed" and s["side"] == "long"
        )
        self.act(f"/setups/{longs['id']}/name", {"name": "Sweep long"}, "n1")
        story = "London took the Asia low and closed back above it, so I wanted the 15m gap."
        later = [
            self.trade("long", story, 420, "b1"),
            self.trade("long", story, 420, "b2"),
        ]
        for i, pid in enumerate(later):
            self.post(f"/positions/{pid}/point", {"to": longs["id"]}, f"pt{i}")
        self.ids += later
        self.read_all("rd2")
        self.act(
            f"/lines/{london['id']}",
            {"words": "You trade when London sweeps the Asia low"},
            "c1",
            "PUT",
        )
        s = next(x for x in self.how()["setups"] if x["id"] == longs["id"])
        self.assertIs(s["settle"], False, "the line changed after the later trades")

    def test_a_merge_never_offers_settle(self):
        self.a_day_of_trades()
        got = self.read_all()
        stop = next(x for x in got["lines"] if x["part"] == "stop")
        self.act(f"/lines/{stop['id']}/keep", {}, "k1")
        props = {s["side"]: s for s in got["setups"] if s["status"] == "proposed"}
        self.act(f"/setups/{props['long']['id']}/name", {"name": "Sweep long"}, "n1")
        self.act(f"/setups/{props['short']['id']}/name", {"name": "Sweep short"}, "n2")
        self.act(
            f"/setups/{props['short']['id']}/merge", {"into": props["long"]["id"]}, "mg"
        )
        s = next(x for x in self.how()["setups"] if x["id"] == props["long"]["id"])
        self.assertEqual(
            (s["count"], s["settle"]),
            (6, False),
            "moved by the merge, never later trades",
        )


class Retries(HowBase):
    def test_each_write_retried_with_its_key_answers_as_it_did(self):
        self.a_day_of_trades()
        got = self.read_all()
        line = next(x for x in got["lines"] if x["part"] == "stop")
        props = {s["side"]: s for s in got["setups"] if s["status"] == "proposed"}
        L, S = props["long"]["id"], props["short"]["id"]
        steps = [
            (f"/lines/{line['id']}/keep", {}, "POST"),
            (
                f"/lines/{line['id']}",
                {"words": "Your stop goes under the 15m swing low"},
                "PUT",
            ),
            (f"/setups/{L}/name", {"name": "Sweep long"}, "POST"),
            (f"/setups/{S}/name", {"name": "Sweep short"}, "POST"),
            (f"/setups/{L}", {"name": "Sweep buy"}, "PUT"),
            (f"/setups/{S}/merge", {"into": L}, "POST"),
        ]
        for i, (tail, body, method) in enumerate(steps):
            first = self.act(tail, body, f"once{i}", method)
            self.assertEqual(first[0], 200, (tail, first[2]))
            st, h, again = self.act(tail, body, f"once{i}", method)
            self.assertEqual(
                (st, h.get("Idempotent-Replayed")), (200, "true"), (tail, again)
            )
            if "name" in body:  # another name under the same key is another request
                st, _, other = self.act(
                    tail, {**body, "name": "Another"}, f"once{i}", method
                )
                self.assertEqual(st, 422, "the key of another request is refused")

    def test_a_list_or_an_object_where_an_id_goes_is_refused_not_a_crash(self):
        self.a_day_of_trades()
        got = self.read_all()
        L = next(
            s
            for s in got["setups"]
            if s["status"] == "proposed" and s["side"] == "long"
        )["id"]
        self.act(f"/setups/{L}/name", {"name": "Sweep long"}, "n1")
        for tail, body in [
            (f"/setups/{L}/merge", {"into": {}}),
            (f"/setups/{L}/family", {"family": []}),
        ]:
            st, _, got = self.act(tail, body, f"bad{tail[-5:]}")
            self.assertEqual((st, self.kind(got)), (422, "invalid"), tail)
        st, _, got = self.post(f"/positions/{self.ids[3]}/point", {"to": []}, "badpt")
        self.assertEqual((st, self.kind(got)), (422, "invalid"))


class EdgeCases(HowBase):
    def test_a_setup_moves_out_of_its_family_and_back_and_never_into_a_proposal(self):
        self.a_day_of_trades()
        got = self.read_all()
        props = {s["side"]: s for s in got["setups"] if s["status"] == "proposed"}
        self.act(f"/setups/{props['long']['id']}/name", {"name": "Sweep long"}, "n1")
        self.act(f"/setups/{props['short']['id']}/name", {"name": "Sweep short"}, "n2")
        fam = next(
            f for f in self.read_all("rd2")["families"] if f["status"] == "proposed"
        )
        st, _, got = self.act(
            f"/setups/{props['long']['id']}/family", {"family": fam["id"]}, "mv0"
        )
        self.assertEqual(
            (st, self.kind(got)), (409, "not-moved"), "a proposed family takes no setup"
        )
        self.act(f"/families/{fam['id']}/name", {"name": "Sweeps"}, "fn")
        st, _, got = self.act(
            f"/setups/{props['long']['id']}/family", {"family": None}, "mv1"
        )
        self.assertEqual(st, 200, got)
        self.assertIsNone(
            next(s for s in got["setups"] if s["id"] == props["long"]["id"])["family"]
        )
        st, _, got = self.act(
            f"/setups/{props['long']['id']}/family", {"family": fam["id"]}, "mv2"
        )
        self.assertEqual(
            next(s for s in got["setups"] if s["id"] == props["long"]["id"])["family"],
            fam["id"],
        )

    def test_two_proposals_that_share_a_trade_one_is_taken_and_a_proposal_short_of_three_free_trades_is_not_named(
        self,
    ):
        self.a_day_of_trades()
        for i, pid in enumerate(self.ids):
            self.post(f"/positions/{pid}/read", {}, f"r{i}")
        c = C.course(self.c["id"])
        import simulator_how as H

        ok = H.checked(
            c,
            {
                "lines": [],
                "families": [],
                "setups": [
                    {"trades": self.ids[:3], "varies": []},
                    {"trades": self.ids[2:5], "varies": []},
                ],
            },
        )
        self.assertEqual(
            [x["trades"] for x in ok["setups"]],
            [self.ids[:3]],
            "a trade fits one proposal of a reading",
        )
        # two proposals of two readings that share a trade: once one is named, the other is short of three free trades
        C._write(
            self.c["id"],
            "sp1",
            "setup.proposed",
            {"id": "s1", "trades": self.ids[:3], "side": "long", "varies": []},
        )
        C._write(
            self.c["id"],
            "sp2",
            "setup.proposed",
            {"id": "s2", "trades": self.ids[2:5], "side": "both", "varies": []},
        )
        self.assertEqual(self.act("/setups/s1/name", {"name": "One"}, "n1")[0], 200)
        st, _, got = self.act("/setups/s2/name", {"name": "Two"}, "n2")
        self.assertEqual((st, self.kind(got)), (409, "trades-taken"))

    def test_a_kept_line_stops_holding_for_a_setup_once_a_trade_it_does_not_rest_on_joins(
        self,
    ):
        self.a_day_of_trades()
        got = self.read_all()
        london = next(
            x for x in got["lines"] if x["words"].startswith("You trade when London")
        )
        self.act(f"/lines/{london['id']}/keep", {}, "k1")
        longs = next(
            s
            for s in got["setups"]
            if s["status"] == "proposed" and s["side"] == "long"
        )
        self.act(f"/setups/{longs['id']}/name", {"name": "Sweep long"}, "n1")

        def has():
            s = next(x for x in self.how()["setups"] if x["id"] == longs["id"])
            return [x["id"] for x in s["lines"]]

        self.assertIn(london["id"], has())
        self.post(f"/positions/{self.ids[3]}/point", {"to": longs["id"]}, "pt")
        self.assertNotIn(
            london["id"], has(), "the line rests on none of the trend trade"
        )

    def test_an_edited_pass_changes_what_was_never_a_reason_and_its_line_keeps_its_evidence(
        self,
    ):
        c, r, d = self.day("near")
        self.ids = []
        self.to(900, "m1")
        self.assertEqual(self.post("/end", {"why": "Nothing to trade."}, "e1")[0], 200)
        got = self.read_all()
        line = next(x for x in got["lines"] if x["words"].startswith("You pass when"))
        self.assertEqual((line["trades"], line["passes"]), (0, 1))
        self.assertIn("EMA channel", got["never"])
        self.assertEqual(
            self.post(
                "/edit", {"why": "The EMA was flat all day, nothing to trade."}, "ed"
            )[0],
            200,
        )
        how = self.how()
        self.assertNotIn("EMA channel", how["never"], "his edited reason names it")
        self.assertEqual(
            next(x for x in how["lines"] if x["id"] == line["id"])["passes"], 1
        )

    def test_trades_waiting_for_a_new_setup_are_proposed_and_named_and_leave_the_list(
        self,
    ):
        self.a_day_of_trades()
        for i, pid in enumerate(self.ids[4:7]):
            self.assertEqual(
                self.post(f"/positions/{pid}/point", {"to": "new"}, f"nw{i}")[0], 200
            )
        self.assertEqual(sorted(self.how()["new"]), sorted(self.ids[4:7]))
        got = self.read_all()
        shorts = next(
            s
            for s in got["setups"]
            if s["status"] == "proposed" and s["side"] == "short"
        )
        self.assertEqual(sorted(shorts["trades"]), sorted(self.ids[4:7]))
        st, _, got = self.act(
            f"/setups/{shorts['id']}/name", {"name": "Sweep short"}, "n1"
        )
        self.assertEqual(st, 200, got)
        self.assertEqual(
            (
                got["new"],
                next(s for s in got["setups"] if s["id"] == shorts["id"])["count"],
            ),
            ([], 3),
        )

    def test_a_family_named_leaves_a_setup_he_placed_in_another_family_where_he_put_it(
        self,
    ):
        self.a_day_of_trades()
        got = self.read_all()
        props = {s["side"]: s for s in got["setups"] if s["status"] == "proposed"}
        L, S = props["long"]["id"], props["short"]["id"]
        self.act(f"/setups/{L}/name", {"name": "Sweep long"}, "n1")
        self.act(f"/setups/{S}/name", {"name": "Sweep short"}, "n2")
        cid = self.c["id"]
        C._write(
            cid,
            "fp1",
            "family.proposed",
            {"id": "f1", "setups": [L, S], "open": "side", "line": "One idea"},
        )
        C._write(
            cid,
            "fp2",
            "family.proposed",
            {"id": "f2", "setups": [L, S], "open": "side", "line": "Another idea"},
        )
        self.act("/families/f2/name", {"name": "Second"}, "fn2")
        self.act("/families/f1/name", {"name": "First"}, "fn1")
        fams = {s["id"]: s["family"] for s in self.how()["setups"]}
        self.assertEqual((fams[L], fams[S]), ("f2", "f2"))

    def test_a_proposal_with_a_broken_id_or_trades_is_passed_over_by_the_fold(self):
        self.a_day_of_trades()
        cid = self.c["id"]
        C._write(
            cid,
            "b1",
            "line.proposed",
            {"id": None, "part": "stop", "words": "x", "trades": [], "passes": []},
        )
        C._write(
            cid,
            "b2",
            "line.proposed",
            {
                "id": "l7",
                "part": "stop",
                "words": "x" * 400,
                "trades": [],
                "passes": [],
            },
        )
        C._write(
            cid,
            "b3",
            "setup.proposed",
            {"id": "s9", "trades": "p1,p2,p3", "side": "long", "varies": []},
        )
        C._write(
            cid,
            "b4",
            "family.proposed",
            {"id": "fx", "setups": ["s1", "s2"], "open": "side"},
        )
        how = self.how()
        self.assertEqual((how["lines"], how["setups"], how["families"]), ([], [], []))

    def test_his_words_name_a_layer_only_as_whole_words(self):
        import simulator_how as H

        self.assertFalse(H._says("the price remained above the level", "ema"))
        self.assertFalse(H._says("the boss of the move", "bos"))
        self.assertFalse(H._says("it was reversing", "rsi"))
        self.assertTrue(H._says("the ema held", "ema"))
        self.assertTrue(H._says("two fair value gaps", "gaps"))
        self.assertTrue(H._says("a 15m bos up", "bos"))


class NeverAReason(HowBase):
    def test_what_is_on_his_chart_and_never_in_his_words_is_listed(self):
        self.a_day_of_trades()
        how = self.how()
        never = how["never"]
        self.assertIn("EMA channel", never)
        self.assertIn("Liquidity swings", never)
        self.assertNotIn("Fair value gaps", never, "he said the gap")
        self.assertNotIn("RSI", never, "not on his chart")


class Speed(HowBase):
    def test_three_hundred_days_and_twelve_setups_read_inside_the_budget(self):
        c, _ = self.create("Many")
        # written the way the server writes them: only the reading is timed
        for i in range(300):
            C._write(
                c["id"],
                f"d{i}",
                "round.dealt",
                {
                    "kind": "blind",
                    "coin": "BTC",
                    "date": f"2023-{1 + i % 12:02d}-{1 + i % 28:02d}",
                },
            )
        cid = c["id"]
        rounds = list(C.course(cid)["rounds"])
        for i, rid in enumerate(rounds[:36]):
            C._write(
                cid,
                f"ln{i}",
                "line.proposed",
                {
                    "id": f"l{i}",
                    "part": "context",
                    "words": f"Line {i}",
                    "trades": [],
                    "passes": [rid],
                },
            )
        for k in range(12):
            C._write(
                cid,
                f"sp{k}",
                "setup.proposed",
                {"id": f"s{k}", "trades": [], "side": "long", "varies": []},
            )
        C._FOLD.clear()
        t0 = time.perf_counter()
        st, _, got = self.req("GET", f"/api/v1/courses/{cid}/how")
        ms = (time.perf_counter() - t0) * 1000
        self.assertEqual(st, 200, got)
        self.assertLess(ms, 400, f"how you trade read cold in {ms:.0f} ms")


if __name__ == "__main__":
    unittest.main()
