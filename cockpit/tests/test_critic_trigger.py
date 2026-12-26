"""The trigger of the critic agent (.claude/hooks/critic.py): it says so once enough was done, not too often, and never inside an agent."""

import json
import os
import subprocess
import sys
import tempfile
import time
import unittest

HOOK = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".claude", "hooks", "critic.py")  # fmt: skip


class Trigger(unittest.TestCase):
    def setUp(self):
        self.home = tempfile.TemporaryDirectory()
        self.addCleanup(self.home.cleanup)
        self.desk = os.path.join(self.home.name, "desk", "playground")
        os.makedirs(self.desk)
        self.run_("desk", os.path.dirname(self.desk))

    def run_(self, *a, **event):
        r = subprocess.run([sys.executable, HOOK, *a], input=json.dumps(event), capture_output=True, text=True, env={**os.environ, "NEXUS_CRITIC": self.home.name}, creationflags=0x08000000 if os.name == "nt" else 0)  # fmt: skip
        self.assertEqual(r.returncode, 0, r.stderr)
        return r.stdout

    def charts(self, n):
        with open(os.path.join(self.desk, "x-played.jsonl"), "a", encoding="utf-8") as f:  # fmt: skip
            f.write("{}\n" * n)

    def state(self, **new):
        p = os.path.join(self.home.name, "state.json")
        with open(p, encoding="utf-8") as f:
            s = {**json.load(f), **new}
        with open(p, "w", encoding="utf-8") as f:
            json.dump(s, f)
        return s

    def test_twelve_charts_make_it_due_and_it_is_said_every_ten_minutes(self):
        tool = lambda: self.run_(hook_event_name="PostToolUse")  # noqa: E731
        self.charts(11)
        self.assertEqual(tool(), "")
        self.charts(1)
        self.assertIn("THE CRITIC IS DUE (12 charts", json.loads(tool())["hookSpecificOutput"]["additionalContext"])  # fmt: skip
        self.assertEqual(tool(), "")
        self.state(told=time.time() - 601)
        self.assertIn("CRITIC", tool())

    def test_a_memory_that_cannot_be_read_is_never_saved_over(self):
        # 26 December 2026: read in the moment another hook wrote it, it was taken for empty, and the desk and the reports were gone
        p = os.path.join(self.home.name, "state.json")
        with open(p, "w", encoding="utf-8") as f:
            f.write('{"desk": "half wri')
        self.assertEqual(self.run_(hook_event_name="PostToolUse"), "")
        with open(p, encoding="utf-8") as f:
            self.assertEqual(f.read(), '{"desk": "half wri')

    def test_a_desk_that_is_not_named_is_said_aloud(self):
        self.assertNotIn("NO DESK", self.run_("status"))
        self.state(desk=None)
        self.assertIn("NO DESK IS NAMED", self.run_("status"))

    def test_a_turn_does_not_end_while_it_is_due_but_is_held_once_only(self):
        self.charts(12)
        self.assertEqual(json.loads(self.run_(hook_event_name="Stop"))["decision"], "block")  # fmt: skip
        self.assertEqual(self.run_(hook_event_name="Stop", stop_hook_active=True), "")

    def test_an_agent_is_never_told_and_a_started_one_is_waited_for(self):
        self.charts(12)
        self.assertEqual(self.run_(hook_event_name="PostToolUse", agent_id="a1"), "")
        self.run_("start")
        self.assertEqual(self.run_(hook_event_name="PostToolUse"), "")
        self.state(started=time.time() - 3 * 3600)  # it never came back
        self.assertIn("CRITIC", self.run_(hook_event_name="PostToolUse"))

    def test_a_report_begins_the_counts_again_with_the_next_focus(self):
        self.charts(12)
        first = self.run_("start")
        report = os.path.join(self.home.name, "report.md")
        with open(report, "w", encoding="utf-8") as f:
            f.write("PASSED")
        self.assertIn("0 of 12 charts", self.run_("done", report))
        self.assertEqual(self.run_(hook_event_name="Stop"), "")
        self.assertNotEqual(first.splitlines()[0], self.run_("start").splitlines()[0])

    def test_hours_of_work_count_and_a_night_does_not(self):
        self.state(seen=time.time() - 9 * 3600, worked=0)
        self.run_(hook_event_name="PostToolUse")
        self.assertEqual(self.state()["worked"], 0)
        self.state(seen=time.time() - 60, worked=3 * 3600)
        self.assertIn("CRITIC", self.run_(hook_event_name="PostToolUse"))


if __name__ == "__main__":
    unittest.main()
