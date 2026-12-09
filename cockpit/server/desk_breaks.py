"""The last break of the desk (PLATFORM-READY.md block H): from when to when the server was away (stopped, or the computer
asleep), what was read back, what was not, and when every market was current again. The welcome-back strip and the
status panel's last row read it.

The server writes the minute it was last alive to desk-alive.json in the data folder once a minute. A start that finds
that minute two or more minutes back is a break, and so is a tick of the watch that comes much later than it should (the
computer slept). Kept in the same file, so a restart still knows it."""

import json
import os
import threading

import clock
import desk_status
import reviews_files
import shared

BREAK_MIN_MS = 2 * 60000  # a gap shorter than this is a restart, not a break
STRIP_MIN_MS = 15 * 60000  # the welcome-back strip after a break of 15 minutes or more
TICK_S = 15.0
WRITE_EVERY_MS = 60000
READ_BACK_DAYS = 14  # the detector reads back the last 14 days at most (live_detect.py)
_lock = threading.Lock()
_mem = {
    "aliveAt": None,
    "lastBreak": None,
    "since": None,
    "written": 0,
    "loaded": False,
}


def path():
    return os.path.join(shared.JOURNAL_DIR, "desk-alive.json")


def _read():
    try:
        with open(path(), encoding="utf-8") as f:
            got = json.load(f)
        return got if isinstance(got, dict) else {}
    except (OSError, ValueError):
        return {}


def _write():
    try:
        os.makedirs(os.path.dirname(path()), exist_ok=True)
        tmp = path() + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(
                {
                    "aliveAt": _mem["aliveAt"],
                    "lastBreak": _mem["lastBreak"],
                    "since": _mem["since"],
                },
                f,
            )
        reviews_files.replace_file(tmp, path())
    except OSError:
        pass  # the next minute writes it again


def away_words(ms):
    """How long, in plain words: 25 minutes, 3 hours and 5 minutes, 2 days and 3 hours."""
    m = max(0, int(ms // 60000))
    d, h, mi = m // 1440, (m % 1440) // 60, m % 60

    def n(v, w):
        return f"{v} {w}{'s' if v != 1 else ''}"

    if d:
        return n(d, "day") + (f" and {n(h, 'hour')}" if h else "")
    if h:
        return n(h, "hour") + (f" and {n(mi, 'minute')}" if mi else "")
    return n(mi, "minute")


def _load():
    """The last break from its file, once (a server test never started the watch). Call with the lock held."""
    if not _mem["loaded"]:
        _mem["loaded"] = True
        if _mem["lastBreak"] is None:
            b = _read().get("lastBreak")
            _mem["lastBreak"] = b if isinstance(b, dict) else None


def note(frm, to, paused):
    """A break from `frm` to `to` (ms). paused: the trader had paused the system, so the detector reads nothing back."""
    with _lock:
        _mem["lastBreak"] = {
            "from": int(frm),
            "to": int(to),
            "paused": bool(paused),
            "currentAt": None,
        }
        _write()
    return _mem["lastBreak"]


def start(now_ms=None, paused=False):
    """At the server's start: the last minute it was alive, read from its file. Two minutes or more ago is a break."""
    now = clock.now_ms() if now_ms is None else now_ms
    got = _read()
    since = got.get("since")
    if not isinstance(since, (int, float)):
        # when this desk began: its first start, written then. A file of before has no such field, and nothing tells that
        # start (the file is written again every minute, its own dates are its last write): no date is made up
        since = None if got else now
    with _lock:
        _mem["since"] = int(since) if since is not None else None
        _mem["lastBreak"] = (
            got.get("lastBreak") if isinstance(got.get("lastBreak"), dict) else None
        )
        _mem["aliveAt"] = now
        _mem["loaded"] = True
    alive = got.get("aliveAt")
    if isinstance(alive, (int, float)) and now - alive >= BREAK_MIN_MS:
        note(alive, now, paused)
    else:
        with _lock:
            _write()


def tick(now_ms=None, paused=False, current=False):
    """One look: a tick much later than the last is a break (the computer slept). current: every market is current now,
    so a break still open gets its minute of current again."""
    now = clock.now_ms() if now_ms is None else now_ms
    last = _mem["aliveAt"]
    if last is not None and now - last >= max(BREAK_MIN_MS, TICK_S * 1000 + 60000):
        note(last, now, paused)
    with _lock:
        _load()
        _mem["aliveAt"] = now
        b = _mem["lastBreak"]
        changed = False
        if current and b and b.get("currentAt") is None:
            b["currentAt"] = now
            changed = True
        if changed or now - _mem["written"] >= WRITE_EVERY_MS:
            _mem["written"] = now
            _write()


def since():
    """When this desk began (its first start, ms), or None before its first start."""
    with _lock:
        if _mem["since"] is None:
            s = _read().get("since")
            _mem["since"] = int(s) if isinstance(s, (int, float)) else None
        return _mem["since"]


def last():
    """The last break, from memory or its file."""
    with _lock:
        _load()
        return dict(_mem["lastBreak"]) if _mem["lastBreak"] else None


def reset():
    with _lock:
        _mem.update(aliveAt=None, lastBreak=None, since=None, written=0, loaded=False)


def describe(b, now_ms, current_markets, total):
    """The break in words: {"from", "to", "currentAt", "away", "readBack", "notRead", "strip", "text"}. strip: the
    welcome-back strip's sentence while markets are still behind after a break of 15 minutes or more, else None."""
    if not b:
        return None
    frm, to = b["from"], b["to"]
    away = away_words(to - frm)
    span = f"from {desk_status.when(frm, now_ms)} to {desk_status.when(to, now_ms)}"
    if b.get("paused"):
        read_back = "The missing candles of every market. The system was paused, so the detector reads nothing back."
        not_read = None
    else:
        read_back = "The missing candles of every market, the market map, and the detector over the break."
        cut = to - READ_BACK_DAYS * 86400000
        not_read = (
            f"The detector did not read {desk_status.when(frm, now_ms)} to {desk_status.when(cut, now_ms)}."
            if cut > frm
            else None
        )
    strip = None
    if b.get("currentAt") is None and to - frm >= STRIP_MIN_MS:
        strip = (
            f"You were away {away}, {span}. {current_markets} of {total} markets are current. "
            "Alerts are back for those. Nothing is sent late."
        )
    text = f"Away {away}, {span}."
    if b.get("currentAt"):
        text += f" Current again at {desk_status.when(b['currentAt'], now_ms)}."
    else:
        text += " Catching up now."
    return {
        "from": frm,
        "to": to,
        "currentAt": b.get("currentAt"),
        "away": away,
        "readBack": read_back,
        "notRead": not_read,
        "strip": strip,
        "text": text,
    }


class Watch(threading.Thread):
    """The watch: a tick every TICK_S seconds, the alive minute written once a minute."""

    def __init__(self, paused=lambda: False, current=lambda: False):
        super().__init__(daemon=True, name="desk-watch")
        self.paused, self.current = paused, current
        self._halt = threading.Event()

    def stop(self):
        self._halt.set()

    def run(self):
        while not self._halt.wait(TICK_S):
            try:
                tick(paused=self.paused(), current=self.current())
            except Exception:  # noqa: BLE001 - the next tick tries again
                pass
