"""A fresh clone, rehearsed from start to end on this computer, without touching the trader's desk.

    python cockpit/tools/rehearse.py                  from nothing (the first load: about two days, --hours 72)
    python cockpit/tools/rehearse.py --from SET       from a backup set (a folder nexus-backup-...)
    python cockpit/tools/rehearse.py --from newest    from the newest backup set of this desk
    options: --hours N (how long it may take to be ready, 3 by default), --keep (the folder stays), --port N

It does what a new computer does, in a folder of its own under the system's temporary folder: clones the repository's last
commit (never the work not committed), installs with `npm ci`, runs the doctor, restores the set when one is given, then
starts the server with that folder as its LOCALAPPDATA. Its history, its map, its backups, its lock and its data are its own:
the trader's server on 1111 and his history are never opened. No tray icon and no alert (NEXUS_TRAY=0, NEXUS_NOTIFY=0).

It passes when, within --hours:
  1. the desk is ready (/api/status `ready`: every market loaded, checked, mapped and current, the gate open),
  2. the history is current to the last minutes (the gap since the backup set filled by the keeper),
  3. the desk made its own first backup set, and that set checks (desk_backup's check of both files),
  4. every page answers.
One line a step with its time, the whole in rehearsal.log inside the folder. The exit code is 0 only when all pass.
(2026-12-09, the trader: "how shall I know if fresh clones will be a smooth transition to a functional platform, and if
the backup works fully and always gets up to date?")
"""

import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "cockpit", "server"))

# every program it starts runs without a window (CLAUDE.md, No window): the server's own then take none either (no_window.py)
NO_WINDOW = {"creationflags": 0x08000000} if os.name == "nt" else {}

PAGES = [
    "/",
    "/live",
    "/chart",
    "/reviews",
    "/backtest",
    "/forward",
    "/accounts",
    "/statistics",
    "/improve",
    "/help",
    "/settings",
]


class Rehearsal:
    def __init__(self, folder, port, say=print):
        self.folder = folder
        self.repo = os.path.join(folder, "repo")
        self.home = os.path.join(folder, "home")
        self.port = port
        self.t0 = time.monotonic()
        self.logf = open(os.path.join(folder, "rehearsal.log"), "a", encoding="utf-8")
        self._say = say
        self.server = None

    def say(self, text):
        line = f"{(time.monotonic() - self.t0) / 60:6.1f} min  {text}"
        self._say(line)
        self.logf.write(line + "\n")
        self.logf.flush()

    def env(self):
        e = dict(os.environ)
        for k in (
            "NEXUS_KRAKEN_DB",
            "NEXUS_JOURNAL_DIR",
            "NEXUS_SETUPS_FILE",
            "NEXUS_WARM",
            "NEXUS_FIRST_LOAD",
            "NEXUS_HISTORY",
        ):
            e.pop(k, None)  # the clone's own folders, never one this shell points at
        e.update(
            LOCALAPPDATA=self.home,
            NEXUS_TRAY="0",
            NEXUS_NOTIFY="0",
            PYTHONIOENCODING="utf-8",
        )
        return e

    def run(self, what, cmd, cwd=None, timeout=3600):
        t = time.monotonic()
        with open(
            os.path.join(self.folder, "commands.log"), "a", encoding="utf-8"
        ) as out:
            out.write(f"\n$ {' '.join(cmd)}\n")
            out.flush()
            code = subprocess.call(
                cmd,
                cwd=cwd or self.repo,
                env=self.env(),
                stdout=out,
                stderr=subprocess.STDOUT,
                timeout=timeout,
                shell=(os.name == "nt" and cmd[0] in ("npm", "npx")),
                **NO_WINDOW,
            )
        self.say(
            f"{what}: {'done' if code == 0 else f'failed (exit {code}), see commands.log'} in {time.monotonic() - t:.0f} s"
        )
        return code == 0

    def doctor(self):
        """The doctor, passed when every check is ok but the optional ones (OPTIONAL), each said."""
        t = time.monotonic()
        log = os.path.join(self.folder, "commands.log")
        with open(log, "a", encoding="utf-8") as out:
            out.write("\n$ npm run doctor\n")
            p = subprocess.run(
                ["npm", "run", "doctor"],
                cwd=self.repo,
                env=self.env(),
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=300,
                shell=(os.name == "nt"),
                **NO_WINDOW,
            )
            out.write(p.stdout + p.stderr)
        bad = doctor_problems(p.stdout)
        left = [n for n in OPTIONAL if f"todo  {n}" in p.stdout]
        if bad or (p.returncode != 0 and not left):
            self.say(f"the doctor: failed, {'. '.join(bad) or 'see commands.log'}")
            return False
        note = f", {' and '.join(left)} not set (optional)" if left else ""
        self.say(f"the doctor: every check ok{note} in {time.monotonic() - t:.0f} s")
        return True

    def status(self):
        with urllib.request.urlopen(
            f"http://127.0.0.1:{self.port}/api/status", timeout=20
        ) as r:
            return json.load(r)

    def start(self):
        out = open(os.path.join(self.folder, "server.log"), "a", encoding="utf-8")
        self.server = subprocess.Popen(
            [
                sys.executable,
                os.path.join("cockpit", "server", "server.py"),
                str(self.port),
            ],
            cwd=self.repo,
            env=self.env(),
            stdout=out,
            stderr=subprocess.STDOUT,
            **NO_WINDOW,
        )
        for _ in range(120):
            try:
                self.status()
                self.say(
                    f"the server answers on port {self.port} (pid {self.server.pid})"
                )
                return True
            except Exception:  # noqa: BLE001 - not up yet
                if self.server.poll() is not None:
                    break
                time.sleep(1)
        self.say("the server did not start, see server.log")
        return False

    def stop(self):
        if self.server and self.server.poll() is None:
            self.server.terminate()
            try:
                self.server.wait(30)
            except subprocess.TimeoutExpired:
                self.server.kill()
        # the server's own children (the first load, the map builder) end with it: stopped by their folder, never by name
        if os.name == "nt":
            ps = (
                "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine.Contains('"
                + self.folder.replace("'", "''")
                + "') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"
            )
            subprocess.call(["powershell", "-NoProfile", "-Command", ps], **NO_WINDOW)

    def wait_ready(self, hours):
        end = time.monotonic() + hours * 3600
        said = None
        while time.monotonic() < end:
            try:
                st = self.status()
            except Exception as e:  # noqa: BLE001 - a restart of the server, a slow answer
                st = {"headline": f"no answer ({e})", "ready": False}
            if st.get("headline") != said:
                said = st.get("headline")
                self.say(f"status: {said}")
            if st.get("ready"):
                return st
            time.sleep(30)
        return None

    def wait_backup(self, minutes=90):
        end = time.monotonic() + minutes * 60
        while time.monotonic() < end:
            row = next(
                (r for r in self.status().get("rows", []) if r["key"] == "backup"), None
            )
            if row and row["text"].startswith("Made"):
                self.say(f"backup: {row['text']}")
                return True
            if row and "failed" in row["text"]:
                self.say(f"backup: {row['text']}")
                return False
            time.sleep(20)
        self.say("backup: none made in time")
        return False

    def check_backup(self):
        sys.path.insert(0, os.path.join(self.repo, "cockpit", "server"))
        code = subprocess.call(
            [
                sys.executable,
                "-c",
                "import json,sys,desk_backup as B; s=B.sets(); bad=B.verify(s[0]['path']) if s else ['no set']; print(json.dumps({'set': s[0] if s else None, 'problems': bad}, default=str)); sys.exit(0 if not bad else 1)",
            ],
            cwd=os.path.join(self.repo, "cockpit", "server"),
            env=self.env(),
            stdout=open(os.path.join(self.folder, "backup-set.json"), "w"),
            **NO_WINDOW,
        )
        self.say(
            f"its own backup set is made and checked file by file: {'yes' if code == 0 else 'no'} (backup-set.json)"
        )
        return code == 0

    def pages(self):
        bad = []
        for p in PAGES:
            try:
                with urllib.request.urlopen(
                    f"http://127.0.0.1:{self.port}{p}", timeout=30
                ) as r:
                    if r.status != 200:
                        bad.append(f"{p} {r.status}")
            except Exception as e:  # noqa: BLE001
                bad.append(f"{p} {e}")
        self.say(
            "every page answers"
            if not bad
            else f"pages that did not answer: {', '.join(bad)}"
        )
        return not bad


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def newest_set():
    sys.path.insert(0, os.path.join(ROOT, "cockpit", "server"))
    import desk_backup

    s = desk_backup.sets()
    return s[0]["path"] if s else None


# the doctor's lines that may say "todo" on a rehearsal and still pass: the phone's topic is the trader's own choice, and
# the rehearsal never sends to a phone anyway
OPTIONAL = ("NEXUS_NTFY_TOPIC",)

USAGE = """npm run rehearse -- [--from SET|newest] [--hours H] [--port P] [--keep]

A fresh clone of the last commit in a temporary folder: npm ci, the doctor, the set restored, a second desk on a free
port until it is ready and current, every page answering, and its own backup made and checked. Never port 1111.
  --from SET     a backup set's folder, or newest for the newest beside the history. Without it, from nothing
  --hours H      how long the desk may take to be ready (3)
  --port P       the second desk's port (a free one)
  --keep         keep the temporary folder at the end"""


def no_copy_elsewhere(repo):
    """The restored settings name the trader's own folder for the extra copy: the rehearsal's desk never writes there
    (2026-12-09: its copy replaced the trader's in that folder). Its backups stay inside the rehearsal's folder."""
    p = os.path.join(repo, "cockpit", "data", "settings.json")
    with open(p, encoding="utf-8") as f:
        s = json.load(f)
    if s.get("backupCopyTo"):
        s["backupCopyTo"] = None
        with open(p, "w", encoding="utf-8") as f:
            json.dump(s, f, indent=2)


def doctor_problems(text):
    """The doctor's checks that failed, from its output: every "todo" line but the optional ones."""
    out = []
    for line in text.splitlines():
        if line.startswith("todo"):
            name = line[4:].strip().split(":", 1)[0]
            if name not in OPTIONAL:
                out.append(line.strip())
    return out


def main(argv):
    args = list(argv)
    if "--help" in args or "-h" in args:
        print(USAGE)
        return 0
    unknown = [
        a
        for a in args
        if a.startswith("-") and a not in ("--from", "--hours", "--port", "--keep")
    ]
    if unknown:
        print(f"not known: {' '.join(unknown)}\n\n{USAGE}")
        return 2

    def opt(name, default=None):
        if name in args:
            i = args.index(name)
            v = args[i + 1]
            del args[i : i + 2]
            return v
        return default

    src = opt("--from")
    hours = float(opt("--hours", "3"))
    port = int(opt("--port", "0")) or free_port()
    keep = "--keep" in args
    if src == "newest":
        src = newest_set()
        if not src:
            print(
                "no backup set on this desk yet: the desk makes the first once every market is ready"
            )
            return 2
    if port == 1111:
        print("1111 is the trader's server: the rehearsal takes another port")
        return 2
    folder = tempfile.mkdtemp(prefix="nexus-rehearsal-")
    r = Rehearsal(folder, port)
    r.say(
        f"a fresh clone in {folder}, {'from the backup set ' + src if src else 'from nothing'}"
    )
    ok = False
    try:
        ok = (
            r.run(
                "clone the last commit",
                ["git", "clone", "--quiet", "--no-hardlinks", ROOT, r.repo],
                cwd=folder,
            )
            and r.run(
                "install (npm ci)",
                ["npm", "ci", "--no-audit", "--no-fund"],
                timeout=1800,
            )
            and r.doctor()
        )
        if ok and src:
            ok = r.run(
                "restore the backup set",
                [
                    sys.executable,
                    os.path.join("cockpit", "tools", "kraken_history.py"),
                    "restore",
                    src,
                    "--yes",
                ],
                timeout=7200,
            )
        if (
            ok and src
        ):  # the trader's data came back with the set: his settings are the clone's
            got = os.path.isfile(
                os.path.join(r.repo, "cockpit", "data", "settings.json")
            )
            want = os.path.isfile(os.path.join(src, "desk-data", "settings.json"))
            if got:
                no_copy_elsewhere(r.repo)
            r.say(
                f"your data restored: {'yes' if got else 'no'}"
                if want
                else "the set holds no data of yours"
            )
            ok = got or not want
        if ok:
            ok = r.start()
        st = r.wait_ready(hours) if ok else None
        if ok and not st:
            r.say(f"not ready within {hours:g} hours")
            ok = False
        if ok:
            hist = next((x for x in st.get("rows", []) if x["key"] == "history"), {})
            r.say(f"ready. History: {hist.get('text')}")
            ok = hist.get("level") == "current"
            ok = r.pages() and ok
            ok = r.wait_backup() and r.check_backup() and ok
    finally:
        r.stop()
        r.say(
            "PASSED: a fresh clone reaches a ready desk and makes its own backup"
            if ok
            else "FAILED: see the lines above"
        )
        r.logf.close()
        last = os.path.join(tempfile.gettempdir(), "nexus-rehearsal-last.log")
        shutil.copyfile(os.path.join(folder, "rehearsal.log"), last)
        if not keep and ok:
            shutil.rmtree(
                folder, ignore_errors=True
            )  # about three times the history: kept only with --keep or a failure
        print(
            f"the log: {last}"
            + ("" if (ok and not keep) else f", the folder: {folder}")
        )
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
