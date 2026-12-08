"""Block J: alerts signed "Nexus Cockpit". `npm run background:on` makes a Start menu shortcut that carries the Cockpit's
own AppUserModelID, and the toast uses that id. Without the shortcut the toast keeps Windows PowerShell's name, as
before. The Windows part is read in its script's text. Run with: npm run test:server"""

import test_server  # noqa: F401  (first: the tests never touch the real cockpit/data)

import contextlib
import io
import os
import sys
import tempfile
import unittest
from unittest import mock

import notify

sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tools")
)
import background  # noqa: E402


class Shortcut(unittest.TestCase):
    def script(self):
        return background.shortcut_script(
            lnk="C:/Users/it's me/Start Menu/Programs/Nexus Cockpit.lnk",
            exe="C:/py/pythonw.exe",
            here="C:/repo/cockpit/tools",
            repo="C:/repo",
        )

    def test_the_shortcut_opens_the_cockpit_and_carries_its_own_app_id(self):
        s = self.script()
        self.assertIn("(New-Object -ComObject WScript.Shell).CreateShortcut($lnk)", s)
        self.assertIn(
            "$lnk = 'C:/Users/it''s me/Start Menu/Programs/Nexus Cockpit.lnk'", s
        )
        self.assertIn("$s.TargetPath = 'C:/py/pythonw.exe'", s)
        self.assertIn('"C:/repo/cockpit/tools', s)
        self.assertIn("background.py\" open'", s)
        self.assertIn("$s.Save()", s)
        # System.AppUserModel.ID is {9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3} 5, a string (VT_LPWSTR 31)
        self.assertIn('new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"), pid = 5', s)
        self.assertIn("vt = 31", s)
        self.assertIn("ps.Commit()", s)
        self.assertIn(f"[NexusLnk.Lnk]::SetAppId($lnk, '{notify.APP_ID}')", s)
        self.assertIn("\n'@\n", s, "the here string closes at the start of its line")

    def test_a_shortcut_that_fails_is_removed(self):
        s = self.script()
        self.assertIn("} catch {", s)
        self.assertIn("Remove-Item -LiteralPath $lnk -Force", s)
        self.assertLess(s.index("Remove-Item"), s.index("  throw"))

    def test_when_it_cannot_be_made_the_alerts_keep_powershell_s_name(self):
        out = io.StringIO()
        with (
            mock.patch.object(
                background, "ps", side_effect=RuntimeError("Access is denied.")
            ),
            contextlib.redirect_stdout(out),
        ):
            self.assertFalse(background.make_shortcut("C:/x.lnk"))
        self.assertIn("keep PowerShell's name: Access is denied.", out.getvalue())

    def test_the_shortcut_s_click_has_its_command(self):
        with mock.patch.object(background, "open_cockpit", return_value=0) as op:
            self.assertEqual(background.main(["open"]), 0)
        op.assert_called_once()

    def test_on_makes_the_shortcut(self):
        with (
            mock.patch.object(background.os, "name", "nt"),
            mock.patch.object(background, "answers", return_value={"background": True}),
            mock.patch.object(background, "ps", return_value=""),
            mock.patch.object(background, "make_shortcut", return_value=True) as mk,
            contextlib.redirect_stdout(io.StringIO()) as out,
        ):
            background.on()
        mk.assert_called_once()
        self.assertIn("signed Nexus Cockpit", out.getvalue())


class ToastName(unittest.TestCase):
    def test_the_toast_uses_the_cockpit_s_id_once_its_shortcut_exists(self):
        with (
            tempfile.TemporaryDirectory() as d,
            mock.patch.dict(os.environ, {"APPDATA": d}),
        ):
            self.assertEqual(notify.toast_app_id(), notify.PS_APP_ID)
            seen = {}
            with (
                mock.patch.object(notify.os, "name", "nt"),
                mock.patch.object(
                    notify, "_run_toast", lambda env: seen.update(env) or (True, None)
                ),
            ):
                notify.windows_toast("t", "b")
                self.assertEqual(seen["NEXUS_TOAST_APP"], notify.PS_APP_ID)
                os.makedirs(os.path.dirname(notify.shortcut_path()))
                open(notify.shortcut_path(), "wb").close()
                self.assertEqual(notify.toast_app_id(), notify.APP_ID)
                notify.windows_toast("t", "b")
                self.assertEqual(seen["NEXUS_TOAST_APP"], notify.APP_ID)
        self.assertTrue(
            notify.shortcut_path().endswith(
                os.path.join("Start Menu", "Programs", "Nexus Cockpit.lnk")
            )
        )


if __name__ == "__main__":
    unittest.main()
