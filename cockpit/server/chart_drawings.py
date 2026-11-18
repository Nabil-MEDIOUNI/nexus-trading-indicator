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
    return shared.read_json_file(_drawings_file(coin), [])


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


_drawings_lock = threading.Lock()
