"""The data fingerprint of a build (cockpit/tools/build_fingerprint.py): it changes when one byte of an output changes, and it
leaves the search's own outputs out. Run: python -m unittest discover -s cockpit/tests -p "test_build_fingerprint.py"
"""

import test_server as base  # noqa: F401  (the shared server setup: never the real cockpit/data)

import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "tools"))
import build_fingerprint as BF  # noqa: E402


def write(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(data)


class Fingerprint(unittest.TestCase):
    def test_one_byte_changes_it_and_the_search_is_left_out(self):
        d = tempfile.mkdtemp(prefix="nexus-build-")
        write(
            os.path.join(d, "research", "concepts", "discovery", "touches-BTC.f32"),
            b"abcd",
        )
        write(os.path.join(d, "research", "edge", "v2", "BTC-5m.json"), b"{}")
        write(os.path.join(d, "research", "search", "discovery", "x.npy"), b"zz")
        files, fp = BF.fingerprint(d)
        self.assertEqual(
            sorted(files), ["concepts/discovery/touches-BTC.f32", "edge/v2/BTC-5m.json"]
        )
        write(os.path.join(d, "research", "search", "discovery", "x.npy"), b"yy")
        self.assertEqual(BF.fingerprint(d)[1], fp)
        write(
            os.path.join(d, "research", "concepts", "discovery", "touches-BTC.f32"),
            b"abce",
        )
        self.assertNotEqual(BF.fingerprint(d)[1], fp)


if __name__ == "__main__":
    unittest.main()
