"""The Chart page's drawings: one file a coin, what a save may carry."""

import json
import os
import threading

import candle_store
import reviews_files
import shared
from http_utils import HttpError


DRAWINGS_DIR = os.path.join(shared.JOURNAL_DIR, "drawings")
MAX_DRAWINGS = 2000
DRAWING_TOOLS = {"horzray", "path", "rect", "fib", "long", "short", "measure"}


def _drawings_file(coin):
    if coin not in candle_store.PAIRS:
        raise HttpError(400, "bad_request", "Unknown coin.")
    return os.path.join(DRAWINGS_DIR, f"{coin}.json")


def load_drawings(coin):
    """The trader's own drawings on one coin (they belong to the coin, not the timeframe, like on TradingView)."""
    return _own_ids(shared.read_json_file(_drawings_file(coin), []))


def _own_ids(drawings):
    """Each drawing has an id of its own: one without, or one that repeats another's, gets the next free one."""
    seen = set()
    for i, d in enumerate(drawings):
        name = d.get("id")
        if not isinstance(name, str) or not name:
            name = f"{d.get('tool')}-{i}"
        base, k = name, 2
        while name in seen:
            name, k = f"{base}~{k}", k + 1
        d["id"] = name
        seen.add(name)
    return drawings


def merge_drawings(coin, put, drop):
    """What one page changed: put (added or changed, by id) and drop (ids taken away), merged into what is kept, so two
    pages on one coin never write over each other's drawings."""
    if not isinstance(put, list) or not isinstance(drop, list):
        raise HttpError(400, "bad_request", "put and drop must be lists.")
    if not all(
        isinstance(d, dict) and isinstance(d.get("id"), str) and d["id"] for d in put
    ):
        raise HttpError(400, "bad_request", "A drawing needs its id.")
    with _drawings_lock:
        gone, by = {x for x in drop if isinstance(x, str)}, {d["id"]: d for d in put}
        kept = [d for d in load_drawings(coin) if d["id"] not in gone]
        items = [by.pop(d["id"], d) for d in kept]
        return save_drawings(coin, items + list(by.values()))


def save_drawings(coin, drawings):
    path = _drawings_file(coin)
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
    os.makedirs(DRAWINGS_DIR, exist_ok=True)
    with _drawings_lock:  # two saves of one coin at once (the debounce and the page's leave) never mix in one temp file
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(drawings, f)
        reviews_files.replace_file(tmp, path)
    return len(drawings)


_drawings_lock = threading.RLock()  # a merge holds it over its read and its write
