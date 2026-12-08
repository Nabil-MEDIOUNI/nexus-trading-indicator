"""Block K: the task that starts the background server runs at priority 4, normal. Without a priority Windows gives a task
7, below normal, and every program it starts inherits that class. The detector's run keeps its own lower class. The
priority is read from the script that makes the task. Run with: npm run test:server"""

import test_server  # noqa: F401  (first: the tests never touch the real cockpit/data)

import os
import re
import subprocess
import sys
import unittest
from unittest import mock

import live_detect

sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tools")
)
import background  # noqa: E402


class Priority(unittest.TestCase):
    def test_the_task_runs_at_normal_priority(self):
        s = background.register_script(exe="C:/py/pythonw.exe", repo="C:/repo")
        settings = next(
            x for x in s.splitlines() if "New-ScheduledTaskSettingsSet" in x
        )
        got = re.findall(r"-Priority (\d+)\b", settings)
        self.assertEqual(got, ["4"], settings)
        self.assertIn("-MultipleInstances IgnoreNew", settings)
        self.assertIn("-AllowStartIfOnBatteries", settings)

    def test_the_detector_s_run_keeps_its_lower_class(self):
        det = live_detect.Detector("C:/cockpit", "C:/reviews")
        with mock.patch.object(
            live_detect.subprocess,
            "run",
            return_value=subprocess.CompletedProcess([], 0, "{}", ""),
        ) as run:
            det._node()
        self.assertEqual(
            run.call_args.kwargs["creationflags"],
            getattr(subprocess, "BELOW_NORMAL_PRIORITY_CLASS", 0),
        )


class Readme(unittest.TestCase):
    """Block K: the README names each Windows setting to show Nabil. The Cockpit never sets one."""

    def test_it_names_each_windows_setting(self):
        path = os.path.join(
            os.path.dirname(os.path.abspath(__file__)), "..", "..", "README.md"
        )
        with open(path, encoding="utf-8") as f:
            text = f.read()
        part = text[text.index("## What this laptop does") :]
        part = part[: part.index("\n## ", 5)]
        for name in (
            "Settings, Accounts, Sign-in options",
            "Use my sign-in info to automatically finish setting\nup after an update",
            "Settings, Windows Update, Advanced\noptions, Active hours",
            "18 hours at most",
            "Lock, never sign out",
            "NEXUS_KEEP_AWAKE=0",
            "Choose what closing the lid does",
            "Never for battery",
            "priority 4",
        ):
            self.assertIn(name, part)
        self.assertEqual(part.count("measured in block L with Nabil"), 4)
        self.assertIn("Other system tray icons", text)
        for bad in ("—", "–", ";"):
            self.assertNotIn(bad, part)


if __name__ == "__main__":
    unittest.main()
