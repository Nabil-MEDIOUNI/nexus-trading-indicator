"""What every store of the reviews shares: the one lock, the refusals (StoreError, StoreUnavailable), a file read and
replaced safely, the clock of the records, the small checks of a value, and the move of the data folder from its name of
before (data/lab to data/reviews, once, when the server starts). Pure file storage, no HTTP.

The stores built on it: reviews_store.py (the reviews' trades), reviews_flags.py (what the system missed) and backtest_store.py (the Backtest and Forward lists)."""

import json
import os
import threading
import time

import clock

import markets

COINS = set(markets.COINS)  # every market of engine/markets.js
TFS = ("1m", "5m", "15m", "1h", "4h", "1d", "1w", "1M")
_lock = threading.Lock()


class StoreError(ValueError):
    """A request the store refuses; the message is for the trader."""


class StoreUnavailable(StoreError):
    """A file of the store that cannot be read or written now (another program holds it): the server's trouble, not a
    wrong request, said without its path."""


def _now():
    return clock.now_ms()


def replace_file(tmp, path, tries=20, wait=0.025):
    """os.replace that waits out a file another program holds for a moment. On Windows the rename is refused ("Access is
    denied") while a virus scanner, the indexer or OneDrive has the target open; a few milliseconds later it goes through
    (seen on 2026-10-05: one save in about 1,300 failed). Held for longer than half a second, the error is raised.
    the new file is on the disk before it takes the old one's place (a power cut never leaves an empty file)."""
    try:
        with open(tmp, "rb+") as f:
            os.fsync(f.fileno())
    except OSError:
        pass  # a file system without fsync: the rename still replaces the file whole
    for k in range(tries):
        try:
            os.replace(tmp, path)
            return
        except PermissionError:
            if k == tries - 1:
                raise
            time.sleep(wait)


# ---- the names of before. Until 2026-11-18 the reviews lived in data/lab and the backtest trades in findings.json. The
# server moves both once, at its start, and says so in its log. A move never deletes and never writes over a file.
FOLDER = "reviews"
OLD_FOLDER = "lab"
BACKTEST_FILE = "backtest-trades.json"
OLD_FILES = {"findings.json": BACKTEST_FILE}
_file_now = {}  # a file still under its name of before, because its move failed: read there until the next start


def _move(src, dst, tries=40, wait=0.05):
    """os.rename that waits out a file or folder another program holds for a moment (two seconds at most). It never
    replaces: the caller has checked that dst does not exist."""
    for k in range(tries):
        try:
            os.rename(src, dst)
            return
        except PermissionError:
            if k == tries - 1:
                raise
            time.sleep(wait)


def move_old_data(data_dir, say=lambda text, level="info": None):
    """The data folder of before brought to its names of today, once: data/lab becomes data/reviews when data/reviews
    does not exist yet, and inside it findings.json becomes backtest-trades.json when that file does not exist yet.
    Returns the folder to use. A move that fails changes nothing: the data is read where it is for this run and the
    next start tries again."""
    old, new = os.path.join(data_dir, OLD_FOLDER), os.path.join(data_dir, FOLDER)
    use = new
    if os.path.isdir(old):
        if os.path.exists(new):
            say(
                f"{old} is still there beside {new}: nothing was moved, {new} is the one in use",
                "warning",
            )
        else:
            try:
                _move(old, new)
                say(f"the reviews folder moved once: {old} is now {new}")
            except OSError as e:
                # another start may have moved it a moment before: then the new folder is the one
                use = new if os.path.isdir(new) and not os.path.isdir(old) else old
                say(
                    f"{old} could not be moved to {new} ({e}): it is read where it is, the next start moves it",
                    "warning",
                )
    _file_now.clear()
    for was, now in OLD_FILES.items():
        a, b = os.path.join(use, was), os.path.join(use, now)
        if not os.path.isfile(a):
            continue
        if os.path.exists(b):
            say(
                f"{a} is still there beside {b}: nothing was moved, {b} is the one in use",
                "warning",
            )
            continue
        try:
            _move(a, b)
            say(f"the backtest trades moved once: {a} is now {b}")
        except OSError as e:
            _file_now[now] = was
            say(
                f"{a} could not be moved to {b} ({e}): it is read where it is, the next start moves it",
                "warning",
            )
    return use


def read_json(path, default, tries=20, wait=0.025):
    """A file of the desk's own, or the default when it is missing or broken. On Windows a file is refused for a moment while a save
    puts the new one in its place: that is waited out, never taken for a missing file (24 Dec 2026: 322 of 154,738 reads beside a
    writer came back empty, so a page on the screen counted as closed and a save could have begun from no drawings)."""
    for k in range(tries):
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except PermissionError:
            if k < tries - 1:
                time.sleep(wait)
        except (OSError, ValueError):
            break
    return default


def read_strict(path, default):
    """The read before a write. A missing file is the default; one that cannot be read now (OneDrive or a scanner holds
    it, a write half done) is tried again and then refused, so the write that follows never saves the default over it."""
    for k in range(10):
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except FileNotFoundError:
            return default
        except (OSError, ValueError) as e:
            if k == 9:
                raise StoreUnavailable(
                    f"{os.path.basename(path)} could not be read just now, so nothing was changed. Try again in a moment."
                ) from e
            time.sleep(0.05)


def _num(v):
    return (
        isinstance(v, (int, float))
        and not isinstance(v, bool)
        and v == v
        and abs(v) != float("inf")
    )


def _text(v, n):
    if not isinstance(v, str) or len(v) > n:
        raise StoreError(f"a text is longer than {n} characters or not text")
    return v


def _check_position(t):
    """A position the trader drew or moved: buy with the stop below and the target above, sell the other way."""
    for k in ("entryTime", "entry", "stop", "target"):
        if not _num(t.get(k)):
            raise StoreError(f"{k} must be a number")
    if t.get("side") not in (1, -1):
        raise StoreError("side must be 1 (buy) or -1 (sell)")
    s = t["side"]
    if not ((t["stop"] - t["entry"]) * s < 0 < (t["target"] - t["entry"]) * s):
        raise StoreError(
            "the stop and the target must sit on the two sides of the entry"
        )
