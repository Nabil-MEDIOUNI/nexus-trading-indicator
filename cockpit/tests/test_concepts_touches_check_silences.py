"""The second reading's silences (02_common/touches_check.py silences_between, written from the rule's words, never from the
builders' code) on the shared cases of fixtures/silences-cases.json that hold both coins, the cases engine/silences.js and
server/silences.py are held to. Run: python -m unittest discover -s cockpit/tests -p "test_concepts_touches_check_silences.py"
"""

import test_server as base  # noqa: F401  (the shared server setup: never the real cockpit/data)

import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(
    0, os.path.join(HERE, "..", "research", "autopsy", "09_concepts", "02_common")
)
import touches_check as TC  # noqa: E402

MIN = 60000


class SecondReadingSilences(unittest.TestCase):
    def test_every_shared_case_of_both_coins(self):
        with open(
            os.path.join(HERE, "fixtures", "silences-cases.json"), encoding="utf-8"
        ) as f:
            data = json.load(f)

        def at(m):
            return data["base"] + m * MIN

        cases = [c for c in data["cases"] if "eth" in c]
        self.assertGreaterEqual(len(cases), 5)
        for c in cases:
            with self.subTest(c["name"]):
                got = TC.silences_between(
                    [at(m) for m in c["times"]],
                    [at(m) for m in c["eth"]],
                    at(c["from"]),
                    at(c["to"]),
                )
                self.assertEqual(got, [[at(a), at(b)] for a, b in c["expect"]])


if __name__ == "__main__":
    unittest.main()
