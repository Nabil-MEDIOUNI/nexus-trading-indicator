"""The trader's near warning and alert hours, one set of defaults for the server and the node tools: what
settings_store.SETTINGS_DEFAULTS holds is what tools/trader-settings.js reads when his file says nothing, and what the
Settings page saves (near in minutes, the hours from and to) the node tools read back the same.
Run with: npm run test:server"""

import test_server as base  # first: the tests never touch the real cockpit/data

import json
import os
import shutil
import subprocess
import tempfile
import unittest
from unittest import mock

import node_path

settings_store = base.server.settings_store
TOOL = os.path.join(
    os.path.dirname(os.path.abspath(__file__)), "..", "tools", "trader-settings.js"
)


def node_reads(folder):
    """What the node tools read from a data folder: [near, alertHours]."""
    code = (
        "const TS = require(process.argv[1]);"
        "process.stdout.write(JSON.stringify([TS.nearOf(), TS.alertHoursOf()]))"
    )
    r = subprocess.run(
        [node_path.node(), "-e", code, os.path.abspath(TOOL)],
        capture_output=True,
        text=True,
        env=dict(os.environ, NEXUS_JOURNAL_DIR=folder),
        timeout=60,
    )
    if r.returncode != 0:
        raise RuntimeError(r.stderr)
    return json.loads(r.stdout)


class OneSetOfSettings(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.dir, True)

    def test_the_node_tools_read_the_servers_defaults(self):
        d = settings_store.SETTINGS_DEFAULTS
        self.assertEqual(node_reads(self.dir), [d["near"], d["alertHours"]])

    def test_what_settings_saves_the_node_tools_read(self):
        with mock.patch.object(
            settings_store, "SETTINGS_FILE", os.path.join(self.dir, "settings.json")
        ):
            settings_store.set_settings(
                {"near": {"min": 12}, "alertHours": {"from": "07:30", "to": "23:15"}}
            )
            self.assertEqual(
                node_reads(self.dir),
                [{"min": 12}, {"from": "07:30", "to": "23:15"}],
            )
            settings_store.set_settings({"near": None, "alertHours": None})
            self.assertEqual(node_reads(self.dir), [None, None])


if __name__ == "__main__":
    unittest.main()
