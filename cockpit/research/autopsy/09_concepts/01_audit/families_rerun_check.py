"""Item s1.6, the independent recheck: 04_setups/found.json against the rerun, from the definition alone.

A second script beside families_rerun.py (program section 8: every deciding number is recomputed by a second,
independent script). It reads the two trade files, pairs the trades by id and compares coin, side, orderAt, entry, stop,
target and result.R (floats within 1e-9). Reads only, writes nothing.

Run from the repo root:
  python -I cockpit/research/autopsy/09_concepts/01_audit/families_rerun_check.py [FOUND_JSON] [RERUN_JSON]

Defaults: 04_setups/found.json and %LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/found_rerun.json.
Prints the counts: trades, distinct ids, in both, only in one, differing, the mismatch total, days and wins.
"""

import json
import os
import pathlib
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
AUTOPSY = os.path.dirname(os.path.dirname(HERE))
DEFAULT_FOUND = os.path.join(AUTOPSY, "04_setups", "found.json")
DEFAULT_RERUN = os.path.join(
    os.environ.get("LOCALAPPDATA", os.path.expanduser("~")),
    "nexus-cockpit",
    "research",
    "concepts",
    "audit",
    "found_rerun.json",
)
NAMES = ("coin", "side", "orderAt", "entry", "stop", "target", "R")
EPS = 1e-9


def load(path):
    data = json.loads(pathlib.Path(path).read_text(encoding="utf-8"))
    if isinstance(data, dict):
        data = data.get("trades", data)
    return data


def fields(t):
    r = t.get("result") or {}
    return (
        t.get("coin"),
        t.get("side"),
        t.get("orderAt"),
        t.get("entry"),
        t.get("stop"),
        t.get("target"),
        r.get("R") if isinstance(r, dict) else None,
    )


def differing(a, b):
    bad = []
    for n, x, y in zip(NAMES, fields(a), fields(b)):
        if isinstance(x, float) or isinstance(y, float):
            if x is None or y is None or abs(x - y) > EPS:
                bad.append(n)
        elif x != y:
            bad.append(n)
    return bad


def main():
    found_path = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_FOUND
    rerun_path = sys.argv[2] if len(sys.argv) > 2 else DEFAULT_RERUN
    found, rerun = load(found_path), load(rerun_path)
    fmap = {t["id"]: t for t in found}
    rmap = {t["id"]: t for t in rerun}
    only_f = sorted(set(fmap) - set(rmap))
    only_r = sorted(set(rmap) - set(fmap))
    both = sorted(set(fmap) & set(rmap))
    diffs = [(k, differing(fmap[k], rmap[k])) for k in both]
    diffs = [d for d in diffs if d[1]]
    mismatch = len(only_f) + len(only_r) + len(diffs)
    day = 86400000
    print("found trades", len(found), "distinct ids", len(fmap))
    print("rerun trades", len(rerun), "distinct ids", len(rmap))
    print(
        "in both",
        len(both),
        "only found",
        len(only_f),
        "only rerun",
        len(only_r),
        "differing",
        len(diffs),
    )
    print("mismatch total", mismatch)
    print(
        "first only found",
        only_f[:3],
        "first only rerun",
        only_r[:3],
        "first differing",
        diffs[:3],
    )
    print(
        "found days",
        len({t["orderAt"] // day for t in found}),
        "rerun days",
        len({t["orderAt"] // day for t in rerun}),
    )
    print(
        "found won",
        sum(1 for t in found if (t.get("result") or {}).get("R", 0) > 0),
        "rerun won",
        sum(1 for t in rerun if (t.get("result") or {}).get("R", 0) > 0),
    )
    print(f"{len(both) - len(diffs)} of {len(found)} one for one")
    return 0 if mismatch == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
