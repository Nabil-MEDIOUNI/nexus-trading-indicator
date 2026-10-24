"""The research folder for the Research and Playbook pages (D143, 10.10): the markdown and small csv files under cockpit/research
and docs, read by a path inside them, never outside; one section of a long file; a question appended to one file.
Run with: npm run test:server"""

import pathlib
import os
import unittest

import test_server as base  # the shared server setup (never the real cockpit/data)

server = base.server


class ResearchApi(base.ServerCase):
    def test_list_and_file_and_section(self):
        status, got = self.api.call("GET", "/api/research/list")
        self.assertEqual(status, 200)
        paths = [f["path"] for f in got["files"]]
        self.assertIn("research/edge/summary.md", paths)
        self.assertIn("docs/trading-rules.md", paths)
        self.assertTrue(all(p.endswith((".md", ".csv")) for p in paths))
        status, got = self.api.call(
            "GET", "/api/research/file?path=research/edge/01_definitions.md"
        )
        self.assertEqual(status, 200)
        self.assertTrue(got["text"].startswith("# The edge program's definitions"))
        status, got = self.api.call(
            "GET", "/api/research/file?path=docs/cockpit.md&section=0.5"
        )
        self.assertEqual(status, 200)
        self.assertTrue(got["text"].startswith("### 0.5"))
        self.assertNotIn("### 0.6", got["text"])

    def test_nothing_outside_the_roots(self):
        for bad in (
            "research/../server/server.py",
            "server/server.py",
            "docs/../cockpit/server/server.py",
            "research/edge/summary.txt",
            "research/edge/nope.md",
        ):
            status, _ = self.api.call("GET", f"/api/research/file?path={bad}")
            self.assertIn(status, (400, 404), bad)

    def test_a_question_is_appended(self):
        qf = server.QUESTIONS_FILE
        had = os.path.exists(qf)
        before = pathlib.Path(qf).read_text(encoding="utf-8") if had else None
        try:
            status, got = self.api.call(
                "POST",
                "/api/research/question",
                {"text": "Does the London reversal hold on 15m; with the 1m turn?"},
            )
            self.assertEqual(status, 200)
            self.assertIn("Does the London reversal hold on 15m", got["text"])
            self.assertNotIn(";", got["text"].splitlines()[-1])  # D105
            self.assertEqual(
                self.api.call("POST", "/api/research/question", {"text": "short"})[0],
                400,
            )
        finally:
            if had:
                pathlib.Path(qf).write_text(before, encoding="utf-8")
            elif os.path.exists(qf):
                os.remove(qf)


if __name__ == "__main__":
    unittest.main()
