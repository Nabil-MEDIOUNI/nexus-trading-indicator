"""The one status of the desk: what the page's footer, its status panel and the icon beside the clock all say. The server
chooses one level and one headline from what it already knows, so the icon and the page can never disagree. Pure: it asks
Kraken nothing and reads no file (the route and the jobs hand it their facts).

The levels, each with its own shape and word (never colour alone):
  current   a plain N       "Current"         everything is as fresh as it can be
  working   a clock         "Working"         it will be current again by itself
  paused    two bars        "Paused"          the trader paused it, or has not started it yet
  stopped   an exclamation  "Stopped"         it needs the trader

GET /api/status answers (the contract every lane builds on):
  {
    "level": "current" | "working" | "paused" | "stopped",
    "headline": "Current. 73 markets. Last check 14:05.",   one plain sentence
    "short": "Current. Last check 14:05",                     48 characters at most: the icon's tooltip
    "at": ms,                                                 when the server read it
    "since": ms | null,                                       since when a state that is not current holds
    "rows": [{"key", "level", "text", "at"}],                 server, power, line, history, map, detector, alerts, tools,
                                                              each long job, last break: in that order
    "jobs": [job state, see below],
    "lastBreak": {"from": ms, "to": ms, "readBack": text, "notRead": text | null} | null
  }

A long job (the first load today, the lab runner later) writes its state to one small JSON file in the jobs folder of the
data home (jobs_dir()), named after the job, written whole (a temporary file, then a rename):
  {
    "job": "first-load",
    "pid": 1234,
    "state": "running" | "paused" | "done" | "stopped",
    "step": "archives" | "trades" | "higher" | "repair" | "map" | null,
    "reason": text | null,                                  why it stopped, one plain sentence
    "startedAt": ms, "updatedAt": ms,
    "done": 31, "total": 73,                                 markets done of all
    "current": "BTC" | null,                                 the market in work
    "markets": {"BTC": {"step": "trades", "reach": ms, "done": false}},
    "pace": {"perHour": 12.5, "over": "the last ten minutes"} | null,
    "eta": ms | null                                         only from a measured pace
  }
"""

import datetime as dt
import os
import zoneinfo

import data_home

BERLIN = zoneinfo.ZoneInfo("Europe/Berlin")
LEVELS = ("current", "working", "paused", "stopped")
WORD = {
    "current": "Current",
    "working": "Working",
    "paused": "Paused",
    "stopped": "Stopped",
}
SHAPE = {"current": "N", "working": "clock", "paused": "bars", "stopped": "!"}
SHORT_MAX = (
    48  # the icon's tooltip: "Nexus Cockpit: " and this fit Windows' 63 characters
)
JOB_STATES = ("running", "paused", "done", "stopped")
JOB_STEPS = ("archives", "trades", "higher", "repair", "map")
STEP_NAME = {
    "archives": "the archives",
    "trades": "the last weeks",
    "higher": "the higher candles",
    "repair": "the check with Kraken's own candles",
    "map": "the map",
}
# the same in the short line (the icon's tooltip, 48 characters at most)
STEP_SHORT = {
    "archives": "archives",
    "trades": "last weeks",
    "higher": "higher candles",
    "repair": "check",
    "map": "map",
}


def jobs_dir():
    """Where each long job writes its state file. NEXUS_JOBS_DIR moves it (a probe server and the tests)."""
    return os.environ.get("NEXUS_JOBS_DIR") or data_home.data_home("jobs")


def hm(ms):
    return dt.datetime.fromtimestamp(ms / 1000, BERLIN).strftime("%H:%M")


def when(ms, now_ms):
    """A Berlin time: 14:05 today, Fri 18:02 another day less than a week away (past or to come), 3 Dec 18:02 further.
    A week ahead is its date, never its weekday: "Wed 21:04" said on a Wednesday reads as today (2026-12-09)."""
    t = dt.datetime.fromtimestamp(ms / 1000, BERLIN)
    n = dt.datetime.fromtimestamp(now_ms / 1000, BERLIN)
    if t.date() == n.date():
        return t.strftime("%H:%M")
    if abs((n.date() - t.date()).days) < 7:
        return t.strftime("%a %H:%M")
    return f"{t.day} {t.strftime('%b %H:%M')}"


def fit(text):
    """The short form cut at a word, to fit the icon. A first sentence that fits is the short form whole."""
    if len(text) <= SHORT_MAX:
        return text
    head = text[: SHORT_MAX + 1]
    if ". " in head:
        return head.split(". ", 1)[0]
    return head.rsplit(" ", 1)[0].rstrip(",:")


def _say(level, headline, short, since=None):
    return {"level": level, "headline": headline, "short": short, "since": since}


def headline(f, now_ms):
    """One level and one headline from the facts, the first that holds in this order: stopped, no internet, Kraken
    silent, the first load, a catch-up, the map, a failed check, not started, paused, current.

    f: {"stopped": reason | None, "stoppedSince": ms,
        "line": "ok" | "offline" | "kraken", "lineSince": ms, "krakenStatus": Kraken's own word ("maintenance") or None,
        "history": {"state": "absent" | "loading" | "behind" | "current", "done": n, "total": n, "behind": n},
        "map": {"building": bool, "done": n, "total": n},
        "detector": {"paused": bool, "pausedSince": ms, "everResumed": bool, "lastCheck": ms | None,
                     "lastFailed": bool, "nextCheck": ms | None},
        "markets": 73}"""
    markets = f.get("markets", 73)
    h = f.get("history") or {}
    det = f.get("detector") or {}
    if f.get("stopped"):
        why = f["stopped"].rstrip(".")
        return _say(
            "stopped", f"Stopped: {why}.", fit(f"Stopped: {why}"), f.get("stoppedSince")
        )
    line, since = f.get("line", "ok"), f.get("lineSince")
    if line == "offline":
        t = when(since, now_ms)
        return _say(
            "working",
            f"This laptop has no internet since {t}. Nothing is lost.",
            f"No internet since {t}. Nothing is lost",
            since,
        )
    if line == "kraken":
        t = when(since, now_ms)
        if (
            f.get("krakenStatus") == "maintenance"
        ):  # Kraken's own word (its SystemStatus call), block G
            return _say(
                "working",
                f"Kraken is in maintenance since {t}. Nothing is lost.",
                f"Kraken is in maintenance since {t}",
                since,
            )
        return _say(
            "working",
            f"Kraken does not answer since {t}. Nothing is lost.",
            f"Kraken does not answer since {t}",
            since,
        )
    if h.get("state") in ("absent", "loading"):
        done, total = h.get("done", 0), h.get("total", markets)
        # the step first: each step counts its markets from 0, and a count that fell back with no word looked like a
        # load going backwards (2026-12-09, the walk of a fresh clone)
        step, short = STEP_NAME.get(h.get("step")), STEP_SHORT.get(h.get("step"))
        part = f"{step}, " if step else ""
        return _say(
            "working",
            f"Loading the history for the first time: {part}{done} of {total} markets.",
            f"Loading the history: {short}, {done} of {total}"
            if short
            else f"Loading the history: {done} of {total} markets",
            h.get("since"),
        )
    if h.get("state") == "behind":
        n = h.get("behind", 0)
        return _say(
            "working",
            f"Catching up after a break: {n} of {markets} markets are behind.",
            f"Catching up: {n} of {markets} markets behind",
            h.get("since"),
        )
    m = f.get("map") or {}
    if m.get("building"):
        # the candles come first: "Map building: 0 of 73" read as no market loaded (2026-12-09, the trader). A try that
        # failed is said with the time of the next one, never hidden behind a count that does not move
        done, total, retry = m.get("done", 0), m.get("total", markets), m.get("retry")
        later = (
            f" Its last try failed at {hm(retry['at'])}, the next is at {hm(retry['next'])}."
            if retry and retry.get("at") and retry.get("next")
            else ""
        )
        return _say(
            "working",
            f"The history is current. The market map is building: {done} of {total} markets.{later}",
            f"History current. Map {done} of {total}, retry {hm(retry['next'])}"
            if later
            else f"History current. Map: {done} of {total}",
        )
    if det.get("lastFailed") and det.get("lastCheck"):
        a = hm(det["lastCheck"])
        nxt = (
            f" The next one is at {hm(det['nextCheck'])}."
            if det.get("nextCheck")
            else ""
        )
        return _say(
            "working",
            f"The last check failed at {a}.{nxt}",
            f"The last check failed at {a}",
            det["lastCheck"],
        )
    if det.get("paused") and not det.get("everResumed"):
        return _say(
            "paused",
            "Not started yet. Read the settings, then resume.",
            "Not started yet. Read the settings",
        )
    if det.get("paused"):
        t = when(det["pausedSince"], now_ms) if det.get("pausedSince") else None
        s = f" since {t}" if t else ""
        return _say(
            "paused",
            f"Paused by you{s}. The candles stay current. No alert is sent.",
            f"Paused by you{s}",
            det.get("pausedSince"),
        )
    last = f" Last check {hm(det['lastCheck'])}." if det.get("lastCheck") else ""
    return _say(
        "current",
        f"Current. {markets} markets.{last}",
        f"Current.{last}".rstrip(".") if last else "Current",
    )


def read_jobs(folder=None):
    """Every job's state file, by name. A file that cannot be read is left out: a job writes its file whole."""
    import json

    folder = folder or jobs_dir()
    out = []
    try:
        names = sorted(os.listdir(folder))
    except OSError:
        return out
    for name in names:
        if not name.endswith(".json"):
            continue
        try:
            with open(os.path.join(folder, name), encoding="utf-8") as fh:
                j = json.load(fh)
        except (OSError, ValueError):
            continue
        if isinstance(j, dict) and j.get("job") and j.get("state") in JOB_STATES:
            out.append(j)
    return out


def write_job(state, folder=None):
    """A job's state written whole: a temporary file, then a rename, so a reader never sees half of it."""
    import json

    if state.get("state") not in JOB_STATES:
        raise ValueError(f"a job's state is one of {JOB_STATES}")
    if state.get("step") not in (None, *JOB_STEPS):
        raise ValueError(f"a job's step is one of {JOB_STEPS} or None")
    folder = folder or jobs_dir()
    os.makedirs(folder, exist_ok=True)
    path = os.path.join(folder, f"{state['job']}.json")
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(state, fh)
    os.replace(tmp, path)
    return path
