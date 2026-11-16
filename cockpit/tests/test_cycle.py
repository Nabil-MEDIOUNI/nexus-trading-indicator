"""The cycle's parts: the routes the cycle runs on (the detector's status the top bar reads, the 1m check of a closed trade),
a forming row's plan (no position), the setups' live start, the shown trades' guards, the notifications, the risk gate, the
expected position and the forward folds. Run with: npm run test:server"""

import json
import pathlib
import os
import tempfile
import unittest

import test_server as base  # the shared server setup (never the real cockpit/data)

server = base.server
lab_store = server.lab_store


def dump_file(obj, path):
    """D180: a JSON file written and closed (no ResourceWarning, never read back before it is flushed)."""
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f)


HERE = os.path.dirname(os.path.abspath(__file__))
END = 1792000000000
M = 60000


class Routes(base.ServerCase):
    def setUp(self):
        super().setUp()
        self.saved = (server.DETECTOR, server.minutes_of)
        self.dir = server.LAB_DIR
        os.makedirs(self.dir, exist_ok=True)
        for f in os.listdir(self.dir):
            if f.endswith((".json", ".jsonl")):
                os.remove(os.path.join(self.dir, f))

    def tearDown(self):
        server.DETECTOR, server.minutes_of = self.saved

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
            "id": "live|SOL|L1|1|-1",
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


class NoBash(unittest.TestCase):
    def test_what_the_server_runs_never_calls_bash(self):
        # in the server, `bash` is Windows' WSL, not Git Bash: a script it runs must never call it
        with open(
            os.path.join(HERE, "..", "server", "server.py"), encoding="utf-8"
        ) as f:
            self.assertNotIn('"bash"', f.read())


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
            "id": f"live|{coin}|{key}|{order}|1",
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
                "id": "live|BTC|forming|0|1|Fam L2",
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
            "id": f"live|BTC|L1|{order}|1",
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
            "id": f"live|{coin}|forming|0|{touch}|{fam}",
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
            "id": f"live|{coin}|L{i}|{o}|{side}",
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
            g[f"live|ETH|L2|{self.DAY0 + 20 * M}|1"]["ok"],
            "the loss was not known yet",
        )
        self.assertEqual(
            g[f"live|SOL|L3|{self.DAY0 + 40 * M}|1"]["why"],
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
            g[f"live|ETH|L3|{self.DAY0 + M}|1"]["ok"],
            "two readings of one take fill one place",
        )


class ExpectedPosition(unittest.TestCase):
    """D173, the trader: "none of them is showing the position drawn ... It has to be certain ... If not, then it's no longer
    forming": a forming row carries its expected position, keeps it as first shown, and ends when price goes past its stop."""

    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="nexus-plan-")

    def row(self, stop, entry=1.0, target=0.97):
        return {
            "id": "live|BTC|forming|3|1|NY PM: NY AM high or low break",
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
            "id": f"live|{coin}|{key}|{order}|1",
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
