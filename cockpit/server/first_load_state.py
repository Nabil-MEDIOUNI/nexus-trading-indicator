"""What the server knows of the first load of the history (tools/first_load.py, PLATFORM-READY.md block D): the job's state
file, whether the job runs, which markets it has finished, and starting it, detached, when the history is missing.

The job is a process of its own. It holds a lock file beside the history while it runs, so "it runs" is a question to that
lock, never to a process id. Until the job says done, a market it has not finished is the job's alone: the history
keeper does not fill it, the candle warmer leaves it, and the map refresher waits (one writer for each market)."""

import os
import subprocess
import sys
import time

import clock
import console_log
import desk_status
import history_keeper
import kraken_history

JOB = "first-load"
TOOL = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "tools",
    "first_load.py",
)
READ_EVERY_S = 5.0  # the keeper and the warmer ask for every market: the file is read again at most this often
_cache = {"at": -1e18, "path": None, "state": None}


def state_path():
    return os.path.join(desk_status.jobs_dir(), f"{JOB}.json")


def lock_path():
    """Beside the history: one job at a time for one history file."""
    return kraken_history.default_db() + ".first-load.lock"


def pause_path():
    """The trader's pause, a file beside the job's state: the job reads it each second and pauses at its next call."""
    return os.path.join(desk_status.jobs_dir(), f"{JOB}.pause")


def pause_asked():
    return os.path.exists(pause_path())


def set_paused(paused, now_ms=None, starter=None):
    """The page's one button (PLATFORM-READY.md block D): pause the first load, or let it go on. A paused job ends at its
    next call to Kraken and writes "paused"; nothing starts it again until the trader resumes it. A job that does not run
    is marked paused at once. Resume starts the job again where the data ends (only where the server starts it by
    itself: never in a test or on a probe). Returns {"paused", "running"}."""
    now = clock.now_ms() if now_ms is None else now_ms
    s = read(fresh=True)
    if paused:
        if s and s.get("state") == "done":
            return {"paused": False, "running": False, "why": "the first load is done"}
        os.makedirs(os.path.dirname(pause_path()), exist_ok=True)
        with open(pause_path(), "w", encoding="utf-8") as f:
            f.write(str(now))
        if not running():
            base = (
                dict(s)
                if s
                else {
                    "job": JOB,
                    "pid": None,
                    "startedAt": now,
                    "done": 0,
                    "total": len(kraken_history.PAIRS),
                    "markets": {},
                }
            )
            base.update(
                state="paused",
                reason=None,
                updatedAt=now,
                current=None,
                eta=None,
                pace=None,
            )
            base.setdefault("step", None)
            desk_status.write_job(base)
    else:
        try:
            os.remove(pause_path())
        except FileNotFoundError:
            pass
        if s and s.get("state") == "paused" and not running():
            desk_status.write_job(dict(s, state="running", updatedAt=now))
            if enabled():
                (starter or start)()
    _cache.update(at=-1e18)
    return {"paused": bool(paused), "running": running()}


def enabled():
    """The server starts the job by itself unless NEXUS_FIRST_LOAD=0, NEXUS_WARM=0 (no background work) or NEXUS_HISTORY=0
    (no history at all, the tests). The test fixtures set NEXUS_FIRST_LOAD=0, a probe server runs with NEXUS_WARM=0."""
    return not any(
        os.environ.get(k) == "0"
        for k in ("NEXUS_FIRST_LOAD", "NEXUS_WARM", "NEXUS_HISTORY")
    )


def read(fresh=False):
    """The job's state file, or None. Read again at most every READ_EVERY_S seconds unless fresh."""
    path = state_path()
    now = time.monotonic()
    if not fresh and _cache["path"] == path and now - _cache["at"] < READ_EVERY_S:
        return _cache["state"]
    got = None
    for j in desk_status.read_jobs(os.path.dirname(path)):
        if j.get("job") == JOB:
            got = j
    _cache.update(at=now, path=path, state=got)
    return got


def running():
    """True while a job holds the lock. The lock is let go by the system when the job ends, however it ends."""
    f = history_keeper.take_lock(lock_path())
    if f is None:
        return True
    f.close()
    return False


def in_progress(state=None):
    """The job has begun and not said done: its markets not finished are its own."""
    s = read() if state is None else state
    return bool(s) and s.get("state") != "done"


def loaded(coin, state=None):
    """False for a market the first load has not finished while it is in progress: the keeper and the warmer leave it."""
    s = read() if state is None else state
    if not in_progress(s):
        return True
    return bool(((s.get("markets") or {}).get(coin) or {}).get("done"))


def not_loaded(coin):
    return not loaded(coin)


def wanted(local, state=None, coins=None, maps=None):
    """Why the job should run, in one plain sentence, or None. No history file, a market with no candle at all that the
    job has not already been through, a job that began and did not end (killed, a break, a full disk), or a market with no
    market map (a history restored without its map): maps is the set of markets whose map is built (None: not read)."""
    s = read(fresh=True) if state is None else state
    if s and s.get("state") == "paused":
        return None  # the trader paused it: only his word starts it again
    if local is None:
        return "there is no history on this computer yet"
    if s and s.get("state") != "done":
        return "the first load began and has not ended"
    seen = (s or {}).get("markets") or {}
    empty = [
        c
        for c in (coins or kraken_history.PAIRS)
        if c not in seen and local.covered_until(c) is None
    ]
    if empty:
        return f"{len(empty)} markets have no candle yet ({', '.join(empty[:5])})"
    if maps is not None:
        unmapped = [c for c in (coins or kraken_history.PAIRS) if c not in maps]
        if unmapped:
            return f"{len(unmapped)} markets have no market map yet ({', '.join(unmapped[:5])})"
    return None


def built_maps():
    """The markets whose map is built, read from the map itself (None when it cannot be read)."""
    import sqlite3

    import market_map

    path = market_map.default_db()
    if not os.path.exists(path):
        return set()
    try:
        # opened, read and closed each time: a handle kept open would hold the file on Windows (a restore could not move
        # it) and one more would be left at every look of the page
        db = sqlite3.connect(f"file:{path}?mode=ro", uri=True, timeout=5)
        try:
            return {r[0] for r in db.execute("SELECT DISTINCT coin FROM built")}
        finally:
            db.close()
    except sqlite3.Error:  # not read (a file being written for the first time): no market counts as missing
        return None


def desk_ready(local, state=None, maps=None):
    """The desk is ready, every page open, once every market is in, checked and mapped (2026-12-09, the trader: "the
    platform is only usable when all markets are ready"): no first load begun and not done (running, paused or stopped),
    and nothing left that would start one. A server that never starts the job (a test, a probe) is ready unless a job
    file says a load is under way."""
    s = read(fresh=True) if state is None else state
    if in_progress(s):
        return False
    return not (enabled() and wanted(local, s, maps=maps))


def command(args=("run",)):
    return [sys.executable, TOOL, *args]


def start(cmd=None, popen=subprocess.Popen):
    """The job, detached: it outlives the server, the terminal and the browser. Its own log is its file
    (console_log.log_file("first-load.log")), and what it cannot log (a crash at its start) goes to a file beside it."""
    cmd = cmd or command()
    err_path = console_log.log_file("first-load.stderr.log")
    os.makedirs(os.path.dirname(err_path), exist_ok=True)
    err = open(err_path, "ab")
    kw = dict(
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=err,
        close_fds=True,
        cwd=os.path.dirname(os.path.dirname(TOOL)),
    )
    try:
        if os.name == "nt":
            base = subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP
            try:  # out of the server's job object too, where Windows allows it
                return popen(
                    cmd, creationflags=base | subprocess.CREATE_BREAKAWAY_FROM_JOB, **kw
                )
            except OSError:
                return popen(cmd, creationflags=base, **kw)
        return popen(cmd, start_new_session=True, **kw)
    finally:
        err.close()


def ensure_started(local, log=None, starter=None):
    """Starts the job when it is wanted and not running. Returns the reason it was started, or None."""
    if not enabled():
        return None
    why = wanted(local, maps=built_maps())
    if not why or running():
        return None
    (starter or start)()
    if log:
        log(f"the first load of the history starts by itself: {why}")
    return why
