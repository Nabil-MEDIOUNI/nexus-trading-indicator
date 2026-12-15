"""The lab's answers (LAB.md, research/lab): what the trader says on a quick page of the lab, one file a sheet, in the
lab's folder of the data home. Nothing else reads or writes there, and no answer touches his data in cockpit/data.

  GET  /api/lab/sheet?name=<name>                  a sheet the lab saved (its examples), as the lab wrote it
  GET  /api/lab/answers?sheet=<name>               {"sheet", "answers": {id: {"answer", "why", "at"}}}
  POST /api/lab/answers {sheet, id, answer, why}   saves one answer, and returns the sheet's answers

An answer is "yes" or "no", with its why in his words. On a blind batch (LAB.md Step 5) it is "trade" or "no trade": a
trade carries its side, entry, stop and target as he drew them on the chart, and the time of its entry. Both carry the
replay's moment when he answered and the furthest moment he had played to before, so the lab knows whether he said why
before the result, and the day's drawings as he left them (his levels, kept with the lab, never in his chart's). A later answer to the same id replaces it, and the one before is
kept in its "earlier" list, so nothing he said is lost."""

import json
import os
import re
import threading

import clock
from data_home import data_home
from http_utils import HttpError

# the lab's folder of the data home. A server with its own data folder (a test, a probe: NEXUS_JOURNAL_DIR) keeps the lab
# inside that folder, so it never reads or writes the trader's lab
_HOME = (
    os.path.join(os.environ["NEXUS_JOURNAL_DIR"], "lab")
    if os.environ.get("NEXUS_JOURNAL_DIR")
    else data_home("lab")
)
ROOT = os.path.join(_HOME, "answers")  # a test moves it
SHEETS = os.path.join(_HOME, "sheets")
NAME = re.compile(r"^[a-z0-9][a-z0-9.-]{0,63}$")
ANSWERS = ("yes", "no", "trade", "no trade")
WHY_MAX = 2000
DRAWINGS_MAX = 300
_LOCK = threading.Lock()


def _file(sheet):
    if not isinstance(sheet, str) or not NAME.match(sheet):
        raise HttpError(
            400,
            "bad_request",
            "Send the sheet's name: small letters, digits, dots and dashes.",
        )
    return os.path.join(ROOT, sheet + ".json")


def _number(v):
    return (
        isinstance(v, (int, float))
        and not isinstance(v, bool)
        and v == v
        and abs(v) != float("inf")
    )


def _trade(body):
    """A trade of a blind batch: long or short, its entry, stop and target, the stop on the far side of the entry from
    the target, and the time of its entry."""
    t = body.get("trade")
    if not isinstance(t, dict) or t.get("side") not in ("long", "short"):
        raise HttpError(400, "bad_request", "Send the trade: long or short.")
    if not all(_number(t.get(k)) and t.get(k) > 0 for k in ("entry", "stop", "target")):
        raise HttpError(
            400, "bad_request", "Send the trade's entry, stop and target as prices."
        )
    if not _number(t.get("time")):
        raise HttpError(400, "bad_request", "Send the time of the trade's entry.")
    up = t["side"] == "long"
    if (
        (t["stop"] >= t["entry"] or t["target"] <= t["entry"])
        if up
        else (t["stop"] <= t["entry"] or t["target"] >= t["entry"])
    ):
        raise HttpError(
            400,
            "bad_request",
            "The stop and the target must be on either side of the entry.",
        )
    return {
        "side": t["side"],
        "entry": t["entry"],
        "stop": t["stop"],
        "target": t["target"],
        "time": int(t["time"]),
    }


def sheet_of(name):
    """A sheet the lab saved, read as it is. 404 when the lab has not made it yet."""
    if not isinstance(name, str) or not NAME.match(name):
        raise HttpError(400, "bad_request", "Send the sheet's name.")
    try:
        with open(os.path.join(SHEETS, name + ".json"), encoding="utf-8") as fh:
            return json.load(fh)
    except FileNotFoundError:
        raise HttpError(
            404, "not_found", "The lab has not made this sheet yet."
        ) from None


def read(sheet):
    f = _file(sheet)
    try:
        with open(f, encoding="utf-8") as fh:
            answers = json.load(fh).get("answers", {})
    except FileNotFoundError:
        answers = {}
    return {"sheet": sheet, "answers": answers}


def save(body):
    body = body if isinstance(body, dict) else {}
    sheet, key = body.get("sheet"), body.get("id")
    if isinstance(sheet, str) and sheet.startswith("pg-deck-"):
        # a deck day is answered through /api/lab/deck/answer only, which checks its moment and keeps the first answer
        raise HttpError(
            400,
            "bad_request",
            "A day of the practice deck is answered in its own panel.",
        )
    f = _file(sheet)
    if not isinstance(key, str) or not 0 < len(key) <= 120:
        raise HttpError(400, "bad_request", "Send the example's id.")
    if body.get("answer") not in ANSWERS:
        raise HttpError(400, "bad_request", "Answer yes or no, or trade or no trade.")
    trade = _trade(body) if body["answer"] == "trade" else None
    drawings = body.get("drawings")
    if drawings is not None and (
        not isinstance(drawings, list)
        or len(drawings) > DRAWINGS_MAX
        or len(json.dumps(drawings)) > 200_000
    ):
        raise HttpError(400, "bad_request", f"Send {DRAWINGS_MAX} drawings or fewer.")
    moments = {k: body.get(k) for k in ("moment", "seen") if body.get(k) is not None}
    for k, v in moments.items():
        if not _number(v):
            raise HttpError(
                400, "bad_request", f"Send the {k} as a time in milliseconds."
            )
    why = body.get("why") if isinstance(body.get("why"), str) else ""
    if len(why) > WHY_MAX:
        raise HttpError(
            400, "bad_request", f"Say why in {WHY_MAX} characters or fewer."
        )
    with _LOCK:
        answers = read(sheet)["answers"]
        now = {
            "answer": body["answer"],
            "why": why.strip(),
            "at": clock.now_ms(),
        }
        if trade:
            now["trade"] = trade
        if drawings is not None:
            now["drawings"] = drawings
        now.update({k: int(v) for k, v in moments.items()})
        before = answers.get(key)
        if before:
            now["earlier"] = before.pop("earlier", []) + [before]
        answers[key] = now
        os.makedirs(ROOT, exist_ok=True)
        tmp = f + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump({"sheet": sheet, "answers": answers}, fh, indent=1)
        os.replace(tmp, f)
    return read(sheet)
