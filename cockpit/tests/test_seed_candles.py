"""The browser tests' real days (e2e/seed-candles.py): on a computer with no Kraken history (CI) they come from the fixture
tests/fixtures/algo-2024-01.json.gz, and the fixture gives the very candles the history gives."""

import os
import sqlite3
import subprocess
import sys
import tempfile
import unittest

import test_server as base  # noqa: F401 - imported first so no test ever touches the real cockpit/data

HERE = os.path.dirname(os.path.abspath(__file__))
SEED = os.path.join(HERE, "..", "e2e", "seed-candles.py")
sys.path.insert(0, os.path.join(HERE, "..", "server"))
import data_home  # noqa: E402

DAYS = [
    "2024-01-08",
    "2024-01-09",
    "2024-01-10",
    "2024-01-11",
    "2024-01-12",
    "2024-01-15",
]
# this computer's own history, as the server finds it (test_server points NEXUS_KRAKEN_DB at a temporary folder)
_moved = os.environ.pop("NEXUS_KRAKEN_DB", None)
REAL = data_home.history_db()
if _moved is not None:
    os.environ["NEXUS_KRAKEN_DB"] = _moved


def seed(folder, date, history):
    env = dict(os.environ, NEXUS_KRAKEN_DB=history)
    return subprocess.run(
        [sys.executable, SEED, folder, "ALGO", date],
        env=env,
        capture_output=True,
        text=True,
    )


def candles(folder):
    db = sqlite3.connect(os.path.join(folder, "candles.sqlite"))
    try:
        out = {}
        for (name,) in db.execute(
            "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
        ):
            out[name] = sorted(
                db.execute(f'SELECT * FROM "{name}"').fetchall(), key=repr
            )
        return out
    finally:
        db.close()


class TheFixture(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.none = os.path.join(self.tmp.name, "no-history", "kraken-history.sqlite")

    def folder(self, name):
        p = os.path.join(self.tmp.name, name)
        os.makedirs(p)
        return p

    def test_with_no_history_every_day_of_the_tests_comes_from_the_fixture(self):
        for d in DAYS:
            f = self.folder(d)
            r = seed(f, d, self.none)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            for tf in ("1m", "5m", "15m", "1h", "4h", "1d"):
                self.assertRegex(r.stdout, rf"(?m)^{tf} [1-9]\d* \(fixture\)$")

    def test_a_day_the_fixture_does_not_hold_says_so(self):
        r = seed(self.folder("march"), "2024-03-01", self.none)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn(
            "the fixture holds ALGO from 2024-01-08 to 2024-01-15 only", r.stderr
        )

    @unittest.skipUnless(os.path.exists(REAL), "needs this computer's Kraken history")
    def test_the_fixture_gives_the_candles_the_history_gives(self):
        for d in DAYS:
            a, b = self.folder(d + "-real"), self.folder(d + "-fixture")
            ra, rb = seed(a, d, REAL), seed(b, d, self.none)
            self.assertEqual(
                (ra.returncode, rb.returncode), (0, 0), ra.stderr + rb.stderr
            )
            self.assertEqual(candles(a), candles(b), d)


if __name__ == "__main__":
    unittest.main()
