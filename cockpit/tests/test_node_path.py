"""Block K: node by its full path, looked up once when the server starts. Windows starts the background server with the
logon's PATH, so every tool (the detector, the market map, the entry read, the first load's map builds) runs the path
found at the start. When node is not found the desk is stopped, with the fix. Run with: npm run test:server"""

import test_server  # noqa: F401  (first: the tests never touch the real cockpit/data)

import importlib.util
import os
import re
import subprocess
import unittest
from unittest import mock

import desk_status
import live_detect
import market_map
import node_path
import server

TOOLS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tools")
NODE = os.path.abspath(os.path.join("C:/", "nodejs", "node.exe"))


def load_first_load():
    spec = importlib.util.spec_from_file_location(
        "first_load_node_path", os.path.join(TOOLS, "first_load.py")
    )
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class Found(unittest.TestCase):
    def setUp(self):
        saved = (node_path._path, node_path._looked, node_path._version)

        def back():
            node_path._path, node_path._looked, node_path._version = saved

        self.addCleanup(back)

    def test_it_is_looked_up_once(self):
        which = mock.Mock(return_value=NODE)
        self.assertEqual(node_path.look(force=True, which=which), NODE)
        self.assertEqual(node_path.look(which=which), NODE)
        self.assertEqual(node_path.node(), NODE)
        which.assert_called_once_with("node")

    def test_off_the_path_it_is_found_where_the_installer_puts_it(self):
        env = {"ProgramFiles": "C:/Program Files"}
        want = os.path.join("C:/Program Files", "nodejs", "node.exe")
        got = node_path.find(
            which=lambda name: None, isfile=lambda p: p == want, env=env
        )
        self.assertEqual(got, want)

    def test_not_found_the_desk_is_stopped_with_the_fix(self):
        node_path.look(force=True, which=lambda n: None, isfile=lambda p: False)
        self.assertIsNone(node_path.look())
        self.assertEqual(node_path.node(), "node", "the tool fails as before")
        st = node_path.status()
        self.assertEqual(st, {"path": None, "version": None, "fix": node_path.FIX})
        said = desk_status.headline({"stopped": node_path.stopped()}, 0)
        self.assertEqual(said["level"], "stopped")
        self.assertIn("Install Node 22.13 or newer", said["headline"])
        self.assertLessEqual(len(said["short"]), desk_status.SHORT_MAX)
        self.assertTrue(said["short"].startswith("Stopped: node is not found"))
        self.assertIn("not found: " + node_path.FIX, server.node_line())

    def test_the_status_shows_the_path_and_the_version(self):
        node_path.look(force=True, which=lambda n: NODE)
        run = mock.Mock(
            return_value=subprocess.CompletedProcess([], 0, "v26.14.0\n", "")
        )
        self.assertEqual(node_path.version(run=run), "v26.14.0")
        self.assertEqual(node_path.version(run=run), "v26.14.0")
        run.assert_called_once()
        self.assertEqual(run.call_args[0][0], [NODE, "--version"])
        self.assertEqual(
            node_path.status(), {"path": NODE, "version": "v26.14.0", "fix": None}
        )
        self.assertIsNone(node_path.stopped())
        self.assertEqual(
            dict(server.start_rows(1111, "x", False, False))["Node"],
            f"{NODE}, v26.14.0",
        )

    def test_every_tool_runs_the_path_found(self):
        node_path.look(force=True, which=lambda n: NODE)
        # the detector
        det = live_detect.Detector("C:/cockpit", "C:/reviews")
        with mock.patch.object(
            live_detect.subprocess,
            "run",
            return_value=subprocess.CompletedProcess([], 0, "{}", ""),
        ) as run:
            det._node()
        self.assertEqual(run.call_args[0][0][0], NODE)
        # the market map
        ref = market_map.Refresher("C:/cockpit", hold=lambda: False)
        with mock.patch.object(
            market_map.subprocess,
            "run",
            return_value=subprocess.CompletedProcess([], 0, "", ""),
        ) as run:
            ref.run_once()
        self.assertEqual(run.call_args[0][0][0], NODE)
        # the map's build with no cut after a break of months (block G came beside this block, 2026-12-08)
        with mock.patch.object(
            market_map.subprocess,
            "run",
            return_value=subprocess.CompletedProcess([], 0, "", ""),
        ) as run:
            ref.run_full(["BTC"])
        self.assertEqual(run.call_args[0][0][0], NODE)
        # the first load's map builds
        self.assertEqual(load_first_load().map_command("BTC")[0], NODE)


class NoNodeByName(unittest.TestCase):
    """The desk started at sign in may not have node on its PATH: every node the server starts is the path found once
    (block K). The Simulator's own tools too (2026-12-09)."""

    def test_no_module_of_the_server_starts_node_by_its_name(self):
        here = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "server")
        named = []
        for name in sorted(os.listdir(here)):
            if name.endswith(".py"):
                with open(os.path.join(here, name), encoding="utf-8") as f:
                    for n, line in enumerate(f, 1):
                        if re.search(r'\[\s*"node"\s*,', line):
                            named.append(f"{name}:{n}")
        self.assertEqual(named, [])


if __name__ == "__main__":
    unittest.main()
