"""The translation set and its score (docs/simulator/plan-additions.md A11, tools/test-world/translation-score.py): a
translator that answers each statement with its right condition scores every one, and a translator that does not is
judged by what its conditions find, each miss with its reason. Run with: npm run test:server"""

import json
import os
import subprocess
import sys
import tempfile
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data

HERE = os.path.dirname(os.path.abspath(__file__))
SCORE = os.path.join(HERE, "..", "tools", "test-world", "translation-score.py")
IDS = "c2,p4,s1,i1,t1,e2"  # a step part, a level, an invalidation and three CANNOT: every kind of the judge


def score(claude, mode=None):
    out = os.path.join(tempfile.mkdtemp(prefix="nexus-score-"), "report.json")
    env = {**os.environ, "NEXUS_CLAUDE_CMD": claude}
    if mode:
        env["NEXUS_MOCK_CHAT"] = mode
    p = subprocess.run(
        [sys.executable, SCORE, out, IDS],
        capture_output=True,
        text=True,
        timeout=900,
        env=env,
    )
    if p.returncode != 0:
        raise AssertionError(p.stderr[-800:])
    with open(out, encoding="utf-8") as f:
        return json.load(f)


class TranslationSet(unittest.TestCase):
    def test_every_statement_has_a_right_answer_the_reader_takes(self):
        with open(
            os.path.join(HERE, "..", "tools", "test-world", "translation-set.json"),
            encoding="utf-8",
        ) as f:
            items = json.load(f)["items"]
        self.assertEqual(len(items), 17)
        self.assertEqual(
            sum(x["expected"] is None for x in items),
            5,
            "five ask a fact the engine has not",
        )

    def test_a_perfect_translator_scores_every_statement(self):
        got = score(os.path.join(HERE, "fixtures", "perfect-translator.py"))
        self.assertEqual(
            got["score"],
            "6 of 6",
            [(r["id"], r["why"]) for r in got["items"] if not r["same"]],
        )

    def test_a_translator_that_misses_is_caught_with_its_reasons(self):
        got = score(
            os.path.join(HERE, "..", "tools", "test-world", "mock-chat.py"), "good"
        )
        misses = {r["id"]: r["why"] for r in got["items"] if not r["same"]}
        self.assertIn("c2", misses, "the mock's London only is not his three killzones")
        self.assertIn("windows", misses["c2"])
        self.assertNotIn("t1", misses, "a CANNOT where the engine has no fact is right")


class StressSet(unittest.TestCase):
    """UPDATE-1.md c16-s10: 50 variants of his statements with typos and French or Arabic words mixed in, each with its
    base's right condition. A wrong translation never runs without his read-back (test_simulator_ideas, read-back-first)."""

    def test_fifty_variants_each_with_its_bases_right_condition(self):
        tw = os.path.join(HERE, "..", "tools", "test-world")
        with open(os.path.join(tw, "translation-set.json"), encoding="utf-8") as f:
            base = {x["id"]: x for x in json.load(f)["items"]}
        with open(os.path.join(tw, "translation-stress.json"), encoding="utf-8") as f:
            items = json.load(f)["items"]
        self.assertEqual(len(items), 50)
        self.assertEqual(
            len({x["words"] for x in items}), 50, "each variant its own words"
        )
        self.assertEqual({x["kind"] for x in items}, {"typo", "french", "arabic"})
        for x in items:
            b = base[x["base"]]
            self.assertEqual(
                (x["part"], x["expected"]), (b["part"], b["expected"]), x["id"]
            )
            self.assertNotEqual(
                x["words"], b["words"], f"{x['id']} differs from his words"
            )


if __name__ == "__main__":
    unittest.main()
