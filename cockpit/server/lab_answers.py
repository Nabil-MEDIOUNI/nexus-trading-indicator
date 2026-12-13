"""The lab's answers (LAB.md, research/lab): what the trader says on a quick page of the lab, one file a sheet, in the
lab's folder of the data home. Nothing else reads or writes there, and no answer touches his data in cockpit/data.

  GET  /api/lab/sheet?name=<name>                  a sheet the lab saved (its examples), as the lab wrote it
  GET  /api/lab/answers?sheet=<name>               {"sheet", "answers": {id: {"answer", "why", "at"}}}
  POST /api/lab/answers {sheet, id, answer, why}   saves one answer, and returns the sheet's answers

An answer is "yes" or "no", with its why in his words. A later answer to the same id replaces it, and the one before is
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
ANSWERS = ("yes", "no")
WHY_MAX = 2000
_LOCK = threading.Lock()


def _file(sheet):
    if not isinstance(sheet, str) or not NAME.match(sheet):
        raise HttpError(
            400,
            "bad_request",
            "Send the sheet's name: small letters, digits, dots and dashes.",
        )
    return os.path.join(ROOT, sheet + ".json")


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
    f = _file(sheet)
    if not isinstance(key, str) or not 0 < len(key) <= 120:
        raise HttpError(400, "bad_request", "Send the example's id.")
    if body.get("answer") not in ANSWERS:
        raise HttpError(400, "bad_request", "Answer yes or no.")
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
