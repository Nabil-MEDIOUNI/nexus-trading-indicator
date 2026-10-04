"""The temporary review page's API: the setup sample and the trader's labels (docs/cockpit.md 0.10).
Run with: npm run test:server"""

import json
import os
import unittest

import test_server as base  # the shared server setup (never the real cockpit/data)

server = base.server


class Review(base.ServerCase):
    def setUp(self):
        super().setUp()
        os.makedirs(server.LAB_DIR, exist_ok=True)
        with open(
            os.path.join(server.LAB_DIR, "review-sample.json"), "w", encoding="utf-8"
        ) as f:
            json.dump(
                {"madeAt": "x", "setups": [{"id": "sweep|SOL|15m|1", "coin": "SOL"}]}, f
            )
        if os.path.exists(server.LABELS_FILE):
            os.remove(server.LABELS_FILE)

    def test_the_sample_and_no_labels_yet(self):
        status, body = self.api.call("GET", "/api/lab/review")
        self.assertEqual(status, 200)
        self.assertEqual(body["setups"][0]["coin"], "SOL")
        self.assertEqual(body["labels"], {})

    def test_a_label_is_kept_and_replaced(self):
        first = {
            "id": "sweep|SOL|15m|1",
            "mine": False,
            "decision": "skip",
            "reason": "the sweep is a minor swing",
            "notes": "",
        }
        self.assertEqual(self.api.call("POST", "/api/lab/label", first)[0], 200)
        second = dict(first, mine=True, decision="take", reason="")
        self.assertEqual(self.api.call("POST", "/api/lab/label", second)[0], 200)
        labels = self.api.call("GET", "/api/lab/review")[1]["labels"]
        self.assertEqual(labels["sweep|SOL|15m|1"]["decision"], "take")
        self.assertTrue(labels["sweep|SOL|15m|1"]["mine"])

    def test_bad_labels_are_refused(self):
        for bad in (
            {},
            {"id": ""},
            {"id": "a", "mine": "yes"},
            {"id": "a", "decision": "maybe"},
            {"id": "a", "reason": "x" * 3000},
        ):
            self.assertEqual(self.api.call("POST", "/api/lab/label", bad)[0], 400, bad)
        self.assertFalse(os.path.exists(server.LABELS_FILE))


if __name__ == "__main__":
    unittest.main()
