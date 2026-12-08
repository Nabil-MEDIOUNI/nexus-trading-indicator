"""Windows has no time zone database of its own: the package tzdata brings one (requirements.txt). Without it the server
ends at once with one line that names the command, never a wall of code."""

import os
import subprocess
import sys
import tempfile
import unittest

import test_server  # noqa: F401  (first: the temporary data folder)

SERVER = os.path.join(
    os.path.dirname(os.path.abspath(__file__)), "..", "server", "server.py"
)


class TimeZoneMissing(unittest.TestCase):
    def test_without_the_time_zone_data_the_server_says_the_one_command(self):
        with tempfile.TemporaryDirectory() as tmp:
            # a tzdata that cannot load, and no system time zone folder: as on a fresh Windows
            os.makedirs(os.path.join(tmp, "tzdata"))
            with open(os.path.join(tmp, "tzdata", "__init__.py"), "w") as f:
                f.write("raise ImportError('no tzdata here')\n")
            empty = os.path.join(tmp, "zones")
            os.makedirs(empty)
            env = {
                **os.environ,
                "PYTHONPATH": tmp,
                "PYTHONTZPATH": empty,
                "NEXUS_WARM": "0",
                "NEXUS_TRAY": "0",
                "NEXUS_SUPERVISE": "0",
                "NEXUS_KEEP_AWAKE": "0",
                "NEXUS_JOURNAL_DIR": os.path.join(tmp, "data"),
                "NEXUS_LOG_DIR": os.path.join(tmp, "logs"),
            }
            p = subprocess.run(
                [sys.executable, SERVER, "0"],
                env=env,
                capture_output=True,
                text=True,
                timeout=60,
            )
        self.assertNotEqual(p.returncode, 0)
        self.assertNotIn("Traceback", p.stderr)
        self.assertIn("python -m pip install -r requirements.txt", p.stderr)
        self.assertLessEqual(len(p.stderr.strip().splitlines()), 1, p.stderr)


if __name__ == "__main__":
    unittest.main()
