"""The disk guard of the job queue (cockpit/research/autopsy/09_concepts/run_detached.ps1), rules.md 2026-11-05 20:21
part B point 4: no job starts if it would leave less than 50 GB free, it is not started and the reason is reported.
Run: python -m unittest discover -s cockpit/tests -p "test_run_detached.py"
"""

import test_server as base  # noqa: F401  (the shared server setup: never the real cockpit/data)

import os
import shutil
import subprocess
import tempfile
import time
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.join(
    HERE, "..", "research", "autopsy", "09_concepts", "run_detached.ps1"
)


def run(jobs, name, *extra):
    return subprocess.run(
        [
            "powershell",
            "-NoProfile",
            "-File",
            SCRIPT,
            "-Name",
            name,
            "-Cmd",
            "echo hello",
            "-JobsDir",
            jobs,
            "-MinFreeGB",
            "0",
            *extra,
        ],
        capture_output=True,
        text=True,
    )


class TheDiskGuard(unittest.TestCase):
    def setUp(self):
        self.jobs = tempfile.mkdtemp(prefix="nexus-jobs-")

    def tearDown(self):
        shutil.rmtree(self.jobs, ignore_errors=True)

    def test_a_job_that_would_leave_too_little_disk_is_not_started(self):
        free = shutil.disk_usage(self.jobs).free / 2**30
        # a floor above the free space: refused, reported, nothing of the job written
        r = run(self.jobs, "guarded", "-MinDiskGB", str(int(free) + 10))
        self.assertEqual(r.returncode, 5, r.stdout + r.stderr)
        self.assertIn("the disk guard", r.stdout)
        self.assertFalse(os.path.exists(os.path.join(self.jobs, "guarded.cmd")))
        # Out-File of Windows PowerShell writes UTF-16, as every line of queue.log
        with open(os.path.join(self.jobs, "queue.log"), encoding="utf-16") as f:
            self.assertIn("paused guarded", f.read())
        # the job's own estimate counts: free space minus the estimate under the floor is refused too
        r = run(self.jobs, "big", "-MinDiskGB", "1", "-NeedDiskGB", str(int(free) + 10))
        self.assertEqual(r.returncode, 5)

    def test_a_job_with_room_starts(self):
        r = run(self.jobs, "small", "-MinDiskGB", "1")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("started small", r.stdout)
        done = os.path.join(self.jobs, "small.done")
        for _ in range(100):
            if os.path.exists(done):
                break
            time.sleep(0.1)
        with open(done, encoding="ascii") as f:
            self.assertEqual(f.read().strip(), "0")


if __name__ == "__main__":
    unittest.main()
