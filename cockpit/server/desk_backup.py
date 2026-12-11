"""The desk's backup set: everything a fresh clone needs to start as this desk, of one moment, in one folder, with a record
of what it holds (2026-12-09, the trader: "a backup a fresh clone can start from, so it's way faster, and backups up to
date with the platform", then "everything the full platform needs to be complete and start, a professional clean backup").

A set is the folder nexus-backup-<UTC date>-<time> beside the history (kraken_history.default_backups()). It holds:
  kraken-history.sqlite   the history, checked with SQLite's quick check
  market-map.sqlite       the market map, checked the same way (left out when there is no map yet)
  desk-data/              the trader's own data: cockpit/data (settings, reviews, Backtest and Forward trades, accounts,
                          drawings, alerts, the Cockpit's own copies), less what builds itself again (the chart's candle
                          cache, the desk's alive stamp, files being written)
  setups.json             the setups the detector watches (cockpit/setups/setups.json)
  backup.json             when it was made, from which commit, how far each market reaches, which markets have their map,
                          and every file's size and SHA-256: a set is proven whole when made, when copied, before restored
Nothing secret is in it: the phone's alert topic lives in the environment (NEXUS_NTFY_TOPIC), never in a file.

Where the sets live: one beside the history (a bad file, an update gone wrong, a mistake: back in minutes), and a copy of
the newest in a folder the trader names in Settings (`backupCopyTo`: Google Drive, an outside drive, a share), for a
disk that dies or a laptop lost. The keeper copies each new set there, checks every file against the record, keeps the
newest there too, and waits for a drive that is not plugged in.

How a set is made, so a stop at any point leaves only whole sets:
  1. refused without room for both files and 5 GB more (the disk is never filled by a backup)
  2. both files are copied into <name>.part with SQLite's online backup in one step: one moment of each file, read while
     the keeper and the map builder go on writing
  3. each copy passes its check, then the record is written, then the folder takes its name
  4. only then the older sets go, down to `keep` (a set of before is never let go for one that failed)
A <name>.part left by a stop (the computer off, the server restarted) is removed by the next one. Nothing else in the
folder is ever removed: only folders of exactly that name.

The keeper (Keeper) makes the first set once the desk is ready, then one a week, and one at once when the trader asks
(POST /api/status/backup). It never makes one while the desk is not ready (a set of half a desk is not a desk to start
from). A try that fails is tried again an hour later. Its state is read by the status panel (row()).

A set is put back by `python cockpit/tools/kraken_history.py restore <set folder>` with the desk stopped: every file is
checked against the record first, nothing moves if one differs, and data already there is moved aside, never deleted.
`python cockpit/tools/kraken_history.py verify <set folder>` checks a set without moving anything.
"""

import datetime as dt
import hashlib
import json
import os
import re
import shutil
import sqlite3
import subprocess
import threading
import time

import clock
import clock as _clock  # the Keeper takes a clock of its own by the same name
import console_log
import desk_status
import history_keeper
import kraken_history as K
import market_map

SET_NAME = re.compile(
    r"^nexus-backup-\d{8}-\d{6}$"
)  # only these are ever let go, never a folder of the trader's
PART_NAME = re.compile(r"^nexus-backup-\d{8}-\d{6}\.part$")
HISTORY_FILE, MAP_FILE, RECORD_FILE = (
    "kraken-history.sqlite",
    "market-map.sqlite",
    "backup.json",
)
EVERY_MS = (
    7 * 86400000
)  # a set a week: a week of minutes is filled in minutes after a restore
RETRY_MS = 3600000  # a try that failed: again an hour later
LOOK_S = 600.0  # the keeper looks every ten minutes
ROOM_MARGIN = 5 * 10**9  # the room left on the disk after the copy, at least
STATE_FILE = "backup-state.json"
FORMAT = 2
DATA_DIR, SETUPS_FILE = "desk-data", "setups.json"
# what builds itself again or is being written: never in a set (the chart's candle cache fills from the history and Kraken)
DATA_SKIP = {
    "candles.sqlite",
    "candles.sqlite-wal",
    "candles.sqlite-shm",
    "desk-alive.json",
}
COCKPIT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

log = console_log.job("backup")


def default_dir():
    return K.default_backups()


def data_dir():
    """The trader's data folder, as shared.JOURNAL_DIR reads it (test_desk_backup holds them equal)."""
    return os.environ.get("NEXUS_JOURNAL_DIR") or os.path.join(COCKPIT, "data")


def setups_file():
    return os.environ.get("NEXUS_SETUPS_FILE") or os.path.join(
        COCKPIT, "setups", "setups.json"
    )


def copy_to():
    """The folder the trader named in Settings for a copy of the newest set, or None."""
    try:
        with open(os.path.join(data_dir(), "settings.json"), encoding="utf-8") as f:
            v = json.load(f).get("backupCopyTo")
    except (OSError, ValueError, AttributeError):
        return None
    return v if isinstance(v, str) and v.strip() else None


def _skip(name):
    return (
        name in DATA_SKIP
        or name.endswith((".tmp", ".lock", ".part"))
        or name.startswith("before-restore-")
    )


def _copy_data(src, dst):
    """The trader's data folder copied file by file: a SQLite file as one moment of it, the rest as it is. Returns the count."""
    n = 0
    for root, dirs, files in os.walk(src):
        dirs[:] = sorted(d for d in dirs if not _skip(d))
        rel = os.path.relpath(root, src)
        out = os.path.normpath(os.path.join(dst, rel))
        os.makedirs(out, exist_ok=True)
        for name in sorted(files):
            if _skip(name) or name.endswith(("-wal", "-shm", "-journal")):
                continue
            a, b = os.path.join(root, name), os.path.join(out, name)
            if name.endswith(".sqlite"):
                _copy(a, b)
            else:
                shutil.copy2(a, b)
            n += 1
    return n


def _sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(8 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _files(folder):
    """Every file of a set but its record: {path with forward slashes: {"bytes", "sha256"}}."""
    out = {}
    for root, _dirs, files in os.walk(folder):
        for name in files:
            p = os.path.join(root, name)
            rel = os.path.relpath(p, folder).replace(os.sep, "/")
            if rel == RECORD_FILE:
                continue
            out[rel] = {"bytes": os.path.getsize(p), "sha256": _sha256(p)}
    return out


def _commit():
    try:
        return (
            subprocess.run(
                ["git", "rev-parse", "--short", "HEAD"],
                cwd=COCKPIT,
                capture_output=True,
                text=True,
                timeout=20,
            ).stdout.strip()
            or None
        )
    except (OSError, subprocess.SubprocessError):
        return None


def verify(path):
    """What is wrong with a set, [] when every file of its record is there with its size and its SHA-256. A set of the
    first format (no list of files) has its two SQLite files checked instead."""
    try:
        with open(os.path.join(path, RECORD_FILE), encoding="utf-8") as f:
            rec = json.load(f)
    except (OSError, ValueError) as e:
        return [f"no readable {RECORD_FILE} ({e})"]
    files = rec.get("files")
    if not isinstance(files, dict):
        out = []
        for part in ("history", "map"):
            if rec.get(part):
                got = K._check_copy(os.path.join(path, rec[part]["file"]))
                if got != "ok":
                    out.append(f"{rec[part]['file']}: {got}")
        return out
    out = []
    for rel, want in sorted(files.items()):
        p = os.path.join(path, *rel.split("/"))
        if not os.path.isfile(p):
            out.append(f"{rel} is missing")
        elif os.path.getsize(p) != want.get("bytes"):
            out.append(
                f"{rel} has {os.path.getsize(p)} bytes, the record says {want.get('bytes')}"
            )
        elif _sha256(p) != want.get("sha256"):
            out.append(f"{rel} differs from the record (SHA-256)")
    return out


def _size(path):
    return sum(
        os.path.getsize(path + s) for s in ("", "-wal") if os.path.exists(path + s)
    )


def _copy(src, dst):
    """One moment of the SQLite file src, copied to dst in one step and checked. Raises when the copy is not whole."""
    s = sqlite3.connect(f"file:{os.path.abspath(src)}?mode=ro", uri=True, timeout=120)
    try:
        d = sqlite3.connect(dst)
        try:
            s.backup(
                d
            )  # one step: in WAL mode a read of one moment, never blocking a writer
            d.execute("PRAGMA journal_mode=DELETE")  # a plain file: nothing beside it
        finally:
            d.close()
    finally:
        s.close()
    with open(dst, "rb+") as f:
        os.fsync(f.fileno())
    got = K._check_copy(dst)
    if got != "ok":
        raise RuntimeError(
            f"the copy of {os.path.basename(src)} failed its check: {got}"
        )


def _read(path, sql):
    c = sqlite3.connect(f"file:{os.path.abspath(path)}?mode=ro", uri=True)
    try:
        return c.execute(sql).fetchall()
    finally:
        c.close()


def sets(folder=None):
    """The whole sets in folder, newest first: [{"path", "made", "record"}]. A folder with no readable record is not one."""
    folder = folder or default_dir()
    out = []
    try:
        names = os.listdir(folder)
    except OSError:
        return out
    for name in names:
        if not SET_NAME.match(name):
            continue
        p = os.path.join(folder, name)
        try:
            with open(os.path.join(p, RECORD_FILE), encoding="utf-8") as f:
                rec = json.load(f)
        except (OSError, ValueError):
            continue
        if isinstance(rec, dict) and isinstance(rec.get("made"), int):
            out.append({"path": p, "made": rec["made"], "record": rec})
    return sorted(out, key=lambda x: x["made"], reverse=True)


def make(
    folder=None,
    keep=1,
    now_ms=None,
    hist=None,
    mapdb=None,
    free=None,
    say=None,
    data=None,
    setups=None,
):
    """One whole set (the module's text says how). Returns {"path", "record"}. Raises RuntimeError with one plain sentence.
    One at a time in a folder: the desk's keeper and the command line never make two at once (one would take the other's
    .part for a stop's leftover)."""
    folder = os.path.abspath(folder or default_dir())
    os.makedirs(folder, exist_ok=True)
    lock = history_keeper.take_lock(os.path.join(folder, ".backup.lock"))
    if lock is None:
        raise RuntimeError("no backup: another backup is being made in this folder")
    try:
        return _make(folder, keep, now_ms, hist, mapdb, free, say, data, setups)
    finally:
        lock.close()


def _make(folder, keep, now_ms, hist, mapdb, free, say, data=None, setups=None):
    say = say or (lambda m: None)
    data = data or data_dir()
    setups = setups or setups_file()
    hist = hist or K.default_db()
    mapdb = mapdb or market_map.default_db()
    now_ms = now_ms or clock.now_ms()
    try:
        has = _read(hist, "SELECT 1 FROM m1 LIMIT 1")
    except sqlite3.Error as e:
        raise RuntimeError(f"no backup: the history cannot be read ({e})") from e
    if not has:
        raise RuntimeError("no backup: the history holds no candles")
    with_map = os.path.exists(mapdb)
    os.makedirs(folder, exist_ok=True)
    need = _size(hist) + (_size(mapdb) if with_map else 0) + ROOM_MARGIN
    room = (free or shutil.disk_usage)(folder).free
    if room < need:
        raise RuntimeError(
            f"no backup: {folder} has {room / 1e9:.1f} GB free, the backup needs {need / 1e9:.1f} GB with 5 GB to spare"
        )
    for name in os.listdir(
        folder
    ):  # what a stop left: only folders of the backup's own name
        if PART_NAME.match(name):
            shutil.rmtree(os.path.join(folder, name), ignore_errors=True)
    # its moment to the second, in UTC: a second set in the same second (the trader's button as the week's set starts) takes
    # the next second, never the other's name
    t = now_ms // 1000
    while True:
        name = "nexus-backup-" + time.strftime("%Y%m%d-%H%M%S", time.gmtime(t))
        final, part = os.path.join(folder, name), os.path.join(folder, name + ".part")
        if not os.path.exists(final) and not os.path.exists(part):
            break
        t += 1
    os.makedirs(part)
    try:
        say("copying the history")
        _copy(hist, os.path.join(part, HISTORY_FILE))
        ends = {
            c: int(t)
            for c, t in _read(
                os.path.join(part, HISTORY_FILE),
                "SELECT pair, MAX(t1) FROM span GROUP BY pair",
            )
        }
        mapped = []
        if with_map:
            say("copying the market map")
            _copy(mapdb, os.path.join(part, MAP_FILE))
            try:
                mapped = sorted(
                    r[0]
                    for r in _read(
                        os.path.join(part, MAP_FILE), "SELECT DISTINCT coin FROM built"
                    )
                )
            except sqlite3.Error:
                mapped = []
        say("copying your data")
        n_data = (
            _copy_data(data, os.path.join(part, DATA_DIR)) if os.path.isdir(data) else 0
        )
        if os.path.isfile(setups):
            shutil.copy2(setups, os.path.join(part, SETUPS_FILE))
        say("checking every file")
        files = _files(part)
        record = {
            "format": FORMAT,
            "made": now_ms,
            "commit": _commit(),
            "data": {
                "folder": DATA_DIR,
                "files": n_data,
                "bytes": sum(
                    v["bytes"] for k, v in files.items() if k.startswith(DATA_DIR + "/")
                ),
            },
            "setups": SETUPS_FILE if os.path.isfile(setups) else None,
            "files": files,
            "history": {
                "file": HISTORY_FILE,
                "bytes": os.path.getsize(os.path.join(part, HISTORY_FILE)),
                "ends": ends,
            },
            "map": {
                "file": MAP_FILE,
                "bytes": os.path.getsize(os.path.join(part, MAP_FILE)),
                "markets": mapped,
            }
            if with_map
            else None,
        }
        with open(os.path.join(part, RECORD_FILE), "w", encoding="utf-8") as f:
            json.dump(record, f)
            f.flush()
            os.fsync(f.fileno())
        os.rename(part, final)
    except BaseException:
        shutil.rmtree(part, ignore_errors=True)
        raise
    for old in sets(folder)[max(1, keep) :]:  # the new one is the newest: never let go
        if os.path.normcase(old["path"]) != os.path.normcase(final):
            shutil.rmtree(old["path"], ignore_errors=True)
    return {"path": final, "record": record}


def copy_set(src, dest, keep=1, free=None):
    """The set src copied whole into the folder dest, checked file by file against its record, then named.
    Returns the copy's path. Raises RuntimeError with one plain sentence. The older sets there go down to `keep`, and only
    folders of a set's exact name: nothing else in dest is ever touched."""
    try:
        os.makedirs(dest, exist_ok=True)
    except OSError as e:
        raise RuntimeError(f"{dest} cannot be reached ({e.strerror or e})") from e
    lock = history_keeper.take_lock(os.path.join(dest, ".backup.lock"))
    if lock is None:
        raise RuntimeError(f"another copy is being made in {dest}")
    try:
        name = os.path.basename(os.path.normpath(src))
        final, part = os.path.join(dest, name), os.path.join(dest, name + ".part")
        if os.path.isdir(final) and not verify(final):
            return final  # already there and whole
        need = (
            sum(
                os.path.getsize(os.path.join(r, f))
                for r, _d, fs in os.walk(src)
                for f in fs
            )
            + ROOM_MARGIN
        )
        room = (free or shutil.disk_usage)(dest).free
        if room < need:
            raise RuntimeError(
                f"{dest} has {room / 1e9:.1f} GB free, the copy needs {need / 1e9:.1f} GB with 5 GB to spare"
            )
        for n in os.listdir(dest):
            if PART_NAME.match(n):
                shutil.rmtree(os.path.join(dest, n), ignore_errors=True)
        try:
            shutil.copytree(src, part)
            bad = verify(part)
            if bad:
                raise RuntimeError(f"the copy in {dest} failed its check: {bad[0]}")
            if os.path.isdir(final):  # a copy of before that was not whole
                shutil.rmtree(final, ignore_errors=True)
            os.rename(part, final)
        except OSError as e:
            raise RuntimeError(f"the copy to {dest} stopped: {e.strerror or e}") from e
        finally:
            if os.path.isdir(part):
                shutil.rmtree(part, ignore_errors=True)
        # the set just copied stays, and keep - 1 others, newest first: a set of a later name that is not this desk's (a
        # rehearsal's, 2026-12-09) never pushes the trader's own copy out, nor stays beside it
        others = [
            s
            for s in sets(dest)
            if os.path.normcase(s["path"]) != os.path.normcase(final)
        ]
        for old in others[max(1, keep) - 1 :]:
            shutil.rmtree(old["path"], ignore_errors=True)
        return final
    finally:
        lock.close()


def drop_data(folder=None):
    """The trader deleted everything personal (Settings): the data and the setups taken out of every set here and in the
    copy's folder, each record written again without them, so the sets still check. Returns the sets changed."""
    done = []
    for where in [folder or default_dir()] + ([copy_to()] if copy_to() else []):
        for s in sets(where):
            rec = s["record"]
            for n in (DATA_DIR, SETUPS_FILE):
                p = os.path.join(s["path"], n)
                if os.path.isdir(p):
                    shutil.rmtree(p, ignore_errors=True)
                elif os.path.isfile(p):
                    os.remove(p)
            if isinstance(rec.get("files"), dict):
                rec["files"] = {
                    k: v
                    for k, v in rec["files"].items()
                    if not (k.startswith(DATA_DIR + "/") or k == SETUPS_FILE)
                }
            rec["data"], rec["setups"] = None, None
            with open(os.path.join(s["path"], RECORD_FILE), "w", encoding="utf-8") as f:
                json.dump(rec, f)
            done.append(s["path"])
    return done


# ---------------------------------------------------------------- the keeper
class Keeper(threading.Thread):
    """Makes a set when the desk is ready and the newest is a week old or missing, or when the trader asks."""

    def __init__(
        self,
        ready,
        folder=None,
        clock=None,
        maker=None,
        every=LOOK_S,
        copy_dest=None,
        copier=None,
    ):
        super().__init__(daemon=True, name="desk-backup")
        self.ready, self.folder = ready, folder
        self.copy_dest = copy_dest or copy_to
        self.copier = copier or copy_set
        self.clock = clock or _clock.now_ms
        self.maker = maker or make
        self.every = every
        self.asked = threading.Event()
        self._halt = threading.Event()
        self._wake = threading.Event()
        self.lock = threading.Lock()
        self.state = {
            "running": False,
            "step": None,
            "startedAt": None,
            "lastTry": None,
            "lastError": None,
            "nextTry": None,
            "copiedAt": None,
            "copyPath": None,
            "copyError": None,
            "copyNextTry": None,
            "copyWaits": None,
        }
        self.state.update(self._load())

    def _path(self):
        return os.path.join(self.folder or default_dir(), STATE_FILE)

    def _load(self):
        try:
            with open(self._path(), encoding="utf-8") as f:
                got = json.load(f)
            return {k: got.get(k) for k in SAVED}
        except (OSError, ValueError):
            return {}

    def _save(self):
        try:
            os.makedirs(os.path.dirname(self._path()), exist_ok=True)
            with open(self._path(), "w", encoding="utf-8") as f:
                json.dump({k: self.state[k] for k in SAVED}, f)
        except OSError:
            pass

    def snapshot(self):
        with self.lock:
            return dict(self.state)

    def due(self, now):
        """Why a set is due now, or None."""
        last = sets(self.folder)
        if self.asked.is_set():
            return "asked"
        nxt = self.state.get("nextTry")
        if nxt and now < nxt:
            return None
        if not last:
            return "none yet"
        return "a week since the last" if now - last[0]["made"] >= EVERY_MS else None

    def once(self):
        now = self.clock()
        why = self.due(now)
        if not why or not self.ready():
            return None
        self.asked.clear()
        with self.lock:
            self.state.update(running=True, step="history", startedAt=now)

        def say(m):
            step = next(
                (
                    v
                    for k, v in (
                        ("map", "map"),
                        ("data", "data"),
                        ("checking", "check"),
                    )
                    if k in m
                ),
                "history",
            )
            with self.lock:
                self.state["step"] = step

        log(f"a backup starts ({why})")
        try:
            got = self.maker(folder=self.folder, now_ms=now, say=say)
            with self.lock:
                self.state.update(lastTry=now, lastError=None, nextTry=None)
            log(f"a backup is made: {got['path']}")
            return got
        except Exception as e:  # noqa: BLE001 - said, and tried again an hour later
            with self.lock:
                self.state.update(
                    lastTry=now, lastError=str(e)[:300], nextTry=now + RETRY_MS
                )
            log(f"the backup failed: {e}")
            return None
        finally:
            with self.lock:
                self.state.update(running=False, step=None, startedAt=None)
            self._save()

    def copy_once(self):
        """The newest set copied to the folder the trader named, when it is not there yet. A drive not plugged in is waited
        for (looked at again every ten minutes), a copy that failed is tried again an hour later."""
        dest = self.copy_dest()
        last = sets(self.folder)
        if not dest or not last:
            with self.lock:
                self.state["copyWaits"] = None
            return None
        now = self.clock()
        name = os.path.basename(last[0]["path"])
        there = os.path.join(dest, name)
        if os.path.isdir(there) and os.path.normcase(
            self.state.get("copyPath") or ""
        ) == os.path.normcase(there):
            return there  # copied and checked before
        if (self.state.get("copyNextTry") or 0) > now and self.state.get("copyError"):
            return None
        root = os.path.splitdrive(os.path.abspath(dest))[0] + os.sep
        if not os.path.isdir(dest) and not os.path.isdir(root):
            with self.lock:
                self.state["copyWaits"] = dest
            return None
        with self.lock:
            self.state.update(running=True, step="copy", startedAt=now, copyWaits=None)
        log(f"the backup is copied to {dest}")
        try:
            got = self.copier(last[0]["path"], dest)
            with self.lock:
                self.state.update(
                    copiedAt=self.clock(),
                    copyPath=got,
                    copyError=None,
                    copyNextTry=None,
                )
            log(f"the backup is copied and checked: {got}")
            return got
        except Exception as e:  # noqa: BLE001 - said, and tried again an hour later
            with self.lock:
                self.state.update(copyError=str(e)[:300], copyNextTry=now + RETRY_MS)
            log(f"the copy of the backup failed: {e}")
            return None
        finally:
            with self.lock:
                self.state.update(running=False, step=None, startedAt=None)
            self._save()

    def ask(self):
        self.asked.set()
        self._wake.set()

    def wake(self):
        """Look now (the trader named another folder for the copy)."""
        with self.lock:
            self.state.update(copyNextTry=None, copyError=None)
        self._wake.set()

    def run(self):
        while not self._halt.is_set():
            self.once()
            self.copy_once()
            self._wake.wait(self.every)
            self._wake.clear()

    def stop(self):
        self._halt.set()
        self._wake.set()


SAVED = (
    "lastTry",
    "lastError",
    "nextTry",
    "copiedAt",
    "copyPath",
    "copyError",
    "copyNextTry",
)
KEEPER = None


def start(ready):
    global KEEPER
    if KEEPER is None:
        KEEPER = Keeper(ready)
        KEEPER.start()
    return KEEPER


# ---------------------------------------------------------------- the status panel's row
def row(now, keeper=None, folder=None, ready=True):
    """(level, text, at) of the panel's Backup row: the last set and what it holds, the next one, a try under way or one
    that failed. Every date read from the set's record or the keeper's state, never guessed."""
    k = keeper if keeper is not None else KEEPER
    if k is None:
        # a probe, a test, a second server: it makes none and never reads the desk's backups folder (2026-12-09: a test
        # server listed the trader's own sets)
        return (
            "current",
            "None here. Only the desk that keeps the history makes backups.",
            now,
        )
    st = k.snapshot()
    last = sets(folder)
    if st.get("running"):
        if st.get("step") == "copy":
            return (
                "working",
                f"Copying the backup to {k.copy_dest()} and checking it, started {desk_status.when(st['startedAt'], now)}.",
                st["startedAt"],
            )
        part = STEP_WORDS.get(st.get("step"), "the history")
        return (
            "working",
            f"Making a backup now: {part}, started {desk_status.when(st['startedAt'], now)}.",
            st["startedAt"],
        )
    head = ""
    if last:
        rec = last[0]["record"]
        ends = [e for e in ((rec.get("history") or {}).get("ends") or {}).values() if e]
        size = sum((rec.get(p) or {}).get("bytes", 0) for p in ("history", "map"))
        reach = (
            f", every market to {desk_status.when(min(ends) - K.MIN, now)}"
            if ends
            else ""
        )
        nomap = "" if rec.get("map") else " It holds no market map."
        holds = (
            " It holds the history, the market map, your data and your setups."
            if rec.get("data") and rec.get("map")
            else ""
        )
        size = (
            sum(v.get("bytes", 0) for v in rec["files"].values())
            if isinstance(rec.get("files"), dict)
            else size
        )
        head = f"Made {desk_status.when(last[0]['made'], now)}{reach}, {size / 1e9:.1f} GB, in {last[0]['path']}.{holds}{nomap}"
        head += _copy_words(st, k, last[0], now)
    err, nxt = st.get("lastError"), st.get("nextTry")
    if err and (not last or (st.get("lastTry") or 0) > last[0]["made"]):
        tail = f" The next try is at {desk_status.when(nxt, now)}." if nxt else ""
        lead = f"{head} " if head else ""
        return (
            "working",
            f"{lead}The last try failed at {desk_status.when(st['lastTry'], now)}: {err.removeprefix('no backup: ')}.{tail}",
            st["lastTry"],
        )
    if not last:
        return (
            "working",
            "None yet. The first is made when the desk is ready."
            if not ready
            else "None yet. The first is being made.",
            now,
        )
    level = "working" if (st.get("copyError") or st.get("copyWaits")) else "current"
    if not ready:
        return (
            level,
            f"{head} The next is made when the desk is ready again.",
            last[0]["made"],
        )
    return (
        level,
        f"{head} The next on {desk_status.when(last[0]['made'] + EVERY_MS, now)}.",
        last[0]["made"],
    )


STEP_WORDS = {
    "history": "the history",
    "map": "the market map",
    "data": "your data",
    "check": "checking every file",
}


def _copy_words(st, k, newest, now):
    """The sentence of the copy: there and checked, waited for, failed, or none named."""
    dest = k.copy_dest() if k is not None else copy_to()
    if k is None:
        return ""
    if not dest:
        return " No copy elsewhere: name a folder in Settings, Your data, Backups (Google Drive or an outside drive)."
    if st.get("copyWaits"):
        return f" The copy waits for {dest}: plug in its drive."
    if st.get("copyError"):
        nxt = (
            f" The next try is at {desk_status.when(st['copyNextTry'], now)}."
            if st.get("copyNextTry")
            else ""
        )
        return f" The copy to {dest} failed: {st['copyError']}.{nxt}"
    there = os.path.join(dest, os.path.basename(newest["path"]))
    if st.get("copiedAt") and os.path.normcase(
        st.get("copyPath") or ""
    ) == os.path.normcase(there):
        return f" A copy checked file by file is in {dest}, made {desk_status.when(st['copiedAt'], now)}."
    return f" It is copied to {dest} next."


# ---------------------------------------------------------------- the Backups card of Settings
def facts(now, keeper=None, folder=None, ready=True):
    """The Backups card's facts, one a line (2026-12-09, the trader did not like one long sentence): {"makes", "copyTo",
    "rows": [{"key", "name", "text", "level"}]}. Each fact once, each date read from a set's record or the keeper's state.
    A server that makes no backups never reads the backups folder."""
    k = keeper if keeper is not None else KEEPER
    if k is None:
        return {
            "makes": False,
            "canMake": False,
            "copyTo": None,
            "rows": [],
            "text": "None here. Only the desk that keeps the history makes backups.",
        }
    st = k.snapshot()
    last = sets(folder)
    rows = []

    def W(
        ms, now_ms
    ):  # a time of today says so: "today 21:04", never a bare 21:04 that names no day
        t = desk_status.when(ms, now_ms)
        return f"today {t}" if len(t) == 5 else t

    def add(key, name, text, level="current"):
        rows.append({"key": key, "name": name, "text": text, "level": level})

    if st.get("running") and st.get("step") != "copy":
        add(
            "last",
            "Last backup",
            f"Making one now: {STEP_WORDS.get(st.get('step'), 'the history')}, started {W(st['startedAt'], now)}.",
            "working",
        )
    elif last:
        rec = last[0]["record"]
        ends = [e for e in ((rec.get("history") or {}).get("ends") or {}).values() if e]
        size = (
            sum(v.get("bytes", 0) for v in rec["files"].values())
            if isinstance(rec.get("files"), dict)
            else sum((rec.get(p) or {}).get("bytes", 0) for p in ("history", "map"))
        )
        reach = f" Every market to {W(min(ends) - K.MIN, now)}." if ends else ""
        add(
            "last",
            "Last backup",
            f"{W(last[0]['made'], now)[:1].upper()}{W(last[0]['made'], now)[1:]}.{reach} {size / 1e9:.1f} GB.",
        )
    else:
        add(
            "last",
            "Last backup",
            "None yet."
            if ready
            else "None yet. The first is made when every market is ready.",
            "working",
        )
    add("where", "Kept in", os.path.abspath(folder or default_dir()))
    err, nxt = st.get("lastError"), st.get("nextTry")
    if err and (not last or (st.get("lastTry") or 0) > last[0]["made"]):
        add(
            "next",
            "Next backup",
            f"The last try failed at {W(st['lastTry'], now)}: {err.removeprefix('no backup: ')}. The next try is at {W(nxt, now)}."
            if nxt
            else f"The last try failed: {err.removeprefix('no backup: ')}.",
            "working",
        )
    elif not last:
        add("next", "Next backup", "Now." if ready else "When every market is ready.")
    elif not ready:
        add("next", "Next backup", "When every market is ready again.")
    else:
        # always its weekday and its date: "Wed 21:30" read like the Wednesday of the last one (2026-12-11)
        nt = dt.datetime.fromtimestamp(
            (last[0]["made"] + EVERY_MS) / 1000, desk_status.BERLIN
        )
        add(
            "next",
            "Next backup",
            f"{nt.strftime('%a')} {nt.day} {nt.strftime('%b %H:%M')}.",
        )
    dest = k.copy_dest()
    if not dest:
        add(
            "copy",
            "Extra copy",
            "None. A copy in your Google Drive folder survives a lost laptop.",
        )
    elif st.get("running") and st.get("step") == "copy":
        add(
            "copy",
            "Extra copy",
            f"{dest}: copying the newest backup now, started {W(st['startedAt'], now)}.",
            "working",
        )
    elif st.get("copyWaits"):
        add(
            "copy",
            "Extra copy",
            f"{dest}: waiting for the folder. Connect its drive or start Google Drive.",
            "working",
        )
    elif st.get("copyError"):
        when_next = (
            f" The next try is at {W(st['copyNextTry'], now)}."
            if st.get("copyNextTry")
            else ""
        )
        add(
            "copy",
            "Extra copy",
            f"{dest}: the copy failed: {st['copyError']}.{when_next}",
            "working",
        )
    elif (
        last
        and st.get("copiedAt")
        and os.path.normcase(st.get("copyPath") or "")
        == os.path.normcase(os.path.join(dest, os.path.basename(last[0]["path"])))
    ):
        add(
            "copy",
            "Extra copy",
            f"{dest}. The last backup is there, checked file by file {W(st['copiedAt'], now)}.",
        )
    else:
        add(
            "copy",
            "Extra copy",
            f"{dest}: the last backup is copied there next."
            if last
            else f"{dest}: the first backup is copied there once it is made.",
        )
    # the card's Make a backup now: only when it can act, the desk ready and no backup or copy under way
    can = bool(ready and not st.get("running"))
    return {"makes": True, "canMake": can, "copyTo": dest, "rows": rows}
