"""The trader's take or skip on each Live alert (server/live_choices.py): the call is kept with the alert's facts and the
setup's record read from the server's own rows, a late call is refused, and his calls are scored in R against the setup's
whole list (taken, skipped, not called), each take once."""

import test_server  # noqa: F401  (first: the tests never touch the real cockpit/data)

import importlib
import math
import os
import unittest

import accounts_api
import backtest_store
import live_choices
import live_shown
import settings_store
import shared
from http_utils import HttpError

H = 3600000
T0 = 1_792_000_000_000
FAM = "London: Asia high or low break"


def live(i, **o):
    row = {
        "id": f"live|BTC|k1|{i}|1",
        "coin": "BTC",
        "tf": "5m",
        "side": 1,
        "kz": "London",
        "setup": f"{FAM}, 5m entry, 1.5R",
        "orderAt": T0 + i * H,
        "touchAt": T0 + i * H,
        "entry": None,
        "stop": None,
        "target": None,
        "plan": {
            "level": 100.0,
            "entry": 101.0,
            "stop": 99.0,
            "target": 104.0,
            "expected": True,
        },
        "live": {"state": "forming", "since": T0 + i * H},
    }
    row.update(o)
    return row


def played(i, r, **o):
    """A live alert that entered and closed with r."""
    return live(
        i,
        entry=101.0,
        stop=99.0,
        target=104.0,
        result={"exit": "target" if r > 0 else "stop", "R": r, "at": T0 + i * H + 1},
        live={"state": "closed", "since": T0 + i * H},
        **o,
    )


def back(i, r, key="k1", setup=f"{FAM}, 5m entry, 1.5R", coin="BTC"):
    return {
        "id": f"found|{coin}|{T0 - (i + 1) * 86400000}|1|{key}",
        "coin": coin,
        "tf": "5m",
        "side": 1,
        "kz": "London",
        "setup": setup,
        "orderAt": T0 - (i + 1) * 86400000,
        "touchAt": T0 - (i + 1) * 86400000,
        "entry": 100.0 + i,
        "stop": 99.0,
        "target": 104.0,
        "result": {"exit": "target" if r > 0 else "stop", "R": r, "at": 1},
        "facts": [],
    }


class Base(unittest.TestCase):
    def setUp(self):
        # the evaluation started the day before T0: the bodyguard proposes the live trades from then on
        settings_store.set_settings({"account": {"startAt": T0 - 86400000}})
        backtest_store._write_backtest_trades(shared.REVIEWS_DIR, [])
        for name in (live_choices.FILE_NAME, live_shown.FILE_NAME):
            try:
                os.remove(os.path.join(shared.REVIEWS_DIR, name))
            except FileNotFoundError:
                pass

    def put(self, live_rows=(), back_rows=()):
        if back_rows:
            backtest_store.import_backtest_trades(
                shared.REVIEWS_DIR, list(back_rows), "backtest"
            )
        if live_rows:
            backtest_store.import_backtest_trades(
                shared.REVIEWS_DIR, list(live_rows), "live"
            )


class TheCall(Base):
    def test_a_call_keeps_the_alerts_facts_and_record_from_the_server_never_the_page(
        self,
    ):
        self.put([live(1)], [back(0, 1.5), back(1, -1), back(2, 1.5)])
        got = live_choices.choose(
            {
                "id": "live|BTC|k1|1|1",
                "choice": "skip",
                "reason": "News ahead",
                "note": "CPI at 14:30; stay out",
                "facts": {"coin": "ETH", "stop": 1},  # the page cannot write facts
            },
            now=T0 + H + 5,
        )
        self.assertEqual(got["at"], T0 + H + 5)
        f = got["facts"]
        self.assertEqual(
            (f["coin"], f["side"], f["state"], f["family"]),
            ("BTC", 1, "forming", FAM),
        )
        self.assertEqual(
            (f["level"], f["entry"], f["stop"], f["target"]),
            (100.0, 101.0, 99.0, 104.0),
        )
        self.assertEqual(f["alertAt"], T0 + H)
        self.assertNotIn(";", got["note"])  # plain text: never a semicolon
        rec = got["record"]
        self.assertEqual((rec["by"], rec["name"]), ("setup", "k1"))
        bt = rec["backtest"]
        mean = (1.5 - 1 + 1.5) / 3
        sd = math.sqrt(((1.5 - mean) ** 2 * 2 + (-1 - mean) ** 2) / 2)
        self.assertEqual((bt["n"], bt["won"]), (3, 2))
        self.assertAlmostEqual(bt["meanR"], round(mean, 3))
        self.assertAlmostEqual(bt["lowR"], round(mean - 1.645 * sd / math.sqrt(3), 3))
        self.assertAlmostEqual(bt["highR"], round(mean + 1.645 * sd / math.sqrt(3), 3))
        # kept in his data, read back the same
        self.assertTrue(
            os.path.isfile(os.path.join(shared.REVIEWS_DIR, "live-choices.json"))
        )
        self.assertEqual(live_choices.load()[0]["facts"], f)

    def test_the_record_falls_back_to_the_family_and_counts_one_entry_once(self):
        # no backtest trade carries the alert's key: the family's record, the twin on the same entry counted once
        twin = dict(back(0, 1.5, key="v2"), id=back(0, 1.5, key="v2")["id"] + "x")
        self.put(
            [live(1)],
            [
                back(0, 1.5, key="v1"),
                twin,
                back(1, -1, key="v1"),
                back(3, 2, key="o", setup="NY AM: other, 1R"),
            ],
        )
        rec = live_choices.record_of("live|BTC|k1|1|1")["record"]
        self.assertEqual((rec["by"], rec["name"]), ("family", FAM))
        self.assertEqual(rec["backtest"]["n"], 2)
        self.assertAlmostEqual(rec["backtest"]["meanR"], 0.25)

    def test_one_trade_has_a_mean_and_no_range_and_none_has_nothing(self):
        self.put([live(1)], [back(0, 1.5)])
        bt = live_choices.record_of("live|BTC|k1|1|1")["record"]["backtest"]
        self.assertEqual(
            (bt["n"], bt["meanR"], bt["lowR"], bt["highR"]), (1, 1.5, None, None)
        )
        backtest_store._write_backtest_trades(shared.REVIEWS_DIR, [])
        self.put([live(1)])
        bt = live_choices.record_of("live|BTC|k1|1|1")["record"]["backtest"]
        self.assertEqual((bt["n"], bt["meanR"]), (0, None))

    def test_a_wrong_or_late_call_is_refused_and_nothing_is_written(self):
        self.put(
            [
                live(1),
                live(
                    2,
                    entry=101.0,
                    stop=99.0,
                    target=104.0,
                    live={"state": "active", "since": T0},
                ),
                played(3, 1.5),
            ]
        )
        bad = [
            ({"id": "live|BTC|none|9|1", "choice": "take", "reason": "Other"}, 404),
            ({"id": "live|BTC|k1|1|1", "choice": "maybe", "reason": "Other"}, 400),
            ({"id": "live|BTC|k1|1|1", "choice": "take", "reason": "News ahead"}, 400),
            ({"id": "live|BTC|k1|2|1", "choice": "skip", "reason": "Other"}, 409),
            ({"id": "live|BTC|k1|3|1", "choice": "skip", "reason": "Other"}, 409),
            ("not an object", 400),
        ]
        for body, code in bad:
            with self.assertRaises(HttpError) as e:
                live_choices.choose(body)
            self.assertEqual(e.exception.status, code, body)
        self.assertEqual(live_choices.load(), [])

    def test_a_second_call_replaces_the_first_and_keeps_it(self):
        self.put([live(1)])
        live_choices.choose(
            {"id": "live|BTC|k1|1|1", "choice": "take", "reason": "Clean setup"},
            now=T0 + 1,
        )
        live_choices.choose(
            {"id": "live|BTC|k1|1|1", "choice": "skip", "reason": "Too late"},
            now=T0 + 2,
        )
        items = live_choices.load()
        self.assertEqual(len(items), 1)
        self.assertEqual((items[0]["choice"], items[0]["at"]), ("skip", T0 + 2))
        self.assertEqual(
            [(w["choice"], w["at"]) for w in items[0]["was"]], [("take", T0 + 1)]
        )

    def test_his_calls_are_his_data_exported_and_deleted_with_the_rest(self):
        self.put([live(1)])
        live_choices.choose(
            {"id": "live|BTC|k1|1|1", "choice": "take", "reason": "Other"}
        )
        self.assertEqual(
            settings_store.export_data()["review"]["live-choices"][0]["id"],
            "live|BTC|k1|1|1",
        )
        settings_store.delete_data({"confirm": "DELETE"})
        self.assertEqual(live_choices.load(), [])


class TheScore(Base):
    def test_calls_are_scored_in_r_against_the_whole_list_each_take_once(self):
        # alerts 1 to 6 of the family, a variant twin of alert 2, an alert of another family, one before the first call
        rows = [
            played(0, -1),  # before his first call: not in the list
            played(1, 1.5),
            played(2, -1),
            dict(played(2, -1), id="live|BTC|k2|2|1"),  # the same take by a variant
            played(3, -1),
            played(4, 1.5),
            live(5, live={"state": "expired", "since": T0 + 5 * H}),  # never entered
            live(6),  # still setting up
            played(7, 2, setup="NY AM: other, 2R", id="live|BTC|o|7|1"),
        ]
        # calls are made while the alerts are open: the rows are open first, then they play
        self.put([live(i) for i in (1, 2, 3, 5, 6)])
        for i, c in ((1, "take"), (2, "skip"), (3, "skip"), (5, "take"), (6, "skip")):
            live_choices.choose(
                {
                    "id": f"live|BTC|k1|{i}|1",
                    "choice": c,
                    "reason": "Other",
                },
                now=T0 + i * H,
            )
        self.put(rows)
        s = live_choices.score()
        g = s["groups"]
        self.assertEqual(s["since"], T0 + H)
        # taken: alert 1 (+1.5) and alert 5 (never entered)
        self.assertEqual(
            {k: g["taken"][k] for k in ("n", "entered", "played", "won", "R", "meanR")},
            {"n": 2, "entered": 1, "played": 1, "won": 1, "R": 1.5, "meanR": 1.5},
        )
        # skipped: alerts 2 and 3 lost a full R each (the twin counted once), alert 6 still open
        self.assertEqual(
            {k: g["skipped"][k] for k in ("n", "played", "R", "meanR")},
            {"n": 3, "played": 2, "R": -2.0, "meanR": -1.0},
        )
        # not called: alert 4 (+1.5)
        self.assertEqual((g["unchosen"]["n"], g["unchosen"]["R"]), (1, 1.5))
        # the list: alerts 1 to 6, the other family and the alert before the first call left out
        self.assertEqual(
            (g["all"]["n"], g["all"]["played"], g["all"]["R"]), (6, 4, 1.0)
        )
        by = {c["id"]: c["outcome"] for c in s["calls"]}
        self.assertEqual(by["live|BTC|k1|2|1"]["R"], -1)
        self.assertTrue(by["live|BTC|k1|5|1"]["ended"])
        self.assertFalse(by["live|BTC|k1|5|1"]["entered"])
        self.assertFalse(by["live|BTC|k1|6|1"]["ended"])

    def test_no_call_yet_scores_nothing(self):
        self.put([played(1, 1.5)])
        s = live_choices.answer()
        self.assertEqual((s["calls"], s["groups"]), ([], None))
        self.assertIn("News ahead", s["reasons"]["skip"])


def take(i, now=None, reason="Clean setup"):
    return live_choices.choose(
        {"id": f"live|BTC|k1|{i}|1", "choice": "take", "reason": reason}, now=now
    )


class TheConfirmation(Base):
    """The trader, 20 Dec 2026: "a trade only counted when confirmed manually so we can track real trades i took", and a
    cancel only after the platform warns him, confirmed by him. Every case confirms the trades itself."""

    def rows(self):
        return backtest_store.backtest_trades(shared.REVIEWS_DIR)

    def test_only_confirmed_trades_count_in_his_account_the_rest_are_proposed(self):
        self.put([live(1), live(2)])
        take(1, now=T0 + H)
        # both fill and lose. Only his confirmed one is in the account
        self.put([played(1, -1), played(2, -1)])
        bk = accounts_api.book_of(self.rows(), now_ms=T0 + 5 * H)
        self.assertEqual(bk["marks"]["live|BTC|k1|1|1"]["book"], True)
        self.assertTrue(bk["marks"]["live|BTC|k1|1|1"]["confirmed"])
        self.assertEqual(bk["marks"]["live|BTC|k1|2|1"]["book"], "proposed")
        self.assertEqual(
            [t["id"] for t in bk["accounts"][-1]["trades"]], ["live|BTC|k1|1|1"]
        )
        self.assertAlmostEqual(bk["state"]["equityPct"], -1.0)
        self.assertEqual(bk["state"]["proposed"], 1)

    def test_never_confirmed_leaves_the_account_empty(self):
        self.put([played(1, 1.5), played(2, -1)])
        shown = {"live|BTC|k1|1|1", "live|BTC|k1|2|1"}  # Live showed both as setting up
        bk = accounts_api.book_of(self.rows(), now_ms=T0 + 5 * H, shown=shown)
        self.assertEqual(bk["accounts"][-1]["trades"], [])
        self.assertEqual(bk["state"]["equityPct"], 0)
        self.assertEqual({v["book"] for v in bk["marks"].values()}, {"proposed"})

    def test_a_late_confirm_after_the_fill_counts_one_after_the_end_is_refused(self):
        self.put([live(1)])
        accounts_api.book_now()  # Live shows it setting up
        self.put(
            [
                live(
                    1,
                    entry=101.0,
                    stop=99.0,
                    target=104.0,
                    live={"state": "active", "since": T0 + H},
                ),
                played(2, 1.5),
            ]
        )
        got = take(1, now=T0 + H + 60000)
        self.assertTrue(got["late"])
        with self.assertRaises(HttpError) as e:
            take(2)  # it already won: no confirming a winner afterwards
        self.assertEqual(e.exception.status, 409)
        self.assertEqual(live_choices.confirmed_ids(), {"live|BTC|k1|1|1"})

    def test_a_trade_the_bodyguard_never_proposed_cannot_be_taken(self):
        # entered before the evaluation started: the bodyguard never played it
        old = live(
            1,
            orderAt=T0 - 3 * 86400000,
            touchAt=T0 - 3 * 86400000,
            entry=101.0,
            stop=99.0,
            target=104.0,
            live={"state": "active", "since": T0 - 3 * 86400000},
        )
        near = live(
            2, plan=None, live={"state": "near", "since": T0}
        )  # no position yet: nothing proposed
        self.put([old, near])
        for i in (1, 2):
            with self.assertRaises(HttpError) as e:
                take(i)
            self.assertEqual(e.exception.code, "not_proposed")
        # a skip is his to keep on any open alert
        live_choices.choose(
            {"id": "live|BTC|k1|2|1", "choice": "skip", "reason": "Too late"}
        )
        self.assertEqual(live_choices.confirmed_ids(), set())

    def test_a_double_click_is_kept_once(self):
        self.put([live(1)])
        a, b = take(1, now=T0 + 1), take(1, now=T0 + 2)
        self.assertEqual(a["at"], b["at"])
        items = live_choices.load()
        self.assertEqual((len(items), items[0].get("was")), (1, None))

    def test_after_the_fill_a_confirmed_take_stays_and_a_skip_is_refused(self):
        self.put([live(1), live(2)])
        take(1)
        self.put(
            [
                live(
                    1,
                    entry=101.0,
                    stop=99.0,
                    target=104.0,
                    live={"state": "active", "since": T0},
                ),
                live(
                    2,
                    entry=101.0,
                    stop=99.0,
                    target=104.0,
                    live={"state": "active", "since": T0},
                ),
            ]
        )
        for body in (
            {"id": "live|BTC|k1|1|1", "choice": "skip", "reason": "Other"},
            {"id": "live|BTC|k1|1|1", "choice": "take", "reason": "Other"},
            {"id": "live|BTC|k1|2|1", "choice": "skip", "reason": "Other"},
        ):
            with self.assertRaises(HttpError) as e:
                live_choices.choose(body)
            self.assertEqual(e.exception.status, 409, body)
        self.assertEqual(live_choices.load()[0]["reason"], "Clean setup")

    def test_a_confirm_then_a_cancel_only_after_the_warning_and_never_once_filled(self):
        stop = dict(
            live(1),
            stopEntry=True,
            order=101.0,
            targetR=1.5,
            expiresAt=T0 + 2 * H,
            entry=101.0,
            stop=99.0,
            target=104.0,
            live={"state": "entry", "since": T0 + H},
        )
        self.put([live(1), live(2)])
        accounts_api.book_now()  # Live shows both setting up
        self.put([stop, live(2)])
        take(1, now=T0 + H)
        take(2, now=T0 + H)
        before = self.rows()
        # the order still stands: no warning, no cancel
        with self.assertRaises(HttpError) as e:
            live_choices.cancel({"id": "live|BTC|k1|1|1"}, now=T0 + H + 60000)
        self.assertEqual(e.exception.code, "still_valid")
        self.assertEqual(live_choices.to_cancel(now=T0 + H + 60000), [])
        # its cancel time passed unfilled: the platform warns, he cancels and says so
        warn = live_choices.to_cancel(now=T0 + 2 * H + 1)
        self.assertEqual([w["id"] for w in warn], ["live|BTC|k1|1|1"])
        self.assertIn("cancel time", warn[0]["why"])
        got = live_choices.cancel({"id": "live|BTC|k1|1|1"}, now=T0 + 2 * H + 5)
        self.assertEqual(got["cancelledAt"], T0 + 2 * H + 5)
        self.assertEqual(
            live_choices.cancel({"id": "live|BTC|k1|1|1"}, now=T0 + 3 * H)[
                "cancelledAt"
            ],
            T0 + 2 * H + 5,
        )  # a double click
        self.assertEqual(live_choices.confirmed_ids(), {"live|BTC|k1|2|1"})
        # the scout fills it later anyway: it is not his trade, the account never counts it
        self.put([dict(played(1, 1.5)), live(2)])
        bk = accounts_api.book_of(self.rows(), now_ms=T0 + 9 * H)
        self.assertEqual(bk["accounts"][-1]["trades"], [])
        self.assertEqual(live_choices.score()["groups"]["cancelled"]["n"], 1)
        # a filled trade is never cancelled here: it runs to its stop or target
        self.put(
            [
                played(1, 1.5),
                live(
                    2,
                    entry=101.0,
                    stop=99.0,
                    target=104.0,
                    live={"state": "active", "since": T0},
                ),
            ]
        )
        with self.assertRaises(HttpError) as e:
            live_choices.cancel({"id": "live|BTC|k1|2|1"})
        self.assertEqual(e.exception.code, "filled")
        # an alert he only skipped has nothing to cancel
        with self.assertRaises(HttpError):
            live_choices.cancel({"id": "live|BTC|k1|9|1"})
        self.assertTrue(before)  # the scout's rows were only read

    def test_an_ended_setup_warns_to_cancel_its_order(self):
        self.put([live(1)])
        take(1)
        self.put(
            [live(1, live={"state": "expired", "since": T0, "why": "The window ended"})]
        )
        warn = live_choices.to_cancel()
        self.assertEqual(
            warn[0]["why"],
            "The setup ended without a trade: The window ended. Cancel your order.",
        )

    def test_his_confirmed_account_fails_on_the_day_loss_mid_day_and_the_next_one_starts(
        self,
    ):
        # four losers of 1 percent each on one day: he confirmed three, the account ends on the third (3 percent of the
        # day's start), the fourth (confirmed) opens account 2. An unconfirmed loser in between never counts
        rows = [played(i, -1) for i in range(1, 6)]
        self.put(rows)
        ids = {f"live|BTC|k1|{i}|1" for i in (1, 2, 4, 5)}
        bk = accounts_api.book_of(
            self.rows(),
            now_ms=T0 + 9 * H,
            confirmed=ids,
            shown=ids | {"live|BTC|k1|3|1"},
        )
        self.assertEqual(len(bk["accounts"]), 2)
        first = bk["accounts"][0]
        self.assertEqual((first["result"], first["endedBy"]), ("failed", "dayLoss"))
        self.assertEqual(
            [t["id"] for t in first["trades"]],
            ["live|BTC|k1|1|1", "live|BTC|k1|2|1", "live|BTC|k1|4|1"],
        )
        self.assertEqual(
            [t["id"] for t in bk["accounts"][1]["trades"]], ["live|BTC|k1|5|1"]
        )
        self.assertEqual(bk["marks"]["live|BTC|k1|3|1"]["book"], "proposed")

    def test_his_confirmed_account_passes_and_the_next_one_starts(self):
        rows = [played(i, 2.5) for i in range(1, 6)]
        self.put(rows)
        ids = {f"live|BTC|k1|{i}|1" for i in range(1, 6)}
        bk = accounts_api.book_of(self.rows(), now_ms=T0 + 9 * H, confirmed=ids)
        self.assertEqual(bk["accounts"][0]["result"], "passed")
        self.assertEqual(len(bk["accounts"][0]["trades"]), 4)

    def test_his_choices_hold_over_a_restart(self):
        self.put([live(1)])
        take(1)
        importlib.reload(live_choices)
        self.assertEqual(live_choices.confirmed_ids(), {"live|BTC|k1|1|1"})

    def test_a_choice_never_changes_the_scouts_rows(self):
        self.put([live(1), live(2)])
        before = self.rows()
        take(1)
        live_choices.choose(
            {"id": "live|BTC|k1|2|1", "choice": "skip", "reason": "Other"}
        )
        self.assertEqual(self.rows(), before)


class TheRestart(Base):
    """autolab/notes/bodyguard-deep.md section 5: a replay after a restart may find the account free at a minute when Live
    said a trade was still open. A trade Live never showed him as a proposal is never proposed after the fact, so it can
    never be confirmed or counted."""

    def setUp(self):
        super().setUp()
        self.addCleanup(settings_store.set_settings, {"guard": None})
        settings_store.set_settings({"guard": {"oneAtATime": True}})

    def rows(self):
        return backtest_store.backtest_trades(shared.REVIEWS_DIR)

    def test_a_trade_live_never_showed_is_never_proposed_by_a_replay(self):
        a = live(
            1,
            entry=101.0,
            stop=99.0,
            target=104.0,
            live={"state": "active", "since": T0 + H},
        )
        self.put([live(1)])
        accounts_api.book_now()  # Live shows A setting up
        self.put([a])
        take(1, now=T0 + H + 60000)  # he took A, it runs
        # B sets up while A is open: Live leaves it out, "A trade is still open", and never shows it
        self.put([a, live(3)])
        _, bk = accounts_api.book_now()
        self.assertEqual(
            bk["marks"]["live|BTC|k1|3|1"],
            {
                "book": "left",
                "why": "open",
                "risk": 1.0,
                "whyText": "A trade is still open.",
            },
        )
        self.assertNotIn("live|BTC|k1|3|1", live_shown.ids())
        # the server was down: it learns that A closed at T0 + 2H, before B's order, and B has entered meanwhile
        b = live(
            3,
            entry=101.0,
            stop=99.0,
            target=104.0,
            live={"state": "active", "since": T0 + 3 * H},
        )
        self.put([played(1, -1), b])
        bk = accounts_api.book_of(self.rows(), now_ms=T0 + 4 * H)
        self.assertEqual(bk["marks"]["live|BTC|k1|3|1"]["book"], "left")
        self.assertEqual(bk["marks"]["live|BTC|k1|3|1"]["why"], "unshown")
        self.assertEqual(
            bk["marks"]["live|BTC|k1|3|1"]["whyText"],
            "Live never showed it to you before it entered.",
        )
        self.assertEqual(bk["state"]["proposed"], 0)
        # he cannot confirm it late, and his account never counts it
        with self.assertRaises(HttpError) as e:
            take(3, now=T0 + 4 * H)
        self.assertEqual(e.exception.code, "not_proposed")
        self.assertEqual(
            [t["id"] for t in bk["accounts"][-1]["trades"]], ["live|BTC|k1|1|1"]
        )
        # the same trade, had Live shown it, is his to confirm late
        live_shown.add(["live|BTC|k1|3|1"], T0 + 3 * H - 60000)
        got = take(3, now=T0 + 4 * H)
        self.assertTrue(got["late"])

    def test_only_the_present_reading_writes_what_was_shown(self):
        self.put([live(1), live(2)])
        accounts_api.book_of(self.rows(), now_ms=T0 + H)  # a replay at another minute
        accounts_api.book_of(self.rows(), shown=set())  # a reading told what was shown
        self.assertEqual(live_shown.ids(), set())
        accounts_api.book_now()
        self.assertEqual(live_shown.ids(), {"live|BTC|k1|1|1", "live|BTC|k1|2|1"})
        first = live_shown.load()
        accounts_api.book_now()  # kept once, with its first minute
        self.assertEqual(live_shown.load(), first)

    def test_a_confirmed_trade_stays_his_whatever_a_replay_says(self):
        self.put([live(1), live(2)])
        accounts_api.book_now()
        take(1, now=T0 + H)
        take(2, now=T0 + H)  # both shown and taken while forming
        # A runs past B's order: one at a time would leave B out, yet he took both, so both count
        late = {"exit": "stop", "R": -1, "at": T0 + 3 * H}
        self.put([dict(played(1, -1), result=late), played(2, -1)])
        bk = accounts_api.book_of(self.rows(), now_ms=T0 + 5 * H)
        self.assertEqual(
            [t["id"] for t in bk["accounts"][-1]["trades"]],
            ["live|BTC|k1|1|1", "live|BTC|k1|2|1"],
        )


class TheRoutes(test_server.ServerCase, Base):
    def setUp(self):
        Base.setUp(self)

    def test_post_then_get_and_a_late_call_is_a_409(self):
        self.put([live(1), played(2, 1.5)], [back(0, 1.5)])
        code, rec = self.api.call(
            "GET", "/api/live/choices/record?id=" + "live%7CBTC%7Ck1%7C1%7C1"
        )
        self.assertEqual((code, rec["record"]["backtest"]["n"]), (200, 1))
        code, got = self.api.call(
            "POST",
            "/api/live/choices",
            {"id": "live|BTC|k1|1|1", "choice": "skip", "reason": "Level in the way"},
        )
        self.assertEqual((code, got["call"]["reason"]), (200, "Level in the way"))
        code, ans = self.api.call("GET", "/api/live/choices")
        self.assertEqual((code, ans["calls"][0]["choice"]), (200, "skip"))
        code, _ = self.api.call(
            "POST",
            "/api/live/choices",
            {"id": "live|BTC|k1|2|1", "choice": "take", "reason": "Other"},
        )
        self.assertEqual(code, 409)


def skip(i, now=None, reason="News ahead", note=""):
    return live_choices.choose(
        {"id": f"live|BTC|k1|{i}|1", "choice": "skip", "reason": reason, "note": note},
        now=now,
    )


class TheSkips(Base):
    """A proposal he skipped is marked with his own reason from his calls, as his skip and never as a reason of the
    bodyguard's, so Live can list it under Left out and every real decision of his is kept."""

    def rows(self):
        return backtest_store.backtest_trades(shared.REVIEWS_DIR)

    def test_a_skipped_proposal_carries_his_reason_and_note_as_his_skip(self):
        self.put([live(1), live(2)])
        bk = accounts_api.book_of(self.rows(), now_ms=T0 + H)
        self.assertEqual(
            {v["book"] for v in bk["marks"].values()}, {"next"}
        )  # both proposed
        skip(1, now=T0 + H + 5, note="CPI at 14:30; stay out")
        bk = accounts_api.book_of(self.rows(), now_ms=T0 + H + 6)
        m = bk["marks"]["live|BTC|k1|1|1"]
        self.assertEqual(m["book"], "next")  # still the bodyguard's proposal
        self.assertEqual(
            m["skipped"],
            {
                "reason": "News ahead",
                "note": "CPI at 14:30. Stay out",
                "at": T0 + H + 5,
            },
        )
        self.assertEqual(m["skipText"], "Your skip: News ahead. CPI at 14:30. Stay out")
        self.assertNotIn("whyText", m)
        self.assertNotIn("skipped", bk["marks"]["live|BTC|k1|2|1"])
        # it fills: still his skip, never counted
        self.put([played(1, -1), live(2)])
        bk = accounts_api.book_of(
            self.rows(), now_ms=T0 + 5 * H, shown={"live|BTC|k1|1|1"}
        )
        m = bk["marks"]["live|BTC|k1|1|1"]
        self.assertEqual((m["book"], m["skipText"]), ("proposed", m["skipText"]))
        self.assertEqual(bk["accounts"][-1]["trades"], [])

    def test_a_skip_he_changes_to_a_take_is_no_longer_a_skip(self):
        self.put([live(1)])
        skip(1, now=T0 + H)
        take(1, now=T0 + H + 1)
        m = accounts_api.book_of(self.rows(), now_ms=T0 + H + 2)["marks"][
            "live|BTC|k1|1|1"
        ]
        self.assertEqual((m["book"], m.get("confirmed")), ("next", True))
        self.assertNotIn("skipped", m)

    def test_a_trade_his_rules_leave_out_keeps_the_rules_reason_even_when_skipped(self):
        settings_store.set_settings({"guard": {"maxStopPct": 1}})
        try:
            self.put([live(1)])  # its stop is about 2 percent from the entry
            skip(1, now=T0 + H, reason="Level in the way")
            m = accounts_api.book_of(self.rows(), now_ms=T0 + H + 1)["marks"][
                "live|BTC|k1|1|1"
            ]
            self.assertEqual((m["book"], m["why"]), ("left", "stopWide"))
            self.assertNotIn("skipped", m)
        finally:
            settings_store.set_settings({"guard": None})


class TheOrder(Base):
    """Run first, the trader book's test once left an empty setups file behind: every live trade then read as archived and
    each test here found no alert on Live. The tests here hold in any order."""

    def test_the_trader_books_test_leaves_no_setups_file_behind(self):
        import test_trader_book

        had = os.path.exists(shared.SETUPS_FILE)
        suite = unittest.defaultTestLoader.loadTestsFromTestCase(
            test_trader_book.TheScoutIsNeverWritten
        )
        got = unittest.TextTestRunner(stream=open(os.devnull, "w")).run(suite)
        self.assertTrue(got.wasSuccessful())
        self.assertEqual(os.path.exists(shared.SETUPS_FILE), had)
        Base.setUp(self)  # its own data away again, the setups file left as it is
        self.put([live(1)], [back(0, 1.5)])
        self.assertEqual(
            live_choices.record_of("live|BTC|k1|1|1")["id"], "live|BTC|k1|1|1"
        )


if __name__ == "__main__":
    unittest.main()
