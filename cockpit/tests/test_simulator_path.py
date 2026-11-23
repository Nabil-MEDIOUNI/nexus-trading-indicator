"""The path of a simulation (server/simulator_path.py, docs/simulator.md, The path).

Each level opens only on its evidence, never on a count of days: level 1 when his reasons stop growing, level 2 when his
trades sit in setups he wrote, level 3 when his trades follow those setups, level 4 when each setup is measured and the
Kraken account passed. His reasons and setups are kept only on his word: Claude's reading is a draft. Claude, played here
by a small script, answers with what answer.txt holds. Run with: npm run test:server"""

import os
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_talk as TT

import simulator_courses as C
import simulator_path as P

M, H = 60000, 3600000

FAKE = r"""import sys, os, json
prompt = sys.stdin.read()
here = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(here, "prompts.jsonl"), "a", encoding="utf-8") as f:
    f.write(json.dumps(prompt) + "\n")
with open(os.path.join(here, "answer.txt"), encoding="utf-8") as f:
    print(f.read())
"""


def ray(i, p, at, tf="15m"):
    return {
        "id": i,
        "tool": "horzray",
        "points": [{"t": at, "p": p}],
        "style": {},
        "tf": tf,
        "at": at,
    }


def made_up(n, reasons=None, R=None, checks=None, setups=None, status="locked"):
    """A course of n trades, one a round, in order: reasons[i] its reason ids, R[i] its result, checks[i] its check."""
    rounds, words = {}, {}
    for i in range(n):
        rs = (reasons or [[]] * n)[i]
        for w in rs:
            words.setdefault(w, {"words": f"reason {w}", "n": i})
        pos = {
            "at": 1_700_000_000_000 + i * H,
            "n": 10 + i * 10,
            "side": "long",
            "reasons": rs,
        }
        r = (R or [None] * n)[i]
        if r is not None:
            pos["closed"] = {
                "exit": "target" if r > 0 else "stop",
                "R": r,
                "closed_at": pos["at"] + 30 * M,
            }
        if checks and checks[i] is not None:
            pos["check"] = checks[i]
        rounds[f"r{i + 1}"] = {"positions": [pos]}
    return {
        "status": status,
        "rounds": rounds,
        "reasons": words,
        "setups": setups or {},
    }


def wid(k):
    return P.reason_id(f"reason {k}")


class Gates(unittest.TestCase):
    """The levels, read from made up courses: no server, no Claude."""

    account = {"riskPct": 1.0, "floorPct": -6.0, "targetPct": 10.0, "dayLossPct": 3.0}

    def path(self, c):
        return P.path(c, self.account)

    def test_level_1_opens_on_saturation_never_on_a_count(self):
        # 7 trades bring a new reason each, then 7 quiet: 14 trades, not enough
        rs = [[wid(i)] for i in range(7)] + [[wid(0)]] * 7
        p = self.path(made_up(14, rs))
        self.assertEqual((p["level"], p["done"][0], p["quiet"]), (1, False, 7))
        # one more quiet trade: 15 trades, the last 8 quiet
        p = self.path(made_up(15, rs + [[wid(1)]]))
        self.assertEqual((p["level"], p["done"][0]), (2, True))
        # 30 trades all bringing something new never open it
        p = self.path(made_up(30, [[wid(i)] for i in range(30)]))
        self.assertFalse(p["done"][0])
        # a trade with no reason confirmed counts for nothing
        p = self.path(made_up(16, rs + [[], [wid(1)]]))
        self.assertEqual(p["explained"], 15)

    def test_level_1_stays_open_once_passed(self):
        rs = [[wid(i)] for i in range(7)] + [[wid(0)]] * 8 + [[wid(99)]]
        p = self.path(made_up(16, rs))
        self.assertTrue(p["done"][0])
        self.assertEqual(p["quiet"], 0)

    def saturated(self, extra=0, checks=None, R=None):
        rs = [[wid(i)] for i in range(7)] + [[wid(0)]] * 8 + [[wid(0)]] * extra
        return made_up(15 + extra, rs, R=R, checks=checks)

    def test_level_2_needs_every_explained_trade_in_a_setup_he_keeps(self):
        c = self.saturated()
        keys = [P.trade_key(f"r{i + 1}", 0) for i in range(15)]
        c["setups"] = {
            "sa": {
                "id": "sa",
                "name": "A",
                "parts": {},
                "trades": keys[:14],
                "n": 1000,
                "retired": False,
            }
        }
        p = self.path(c)
        self.assertFalse(p["done"][1])
        self.assertEqual(p["loose"], [keys[14]])
        c["setups"]["sb"] = {
            "id": "sb",
            "name": "B",
            "parts": {},
            "trades": keys[14:],
            "n": 1001,
            "retired": False,
        }
        self.assertTrue(self.path(c)["done"][1])
        c["setups"]["sb"]["retired"] = (
            True  # a setup retired: its trades are loose again
        )
        self.assertFalse(self.path(c)["done"][1])
        c["setups"] = {}  # no setup at all never passes
        self.assertFalse(self.path(c)["done"][1])

    def test_an_edit_of_a_setup_never_sends_him_back_to_level_2(self):
        # the review, 2026-11-22: a typo fixed at level 4 moved the point level 2 reads from past every later trade
        yes = {"setup": "sa", "follows": True}
        c = self.with_setup(20, [{"setup": None, "follows": False}] * 2 + [yes] * 18)
        self.assertTrue(self.path(c)["done"][2])
        c["setups"]["sa"].update(
            n=99999, first_n=155, name="A fixed"
        )  # edited later, first written at 155
        p = self.path(c)
        self.assertEqual((p["done"][1], p["done"][2], p["loose"]), (True, True, []))

    def with_setup(self, extra, checks, R=None):
        c = self.saturated(extra, checks=[None] * 15 + checks, R=R)
        keys = [P.trade_key(f"r{i + 1}", 0) for i in range(15)]
        c["setups"] = {
            "sa": {
                "id": "sa",
                "name": "A",
                "parts": {},
                "trades": keys,
                "n": 155,
                "retired": False,
            }
        }
        return c

    def test_level_3_opens_when_18_of_the_last_20_checks_follow(self):
        yes, no = {"setup": "sa", "follows": True}, {"setup": "sa", "follows": False}
        p = self.path(self.with_setup(20, [no] * 3 + [yes] * 17))
        self.assertEqual((p["done"][2], p["checks"]["follows"]), (False, 17))
        p = self.path(self.with_setup(20, [no] * 2 + [yes] * 18))
        self.assertTrue(p["done"][2])
        p = self.path(self.with_setup(19, [yes] * 19))  # 19 checks: never enough
        self.assertFalse(p["done"][2])

    def test_level_4_needs_each_setup_measured_and_the_account_passed(self):
        yes = {"setup": "sa", "follows": True}
        n = 20 + 30
        wins = (
            [None] * 15 + [None] * 20 + [1.0] * 30
        )  # 30 followed trades at +1 R: +30 percent at 1 percent a trade
        p = self.path(self.with_setup(n, [yes] * n, R=wins))
        self.assertTrue(p["done"][3])
        self.assertTrue(p["can_graduate"])
        self.assertEqual(p["setups"][0]["measure"]["trades"], 30)
        self.assertGreaterEqual(p["account"]["passed"], 1)
        # 29 trades: not measured enough
        p = self.path(self.with_setup(n - 1, [yes] * (n - 1), R=wins[:-1]))
        self.assertFalse(p["done"][3])
        # a losing setup never graduates, whatever the count
        losses = [None] * 35 + [-1.0, 0.5] * 15
        p = self.path(self.with_setup(n, [yes] * n, R=losses))
        self.assertFalse(p["can_graduate"])
        # every trade he named the setup for counts, followed or not: a loser can never be left out
        mixed = [None] * 35 + [1.0] * 15 + [-1.0] * 15
        checks = [yes] * 35 + [yes] * 15 + [{"setup": "sa", "follows": False}] * 15
        p = self.path(self.with_setup(n, checks, R=mixed))
        self.assertEqual(
            (p["setups"][0]["measure"]["trades"], p["setups"][0]["measure"]["total_R"]),
            (30, 0.0),
        )
        self.assertFalse(p["can_graduate"])
        # a graduated course cannot graduate again
        c = self.with_setup(n, [yes] * n, R=wins)
        c["status"] = "graduated"
        self.assertFalse(self.path(c)["can_graduate"])

    def test_a_setup_whose_words_changed_is_measured_afresh(self):
        yes = {"setup": "sa", "follows": True}
        n = 20 + 30
        wins = [None] * 15 + [None] * 20 + [1.0] * 30
        c = self.with_setup(n, [yes] * n, R=wins)
        self.assertEqual(self.path(c)["setups"][0]["measure"]["trades"], 30)
        c["setups"]["sa"]["parts_n"] = (
            10 + 54 * 10
        )  # its parts changed with trade 54 (n = 10 + 10 i): the 10 after it count
        p = self.path(c)
        self.assertEqual(p["setups"][0]["measure"]["trades"], 10)
        self.assertFalse(p["can_graduate"])
        c["setups"]["sa"].pop(
            "parts_n"
        )  # a new name alone keeps parts_n where it was: here the first write
        self.assertEqual(self.path(c)["setups"][0]["measure"]["trades"], 30)

    def test_a_check_not_read_yet_never_counts_and_a_rework_waits_for_new_words(self):
        pending = {"setup": "sa", "follows": None}
        yes = {"setup": "sa", "follows": True}
        p = self.path(self.with_setup(20, [pending] * 2 + [yes] * 18))
        self.assertEqual(
            (p["checks"]["last"], p["done"][2]),
            (18, False),
            "two open trades still to read",
        )
        ended = self.with_setup(
            20, [pending] * 3 + [yes] * 17, R=[None] * 15 + [-1.0] * 3 + [None] * 17
        )
        p = self.path(ended)
        self.assertEqual(
            (p["checks"]["last"], p["checks"]["follows"]),
            (20, 17),
            "an ended trade never checked counts as not following",
        )
        n = 20 + 30
        c = self.with_setup(n, [yes] * n, R=[None] * 35 + [1.0] * 30)
        self.assertTrue(self.path(c)["can_graduate"])
        c["reworks"] = [
            {"setup": "sa", "n": 10**6}
        ]  # reworked after every write of its words
        self.assertFalse(self.path(c)["can_graduate"], "it waits for its new words")
        c["setups"]["sa"]["retired"] = (
            True  # retired instead of reworded: it waits no more (the fifth review)
        )
        self.assertIsNone(self.path(c)["rework"])

    def test_the_same_words_are_the_same_reason(self):
        self.assertEqual(
            P.reason_id("The London low swept"),
            P.reason_id("  the london   low SWEPT "),
        )
        self.assertNotEqual(
            P.reason_id("London low swept"), P.reason_id("London high swept")
        )


class PathBase(TT.TalkBase):
    """A day with a position placed, and Claude answering from answer.txt. No test of its own."""

    def setUp(self):
        super().setUp()
        self.use(FAKE)

    def answer_with(self, text):
        with open(
            os.path.join(self.fake_dir, "answer.txt"), "w", encoding="utf-8"
        ) as f:
            f.write(text)

    def to(self, c, r, at, key):
        st, _, body = self.move(c, r, at, key)
        self.assertEqual(st, 200, body)
        return body

    def draw(self, c, r, drawings, key):
        st, _, body = self.req(
            "PUT",
            f"/api/v1/courses/{c['id']}/rounds/{r['id']}/drawings",
            {"drawings": drawings},
            key=key,
        )
        self.assertEqual(st, 200, body)
        return body

    def base(self, c, r):
        return f"/api/v1/courses/{c['id']}/rounds/{r['id']}"

    def path_of(self, c):
        st, _, body = self.req("GET", f"/api/v1/courses/{c['id']}/path")
        self.assertEqual(st, 200, body)
        return body


class Reasons(PathBase):
    def test_his_reasons_are_read_from_his_words_and_kept_only_on_his_word(self):
        c, r, start = self.placed()
        # an open trade: its reasons wait for its result, on the server too
        st, _, body = self.req("POST", self.base(c, r) + "/reasons/read", {"at": start})
        self.assertEqual((st, body["type"].rsplit("/", 1)[-1]), (409, "trade-open"))
        st, _, body = self.req(
            "POST",
            self.base(c, r) + "/reasons",
            {"at": start, "reasons": [{"words": "x"}]},
            key="w0",
        )
        self.assertEqual((st, body["type"].rsplit("/", 1)[-1]), (409, "trade-open"))
        self.to(c, r, start + 4 * H, "m1")  # played to its target
        # nothing said yet: nothing to read
        st, _, body = self.req("POST", self.base(c, r) + "/reasons/read", {"at": start})
        self.assertEqual((st, body["type"].rsplit("/", 1)[-1]), (409, "no-words"))
        self.answer_with("Why did you take it?")
        self.talk(c, r, start, "The London low was swept and the 15m gap held.", "t1")
        self.answer_with(
            "REASON: new: London low swept\nREASON: w12345678: 15m gap held\nnoise\n**Reason:** new: 4H down"
        )
        st, _, body = self.req("POST", self.base(c, r) + "/reasons/read", {"at": start})
        self.assertEqual(st, 200, body)
        self.assertEqual(
            body["reasons"],
            [
                {"id": None, "words": "London low swept"},
                {
                    "id": None,
                    "words": "15m gap held",
                },  # an id that is none of his reasons reads as new
                {"id": None, "words": "4H down"},
            ],
        )
        self.assertEqual(self.path_of(c)["explained"], 0)  # a draft is never kept
        # Claude never learns a tool from him: the talk's prompt carries the reference, the reading his words only
        prompts = self.prompts()
        self.assertIn("THE TOOLS, FOR YOU ONLY", prompts[0])
        self.assertIn("The London low was swept", prompts[-1])
        # his word: the reasons kept, the same words twice once
        st, _, body = self.req(
            "POST",
            self.base(c, r) + "/reasons",
            {
                "at": start,
                "reasons": [
                    {"words": "London low swept"},
                    {"words": "london  LOW swept"},
                    {"words": "4H down"},
                ],
            },
            key="w1",
        )
        self.assertEqual(st, 201, body)
        self.assertEqual(
            [x["words"] for x in body["positions"][0]["reasons"]],
            ["London low swept", "4H down"],
        )
        p = self.path_of(c)
        self.assertEqual((p["explained"], len(p["reasons"])), (1, 2))
        # the same key again: the first answer, nothing written twice
        st, h, _ = self.req(
            "POST",
            self.base(c, r) + "/reasons",
            {
                "at": start,
                "reasons": [
                    {"words": "London low swept"},
                    {"words": "london  LOW swept"},
                    {"words": "4H down"},
                ],
            },
            key="w1",
        )
        self.assertEqual((st, h.get("Idempotent-Replayed")), (200, "true"))
        # a reason Claude matches to one he gave before shows in his earlier words: what he keeps is what he sees
        known = P.reason_id("London low swept")
        self.answer_with(f"REASON: {known}: the low got taken")
        st, _, body = self.req("POST", self.base(c, r) + "/reasons/read", {"at": start})
        self.assertEqual(body["reasons"], [{"id": known, "words": "London low swept"}])
        # an id made up is never kept: the words get their own
        st, _, body = self.req(
            "POST",
            self.base(c, r) + "/reasons",
            {
                "at": start,
                "reasons": [{"id": "wabcdef12", "words": "The 1H closed up"}],
            },
            key="w9",
        )
        self.assertEqual(st, 201, body)
        self.assertEqual(
            body["positions"][0]["reasons"],
            [{"id": P.reason_id("The 1H closed up"), "words": "The 1H closed up"}],
        )
        # a refusal names the value
        st, _, body = self.req(
            "POST",
            self.base(c, r) + "/reasons",
            {"at": start, "reasons": [{"words": ""}]},
            key="w2",
        )
        self.assertEqual((st, body["errors"][0]["pointer"]), (422, "/reasons/0/words"))
        st, _, body = self.req(
            "POST",
            self.base(c, r) + "/reasons",
            {"at": start + M, "reasons": [{"words": "x"}]},
            key="w3",
        )
        self.assertEqual(st, 409, body)


class Setups(PathBase):
    def explained(self):
        c, r, start = self.placed()
        self.to(
            c, r, start + 4 * H, "m1"
        )  # played to its target: its reasons can be kept
        self.answer_with("ok")
        self.talk(c, r, start, "Swept the low.", "t1")
        st, _, body = self.req(
            "POST",
            self.base(c, r) + "/reasons",
            {"at": start, "reasons": [{"words": "low swept"}]},
            key="w1",
        )
        self.assertEqual(st, 201, body)
        return c, r, start

    def test_a_setup_is_drafted_by_claude_and_written_on_his_word(self):
        c, r, start = self.explained()
        key = P.trade_key(r["id"], 0)
        self.answer_with(
            f"SETUP: London sweep\nCONTEXT: 4H down\nWHERE: London\nENTRY: after the sweep\nSTOP: above the high\n"
            f"TARGET: the Asia low\nPASS: no sweep\nTRADES: {key} r999#0\n\nSETUP: Empty\nTRADES:"
        )
        st, _, body = self.req("POST", f"/api/v1/courses/{c['id']}/setups/draft")
        self.assertEqual(st, 200, body)
        self.assertEqual(body["setups"][0]["name"], "London sweep")
        self.assertEqual(
            body["setups"][0]["trades"], [key]
        )  # a trade of no simulation is left out
        self.assertEqual(body["setups"][0]["parts"]["pass"], "no sweep")
        self.assertEqual(self.path_of(c)["setups"], [])  # a draft is never kept
        draft = body["setups"][0]
        st, _, p = self.req(
            "POST", f"/api/v1/courses/{c['id']}/setups", draft, key="s1"
        )
        self.assertEqual(st, 201, p)
        self.assertEqual(
            [(x["name"], x["trades"]) for x in p["setups"]], [("London sweep", [key])]
        )
        sid = p["setups"][0]["id"]
        # edited: the same id, his new words
        st, _, p = self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/setups",
            {**draft, "id": sid, "name": "London low sweep"},
            key="s2",
        )
        self.assertEqual(
            (st, [x["name"] for x in p["setups"]]), (201, ["London low sweep"])
        )
        # retired: kept in the list, no longer kept by the path
        st, _, p = self.req(
            "POST", f"/api/v1/courses/{c['id']}/setups/{sid}/retire", key="s3"
        )
        self.assertEqual((st, p["setups"][0]["retired"]), (200, True))
        # refused: no words at all, a trade of nothing
        st, _, body = self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/setups",
            {"name": "X", "parts": {}, "trades": []},
            key="s4",
        )
        self.assertEqual(st, 422, body)
        st, _, body = self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/setups",
            {"name": "X", "parts": {"entry": "e"}, "trades": ["r1#9"]},
            key="s5",
        )
        self.assertEqual((st, body["errors"][0]["pointer"]), (422, "/trades"))

    def test_a_trade_is_checked_while_open_and_its_setup_is_locked_at_its_result(self):
        c, r, start = self.placed()
        st, _, p = self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/setups",
            {
                "name": "Sweep",
                "parts": {"entry": "after the sweep", "pass": "no sweep"},
                "trades": [],
            },
            key="s1",
        )
        self.assertEqual(st, 201, p)
        sid = p["setups"][0]["id"]
        self.answer_with("ok")
        self.talk(c, r, start, "The low was swept, I entered after.", "t1")
        self.answer_with("FOLLOWS: no\nNOTE: The entry came before the sweep.")
        st, _, body = self.req(
            "POST", self.base(c, r) + "/checks", {"at": start, "setup": sid}, key="k1"
        )
        self.assertEqual(st, 201, body)
        self.assertEqual(
            {
                k: body["positions"][0]["check"][k]
                for k in ("setup", "follows", "note", "by")
            },
            {
                "setup": sid,
                "follows": False,
                "note": "The entry came before the sweep.",
                "by": "claude",
            },
        )
        ask = self.prompts()[-1]
        self.assertIn("after the sweep", ask)
        self.assertIn("when he passes", ask)
        self.assertIn("The low was swept, I entered after.", ask)
        self.assertNotIn("Claude:", ask)  # only his own words, never Claude's replies
        # the same key with another request is refused, the same request answers the first
        st, _, body = self.req(
            "POST", self.base(c, r) + "/checks", {"at": start, "setup": None}, key="k1"
        )
        self.assertEqual(
            (st, body["type"].rsplit("/", 1)[-1]), (422, "idempotency-key-reused")
        )
        st, h, _ = self.req(
            "POST", self.base(c, r) + "/checks", {"at": start, "setup": sid}, key="k1"
        )
        self.assertEqual((st, h.get("Idempotent-Replayed")), (200, "true"))
        # played to its result: whether it follows may change on his word, its setup never
        self.to(c, r, start + 4 * H, "m1")
        st, _, body = self.req(
            "POST",
            self.base(c, r) + "/checks",
            {"at": start, "setup": sid, "follows": True},
            key="k2",
        )
        self.assertEqual(
            (
                st,
                body["positions"][0]["check"]["follows"],
                body["positions"][0]["check"]["by"],
            ),
            (201, True, "him"),
        )
        st, _, body = self.req(
            "POST", self.base(c, r) + "/checks", {"at": start, "setup": None}, key="k3"
        )
        self.assertEqual((st, body["type"].rsplit("/", 1)[-1]), (409, "setup-locked"))
        # a setup of nothing, a retired one
        st, _, body = self.req(
            "POST",
            self.base(c, r) + "/checks",
            {"at": start, "setup": "snothing1"},
            key="k4",
        )
        self.assertEqual(st, 422, body)
        self.req("POST", f"/api/v1/courses/{c['id']}/setups/{sid}/retire", key="s2")
        st, _, body = self.req(
            "POST",
            self.base(c, r) + "/checks",
            {"at": start, "setup": sid, "follows": False},
            key="k5",
        )
        self.assertEqual(st, 422, body)

    def test_a_trade_with_its_result_and_no_setup_named_stays_out(self):
        c, r, start = self.placed()
        st, _, p = self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/setups",
            {"name": "Sweep", "parts": {"entry": "e"}, "trades": []},
            key="s1",
        )
        self.to(c, r, start + 4 * H, "m1")
        st, _, body = self.req(
            "POST",
            self.base(c, r) + "/checks",
            {"at": start, "setup": p["setups"][0]["id"], "follows": True},
            key="k1",
        )
        self.assertEqual((st, body["type"].rsplit("/", 1)[-1]), (409, "setup-locked"))

    def test_a_simulation_graduates_only_once_level_4_passed(self):
        c, r, start = self.explained()
        st, _, body = self.req("POST", f"/api/v1/courses/{c['id']}/graduate", key="g1")
        self.assertEqual((st, body["type"].rsplit("/", 1)[-1]), (409, "not-ready"))
        self.assertEqual(C.course(c["id"])["status"], "locked")


class PlacedWithItsSetup(PathBase):
    """From level 3 on a trade is placed with its setup named: never named after a result can be seen."""

    def test_from_level_3_a_trade_is_placed_with_its_setup_and_it_never_changes(self):
        c, r, start = self.placed()  # the first trade, before level 3
        self.to(c, r, start + 4 * H, "m1")
        st, _, sp = self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/setups",
            {"name": "Sweep", "parts": {"entry": "e"}, "trades": []},
            key="s1",
        )
        sid = sp["setups"][0]["id"]
        saved = P.path
        P.path = lambda c, account=None: {
            **saved(c, account),
            "done": [True, True, False, False],
        }  # level 3
        try:
            body = {
                "side": "long",
                "stop": 100.0,
                "target": 110.0,
                "at": start + 4 * H,
            }  # the price near 104 by then
            st, _, got = self.req(
                "POST", self.base(c, r) + "/positions", body, key="p2"
            )
            self.assertEqual(
                (st, got["type"].rsplit("/", 1)[-1]), (422, "setup-needed")
            )
            st, _, got = self.req(
                "POST",
                self.base(c, r) + "/positions",
                {**body, "setup": "snothing99"},
                key="p3",
            )
            self.assertEqual(st, 422)
            st, _, got = self.req(
                "POST", self.base(c, r) + "/positions", {**body, "setup": sid}, key="p4"
            )
            self.assertEqual(st, 201, got)
            check = got["positions"][-1]["check"]
            self.assertEqual(
                (check["setup"], check["follows"], check["by"]), (sid, None, "him")
            )
            st, _, got = self.req(
                "POST",
                self.base(c, r) + "/checks",
                {"at": start + 4 * H, "setup": None},
                key="k1",
            )
            self.assertEqual(
                (st, got["type"].rsplit("/", 1)[-1]), (409, "setup-locked")
            )
            st, _, got = self.req(
                "POST",
                self.base(c, r) + "/checks",
                {"at": start + 4 * H, "setup": sid, "follows": True},
                key="k2",
            )
            self.assertEqual(
                (st, got["positions"][-1]["check"]["follows"]), (201, True)
            )
            st, _, got = self.req(
                "POST", f"/api/v1/courses/{c['id']}/graduate", key="g1"
            )
            self.assertEqual(
                (st, got["type"].rsplit("/", 1)[-1]),
                (409, "trade-open"),
                "never with a trade still open",
            )
        finally:
            P.path = saved


class NamedFromLevel1(PathBase):
    """The sixth review: a new setup written at level 3 opens level 2 again, and no trade slips through unnamed then."""

    def test_with_level_2_open_again_a_trade_still_needs_its_name_and_none_comes_later(
        self,
    ):
        c, r, start = self.placed()  # a trade before any setup: placed without a name
        st, _, sp = self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/setups",
            {"name": "Sweep", "parts": {"entry": "e"}, "trades": []},
            key="s1",
        )
        self.assertEqual(st, 201, sp)
        self.to(c, r, start + 4 * H, "m1")
        st, _, got = self.req(
            "POST",
            self.base(c, r) + "/checks",
            {"at": start, "setup": sp["setups"][0]["id"]},
            key="k0",
        )
        self.assertEqual(
            (st, got["type"].rsplit("/", 1)[-1]),
            (409, "setup-locked"),
            "never named after the day moved on",
        )
        saved = P.path
        P.path = lambda c, account=None: {
            **saved(c, account),
            "done": [True, False, False, False],
        }  # level 2 open again
        try:
            body = {"side": "long", "stop": 100.0, "target": 110.0, "at": start + 4 * H}
            st, _, got = self.req(
                "POST", self.base(c, r) + "/positions", body, key="p2"
            )
            self.assertEqual(
                (st, got["type"].rsplit("/", 1)[-1]), (422, "setup-needed")
            )
        finally:
            P.path = saved


if __name__ == "__main__":
    unittest.main()
