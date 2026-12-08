"""Claude starts in a folder that exists, also on a fresh desk where no review has made it yet."""

import os
import shutil
import tempfile
import unittest

import test_server  # noqa: F401  (first: the temporary data folder)
import claude_runner
import shared

STAND_IN = 'import os, sys\nsys.stdin.read()\nprint("cwd:" + os.getcwd())\n'


class ClaudeFolder(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="nexus-claude-folder-")
        self.cmd = os.path.join(self.tmp, "claude_stand_in.py")
        with open(self.cmd, "w") as f:
            f.write(STAND_IN)
        self.old_cmd, self.old_dir = claude_runner.CLAUDE_CMD, shared.REVIEWS_DIR
        claude_runner.CLAUDE_CMD = self.cmd

    def tearDown(self):
        claude_runner.CLAUDE_CMD, shared.REVIEWS_DIR = self.old_cmd, self.old_dir
        shutil.rmtree(self.tmp, True)

    def test_a_fresh_desk_with_no_reviews_folder_still_asks_claude(self):
        shared.REVIEWS_DIR = os.path.join(self.tmp, "fresh", "reviews")
        out = claude_runner.ask_claude("hello")
        self.assertIn("cwd:", out)
        self.assertTrue(os.path.isdir(shared.REVIEWS_DIR))

    def test_a_folder_to_look_in_that_is_not_made_yet_is_made(self):
        look = os.path.join(self.tmp, "not", "yet")
        out = claude_runner.ask_claude("hello", look_in=look)
        self.assertIn("cwd:", out)
        self.assertTrue(os.path.isdir(look))


if __name__ == "__main__":
    unittest.main()
