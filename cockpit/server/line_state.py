"""The line to Kraken, as the history keeper last met it (PLATFORM-READY.md block H): it answers, this computer has no
internet, or Kraken does not answer. The keeper tells it each call that went through and each that failed. Asks Kraken
nothing itself.

A failure is read from its exception: a name that does not resolve or a network that cannot be reached is no internet,
a refused or cut connection, a timeout, a 5xx or Kraken's own "service unavailable" is Kraken. Anything else (a locked
file, a rate limit) says nothing about the line."""

import errno
import socket
import threading
import urllib.error

import clock

_lock = threading.Lock()
_state = {"line": "unknown", "since": None, "lastOk": None, "error": None}
NO_NET = {
    errno.ENETUNREACH,
    errno.EHOSTUNREACH,
    10051,  # WSAENETUNREACH
    10065,  # WSAEHOSTUNREACH
    11001,  # WSAHOST_NOT_FOUND
    11002,  # WSATRY_AGAIN
}


def classify(e):
    """'offline', 'kraken', or None when the failure says nothing about the line."""
    reason = (
        getattr(e, "reason", None) if isinstance(e, urllib.error.URLError) else None
    )
    if isinstance(e, urllib.error.HTTPError):
        return "kraken" if e.code >= 500 else None
    inner = reason if isinstance(reason, BaseException) else e
    if isinstance(inner, socket.gaierror):
        return "offline"
    if isinstance(inner, OSError) and getattr(inner, "errno", None) in NO_NET:
        return "offline"
    if isinstance(
        inner,
        (
            TimeoutError,
            socket.timeout,
            ConnectionRefusedError,
            ConnectionResetError,
            ConnectionAbortedError,
        ),
    ):
        return "kraken"
    text = str(e)
    if "EService:Unavailable" in text or "EService:Busy" in text:
        return "kraken"
    return None


def ok(now_ms=None):
    """A call to Kraken went through."""
    now = clock.now_ms() if now_ms is None else now_ms
    with _lock:
        _state.update(line="ok", since=now, lastOk=now, error=None)


def failed(e, now_ms=None):
    """A call to Kraken failed. Returns what it says of the line, or None."""
    kind = classify(e)
    if kind is None:
        return None
    now = clock.now_ms() if now_ms is None else now_ms
    with _lock:
        if _state["line"] != kind:
            _state.update(line=kind, since=now)
        _state["error"] = str(e)[:200]
    return kind


def read():
    with _lock:
        return dict(_state)


def reset():
    """The tests' own clean up."""
    with _lock:
        _state.update(line="unknown", since=None, lastOk=None, error=None)
