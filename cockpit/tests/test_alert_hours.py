"""The trader's alert hours, one rule for the server and the page (server/notify.py held_outside_hours,
web/alert-hours.js): outside them his phone and the page's chime stay quiet. The same list of cases holds both
(tests/fixtures/alert-hours-cases.json, tests/alert-hours.test.js).
Run with: npm run test:server"""

import test_server as base  # noqa: F401 - first: the tests never touch the real cockpit/data

import json
import os
import unittest

import notify

HERE = os.path.dirname(os.path.abspath(__file__))
with open(
    os.path.join(HERE, "fixtures", "alert-hours-cases.json"), encoding="utf-8"
) as fh:
    CASES = json.load(fh)["cases"]


class AlertHoursTests(unittest.TestCase):
    def test_each_case_as_the_page_says_it(self):
        self.assertGreaterEqual(len(CASES), 10)
        for c in CASES:
            with self.subTest(c["name"]):
                self.assertEqual(
                    notify.held_outside_hours(c["at"], c["hours"]), c["held"]
                )


if __name__ == "__main__":
    unittest.main()
