"""The trades Live showed him as a proposal ("next", setting up), each with the first minute it showed.

The bodyguard decides at each order minute from what is known then. After a restart, or when a paused detector catches up,
a replay may find the account free at a minute when Live said a trade was still open, and so propose a trade he was never
shown (autolab/notes/bodyguard-deep.md, section 5). His rule 38: a trade counts only when he confirms he took the
bodyguard's proposal. So a trade that entered without ever being shown as "next" is never proposed after the fact, and
can never be confirmed or counted.

The file is his data: data/reviews/live-shown.json, {id: first minute shown}, never in git. Only the server's present
reading writes it (accounts_api.book_of), never a replay at another minute."""

import json
import os
import threading

import reviews_files
import shared

FILE_NAME = "live-shown.json"
_lock = threading.Lock()


def _path():
    return os.path.join(shared.REVIEWS_DIR, FILE_NAME)


def load():
    d = shared.read_json_file(_path(), {})
    return d if isinstance(d, dict) else {}


def ids():
    return set(load())


def add(new_ids, at):
    """Keeps each id's first minute shown. Writes only when an id is new."""
    new_ids = [k for k in new_ids if isinstance(k, str) and k]
    if not new_ids:
        return
    with _lock:
        d = load()
        fresh = [k for k in new_ids if k not in d]
        if not fresh:
            return
        for k in fresh:
            d[k] = int(at)
        path = _path()
        os.makedirs(os.path.dirname(path), exist_ok=True)
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(d, f, indent=1)
        reviews_files.replace_file(tmp, path)
