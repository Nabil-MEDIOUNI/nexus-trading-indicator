"""What he shows Claude from a chart (the trader, 22 Dec 2026: "features that help explain and close the gap between machine
and human, we both be on the same page"): every picture he copies is kept as a PNG with what is on it as JSON, and
tools/playground.py `where` names the newest one, so Claude reads its exact numbers (his button for it went on 23 Dec).

  POST /api/chart/shown {png: base64, facts: {...}}   -> {at, name}
  POST /api/chart/shown {claude: chart}               -> what Claude drew for that chart and it did not take in yet, or {}
  POST /api/chart/shown {claude: chart, taken: id}    -> {}: the chart has them now

In a replay nothing kept here is later than the replay's moment. The page cuts what it sends, and this side checks it again
(at_the_moment), so a page of before never tells Claude a price of later. What Claude draws on a chart of the playground goes
with the day (day_playground.py). On every other chart it waits here until that chart takes it in and keeps it as its own.

A day of the playground keeps its pictures beside the day (<data>/playground/shown), every other chart in the `shared` folder
of the data home. The newest 50 of each folder stay. Nothing here goes into git."""

import base64
import binascii
import hashlib
import json
import os
import re
import secrets
import threading

import blind_days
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


def at_the_moment(facts):
    """The facts with nothing after the moment of the replay they were shown in. A run of candles that reaches past it goes
    whole, as its highest and lowest wick may be of later. Any other drawing keeps its points up to the moment. The ones with
    nothing left are counted in `later`."""
    m = facts.get("moment")
    if not shared._is_number(m):
        return facts
    kept, later = [], facts.get("later")
    later = later if isinstance(later, int) and not isinstance(later, bool) else 0
    for d in facts.get("drawings") or []:
        if not isinstance(d, dict):
            continue
        pts = [p for p in d.get("points") or [] if isinstance(p, dict)]
        run = d.get("run") if isinstance(d.get("run"), dict) else {}
        times = [run.get(k) for k in ("from", "to", "last")]
        good = [p for p in pts if shared._is_number(p.get("t")) and p["t"] <= m]
        past = len(good) < len(pts) or any(
            shared._is_number(t) and t > m for t in times
        )
        if past and (not good or run or d.get("tool") == "select"):
            later += 1
            continue
        kept.append({**d, "points": good} if past else d)
    return {**facts, "drawings": kept, "later": later}


# ---- what Claude draws on a chart he copied (tools/playground.py draw and clear)


def _claude_file(chart):
    if not isinstance(chart, str) or not 1 <= len(chart) <= 300:
        raise _bad("The chart: its name as the page gives it.")
    d = os.path.join(shared_dir(), "claude")
    return os.path.join(
        d, hashlib.sha256(chart.encode("utf-8")).hexdigest()[:32] + ".json"
    )


def draw_for(chart, drawings):
    """Claude's drawings for a chart, in place of the ones the tool drew there before. An empty list takes them away."""
    path = _claude_file(chart)
    day_playground.check_drawings(drawings)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with _lock:
        got = {"id": secrets.token_hex(8), "chart": chart, "drawings": drawings}
        day_playground._write(path, got)
    return got


def claude_for(body):
    """What waits for a chart, or word that the chart took it in."""
    path = _claude_file(body.get("claude"))
    with _lock:
        got = day_playground._read(path, {})
        if body.get("taken") and got.get("id") == body["taken"]:
            os.remove(path)
            return {}
    return got if not body.get("taken") else {}


def save(body):
    """One picture and its facts kept under a name no other has. The picture is written first, so facts without a picture are
    never found."""
    body = body if isinstance(body, dict) else {}
    if "claude" in body:
        return claude_for(body)
    facts = body.get("facts")
    if not isinstance(facts, dict) or len(json.dumps(facts)) > MOST_FACTS:
        raise _bad("The facts of the chart: an object, not too large.")
    if not isinstance(facts.get("drawings", []), list):
        raise _bad("The drawings of the chart: a list.")
    facts = at_the_moment(facts)
    try:
        png = base64.b64decode(str(body.get("png") or ""), validate=True)
    except (binascii.Error, ValueError):
        raise _bad("The picture: a PNG in base64.") from None
    if not png.startswith(PNG) or len(png) > MOST_PNG:
        raise _bad("The picture: a PNG of 4 MB at most.")
    play = facts.get("play")
    if play is not None:
        if not isinstance(play, dict):
            raise _bad("The day of the playground: its id.")
        r = blind_days.one(day_playground._known(play.get("id")))
        # what is kept of a blind day names no market, whatever the page sent
        facts = {
            **facts,
            "coin": "",
            "play": {"id": r["id"], "start": blind_days.start(r)},
        }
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
    """The facts of the chart he copied last, wherever it was, with `png` the picture's absolute path. {} when there is none."""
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
            return {**at_the_moment(facts), "png": os.path.abspath(path + ".png")}
    return {}
