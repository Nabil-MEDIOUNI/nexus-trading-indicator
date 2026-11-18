"""The journal: the trades the trader logs by hand (journal.json and their screenshots). Reading it, saving it,
checking what a save may carry, and the handler's journal answers."""

import base64
import json
import logging
import os
import re
import shutil
import time
import urllib.parse

import reviews_files
import http_utils
import shared
from http_utils import HttpError

log = logging.getLogger("nexus")


def _read_journal_file(path):
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)
    if not isinstance(data, list):
        raise ValueError("the journal must be a list of trades")
    return data


def _set_aside(path, name):
    """Keep a broken file for the trader instead of deleting it."""
    dest = os.path.join(shared.JOURNAL_DIR, f"{name}-{time.time_ns()}")
    os.replace(path, dest)
    log.error("kept the unreadable file as %s", dest)


def _recover_journal():
    """journal.json cannot be read: keep it aside, restore the one step back backup when it is readable, else start empty."""
    _set_aside(shared.JOURNAL_FILE, "journal.corrupt")
    recovered = []
    backup = shared.JOURNAL_FILE + ".bak"
    if os.path.exists(backup):
        try:
            recovered = _read_journal_file(backup)
        except (ValueError, OSError):
            _set_aside(backup, "journal.json.bak.corrupt")
    tmp = shared.JOURNAL_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(recovered, f, indent=2)
    reviews_files.replace_file(tmp, shared.JOURNAL_FILE)
    log.warning("journal.json was unreadable, restored %d trades", len(recovered))
    return recovered


def load_journal():
    with shared.JOURNAL_LOCK:
        if not os.path.exists(shared.JOURNAL_FILE):
            return []
        try:
            return _read_journal_file(shared.JOURNAL_FILE)
        except (ValueError, OSError) as err:
            log.error("journal.json cannot be read: %s", err)
            return _recover_journal()


def save_journal(entries):
    os.makedirs(shared.JOURNAL_DIR, exist_ok=True)
    tmp = shared.JOURNAL_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        # the text made in one piece, then one write (see reviews_store._write)
        f.write(json.dumps(entries, indent=2))
    if os.path.exists(shared.JOURNAL_FILE):
        shutil.copyfile(
            shared.JOURNAL_FILE, shared.JOURNAL_FILE + ".bak"
        )  # one step back if an edit or delete was a mistake
    reviews_files.replace_file(tmp, shared.JOURNAL_FILE)


EDITABLE_TEXT = [
    "coin",
    "tf",
    "sess",
    "pattern",
    "grade",
    "entryNote",
    "exitNote",
    "detectionVerdict",
]
EDITABLE_NUMBER = [
    "entry",
    "stop",
    "target",
    "riskUsd",
    "rMultiple",
    "dollarResult",
    "time",
]
EDITABLE_OBJECTS = ["detectionSnapshot", "entryCandles"]
EDITABLE_NUMERIC_FIELDS = [
    "atrAtEntry",
    "prevDailyHigh",
    "prevDailyLow",
    "prevH4High",
    "prevH4Low",
    "prevWeekHigh",
    "prevWeekLow",
]


# What a journal save may carry. Anything else in the body is ignored, wrong types are refused.
JOURNAL_TEXT = [
    "coin",
    "tf",
    "sess",
    "pattern",
    "grade",
    "entryNote",
    "exitNote",
    "detectionVerdict",
]
JOURNAL_NUMBERS = [
    "time",
    "entry",
    "stop",
    "target",
    "rewardR",
    "riskUsd",
    "rMultiple",
    "dollarResult",
    "resolvedTime",
    "exitPrice",
]


# Objects that trades journaled before the 2026-09-28 reset may carry; checked so a restored old record still saves.
JOURNAL_OBJECTS = ["context", "afterExit", "exitContext"]
MAX_OBJECT = 200_000
MAX_TEXT = 5000
MAX_SHOT = 10 * 1024 * 1024


def check_journal_payload(data):
    """A clear 400 for a save with a wrong type or size. Old clients that send fewer fields keep working."""

    def bad(msg):
        raise HttpError(400, "bad_request", msg)

    eid = data.get("id")
    if eid is not None and not (isinstance(eid, str) and 0 < len(eid) <= 300):
        bad("id must be a text of 1 to 300 characters.")
    if data.get("status") not in (None, "open", "closed"):
        bad("status must be open or closed.")
    if data.get("outcome") not in (None, "win", "loss", "breakeven"):
        bad("outcome must be win, loss or breakeven.")
    for k in JOURNAL_TEXT:
        v = data.get(k)
        if v is not None and not (isinstance(v, str) and len(v) <= MAX_TEXT):
            bad(f"{k} must be text of at most {MAX_TEXT} characters.")
    for k in JOURNAL_NUMBERS:
        v = data.get(k)
        if v is not None and not shared._is_number(v):
            bad(f"{k} must be a number.")
    if data.get("dir") not in (None, 1, -1):
        bad("dir must be 1 (long) or -1 (short).")
    if data.get("source") not in (None, "manual"):
        bad("source must be manual.")
    if data.get("origin") not in (None, "missed"):
        bad("origin must be missed.")
    coin = data.get("coin")
    if coin is not None and not (
        isinstance(coin, str) and re.fullmatch(r"[A-Z0-9]{2,10}", coin)
    ):
        bad("coin must be 2 to 10 capital letters or digits.")
    for k in ("taken", "followedRules", "autoSettled"):
        if data.get(k) is not None and not isinstance(data[k], bool):
            bad(f"{k} must be true or false.")
    for k in ("snapshot", "detectionSnapshot"):
        if data.get(k) is not None and not isinstance(data[k], dict):
            bad(f"{k} must be an object.")
    if data.get("exitKind") not in (None, "stop", "target"):
        bad("exitKind must be stop or target.")
    for k in JOURNAL_OBJECTS:
        v = data.get(k)
        if v is not None and not (
            isinstance(v, dict) and len(json.dumps(v)) <= MAX_OBJECT
        ):
            bad(f"{k} must be an object of at most {MAX_OBJECT // 1000} KB.")
    candles = data.get("entryCandles")
    if candles is not None and not (isinstance(candles, list) and len(candles) <= 5000):
        bad("entryCandles must be a list of at most 5000 candles.")
    for k in EDITABLE_NUMERIC_FIELDS:
        if data.get(k) is not None and not shared._is_number(data[k]):
            bad(f"{k} must be a number.")
    for k in ("entryScreenshot", "exitScreenshot"):
        v = data.get(k)
        if v is not None and not (isinstance(v, str) and len(v) <= MAX_SHOT):
            bad(f"{k} must be an image as text of at most 10 MB.")


def remove_screenshot(rel_path):
    """Delete a screenshot file. Only the file name counts, so a crafted path can never leave the screenshots folder."""
    if not rel_path:
        return
    name = os.path.basename(str(rel_path).replace("\\", "/"))
    if not name or name in (".", ".."):
        return
    full = os.path.abspath(os.path.join(shared.SCREENSHOT_DIR, name))
    if full.startswith(
        os.path.abspath(shared.SCREENSHOT_DIR) + os.sep
    ) and os.path.isfile(full):
        os.remove(full)


def _unchanged(old, new):
    """True when an edited value equals the saved one (numbers compared as numbers, empty and None alike)."""
    if old in (None, "") and new in (None, ""):
        return True
    if isinstance(old, (int, float)) and not isinstance(old, bool):
        try:
            return abs(float(new) - float(old)) <= 1e-9 * max(1.0, abs(float(old)))
        except (TypeError, ValueError):
            return False
    return old == new


class JournalRoutes:
    """The handler's journal answers: a trade saved, edited or deleted, and its screenshot.
    server.AppHandler inherits it."""

    def serve_screenshot(self, url_path):
        """Screenshots live in the journal folder, which can sit outside the app folder (tests use a temp one)."""
        name = os.path.basename(urllib.parse.unquote(url_path))
        full = os.path.abspath(os.path.join(shared.SCREENSHOT_DIR, name))
        if (
            not name
            or not full.startswith(os.path.abspath(shared.SCREENSHOT_DIR) + os.sep)
            or not os.path.isfile(full)
            or os.path.splitext(name)[1].lower() not in (".png", ".jpg", ".jpeg")
        ):
            self._json(404, {"error": "no such screenshot", "code": "not_found"})
            return
        self._send_file(full, "no-cache")

    def handle_journal_write(self):
        try:
            data = http_utils.read_json(self.headers, self.rfile)
        except HttpError as err:
            if err.status == 413:
                self.close_connection = True
                raise
            self._json(
                400, {"error": f"bad request body: {err.message}", "code": err.code}
            )
            return
        check_journal_payload(data)
        with shared.JOURNAL_LOCK:
            self._journal_write_locked(data)

    def _journal_write_locked(self, data):
        if data.get("edit"):
            self.handle_journal_edit(data)
            return

        entry_id = data.get("id") or f"trade-{int(time.time() * 1000)}"
        entries = load_journal()
        existing = next((e for e in entries if e.get("id") == entry_id), None)
        if data.get("autoSettled"):
            if existing is None:
                self._json(404, {"error": "no such trade", "code": "not_found"})
                return
            if existing.get("status") != "open" or existing.get("manualOverride"):
                self._json(200, {"ok": True, "entry": existing})
                return
        if data.get("status") == "open":
            self._check_open_prices(data, existing)
        entry = dict(existing) if existing else {"id": entry_id}

        # Fields present on open (a fresh entry always carries these; a close
        # request only carries the outcome fields and omits them).
        for field in [
            "coin",
            "tf",
            "time",
            "sess",
            "pattern",
            "dir",
            "grade",
            "entry",
            "stop",
            "target",
            "rewardR",
            "riskUsd",
            "snapshot",
            "source",
            "origin",
            "taken",
            "context",
            "setup",  # the ledger's trade knows its setup, its review, how the trader felt and what went wrong
            "emotions",
            "mistakes",
            "reviewId",
        ]:
            if field in data:
                entry[field] = data[field]

        for field in EDITABLE_OBJECTS:
            if field in data:
                entry[field] = data[field]
        for field in EDITABLE_NUMERIC_FIELDS:
            if field in data and data[field] is not None:
                entry[field] = float(data[field])

        status = data.get("status")
        if status == "open":
            for k in (
                "outcome",
                "rMultiple",
                "dollarResult",
                "closedAt",
                "resolvedTime",
                "exitPrice",
                "exitKind",
                "manualOverride",
                "autoSettled",
                "afterExit",
                "exitContext",
            ):
                entry.pop(k, None)
            entry["status"] = "open"
            entry["openedAt"] = time.time()
            entry["entryNote"] = data.get("entryNote", "")
            saved_path = self._save_screenshot(
                entry_id, "entry", data.get("entryScreenshot")
            )
            if saved_path is not None:
                entry["entryScreenshot"] = saved_path
        elif status == "closed":
            entry["status"] = "closed"
            entry["closedAt"] = time.time()
            entry["outcome"] = data.get("outcome")
            entry["rMultiple"] = data.get("rMultiple")
            entry["dollarResult"] = data.get("dollarResult")
            for k in ("resolvedTime", "exitPrice", "exitKind"):
                if data.get(k) is not None:
                    entry[k] = data[k]
                else:
                    entry.pop(k, None)
            if data.get("autoSettled"):
                entry["autoSettled"] = True
                entry.pop("manualOverride", None)
            else:  # a result the trader set by hand is never overwritten by the automatic settling
                entry["manualOverride"] = True
                entry.pop("autoSettled", None)
            entry["exitNote"] = data.get("exitNote", "")
            entry["followedRules"] = data.get("followedRules", True)
            entry["detectionVerdict"] = data.get("detectionVerdict", "")
            saved_path = self._save_screenshot(
                entry_id, "exit", data.get("exitScreenshot")
            )
            if saved_path is not None:
                entry["exitScreenshot"] = saved_path

        entries = [e for e in entries if e.get("id") != entry_id]
        entries.append(entry)
        save_journal(entries)
        self._json(200, {"ok": True, "entry": entry})

    def _check_open_prices(self, data, existing):
        """A trade that opens needs real prices on the right sides, and an entry time that is not in the future."""
        merged = dict(existing or {})
        merged.update({k: v for k, v in data.items() if v is not None})
        touches_prices = any(
            k in data for k in ("entry", "stop", "target", "dir", "time")
        )
        if existing is not None and not touches_prices:
            return
        if existing is None and not touches_prices and data.get("source") != "manual":
            return  # a bare save with no trade data has nothing to check
        try:
            entry, stop, target = (
                float(merged["entry"]),
                float(merged["stop"]),
                float(merged["target"]),
            )
            direction = int(merged["dir"])
        except (KeyError, TypeError, ValueError):
            raise HttpError(
                400,
                "bad_request",
                "A trade needs an entry, a stop loss, a take profit and a side.",
            )
        if not (entry > 0 and stop > 0 and target > 0):
            raise HttpError(
                400,
                "bad_request",
                "Entry, stop loss and take profit must be above zero.",
            )
        ok = (stop < entry < target) if direction == 1 else (target < entry < stop)
        if not ok:
            raise HttpError(
                400,
                "bad_request",
                "The stop loss and the take profit must sit on the correct sides of the entry.",
            )
        t = merged.get("time")
        if shared._is_number(t) and t > time.time() * 1000 + 5 * 60 * 1000:
            raise HttpError(400, "bad_request", "The entry time is in the future.")

    def _save_screenshot(self, entry_id, tag, image_b64):
        """Decode and save a base64 screenshot, returning its relative path,
        or None if no image was given (leaves any existing one untouched)."""
        if not image_b64:
            return None
        os.makedirs(shared.SCREENSHOT_DIR, exist_ok=True)
        header, _, b64data = image_b64.partition(",")
        if not b64data:
            b64data = header
            header = ""
        try:
            raw = base64.b64decode(b64data, validate=False)
        except ValueError:
            raise HttpError(
                400, "bad_request", "The screenshot is not a valid image."
            ) from None
        # the bytes say what the image is (a PNG or a JPEG, nothing else is kept), and the file is replaced whole
        if raw.startswith(b"\x89PNG\r\n\x1a\n"):
            ext = "png"
        elif raw.startswith(b"\xff\xd8\xff"):
            ext = "jpg"
        else:
            raise HttpError(
                400, "bad_request", "The screenshot is not a PNG or a JPEG image."
            )
        safe_id = re.sub(r"[^A-Za-z0-9._-]", "_", str(entry_id))
        filename = f"{safe_id}-{tag}.{ext}"
        filepath = os.path.join(shared.SCREENSHOT_DIR, filename)
        tmp = filepath + ".tmp"
        with open(tmp, "wb") as f:
            f.write(raw)
        reviews_files.replace_file(tmp, filepath)
        return f"screenshots/{filename}"

    def handle_journal_edit(self, data):
        """Change any field of a saved trade. The reward to risk is recomputed here so it can never disagree with the prices."""
        entry_id = data.get("id")
        entries = load_journal()
        entry = next((e for e in entries if e.get("id") == entry_id), None)
        if entry is None:
            self._json(404, {"error": "no such trade", "code": "not_found"})
            return
        fields = data.get("fields") or {}
        # The edit form sends every field. Only a value that really changed counts: saving a note or a screenshot must not
        # turn an automatic exit into a result set by hand and wipe its exit candle and after-exit follow-up (a bug until 2026-09-24).
        fields = {k: v for k, v in fields.items() if not _unchanged(entry.get(k), v)}
        try:
            for k in EDITABLE_TEXT:
                if k in fields:
                    entry[k] = str(fields[k] if fields[k] is not None else "")
            for k in EDITABLE_NUMBER:
                if k in fields:
                    v = fields[k]
                    entry[k] = None if v in (None, "") else float(v)
            for k in EDITABLE_OBJECTS:
                if k in fields:
                    entry[k] = fields[k]
            for k in EDITABLE_NUMERIC_FIELDS:
                if k in fields:
                    v = fields[k]
                    entry[k] = None if v in (None, "") else float(v)
            if "dir" in fields:
                if int(fields["dir"]) not in (1, -1):
                    raise ValueError("direction must be 1 (long) or -1 (short)")
                entry["dir"] = int(fields["dir"])
            if "followedRules" in fields:
                entry["followedRules"] = bool(fields["followedRules"])
            if "outcome" in fields:
                if fields["outcome"] not in ("win", "loss", "breakeven", "", None):
                    raise ValueError("outcome must be win, loss or breakeven")
                entry["outcome"] = fields["outcome"] or None
            if "status" in fields:
                if fields["status"] not in ("open", "closed"):
                    raise ValueError("status must be open or closed")
                if fields["status"] == "open" and entry.get("status") == "closed":
                    for k in [
                        "outcome",
                        "rMultiple",
                        "dollarResult",
                        "closedAt",
                        "resolvedTime",
                        "exitPrice",
                        "exitKind",
                        "autoSettled",
                        "afterExit",
                        "exitContext",
                    ]:
                        entry.pop(k, None)
                if fields["status"] == "closed" and entry.get("status") != "closed":
                    entry["closedAt"] = time.time()
                entry["status"] = fields["status"]
            if "outcome" in fields:
                # a result set by hand: the level the settling found no longer describes it
                entry.pop("exitKind", None)
                entry.pop("afterExit", None)
                entry.pop("exitContext", None)
            if "status" in fields or "outcome" in fields:
                if entry.get("status") == "closed":
                    entry["manualOverride"] = (
                        True  # a result set by hand is never overwritten by the automatic settling
                    )
                    entry.pop("autoSettled", None)
                else:
                    entry.pop("manualOverride", None)
            if entry.get("status") == "closed" and any(
                k in fields for k in ("entry", "stop", "target", "time", "dir")
            ):
                for k in (
                    "resolvedTime",
                    "exitPrice",
                    "exitKind",
                    "afterExit",
                    "exitContext",
                ):
                    entry.pop(
                        k, None
                    )  # the candle that decided the old prices no longer applies
            for k in ["entry", "stop", "target"]:
                if entry.get(k) is not None and float(entry[k]) <= 0:
                    raise ValueError(f"{k} must be above zero")
            e, st, tg = entry.get("entry"), entry.get("stop"), entry.get("target")
            if e is not None and st is not None and tg is not None and e != st:
                entry["rewardR"] = round(abs(tg - e) / abs(e - st), 2)
        except (ValueError, TypeError) as err:
            self._json(400, {"error": str(err), "code": "bad_request"})
            return
        for tag, key in (("entry", "entryScreenshot"), ("exit", "exitScreenshot")):
            if data.get("remove" + tag.capitalize() + "Screenshot"):
                remove_screenshot(entry.pop(key, None))
            if data.get(key):
                saved = self._save_screenshot(entry_id, tag, data[key])
                if saved is not None:
                    entry[key] = saved
        entry["editedAt"] = time.time()
        save_journal([entry if x.get("id") == entry_id else x for x in entries])
        self._json(200, {"ok": True, "entry": entry})

    def handle_journal_delete(self):
        with shared.JOURNAL_LOCK:
            self._journal_delete_locked()

    def _journal_delete_locked(self):
        parsed = urllib.parse.urlparse(self.path)
        qs = urllib.parse.parse_qs(parsed.query)
        entry_id = qs.get("id", [None])[0]
        if not entry_id:
            self._json(400, {"error": "missing id", "code": "bad_request"})
            return
        entries = load_journal()
        gone = next((e for e in entries if e.get("id") == entry_id), None)
        if gone is None:
            self._json(404, {"error": "no such trade", "code": "not_found"})
            return
        kept = [e for e in entries if e.get("id") != entry_id]
        save_journal(kept)
        for key in ("entryScreenshot", "exitScreenshot"):
            remove_screenshot(gone.get(key))
        self._json(200, {"ok": True, "deleted": entry_id})
