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
        # how many accounts he runs at once (his rule 13): each new trade goes to a free one, never to two
        "count": 1,
    },
    "riskPct": 1,  # what a trade risks, so the account can say R in percent
    "coins": [],  # empty: every coin
    "retired": [],  # the setup families the trader retired: no new trade, no alert, their record kept
    "paused": True,  # CLAUDE.md: a fresh start is paused, the trader starts it. the trader paused the system: the detector looks for nothing new until resumed
    # block I: the icon and the page say "not started yet" until the trader resumes once, then "paused by you since"
    # (pause_facts). The server writes these two, a request never sets them.
    "everResumed": False,
    "pausedSince": None,
    # the folder that keeps a copy of the newest backup set (desk_backup.py): Google Drive, an outside drive, a share
    "backupCopyTo": None,
    # the forming alert (autolab/questioner/forming.md), his word (19 Dec 2026): warned about 5 minutes before a trade
    # enters. near: {"min": minutes of travel} or {"atr": times the ATR of the 5m}, None for no near warning. The node
    # tools read the same default (tools/trader-settings.js)
    "near": {"min": 5},
    # his day for the phone: outside these Berlin hours an alert does not ring his phone (notify.held_outside_hours).
    # None: every hour
    "alertHours": {"from": "08:00", "to": "22:00"},
    # the bodyguard's rules on what Live proposes and the account takes (live_guard.py: earned, oneAtATime, dayStopR,
    # maxDay, maxSide, halfAtPct, hours, fitLimits). His own, so never set here: None, the book takes every trade
    "guard": None,
    # the trader, 21 Dec 2026: the Simulator and Search hidden until a full system exists. Off, every page opens in the
    # desk system (desk_mode.py). A test server keeps the Simulator by default (NEXUS_SIMULATOR=1)
    "simulator": os.environ.get("NEXUS_SIMULATOR") == "1",
}


def check_copy_folder(v):
    """The folder for the backup's copy, or None to keep none. Any full path the trader picks: an outside drive, a share, a
    synced folder (Google Drive for desktop, 2026-12-09: the trader keeps it there). Refused with its reason: not a full
    path, or the backups folder itself (the copy would be the set)."""
    if v is None or (isinstance(v, str) and not v.strip()):
        return None
    if not isinstance(v, str) or len(v) > 240:
        raise HttpError(400, "bad_request", "Backup copy: a folder's full path.")
    v = os.path.normpath(v.strip().strip('"'))
    if not os.path.isabs(v) or (os.name == "nt" and not os.path.splitdrive(v)[0]):
        raise HttpError(
            400,
            "bad_request",
            r"Backup copy: a folder's full path, for example G:\My Drive\Nexus backups.",
        )
    import desk_backup

    if os.path.normcase(v) == os.path.normcase(
        os.path.abspath(desk_backup.default_dir())
    ):
        raise HttpError(
            400,
            "bad_request",
            "Backup copy: that is the folder of the backups themselves. Choose another folder.",
        )
    return v


def check_near(v):
    """The near warning: {"min": 1 to 120} minutes of travel, {"atr": 0.1 to 10} times the ATR of the 5m, or None (off)."""
    if v is None:
        return None
    if isinstance(v, dict) and len(v) == 1:
        ((k, x),) = v.items()
        if k == "min" and shared._is_number(x) and 1 <= float(x) <= 120:
            return {"min": float(x)}
        if k == "atr" and shared._is_number(x) and 0.1 <= float(x) <= 10:
            return {"atr": float(x)}
    raise HttpError(
        400,
        "bad_request",
        "Near warning: minutes of travel from 1 to 120, or times the ATR of the 5m from 0.1 to 10, or off.",
    )


def check_alert_hours(v):
    """The phone's hours: {"from": "HH:MM", "to": "HH:MM"} Berlin, two different minutes, or None (every hour)."""
    if v is None:
        return None
    ok = (
        isinstance(v, dict)
        and set(v) == {"from", "to"}
        and all(
            isinstance(v[k], str) and re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", v[k])
            for k in ("from", "to")
        )
        and v["from"] != v["to"]
    )
    if not ok:
        raise HttpError(
            400,
            "bad_request",
            "Alert hours: from and to as two Berlin times, for example 08:00 and 22:00, or every hour.",
        )
    return {"from": v["from"], "to": v["to"]}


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


def pause_facts(settings=None):
    """The detector's pause, as desk_status.headline reads it: {"paused", "pausedSince", "everResumed"}. A settings file
    from before these keys that is not paused was resumed once."""
    s = settings or load_settings()
    paused = bool(s.get("paused"))
    return {
        "paused": paused,
        "pausedSince": s.get("pausedSince") if paused else None,
        "everResumed": bool(s.get("everResumed")) or not paused,
    }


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
            now = bool(body["paused"])
            if now and not cur["paused"]:
                cur["pausedSince"] = clock.now_ms()
            if not now:
                cur["everResumed"], cur["pausedSince"] = True, None
            cur["paused"] = now
        if "claude" in body:
            cur["claude"] = bool(body["claude"])
        if "simulator" in body:
            cur["simulator"] = bool(body["simulator"])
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
            if "count" in a:
                v = a["count"]
                if not shared._is_number(v) or int(v) != v or not 1 <= v <= 20:
                    raise HttpError(
                        400,
                        "bad_request",
                        "Accounts at once: a whole number from 1 to 20.",
                    )
                cur["account"]["count"] = int(v)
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
        if "backupCopyTo" in body:
            cur["backupCopyTo"] = check_copy_folder(body["backupCopyTo"])
            import desk_backup

            if desk_backup.KEEPER is not None:  # looked at now, not in ten minutes
                desk_backup.KEEPER.wake()
        if "near" in body:
            cur["near"] = check_near(body["near"])
        if "alertHours" in body:
            cur["alertHours"] = check_alert_hours(body["alertHours"])
        if "guard" in body:
            import live_guard

            try:
                cur["guard"] = live_guard.check(body["guard"])
            except ValueError as e:
                raise HttpError(400, "bad_request", str(e)) from None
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
    "live-choices.json",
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
    for name in ("trades.json", "system-notes.json", "live-choices.json"):
        reviews[name.rsplit(".", 1)[0]] = shared.read_json_file(
            os.path.join(shared.REVIEWS_DIR, name), []
        )
    return {
        "exportedAt": clock.now_ms(),
        "about": "Everything the Nexus Cockpit keeps about you: the reviews with their talks and versions, what the system missed, your take or skip of each Live alert, and every simulation with its days, drawings, positions, reasons, setups and words. The market data is public and not in it.",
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

    # the backup sets of the desk hold a copy of the data too: taken out of each, here and in the copy's folder. Only by the
    # desk that makes them: a test, a probe or a second server never touches a backup set (2026-12-09: a test server's
    # Delete everything stripped the trader's real set)
    try:
        import desk_backup

        if desk_backup.KEEPER is not None and desk_backup.drop_data():
            gone.append("your data in the backup sets")
    except OSError as e:
        log.warning("the data in the backup sets could not be deleted: %s", e)
        kept.append("your data in the backup sets")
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
