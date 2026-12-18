"""The exchange's silences (cockpit/server/silences.py) on the cases of fixtures/silences-cases.json. Run: python -m unittest discover -s cockpit/tests -p "test_silences.py" """

import test_server as base  # noqa: F401  (the shared server setup: never the real cockpit/data)

import json
import os
import sqlite3
import unittest

import silences

HERE = os.path.dirname(os.path.abspath(__file__))
MIN = 60000


class Silences(unittest.TestCase):
    def test_every_shared_case(self):
        with open(
            os.path.join(HERE, "fixtures", "silences-cases.json"), encoding="utf-8"
        ) as f:
            data = json.load(f)

        def at(m):
            return data["base"] + m * MIN

        for c in data["cases"]:
            with self.subTest(c["name"]):
                times = [at(m) for m in c["times"]]
                if "eth" in c:
                    got = silences.silences_of_both(
                        times, [at(m) for m in c["eth"]], at(c["from"]), at(c["to"])
                    )
                else:
                    got = silences.silences_of(
                        times, at(c["from"]), at(c["to"]), c["minRun"]
                    )
                if "others" in c:
                    got = silences.unheard(got, [at(m) for m in c["others"]])
                self.assertEqual(got, [[at(a), at(b)] for a, b in c["expect"]])

    def test_load_reads_btc_and_eth(self):
        db = sqlite3.connect(":memory:")
        db.execute("CREATE TABLE m1 (pair TEXT, t INTEGER)")
        # BTC silent from 1 to 19 (15 or more: a silence with ETH trading at 10), then from 21 to 24 with ETH silent too, then
        # from 26 to 29 with ETH trading. ALGO is never read
        btc = [0, 20, 25, 30]
        eth = [0, 10, 20, 25, 26, 27, 28, 29, 30]
        db.executemany(
            "INSERT INTO m1 VALUES (?, ?)",
            [("BTC", m * MIN) for m in btc]
            + [("ETH", m * MIN) for m in eth]
            + [("ALGO", m * MIN) for m in range(31)],
        )
        self.assertEqual(
            silences.load(db, 0, 31 * MIN), [[MIN, 19 * MIN], [21 * MIN, 24 * MIN]]
        )
        # the one coin call keeps the 15 minute rule of BTC alone
        self.assertEqual(silences.load(db, 0, 31 * MIN, 15), [[MIN, 19 * MIN]])


if __name__ == "__main__":
    unittest.main()
