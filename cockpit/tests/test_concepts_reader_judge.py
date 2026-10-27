"""The judge of the chart reader (research/autopsy/09_concepts, items s3.2 and s3.3), on hand made answers.
research/autopsy/09_concepts/03_reader/judge.py is held to: Cohen's kappa on a known table, a cannot tell counted as
unreadable and as a disagreement, the machine map and the first matching rule, a moment with no machine answer left out,
the step kappa pooled over question tagged answers beside its lowest question, and the repeats compared answer by answer.
Round 2: a too close answer left out of kappa and counted apart, over 15 percent of a question fails its step, and the
second reading list holds no answer.
Run with:  python -m unittest discover -s cockpit/tests -p "test_concepts_reader_judge.py"
Imports test_server first like every server test, so nothing here ever touches cockpit/data."""

import test_server  # noqa: F401  the convention of this folder, it points the server at a temporary journal

import importlib.util
import os
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
PATH = os.path.join(
    HERE, "..", "research", "autopsy", "09_concepts", "03_reader", "judge.py"
)
spec = importlib.util.spec_from_file_location("reader_judge", PATH)
J = importlib.util.module_from_spec(spec)
spec.loader.exec_module(J)

Q_MAP = {
    "id": "qa",
    "step": "Bias",
    "factor": "a",
    "answers": {"up": "", "down": "", "mixed": ""},
    "machine": {"col": "sw", "map": {"1": "up", "-1": "down", "0": "mixed"}},
}
Q_RULES = {
    "id": "qb",
    "step": "Bias",
    "factor": "b",
    "answers": {"at the level": "", "beyond": "", "back": "", "both": "", "none": ""},
    "machine": {
        "cols": ["c", "r"],
        "rules": [
            {"when": {"c": 1}, "answer": "at the level"},
            {"when": {"c": 2, "r": 2}, "answer": "both"},
            {"when": {"c": 2}, "answer": "beyond"},
            {"when": {"r": 2}, "answer": "back"},
            {"when": {"c": 0, "r": 0}, "answer": "none"},
        ],
    },
}


class Kappa(unittest.TestCase):
    def test_known_table(self):
        # 4 yes yes, 3 no no, 1 yes no, 2 no yes: agreement 0.7, chance 0.5, kappa 0.4
        pairs = [("y", "y")] * 4 + [("n", "n")] * 3 + [("y", "n")] + [("n", "y")] * 2
        self.assertAlmostEqual(J.kappa(pairs), 0.4)

    def test_perfect_and_empty(self):
        self.assertEqual(J.kappa([("a", "a"), ("b", "b")]), 1.0)
        self.assertEqual(J.kappa([("a", "a"), ("a", "a")]), 1.0)
        self.assertIsNone(J.kappa([]))


class Answers(unittest.TestCase):
    def test_cannot_tell_is_unreadable(self):
        self.assertEqual(J.norm("cannot tell"), "unreadable")
        self.assertEqual(J.norm("unreadable"), "unreadable")
        self.assertEqual(J.norm("up"), "up")

    def test_machine_map_and_rules(self):
        self.assertEqual(J.machine_answer(Q_MAP, {"sw": -1}), "down")
        self.assertEqual(J.machine_answer(Q_MAP, {"sw": 0.0}), "mixed")
        self.assertIsNone(J.machine_answer(Q_MAP, {"sw": None}))
        self.assertEqual(J.machine_answer(Q_RULES, {"c": 1, "r": 2}), "at the level")
        self.assertEqual(J.machine_answer(Q_RULES, {"c": 2, "r": 2}), "both")
        self.assertEqual(J.machine_answer(Q_RULES, {"c": 2, "r": 0}), "beyond")
        self.assertEqual(J.machine_answer(Q_RULES, {"c": 0, "r": 2}), "back")
        self.assertEqual(J.machine_answer(Q_RULES, {"c": 0, "r": 0}), "none")
        # a reversal gap at the level matches no rule: the pair is left out
        self.assertIsNone(J.machine_answer(Q_RULES, {"c": 0, "r": 1}))


def setup():
    questions = {
        "steps": [
            {"step": "Bias", "questions": ["qa", "qb"]},
            {"step": "Trigger", "questions": [], "why": "no column"},
        ],
        "questions": [Q_MAP, Q_RULES],
    }
    rows = {
        "m1": {"sw": 1, "c": 1, "r": 0},
        "m2": {"sw": -1, "c": 0, "r": 0},
        "m3": {"sw": 1, "c": 0, "r": 1},
        "m4": {"sw": -1, "c": 2, "r": 0},
    }
    key = {
        rid: {
            "repeat": False,
            "repeatOf": None,
            "machine": m,
            "coin": "X",
            "berlin": "",
        }
        for rid, m in rows.items()
    }
    key["m5"] = {**key["m1"], "repeat": True, "repeatOf": "m1"}
    answers = {
        "m1": {"qa": "up", "qb": "at the level"},
        "m2": {"qa": "down", "qb": "none"},
        "m3": {"qa": "unreadable", "qb": "back"},
        "m4": {"qa": "down", "qb": "back"},
        "m5": {"qa": "up", "qb": "none"},
    }
    answers = {r: {"answers": a, "note": ""} for r, a in answers.items()}
    return questions, key, answers


class Judge(unittest.TestCase):
    def test_counts_kappa_and_repeats(self):
        res = J.judge(*setup())
        qa, qb = res["questions"]["qa"], res["questions"]["qb"]
        self.assertEqual((qa["n"], qa["agree"], qa["unreadable"]), (4, 3, 1))
        self.assertEqual(
            qa["disagreements"], [{"id": "m3", "reader": "unreadable", "machine": "up"}]
        )
        # m3 has no machine answer for qb, so it is left out, and the repeat m5 never counts
        self.assertEqual((qb["n"], qb["agree"], qb["leftOut"]), (3, 2, ["m3"]))
        bias = next(s for s in res["steps"] if s["step"] == "Bias")
        self.assertEqual(bias["n"], 7)
        self.assertEqual(bias["kappaLowest"], min(qa["kappa"], qb["kappa"]))
        pooled = [
            ("qa:" + r, "qa:" + m)
            for r, m in [
                ("up", "up"),
                ("down", "down"),
                ("unreadable", "up"),
                ("down", "down"),
            ]
        ]
        pooled += [
            ("qb:" + r, "qb:" + m)
            for r, m in [
                ("at the level", "at the level"),
                ("none", "none"),
                ("back", "beyond"),
            ]
        ]
        self.assertAlmostEqual(bias["kappaPooled"], round(J.kappa(pooled), 4))
        trig = next(s for s in res["steps"] if s["step"] == "Trigger")
        self.assertEqual(trig["questions"], [])
        self.assertEqual(res["repeat"]["same"], 1)
        self.assertEqual(res["repeat"]["total"], 2)
        self.assertEqual(
            res["repeat"]["moments"][0]["differ"],
            [{"q": "qb", "first": "at the level", "again": "none"}],
        )

    def test_rows_override_the_key(self):
        q, key, ans = setup()
        rows = {"m4": {"sw": -1, "c": 0, "r": 2}}
        res = J.judge(q, key, ans, rows)
        self.assertEqual(res["questions"]["qb"]["agree"], 3)


class Rebuilt(unittest.TestCase):
    def test_a_repeat_finds_the_same_row_as_its_first(self):
        import json
        import tempfile
        from pathlib import Path

        import numpy as np

        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            cols = ["tTouch", "sw"]
            (d / "reading-X.json").write_text(
                json.dumps({"n": 2, "cols": cols}), "utf8"
            )
            np.array([[1, 1], [2, -1]], dtype="<f4").tofile(d / "reading-X.f32")
            lines = [
                {"kind": "window", "tTouch": 0},
                {"kind": "touch", "tTouch": 100, "level": "A|1"},
                {"kind": "touch", "tTouch": 200, "level": "B|1"},
            ]
            (d / "events-X.jsonl").write_text(
                "\n".join(json.dumps(x, separators=(",", ":")) for x in lines), "utf8"
            )
            key = {
                "r1": {"coin": "X", "at": 200, "levelId": "B|1"},
                "r2": {"coin": "X", "at": 200, "levelId": "B|1"},
                "r3": {"coin": "X", "at": 100, "levelId": "A|1"},
            }
            rows = J.rebuilt_rows(key, d)
        self.assertEqual(sorted(rows), ["r1", "r2", "r3"])
        self.assertEqual(rows["r1"]["sw"], -1.0)
        self.assertEqual(rows["r2"]["sw"], -1.0)
        self.assertEqual(rows["r3"]["sw"], 1.0)


def setup_too_close(n_too_close):
    """Ten first moments on one question, n of them answered too close, the rest agreeing."""
    questions = {
        "steps": [{"step": "Bias", "questions": ["qa"]}],
        "questions": [Q_MAP],
    }
    key, answers = {}, {}
    for i in range(10):
        rid = f"m{i:02d}"
        sw = 1 if i % 2 else -1
        key[rid] = {
            "repeat": False,
            "repeatOf": None,
            "machine": {"sw": sw},
            "coin": "X",
            "berlin": "",
        }
        a = "too close" if i < n_too_close else ("up" if sw == 1 else "down")
        answers[rid] = {"answers": {"qa": a}, "note": ""}
    return questions, key, answers


class TooClose(unittest.TestCase):
    """Round 2 (rules.md 2026-10-27 04:25 point 4): too close is left out of kappa, counted
    apart, and a share over 15 percent fails the step whatever its kappa."""

    def test_left_out_and_counted(self):
        res = J.judge(*setup_too_close(1))
        qa = res["questions"]["qa"]
        self.assertEqual((qa["n"], qa["agree"], qa["tooClose"]), (9, 9, 1))
        self.assertEqual(qa["kappa"], 1.0)
        self.assertEqual(qa["disagreements"], [])
        self.assertAlmostEqual(qa["tooCloseShare"], 0.1)
        self.assertFalse(qa["tooCloseFails"])
        self.assertTrue(res["steps"][0]["pass"])

    def test_over_fifteen_percent_fails_the_step(self):
        res = J.judge(*setup_too_close(2))
        qa, step = res["questions"]["qa"], res["steps"][0]
        self.assertEqual(qa["kappa"], 1.0)
        self.assertTrue(qa["tooCloseFails"])
        self.assertEqual(step["tooCloseFails"], ["qa"])
        self.assertTrue(step["passLowest"])
        self.assertFalse(step["pass"])

    def test_a_repeat_too_close_against_a_state_differs(self):
        q, key, ans = setup_too_close(1)
        key["r1"] = {**key["m00"], "repeat": True, "repeatOf": "m00"}
        ans["r1"] = {"answers": {"qa": "down"}, "note": ""}
        res = J.judge(q, key, ans)
        self.assertEqual(res["repeat"]["same"], 0)
        self.assertEqual(res["repeat"]["total"], 1)

    def test_second_list_holds_no_answer(self):
        q, key, ans = setup()
        q["questions"][0]["chart"] = ["1h"]
        res = J.judge(q, key, ans)
        pairs = J.second_list(q, res)
        self.assertEqual(
            [(p["id"], p["question"]) for p in pairs], [("m3", "qa"), ("m4", "qb")]
        )
        self.assertEqual(pairs[0]["pictures"], ["m3-1h.png"])
        for p in pairs:
            self.assertFalse({"reader", "machine"} & set(p))


if __name__ == "__main__":
    unittest.main()
