"""One call of Claude (the claude command): started, awaited, and stopped when the trader stops it."""

import os
import shutil
import subprocess
import sys
import threading

import reviews_replies
import shared
from http_utils import HttpError


CLAUDE_CMD = os.environ.get("NEXUS_CLAUDE_CMD", "claude")  # tests set a stand-in
CLAUDE_MODEL = "claude-opus-5-5"  # Reviews' Claude: Opus 5.5, named, never the CLI's default (the trader, 2026-10-04)
CLAUDE_EFFORT = (
    "high"  # it observes and speaks with high effort (the trader, 2026-10-04)
)


# every call of Claude can be stopped. The page names its call (the X-Claude-Call header); a stop ends the process and
# the request answers 409 "stopped", so nothing of the answer is kept.
_claude_lock = threading.Lock()
_claude_running = {}  # call id -> the Popen of Claude
_claude_stopped = (
    set()
)  # call ids the trader stopped (a stop may come before the call starts)
_claude_call = threading.local()  # the call id of the request this thread serves
STOPPED = "Stopped. Claude's answer was not kept."


def _kill_tree(p):
    if p.poll() is not None:
        return
    if os.name == "nt":  # claude is an npm .cmd shim: the whole tree
        subprocess.run(
            ["taskkill", "/pid", str(p.pid), "/T", "/F"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    else:
        p.kill()


def stop_claude(body):
    """The trader's Stop: the named call ends, whether it runs now or is about to start."""
    call = (body or {}).get("call") if isinstance(body, dict) else None
    if not isinstance(call, str) or not call or len(call) > 64:
        raise HttpError(400, "bad_request", "Send the call to stop.")
    with _claude_lock:
        if len(_claude_stopped) > 500:
            _claude_stopped.clear()
        _claude_stopped.add(call)
        p = _claude_running.get(call)
    if p is not None:
        _kill_tree(p)
    return {"stopped": p is not None}


def ask_claude(prompt, look_in=None, effort=None):
    """One answer from the local Claude (Claude Code's print mode). Returns the text, or raises HttpError. look_in: a folder
    with the picture of the chart the prompt names; Claude may read files there (and nothing else). The trader can stop it: then HttpError 409 "stopped"."""
    import settings_store

    if not settings_store.load_settings().get(
        "claude", True
    ):  # switched off in Settings (PLAN.md Chapter 5)
        raise HttpError(409, "claude-off", "Claude is switched off in Settings.")
    call = getattr(_claude_call, "id", None)
    with _claude_lock:
        if call and call in _claude_stopped:
            _claude_stopped.discard(call)
            raise HttpError(409, "stopped", STOPPED)
    # its working folder exists before it starts: on a fresh desk the Reviews folder is made by the first review, and the
    # Simulator's lesson talk asks Claude before any (the talk's tests, 2026-11-22: "the directory name is invalid")
    os.makedirs(look_in or shared.REVIEWS_DIR, exist_ok=True)
    try:
        p = subprocess.Popen(
            (
                [sys.executable, CLAUDE_CMD]
                if CLAUDE_CMD.endswith(".py")
                else [
                    shutil.which(CLAUDE_CMD) or CLAUDE_CMD
                ]  # on Windows claude is an npm .cmd shim: the full path
            )
            + [
                "-p",
                "--model",
                CLAUDE_MODEL,
                "--effort",
                effort or CLAUDE_EFFORT,
                "--output-format",
                "text",
            ]
            + (["--allowedTools", "Read"] if look_in else []),
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            cwd=look_in or shared.REVIEWS_DIR,
        )
    except (OSError, subprocess.SubprocessError) as e:
        raise HttpError(
            502, "claude_unavailable", f"Claude could not be asked: {str(e)[:160]}"
        ) from None
    if call:
        with _claude_lock:
            _claude_running[call] = p
            late = call in _claude_stopped  # the stop came while the process started
        if late:
            _kill_tree(p)
    try:
        out, err = p.communicate(prompt, timeout=300)
    except subprocess.TimeoutExpired:
        _kill_tree(p)
        p.communicate()
        raise HttpError(
            502, "claude_unavailable", "Claude took longer than five minutes."
        ) from None
    except (
        OSError
    ) as e:  # the pipe broke: the process was stopped while it read the prompt
        p.wait()
        out, err = "", str(e)
    finally:
        if call:
            with _claude_lock:
                _claude_running.pop(call, None)
    if call:
        with _claude_lock:
            stopped = call in _claude_stopped
            _claude_stopped.discard(call)
        if stopped:
            raise HttpError(409, "stopped", STOPPED)
    text = (out or "").strip()
    if p.returncode != 0 or not text:
        # the CLI says a usage limit or a login problem on its standard output, so that is said when the error stream is empty
        why = (err or "").strip() or text
        raise HttpError(
            502,
            "claude_unavailable",
            f"Claude did not answer (exit {p.returncode}): {why[:160]}",
        )
    # no dash and no semicolon in anything the application shows, whichever prompt asked
    return reviews_replies.plain_text(text)
