"""What he shows Claude from a chart (the trader, 22 Dec 2026: "features that help explain and close the gap between machine
and human, we both be on the same page"): one press on the page keeps the picture as a PNG and what is on it as JSON, and
tools/playground.py `where` names the newest one, so Claude opens the file with no paste.

  POST /api/chart/shown {png: base64, facts: {...}}   -> {at, name}

A day of the playground keeps its pictures beside the day (<data>/playground/shown), every other chart in the `shared` folder
of the data home. The newest 50 of each folder stay. Nothing here goes into git."""

import base64
import binascii
import json
import os
import re
import secrets
import threading

import clock
import data_home
import day_playground
import reviews_files
import shared
from http_utils import HttpError

KEEP = 50
MOST_PNG = 4_500_000  # bytes. The page sends 4 MB at the most
MOST_FACTS = 1_500_000  # characters
PNG = b"\x89PNG\r\n\x1a\n"
NAME = re.compile(r"^shown-\d{13}-[0-9a-f]{8}$")
_lock = threading.Lock()


def shared_dir():
    """The folder of every chart but the playground's. A server with its own data folder (a test, a probe) keeps it in there."""
    own = os.environ.get("NEXUS_JOURNAL_DIR")
    return os.path.join(own, "shared") if own else data_home.data_home("shared")


def day_dir():
    return os.path.join(shared.JOURNAL_DIR, "playground", "shown")


def _bad(why):
    return HttpError(400, "bad_request", why)


def save(body):
    """One picture and its facts kept under a name no other has. The picture is written first, so facts without a picture are
    never found."""
    body = body if isinstance(body, dict) else {}
    facts = body.get("facts")
    if not isinstance(facts, dict) or len(json.dumps(facts)) > MOST_FACTS:
        raise _bad("The facts of the chart: an object, not too large.")
    if not isinstance(facts.get("drawings", []), list):
        raise _bad("The drawings of the chart: a list.")
    try:
        png = base64.b64decode(str(body.get("png") or ""), validate=True)
    except (binascii.Error, ValueError):
        raise _bad("The picture: a PNG in base64.") from None
    if not png.startswith(PNG) or len(png) > MOST_PNG:
        raise _bad("The picture: a PNG of 4 MB at most.")
    play = facts.get("play")
    if play is not None:
        if not isinstance(play, dict):
            raise _bad("The day of the playground: its market and its first minute.")
        date = day_playground._day_of(play.get("coin"), play.get("from"))
        facts = {**facts, "play": {**play, "date": date}}
    folder = day_dir() if play else shared_dir()
    os.makedirs(folder, exist_ok=True)
    at = clock.now_ms()
    name = f"shown-{at:013d}-{secrets.token_hex(4)}"
    path = os.path.join(folder, name)
    facts = {**facts, "at": at, "png": os.path.abspath(path + ".png")}
    for end, data in ((".png", png), (".json", json.dumps(facts).encode("utf-8"))):
        tmp = path + end + ".tmp"
        with open(tmp, "wb") as f:
            f.write(data)
        reviews_files.replace_file(tmp, path + end)
    with _lock:
        _prune(folder)
    return {"at": at, "name": name}


def _names(folder):
    try:
        return sorted(
            n[:-5]
            for n in os.listdir(folder)
            if n.endswith(".json") and NAME.match(n[:-5])
        )
    except OSError:
        return []


def _prune(folder):
    for name in _names(folder)[:-KEEP]:
        for end in (".json", ".png"):
            try:
                os.remove(os.path.join(folder, name + end))
            except OSError:
                pass  # gone already, or open in a viewer: the next one takes it


def last():
    """The facts of the chart he showed last, wherever it was, with `png` the picture's absolute path. {} when there is none."""
    found = [
        (n, os.path.join(d, n)) for d in (day_dir(), shared_dir()) for n in _names(d)
    ]
    for _, path in sorted(found, reverse=True):
        try:
            with open(path + ".json", encoding="utf-8") as f:
                facts = json.load(f)
        except (OSError, ValueError):
            continue
        if os.path.exists(path + ".png"):
            return {**facts, "png": os.path.abspath(path + ".png")}
    return {}
