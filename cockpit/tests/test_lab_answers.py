"""The lab's answers (server/lab_answers.py): a quick page of the lab saves the trader's yes or no with his why, one file a
sheet in the lab's folder, never in cockpit/data. A later answer replaces the one before and keeps it. Run with:
npm run test:server"""

import test_server as base  # first: the tests never touch the real cockpit/data

import json
import os
import shutil
import tempfile

import lab_answers


class LabAnswers(base.ServerCase):
    def setUp(self):
        super().setUp()
        self.was, self.was_sheets = lab_answers.ROOT, lab_answers.SHEETS
        self.dir = tempfile.mkdtemp(prefix="lab-answers-")
        lab_answers.ROOT = os.path.join(self.dir, "answers")
        lab_answers.SHEETS = os.path.join(self.dir, "sheets")

    def tearDown(self):
        lab_answers.ROOT, lab_answers.SHEETS = self.was, self.was_sheets
        shutil.rmtree(self.dir, True)

    def test_an_answer_is_saved_in_its_sheet_and_read_back(self):
        status, body = self.api.call(
            "POST",
            "/api/lab/answers",
            {
                "sheet": "3.1-examples",
                "id": "london-1",
                "answer": "yes",
                "why": "London took the low at 08:48",
            },
        )
        self.assertEqual(status, 200)
        self.assertEqual(body["answers"]["london-1"]["answer"], "yes")
        status, body = self.api.call("GET", "/api/lab/answers?sheet=3.1-examples")
        self.assertEqual(status, 200)
        self.assertEqual(
            body["answers"]["london-1"]["why"], "London took the low at 08:48"
        )
        with open(
            os.path.join(lab_answers.ROOT, "3.1-examples.json"), encoding="utf-8"
        ) as fh:
            self.assertIn("london-1", json.load(fh)["answers"])

    def test_a_later_answer_replaces_the_one_before_and_keeps_it(self):
        self.api.call(
            "POST",
            "/api/lab/answers",
            {"sheet": "s", "id": "a", "answer": "yes", "why": "first"},
        )
        status, body = self.api.call(
            "POST",
            "/api/lab/answers",
            {"sheet": "s", "id": "a", "answer": "no", "why": "second look"},
        )
        a = body["answers"]["a"]
        self.assertEqual((a["answer"], a["why"]), ("no", "second look"))
        self.assertEqual([x["why"] for x in a["earlier"]], ["first"])

    def test_a_sheet_never_answered_is_empty(self):
        status, body = self.api.call("GET", "/api/lab/answers?sheet=nothing-yet")
        self.assertEqual((status, body["answers"]), (200, {}))

    def test_bad_answers_are_refused(self):
        for bad in (
            {"sheet": "../settings", "id": "a", "answer": "yes"},
            {"sheet": "s", "id": "", "answer": "yes"},
            {"sheet": "s", "id": "a", "answer": "maybe"},
            {"sheet": "s", "id": "a", "answer": "yes", "why": "x" * 2001},
        ):
            status, body = self.api.call("POST", "/api/lab/answers", bad)
            self.assertEqual(status, 400, bad)
        self.assertFalse(os.path.exists(lab_answers.ROOT))

    def test_a_sheet_of_the_lab_is_served_as_it_was_saved(self):
        os.makedirs(lab_answers.SHEETS)
        with open(os.path.join(lab_answers.SHEETS, "3.1-examples.json"), "w") as fh:
            json.dump({"examples": [{"id": "london-1", "coin": "SOL"}]}, fh)
        status, body = self.api.call("GET", "/api/lab/sheet?name=3.1-examples")
        self.assertEqual((status, body["examples"][0]["coin"]), (200, "SOL"))
        self.assertEqual(self.api.call("GET", "/api/lab/sheet?name=none")[0], 404)
        self.assertEqual(self.api.call("GET", "/api/lab/sheet?name=../x")[0], 400)

    def test_a_server_with_its_own_data_folder_keeps_the_lab_inside_it(self):
        self.assertEqual(
            self.was, os.path.join(os.environ["NEXUS_JOURNAL_DIR"], "lab", "answers")
        )


if __name__ == "__main__":
    import unittest

    unittest.main()


class LabBatchAnswers(LabAnswers):
    """A blind batch (LAB.md Step 5): a trade or no trade, with the moment he answered and how far he had played."""

    def test_a_trade_is_saved_with_its_moments(self):
        status, body = self.api.call(
            "POST",
            "/api/lab/answers",
            {
                "sheet": "5.1-batch1-london",
                "id": "london-b1-1",
                "answer": "trade",
                "why": "London took the low, 5m CHoCH up, stop under the sweep",
                "trade": {
                    "side": "long",
                    "entry": 100.0,
                    "stop": 98.5,
                    "target": 103.0,
                    "time": 1700000000000,
                },
                "moment": 1700000000000,
                "seen": 1700000300000,
            },
        )
        self.assertEqual(status, 200)
        a = body["answers"]["london-b1-1"]
        self.assertEqual(
            a["trade"],
            {
                "side": "long",
                "entry": 100.0,
                "stop": 98.5,
                "target": 103.0,
                "time": 1700000000000,
            },
        )
        self.assertEqual((a["moment"], a["seen"]), (1700000000000, 1700000300000))

    def test_no_trade_needs_no_trade(self):
        status, body = self.api.call(
            "POST",
            "/api/lab/answers",
            {
                "sheet": "b",
                "id": "a",
                "answer": "no trade",
                "why": "no confirmation",
                "moment": 1,
            },
        )
        self.assertEqual(status, 200)
        self.assertNotIn("trade", body["answers"]["a"])

    def test_a_bad_trade_is_refused(self):
        good = {"side": "short", "entry": 100, "stop": 101, "target": 97, "time": 1}
        for bad in (
            None,
            dict(good, side="up"),
            dict(good, stop=99),
            dict(good, target=0),
            dict(good, time="today"),
        ):
            status, body = self.api.call(
                "POST",
                "/api/lab/answers",
                {"sheet": "b", "id": "a", "answer": "trade", "trade": bad},
            )
            self.assertEqual(status, 400, bad)
        status, body = self.api.call(
            "POST",
            "/api/lab/answers",
            {
                "sheet": "b",
                "id": "a",
                "answer": "trade",
                "trade": good,
                "moment": "now",
            },
        )
        self.assertEqual(status, 400)
        self.assertFalse(os.path.exists(lab_answers.ROOT))

    def test_the_days_drawings_are_kept_with_the_answer(self):
        d = [{"tool": "horzray", "points": [{"t": 1, "p": 2.5}]}]
        status, body = self.api.call(
            "POST",
            "/api/lab/answers",
            {"sheet": "b", "id": "a", "answer": "no trade", "why": "x", "drawings": d},
        )
        self.assertEqual(status, 200)
        self.assertEqual(body["answers"]["a"]["drawings"], d)
        status, body = self.api.call(
            "POST",
            "/api/lab/answers",
            {"sheet": "b", "id": "a", "answer": "no trade", "drawings": [{}] * 301},
        )
        self.assertEqual(status, 400)
