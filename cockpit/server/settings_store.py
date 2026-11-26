"""The trader's settings (settings.json) and the trader's data: everything personal exported as one file, or deleted
for good."""

import json
import logging
import os
import re
import shutil
import threading

import clock
import datetime as dt

import candle_store
import reviews_replies
import trader_book
import reviews_files
import shared
from http_utils import HttpError

log = logging.getLogger("nexus")


# ---- the trader's settings: one file, read by the pages (sounds, the coins watched, the setups retired) and
# shown in Settings. The account holds the firm's numbers only: its size, the gain that passes it, its static floor and
# its daily loss limit.
# A key the file still has from before (a day stop, a cap) is ignored, never an error.
SETTINGS_FILE = os.path.join(shared.JOURNAL_DIR, "settings.json")
SETTINGS_DEFAULTS = {
    "sounds": True,
    "claude": True,  # PLAN.md Chapter 5: off, nothing asks Claude, and every cycle still runs (claims picked from lists)
    "account": {
        "size": 5000,
        "passPct": 10,
        "floorPct": 6,
        "dayLossPct": 3,  # the firm's daily loss limit, of the balance the day started with
        # the evaluation's first day (its first minute, set by the trader or the account's first day)
        "startAt": None,
    },
    "riskPct": 1,  # what a trade risks, so the account can say R in percent
    "coins": [],  # empty: every coin
    "retired": [],  # the setup families the trader retired: no new trade, no alert, their record kept
    "paused": True,  # CLAUDE.md: a fresh start is paused, the trader starts it. the trader paused the system: the detector looks for nothing new until resumed
}
_settings_lock = threading.Lock()


def load_settings(strict=False):
    got = (
        reviews_files.read_strict(SETTINGS_FILE, {})
        if strict
        else shared.read_json_file(SETTINGS_FILE, {})
    )
    out = json.loads(json.dumps(SETTINGS_DEFAULTS))
    if isinstance(got, dict):
        for k, v in got.items():
            if k == "account" and isinstance(v, dict):
                out["account"].update(
                    {a: b for a, b in v.items() if a in out["account"]}
                )
            elif k in out and k != "account":
                out[k] = v
    return out


def set_settings(body):
    """The fields given change, the others stay. Each is checked: a wrong one is refused with its reason."""
    if not isinstance(body, dict):
        raise HttpError(400, "bad_request", "Settings are an object.")
    with _settings_lock:
        cur = load_settings(
            strict=True
        )  # never the defaults saved over settings that could not be read
        if "sounds" in body:
            cur["sounds"] = bool(body["sounds"])
        if "paused" in body:
            cur["paused"] = bool(body["paused"])
        if "claude" in body:
            cur["claude"] = bool(body["claude"])
        if "riskPct" in body:
            r = body["riskPct"]
            if not shared._is_number(r) or not 0.1 <= float(r) <= 5:
                raise HttpError(400, "bad_request", "Risk per trade: 0.1 to 5 percent.")
            cur["riskPct"] = float(r)
        if "account" in body:
            a = body["account"] if isinstance(body["account"], dict) else {}
            lim = {
                "size": (100, 10000000),
                "passPct": (1, 100),
                "floorPct": (1, 100),
                "dayLossPct": (0.1, 100),
            }
            for k, (lo, hi) in lim.items():
                if k in a:
                    if not shared._is_number(a[k]) or not lo <= float(a[k]) <= hi:
                        raise HttpError(
                            400, "bad_request", f"Account {k}: {lo} to {hi}."
                        )
                    cur["account"][k] = float(a[k])
            if (
                "startAt" in a
            ):  # the evaluation's first day, YYYY-MM-DD (from midnight Berlin time) or a minute
                v = a["startAt"]
                if isinstance(v, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", v):
                    v = int(
                        dt.datetime.fromisoformat(v)
                        .replace(tzinfo=trader_book.BERLIN)
                        .timestamp()
                        * 1000
                    )
                if not shared._is_number(v) or not 1.5e12 <= float(v) <= 4e12:
                    raise HttpError(
                        400, "bad_request", "Account startAt: a day written YYYY-MM-DD."
                    )
                cur["account"]["startAt"] = int(v)
        if "coins" in body:
            coins = body["coins"] if isinstance(body["coins"], list) else None
            if coins is None or any(c not in candle_store.PAIRS for c in coins):
                raise HttpError(
                    400, "bad_request", "Coins: a list of the Cockpit's coins."
                )
            cur["coins"] = sorted(set(coins))
        if "retired" in body:
            s = body["retired"] if isinstance(body["retired"], list) else None
            if s is None or len(s) > 200 or any(not isinstance(x, str) for x in s):
                raise HttpError(400, "bad_request", "Retired: a list of setup names.")
            cur["retired"] = sorted(
                {
                    reviews_replies.plain_text(reviews_files._text(x, 120)).strip()
                    for x in s
                }
                - {""}
            )
        os.makedirs(os.path.dirname(SETTINGS_FILE), exist_ok=True)
        tmp = SETTINGS_FILE + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(cur, f, indent=1)
        reviews_files.replace_file(tmp, SETTINGS_FILE)
    return cur


# ---- the trader's data (Settings): everything personal exported as one file, or deleted for good on a typed word. The
# market data (the candle store, the history, the map) is public and stays.
PERSONAL_REVIEWS_FILES = (
    "trades.json",
    "trades-log.jsonl",
    "system-notes.json",
)


def _courses_export():
    """Every Simulator course's events, as its log keeps them (cockpit/data/simulator/<course>/events.jsonl): his days,
    drawings, positions and words are his data. A line that cannot be read is left out, never the rest of the course. The
    events keep the true times and dates of his days: this is his own export, so the shift of a blind day (Blind times,
    simulator_rounds.shift) is never applied here."""
    root, courses = os.path.join(shared.JOURNAL_DIR, "simulator"), {}
    if not os.path.isdir(root):
        return courses
    for cid in sorted(os.listdir(root)):
        path = os.path.join(root, cid, "events.jsonl")
        if not os.path.isfile(path):
            continue
        events = []
        with open(path, "rb") as f:
            for line in f:
                try:
                    events.append(json.loads(line.decode("utf-8")))
                except (
                    ValueError
                ):  # UnicodeDecodeError is one: a line cut by a crash mid write
                    continue
        courses[cid] = events
    return courses


def export_data():
    reviews = {}
    for name in ("trades.json", "system-notes.json"):
        reviews[name.rsplit(".", 1)[0]] = shared.read_json_file(
            os.path.join(shared.REVIEWS_DIR, name), []
        )
    return {
        "exportedAt": clock.now_ms(),
        "about": "Everything the Nexus Cockpit keeps about you: the reviews with their talks and versions, what the system missed, and every simulation with its days, drawings, positions, reasons, setups and words. The market data is public and not in it.",
        "review": reviews,
        "simulator": {"courses": _courses_export()},
    }


def delete_data(body):
    """Everything personal deleted for good: the reviews, the notes, the backups."""
    if not isinstance(body, dict) or body.get("confirm") != "DELETE":
        raise HttpError(400, "bad_request", "Type DELETE to delete everything.")
    # each file on its own, so one another program holds (OneDrive, a scanner) never stops the rest; what stayed is said
    gone, kept = [], []

    def remove(path, name):
        try:
            os.remove(path)
            gone.append(name)
        except FileNotFoundError:
            pass
        except OSError as e:
            log.warning("%s could not be deleted: %s", name, e)
            kept.append(name)

    folder = os.path.join(shared.JOURNAL_DIR, "backups")
    if os.path.isdir(folder):
        shutil.rmtree(folder, ignore_errors=True)
        (kept if os.path.isdir(folder) else gone).append(os.path.basename(folder))
    for name in PERSONAL_REVIEWS_FILES:
        remove(os.path.join(shared.REVIEWS_DIR, name), "reviews/" + name)
    log.warning(
        "the trader deleted everything personal: %s%s",
        ", ".join(gone) or "nothing was there",
        f" (kept, held by another program: {', '.join(kept)})" if kept else "",
    )
    return {"ok": not kept, "deleted": gone, "kept": kept}
