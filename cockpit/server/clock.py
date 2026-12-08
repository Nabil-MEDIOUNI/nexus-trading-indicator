"""The one clock of the server (PLAN.md Chapter 15, part 2). Every read of the time of day goes through here.
tests/test_clock_only.py fails on a read of the system time anywhere else in the server.

Outside the test world it is the system's clock, nothing more. In the test world (NEXUS_CLOCK set when the server
starts, or set() from the test world's routes) it is a mock clock: it starts at a moment, runs at a speed (1 is real
time, 60 is an hour a minute, 0 is stopped), and can jump. Its state is written to NEXUS_CLOCK as
"<mock ms>,<real ms when set>,<speed>", so a tool the server starts later (tools/clock.js) reads the same time.

How long something took (time.monotonic, time.perf_counter) is not the time of day and stays on the system's clock."""

import datetime
import os
import threading
import time

_lock = threading.Lock()
_mock = None  # (mock ms, real ms when set, speed) while a mock clock runs


def _parse(raw):
    """NEXUS_CLOCK: "<mock ms>[,<real ms when set>[,<speed>]]". A bad value is no mock clock."""
    try:
        parts = [float(x) for x in str(raw).split(",") if x.strip()]
    except ValueError:
        return None
    if not parts:
        return None
    at = int(parts[0])
    real = int(parts[1]) if len(parts) > 1 else int(time.time() * 1000)
    speed = parts[2] if len(parts) > 2 else 1.0
    return (at, real, speed) if speed >= 0 else None


def _write_env():
    if _mock is None:
        os.environ.pop("NEXUS_CLOCK", None)
    else:
        os.environ["NEXUS_CLOCK"] = f"{_mock[0]},{_mock[1]},{_mock[2]:g}"


def _start():
    global _mock
    raw = os.environ.get("NEXUS_CLOCK", "")
    _mock = _parse(raw) if raw else None
    if _mock is not None:
        _write_env()


_start()


def now_ms():
    """The time of day in milliseconds since 1970 (UTC)."""
    real = int(time.time() * 1000)
    m = _mock
    if m is None:
        return real
    return int(m[0] + (real - m[1]) * m[2])


def now_s():
    """The time of day in seconds since 1970 (UTC), as time.time() gives it."""
    return now_ms() / 1000.0


def now(tz=None):
    """The time of day as a datetime: in tz when given, else in UTC."""
    t = datetime.datetime.fromtimestamp(now_ms() / 1000.0, datetime.timezone.utc)
    return t.astimezone(tz) if tz is not None else t


def mocked():
    return _mock is not None


def state():
    """What the test world's page and routes show: the time, the speed, whether it is a mock clock."""
    m = _mock
    return {
        "now": now_ms(),
        "mock": m is not None,
        "speed": m[2] if m else 1.0,
    }


def set(at=None, speed=None):
    """Move the mock clock: to the moment `at` (ms), at `speed`. Either may be left out. Starts a mock clock when none
    runs. Only the test world calls this."""
    global _mock
    with _lock:
        real = int(time.time() * 1000)
        cur = now_ms()
        m = _mock or (cur, real, 1.0)
        _mock = (
            int(at) if at is not None else cur,
            real,
            float(speed) if speed is not None else m[2],
        )
        if _mock[2] < 0:
            raise ValueError("a clock's speed is 0 or more")
        _write_env()
    return state()


def reset():
    """Back to the system's clock (the tests' own clean up)."""
    global _mock
    with _lock:
        _mock = None
        _write_env()
