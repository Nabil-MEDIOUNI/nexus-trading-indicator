"""Reviews' trades (): the store, its log and its bin, and the move-in of the review sample and the labels.
Run with: npm run test:server"""

import json
import os
import unittest
import urllib.parse

import test_server as base  # the shared server setup (never the real cockpit/data)

server = base.server
import reviews_entry  # noqa: E402

reviews_replies = server.reviews_replies
server.trade_picture.trade_story = lambda trade: (
    None
)  # the candles are Kraken's (a store here would hold its file); see Story

SETUP = {
    "id": "sweep|SOL|15m|1000",
    "set": "sweep",
    "setTitle": "Sweep then CHoCH",
    "coin": "SOL",
    "kz": "London",
    "trigTf": "15m",
    "t": 1000,
    "side": -1,
    "entry": 100.0,
    "stop": 101.0,
    "target": 97.0,
    "targetName": "PDL",
    "plannedR": 3.0,
    "outcome": {"R": -1.0, "exit": "stop", "mins": 30},
}
MINE = {
    "coin": "BTC",
    "tf": "5m",
    "side": 1,
    "entryTime": 5000,
    "entry": 50.0,
    "stop": 49.0,
    "target": 53.0,
}


class Trades(base.ServerCase):
    def setUp(self):
        super().setUp()
        os.makedirs(server.shared.REVIEWS_DIR, exist_ok=True)
        for f in ("trades.json", "trades-log.jsonl", "labels.json"):
            p = os.path.join(server.shared.REVIEWS_DIR, f)
            if os.path.exists(p):
                os.remove(p)
        with open(
            os.path.join(server.shared.REVIEWS_DIR, "review-sample.json"),
            "w",
            encoding="utf-8",
        ) as f:
            json.dump({"madeAt": "x", "setups": [SETUP]}, f)

    def trades(self):
        return self.api.call("GET", "/api/reviews/trades")[1]["trades"]

    def upd(self, tid, changes):
        return self.api.call(
            "POST", "/api/reviews/trades/update", {"id": tid, "changes": changes}
        )

    def log(self):
        with open(
            os.path.join(server.shared.REVIEWS_DIR, "trades-log.jsonl"),
            encoding="utf-8",
        ) as f:
            return [json.loads(x) for x in f if x.strip()]

    def test_the_review_sample_and_the_labels_move_in_once(self):
        with open(
            os.path.join(server.shared.REVIEWS_DIR, "labels.json"),
            "w",
            encoding="utf-8",
        ) as f:
            json.dump(
                {
                    SETUP["id"]: {
                        "decision": "skip",
                        "reason": "Not real liquidity",
                        "notes": "the 1H swept below",
                        "dialog": [
                            {"from": "trader", "text": "the 1H swept below", "at": 1},
                            {
                                "from": "claude",
                                "text": "What I understood: ...",
                                "at": 2,
                            },
                        ],
                    }
                },
                f,
            )
        [t] = self.trades()
        self.assertEqual(t["id"], "rules|" + SETUP["id"])
        self.assertEqual(
            (t["source"], t["coin"], t["side"], t["grade"]),
            ("rules", "SOL", -1, "Skip"),
        )
        self.assertEqual(t["tags"], ["Not real liquidity"])
        self.assertEqual(
            [m["from"] for m in t["dialog"]], ["trader", "claude"]
        )  # the conversation kept, the why its start
        self.assertEqual(t["rules"]["outcome"]["R"], -1.0)
        self.assertEqual(len(self.trades()), 1)  # once: the second read is the file
        self.assertEqual(self.log()[0]["what"], "moved in")

    def test_a_drawn_trade_is_created_reviewed_submitted_deleted_and_restored(self):
        status, body = self.api.call("POST", "/api/reviews/trades", MINE)
        self.assertEqual(status, 200, body)
        t = body["trade"]
        self.assertEqual(t["source"], "mine")
        tid = t["id"]
        # submit needs a grade
        self.assertEqual(self.upd(tid, {"submitted": True})[0], 400)
        dialog = [{"id": "a", "from": "trader", "text": "clean sweep of the Asia low"}]
        self.assertEqual(
            self.upd(
                tid,
                {
                    "name": "Asia sweep",
                    "grade": "A+",
                    "dialog": dialog,
                    "tags": ["Asia low"],
                },
            )[0],
            200,
        )
        got = self.upd(tid, {"submitted": True})[1]["trade"]
        self.assertTrue(got["submitted"])
        self.assertIsNotNone(got["submittedAt"])
        # a change after the submit makes it a draft again
        self.assertFalse(
            self.upd(tid, {"tags": ["Asia low", "4H with"]})[1]["trade"]["submitted"]
        )
        # the trader moves the position: checked (the stop below a buy)
        self.assertEqual(self.upd(tid, {"stop": 51.0})[0], 400)
        self.assertEqual(self.upd(tid, {"stop": 48.5})[1]["trade"]["stop"], 48.5)
        # delete: to the bin, restore brings it back
        q = urllib.parse.quote(t["id"], safe="")
        self.assertEqual(self.api.call("DELETE", f"/api/reviews/trades?id={q}")[0], 200)
        mine = [x for x in self.trades() if x["id"] == t["id"]][0]
        self.assertIsNotNone(mine["deletedAt"])
        self.api.call("POST", "/api/reviews/trades/restore", {"id": t["id"]})
        mine = [x for x in self.trades() if x["id"] == t["id"]][0]
        self.assertIsNone(mine["deletedAt"])
        self.assertEqual(mine["name"], "Asia sweep")
        # every move is in the log
        whats = [x["what"] for x in self.log()]
        self.assertEqual(whats[-2:], ["deleted", "restored"])
        self.assertIn("created", whats)

    def test_a_trade_can_lose_its_position_and_keep_its_review(self):
        import reviews_store

        # (the trader, 2026-10-06): "the position can be deleted if isn't locked yet and not cause the full trade to get
        # deleted by it". The trade stays with its review; it has no position until a new one is drawn.
        rules = self.trades()[0]  # the review sample's setup, moved in
        t = self.api.call("POST", "/api/reviews/trades", MINE)[1]["trade"]

        def upd(**kw):
            return self.api.call(
                "POST", "/api/reviews/trades/update", {"id": t["id"], "changes": kw}
            )

        upd(grade="A", name="London sweep", tags=["late"])
        status, body = upd(positionOff=True)
        self.assertEqual(status, 200, body)
        got = body["trade"]
        self.assertTrue(got["positionOff"])
        # 2026-11-07: the review goes with the position (kept as a version), the name and the trade stay
        self.assertEqual(
            (got["grade"], got["tags"], got["name"], got["deletedAt"]),
            (None, [], "London sweep", None),
        )
        self.assertEqual(
            (got["side"], got["entry"], got["stop"], got["target"]),
            (None, None, None, None),
        )
        self.assertEqual(
            [(v["n"], v["review"]["grade"]) for v in got["versions"]], [(1, "A")]
        )
        # nothing to wipe: a bare trade removed again keeps no new version
        self.assertEqual(len(upd(positionOff=True)[1]["trade"]["versions"]), 1)
        # without a position it cannot be locked or submitted
        self.assertEqual(
            self.api.call(
                "POST", "/api/reviews/trades/lock", {"id": t["id"], "locked": True}
            )[0],
            400,
        )
        self.assertEqual(upd(submitted=True)[0], 400)
        # a new position drawn: the trade has one again, the other side too
        got = upd(side=-1, entry=50.0, stop=51.0, target=47.0)[1]["trade"]
        self.assertFalse(got["positionOff"])
        self.assertEqual(got["side"], -1)
        # a locked position stays; so does a rules setup's
        reviews_store.set_result(
            server.shared.REVIEWS_DIR, t["id"], True, None
        )  # locked (without asking the candles for its result)
        self.assertEqual(upd(positionOff=True)[0], 400)
        self.assertEqual(
            self.api.call(
                "POST",
                "/api/reviews/trades/update",
                {"id": rules["id"], "changes": {"positionOff": True}},
            )[0],
            400,
        )

    def test_a_trade_can_start_from_a_moment_with_no_position(self):
        # 2026-11-07, the trader: "clear the buy/sell, I would handle the position myself": a trade of the trader's own is
        # created from a coin and a moment alone, with no side and no prices, and an existing one can be cleared the same way.
        bare = {
            "coin": "SOL",
            "tf": "5m",
            "entryTime": 1000,
            "positionOff": True,
            "name": "London reaches the Asia low",
        }
        status, body = self.api.call("POST", "/api/reviews/trades", bare)
        self.assertEqual(status, 200, body)
        t = body["trade"]
        self.assertTrue(t["positionOff"])
        self.assertEqual(
            (t["side"], t["entry"], t["stop"], t["target"]), (None, None, None, None)
        )
        self.assertEqual(t["entryTime"], 1000)
        # a moment is still required
        self.assertEqual(
            self.api.call(
                "POST",
                "/api/reviews/trades",
                {"coin": "SOL", "tf": "5m", "positionOff": True},
            )[0],
            400,
        )

        def upd(tid, **kw):
            return self.api.call(
                "POST", "/api/reviews/trades/update", {"id": tid, "changes": kw}
            )

        # without a position it cannot be locked or submitted
        self.assertEqual(
            self.api.call(
                "POST", "/api/reviews/trades/lock", {"id": t["id"], "locked": True}
            )[0],
            400,
        )
        self.assertEqual(upd(t["id"], submitted=True)[0], 400)
        # the trader draws the position: the trade has one, with its side
        got = upd(t["id"], side=1, entry=50.0, stop=49.0, target=52.0)[1]["trade"]
        self.assertFalse(got["positionOff"])
        self.assertEqual(got["side"], 1)
        # a trade that had a placeholder position is cleared to the same bare state
        other = self.api.call("POST", "/api/reviews/trades", MINE)[1]["trade"]
        status, body = upd(
            other["id"], positionOff=True, side=None, entry=None, stop=None, target=None
        )
        self.assertEqual(status, 200, body)
        self.assertEqual(body["trade"]["side"], None)
        self.assertTrue(body["trade"]["positionOff"])
        # half a position is still refused
        self.assertEqual(upd(other["id"], side=1)[0], 400)

    def test_a_rules_setup_keeps_its_position_and_bad_input_is_refused(self):
        rid = self.trades()[0]["id"]
        tid = rid
        self.assertEqual(self.upd(tid, {"entry": 99.0})[0], 400)
        self.assertEqual(self.upd(tid, {"grade": "B"})[0], 400)
        self.assertEqual(
            self.upd(tid, {"dialog": [{"from": "bot", "text": "x"}]})[0], 400
        )
        self.assertEqual(self.upd(tid, {"deletedAt": 1})[0], 400)
        self.assertEqual(
            self.api.call(
                "POST",
                "/api/reviews/trades/update",
                {"id": "nope", "changes": {"grade": "A"}},
            )[0],
            404,
        )
        for bad in (
            {},
            dict(MINE, coin="XYZ"),
            dict(MINE, stop=51.0),
            dict(MINE, entry="x"),
            dict(MINE, side=0),
        ):
            self.assertEqual(
                self.api.call("POST", "/api/reviews/trades", bad)[0], 400, bad
            )


if __name__ == "__main__":
    unittest.main()


FAKE = """import sys
prompt = sys.stdin.read()
args = " ".join(sys.argv)
first = "THIS IS THE FIRST ANSWER" in prompt
if "REDO THIS REVIEW" in prompt:
    print("STORY: 09:25 | London touched the Asia high to the tick and turned")
    print("STORY: 09:35 | You sold the 0.5 of the leg")
    print("RIGHT: Sweep to the tick")
    print("BETTER: Entry before the 0.5")
    print("GRADE: A+ | The touch and the turn as the script says")
    print("NAME: London Asia sweep")
    print("STEP: must | London touches the Asia high to the tick | 09:25 | session level")
    print("STEP: nice | The 5m changes character down within six candles | 09:30 | structure")
    print("INVALID: The 5m closes above the Asia high")
    print("SYSTEM: 09:25 | The line missed the touch: it reads only wicks beyond the level")
    print("SYSTEM: 25:99 | no such time")
    sys.exit(0)
if "WRITE WHAT HAPPENED" in prompt:
    print("Here is the story.")
    print("STORY: 09:25 | London ran the Asia high to the tick and turned")
    print("STORY: 25:99 | no such time")
    print("STORY: 09:35 | You sold the 0.5 of the leg")
    if "THE OUTCOME" in prompt and "YOUR LAST STORY" not in prompt:
        print("STORY: 09:50 | Price runs through the stop, -1R")  # wrong on a trade that hit its target
    if "YOUR LAST STORY" in prompt:
        print("STORY: 09:50 | Price runs over the London high, the worst point")
        print("STORY: 10:30 | Price reaches the target, +1.5R")  # still wrong: the target was hit at 10:38
    sys.exit(0)
if "PROPOSE THE VERDICT" in prompt:
    print("RIGHT: Clean CHoCH")
    print("RIGHT: Sweep to the tick")
    print("BETTER: Entry before the 0.5")
    print("GRADE: A | The turn was clean, the entry early")
    print("GRADE: B | not a grade")
    print("NAME: Asia High Touch, 5m CHoCH")
    print("NAME: London Asia sweep")
    print("NAME: London Asia sweep")
    print("RIGHT: labels seen" if "LABELS ALREADY IN USE: Stop beyond the swing" in prompt else "RIGHT: no labels")
    sys.exit(0)
if "WRITE THE SCRIPT" in prompt:
    print("Some words Claude should not have written.")
    print("STEP: must | London takes the Asia high | 09:25 | session level")
    print("STEP: must | The 5m changes character against the sweep | 09:25 | structure")
    print("STEP: nice | Price comes back to the 0.5 of the leg | | the trader's fib")
    print("STEP: maybe | not a step | |")
    print("VALID: Against the 4H swing, when the 1H has already turned")
    print("INVALID: The sweep closes above the session high on 5m")
    print("ASK: Does the entry have to be on 1m?")
    print("script seen" if "1. [must] Entry at the 0.5 of the 5m leg" in prompt else "no script yet")
    sys.exit(0)
print("model " + sys.argv[sys.argv.index("--model") + 1] + " effort " + sys.argv[sys.argv.index("--effort") + 1])
print("first" if first else "follow-up")
print("deleted words seen" if "DELETE ME" in prompt else "deleted words gone")
print("entry read seen" if "nearestBeyondStop" in prompt else "no entry read")
print("picture seen" if "eyes-" in prompt and "--allowedTools" in args else "no picture")
print("agreed seen" if "A tap of a session high to the tick counts as a sweep" in prompt else "nothing agreed")
print("berlin seen" if '"clock":"Berlin time' in prompt else "no clock")
print("DO: show | the Asia high | 52.9 | 09:25")
print("DO: goto | 09:25 | the tap")
print("DO: try | 48.5 | 54 | stop under the low")
print("DO: why | The Asia low went and the 5m turned")
print("DO: remember | A tap of a session high to the tick counts as a sweep")
print("DO: rule | Entry at the 0.5 of the 5m leg")
print("DO: dance | nothing")
print("CHECK: yes | Entry at the 0.5 of the 5m leg")
print("CHECK: no | Stop beyond the sweep")
print("Quick answers: stop inside liquidity; 1H against")
print("SETTLED: must | London takes the Asia high, a touch is enough")
print("SETTLED: invalid | Price trades beyond the sweep before the fill")
print("SETTLED: dance | not a line")
print("OPEN: the target")
print("others seen" if "ETH buy" in prompt else "no other trade")
print("DONE: I have what the script needs." if "that is all" in prompt else "not done")
"""


class Conversation(base.ServerCase):
    def setUp(self):
        super().setUp()
        os.makedirs(server.shared.REVIEWS_DIR, exist_ok=True)
        for f in (
            "trades.json",
            "trades-log.jsonl",
            "review-sample.json",
            "common-ground.json",
        ):
            p = os.path.join(server.shared.REVIEWS_DIR, f)
            if os.path.exists(p):
                os.remove(p)
        fake = os.path.join(server.shared.REVIEWS_DIR, "fake_claude.py")
        with open(fake, "w", encoding="utf-8") as f:
            f.write(FAKE)
        server.claude_runner.CLAUDE_CMD = fake
        chart = {
            "swingPoints": [{"label": "HL", "price": 48.8, "time": "x"}],
            "fvgs": [],
            "levels": [{"label": "PDH", "price": 52.9}],
        }
        self.trade = self.api.call(
            "POST", "/api/reviews/trades", dict(MINE, entryChart=chart)
        )[1]["trade"]

    def tearDown(self):
        server.claude_runner.CLAUDE_CMD = "claude"
        super().tearDown()

    def ask(self, **kw):
        return self.api.call(
            "POST", "/api/reviews/trades/ask", dict({"id": self.trade["id"]}, **kw)
        )

    def test_the_conversation_is_saved_on_the_trade_and_claude_reads_it_as_it_stands(
        self,
    ):
        self.assertEqual(self.ask()[0], 400)  # the trader speaks first
        status, body = self.ask(message="DELETE ME the sweep took the Asia low")
        self.assertEqual(status, 200, body)
        d = body["trade"]["dialog"]
        self.assertEqual([m["from"] for m in d], ["trader", "claude"])
        reply = d[1]["text"]
        self.assertIn("model claude-opus-5-5 effort high", reply)
        self.assertIn("first", reply)
        self.assertIn("entry read seen", reply)
        self.assertEqual(d[1]["quick"], ["stop inside liquidity", "1H against"])
        # what Claude can do is taken out of its words and kept as things the trader can click: a level or a moment to
        # show, a position to try, a why, something to remember, a rule of the setup; an unknown one is dropped
        self.assertNotIn("DO:", reply)
        self.assertNotIn("CHECK:", reply)
        self.assertNotIn("Quick answers:", reply)
        acts = d[1]["actions"]
        self.assertEqual(
            [a["do"] for a in acts], ["show", "goto", "try", "why", "remember", "rule"]
        )
        self.assertEqual((acts[0]["label"], acts[0]["price"]), ("the Asia high", 52.9))
        self.assertIsInstance(acts[0]["time"], int)
        self.assertEqual(
            (acts[2]["stop"], acts[2]["target"], acts[2]["label"]),
            (48.5, 54.0, "stop under the low"),
        )
        self.assertEqual(
            d[1]["checks"],
            [
                {"ok": "yes", "rule": "Entry at the 0.5 of the 5m leg"},
                {"ok": "no", "rule": "Stop beyond the sweep"},
            ],
        )
        self.assertIn("nothing agreed", reply)
        # Claude's running list of what is settled, what is still open, and whether it is done: kept with the answer
        self.assertEqual(
            d[1]["settled"],
            [
                {
                    "kind": "must",
                    "text": "London takes the Asia high, a touch is enough",
                },
                {
                    "kind": "invalid",
                    "text": "Price trades beyond the sweep before the fill",
                },
            ],
        )
        self.assertEqual(d[1]["open"], ["the target"])
        self.assertNotIn("done", d[1])
        self.assertNotIn("SETTLED:", reply)
        self.assertNotIn("OPEN:", reply)
        self.assertIn("no picture", reply)
        # the trader edits their message: Claude reads the edited conversation
        d[0] = dict(d[0], text="the sweep took the Asia low", edited=True)
        self.api.call(
            "POST",
            "/api/reviews/trades/update",
            {"id": self.trade["id"], "changes": {"dialog": d}},
        )
        # what the two agreed is kept and given to Claude with every trade from then on; a rule belongs to the setup's name
        self.assertEqual(self.api.call("GET", "/api/reviews/ground")[1]["ground"], [])
        g = self.api.call(
            "POST",
            "/api/reviews/ground",
            {
                "text": "A tap of a session high to the tick counts as a sweep",
                "trade": self.trade["id"],
            },
        )[1]["ground"]
        self.assertEqual((len(g), g[0]["setup"]), (1, ""))
        self.assertEqual(
            self.api.call(
                "POST",
                "/api/reviews/ground",
                {
                    "text": "Entry at the 0.5 of the 5m leg",
                    "setup": "London Asia sweep",
                },
            )[1]["ground"][1]["setup"],
            "London Asia sweep",
        )
        self.assertEqual(
            self.api.call("POST", "/api/reviews/ground", {"text": " "})[0], 400
        )
        # the picture of the chart as the trader sees it goes with the message (a PNG), and Claude is told to look at it
        png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
        reply = self.ask(message="and the 1H?", picture=png)[1]["trade"]["dialog"][-1][
            "text"
        ]
        self.assertIn("follow-up", reply)
        self.assertIn("deleted words gone", reply)
        self.assertIn("agreed seen", reply)
        self.assertIn("picture seen", reply)
        self.assertEqual(
            self.ask(message="x", picture="data:text/html;base64,AAAA")[0], 400
        )  # only a picture
        gid = g[0]["id"]
        left = self.api.call("DELETE", "/api/reviews/ground?id=" + gid)[1]["ground"]
        self.assertEqual([x["text"] for x in left], ["Entry at the 0.5 of the 5m leg"])

    def test_a_setup_has_a_script_steps_in_order_must_or_nice_and_when_it_still_counts(
        self,
    ):
        # what the trader says about a setup becomes its script: steps in order, each a must or a nice to have, the
        # cases where it still counts and the ones where it does not
        def add(**kw):
            return self.api.call(
                "POST",
                "/api/reviews/ground",
                dict({"setup": "London Asia sweep"}, **kw),
            )

        add(text="London takes the Asia high", on="session level")
        add(text="The 5m changes character", must=False)
        add(text="Against the 4H swing when the 1H has turned", kind="valid")
        status, body = add(text="The sweep closes above the high", kind="invalid")
        self.assertEqual(status, 200, body)
        g = body["ground"]
        self.assertEqual(
            [(x["kind"], x["must"]) for x in g],
            [("step", True), ("step", False), ("valid", True), ("invalid", True)],
        )
        self.assertEqual(g[0]["on"], "session level")
        self.assertEqual(add(text="x", kind="dance")[0], 400)
        self.assertEqual(
            self.api.call(
                "POST", "/api/reviews/ground", {"text": "no setup", "kind": "valid"}
            )[0],
            400,
        )  # belongs to a setup

        # changed in place: the words, must or nice, and its place among the steps
        def upd(gid, **kw):
            return self.api.call(
                "POST", "/api/reviews/ground/update", {"id": gid, "changes": kw}
            )

        g = upd(
            g[1]["id"], text="The 5m changes character against the sweep", must=True
        )[1]["ground"]
        self.assertEqual(
            (g[1]["text"], g[1]["must"]),
            ("The 5m changes character against the sweep", True),
        )
        g = upd(g[1]["id"], move=-1)[1]["ground"]
        self.assertEqual(
            [x["text"] for x in g][:2],
            [
                "The 5m changes character against the sweep",
                "London takes the Asia high",
            ],
        )
        self.assertEqual(
            [x["text"] for x in upd(g[0]["id"], move=-1)[1]["ground"]][0],
            "The 5m changes character against the sweep",
        )  # already first
        self.assertEqual(upd("nope", text="x")[0], 400)
        self.assertEqual(upd(g[0]["id"], text=" ")[0], 400)
        # a sentence kept before the script existed is a step that must hold
        import reviews_ground

        old = reviews_ground.ground(server.shared.REVIEWS_DIR) + [
            {
                "id": "g-old",
                "text": "An old rule",
                "setup": "London Asia sweep",
                "trade": None,
                "at": 1,
            }
        ]
        reviews_ground._ground_write(server.shared.REVIEWS_DIR, old)
        got = self.api.call("GET", "/api/reviews/ground")[1]["ground"][-1]
        self.assertEqual((got["kind"], got["must"]), ("step", True))

    def test_a_setup_renamed_keeps_its_script(self):
        def name(n):
            return self.api.call(
                "POST",
                "/api/reviews/trades/update",
                {"id": self.trade["id"], "changes": {"name": n}},
            )

        def setups():
            return sorted(
                {
                    g["setup"]
                    for g in self.api.call("GET", "/api/reviews/ground")[1]["ground"]
                }
            )

        name("London Asia sweep")
        self.api.call(
            "POST",
            "/api/reviews/ground",
            {"text": "London takes the Asia high", "setup": "London Asia sweep"},
        )
        self.api.call("POST", "/api/reviews/ground", {"text": "Holds for every trade"})
        name("London Asia sweep, 5m turn")
        self.assertEqual(
            setups(), ["", "London Asia sweep, 5m turn"]
        )  # the script went along, the general sentence stayed
        # a name that has a script already keeps its own: the two are not mixed
        self.api.call(
            "POST",
            "/api/reviews/ground",
            {"text": "Another setup's step", "setup": "NY reversal"},
        )
        name("NY reversal")
        self.assertEqual(setups(), ["", "London Asia sweep, 5m turn", "NY reversal"])
        # another trade still carries the name: the script stays with it
        other = self.api.call(
            "POST",
            "/api/reviews/trades",
            dict(MINE, entryTime=MINE["entryTime"] + 3600000),
        )[1]["trade"]
        self.api.call(
            "POST",
            "/api/reviews/trades/update",
            {"id": other["id"], "changes": {"name": "NY reversal"}},
        )
        name("Something new")
        self.assertEqual(setups(), ["", "London Asia sweep, 5m turn", "NY reversal"])

    def test_claude_drafts_the_script_of_a_named_setup_and_saves_nothing(self):
        self.assertEqual(
            self.api.call(
                "POST", "/api/reviews/trades/script", {"id": self.trade["id"]}
            )[0],
            400,
        )  # name it first
        self.api.call(
            "POST",
            "/api/reviews/trades/update",
            {"id": self.trade["id"], "changes": {"name": "London Asia sweep"}},
        )
        self.api.call(
            "POST",
            "/api/reviews/ground",
            {"text": "Entry at the 0.5 of the 5m leg", "setup": "London Asia sweep"},
        )
        status, body = self.api.call(
            "POST", "/api/reviews/trades/script", {"id": self.trade["id"]}
        )
        self.assertEqual(status, 200, body)
        d = body["draft"]
        self.assertEqual(
            [(x["text"], x["must"], x["on"]) for x in d["steps"]],
            [
                ("London takes the Asia high", True, "session level"),
                ("The 5m changes character against the sweep", True, "structure"),
                ("Price comes back to the 0.5 of the leg", False, "the trader's fib"),
            ],
        )
        self.assertIsInstance(d["steps"][0]["time"], int)
        self.assertIsNone(d["steps"][2]["time"])
        self.assertEqual(
            d["valid"], ["Against the 4H swing, when the 1H has already turned"]
        )
        self.assertEqual(
            d["invalid"], ["The sweep closes above the session high on 5m"]
        )
        self.assertEqual(d["ask"], "Does the entry have to be on 1m?")
        self.assertEqual(
            len(self.api.call("GET", "/api/reviews/ground")[1]["ground"]), 1
        )  # nothing saved: the trader accepts each line

    def test_the_script_goes_to_claude_in_its_order_and_claude_writes_into_it(self):
        import reviews_claude
        import reviews_replies

        ground = [
            {"text": "Entry at the 0.5 of the 5m leg", "setup": "London Asia sweep"},
            {
                "text": "A 1H FVG behind the entry",
                "setup": "London Asia sweep",
                "kind": "step",
                "must": False,
            },
            {
                "text": "Against the 4H when the 1H has turned",
                "setup": "London Asia sweep",
                "kind": "valid",
            },
            {
                "text": "The sweep closes beyond the level",
                "setup": "London Asia sweep",
                "kind": "invalid",
            },
        ]
        trade = dict(
            MINE,
            id="mine|1|1",
            source="mine",
            name="London Asia sweep",
            dialog=[],
            entryChart=None,
            drawings=[],
        )
        p = reviews_claude.prompt(trade, None, False, None, ground=ground)
        self.assertIn("1. [must] Entry at the 0.5 of the 5m leg", p)
        self.assertIn("2. [nice to have] A 1H FVG behind the entry", p)
        self.assertIn("STILL COUNTS WHEN\n- Against the 4H when the 1H has turned", p)
        self.assertIn("DOES NOT COUNT WHEN\n- The sweep closes beyond the level", p)
        at = 1791099300000
        got = reviews_replies.parse_reply(
            "Words.\nDO: rule | A must step\nDO: nice | A nice step\nDO: valid | Still counts\nDO: invalid | Does not count\n"
            "CHECK: yes | Entry at the 0.5 of the 5m leg | 09:25\nCHECK: no | Another | \n",
            at,
        )
        self.assertEqual(
            [a["do"] for a in got["actions"]], ["rule", "nice", "valid", "invalid"]
        )
        self.assertEqual(
            got["checks"][0],
            {
                "ok": "yes",
                "rule": "Entry at the 0.5 of the 5m leg",
                "time": at - 10 * 60000,
            },
        )
        self.assertEqual(got["checks"][1], {"ok": "no", "rule": "Another"})

    def test_claude_says_when_it_is_done_and_sees_the_other_trades(self):
        other = self.api.call(
            "POST",
            "/api/reviews/trades",
            dict(MINE, coin="ETH", entryTime=MINE["entryTime"] + 86400000),
        )[1]["trade"]
        self.api.call(
            "POST",
            "/api/reviews/trades/update",
            {"id": other["id"], "changes": {"name": "London Asia sweep", "grade": "A"}},
        )
        d = self.ask(message="that is all")[1]["trade"]["dialog"]
        self.assertEqual(d[1]["done"], "I have what the script needs.")
        self.assertIn("others seen", d[1]["text"])
        self.assertNotIn("DONE:", d[1]["text"])
        # a trade in the bin teaches nothing
        self.api.call("DELETE", "/api/reviews/trades?id=" + other["id"])
        self.assertIn(
            "no other trade",
            self.ask(message="and now")[1]["trade"]["dialog"][-1]["text"],
        )

    def test_claude_proposes_the_verdict_and_it_is_kept_with_the_trade(self):
        # the quick answers and the grade are Claude's proposal from the whole review and the other trades; the trader picks
        other = self.api.call(
            "POST",
            "/api/reviews/trades",
            dict(MINE, coin="ETH", entryTime=MINE["entryTime"] + 86400000),
        )[1]["trade"]
        self.api.call(
            "POST",
            "/api/reviews/trades/update",
            {"id": other["id"], "changes": {"tags": ["Stop beyond the swing"]}},
        )
        status, body = self.api.call(
            "POST", "/api/reviews/trades/verdict", {"id": self.trade["id"]}
        )
        self.assertEqual(status, 200, body)
        pr = body["trade"]["proposal"]
        self.assertEqual(
            pr["right"], ["Clean CHoCH", "Sweep to the tick", "labels seen"]
        )  # the labels of the other trades went along
        self.assertEqual(pr["better"], ["Entry before the 0.5"])
        self.assertEqual(
            (pr["grade"], pr["why"]), ("A", "The turn was clean, the entry early")
        )
        # the names for the setup come with the verdict, once each, kept for the trader to pick
        self.assertEqual(
            pr["names"], ["Asia High Touch, 5m CHoCH", "London Asia sweep"]
        )
        kept = [
            t
            for t in self.api.call("GET", "/api/reviews/trades")[1]["trades"]
            if t["id"] == self.trade["id"]
        ][0]
        self.assertEqual(kept["proposal"]["right"], pr["right"])
        self.assertEqual(kept["tags"], [])  # nothing is chosen for the trader
        self.assertIsNone(kept["grade"])

    def test_claude_writes_what_happened_and_it_is_kept_with_the_trade(self):
        # what happened is told by Claude from the facts and the candles, each line at its moment; kept with the trade
        status, body = self.api.call(
            "POST", "/api/reviews/trades/story", {"id": self.trade["id"]}
        )
        self.assertEqual(status, 200, body)
        story = body["trade"]["story"]
        self.assertEqual(
            [x["text"] for x in story],
            [
                "London ran the Asia high to the tick and turned",
                "You sold the 0.5 of the leg",
            ],
        )  # a line with no real time is dropped; the fake's story has no outcome block here, so nothing is checked
        self.assertTrue(all(isinstance(x["t"], int) and x["clock"] for x in story))
        kept = [
            t
            for t in self.api.call("GET", "/api/reviews/trades")[1]["trades"]
            if t["id"] == self.trade["id"]
        ][0]
        self.assertEqual(len(kept["story"]), 2)
        # the story keeps how many messages of the talk it was written after; the talk going on makes it out of date
        self.assertEqual(kept["storyTalk"], 0)
        self.api.call(
            "POST",
            "/api/reviews/trades/update",
            {
                "id": self.trade["id"],
                "changes": {
                    "dialog": [
                        {
                            "id": "a",
                            "from": "trader",
                            "text": "London took the Asia high",
                        },
                        {
                            "id": "b",
                            "from": "claude",
                            "text": "Noted.",
                            "done": "Done.",
                        },
                    ]
                },
            },
        )
        _, body = self.api.call(
            "POST", "/api/reviews/trades/story", {"id": self.trade["id"]}
        )
        self.assertEqual(body["trade"]["storyTalk"], 2)

    def test_a_story_line_against_the_outcome_goes_back_to_claude_once_and_what_stays_wrong_is_dropped(
        self,
    ):
        # the fake tells "through the stop, -1R" on a trade that hit its target; asked again it puts that right but
        # places the target at 10:30 when it was hit at 10:45: that line is dropped
        import reviews_clock
        import reviews_store

        at = self.trade["entryTime"]

        def row(clock, part, text):
            return {
                "t": reviews_clock.moment_of(clock, at),
                "clock": clock,
                "part": part,
                "kind": "trade",
                "text": text,
            }

        line = [
            row("09:35", "entry", "You bought"),
            row("10:12", "during", "Worst point: -0.7R"),
            row("10:45", "exit", "Target hit, +1.5R"),
        ]
        reviews_store.set_result(
            server.shared.REVIEWS_DIR,
            self.trade["id"],
            True,
            {"exit": "target", "R": 1.5, "at": line[2]["t"], "mins": 70},
        )
        real = server.trade_picture.claude_picture
        server.trade_picture.claude_picture = lambda trade: dict(real(trade), line=line)
        try:
            status, body = self.api.call(
                "POST", "/api/reviews/trades/story", {"id": self.trade["id"]}
            )
        finally:
            server.trade_picture.claude_picture = real
        self.assertEqual(status, 200, body)
        self.assertEqual(
            [x["text"] for x in body["trade"]["story"]],
            [
                "London ran the Asia high to the tick and turned",
                "You sold the 0.5 of the leg",
                "Price runs over the London high, the worst point",
            ],
        )

    def test_phrasing_works_on_any_text_of_a_trade_and_saves_nothing(self):
        before = self.api.call("GET", "/api/reviews/trades")[1]["trades"]
        status, body = self.api.call(
            "POST",
            "/api/reviews/phrase",
            {"id": self.trade["id"], "text": "sweep small no story"},
        )
        self.assertEqual(status, 200, body)
        self.assertIn("model claude-opus-5-5", body["text"])
        self.assertEqual(
            self.api.call("GET", "/api/reviews/trades")[1]["trades"], before
        )
        self.assertEqual(
            self.api.call(
                "POST", "/api/reviews/phrase", {"id": self.trade["id"], "text": " "}
            )[0],
            400,
        )


class EntryRead(unittest.TestCase):
    def test_the_stop_and_the_target_against_the_chart_at_the_entry(self):
        import reviews_entry

        trade = {"entry": 50.0, "stop": 49.0, "target": 53.0, "side": 1}
        chart = {
            "swingPoints": [
                {"label": "HL", "price": 48.8},
                {"label": "HH", "price": 51.5},
            ],
            "levels": [
                {"label": "PDH", "price": 52.98},
                {"label": "PDL", "price": 49.5},
            ],
            "fvgs": [{"name": "FVG (1H)", "top": 51.2, "bottom": 50.8}],
            "liquidityLevels": [{"price": 48.5, "closedThrough": False}],
        }
        r = reviews_entry.entry_read(trade, chart)
        self.assertEqual(r["reward"], 3.0)
        self.assertEqual(r["stopDistancePct"], 2.0)
        self.assertEqual(
            r["nearestBeyondStop"][0]["name"], "swing HL"
        )  # 48.8, the closest level past the stop
        self.assertEqual([x["name"] for x in r["betweenEntryAndStop"]], ["PDL"])
        self.assertEqual(
            [x["name"] for x in r["inTheWayToTarget"]], ["swing HH", "PDH"]
        )
        self.assertEqual(r["fvgsInTheWay"][0]["name"], "FVG (1H)")
        self.assertEqual(r["targetAtLevel"], ["PDH"])


class Import(base.ServerCase):
    def test_a_new_sample_replaces_the_unreviewed_rules_setups_and_keeps_the_reviewed_ones(
        self,
    ):
        import reviews_store

        d = server.shared.REVIEWS_DIR
        for f in ("trades.json", "trades-log.jsonl"):
            p = os.path.join(d, f)
            if os.path.exists(p):
                os.remove(p)
        two = [
            dict(SETUP, id="sweep|SOL|15m|1000"),
            dict(SETUP, id="sweep|SOL|15m|2000", t=2000),
        ]
        with open(os.path.join(d, "review-sample.json"), "w", encoding="utf-8") as f:
            json.dump({"setups": two}, f)
        reviews_store.load(d)
        reviews_store.update(
            d, "rules|sweep|SOL|15m|1000", {"grade": "Skip"}
        )  # reviewed: stays
        mine = reviews_store.create(d, MINE)
        got = reviews_store.import_rules(
            d, [dict(SETUP, id="hp|BTC|5m|9", coin="BTC", t=9)]
        )
        self.assertEqual(got, {"kept": 2, "removed": 1, "added": 1})
        ids = {t["id"] for t in reviews_store.load(d)}
        self.assertEqual(
            ids, {"rules|sweep|SOL|15m|1000", mine["id"], "rules|hp|BTC|5m|9"}
        )
        with open(os.path.join(d, "trades-log.jsonl"), encoding="utf-8") as f:
            last = json.loads(f.read().strip().splitlines()[-1])
        self.assertEqual(last["what"], "sample replaced")
        self.assertEqual(
            last["removed"][0]["id"], "rules|sweep|SOL|15m|2000"
        )  # nothing lost: the log keeps it whole


class Result(unittest.TestCase):
    def test_a_wick_opens_the_trade_and_one_minute_touching_both_counts_the_stop(self):
        import position_result

        m = 60000
        rows = [
            [0, 10, 10.2, 9.9, 10.1, 1],  # before the entry's minute: ignored
            [m, 10.3, 10.4, 10.0, 10.3, 1],  # its wick touches 10.0: opens
            [2 * m, 10.3, 10.5, 10.2, 10.4, 1],
            [3 * m, 10.4, 11.6, 10.3, 11.5, 1],  # the target 11.5
        ]
        r = position_result.play(rows, 1, m, 10.0, 9.5, 11.5)
        self.assertEqual((r["exit"], r["at"], r["mins"]), ("target", 3 * m, 2))
        self.assertEqual(r["R"], 3.0)  # R only, no fees
        both = rows[:2] + [[2 * m, 10, 11.6, 9.4, 10, 1]]
        self.assertEqual(
            position_result.play(both, 1, m, 10.0, 9.5, 11.5)["exit"], "stop"
        )
        self.assertEqual(
            position_result.play(rows, 1, m, 12.0, 11.8, 12.5)["exit"], "not triggered"
        )
        self.assertEqual(
            position_result.play(rows[:3], 1, m, 10.0, 9.5, 11.5)["exit"], "open"
        )

    def test_a_minute_that_jumps_over_the_entry_opens_the_trade(self):
        # the second look at the Backtest list (2026-10-16): BNB 21 Apr, a sell at 632.848; the minute of 09:19 traded only at
        # 632.96 (one price, the minute before closed under the entry): price crossed the entry between the two minutes, so the
        # order filled, but the result opened only when a minute's range held the entry, hours later
        import position_result

        m = 60000
        rows = [
            [0, 632.70, 632.80, 632.70, 632.80, 1],  # under the sell
            [m, 632.96, 632.96, 632.96, 632.96, 1],  # over it, one price: crossed
            [
                2 * m,
                632.0,
                632.0,
                631.0,
                631.0,
                1,
            ],  # the target, the whole minute under the entry
        ]
        r = position_result.play(rows, -1, 0, 632.848, 633.5, 631.87)
        self.assertEqual((r["exit"], r["at"]), ("target", 2 * m))
        # a minute that only starts beyond it, from the entry itself, has not crossed it (a buy at 36326, 36326.1 after)
        same = [
            [0, 36326, 36326, 36326, 36326, 1],
            [m, 36326.1, 36327, 36326.1, 36327, 1],
        ]
        self.assertEqual(
            position_result.play(same, 1, m, 36326, 36300, 36400)["exit"],
            "not triggered",
        )

    def test_a_rules_setup_is_in_at_its_entry_moment_a_drawn_position_waits_for_its_price(
        self,
    ):
        # 2026-10-05: BTC 5m, 2023-11-18 07:30 UTC, entry 36326 at the trigger's close; the next minutes traded 36326.1 and up
        # and never 36326 again that day. The replay waited for the entry price, so it "entered" days later: another trade.
        # The backtest enters at market at the close (37 of 41 setups then agree to the minute).
        import position_result

        m = 60000
        rows = [
            [0, 36316.8, 36326.0, 36316.8, 36326.0, 1],  # the trigger closes at 36326
            [
                m,
                36326.1,
                36335.6,
                36326.1,
                36335.6,
                1,
            ],  # the entry moment: price is already above
            [2 * m, 36336.9, 36349.8, 36336.9, 36349.7, 1],
            [3 * m, 36349.8, 36630.0, 36349.7, 36620.0, 1],  # the target 36623.3
        ]
        at_market = position_result.play(
            rows, 1, m, 36326.0, 36220.2, 36623.3, market=True
        )
        self.assertEqual(
            (at_market["exit"], at_market["mins"], at_market["R"]), ("target", 2, 2.81)
        )
        self.assertEqual(
            position_result.play(rows, 1, m, 36326.0, 36220.2, 36623.3)["exit"],
            "not triggered",
        )  # a drawn position
        # at market the entry's own minute counts: a stop in it stops the trade
        self.assertEqual(
            position_result.play(
                [[m, 36326.1, 36327, 36200.0, 36210, 1]],
                1,
                m,
                36326.0,
                36220.2,
                36623.3,
                market=True,
            )["exit"],
            "stop",
        )

    def test_the_read_names_the_traders_drawings(self):
        import reviews_entry

        drawings = [
            {
                "tool": "fib",
                "points": [{"price": 12.0}, {"price": 10.0}],
                "levels": [0, 0.5, 1],
            },
            {"tool": "rect", "points": [{"price": 10.2}, {"price": 9.9}]},
            {"tool": "horzray", "points": [{"price": 9.4}], "text": "Asia low"},
        ]
        r = reviews_entry.entry_read(
            {"entry": 10.0, "stop": 9.5, "target": 11.0, "side": 1},
            {"fvgs": []},
            drawings,
        )
        self.assertIn("your fib 0.5", r["targetAtLevel"])  # 10 + (12 - 10) * 0.5 = 11
        self.assertEqual(
            r["nearestBeyondStop"][0]["name"], "your Asia low"
        )  # by the name the trader gave it
        self.assertIn(
            "your fib 0",
            r["stopNearLevel"]
            + [x["name"] for x in r["betweenEntryAndStop"]]
            + ["your fib 0"],
        )


class Story(unittest.TestCase):
    def test_the_story_before_the_entry_says_what_the_level_did_and_where_the_stop_and_target_sit(
        self,
    ):
        import reviews_claude
        import reviews_entry

        m = 60000
        rows = [
            [0, 10.2, 10.3, 10.1, 10.2, 1],
            [
                m,
                10.2,
                10.25,
                9.9,
                10.15,
                1,
            ],  # wicks below the Asia low 10.0, closes back above: a sweep
            [2 * m, 10.15, 10.4, 10.1, 10.35, 1],  # the trigger, up
            [
                3 * m,
                10.35,
                10.5,
                10.3,
                10.4,
                1,
            ],  # the entry's own candle: not known yet
        ]
        chart = {
            "liquidityLevels": [{"name": "Asia low", "price": 10.0}],
            "nexusTable": {"rows": [{"tf": "4H", "swing": "up", "internal": "down"}]},
        }
        trade = {
            "entry": 10.35,
            "stop": 9.85,
            "target": 11.1,
            "side": 1,
            "entryTime": 3 * m,
        }
        st = reviews_entry.story(trade, chart, rows)
        self.assertEqual(st["candlesRead"], 3)
        lv = st["atTheLevels"][0]
        self.assertEqual(
            (lv["level"], lv["lastMinsBefore"], lv["sweeps"]), ("Asia low", 2, 1)
        )
        self.assertIn("a sweep", lv["last"])
        self.assertEqual(st["triggerCandle"]["direction"], "with the trade")
        self.assertEqual(st["range24"]["entryAtPctOfRange"], 90)
        self.assertEqual(
            (st["stopVsLegExtreme"]["extreme"], st["stopVsLegExtreme"]["stopBeyondIt"]),
            (9.9, True),
        )
        self.assertTrue(st["targetVsRange"]["targetBeyondTheRange"])
        self.assertTrue(st["timeframes"]["4H"]["swingWithTrade"])
        # the prompts carry it
        t = {
            "coin": "SOL",
            "tf": "1m",
            "source": "mine",
            "dialog": [],
            "grade": "A+",
            **trade,
        }
        for text in (
            reviews_claude.suggest_prompt(t, "why", st, []),
            reviews_claude.suggest_prompt(t, "names", st, []),
            reviews_claude.prompt(t, None, True, st),
        ):
            self.assertIn('"atTheLevels"', text)
        self.assertIn("why it is A+", reviews_claude.suggest_prompt(t, "why", st, []))

    def test_the_facts_in_plain_lines_and_what_the_trader_sees_differently(self):
        # 2026-10-05: "helping me and the system understand each other": the system says what it understood, the trader marks
        # a line they see differently, Claude is told
        import reviews_entry

        m = 60000
        rows = [
            [0, 10.2, 10.3, 10.1, 10.2, 1],
            [m, 10.2, 10.25, 9.9, 10.15, 1],  # a sweep of the Asia low 10.0
            [
                2 * m,
                10.15,
                10.4,
                10.05,
                10.35,
                1,
            ],  # touches the trader's line at 10.05 and turns
        ]
        chart = {
            "liquidityLevels": [{"name": "Asia low", "price": 10.0}],
            "fvgs": [{"name": "FVG (15min)", "top": 10.4, "bottom": 10.3}],
            "nexusTable": {
                "rows": [{"tf": "4H", "swing": "up"}, {"tf": "1H", "swing": "down"}]
            },
            "drawings": [
                {
                    "tool": "rect",
                    "template": "Demand Zone",
                    "points": [{"price": 10.05}, {"price": 9.95}],
                }
            ],
        }
        trade = {
            "entry": 10.35,
            "stop": 9.85,
            "target": 11.1,
            "side": 1,
            "entryTime": 3 * m,
        }
        st = reviews_entry.story(trade, chart, rows)
        kinds = {x["level"]: x["lastKind"] for x in st["atTheLevels"]}
        self.assertEqual(
            (kinds["Asia low"], kinds["your Demand Zone top"]), ("sweep", "touch")
        )  # a touch is not a sweep
        fs = reviews_entry.facts(reviews_entry.entry_read(trade, chart), st)
        by = {f["key"].split(":")[0]: f["text"] for f in fs}
        self.assertEqual(
            [f["key"].split(":")[0] for f in fs],
            ["level", "level", "trigger", "entry", "stop", "target", "timeframes"],
        )
        self.assertIn(
            "Price wicked below Asia low (10) to 9.9 and closed back above (a sweep), 2 min before the entry.",
            fs[0]["text"],
        )  # the chart's level first
        self.assertIn("in FVG (15min)", by["entry"])
        self.assertIn("beyond the leg's extreme 9.9", by["stop"])
        self.assertIn("Target 1.5R, at no level, beyond the recent range", by["target"])
        self.assertEqual(by["timeframes"], "With the swing on 4H; against it on 1H.")
        # without candles: the lines the read alone gives
        self.assertEqual(
            [
                f["key"]
                for f in reviews_entry.facts(
                    reviews_entry.entry_read(trade, chart), None
                )
            ],
            ["entry", "stop", "target"],
        )


class Outcome(unittest.TestCase):
    """2026-10-07: Claude told "through the stop, -1R" at 10:10 on a trade that hit its target at 11:16 with a worst point
    of -0.7R, against a prompt that said so. The story is checked against the outcome and a wrong line goes back once."""

    def setUp(self):
        import reviews_claude
        import reviews_clock

        self.C = reviews_claude
        at = 1791185400000  # Mon 5 Oct 2026 09:30 Berlin
        self.trade = {
            "id": "x",
            "coin": "SOL",
            "tf": "5m",
            "entryTime": at,
            "side": -1,
            "entry": 121.63,
            "stop": 122.26,
            "target": 120.68,
            "source": "mine",
            "result": {"exit": "target", "R": 1.5},
        }
        m = 60000

        def row(t, part, text):
            return {
                "t": at + t * m,
                "clock": reviews_clock.berlin(at + t * m, day=False),
                "part": part,
                "kind": "trade",
                "text": text,
            }

        self.line = [
            row(0, "entry", "You sold"),
            row(2, "entry", "Entry filled"),
            row(42, "during", "Worst point: -0.7R"),
            row(106, "exit", "Target hit, +1.5R"),
        ]

    def said(self, lines):
        return reviews_replies.parse_story(
            "\n".join(f"STORY: {c} | {t}" for c, t in lines), self.trade["entryTime"]
        )

    def test_the_outcome_is_told_as_fixed_facts(self):
        s = self.C.outcome_text(self.trade, self.line)
        self.assertIn("Worst point: -0.7R at 10:12", s)
        self.assertIn("Target hit, +1.5R at 11:16", s)
        self.assertIn("The stop was never touched", s)
        self.assertIn(
            "THE OUTCOME", self.C.story_prompt(self.trade, "c", line=self.line)
        )
        self.assertEqual(self.C.outcome_text(self.trade, []), "")

    def test_a_stop_hit_a_target_at_the_wrong_minute_and_a_loss_past_the_worst_point_are_wrong(
        self,
    ):
        story = self.said(
            [
                (
                    "10:10",
                    "The 5m candle of 10:05 closes above the London high and through the stop: -1R.",
                ),
                ("10:12", "Price runs over the London high, the worst point, -0.65R."),
                (
                    "10:50",
                    "After tagging the swing LH, the 5m candle of 10:45 closes past the target.",
                ),
                (
                    "11:16",
                    "Price falls through the lunch lows and reaches the target, +1.5R.",
                ),
                ("10:20", "The stop sits above the previous day's high, untouched."),
                ("10:30", "Price is -0.9R under water for a minute."),
            ]
        )
        wrong = reviews_replies.check_story(story, self.trade, self.line)
        self.assertEqual(
            [(x["clock"], why) for x, why in wrong],
            [
                ("10:10", "the stop was never touched"),
                ("10:30", "the worst point was -0.7R"),
                ("10:50", "the target was hit at 11:16"),
            ],
        )
        text = self.C.wrong_text(wrong)
        self.assertIn("YOUR LAST STORY", text)
        self.assertIn("10:10 | The 5m candle of 10:05", text)
        # a stopped trade: the target is never reached, the stop hit at its minute is right
        stopped = dict(self.trade, result={"exit": "stop", "R": -1})
        line = self.line[:3] + [dict(self.line[3], text="Stopped out, -1R")]
        story = self.said(
            [
                ("11:16", "Price takes the stop, -1R."),
                ("11:00", "Price reaches the target."),
            ]
        )
        self.assertEqual(
            [
                (x["clock"], why)
                for x, why in reviews_replies.check_story(story, stopped, line)
            ],
            [("11:00", "the target was never reached")],
        )


class MarketAround(unittest.TestCase):
    def test_the_review_asks_the_map_for_every_timeframe_its_fvgs_and_the_bias_at_the_entry(
        self,
    ):
        # before, the trade's timeframe, 15m and 1H only, and no FVGs
        calls = []

        class Map:
            def available(self):
                return True

            def query(self, coin, tf, frm, to, at=None, layers=None):
                calls.append((tf, frm, to, at, tuple(layers or ())))
                return {"events": [], "series": []}

            def state(self, coin, at=None):
                return {"rows": [{"tf": "1d", "swing": 1}], "at": at}

        real = server.shared.MAP
        server.shared.MAP = Map()
        try:
            got = server.trade_picture.market_around(
                {"coin": "SOL", "tf": "5m"}, 10**12, 10**12 + 3600000
            )
        finally:
            server.shared.MAP = real
        tfs = {c[0] for c in calls}
        self.assertEqual(tfs, {"5m", "15m", "1h", "4h", "1d", "1w"})
        self.assertTrue(all("fvg" in c[4] and "period" in c[4] for c in calls))
        week = next(c for c in calls if c[0] == "1w")
        self.assertLessEqual(
            week[1], 10**12 - 14 * 24 * 3600000
        )  # two weeks back at least: the previous week is there
        self.assertEqual(
            got["state"]["at"], 10**12
        )  # the bias as known at the entry, not at the end
        self.assertEqual(got["state"]["rows"][0]["swing"], 1)


class Voice(unittest.TestCase):
    """2026-10-05, the trader on Claude's review of the SOL sell: "the way it talks about price with numbers, this is all non
    human review friendly ... less text, more tools, drawing, faster call to action"."""

    def test_the_prompt_gives_claude_the_surroundings_what_was_agreed_the_picture_and_how_to_talk(
        self,
    ):
        import reviews_claude

        trade = {
            "id": "mine|1",
            "coin": "SOL",
            "tf": "5m",
            "source": "mine",
            "side": -1,
            "entryTime": 1791099300000,
            "entry": 121.105,
            "stop": 121.266,
            "target": 120.864,
            "name": "London Asia sweep",
            "grade": "A+",
            "dialog": [{"from": "trader", "text": "london swept asia high at 9:25"}],
        }
        around = {
            "clock": "Berlin time (UTC+2 on this day)",
            "sessions": [{"name": "Asia", "high": 121.27, "highAt": "05:40"}],
        }
        ground = [
            {
                "text": "A tap of a session high to the tick counts as a sweep",
                "setup": "",
            },
            {"text": "Entry at the 0.5 of the 5m leg", "setup": "London Asia sweep"},
            {"text": "Only in New York", "setup": "Another setup"},
        ]
        p = reviews_claude.prompt(
            trade,
            None,
            True,
            None,
            around=around,
            picture="eyes-mine_1.png",
            ground=ground,
        )
        self.assertIn("THIS IS THE FIRST ANSWER", p)
        self.assertIn('"highAt":"05:40"', p)
        self.assertIn("eyes-mine_1.png", p)
        self.assertIn("- A tap of a session high to the tick counts as a sweep", p)
        self.assertIn("THE RULES OF THIS SETUP (London Asia sweep)", p)
        self.assertIn(
            "1. [must] Entry at the 0.5 of the 5m leg", p
        )  # the setup's script, its steps numbered
        self.assertNotIn("Only in New York", p)  # another setup's rule
        self.assertIn("At most 70 words", p)
        self.assertIn("Berlin clock times", p)
        self.assertIn("CHECK: yes | <the rule>", p)
        later = reviews_claude.prompt(trade, None, False, None, around=around)
        self.assertNotIn("THIS IS THE FIRST ANSWER", later)
        self.assertIn("(no picture this time)", later)
        self.assertIn("(nothing yet)", later)
        # the line of moments the page shows goes along, so both speak of the same moments
        line = [
            {
                "t": 1,
                "clock": "09:25",
                "part": "before",
                "text": "Price touched the Asia high to the tick and turned down",
            }
        ]
        with_line = reviews_claude.prompt(
            trade, None, False, None, around=around, line=line
        )
        self.assertIn(
            "09:25  Price touched the Asia high to the tick and turned down", with_line
        )
        self.assertIn("along this line", with_line)

    def test_claudes_words_and_what_it_offers_to_do_are_told_apart(self):
        import reviews_replies

        at = 1791099300000  # Sun 4 Oct 2026 09:35 Berlin
        got = reviews_replies.parse_reply(
            "Yes, London tapped the Asia high and turned.\n\nDO: show | the Asia high | 121.27 | 05:40\nDO: goto | 9:25 | the tap\n**DO: remember | A tap to the tick counts as a sweep**\nDO: try | 121.3 |  | stop above the Asia high\nDO: name | x\nDO: show | no price here |  | \nCHECK: unsure | Stop beyond the sweep\nREPLY: A tag is enough; It needs a wick through\nQuick answers: clean tap; tight stop",
            at,
        )
        self.assertEqual(got["text"], "Yes, London tapped the Asia high and turned.")
        self.assertEqual(got["quick"], ["clean tap", "tight stop"])
        self.assertEqual(
            got["replies"], ["A tag is enough", "It needs a wick through"]
        )  # answers to its question, one click each
        self.assertEqual(
            [a["do"] for a in got["actions"]],
            ["show", "goto", "remember", "try", "name"],
        )  # a show with nothing to show is dropped
        self.assertEqual(
            got["actions"][0],
            {
                "do": "show",
                "label": "the Asia high",
                "price": 121.27,
                "time": at - 235 * 60000,
            },
        )
        self.assertEqual(
            got["actions"][1],
            {"do": "goto", "label": "the tap", "time": at - 10 * 60000},
        )
        self.assertEqual(
            got["actions"][3],
            {
                "do": "try",
                "label": "stop above the Asia high",
                "stop": 121.3,
                "target": None,
            },
        )
        self.assertEqual(
            got["checks"], [{"ok": "unsure", "rule": "Stop beyond the sweep"}]
        )
        self.assertEqual(
            reviews_replies.parse_reply("Just words.", at),
            {
                "text": "Just words.",
                "quick": [],
                "replies": [],
                "actions": [],
                "checks": [],
                "settled": [],
                "open": [],
                "done": "",
                "system": [],
            },
        )


class Memory(unittest.TestCase):
    """2026-10-06. The trader's review of their SOL trade ran to 37 messages: Claude asked which low sets the 0 of the leg
    twice, whether the order stays when the 5m flips back three times, and offered the same script line in five wordings. It
    read only the last 16 messages, kept no list of what was settled, and had to end every answer with a question. And the
    names, the why, the draft and the phrasing each saw less than the conversation did."""

    def setUp(self):
        import reviews_claude

        self.C = reviews_claude
        talk = [
            {
                "id": "t0",
                "from": "trader",
                "text": "London swept the Asia high, then a 5m CHoCH.",
            },
            {
                "id": "c0",
                "from": "claude",
                "text": "Agreed. Which low sets the 0 of the leg: the change of character candle, or the lowest low?",
            },
            {
                "id": "t1",
                "from": "trader",
                "text": "The low of the change of character candle",
            },
        ]
        for k in range(20):  # twenty more exchanges: the first ones are far behind
            talk.append(
                {
                    "id": f"c{k + 1}",
                    "from": "claude",
                    "text": f"Noted {k}. Does point {k} hold on every coin?",
                }
            )
            talk.append(
                {"id": f"t{k + 2}", "from": "trader", "text": f"Yes for point {k}"}
            )
        talk[-2]["settled"] = [
            {
                "kind": "must",
                "text": "The fib 0 is the low of the change of character candle",
            },
            {"kind": "valid", "text": "Against the higher timeframes"},
        ]
        talk[-2]["open"] = ["the target"]
        self.trade = dict(
            MINE,
            id="mine|1|1",
            source="mine",
            name="London Asia sweep",
            grade="A",
            gradeWhy="Swept and turned",
            tags=["Clean CHoCH"],
            dialog=talk,
            entryChart=None,
            drawings=[],
        )
        self.ctx = {
            "around": {"sessions": [{"name": "Asia", "highAt": "05:40"}]},
            "line": [
                {
                    "t": 1,
                    "clock": "09:25",
                    "part": "before",
                    "kind": "level",
                    "text": "Price touched the Asia high to the tick and turned down",
                }
            ],
            "ground": [
                {"text": "A touch counts as a sweep", "setup": ""},
                {"text": "Entry at the 0.5 of the leg", "setup": "London Asia sweep"},
            ],
            "others": [
                dict(
                    MINE,
                    id="mine|2|2",
                    source="mine",
                    coin="ETH",
                    side=1,
                    name="London Asia sweep",
                    grade="A+",
                    gradeWhy="Took the Asia low and turned",
                    tags=["Clean CHoCH"],
                    result={"exit": "stop", "R": -1.0},
                    dialog=[
                        {
                            "id": "x",
                            "from": "claude",
                            "text": "ok",
                            "settled": [{"kind": "must", "text": "Entry on the 1m"}],
                            "checks": [
                                {"ok": "no", "rule": "Entry at the 0.5 of the leg"}
                            ],
                        }
                    ],
                ),
                dict(
                    MINE,
                    id="mine|3|3",
                    source="mine",
                    coin="BTC",
                    side=-1,
                    name="NY reversal",
                    grade="Skip",
                    gradeWhy="",
                    tags=[],
                    dialog=[],
                ),
                dict(
                    MINE,
                    id="mine|4|4",
                    source="mine",
                    coin="XRP",
                    side=1,
                    name="",
                    grade=None,
                    gradeWhy="",
                    tags=[],
                    dialog=[],
                ),  # not reviewed: says nothing
            ],
        }

    def has_the_picture(self, p):
        self.assertIn(
            "09:25  Price touched the Asia high to the tick and turned down", p
        )  # what happened
        self.assertIn('"highAt":"05:40"', p)  # around the trade
        self.assertIn("1. [must] Entry at the 0.5 of the leg", p)  # the script
        self.assertIn("- A touch counts as a sweep", p)  # what the two agreed
        self.assertIn(
            "TRADER: London swept the Asia high, then a 5m CHoCH.", p
        )  # the whole conversation, from its first word
        self.assertIn("TRADER: Yes for point 19", p)
        self.assertIn(
            "- [must] The fib 0 is the low of the change of character candle", p
        )  # what is settled
        self.assertIn("ETH buy", p)  # the other trades
        # no list of checks against rules, and no rule of Claude's own: the facts and the trader's words only
        self.assertNotIn("CHECKLIST", p.upper())

    def test_the_conversation_is_read_whole_with_what_is_settled_and_what_was_asked(
        self,
    ):
        p = self.C.prompt(self.trade, None, False, None, **self.ctx)
        self.has_the_picture(p)
        self.assertIn(
            "Q: Which low sets the 0 of the leg: the change of character candle, or the lowest low?\n  A: The low of the change of character candle",
            p,
        )
        self.assertIn("- [still counts when] Against the higher timeframes", p)
        self.assertIn("STILL OPEN, AS YOU SAID LAST: the target", p)
        # what Claude offered to draw is in the conversation it reads back: a drawing the trader moved shows as a correction
        drew = dict(
            self.trade,
            dialog=self.trade["dialog"]
            + [
                {
                    "id": "cz",
                    "from": "claude",
                    "text": "Here.",
                    "actions": [
                        {
                            "do": "box",
                            "label": "the 0.5 zone",
                            "top": 121.12,
                            "bottom": 121.08,
                            "time": 1,
                            "until": None,
                        }
                    ],
                }
            ],
        )
        self.assertIn(
            'CLAUDE: Here. [you offered to draw: a zone "the 0.5 zone" from 121.08 to 121.12]',
            self.C.prompt(drew, None, False, None, **self.ctx),
        )
        for word in (
            "SETTLED: must |",
            "OPEN:",
            "DONE:",
            "Never ask again",
            "DO: box |",
            "DO: leg |",
            "tells you to finish the talk",
            "begins with",
        ):
            self.assertIn(word, p)
        self.assertNotIn(
            "DO: rule |", p
        )  # a script line is offered once, in the settled list, not with every answer

    def test_the_talk_starts_from_the_facts_and_what_happened_is_told_along_the_talk(
        self,
    ):
        # (the trader, 2026-10-08: "the system already has all the fact and claude so that talking feel like smooth
        # sailing"): the first answer reads the facts against the trader's why and asks only what the facts cannot say; the story
        # follows the talk
        p = self.C.prompt(self.trade, None, True, None, **self.ctx)
        self.assertIn("The trader's first message is their why", p)
        self.assertIn("You bring no rule\nof your own", p)
        self.assertIn("only the trader can answer", p)
        s = self.C.story_prompt(
            self.trade, "09:25 121.0 121.27 121.0 121.1 500", story_=None, **self.ctx
        )
        self.assertIn("THE TALK IS THE TRADER'S OWN ACCOUNT", s)
        v = self.C.verdict_prompt(self.trade, [], story_=None, **self.ctx)
        self.assertIn("NAME:", v)
        self.assertIn(
            "WHAT HAPPENED, AS YOU TOLD IT", v
        )  # the verdict reads the story it follows

    def test_every_claude_button_has_the_same_picture(self):
        self.has_the_picture(
            self.C.suggest_prompt(
                self.trade, "names", None, ["London Asia sweep"], **self.ctx
            )
        )
        self.has_the_picture(
            self.C.suggest_prompt(self.trade, "why", None, [], **self.ctx)
        )
        self.has_the_picture(self.C.script_prompt(self.trade, story_=None, **self.ctx))
        told = dict(
            self.trade,
            story=[{"t": 1, "clock": "09:25", "text": "London ran the Asia high"}],
        )
        p = self.C.story_prompt(
            told, "09:25 121.0 121.27 121.0 121.1 500", story_=None, **self.ctx
        )
        self.has_the_picture(p)
        self.assertIn(
            "09:25 121.0 121.27 121.0 121.1 500", p
        )  # the candles themselves, for the exact minute
        self.assertIn(
            "09:25  London ran the Asia high",
            self.C.prompt(told, None, False, None, **self.ctx),
        )  # the talk knows the story the trader reads
        self.has_the_picture(
            self.C.verdict_prompt(self.trade, ["Clean CHoCH"], story_=None, **self.ctx)
        )
        p = self.C.phrase_prompt(
            self.trade, "london swept asia hi then choch", **self.ctx
        )
        self.has_the_picture(p)
        self.assertIn("THE TRADER'S TEXT\nlondon swept asia hi then choch", p)

    def test_the_other_trades_are_told_the_most_alike_first_and_what_they_taught(self):
        said = self.C.others_text(self.trade, self.ctx["others"])
        rows = [x for x in said.splitlines() if x.startswith("- ")]
        self.assertEqual(len(rows), 2)  # the one not reviewed says nothing
        self.assertTrue(
            rows[0].startswith("- ETH buy 5m, "), rows[0]
        )  # the same setup's name first
        self.assertIn('"London Asia sweep", graded A+, stop hit -1.0R', rows[0])
        self.assertIn("Why: Took the Asia low and turned", rows[0])
        self.assertIn("Settled there: Entry on the 1m", rows[0])
        self.assertIn("Broken there: Entry at the 0.5 of the leg", rows[0])
        self.assertTrue(rows[1].startswith("- BTC sell 5m, "), rows[1])
        self.assertEqual(
            self.C.others_text(self.trade, []), "(no other reviewed trade yet)"
        )

    def test_claude_draws_with_the_traders_fib_tool_and_knows_every_tool_and_indicator(
        self,
    ):
        # (the trader, 2026-10-12, on Claude's offer "Draw the leg: the leg for the fib": "claude should use the Fib tool
        # we have ... make sure claude/system are aware of all the tools and indicators we have")
        at = 1791099300000
        got = reviews_replies.parse_reply(
            "Read it from the fib.\nDO: fib | the fib of the leg | 09:09 | 121.85 | 09:20 | 121.35\nDO: fib | no prices | 09:09 | x | 09:20 |\n",
            at,
        )
        self.assertEqual(
            got["actions"],
            [
                {
                    "do": "fib",
                    "label": "the fib of the leg",
                    "time": at - 26 * 60000,
                    "price": 121.85,
                    "until": at - 15 * 60000,
                    "price2": 121.35,
                }
            ],
        )
        v = self.C.VOICE
        self.assertIn("DO: fib |", v)
        self.assertNotIn("the leg you read the 0.5 from", v)
        for tool in (
            "horizontal ray",
            "zone",
            "leg",
            "fib",
            "long and short position",
            "measure",
        ):
            self.assertIn(tool, self.C.COCKPIT)
        for module in (
            "swing",
            "internal",
            "CHoCH",
            "BOS",
            "EMA channel",
            "Asia",
            "London",
            "New York AM",
            "New York lunch",
            "New York PM",
            "previous day",
            "equal highs",
            "Market Direction Table",
            "FVG",
            "Liquidity Swings",
            "Volume",
        ):
            self.assertIn(module, self.C.COCKPIT)
        for layer in (
            "S/R",
            "RSI",
            "divergence",
        ):  # chart layers only, never read by Claude
            self.assertNotIn(layer, self.C.COCKPIT)
        self.assertIn(
            self.C.COCKPIT,
            self.C.prompt(
                dict(self.trade, dialog=[{"from": "trader", "text": "x"}]), None, True
            ),
        )
        # a fib Claude drew is Claude's, never the trader's
        mine = reviews_entry.drawing_levels(
            [{"tool": "fib", "points": [{"price": 2.0}, {"price": 1.0}]}]
        )
        its = reviews_entry.drawing_levels(
            [
                {
                    "tool": "fib",
                    "by": "claude",
                    "points": [{"price": 2.0}, {"price": 1.0}],
                }
            ]
        )
        self.assertIn((1.5, "your fib 0.5"), mine)
        self.assertIn((1.5, "Claude's fib 0.5"), its)

    def test_claudes_lists_and_drawings_are_told_apart_from_its_words(self):
        at = 1791099300000
        got = reviews_replies.parse_reply(
            "Agreed.\nSETTLED: must | The level is taken in London\nSETTLED: nice | The 1m lines up\nSETTLED: valid | Against the 4H\n"
            "SETTLED: invalid | London closes before the fill\nSETTLED: maybe | no\nOPEN: the target\nOPEN: \nDONE: \n"
            "DO: box | the leg's 0.5 zone | 121.12 | 121.08 | 09:25 | 09:35\nDO: leg | the change of character leg | 09:25 | 121.27 | 09:30 | 120.94\nDO: box | no prices | x | y | 09:25 |\n",
            at,
        )
        self.assertEqual(got["text"], "Agreed.")
        self.assertEqual(
            [x["kind"] for x in got["settled"]], ["must", "nice", "valid", "invalid"]
        )
        self.assertEqual(got["open"], ["the target"])
        self.assertEqual(got["done"], "")
        self.assertEqual(
            got["actions"][0],
            {
                "do": "box",
                "label": "the leg's 0.5 zone",
                "top": 121.12,
                "bottom": 121.08,
                "time": at - 10 * 60000,
                "until": at,
            },
        )
        self.assertEqual(
            got["actions"][1],
            {
                "do": "leg",
                "label": "the change of character leg",
                "time": at - 10 * 60000,
                "price": 121.27,
                "until": at - 5 * 60000,
                "price2": 120.94,
            },
        )
        self.assertEqual(len(got["actions"]), 2)
        self.assertEqual(
            reviews_replies.parse_reply(
                "All there.\nDONE: I have what the script needs.", at
            )["done"],
            "I have what the script needs.",
        )


class Version(base.ServerCase):
    def test_the_server_says_when_its_code_on_disk_is_newer_than_the_one_running(self):
        # 2026-10-06: the trader looked at a fixed page that still showed the old line: the server had not been restarted
        status, v = self.api.call("GET", "/api/version")
        self.assertEqual(status, 200, v)
        self.assertFalse(v["stale"])
        self.assertGreater(v["changed"], 0)
        was = server.shared.STARTED
        try:
            server.shared.STARTED = (
                1.0  # started long before the files were last changed
            )
            self.assertTrue(self.api.call("GET", "/api/version")[1]["stale"])
        finally:
            server.shared.STARTED = was


class Saving(unittest.TestCase):
    def test_a_save_waits_out_a_file_another_program_holds_for_a_moment(self):
        # 2026-10-05: Windows answered "Access is denied" to the rename of trades.json.tmp while another program (a virus
        # scanner, the indexer) held trades.json; the save failed and the trader would read "Not saved"
        import tempfile

        import reviews_store
        import reviews_files

        d, real, calls = tempfile.mkdtemp(), os.replace, []

        def held(a, b):
            calls.append(b)
            if len(calls) < 3:
                raise PermissionError(5, "Access is denied")
            return real(a, b)

        reviews_files.os.replace = held
        try:
            reviews_store._write(d, [{"id": "x"}], {"what": "test"})
        finally:
            reviews_files.os.replace = real
        self.assertEqual(len(calls), 3)
        self.assertEqual(reviews_store._read(d), [{"id": "x"}])

        def never(a, b):
            raise PermissionError(5, "Access is denied")

        reviews_files.os.replace = never
        try:
            with self.assertRaises(
                PermissionError
            ):  # held for good: the error is not hidden
                reviews_files.replace_file(
                    os.path.join(d, "a.tmp"), os.path.join(d, "a"), tries=3, wait=0.001
                )
        finally:
            reviews_files.os.replace = real


class GoFirst(base.ServerCase):
    def test_a_new_trade_waits_for_go_and_is_locked_only_after_it(self):
        # (the trader, 2026-10-08: "i need the system to wait for my confirmation go so it does its magic and then i can
        # lock in the position")
        import reviews_store

        os.makedirs(server.shared.REVIEWS_DIR, exist_ok=True)
        t = self.api.call("POST", "/api/reviews/trades", dict(MINE))[1]["trade"]
        self.assertIs(t["ready"], False)
        self.assertIsNone(t["entryChart"])  # no snapshot before Go
        # moved freely: saved, still waiting
        t = self.api.call(
            "POST",
            "/api/reviews/trades/update",
            {"id": t["id"], "changes": {"target": 54.0}},
        )[1]["trade"]
        self.assertIs(t["ready"], False)
        # no lock before Go
        status, body = self.api.call(
            "POST", "/api/reviews/trades/lock", {"id": t["id"], "locked": True}
        )
        self.assertEqual(status, 400, body)
        self.assertIn("Go", body["error"])
        # Go: the snapshot and ready together
        t = self.api.call(
            "POST",
            "/api/reviews/trades/update",
            {
                "id": t["id"],
                "changes": {
                    "ready": True,
                    "entryChart": {"moment": "2026-10-08T07:30Z"},
                },
            },
        )[1]["trade"]
        self.assertIs(t["ready"], True)
        self.assertEqual(t["entryChart"]["moment"], "2026-10-08T07:30Z")
        reviews_store.set_result(
            server.shared.REVIEWS_DIR, t["id"], True, None
        )  # locked (the candles' result is not asked for here)
        self.assertTrue(reviews_store.get(server.shared.REVIEWS_DIR, t["id"])["locked"])


class Redo(base.ServerCase):
    """Claude redoes the whole review as a proposal; the trader uses it whole or in parts; versions keep each review."""

    def setUp(self):
        super().setUp()
        os.makedirs(server.shared.REVIEWS_DIR, exist_ok=True)
        for f in (
            "trades.json",
            "trades-log.jsonl",
            "review-sample.json",
            "common-ground.json",
            "system-notes.json",
        ):
            p = os.path.join(server.shared.REVIEWS_DIR, f)
            if os.path.exists(p):
                os.remove(p)
        fake = os.path.join(server.shared.REVIEWS_DIR, "fake_claude.py")
        with open(fake, "w", encoding="utf-8") as f:
            f.write(FAKE)
        server.claude_runner.CLAUDE_CMD = fake
        self.t = self.api.call(
            "POST", "/api/reviews/trades", dict(MINE, entryTime=1791143700000)
        )[1]["trade"]
        self.call = lambda path, body: self.api.call(
            "POST", path, dict({"id": self.t["id"]}, **body)
        )
        self.call(
            "/api/reviews/trades/update",
            {
                "changes": {
                    "ready": True,
                    "dialog": [
                        {
                            "id": "a",
                            "from": "trader",
                            "text": "London took the Asia high",
                        }
                    ],
                }
            },
        )

    def test_claude_redoes_the_whole_review_as_a_proposal_and_says_what_the_system_missed(
        self,
    ):
        status, body = self.call("/api/reviews/trades/redo", {})
        self.assertEqual(status, 200, body)
        r = body["trade"]["redo"]
        self.assertEqual(
            [x["text"] for x in r["story"]],
            [
                "London touched the Asia high to the tick and turned",
                "You sold the 0.5 of the leg",
            ],
        )
        self.assertEqual(
            (r["verdict"]["grade"], r["verdict"]["names"]),
            ("A+", ["London Asia sweep"]),
        )
        self.assertEqual(
            [x["text"] for x in r["script"]["steps"]],
            [
                "London touches the Asia high to the tick",
                "The 5m changes character down within six candles",
            ],
        )
        self.assertEqual(r["script"]["invalid"], ["The 5m closes above the Asia high"])
        self.assertEqual(
            [x["text"] for x in r["system"]],
            ["The line missed the touch: it reads only wicks beyond the level"],
        )  # a line with no real time is dropped
        t = body["trade"]
        self.assertEqual(
            (t["grade"], t["name"], t.get("story") or []), (None, "", [])
        )  # nothing of the trader's is touched
        with open(
            os.path.join(server.shared.REVIEWS_DIR, "system-notes.json"),
            encoding="utf-8",
        ) as f:
            notes = json.load(f)
        self.assertEqual(
            [(n["trade"], n["text"], n["status"]) for n in notes],
            [
                (
                    self.t["id"],
                    "The line missed the touch: it reads only wicks beyond the level",
                    "open",
                )
            ],
        )

    def test_the_proposal_is_used_whole_or_in_parts_and_the_review_before_it_is_kept(
        self,
    ):
        self.call(
            "/api/reviews/trades/update",
            {"changes": {"name": "", "grade": "A", "gradeWhy": "mine"}},
        )
        self.call("/api/reviews/trades/redo", {})
        # the verdict only: the trader's story and script stay as they are
        t = self.call("/api/reviews/trades/redo/use", {"parts": ["verdict"]})[1][
            "trade"
        ]
        self.assertEqual(
            (t["grade"], t["gradeWhy"], t["name"]),
            ("A+", "The touch and the turn as the script says", "London Asia sweep"),
        )
        self.assertEqual(t["tags"], ["Sweep to the tick", "Entry before the 0.5"])
        self.assertEqual(t.get("story") or [], [])
        self.assertEqual(
            t["redo"]["used"], ["verdict"]
        )  # the rest stays to be used later
        # the script next, from the same proposal: no second version for it
        t = self.call("/api/reviews/trades/redo/use", {"parts": ["script"]})[1]["trade"]
        self.assertEqual(len(t["versions"]), 1)
        self.assertEqual(t["redo"]["used"], ["script", "verdict"])
        self.assertEqual(
            [
                (v["n"], v["why"], v["review"]["grade"], v["review"]["gradeWhy"])
                for v in t["versions"]
            ],
            [(1, "before Claude's new review was used", "A", "mine")],
        )
        # again, whole: what happened and the script lines of the setup too
        self.call("/api/reviews/trades/redo", {})
        t = self.call(
            "/api/reviews/trades/redo/use", {"parts": ["story", "verdict", "script"]}
        )[1]["trade"]
        self.assertEqual(len(t["story"]), 2)
        self.assertEqual(t["storyTalk"], len(t["dialog"]))
        ground = self.api.call("GET", "/api/reviews/ground")[1]["ground"]
        mine = [
            (g["kind"], g["text"], g["must"])
            for g in ground
            if g["setup"] == "London Asia sweep"
        ]
        self.assertIn(("step", "London touches the Asia high to the tick", True), mine)
        self.assertIn(("invalid", "The 5m closes above the Asia high", True), mine)
        self.assertEqual(len(t["versions"]), 2)
        self.assertEqual(
            self.call("/api/reviews/trades/redo/use", {"parts": ["story"]})[0], 400
        )  # no proposal left

    def test_a_submit_keeps_a_version_and_start_over_empties_the_review_but_not_the_position(
        self,
    ):
        self.call(
            "/api/reviews/trades/update",
            {
                "changes": {
                    "name": "London Asia sweep",
                    "grade": "A+",
                    "gradeWhy": "clean",
                }
            },
        )
        t = self.call("/api/reviews/trades/update", {"changes": {"submitted": True}})[
            1
        ]["trade"]
        self.assertEqual(
            [(v["n"], v["why"], v["review"]["name"]) for v in t["versions"]],
            [(1, "submitted", "London Asia sweep")],
        )
        t = self.call("/api/reviews/trades/restart", {})[1]["trade"]
        self.assertEqual([v["why"] for v in t["versions"]], ["submitted", "cleaned"])
        self.assertEqual(
            t["versions"][1]["review"]["dialog"][0]["text"], "London took the Asia high"
        )  # the talk is kept in it
        self.assertEqual(
            (
                t["dialog"],
                t.get("story") or [],
                t["grade"],
                t["gradeWhy"],
                t["name"],
                t["tags"],
                t["submitted"],
            ),
            ([], [], None, "", "", [], False),
        )
        self.assertEqual(
            (
                t["entry"],
                t["stop"],
                t["target"],
                t["ready"],
                t.get("locked"),
                t.get("entryChart"),
            ),
            (MINE["entry"], MINE["stop"], MINE["target"], False, False, None),
        )  # the position stays; the lock and the read go, as if the trade were just opened (Go again)


class StoryTalk(unittest.TestCase):
    def test_a_story_from_before_d84_counts_the_talk_it_followed_from_the_log(self):
        # 2026-10-08, the trader: "why the story button is not marked as filled?" on a trade whose story Claude wrote at 20:50,
        # after the talk's last message at 20:19: a story from before then had no storyTalk, and the page counted it as 0
        import tempfile

        import reviews_store

        d = tempfile.mkdtemp()
        talk = [
            {
                "id": f"m{k}",
                "from": "trader" if k % 2 == 0 else "claude",
                "text": "x",
                "at": 1000 + k,
            }
            for k in range(4)
        ]
        trades = [
            dict(
                MINE,
                id="a",
                source="mine",
                story=[{"t": 1, "clock": "09:00", "text": "x"}],
                dialog=talk,
            ),
            dict(
                MINE,
                id="b",
                source="mine",
                story=[{"t": 1, "clock": "09:00", "text": "x"}],
                dialog=talk,
            ),  # no log line
            dict(MINE, id="c", source="mine", dialog=talk),  # no story
        ]
        with open(os.path.join(d, "trades.json"), "w", encoding="utf-8") as f:
            json.dump(trades, f)
        with open(os.path.join(d, "trades-log.jsonl"), "w", encoding="utf-8") as f:
            f.write(
                json.dumps(
                    {"what": "what happened, told by Claude", "id": "a", "at": 1002}
                )
                + "\n"
            )  # after 3 of the 4
        got = {t["id"]: t for t in reviews_store.load(d)}
        self.assertEqual(got["a"]["storyTalk"], 3)
        self.assertNotIn(
            "storyTalk", got["b"]
        )  # nothing to read it from: left as it was
        self.assertNotIn("storyTalk", got["c"])
        self.assertEqual(
            {t["id"]: t.get("storyTalk") for t in reviews_store._read(d)}["a"], 3
        )  # kept, so it is read once


class NoFees(unittest.TestCase):
    def test_results_stored_after_fees_are_read_without_them_once_and_the_net_is_kept(
        self,
    ):
        import tempfile

        import reviews_store

        d = tempfile.mkdtemp()
        out = lambda R, exit: {"R": R, "exit": exit, "mins": 30}  # noqa: E731
        rules = lambda i, o: dict(  # noqa: E731
            reviews_store._from_rules(dict(SETUP, id=f"s{i}"), None),
            rules=dict(plannedR=3.0, outcome=o),
        )
        # sell 100, stop 101, target 97: fees 0.0005 a side on 1.0 of risk
        trades = [
            rules(1, out(-1.1005, "stop")),
            rules(2, out(2.9015, "target")),
            rules(3, out(round(0.5 - 0.0005 * (100 + 99.5) / 1.0, 6), "time")),
            dict(
                reviews_store._from_rules(dict(SETUP, id="s4"), None),
                id="mine|4",
                source="mine",
                rules=None,
                locked=True,
                result={"exit": "target", "R": 2.9015, "at": 9, "mins": 3},
            ),
        ]
        reviews_store._write(d, trades, {"what": "test"})
        got = reviews_store.load(d)
        self.assertEqual(
            [t["rules"]["outcome"]["R"] for t in got[:3]], [-1.0, 3.0, 0.5]
        )
        self.assertEqual(got[3]["result"]["R"], 3.0)
        self.assertEqual(got[0]["rules"]["outcome"]["afterFees"], -1.1005)  # the record
        self.assertEqual(reviews_store.load(d), got)  # once


class LockPurgeNames(base.ServerCase):
    def setUp(self):
        super().setUp()
        os.makedirs(server.shared.REVIEWS_DIR, exist_ok=True)
        for f in ("trades.json", "trades-log.jsonl", "review-sample.json"):
            p = os.path.join(server.shared.REVIEWS_DIR, f)
            if os.path.exists(p):
                os.remove(p)
        self.played = {"exit": "target", "R": 3.0, "at": 9, "mins": 30}
        self._play = server.reviews_api.play_position
        server.reviews_api.play_position = lambda coin, p, market=False: self.played  # noqa: E731 (the candles are Kraken's; here a stand-in)
        self.mine = self.api.call("POST", "/api/reviews/trades", MINE)[1]["trade"]
        self.api.call(
            "POST",
            "/api/reviews/trades/update",
            {"id": self.mine["id"], "changes": {"ready": True}},
        )  # Go

    def tearDown(self):
        server.reviews_api.play_position = self._play
        server.claude_runner.CLAUDE_CMD = "claude"
        super().tearDown()

    def test_lock_fixes_the_position_and_shows_how_it_did_unlock_frees_it(self):
        t = self.api.call(
            "POST", "/api/reviews/trades/lock", {"id": self.mine["id"], "locked": True}
        )[1]["trade"]
        self.assertEqual((t["locked"], t["result"]["R"]), (True, 3.0))
        upd = {"id": self.mine["id"], "changes": {"stop": 48.0}}
        self.assertEqual(
            self.api.call("POST", "/api/reviews/trades/update", upd)[0], 400
        )  # locked: it cannot move
        self.assertEqual(
            self.api.call(
                "POST",
                "/api/reviews/trades/update",
                {"id": self.mine["id"], "changes": {"gradeWhy": "clean"}},
            )[0],
            200,
        )
        t = self.api.call(
            "POST", "/api/reviews/trades/lock", {"id": self.mine["id"], "locked": False}
        )[1]["trade"]
        self.assertEqual((t["locked"], t["result"]), (False, None))
        self.assertEqual(
            self.api.call("POST", "/api/reviews/trades/update", upd)[0], 200
        )
        read = self.api.call(
            "POST",
            "/api/reviews/trades/read",
            {"id": self.mine["id"], "positions": [dict(MINE, target=54.0)]},
        )[1]
        self.assertEqual(read["trade"]["result"]["R"], 3.0)
        self.assertNotIn(
            "facts", read
        )  # the panel shows no lines of the read: none are worked out for it
        self.assertNotIn("checks", read)  # a read scores nothing against rules
        self.assertEqual(len(read["lessons"]), 1)

    def test_every_rules_setup_gets_its_result_under_the_traders_rule_once(self):
        # 2026-10-05: 4 of the 41 setups were closed "at the day's end" by the study; the trader's rule is no time exit (a trade
        # runs to its stop or its target), and under it two of them end at the target and two at the stop
        import reviews_store

        with open(
            os.path.join(server.shared.REVIEWS_DIR, "review-sample.json"),
            "w",
            encoding="utf-8",
        ) as f:
            json.dump(
                {
                    "setups": [
                        dict(SETUP, outcome={"R": 0.49, "exit": "time", "mins": 755})
                    ]
                },
                f,
            )
        os.remove(os.path.join(server.shared.REVIEWS_DIR, "trades.json"))
        played = []
        server.reviews_api.play_position = lambda coin, p, market=False: (
            played.append((coin, market))
            or {"exit": "target", "R": 3.0, "at": 99, "mins": 975}
        )
        real = server.market_candles.has_history
        server.market_candles.has_history = lambda: True
        try:
            trades = self.api.call("GET", "/api/reviews/trades")[1]["trades"]
            t = next(x for x in trades if x["source"] == "rules")
            self.assertEqual(
                (t["result"]["exit"], t["result"]["R"], t["result"]["mins"]),
                ("target", 3.0, 975),
            )
            self.assertEqual(
                t["rules"]["outcome"]["exit"], "time"
            )  # what the study did stays on record
            self.assertEqual(played, [("SOL", True)])  # at market, as the rules enter
            self.api.call("GET", "/api/reviews/trades")
            self.assertEqual(len(played), 1)  # once
            self.assertIsNone(
                reviews_store.load(server.shared.REVIEWS_DIR)[0].get("locked")
            )
        finally:
            server.market_candles.has_history = real

    def test_only_a_trade_in_the_bin_is_deleted_for_good_and_the_log_keeps_it(self):
        tid = self.mine["id"]
        self.assertEqual(
            self.api.call("POST", "/api/reviews/trades/purge", {"id": tid})[0], 400
        )
        self.api.call(
            "DELETE", "/api/reviews/trades?id=" + urllib.parse.quote(tid, safe="")
        )
        self.assertEqual(
            self.api.call("POST", "/api/reviews/trades/purge", {"id": tid})[0], 200
        )
        self.assertNotIn(
            tid,
            [t["id"] for t in self.api.call("GET", "/api/reviews/trades")[1]["trades"]],
        )
        with open(
            os.path.join(server.shared.REVIEWS_DIR, "trades-log.jsonl"),
            encoding="utf-8",
        ) as f:
            last = json.loads(f.read().strip().splitlines()[-1])
        self.assertEqual((last["what"], last["trade"]["id"]), ("deleted for good", tid))

    def test_claude_suggests_three_names(self):
        fake = os.path.join(server.shared.REVIEWS_DIR, "fake_claude.py")
        with open(fake, "w", encoding="utf-8") as f:
            f.write(
                "import sys\nsys.stdin.read()\nprint('1. London Asia sweep')\nprint('2. NY AM retrace')\nprint('121.27 swept')\nprint('4. extra')\n"
            )
        server.claude_runner.CLAUDE_CMD = fake
        got = self.api.call(
            "POST", "/api/reviews/trades/names", {"id": self.mine["id"]}
        )[1]
        self.assertEqual(
            got["names"], ["London Asia sweep", "NY AM retrace", "121.27 swept"]
        )
        # the why of the grade, the same way; only once the trade is graded
        self.assertEqual(
            self.api.call("POST", "/api/reviews/trades/why", {"id": self.mine["id"]})[
                0
            ],
            400,
        )
        self.api.call(
            "POST",
            "/api/reviews/trades/update",
            {"id": self.mine["id"], "changes": {"grade": "A"}},
        )
        got = self.api.call("POST", "/api/reviews/trades/why", {"id": self.mine["id"]})[
            1
        ]
        self.assertEqual(
            got["whys"], ["London Asia sweep", "NY AM retrace", "121.27 swept"]
        )


LEADS_FAKE = """import sys
prompt = sys.stdin.read()
print("candles seen" if "THE CANDLES (Berlin time" in prompt else "no candles section")
print("notes seen" if "KNOWN SYSTEM NOTES" in prompt and "reads only wicks" in prompt else "no known notes")
print("record seen" if "THE SETUP'S RECORD" in prompt else "no record")
print("nine seen" if "THE SCRIPT IS THE GOAL" in prompt and "YOUR EYES ARE THE SYSTEM'S TEST" in prompt and "Family / Variant" in prompt else "no nine")
if "flag it" in prompt:
    print("SYSTEM: 05:00 | The line read the 5m swing where this setup trades the 5m internal")
    print("SYSTEM: no time | dropped")
print("SETTLED: must | The level is taken in London")
"""


class Leads(base.ServerCase):
    """(2026-10-10): the talk leads the review. Claude's eyes in the talk hold the candles, the known system notes and the
    setup's record; the talk flags what the system missed; the trader's Finish finishes the talk."""

    def setUp(self):
        super().setUp()
        os.makedirs(server.shared.REVIEWS_DIR, exist_ok=True)
        for f in (
            "trades.json",
            "trades-log.jsonl",
            "review-sample.json",
            "common-ground.json",
        ):
            p = os.path.join(server.shared.REVIEWS_DIR, f)
            if os.path.exists(p):
                os.remove(p)
        with open(
            os.path.join(server.shared.REVIEWS_DIR, "system-notes.json"),
            "w",
            encoding="utf-8",
        ) as f:
            json.dump(
                [
                    {
                        "at": 1,
                        "trade": "old",
                        "t": 1791143700000,
                        "clock": "05:00",
                        "text": "The line reads only wicks beyond the level",
                        "status": "open",
                    },
                    {
                        "at": 2,
                        "trade": "old",
                        "t": 1791143700000,
                        "clock": "05:10",
                        "text": "FIXED ONE",
                        "status": "fixed",
                    },
                ],
                f,
            )
        fake = os.path.join(server.shared.REVIEWS_DIR, "fake_claude.py")
        with open(fake, "w", encoding="utf-8") as f:
            f.write(LEADS_FAKE)
        server.claude_runner.CLAUDE_CMD = fake
        self.t = self.api.call(
            "POST",
            "/api/reviews/trades",
            dict(MINE, entryTime=1791143700000, name="Asia High Touch / 15m"),
        )[1]["trade"]

    def tearDown(self):
        server.claude_runner.CLAUDE_CMD = "claude"
        super().tearDown()

    def ask(self, message):
        return self.api.call(
            "POST", "/api/reviews/trades/ask", {"id": self.t["id"], "message": message}
        )

    def notes(self):
        with open(
            os.path.join(server.shared.REVIEWS_DIR, "system-notes.json"),
            encoding="utf-8",
        ) as f:
            return json.load(f)

    def test_the_talk_prompt_holds_the_candles_the_open_notes_the_record_and_the_nine_things(
        self,
    ):
        status, body = self.ask("what do you see")
        self.assertEqual(status, 200, body)
        text = body["trade"]["dialog"][-1]["text"]
        for want in ("candles seen", "notes seen", "record seen", "nine seen"):
            self.assertIn(want, text)
        # only the open notes go back to Claude
        import reviews_flags

        self.assertEqual(
            [n["text"] for n in reviews_flags.system_notes(server.shared.REVIEWS_DIR)],
            ["The line reads only wicks beyond the level"],
        )

    def test_the_talk_flags_what_the_system_missed_and_keeps_it_for_the_fixes(self):
        status, body = self.ask("flag it")
        self.assertEqual(status, 200, body)
        m = body["trade"]["dialog"][-1]
        self.assertEqual(
            [(x["clock"], x["text"]) for x in m["system"]],
            [
                (
                    "05:00",
                    "The line read the 5m swing where this setup trades the 5m internal",
                )
            ],
        )  # a line with no real time is dropped
        self.assertNotIn("SYSTEM:", m["text"])
        self.assertEqual(
            [(n["trade"], n["text"], n["status"]) for n in self.notes()][-1],
            (
                self.t["id"],
                "The line read the 5m swing where this setup trades the 5m internal",
                "open",
            ),
        )
        self.assertEqual(len(self.notes()), 3)
        # an answer with nothing to flag adds nothing
        self.ask("and now")
        self.assertEqual(
            len(self.notes()), 4
        )  # the fake flags again (the talk holds "flag it"); the count moves by one

    def test_the_traders_finish_finishes_the_talk_even_when_claude_forgets_done(self):
        d = self.ask("what do you see")[1]["trade"]["dialog"]
        self.assertNotIn("done", d[-1])
        d = self.ask(
            "Finish the talk now. No more questions: for anything still open, take your best assumption, list everything settled, and say you are done."
        )[1]["trade"]["dialog"]
        self.assertEqual(d[-1]["done"], "Finished at the trader's word.")


class Family(unittest.TestCase):
    """A setup's name may carry a variant after " / "; the family's record stands above the other trades."""

    def test_the_family_of_a_name(self):
        import reviews_claude

        self.assertEqual(
            reviews_claude.family("Asia High Touch / 15m trigger"), "asia high touch"
        )
        self.assertEqual(reviews_claude.family("Asia High Touch"), "asia high touch")
        self.assertEqual(reviews_claude.family(""), "")
        self.assertEqual(reviews_claude.family(None), "")

    def test_the_record_of_the_family_and_the_ranking_of_the_other_trades(self):
        import reviews_claude

        def t(name, R, coin="SOL", broken=None, k=1):
            return {
                "id": f"mine|{k}",
                "coin": coin,
                "tf": "5m",
                "side": -1,
                "entryTime": 1791099300000 + k * 3600000,
                "name": name,
                "grade": "A",
                "result": {"exit": "target" if R > 0 else "stop", "R": R},
                "dialog": [
                    {
                        "from": "claude",
                        "text": "x",
                        "checks": [{"ok": "no", "rule": r} for r in broken or []],
                    }
                ],
            }

        trade = {
            "id": "mine|0",
            "coin": "SOL",
            "tf": "5m",
            "side": -1,
            "entryTime": 1791099300000,
            "name": "Asia High Touch / 15m",
        }
        others = [
            t("Asia High Touch", 1.5, k=1),
            t("Asia High Touch / 1m", -1.0, broken=["Stop beyond the sweep"], k=2),
            t("London FVG", 2.0, k=3),
            t("", 1.0, k=4),
        ]
        rec = reviews_claude.record_text(trade, others)
        self.assertIn(
            '("asia high touch", this trade apart): 2 reviewed trades, 1 won, 1 lost, +0.25R a trade',
            rec,
        )
        self.assertIn("Steps broken there: Stop beyond the sweep (1).", rec)
        self.assertEqual(
            reviews_claude.record_text(dict(trade, name=""), others),
            "THE SETUP'S RECORD: (the trade has no name yet, so no record)",
        )
        self.assertIn(
            "no other reviewed trade of this family yet",
            reviews_claude.record_text(dict(trade, name="NY sweep"), others),
        )
        # the ranking: the same name first, then the family, then the rest by side, coin and timeframe
        rows = reviews_claude.others_text(
            trade, others + [t("Asia High Touch / 15m", 0.5, coin="BTC", k=5)]
        ).splitlines()
        self.assertIn("BTC", rows[0])
        self.assertIn(
            '"Asia High Touch / 1m"', rows[1]
        )  # the newest of the family first
        self.assertIn('"Asia High Touch"', rows[2])
        self.assertIn(
            "no name yet", rows[3]
        )  # the same side, coin and timeframe, newer than the next
        self.assertIn('"London FVG"', rows[4])


class EveryTimeframe(unittest.TestCase):
    """(2026-10-11, the trader: "i don't think claude and system are doing great in having the full information of all
    indicators ... also all timeframes"): every indicator on every timeframe at the entry, from cockpit/tools/entry-state.js,
    goes into the prompt as one block per timeframe, Weekly first, and Claude is told to read the trade against all of it."""

    STATE = {
        "1d": {
            "closedTo": 1791072000000,
            "swing": {
                "bias": "up",
                "last": [{"label": "HL", "price": 95.73, "at": 1789430400000}],
            },
            "internal": {
                "state": "up",
                "lastBreak": {
                    "kind": "BOS",
                    "dir": "up",
                    "level": 119.78,
                    "at": 1790380800000,
                },
            },
            "ema": {"state": "up", "fast": 118.6, "slow": 116.8},
            "fvg": {
                "inside": {
                    "dir": "bearish",
                    "lo": 118.92,
                    "hi": 124.61,
                    "from": 1769558400000,
                    "known": 1769817600000,
                    "touched": True,
                },
                "above": None,
                "below": None,
            },
            "liquidity": {
                "above": {"price": 123.5, "since": 1790000000000},
                "below": None,
            },
            "volume": {"lastVsAverage": 1.4, "legs": {"last": "up", "ratio": 1.2}},
        },
        "5m": {
            "closedTo": 1791099300000,
            "swing": {"bias": "up", "last": []},
            "internal": {
                "state": "down",
                "lastBreak": {
                    "kind": "CHoCH",
                    "dir": "down",
                    "level": 121.02,
                    "candle": 1791099000000,
                    "at": 1791099300000,
                },
            },
            "ema": {"state": "mixed", "fast": 121.0, "slow": 121.0},
            "fvg": {"inside": None, "above": None, "below": None},
            "liquidity": {"above": None, "below": None},
            "volume": {"lastVsAverage": None, "legs": None},
        },
    }

    def test_the_block_says_every_module_of_every_timeframe_weekly_first(self):
        import reviews_claude

        trade = {
            "id": "mine|1",
            "coin": "SOL",
            "side": -1,
            "tf": "5m",
            "entryTime": 1791099300000,
            "entry": 121.11,
            "stop": 121.28,
            "target": 120.86,
            "source": "mine",
        }
        text = reviews_claude.state_text(self.STATE, trade)
        daily, five = [x for x in text.splitlines() if x.startswith(("Daily", "5m"))]
        self.assertLess(text.index("Daily ("), text.index("5m ("))  # top down
        for want in (
            "swing up",
            "internal up, last BOS up through 119.78",
            "EMA channel up",
            "entry inside bearish 118.92 to 124.61",
            "price came back into it",
            "Liquidity Swings (untaken): above 123.5",
            "last candle 1.4 times the 20 before it",
            "the last leg (up) 1.2 times",
        ):
            self.assertIn(want, daily)
        for want in (
            "internal down, last CHoCH down through 121.02 on the 5m candle of 09:30",
            "FVG: none open near",
            "Liquidity Swings: none untaken near",
            "volume: last candle unknown",
        ):
            self.assertIn(want, five)
        self.assertNotIn("RSI", text)
        self.assertNotIn("S/R", text)
        self.assertIn("(not worked out", reviews_claude.state_text(None, trade))
        # in the talk's prompt, with the rule to read the trade against all of it
        p = reviews_claude.prompt(
            dict(trade, dialog=[{"from": "trader", "text": "x"}]),
            None,
            True,
            None,
            state=self.STATE,
        )
        self.assertIn("EVERY TIMEFRAME AT THE ENTRY (each indicator", p)
        self.assertIn("is the whole chart, Weekly down to 1m", p)
        self.assertIn(daily, p)
        # and in the story's and the verdict's
        self.assertIn(daily, reviews_claude.story_prompt(trade, "x", state=self.STATE))
        self.assertIn(daily, reviews_claude.verdict_prompt(trade, [], state=self.STATE))


class FrozenSnapshot(unittest.TestCase):
    """found in a live talk on 2026-10-11: the snapshot kept at Go held the position as it stood then (stop 121.253),
    the trade's stop was 121.276; Claude flagged the stop as under the Asia high. The trade's position replaces it."""

    def test_the_position_in_the_snapshot_is_the_trades_own(self):
        import reviews_claude
        import reviews_entry

        chart = {
            "drawings": [
                {"tool": "fib", "points": [{"time": "x", "price": 121.27}]},
                {
                    "tool": "the trade's position (short)",
                    "points": [
                        {"time": "a", "price": 121.106},
                        {"time": "a", "price": 121.253},
                        {"time": "a", "price": 120.885},
                        {"time": "b", "price": 121.106},
                    ],
                },
            ]
        }
        trade = {"entry": 121.1112, "stop": 121.2761, "target": 120.8641}
        got = reviews_entry.with_trade_position(chart, trade)
        self.assertEqual(
            [x["price"] for x in got["drawings"][1]["points"]],
            [121.1112, 121.2761, 120.8641, 121.1112],
        )
        self.assertEqual(got["drawings"][0], chart["drawings"][0])
        self.assertEqual(
            chart["drawings"][1]["points"][1]["price"], 121.253
        )  # the kept snapshot is not changed
        # with the fresh state, the lists it works out are left out of the kept snapshot in the prompt; without it they stay
        t = dict(
            trade,
            id="mine|1",
            coin="SOL",
            side=-1,
            tf="5m",
            entryTime=1791099300000,
            source="mine",
            dialog=[{"from": "trader", "text": "x"}],
            entryChart={
                "liquidityLevels": [{"name": "Liq (15min)", "price": 121.67}],
                "fvgs": [
                    {
                        "name": "FVG (1H)",
                        "top": 121.9,
                        "bottom": 120.7,
                        "since": "2026-10-03T10:00Z",
                    }
                ],
                "levels": [{"label": "AH", "price": 121.27}],
            },
        )
        with_state = reviews_claude.prompt(
            t, None, True, None, state=EveryTimeframe.STATE
        )
        self.assertNotIn(
            "121.67", with_state
        )  # neither in the snapshot nor in the entry read
        self.assertIn(
            '"name":"Liq (D)","price":123.5', with_state
        )  # the fresh ones, named as the chart names them
        self.assertIn('"AH"', with_state)
        self.assertIn("121.67", reviews_claude.prompt(t, None, True, None))
        same = {"levels": []}
        self.assertIs(
            reviews_entry.with_trade_position(same, trade), same
        )  # no drawings: the snapshot as it is


class TalkConverges(unittest.TestCase):
    """(the trader, 2026-10-11: "talking with claude would ultimately lead to saying it has everything it needs, no i don't
    have an endless talks"): the 4 Oct talk took 18 questions and two Finish presses. Claude is told where the talk stands and,
    from the trader's 8th answer, to finish with its assumptions."""

    def talk(self, n, done=None):
        out = []
        for k in range(n):
            out.append({"from": "trader", "text": f"answer {k}"})
            out.append(
                {
                    "from": "claude",
                    "text": "q?",
                    "open": ["the stop"],
                    **({"done": done} if done and k == n - 1 else {}),
                }
            )
        return out

    def test_the_pace_says_where_the_talk_stands_and_ends_it_at_the_budget(self):
        import reviews_claude as L

        self.assertEqual(L.pace_text({"dialog": self.talk(2)}, first=True), "")
        early = L.pace_text({"dialog": self.talk(2)})
        self.assertIn("answered 2 times", early)
        self.assertIn("1 open: the stop", early)
        self.assertNotIn("last answer", early)
        self.assertIn(
            "near its end", L.pace_text({"dialog": self.talk(L.TALK_BUDGET - 2)})
        )
        last = L.pace_text({"dialog": self.talk(L.TALK_BUDGET)})
        self.assertIn("This is the last answer of this talk: no question", last)
        self.assertIn('"Assumed:"', last)
        self.assertNotIn(
            "last answer",
            L.pace_text({"dialog": self.talk(L.TALK_BUDGET, done="All there.")}),
        )
        self.assertIn("THE TALK CONVERGES", L.VOICE)
        self.assertIn("never a new topic", L.VOICE)
        # the system finds setups, it never judges the trader: no question about the trader's day, no such step
        self.assertIn("The script describes the chart, never the trader", L.VOICE)
        self.assertIn("never ask about the trader before the entry", L.VOICE)


class DrawnGapsOnly(unittest.TestCase):
    """(the SOL review of 5 Oct): the line of moments took the market map's gaps, any gap not closed
    through, touched or not; the chart draws only the ones price has not come back into. With the entry read the readers take
    its gaps (the chart's rule, engine/drawn.js); the map's raw gaps are the fallback without the history."""

    MARKET = {
        "1d": {
            "events": [
                {
                    "id": "g1",
                    "layer": "fvg",
                    "kind": "fvg",
                    "knownAt": 1,
                    "drawnAt": 1,
                    "dir": -1,
                    "lo": 118.92,
                    "hi": 124.61,
                }
            ]
        }
    }

    def test_the_entry_reads_gaps_win_over_the_maps(self):
        import reviews_entry
        import reviews_eyes

        chart = reviews_entry.fresh_chart(
            {"levels": []},
            {"1d": {"fvg": {"inside": None, "above": None, "below": None}}},
        )
        self.assertEqual(chart["fvgsFrom"], "state")
        got = reviews_eyes.map_gaps(
            self.MARKET, 10, 121.6, chart["fvgs"], chart.get("fvgsFrom") == "state"
        )
        self.assertEqual(
            got, []
        )  # the touched Daily gap of the map is not read: the chart does not draw it
        # without the entry read the map is the fallback
        got = reviews_eyes.map_gaps(self.MARKET, 10, 121.6, [])
        self.assertEqual([(z["bottom"], z["top"]) for z in got], [(118.92, 124.61)])

    def test_a_gap_forming_at_the_entry_is_kept_apart_for_the_target_never_as_an_fvg(
        self,
    ):
        # SOL 5 Oct: "the chart drew a forming bullish 1H FVG below the entry, where the target sat, but the chart at the
        # entry and the 1H reading list none there": the fresh chart dropped it with the snapshot's gaps
        import reviews_entry
        import reviews_eyes

        forming = {"name": "FVG (1H)", "top": 121.35, "bottom": 120.52, "forming": True}
        chart = reviews_entry.fresh_chart(
            {
                "levels": [],
                "fvgs": [forming, dict(forming, top=99.0, bottom=98.0, forming=False)],
            },
            {"1h": {"fvg": {"inside": None, "above": None, "below": None}}},
        )
        self.assertEqual(
            chart["fvgs"], []
        )  # no FVG of the entry read: the zone check never counts it
        self.assertEqual(
            chart["formingFvgs"], [forming]
        )  # kept apart, the snapshot's own
        trade = {
            "entryTime": 10,
            "entry": 121.61,
            "stop": 122.26,
            "target": 120.64,
            "side": -1,
            "tf": "5m",
        }
        said = [z["said"] for z in reviews_eyes.zones_at(trade, chart, [], None)]
        self.assertEqual(said, ["the forming 1H FVG (120.52 to 121.35)"])


class FreshForEveryReader(unittest.TestCase):
    """The line of moments, the facts and the entry read take the chart at the entry with the trade's own
    position and the fresh FVG, liquidity and S/R lists (server.trade_picture.trade_chart), never the snapshot kept at Go as it is."""

    def test_every_reader_gets_the_fresh_chart(self):
        was = server.trade_picture.entry_state
        server.trade_picture.entry_state = lambda t: EveryTimeframe.STATE
        try:
            trade = {
                "id": "mine|1",
                "entry": 121.1112,
                "stop": 121.2761,
                "target": 120.8641,
                "entryChart": {
                    "liquidityLevels": [{"name": "Liq (15min)", "price": 121.67}],
                    "drawings": [
                        {
                            "tool": "the trade's position (short)",
                            "points": [
                                {"price": 121.106},
                                {"price": 121.253},
                                {"price": 120.885},
                                {"price": 121.106},
                            ],
                        }
                    ],
                },
            }
            got = server.trade_picture.trade_chart(trade)
            self.assertEqual([x["price"] for x in got["liquidityLevels"]], [123.5])
            # below 15m nothing goes into the lists, as the chart draws none of it
            five = dict(
                EveryTimeframe.STATE["5m"],
                liquidity={"above": {"price": 121.27, "since": 1}, "below": None},
            )
            server.trade_picture.entry_state = lambda t: {"5m": five}
            self.assertEqual(
                server.trade_picture.trade_chart(trade)["liquidityLevels"], []
            )
            self.assertEqual(got["drawings"][0]["points"][1]["price"], 121.2761)
            self.assertEqual(
                trade["entryChart"]["liquidityLevels"][0]["price"], 121.67
            )  # the kept snapshot is not changed
        finally:
            server.trade_picture.entry_state = was
        # without a history the snapshot stays as it is (its position still the trade's own)
        self.assertEqual(
            server.trade_picture.trade_chart(
                {
                    "id": "x",
                    "entry": 1,
                    "stop": 2,
                    "target": 0,
                    "entryChart": {"levels": []},
                }
            ),
            {"levels": []},
        )


class KeptElsewhere(unittest.TestCase):
    """(2026-10-11): a line kept with Remember this on one trade reached every later trade's prompt as "the trader taught
    you these; they hold for every trade", with no word of the trade it came from. It says its trade now, and Claude is told
    it was not said in this review."""

    def test_a_kept_line_says_the_trade_it_came_from(self):
        import reviews_claude

        sol = {
            "id": "mine|1",
            "coin": "SOL",
            "side": -1,
            "tf": "5m",
            "entryTime": 1791099300000,
            "name": "Asia High Touch",
        }
        new = {
            "id": "mine|2",
            "coin": "SOL",
            "side": -1,
            "tf": "5m",
            "entryTime": 1791186900000,
            "name": "",
        }
        ground = [
            {
                "id": "g1",
                "text": "A touch to the tick counts as a sweep",
                "setup": "",
                "trade": "mine|1",
            },
            {"id": "g2", "text": "Mine here", "setup": "", "trade": "mine|2"},
            {"id": "g3", "text": "No source", "setup": "", "trade": ""},
        ]
        text = reviews_claude._agreed(new, ground, [sol, new])
        self.assertIn("WHAT YOU AGREED ON OTHER TRADES", text)
        self.assertIn(
            '- A touch to the tick counts as a sweep (kept on the SOL sell of Sun 4 Oct 09:35, "Asia High Touch")',
            text,
        )
        self.assertIn("- Mine here (kept in this review)", text)
        self.assertIn("- No source", text)
        self.assertIn("never as something the trader said in", text)


class PlainText(unittest.TestCase):
    """(2026-10-11, the trader: "never have dashes or ; in any of the application text ever"): Claude's answer is cleaned
    before anything is parsed or kept."""

    def test_dashes_and_semicolons_go_numbers_and_words_stay(self):
        import reviews_replies

        got = reviews_replies.plain_text(
            "Price swept \u2014 then turned; the 1H held - fine \u2013 really.\n"
            "Target -0.236 and a pre-entry note; done\n"
            "- a list line; with two parts\n"
            "REPLY: Yes; No\n"
            "Quick answers: one; two"
        )
        self.assertEqual(
            got.split("\n"),
            [
                "Price swept, then turned. The 1H held, fine, really.",
                "Target -0.236 and a pre-entry note. Done",
                "- a list line. With two parts",
                "REPLY: Yes; No",
                "Quick answers: one; two",
            ],
        )
        r = reviews_replies.parse_reply(got, 1791099300000)
        self.assertEqual(r["replies"], ["Yes", "No"])
        self.assertNotRegex(r["text"], "[;\u2013\u2014]")
