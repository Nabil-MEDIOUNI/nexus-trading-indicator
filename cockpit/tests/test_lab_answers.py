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
