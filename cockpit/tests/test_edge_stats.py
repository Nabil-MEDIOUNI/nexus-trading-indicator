"""The record of each setup family (D153, server/edge_stats.py): one trade counted once per family, the backtest from the
program's trades, the forward test from the detector's, hindsight stops left out, the rank by the evidence. Run with:
npm run test:server"""

import unittest

import test_server as base  # the shared server setup (never the real cockpit/data)

import edge_stats


def f(src, setup, R, coin="BTC", at=1, entry=100.0, **kw):
    d = {
        "source": src,
        "setup": setup,
        "coin": coin,
        "side": 1,
        "orderAt": at,
        "entry": entry,
        "result": {"R": R},
    }
    d.update(kw)
    return d


class Families(unittest.TestCase):
    def test_counts_once_per_family_and_splits_backtest_and_forward(self):
        S = [
            {"name": "A: x, 5m entry", "family": "A: x"},
            {"name": "A: x, 15m entry", "family": "A: x"},
        ]
        rows = [
            f("backtest", "A: x, 5m entry", 1.5, at=1),
            f(
                "backtest", "A: x, 15m entry", 1.5, at=1
            ),  # the same trade, another variant: once
            f("backtest", "A: x, 5m entry", -1, at=2),
            f("live", "A: x, 5m entry (forming)", 1.5, at=3),
            f(
                "live", "A: x, 5m entry", -1, at=4, adjusted=True
            ),  # hindsight: never counted
            f(None, "A: x, 5m entry", 1.5, at=5),  # the old Found list: left out
            f("backtest", "A: x, 5m entry", 1.5, at=6, result=None),  # not closed
        ]
        rows[-1]["result"] = None
        (a,) = edge_stats.families(rows, S)
        self.assertEqual(a["family"], "A: x")
        self.assertEqual(
            (a["backtest"]["n"], a["backtest"]["won"], a["backtest"]["R"]), (2, 1, 0.5)
        )
        self.assertEqual((a["forward"]["n"], a["forward"]["won"]), (1, 1))
        self.assertEqual(a["rank"], 1)

    def test_each_family_names_its_style_and_one_without_is_session(self):
        # docs/styles/design.md: Statistics filters the families by style. A setup's own style first, else its trades'
        S = [{"name": "Fast: a, 1m entry", "family": "Fast: a", "style": "scalp"}]
        rows = [
            f("backtest", "Fast: a, 1m entry", 1.5, at=1),
            f("backtest", "Slow: b", 1.5, at=2, style="position"),
            f("backtest", "Plain: c", 1.5, at=3),
            f("backtest", "Odd: d", 1.5, at=4, style="made up"),
        ]
        got = {x["family"]: x["style"] for x in edge_stats.families(rows, S)}
        self.assertEqual(
            got,
            {
                "Fast: a": "scalp",
                "Slow: b": "position",
                "Plain: c": "day",
                "Odd: d": "day",
            },
        )
        written = [{"family": "Kept: e", "n": 40, "won": 24, "R": 20.0}]
        (e,) = edge_stats.families([], [], written)
        self.assertEqual(e["style"], "day")

    def test_a_large_sample_outranks_a_small_lucky_one(self):
        rows = [f("backtest", "Small: y", 1.5, at=i) for i in range(3)]
        rows += [
            f("backtest", "Big: z", 1.5 if i % 10 < 7 else -1, at=i) for i in range(300)
        ]
        ranked = edge_stats.families(rows, [])
        self.assertEqual([r["family"] for r in ranked], ["Big: z", "Small: y"])
        self.assertLess(edge_stats.lower_bound(3, 3), edge_stats.lower_bound(210, 300))


class FourYearRecords(unittest.TestCase):
    """D174: the rank the gate picked by is the rank Live picks by: the families' four year records written with the system
    stand for the Backtest list's rows (the page holds a part of them), the forward test still counts."""

    def test_the_written_record_replaces_the_backtest_rows_and_the_forward_test_still_counts(
        self,
    ):
        rows = [f("backtest", "A, x", 1.5, at=i) for i in range(3)] + [
            f("live", "A, x", -1, at=99)
        ]
        written = [{"family": "A", "n": 400, "won": 260, "R": 250.0}]
        fam = edge_stats.families(rows, [], written)[0]
        self.assertEqual(
            fam["backtest"]["n"], 400, "the written four years, not the 3 rows held"
        )
        self.assertEqual(fam["forward"]["n"], 1)
        self.assertEqual(
            edge_stats.families(rows, [])[0]["backtest"]["n"], 3, "without it, the rows"
        )

    def test_a_family_the_records_do_not_list_reads_its_rows(self):
        rows = [f("backtest", "C, x", 1.5, at=i) for i in range(4)]
        written = [{"family": "A", "n": 400, "won": 260, "R": 250.0}]
        got = {x["family"]: x for x in edge_stats.families(rows, [], written)}
        self.assertEqual(got["C"]["backtest"]["n"], 4)
        self.assertEqual(got["A"]["backtest"]["n"], 400)

    def test_a_family_with_more_evidence_ranks_first_whatever_the_rows_held(self):
        rows = [f("backtest", "B, x", 1.5, at=i) for i in range(50)]
        written = [
            {"family": "A", "n": 900, "won": 600, "R": 500.0},
            {"family": "B", "n": 50, "won": 33, "R": 40.0},
        ]
        ranked = edge_stats.families(rows, [], written)
        self.assertEqual([x["family"] for x in ranked], ["A", "B"])

    def test_the_record_shown_is_the_systems_and_the_rank_reads_the_gates(self):
        written = [
            {
                "family": "A",
                "n": 100,
                "won": 55,
                "R": 40.0,
                "rank": {"n": 900, "won": 620},
            },
            {
                "family": "B",
                "n": 300,
                "won": 200,
                "R": 150.0,
                "rank": {"n": 300, "won": 190},
            },
        ]
        ranked = edge_stats.families([], [], written)
        self.assertEqual(
            [x["family"] for x in ranked],
            ["A", "B"],
            "A's pool record is the stronger one",
        )
        self.assertEqual(
            ranked[0]["backtest"]["n"], 100, "the system's own trades are what is shown"
        )
        self.assertNotIn("rankBy", ranked[0])

    def test_a_setup_ranks_by_its_own_four_years(self):
        setups = [
            {"key": "N1", "name": "A, x", "n": 500, "win": 0.64, "avgR": 0.6},
            {"key": "N2", "name": "A, y", "n": 150, "win": 0.64, "avgR": 0.6},
        ]
        got = {x["key"]: x for x in edge_stats.setups_ranked([], setups, own=True)}
        self.assertEqual(got["N1"]["backtest"]["n"], 500)
        self.assertEqual(got["N1"]["backtest"]["won"], 320)
        self.assertLess(got["N1"]["rank"], got["N2"]["rank"], "more evidence first")


class Route(base.ServerCase):
    def test_the_route_answers_with_a_list(self):
        status, got = self.api.call("GET", "/api/edge/families")
        self.assertEqual(status, 200)
        self.assertIsInstance(got["families"], list)


if __name__ == "__main__":
    unittest.main()


class Pages(base.ServerCase):
    def test_every_list_and_trade_address_serves_the_app(self):
        # D154: a reload on any page of the desk opens the app, a live trade's page included
        for p in (
            "/",
            "/live",
            "/live/trade/live%7CBTC%7Ca%7C1%7C-1",
            "/forward",
            "/forward/trade/x",
            "/backtest",
            "/backtest/trade/x",
            "/backtest/setups",
            "/reviews",
            "/trade/x",
            "/chart",
            "/stats",
        ):
            status, body = self.api.call("GET", p)
            self.assertEqual(status, 200, p)
            self.assertIn(b"<html", body[:400].lower(), p)


class Reports(base.ServerCase):
    def test_statistics_gets_the_backtest_once_per_family_and_never_a_hindsight_stop(
        self,
    ):
        # D154: Statistics reads Forward, Backtest and the two as the System; one trade of a family counts once
        def row(i, setup, **kw):
            d = {
                "id": f"found|ALGO|{i}|1",
                "coin": "ALGO",
                "tf": "5m",
                "side": 1,
                "kz": "London",
                "setup": setup,
                "orderAt": 1000,
                "touchAt": 900,
                "entry": 1.0,
                "stop": 0.9,
                "target": 1.15,
                "facts": [],
                "result": {"exit": "target", "R": 1.5, "at": 2000},
            }
            d.update(kw)
            return d

        rows = [
            row(1, "London: Asia high or low break, 5m entry"),
            row(2, "London: Asia high or low break, 15m entry"),  # the same trade
            row(
                3,
                "London: Asia high or low break, 5m entry",
                orderAt=5000,
                adjusted=True,
            ),
            row(
                4,
                "NY AM: London high break, 5m entry",
                orderAt=7000,
                result={"exit": "stop", "R": -1, "at": 8000},
            ),
        ]
        status, _ = self.api.call(
            "POST", "/api/lab/findings/import", {"findings": rows, "source": "backtest"}
        )
        self.assertEqual(status, 200)
        status, got = self.api.call("GET", "/api/reports/trades")
        bt = [t for t in got["trades"] if t["source"] == "backtest"]
        self.assertEqual(
            sorted((t["name"], t["R"]) for t in bt),
            [("London: Asia high or low break", 1.5), ("NY AM: London high break", -1)],
        )


class Cache(base.ServerCase):
    def test_the_findings_cache_follows_the_file(self):
        # D155: the parsed findings are kept until the file changes; a caller's list is its own
        import lab_store

        lab_dir = base.server.LAB_DIR
        row = {
            "id": "found|ALGO|1|1",
            "coin": "ALGO",
            "tf": "5m",
            "side": 1,
            "kz": "London",
            "setup": "A: x",
            "orderAt": 1,
            "touchAt": 1,
            "entry": 1.0,
            "stop": 0.9,
            "target": 1.15,
            "facts": [],
        }
        lab_store.import_findings(lab_dir, [row], "backtest")
        a = lab_store.findings(lab_dir)
        a.append({"id": "mine"})  # the caller's own list
        self.assertEqual(len(lab_store.findings(lab_dir)), 1)
        lab_store.import_findings(
            lab_dir, [row, dict(row, id="found|ALGO|2|1", orderAt=2)], "backtest"
        )
        self.assertEqual(
            [x["id"] for x in lab_store.findings(lab_dir)],
            ["found|ALGO|2|1", "found|ALGO|1|1"],
        )


class Fading(unittest.TestCase):
    """D179: the early warning: a setup's last 30 forward trades clearly under its backtest is flagged for the review, nothing
    more. Fewer than 30 forward trades, or a bad week, never flags."""

    def test_thirty_trades_clearly_under_the_backtest_are_flagged(self):
        bad = [1.5] * 9 + [-1] * 21  # 30 percent won against 64
        got = edge_stats.fading(bad, 0.64)
        self.assertTrue(got["fading"])
        self.assertLess(got["chance"], 0.05)

    def test_a_small_dip_or_too_few_trades_is_not_a_reason(self):
        self.assertIsNone(edge_stats.fading([-1] * 29, 0.64))
        self.assertFalse(
            edge_stats.fading([1.5] * 17 + [-1] * 13, 0.64)["fading"]
        )  # 57 percent: a dip, not a fade

    def test_only_the_last_thirty_count(self):
        old_bad = [-1] * 40
        recent = [1.5] * 19 + [-1] * 11
        self.assertFalse(edge_stats.fading(old_bad + recent, 0.64)["fading"])

    def test_the_families_carry_the_flag(self):
        setups = [{"name": "F, a", "family": "F"}]
        rows = [
            {
                "id": f"live|X|{i}",
                "source": "live",
                "setup": "F, a",
                "coin": "ALGO",
                "side": 1,
                "orderAt": i,
                "entry": 1.0 + i,
                "result": {"R": -1 if i % 10 < 7 else 1.5, "at": i + 1},
                "live": {"state": "closed"},
            }
            for i in range(30)
        ]
        fams = edge_stats.families(
            rows, setups, backtest=[{"family": "F", "n": 900, "won": 576, "R": 400.0}]
        )
        self.assertTrue(fams[0]["fade"]["fading"])
