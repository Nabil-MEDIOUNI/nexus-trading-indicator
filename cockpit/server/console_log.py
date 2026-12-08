"""What the server says in its terminal and in its log file (2026-11-06, the trader: "the server log ... it's really horrible
the way it looks. Also, there are logs that are showing errors all the time").

Before, every message of the background jobs went out as WARNING, so routine news ("the history keeper is back to once a
minute") read like a fault, and the terminal showed four lines and then nothing. Now:

- one line per event: the Berlin time, a level word, the job that speaks and the message, lined up in columns
    21:35:02  info   keeper    BTC history up to date
- levels mean something: note for what the trader acts on (a setup forming, an alert, a trade closed), info for news, warn
  for a problem that fixes itself or needs a look, error for a failure (its traceback goes to the file, the terminal says
  where). A routine tick is debug and goes to the file only
- a message that repeats within 10 minutes is said once, then once more with its count
- colours only on a terminal that shows them (NO_COLOR turns them off, FORCE_COLOR on), never in a file
- everything, debug included, also goes to %LOCALAPPDATA%/nexus-trading-indicator/logs/server.log as one JSON object a line,
  one file a day, 14 days kept, written from a queue so no job waits on the disk

`job(name)` gives a background job its log function. The jobs say failures in words ("failed", "cannot"), so the level is read
from the message where the caller does not give one."""

import json
import logging
import logging.handlers
import os
import queue
import re
import stat
import sys
import threading
import time
from datetime import datetime
from zoneinfo import ZoneInfo

import data_home

BERLIN = ZoneInfo("Europe/Berlin")
NOTE = 25  # systemd's "normal but significant": what the trader acts on
logging.addLevelName(NOTE, "NOTE")
LEVELS = {
    logging.DEBUG: "debug",
    logging.INFO: "info",
    NOTE: "note",
    logging.WARNING: "warn",
    logging.ERROR: "error",
    logging.CRITICAL: "error",
}
ESC = "\x1b["
COLOR = {
    "time": ESC + "2m",
    "debug": ESC + "2m",
    "info": "",
    "note": ESC + "36;1m",
    "warn": ESC + "33m",
    "error": ESC + "31;1m",
    "job": ESC + "1m",
    "dim": ESC + "2m",
    "bold": ESC + "1m",
    "ok": ESC + "32m",
    "off": ESC + "0m",
}
REPEAT_S = 600  # a message said again within 10 minutes is counted, not printed
_FAIL = re.compile(
    r"\b(failed|fails|cannot|could not|error|unreadable|refused|crashed)\b", re.I
)
_WARN = re.compile(
    r"\b(rate limit|late|slowing|skipped|missing|short of|another cockpit|not reachable)\b",
    re.I,
)


def wants_color(stream):
    """Colours on a terminal only. NO_COLOR wins, then FORCE_COLOR, then TERM=dumb says no, then a real console, then a
    terminal that says it is one: Git Bash's mintty connects Python through a pipe (isatty is False there), so its MSYSTEM
    and TERM count. A file never gets them."""
    if os.environ.get("NO_COLOR"):
        return False
    if os.environ.get("FORCE_COLOR") not in (None, "", "0"):
        return True
    if os.environ.get("TERM") == "dumb":
        return False
    try:
        if stream.isatty():
            return True
        mode = os.fstat(stream.fileno()).st_mode
    except (AttributeError, OSError, ValueError):
        return False
    if stat.S_ISREG(mode):
        return False
    return bool(
        os.environ.get("WT_SESSION")
        or os.environ.get("MSYSTEM")
        or os.environ.get("TERM_PROGRAM")
        or os.environ.get("TERM", "").startswith(("xterm", "cygwin", "mintty"))
    )


def enable_windows_ansi():
    """The classic Windows console shows ANSI colours once virtual terminal processing is on (Windows 10 and later)."""
    if os.name != "nt":
        return
    try:
        import ctypes

        k = ctypes.windll.kernel32
        h = k.GetStdHandle(-11)  # STD_OUTPUT_HANDLE
        mode = ctypes.c_uint32()
        if k.GetConsoleMode(h, ctypes.byref(mode)):
            k.SetConsoleMode(
                h, mode.value | 0x0004
            )  # ENABLE_VIRTUAL_TERMINAL_PROCESSING
    except Exception:  # noqa: BLE001 - no console (pythonw, a pipe): nothing to turn on
        pass


def job_name(record):
    name = (
        record.name.split(".", 1)[1]
        if record.name.startswith("nexus.")
        else record.name
    )
    return "server" if name == "nexus" else name


class LineFormatter(logging.Formatter):
    """21:35:02  info   keeper    the message. With tracebacks off, an exception is one line and the file holds the rest."""

    def __init__(self, color=False, tracebacks=True):
        super().__init__()
        self.color, self.tracebacks = color, tracebacks

    def paint(self, key, text):
        return (
            f"{COLOR[key]}{text}{COLOR['off']}" if self.color and COLOR[key] else text
        )

    def format(self, record):
        level = LEVELS.get(record.levelno, "info")
        when = datetime.fromtimestamp(record.created, BERLIN).strftime("%H:%M:%S")
        msg = record.getMessage()
        if level in ("warn", "error"):
            msg = self.paint(level, msg)
        line = f"{self.paint('time', when)}  {self.paint(level, level.ljust(5))}  {self.paint('job', job_name(record).ljust(9))} {msg}"
        if record.exc_info and self.tracebacks:
            tb = self.formatException(record.exc_info)
            line += "\n" + "\n".join("    " + x for x in tb.splitlines())
        elif record.exc_info:
            e = record.exc_info[1]
            line += f": {type(e).__name__}: {str(e)[:200]} (the traceback is in the log file)"
        return line


class JsonFormatter(logging.Formatter):
    """One JSON object a line for the file: the time with its offset, the level, the job, the message, the traceback."""

    def format(self, record):
        out = {
            "ts": datetime.fromtimestamp(record.created, BERLIN).isoformat(
                timespec="milliseconds"
            ),
            "level": LEVELS.get(record.levelno, "info"),
            "job": job_name(record),
            "msg": record.getMessage(),
        }
        if record.exc_info:
            out["exc"] = self.formatException(record.exc_info)
        return json.dumps(out, ensure_ascii=False)


class RepeatFilter(logging.Filter):
    """A message the same job said within the window is held back and counted. The next time it is said after the window,
    it carries the count ("again, 12 more times in 10 min"), so a fault every minute fills one line, not a screen."""

    def __init__(self, window=REPEAT_S, clock=time.time):
        super().__init__()
        self.window, self.clock, self.seen, self.lock = (
            window,
            clock,
            {},
            threading.Lock(),
        )

    def filter(self, record):
        if record.levelno < logging.INFO:
            return True  # the file keeps every tick
        key = (record.name, record.levelno, record.getMessage())
        now = self.clock()
        with self.lock:
            first, count = self.seen.get(key, (None, 0))
            if first is not None and now - first < self.window:
                self.seen[key] = (first, count + 1)
                return False
            self.seen[key] = (now, 0)
            if len(self.seen) > 500:  # old keys go: the filter never grows without end
                for k in [
                    k for k, (t, _) in self.seen.items() if now - t >= self.window
                ]:
                    del self.seen[k]
        if count:
            mins = max(1, round((now - first) / 60))
            record.msg = f"{record.getMessage()} (again, {count} more time{'s' if count > 1 else ''} in {mins} min)"
            record.args = ()
        return True


def level_of(msg):
    """The level a job's message means, read from its words: a failure is an error, a slowdown or a gap a warning, news info."""
    if _FAIL.search(msg):
        return logging.ERROR
    if _WARN.search(msg):
        return logging.WARNING
    return logging.INFO


def job(name):
    """The log function a background job is given: job("keeper")("BTC history caught up"). printf style arguments work, and
    level= sets the level instead of reading it from the words."""
    lg = logging.getLogger("nexus." + name)

    def say(msg, *args, level=None):
        text = (msg % args) if args else str(msg)
        lg.log(level or level_of(text), text)

    return say


def log_file(name="server.log"):
    """The trader's server logs to the platform's home. A server with a data folder of its own (a test, a probe with
    NEXUS_JOURNAL_DIR) logs inside that folder, so it never writes into the trader's log. NEXUS_LOG_DIR moves it. A job
    that runs as a process of its own (tools/first_load.py) writes a file of its own name beside it."""
    where = os.environ.get("NEXUS_LOG_DIR") or (
        os.path.join(os.environ["NEXUS_JOURNAL_DIR"], "logs")
        if os.environ.get("NEXUS_JOURNAL_DIR")
        else data_home.data_home("logs")
    )
    return os.path.join(where, name)


_listener = None


def setup(level=logging.INFO, stream=None, to_file=True, file_name="server.log"):
    """The terminal (level and up, info by default) and the day's file (everything). Safe to call again. Returns whether the
    terminal shows colours, for the banner. file_name: a job's own file beside the server's (two processes never share
    one file, its daily rename would fail on Windows)."""
    global _listener
    root = logging.getLogger("nexus")
    stream = stream or sys.stdout
    color = wants_color(stream)
    if getattr(root, "_nexus_setup", False):
        return color
    if color:
        enable_windows_ansi()
    fmt = LineFormatter(color=color, tracebacks=not to_file)
    if (
        stream is not None
    ):  # pythonw (the background mode) has no console: the file alone
        term = logging.StreamHandler(stream)
        term.setLevel(level)
        term.setFormatter(fmt)
        term.addFilter(RepeatFilter())
        root.addHandler(term)
    if to_file:
        try:
            os.makedirs(os.path.dirname(log_file(file_name)), exist_ok=True)
            fh = logging.handlers.TimedRotatingFileHandler(
                log_file(file_name), when="midnight", backupCount=14, encoding="utf-8"
            )
            fh.setFormatter(JsonFormatter())
            q = queue.SimpleQueue()
            root.addHandler(logging.handlers.QueueHandler(q))
            _listener = logging.handlers.QueueListener(q, fh)
            _listener.start()
        except OSError:
            fmt.tracebacks = (
                True  # a home that cannot be written: the terminal says everything
            )
    root.setLevel(logging.DEBUG)
    root.propagate = False
    root._nexus_setup = True
    return color


def flush():
    """Writes what the file's queue still holds (at the server's stop)."""
    global _listener
    if _listener is not None:
        _listener.stop()
        _listener = None


def banner(rows, title="Nexus Cockpit", took=None, stream=None, color=None):
    """The start, the way Vite and Next.js open: the name and how long the start took, then one aligned row each."""
    stream = stream or sys.stdout
    if stream is None:
        return  # no console (pythonw): the start is in the log file
    color = wants_color(stream) if color is None else color

    def paint(key, s):
        return f"{COLOR[key]}{s}{COLOR['off']}" if color else s

    head = (
        "  "
        + paint("bold", title)
        + (
            paint(
                "dim",
                f"  ready in {took * 1000:.0f} ms"
                if took < 1
                else f"  ready in {took:.1f} s",
            )
            if took is not None
            else ""
        )
    )
    width = max((len(k) for k, _ in rows), default=0)
    lines = (
        ["", head, ""]
        + [f"  {paint('dim', (k + ':').ljust(width + 1))}  {v}" for k, v in rows]
        + [""]
    )
    stream.write("\n".join(lines) + "\n")
    stream.flush()
