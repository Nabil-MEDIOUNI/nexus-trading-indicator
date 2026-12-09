"""The fresh clone's rehearsal (tools/rehearse.py) never reaches the trader's desk: its own LOCALAPPDATA, never the trader's
port, never a folder this shell points at, no tray and no alert."""

import importlib.util
import json
import os
import tempfile
import unittest
from unittest import mock

import test_server as base  # noqa: F401 - imported first so no test ever touches the real cockpit/data

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location(
    "rehearse", os.path.join(HERE, "..", "tools", "rehearse.py")
)
R = importlib.util.module_from_spec(spec)
spec.loader.exec_module(R)


class TheRehearsal(unittest.TestCase):
    def test_the_doctor_passes_with_only_the_phone_topic_left_and_fails_on_any_other(
        self,
    ):
        # 2026-12-09: a fresh clone stopped at the doctor for the optional phone topic alone
        out = "ok    Node: 26\ntodo  NEXUS_NTFY_TOPIC: not set: the phone gets no alert\n1 to do.\n"
        self.assertEqual(R.doctor_problems(out), [])
        bad = out + "todo  Python: not found\n"
        self.assertEqual(R.doctor_problems(bad), ["todo  Python: not found"])

    def test_the_restored_settings_never_name_the_traders_copy_folder(self):
        # 2026-12-09: the rehearsal's desk copied its set into the trader's own copy folder and replaced his copy there
        repo = tempfile.mkdtemp()
        p = os.path.join(repo, "cockpit", "data", "settings.json")
        os.makedirs(os.path.dirname(p))
        with open(p, "w", encoding="utf-8") as f:
            json.dump({"riskPct": 0.5, "backupCopyTo": "G:\\My Drive\\Nexus"}, f)
        R.no_copy_elsewhere(repo)
        with open(p, encoding="utf-8") as f:
            self.assertEqual(json.load(f), {"riskPct": 0.5, "backupCopyTo": None})

    def test_help_and_an_unknown_option_start_nothing(self):
        # 2026-12-09: --help started a whole rehearsal
        with mock.patch.object(R, "Rehearsal", side_effect=AssertionError("started")):
            self.assertEqual(R.main(["--help"]), 0)
            self.assertEqual(R.main(["--frm", "newest"]), 2)

    def test_its_programs_see_only_its_own_folders(self):
        d = tempfile.mkdtemp()
        r = R.Rehearsal(d, 5555, say=lambda line: None)
        try:
            with mock.patch.dict(
                os.environ,
                {
                    "NEXUS_KRAKEN_DB": "C:/real.sqlite",
                    "NEXUS_JOURNAL_DIR": "C:/real",
                    "NEXUS_WARM": "0",
                },
            ):
                env = r.env()
        finally:
            r.logf.close()
        self.assertEqual(env["LOCALAPPDATA"], os.path.join(d, "home"))
        for k in ("NEXUS_KRAKEN_DB", "NEXUS_JOURNAL_DIR", "NEXUS_WARM"):
            self.assertNotIn(k, env)
        self.assertEqual((env["NEXUS_TRAY"], env["NEXUS_NOTIFY"]), ("0", "0"))

    def test_never_the_traders_port(self):
        with mock.patch.object(
            R.tempfile, "mkdtemp", side_effect=AssertionError("no folder made")
        ):
            self.assertEqual(R.main(["--port", "1111"]), 2)

    def test_from_the_newest_set_says_when_there_is_none(self):
        with (
            mock.patch.object(R, "newest_set", return_value=None),
            mock.patch.object(
                R.tempfile, "mkdtemp", side_effect=AssertionError("no folder made")
            ),
        ):
            self.assertEqual(R.main(["--from", "newest"]), 2)

    def test_every_program_starts_without_a_window(self):
        if os.name == "nt":
            self.assertEqual(R.NO_WINDOW, {"creationflags": 0x08000000})


if __name__ == "__main__":
    unittest.main()
