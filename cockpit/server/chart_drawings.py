"""The Chart page's drawings: one file a coin (and one beside it of the ids he deleted), what a save may carry."""

import json
import os
import threading

import candle_store
import clock
import drawing_changes
import reviews_files
import shared
from http_utils import HttpError


DRAWINGS_DIR = os.path.join(shared.JOURNAL_DIR, "drawings")
MAX_DRAWINGS = 2000
DRAWING_TOOLS = drawing_changes.DRAWING_TOOLS


def _drawings_file(coin):
    if coin not in candle_store.PAIRS:
        raise HttpError(400, "bad_request", "Unknown coin.")
    return os.path.join(DRAWINGS_DIR, f"{coin}.json")


def _dropped_file(coin):
    return _drawings_file(coin)[: -len(".json")] + ".dropped.json"


def load_drawings(coin):
    """The trader's own drawings on one coin (they belong to the coin, not the timeframe, like on TradingView)."""
    return drawing_changes.own_ids(shared.read_json_file(_drawings_file(coin), []))


def _kept(coin):
    """What a save begins from: a file that cannot be read now refuses the save, it never counts as no drawings."""
    return drawing_changes.own_ids(reviews_files.read_strict(_drawings_file(coin), []))


def merge_drawings(coin, put, drop, ages=None, back=None):
    """What one page changed, merged into what is kept (drawing_changes.py), so two pages on one coin never write over each
    other's drawings and a deleted one never comes back. Answers {"saved": how many are kept, "stale": what was not taken}."""
    try:
        put, drop, ages, back = drawing_changes.read(
            {"put": put, "drop": drop, "ages": ages, "back": back}
        )
    except drawing_changes.BadChange as e:
        raise HttpError(400, "bad_request", str(e)) from None
    with _drawings_lock:
        before = reviews_files.read_strict(_dropped_file(coin), {})
        items, dropped, stale = drawing_changes.merge(
            _kept(coin), before, put, drop, ages, clock.now_ms(), back
        )
        _check(items)
        if dropped != before:  # first the delete, then the list without it
            _write(_dropped_file(coin), dropped)
        _write(_drawings_file(coin), items)
        return {"saved": len(items), "stale": stale}


def save_drawings(coin, drawings):
    """The whole list in place of what is kept."""
    _drawings_file(coin)  # a coin it does not know is refused first
    _check(drawings)
    with _drawings_lock:
        before = reviews_files.read_strict(_dropped_file(coin), {})
        dropped = drawing_changes.replaced(
            _kept(coin), before, drawings, clock.now_ms()
        )
        if dropped != before:
            _write(_dropped_file(coin), dropped)
        _write(_drawings_file(coin), drawings)
    return len(drawings)


def _check(drawings):
    if not isinstance(drawings, list) or len(drawings) > MAX_DRAWINGS:
        raise HttpError(
            400, "bad_request", f"drawings must be a list of at most {MAX_DRAWINGS}."
        )
    for d in drawings:
        pts = d.get("points") if isinstance(d, dict) else None
        if (
            not isinstance(d, dict)
            or d.get("tool") not in DRAWING_TOOLS
            or not isinstance(pts, list)
            or not 1 <= len(pts) <= 200
            or not all(
                isinstance(p, dict)
                and shared._is_number(p.get("t"))
                and shared._is_number(p.get("p"))
                for p in pts
            )
        ):
            raise HttpError(
                400,
                "bad_request",
                "A drawing needs a known tool and its points (time and price).",
            )
    if len(json.dumps(drawings)) > 2_000_000:
        raise HttpError(400, "bad_request", "The drawings are too large.")


def _write(path, data):
    os.makedirs(DRAWINGS_DIR, exist_ok=True)
    with _drawings_lock:  # two saves of one coin at once (the debounce and the page's leave) never mix in one temp file
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(data, f)
        reviews_files.replace_file(tmp, path)


_drawings_lock = threading.RLock()  # a merge holds it over its read and its write
