"""No blank window for a program the background desk starts (server/no_window.py). 2026-12-09, the trader: "still opening a
powershell out of nowhere": a node.exe of the first load's map step, started by a console-less pythonw, showed as a blank
Windows Terminal window, and closing it ended the map's build."""

import test_server  # noqa: F401  (first: the tests never touch the real cockpit/data)

import os
import subprocess
import sys
import unittest
from unittest import mock

import no_window
import shared  # noqa: F401  (installs it, as every server area does)

HERE = os.path.dirname(os.path.abspath(__file__))
SERVER = os.path.join(HERE, "..", "server")


class Flags(unittest.TestCase):
    @unittest.skipUnless(os.name == "nt", "Windows only")
    def test_a_process_with_no_console_starts_its_programs_with_no_window(self):
        self.assertEqual(no_window.flags(0, console=False), no_window.CREATE_NO_WINDOW)
        below = getattr(subprocess, "BELOW_NORMAL_PRIORITY_CLASS", 0x4000)
        self.assertEqual(
            no_window.flags(below, console=False), below | no_window.CREATE_NO_WINDOW
        )

    def test_a_process_with_a_console_and_a_caller_that_chose_are_left_alone(self):
        self.assertEqual(no_window.flags(0, console=True), 0)
        detached = 0x00000008
        self.assertEqual(no_window.flags(detached, console=False), detached)
        new_console = 0x00000010
        self.assertEqual(no_window.flags(new_console, console=False), new_console)

    @unittest.skipUnless(os.name == "nt", "Windows only")
    def test_every_program_started_after_shared_takes_the_flag(self):
        seen = []

        def child(self, args, *rest):
            seen.append(rest[7])  # creationflags, as Popen hands it to Windows
            raise OSError("not started")

        with (
            mock.patch.object(no_window, "has_console", return_value=False),
            mock.patch.object(subprocess.Popen, "_execute_child", child),
        ):
            for call in (
                lambda: subprocess.run(["node", "-v"], capture_output=True),
                lambda: subprocess.Popen(["taskkill", "/pid", "1"]),
                lambda: subprocess.run(["x"], creationflags=0x4000),
            ):
                with self.assertRaises(OSError):
                    call()
        self.assertEqual(len(seen), 3)
        for f in seen:
            self.assertTrue(f & no_window.CREATE_NO_WINDOW, hex(f))


@unittest.skipUnless(os.name == "nt", "Windows only")
class Live(unittest.TestCase):
    def test_a_program_of_a_console_less_desk_has_no_console_window(self):
        pythonw = os.path.join(os.path.dirname(sys.executable), "pythonw.exe")
        if not os.path.isfile(pythonw):
            self.skipTest("no pythonw")
        out = os.path.join(
            test_server.TMP
            if hasattr(test_server, "TMP")
            else os.environ.get("TEMP", "."),
            "nw-out.txt",
        )
        probe = (
            "import ctypes; open(r'%s', 'w').write(str(ctypes.windll.kernel32.GetConsoleWindow()))"
            % out
        )
        desk = (
            "import sys, subprocess; sys.path.insert(0, %r); import shared; "
            "subprocess.run([%r, '-c', %r], timeout=60)"
            % (SERVER, sys.executable, probe)
        )
        if os.path.exists(out):
            os.remove(out)
        # the desk as the background starts it: pythonw, no console
        subprocess.run([pythonw, "-c", desk], timeout=90, creationflags=0x00000008)
        with open(out, encoding="utf-8") as f:
            self.assertEqual(f.read(), "0", "the program got a console window")
        os.remove(out)


if __name__ == "__main__":
    unittest.main()
