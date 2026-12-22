"""The Cockpit's server in the background (2026-11-06, the trader: "we can run it in the background, the server, so we don't have
to forcefully be running the browser to get, for example, live alerts"). No terminal and no browser: the server keeps the
history, runs the detector and sends the alerts by itself, and Windows starts it at every logon.

    python cockpit/tools/background.py on       start it now and at every logon (npm run background:on)
    python cockpit/tools/background.py off      stop it and no longer start it at logon (npm run background:off)
    python cockpit/tools/background.py status   whether it runs, its task, and the log's last lines (npm run background:status)
    python cockpit/tools/background.py log      follow the log file as it grows (npm run background:log)
    python cockpit/tools/background.py open     start the server if it is down, then open the Cockpit (the shortcut)

How: a Task Scheduler task of the trader's own user (no admin rights needed) runs `pythonw.exe server.py 1111 --background`,
which opens no window. The task fires at logon and every minute: while the server runs, the next start is skipped
(MultipleInstances IgnoreNew), and after a crash the next one starts it again. It runs on battery too and has no time limit.
Only one server holds port 1111: `npm run dev` says so and tells how to stop the background one first."""

import json
import os
import subprocess
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.normpath(os.path.join(HERE, "..", ".."))
SERVER = os.path.join(REPO, "cockpit", "server", "server.py")
sys.path.insert(0, os.path.join(REPO, "cockpit", "server"))
import console_log  # noqa: E402
import notify  # noqa: E402

TASK = "Nexus Cockpit"
# Block K: the task's priority. Without one Windows gives a task 7 (below normal, with low priority for the disk and for
# memory), and every program it starts inherits that class: the keeper, the first load and the map builds. 4 is normal.
# Measured on 8 December with one market's import from a local fake Kraken: the times are in the README, under What this
# laptop does. The detector's run keeps its own lower class (server/live_detect.py).
TASK_PRIORITY = 4
PORT = int(os.environ.get("NEXUS_PORT", "1111"))
LOG = console_log.log_file()


def pythonw():
    """The windowless Python beside the one running this (pythonw.exe), else this one."""
    for name in ("pythonw.exe", "pythonw"):
        p = os.path.join(os.path.dirname(sys.executable), name)
        if os.path.isfile(p):
            return p
    return sys.executable


def ps_quote(s):
    return "'" + str(s).replace("'", "''") + "'"


def register_script(exe=None, server=SERVER, port=PORT, repo=REPO, task=TASK):
    """The PowerShell that registers the task (schtasks cannot set the repeat, the battery and the instance rules)."""
    exe = exe or pythonw()
    args = f'"{server}" {int(port)} --background'
    return "\n".join(
        [
            "$ErrorActionPreference = 'Stop'",
            f"$a = New-ScheduledTaskAction -Execute {ps_quote(exe)} -Argument {ps_quote(args)} -WorkingDirectory {ps_quote(repo)}",
            # at logon, and every minute from now on: a repeat hung on the logon trigger alone began only at the next logon, so
            # a desk started by hand that went down stayed down (22 Dec 2026)
            '$t = @((New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\\$env:USERNAME"), '
            "(New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 1)))",
            "$s = New-ScheduledTaskSettingsSet -ExecutionTimeLimit (New-TimeSpan -Seconds 0) -AllowStartIfOnBatteries "
            f"-DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -Priority {TASK_PRIORITY}",
            f"Register-ScheduledTask -TaskName {ps_quote(task)} -Action $a -Trigger $t -Settings $s "
            "-Description 'The Nexus Cockpit server, in the background (cockpit/tools/background.py)' -Force | Out-Null",
        ]
    )


# Block J: alerts signed "Nexus Cockpit". Microsoft: a desktop program raises a toast under its own name only through a
# Start menu shortcut that carries its AppUserModelID. `on` makes it (notify.shortcut_path, notify.APP_ID). The id is
# written with the shell's property store (System.AppUserModel.ID, {9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3} 5). If any of
# it fails the shortcut is removed, and the toast keeps Windows PowerShell's name, as before (notify.toast_app_id).
_SET_APP_ID = r"""
using System;
using System.Runtime.InteropServices;
namespace NexusLnk {
  [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface IPropertyStore {
    int GetCount(out uint c); int GetAt(uint i, out PropertyKey k); int GetValue(ref PropertyKey k, out PropVariant v);
    int SetValue(ref PropertyKey k, ref PropVariant v); int Commit();
  }
  [StructLayout(LayoutKind.Sequential, Pack = 4)] public struct PropertyKey { public Guid fmtid; public uint pid; }
  [StructLayout(LayoutKind.Explicit)] public struct PropVariant { [FieldOffset(0)] public ushort vt; [FieldOffset(8)] public IntPtr p; }
  public static class Lnk {
    [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
    static extern void SHGetPropertyStoreFromParsingName(string path, IntPtr bc, int flags, ref Guid iid, [MarshalAs(UnmanagedType.Interface)] out IPropertyStore ps);
    public static void SetAppId(string path, string id) {
      Guid iid = typeof(IPropertyStore).GUID; IPropertyStore ps;
      SHGetPropertyStoreFromParsingName(path, IntPtr.Zero, 2, ref iid, out ps);
      PropertyKey key = new PropertyKey { fmtid = new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"), pid = 5 };
      PropVariant v = new PropVariant { vt = 31, p = Marshal.StringToCoTaskMemUni(id) };
      try { Marshal.ThrowExceptionForHR(ps.SetValue(ref key, ref v)); Marshal.ThrowExceptionForHR(ps.Commit()); }
      finally { Marshal.FreeCoTaskMem(v.p); Marshal.ReleaseComObject(ps); }
    }
  }
}
"""


def shortcut_script(lnk=None, exe=None, here=HERE, repo=REPO, app_id=None):
    """The PowerShell that makes the Start menu shortcut "Nexus Cockpit": it opens the Cockpit (and starts the server
    first if it is down), and carries the Cockpit's own app id. On any failure it leaves no shortcut behind."""
    lnk = lnk or notify.shortcut_path()
    exe = exe or pythonw()
    args = f'"{os.path.join(here, "background.py")}" open'
    return "\n".join(
        [
            "$ErrorActionPreference = 'Stop'",
            f"$lnk = {ps_quote(lnk)}",
            "try {",
            "  New-Item -ItemType Directory -Force -Path (Split-Path $lnk) | Out-Null",
            "  $s = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk)",
            f"  $s.TargetPath = {ps_quote(exe)}",
            f"  $s.Arguments = {ps_quote(args)}",
            f"  $s.WorkingDirectory = {ps_quote(repo)}",
            "  $s.Description = 'Open the Nexus Cockpit'",
            "  $s.Save()",
            "  Add-Type -TypeDefinition @'",
            _SET_APP_ID.strip(),
            "'@",
            f"  [NexusLnk.Lnk]::SetAppId($lnk, {ps_quote(app_id or notify.APP_ID)})",
            "} catch {",
            "  Remove-Item -LiteralPath $lnk -Force -ErrorAction SilentlyContinue",
            "  throw",
            "}",
        ]
    )


def make_shortcut(lnk=None):
    """True when the shortcut stands. Else it says why, and the alerts keep PowerShell's name."""
    try:
        ps(shortcut_script(lnk))
        return True
    except Exception as e:  # noqa: BLE001 - the alerts still go out, in PowerShell's name
        why = (str(e).strip().splitlines() or ["no reason given"])[-1][:200]
        print(
            f"The Start menu shortcut could not be made, so the alerts keep PowerShell's name: {why}"
        )
        return False


def ps(script, check=True):
    r = subprocess.run(
        ["powershell", "-NoProfile", "-NonInteractive", "-Command", script],
        capture_output=True,
        text=True,
        timeout=120,
    )
    if check and r.returncode != 0:
        raise RuntimeError((r.stderr or r.stdout).strip()[-600:])
    return r.stdout.strip()


def answers(port=PORT):
    """The running server's /api/version, or None."""
    try:
        with urllib.request.urlopen(
            f"http://127.0.0.1:{port}/api/version", timeout=3
        ) as r:
            return json.loads(r.read().decode("utf-8"))
    except Exception:  # noqa: BLE001 - nothing answers
        return None


def holder_pids(port=PORT):
    out = ps(
        f"Get-NetTCPConnection -LocalPort {int(port)} -State Listen -ErrorAction SilentlyContinue | "
        "Select-Object -ExpandProperty OwningProcess -Unique",
        check=False,
    )
    return [int(x) for x in out.split() if x.isdigit()]


def task_state(task=TASK):
    out = ps(
        f"$t = Get-ScheduledTask -TaskName {ps_quote(task)} -ErrorAction SilentlyContinue; if ($t) {{ $t.State }}",
        check=False,
    )
    return out or None


def on():
    if os.name != "nt":
        print("The background mode is for Windows (Task Scheduler).")
        return 1
    v = answers()
    if v and not v.get("background"):
        print(
            f"A server already runs on port {PORT} in a terminal. Stop it there (Ctrl+C), then run this again: the "
            "background one takes over the same port."
        )
        return 1
    ps(register_script())
    if not v:
        ps(f"Start-ScheduledTask -TaskName {ps_quote(TASK)}")
        for _ in range(40):
            time.sleep(0.5)
            if answers():
                break
    ok = answers()
    signed = make_shortcut()
    print(
        f"The Cockpit runs in the background{' now' if ok else ''} and starts at every logon: http://localhost:{PORT}\n"
        + ("  alerts:   signed Nexus Cockpit (Start menu shortcut)\n" if signed else "")
        + f"  the log:  {LOG}\n"
        "  stop it:  npm run background:off"
    )
    if not ok:
        print(
            "It has not answered yet. npm run background:status shows the log's last lines."
        )
    return 0


def open_cockpit():
    """The shortcut's click: the server started first if it is down (by its task, else at once), then the Cockpit."""
    import webbrowser

    if not answers():
        if os.name == "nt" and task_state():
            ps(f"Start-ScheduledTask -TaskName {ps_quote(TASK)}", check=False)
        else:
            subprocess.Popen(
                [pythonw(), SERVER, str(PORT), "--background"],
                cwd=REPO,
                creationflags=getattr(subprocess, "DETACHED_PROCESS", 0),
            )
        for _ in range(40):
            if answers():
                break
            time.sleep(0.5)
    webbrowser.open(f"http://localhost:{PORT}")
    return 0


def close_tray():
    """The icon beside the clock (tools/tray.ps1) closes with the background server."""
    ps(
        "Get-CimInstance Win32_Process -Filter \"Name='powershell.exe'\" | Where-Object { $_.CommandLine -like '*tray.ps1*' } | "
        "ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }",
        check=False,
    )


def off():
    if os.name != "nt":
        return 0
    had = task_state()
    if had:
        ps(f"Unregister-ScheduledTask -TaskName {ps_quote(TASK)} -Confirm:$false")
    v = answers()
    stopped = False
    if v and v.get("background"):
        for pid in holder_pids():
            ps(
                f"Stop-Process -Id {pid} -Force -ErrorAction SilentlyContinue",
                check=False,
            )
            stopped = True
    elif v:
        print(
            f"The server on port {PORT} runs in a terminal, not in the background: it is left running."
        )
    if stopped:
        close_tray()
    print(
        (
            "The background server is stopped"
            if stopped
            else "No background server was running"
        )
        + (" and no longer starts at logon." if had else ".")
    )
    return 0


def last_lines(n=12):
    try:
        with open(LOG, encoding="utf-8") as f:
            rows = f.readlines()[-n:]
    except OSError:
        return []
    out = []
    for r in rows:
        try:
            j = json.loads(r)
            out.append(
                f"{j['ts'][11:19]}  {j['level'].ljust(5)}  {j['job'].ljust(9)} {j['msg']}"
            )
        except (ValueError, KeyError):
            out.append(r.rstrip())
    return out


def status():
    v = answers()
    state = task_state() if os.name == "nt" else None
    if v:
        how = "in the background" if v.get("background") else "in a terminal"
        up = round((time.time() * 1000 - v.get("started", time.time() * 1000)) / 60000)
        print(f"Running {how} on http://localhost:{PORT}, for {up} min.")
    else:
        print(f"Not running on port {PORT}.")
    print(f"Start at logon: {'on (task ' + state + ')' if state else 'off'}")
    print(f"Log file: {LOG}")
    lines = last_lines()
    if lines:
        print("Last lines:")
        for x in lines:
            print("  " + x)
    return 0


def follow():
    """The log as it grows, in the terminal's format (Ctrl+C to stop)."""
    print(f"Following {LOG} (Ctrl+C to stop)")
    for x in last_lines(20):
        print(x)
    try:
        with open(LOG, encoding="utf-8") as f:
            f.seek(0, os.SEEK_END)
            while True:
                r = f.readline()
                if not r:
                    time.sleep(1)
                    continue
                try:
                    j = json.loads(r)
                    print(
                        f"{j['ts'][11:19]}  {j['level'].ljust(5)}  {j['job'].ljust(9)} {j['msg']}",
                        flush=True,
                    )
                except (ValueError, KeyError):
                    print(r.rstrip(), flush=True)
    except KeyboardInterrupt:
        return 0
    except OSError as e:
        print(f"No log file yet: {e}")
        return 1


def main(argv=None):
    cmd = (argv or sys.argv[1:] or ["status"])[0]
    acts = {"on": on, "off": off, "status": status, "log": follow, "open": open_cockpit}
    if cmd not in acts:
        print(__doc__)
        return 2
    return acts[cmd]()


if __name__ == "__main__":
    sys.exit(main())
