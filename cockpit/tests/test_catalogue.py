"""The catalogue (cockpit/tools/catalogue.py): the counts follow from the enumerations, the ids are unique, every row has
words, the written file parses and the liquidity turn comes first. Nothing is written into docs/.
Run: python -m unittest discover -s cockpit/tests -p "test_catalogue.py"
"""

import test_server as base  # noqa: F401  (the shared server setup: never the real cockpit/data)

import json
import math
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "tools"))
import catalogue  # noqa: E402

DOC = catalogue.build(written="2026-10-31")
# the commit whose docs/catalogue.json holds the rows of build 2, before the trader's additions of 2026-11-01
BUILD2_COMMIT = "ae101bb"


def build2_catalogue():
    try:
        out = subprocess.run(
            ["git", "show", f"{BUILD2_COMMIT}:docs/catalogue.json"],
            cwd=os.path.join(HERE, "..", ".."),
            capture_output=True,
            check=True,
        ).stdout
    except (OSError, subprocess.CalledProcessError):
        return None
    return json.loads(out.decode("utf-8"))


def rows_of(kind):
    return [r for r in DOC["rows"] if r["kind"] == kind]


def size(rows, factors):
    # counted again here, from the file's own lists, not with the script's counter
    n = 0
    for r in rows:
        n += math.prod(
            len(f["values"][r[f["values_by"]]] if "values_by" in f else f["values"])
            for f in factors
        )
    return n


def product(kind):
    return next(p for p in DOC["products"] if p["kind"] == kind)


class Catalogue(unittest.TestCase):
    def test_the_liquidity_turn_comes_first(self):
        self.assertEqual(DOC["order"][0], "liquidity_turn")
        self.assertEqual(list(DOC["counts"])[0], "liquidity_turn")
        self.assertEqual(DOC["rows"][0]["kind"], "liquidity_turn")
        self.assertEqual(DOC["order"], catalogue.KINDS)

    def test_listed_counts_are_the_rows(self):
        for kind in ("named", "level_base", "htf_chain"):
            self.assertEqual(DOC["counts"][kind], len(rows_of(kind)), kind)
        self.assertEqual(len(rows_of("htf_chain")), 3 * 2 * 3 * 10)
        self.assertEqual(len(rows_of("top_down")), (6 + 3) * 2 * 11)
        self.assertEqual(len(rows_of("level_base")), 372 * 3 * 2 + 42 * 2)

    def test_product_counts_are_the_enumerations(self):
        for kind, base_kind in (
            ("liquidity_turn", "liquidity_turn"),
            ("level_geometry", "level_base"),
            ("top_down", "top_down"),
        ):
            p = product(kind)
            n = size(rows_of(base_kind), p["factors"])
            self.assertEqual(p["count"], n, kind)
            self.assertEqual(DOC["counts"][kind], n, kind)
        self.assertEqual(DOC["counts"]["top_down"], (6 + 3) * 2 * 11 * 5 * 4 * 10)

    def test_one_factor_is_cells_times_states(self):
        states = DOC["codes"]["factor_states"]
        non_bias = [c for c, s in states.items() if s["step"] != "Bias"]
        lt = product("liquidity_turn")["factors"]
        bare = [f if f["name"] != "bias" else {"values": ["bias:none"]} for f in lt]
        cells = {
            "liquidity_turn": size(rows_of("liquidity_turn"), bare),
            "named": DOC["counts"]["named"],
            "level_geometry": DOC["counts"]["level_geometry"],
            "top_down": DOC["counts"]["top_down"],
            "htf_chain": DOC["counts"]["htf_chain"],
        }
        want = 0
        for part in product("one_factor")["parts"]:
            n_states = len(non_bias) if part["of"] == "liquidity_turn" else len(states)
            self.assertEqual(part["cells"], cells[part["of"]], part["of"])
            self.assertEqual(part["n_states"], n_states, part["of"])
            want += cells[part["of"]] * n_states
        self.assertEqual(DOC["counts"]["one_factor"], want)
        self.assertIsNone(DOC["counts"]["deeper"])
        self.assertTrue(DOC["kinds"]["deeper"]["rule"])

    def test_expanded_ids_are_unique_and_counted(self):
        for kind, base_kind in (
            ("level_geometry", "level_base"),
            ("top_down", "top_down"),
        ):
            ids = list(catalogue.expand(rows_of(base_kind), product(kind)["factors"]))
            self.assertEqual(len(ids), DOC["counts"][kind], kind)
            self.assertEqual(len(set(ids)), len(ids), kind)
        lt = rows_of("liquidity_turn")[:3]
        ids = list(catalogue.expand(lt, product("liquidity_turn")["factors"]))
        self.assertEqual(len(ids), size(lt, product("liquidity_turn")["factors"]))
        self.assertIn("LT|London|AsiaH|before|15m|short|E1|T1|W1|bias:none|P1|G1", ids)

    def test_ids_unique_and_every_row_has_words(self):
        ids = [r["id"] for r in DOC["rows"]]
        self.assertEqual(len(set(ids)), len(ids))
        for r in DOC["rows"]:
            self.assertTrue(r.get("words"), r["id"])
            self.assertIn(r["kind"], catalogue.KINDS)

    def test_no_dash_or_semicolon_in_any_text(self):
        text = json.dumps(DOC, ensure_ascii=False)
        for bad in ("—", "–", ";"):
            self.assertNotIn(bad, text)

    def test_the_written_file_parses_with_its_fingerprint(self):
        tmp = tempfile.mkdtemp(prefix="nexus-catalogue-test-")
        try:
            path = os.path.join(tmp, "catalogue.json")
            catalogue.write(DOC, path)
            with open(path, encoding="utf-8") as f:
                back = json.load(f)
            self.assertEqual(back["counts"], DOC["counts"])
            self.assertEqual(back["fingerprint"], catalogue.fingerprint(back))
            self.assertEqual(back["written"], "2026-10-31")
            self.assertLess(os.path.getsize(path), 20 * 1024 * 1024)
        finally:
            shutil.rmtree(tmp, True)

    def test_the_build_is_the_same_twice(self):
        self.assertEqual(
            catalogue.build(written="2026-10-31")["fingerprint"], DOC["fingerprint"]
        )


class TheTradersAdditions(unittest.TestCase):
    """FULL_RUN_PROMPT.md section 5, the trader's additions of 2026-11-01, rules.md 2026-11-01 15:40."""

    def test_the_rows_of_build_2_are_unchanged(self):
        old = build2_catalogue()
        if old is None:
            self.skipTest("git or the commit of build 2 is not there")
        n = len(old["rows"])
        self.assertEqual(n, 6562)
        # the same rows, the same ids, the same order, the same words, and every new row after them
        self.assertEqual(DOC["rows"][:n], old["rows"])
        for r in DOC["rows"][n:]:
            self.assertEqual(r["added"], "2026-11-01", r["id"])
        for kind in ("named", "level_base", "level_geometry", "htf_chain"):
            self.assertEqual(DOC["counts"][kind], old["counts"][kind], kind)
        for name, values in old["codes"].items():
            if isinstance(values, dict):
                for code, words in values.items():
                    self.assertEqual(DOC["codes"][name][code], words, f"{name} {code}")
            else:
                self.assertEqual(DOC["codes"][name], values, name)
        for p in old["products"]:
            self.assertEqual(
                product(p["kind"]).get("factors"), p.get("factors"), p["kind"]
            )
        self.assertEqual(old["order"], DOC["order"][: len(old["order"])])

    def test_the_new_trigger_rows(self):
        by_part = {}
        for r in rows_of("liquidity_turn"):
            by_part.setdefault(r["part"], []).append(r)
        self.assertEqual(len(by_part["LT"]), 248)
        for base_part, added in (("LT", "LTX"), ("LTA", "LTAX")):
            # the same window, level, take and side on a 1m and a 4H CHoCH for each 15m and 5m row
            self.assertEqual(len(by_part[added]), len(by_part[base_part]))
            self.assertEqual({r["choch"] for r in by_part[added]}, {"1m", "4h"})
            want = {
                (r["window"], r["level"], r["take"], r["side"])
                for r in by_part[base_part]
            }
            got = {
                (r["window"], r["level"], r["take"], r["side"]) for r in by_part[added]
            }
            self.assertEqual(got, want)
        self.assertEqual(len(by_part["LTH"]), 40)
        self.assertEqual(len(by_part["LTHX"]), 80)
        self.assertEqual({r["choch"] for r in by_part["LTHX"]}, {"1m", "4h"})
        for part in ("LTX", "LTAX", "LTHX"):
            for r in by_part[part]:
                self.assertEqual(r["base_part"], part[:-1], r["id"])
                self.assertTrue(r["id"].startswith(part + "|"), r["id"])
        td_new = [r for r in rows_of("top_down") if r.get("added")]
        self.assertEqual(
            {r["trigger"] for r in td_new}, {"CHoCH1m", "BOS1m", "CHoCH4h"}
        )
        self.assertEqual(len(td_new), 3 * 2 * 11)
        self.assertEqual(DOC["counts"]["liquidity_turn"], 450736000)
        self.assertEqual(DOC["kinds"]["liquidity_turn"]["listed_rows"], 7880)
        self.assertEqual(DOC["counts"]["top_down"], 39600)
        self.assertEqual(DOC["counts"]["one_factor"], 976398946)

    def test_the_ideas_are_counted_like_one_factor(self):
        self.assertEqual(DOC["order"][-1], "trader_ideas")
        ideas = DOC["codes"]["ideas"]
        states = DOC["codes"]["idea_states"]
        n_states = {f["code"]: 0 for f in ideas}
        for code, st in states.items():
            self.assertEqual(code.split(".")[0], st["factor"])
            n_states[st["factor"]] += 1
        for f in ideas:
            self.assertTrue(2 <= n_states[f["code"]] <= 7, f["code"])
        one = {p["of"]: p["cells"] for p in product("one_factor")["parts"]}
        want = 0
        for part in product("trader_ideas")["parts"]:
            on = [f["code"] for f in ideas if part["of"] in f["applies"]]
            self.assertEqual(part["factors"], on, part["of"])
            self.assertEqual(part["cells"], one[part["of"]], part["of"])
            self.assertEqual(part["n_states"], sum(n_states[c] for c in on), part["of"])
            want += part["cells"] * part["n_states"]
        self.assertEqual(DOC["counts"]["trader_ideas"], want)
        self.assertEqual(DOC["counts"]["trader_ideas"], 708284234)
        self.assertEqual(DOC["kinds"]["trader_ideas"]["states"], len(states))

    def test_every_idea_and_its_states_in_words(self):
        ideas = {f["code"]: f for f in DOC["codes"]["ideas"]}
        self.assertEqual(
            sorted({f["idea"] for f in ideas.values()}),
            sorted(
                [
                    "SMT divergence",
                    "the market wide take",
                    "BTC's state for the other coins",
                    "opening prices",
                    "the take itself",
                    "the turn's strength",
                    "room to run",
                    "the volatility regime",
                    "the week and the day",
                    "round numbers",
                    "the perpetual's premium",
                ]
            ),
        )
        for f in ideas.values():
            for key in ("reads", "known", "note"):
                self.assertTrue(f[key], f"{f['code']} {key}")
            self.assertIn("The trader's approval of 2026-11-01 covers it", f["note"])
            self.assertIn("not judged", f["note"])
            self.assertTrue(f["applies"])
        for code in ("I01", "I03a", "I03b", "I11"):
            self.assertIn(f"{code}.unknown", DOC["codes"]["idea_states"], code)
        self.assertIn("learning years only", ideas["I11"]["note"])
        words = {
            "I01.ref_not": "the reference coin has not taken its matching level by the signal candle close, a divergence",
            "I02.few": "1 to 3 other coins took their same level within 15 minutes",
            "I07.u0.5": "the next untaken level the trade's way sits under 0.5R from the entry",
            "I09c.sun": "on a Sunday",
            "I11.unknown": "the perpetual has no candle for the coin at that minute",
        }
        for code, w in words.items():
            self.assertEqual(DOC["codes"]["idea_states"][code]["words"], w)
        for code, st in DOC["codes"]["idea_states"].items():
            self.assertTrue(st["words"], code)
            for bad in ("—", "–", ";"):
                self.assertNotIn(bad, st["words"], code)

    def test_the_card_holds_the_day_trading_rule(self):
        card = DOC["card"]
        rule = card["day_trading"]
        self.assertEqual((rule["share"], rule["hours"]), (95, 36))
        self.assertEqual(rule["neighbours"], [90, 95, 98])
        self.assertIn("never a time exit", rule["no_time_exit"])
        for part in ("median", "24 hours", "36 hours", "longest"):
            self.assertIn(part, card["time_to_exit"])


if __name__ == "__main__":
    unittest.main()
