"""What the trader and Claude agreed (common-ground.json): the sentences kept across trades, and the lines of a setup's
script (a step, when it still counts, when not). Pure file storage, no HTTP: server.py maps the routes onto these
functions."""

import json
import os
import random

import reviews_files
from reviews_files import StoreError, _lock, _text


# ---- the common ground: what the trader taught Claude, kept for every trade; a rule belongs to a setup's name
def _ground_path(reviews_dir):
    return os.path.join(reviews_dir, "common-ground.json")


KINDS = ("step", "valid", "invalid")


def _whole(x):
    """A kept sentence with every field: one from before the script is a step that must hold."""
    return dict(
        x,
        kind=x.get("kind") if x.get("kind") in KINDS else "step",
        must=x.get("must") is not False,
        on=x.get("on") or "",
    )


def ground(reviews_dir):
    """What the trader and Claude agreed, and each setup's script. A sentence with no setup holds for every trade.
    One with a setup's name is a line of that setup's script: kind "step" (in the file's order, must or nice to have, on: what
    it rests on), "valid" (a case where the setup still counts) or "invalid" (what makes it not count)."""
    with _lock:
        got = reviews_files._read_json(_ground_path(reviews_dir), [])
        return (
            [_whole(x) for x in got if isinstance(x, dict)]
            if isinstance(got, list)
            else []
        )


def _ground_write(reviews_dir, items):
    os.makedirs(reviews_dir, exist_ok=True)
    tmp = _ground_path(reviews_dir) + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(items, f, indent=1)
    reviews_files.replace_file(tmp, _ground_path(reviews_dir))


def ground_add(reviews_dir, text, setup="", trade=None, kind="step", must=True, on=""):
    text = _text(text if isinstance(text, str) else "", 400).strip()
    setup = _text(setup if isinstance(setup, str) else "", 120).strip()
    kind = "step" if kind is None else kind
    if not text:
        raise StoreError("write what you two agree on")
    if kind not in KINDS:
        raise StoreError(
            "a line of a script is a step, a case where it still counts, or one where it does not"
        )
    if kind != "step" and not setup:
        raise StoreError("name the setup first: this belongs to a setup's script")
    with _lock:
        items = reviews_files.read_strict(_ground_path(reviews_dir), [])
        if not any(
            x["text"].lower() == text.lower()
            and (x.get("setup") or "").lower() == setup.lower()
            for x in items
        ):
            items.append(
                {
                    "id": f"g{reviews_files._now()}{random.randint(0, 999)}",
                    "text": text,
                    "setup": setup,
                    "trade": trade if isinstance(trade, str) else None,
                    "at": reviews_files._now(),
                    "kind": kind,
                    "must": must is not False,
                    "on": _text(on if isinstance(on, str) else "", 40).strip(),
                }
            )
            # the cap is a setup's (60 lines, more is noise), not the whole file's (200 stopped Claude's reviews at the 24th
            # family's first script); the file itself holds 2000 at most
            mine = sum(
                1
                for x in items
                if (x.get("setup") or "").strip().lower() == setup.lower()
            )
            if mine > 60:
                raise StoreError(
                    "60 sentences a setup are kept at most: remove one first"
                )
            if len(items) > 2000:
                raise StoreError("2000 sentences are kept at most: remove one first")
            _ground_write(reviews_dir, items)
        return [_whole(x) for x in items]


def ground_update(reviews_dir, ground_id, changes):
    """One line changed in place: its words, must or nice to have, what it rests on, or its place (move: -1 up, 1 down, among
    the lines of the same setup and kind)."""
    changes = changes if isinstance(changes, dict) else {}
    with _lock:
        items = [
            _whole(x) for x in reviews_files.read_strict(_ground_path(reviews_dir), [])
        ]
        i = next((k for k, x in enumerate(items) if x.get("id") == ground_id), None)
        if i is None:
            raise StoreError("that sentence is not there any more")
        x = items[i]
        if "text" in changes:
            text = _text(
                changes["text"] if isinstance(changes["text"], str) else "", 400
            ).strip()
            if not text:
                raise StoreError("a line needs words: remove it instead")
            x["text"] = text
        if "must" in changes:
            x["must"] = changes["must"] is not False
        if "on" in changes:
            x["on"] = _text(
                changes["on"] if isinstance(changes["on"], str) else "", 40
            ).strip()
        if changes.get("move") in (-1, 1):
            same = [
                k
                for k, y in enumerate(items)
                if (y.get("setup") or "").lower() == (x.get("setup") or "").lower()
                and y["kind"] == x["kind"]
            ]
            at = same.index(i) + changes["move"]
            if 0 <= at < len(same):
                j = same[at]
                items[i], items[j] = items[j], items[i]
        _ground_write(reviews_dir, items)
        return items


def ground_remove(reviews_dir, ground_id):
    with _lock:
        items = reviews_files.read_strict(_ground_path(reviews_dir), [])
        left = [x for x in items if x.get("id") != ground_id]
        if len(left) == len(items):
            raise StoreError("that sentence is not there any more")
        _ground_write(reviews_dir, left)
        return [_whole(x) for x in left]
