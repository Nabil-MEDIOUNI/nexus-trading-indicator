"""The one home of every derived or research output: %LOCALAPPDATA%/nexus-trading-indicator (server/data_home.py, tools/data-home.js).
Only the raw Kraken 1m history stays shared with the first Cockpit, at %LOCALAPPDATA%/nexus-cockpit/kraken-history.sqlite.
No code names the first Cockpit's folder for anything else. Run with: npm run test:server"""

import json
import os
import re
import subprocess
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
COCKPIT = os.path.normpath(os.path.join(HERE, ".."))
sys.path.insert(0, os.path.join(COCKPIT, "server"))
import data_home  # noqa: E402


class DataHome(unittest.TestCase):
    def setUp(self):
        self.was = {
            k: os.environ.get(k)
            for k in ("LOCALAPPDATA", "NEXUS_KRAKEN_DB", "NEXUS_BUILD")
        }
        os.environ["LOCALAPPDATA"] = os.path.join(os.sep, "x", "Local")
        os.environ.pop("NEXUS_KRAKEN_DB", None)
        os.environ.pop("NEXUS_BUILD", None)

    def tearDown(self):
        for k, v in self.was.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v

    def test_the_home_and_the_shared_history(self):
        local = os.environ["LOCALAPPDATA"]
        self.assertEqual(data_home.HOME_NAME, "nexus-trading-indicator")
        self.assertEqual(
            data_home.data_home(), os.path.join(local, "nexus-trading-indicator")
        )
        self.assertEqual(
            data_home.data_home("market-map.sqlite"),
            os.path.join(local, "nexus-trading-indicator", "market-map.sqlite"),
        )
        self.assertEqual(
            data_home.history_db(),
            os.path.join(local, "nexus-cockpit", "kraken-history.sqlite"),
        )
        os.environ["NEXUS_KRAKEN_DB"] = "elsewhere.sqlite"
        self.assertEqual(data_home.history_db(), "elsewhere.sqlite")

    def test_the_servers_stores_live_in_the_home(self):
        import market_map
        import kraken_history

        local = os.environ["LOCALAPPDATA"]
        os.environ.pop("NEXUS_MAP_DB", None)
        self.assertEqual(
            market_map.default_db(),
            os.path.join(local, "nexus-trading-indicator", "market-map.sqlite"),
        )
        self.assertEqual(
            kraken_history.default_db(),
            os.path.join(local, "nexus-cockpit", "kraken-history.sqlite"),
        )

    def test_the_scripts_say_the_same(self):
        js = (
            "const H = require(process.argv[1]);"
            "console.log(JSON.stringify({home: H.DATA_HOME, zones: H.dataHome('live-zones'), history: H.HISTORY_DB}))"
        )
        out = subprocess.run(
            ["node", "-e", js, os.path.join(COCKPIT, "tools", "data-home.js")],
            capture_output=True,
            text=True,
            env=dict(os.environ),
            timeout=60,
        )
        self.assertEqual(out.returncode, 0, out.stderr)
        got = json.loads(out.stdout)
        self.assertEqual(got["home"], data_home.data_home())
        self.assertEqual(got["zones"], data_home.data_home("live-zones"))
        self.assertEqual(got["history"], data_home.history_db())

    def test_a_build_version_holds_every_research_output(self):
        """FULL_RUN_PROMPT.md section 10: every build of the common data is a numbered version in builds/<version>/. With
        NEXUS_BUILD set, every research output goes there, in the scripts and in Python alike. Nothing else moves."""
        local = os.environ["LOCALAPPDATA"]
        os.environ["NEXUS_BUILD"] = "1"
        want = os.path.join(
            local,
            "nexus-trading-indicator",
            "builds",
            "1",
            "research",
            "concepts",
            "learning",
        )
        self.assertEqual(data_home.data_home("research", "concepts", "learning"), want)
        self.assertEqual(
            data_home.data_home("live-zones"),
            os.path.join(local, "nexus-trading-indicator", "live-zones"),
        )
        js = (
            "const H = require(process.argv[1]);"
            "console.log(JSON.stringify([H.dataHome('research', 'concepts', 'learning'), H.dataHome('live-zones')]))"
        )
        out = subprocess.run(
            ["node", "-e", js, os.path.join(COCKPIT, "tools", "data-home.js")],
            capture_output=True,
            text=True,
            env=dict(os.environ),
            timeout=60,
        )
        self.assertEqual(out.returncode, 0, out.stderr)
        self.assertEqual(
            json.loads(out.stdout), [want, data_home.data_home("live-zones")]
        )

    def test_no_code_names_the_first_cockpits_folder_but_for_the_history(self):
        bad = []
        for dirpath, dirs, files in os.walk(COCKPIT):
            dirs[:] = [
                d for d in dirs if d not in ("node_modules", "fixtures", "data", "dist")
            ]
            for f in files:
                if not f.endswith((".js", ".py", ".ps1")) or f in (
                    "data_home.py",
                    "data-home.js",
                    "test_data_home.py",
                ):
                    continue
                p = os.path.join(dirpath, f)
                with open(p, encoding="utf-8", errors="replace") as h:
                    for n, line in enumerate(h, 1):
                        if (
                            re.search(r"nexus-cockpit[\\/\"']", line)
                            and "kraken-history" not in line
                        ):
                            bad.append(f"{os.path.relpath(p, COCKPIT)}:{n}")
        self.assertEqual(bad, [])


if __name__ == "__main__":
    unittest.main()
