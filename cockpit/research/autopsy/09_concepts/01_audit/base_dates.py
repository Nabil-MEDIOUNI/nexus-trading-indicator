"""Item s0.3: the first and last date every research base under %LOCALAPPDATA%/nexus-cockpit/research covers.

Reads only the small .json metadata files (under 400,000 bytes) of every base folder, never a .f32 or a .jsonl, and prints
one line per folder: the folder, the file read, its row count when it has one, and the first and last date found in it.
A date is read from any scalar that looks like a time: a millisecond epoch (a number above 1e12), a minute count since
2017-01-01 UTC (the engine's EPOCH, a number between 1e5 and 1e7 under a key named like t0, t1, from, to, first, last, start,
end), or an ISO date string. Nothing is written by this script, it only prints.

Run:  python -I cockpit/research/autopsy/09_concepts/01_audit/base_dates.py [root]
      root defaults to %LOCALAPPDATA%/nexus-cockpit/research
"""

import json
import os
import re
import sys
from datetime import datetime, timezone

EPOCH_MS = 1483228800000
ISO = re.compile(r"^(20[12][0-9])-([01][0-9])-([0-3][0-9])")
TIME_KEYS = {
    "t0",
    "t1",
    "from",
    "to",
    "first",
    "last",
    "start",
    "end",
    "y0",
    "y4",
    "tmin",
    "tmax",
    "firstT",
    "lastT",
}


def iso(ms):
    return datetime.fromtimestamp(ms / 1000, tz=timezone.utc).strftime("%Y-%m-%d")


def walk(obj, key, out, depth=0):
    if depth > 4:
        return
    if isinstance(obj, dict):
        for k, v in obj.items():
            walk(v, k, out, depth + 1)
    elif isinstance(obj, list):
        if len(obj) > 50 or not obj:
            return
        for v in obj[:50]:
            walk(v, key, out, depth + 1)
    elif isinstance(obj, bool):
        return
    elif isinstance(obj, (int, float)):
        if 1e12 < obj < 2e12:
            out.append((iso(obj), key))
        elif key and key.lower() in {k.lower() for k in TIME_KEYS} and 1e5 < obj < 1e7:
            out.append((iso(EPOCH_MS + obj * 60000), key + " (minutes since 2017)"))
    elif isinstance(obj, str):
        m = ISO.match(obj)
        if m:
            out.append((obj[:10], key))


def main():
    root = (
        sys.argv[1]
        if len(sys.argv) > 1
        else os.path.join(os.environ["LOCALAPPDATA"], "nexus-cockpit", "research")
    )
    for dirpath, dirs, files in os.walk(root):
        dirs.sort()
        rel = os.path.relpath(dirpath, root)
        if rel.startswith("concepts"):
            continue
        small = sorted(
            f
            for f in files
            if f.endswith(".json")
            and os.path.getsize(os.path.join(dirpath, f)) < 400000
        )
        if not small:
            continue
        # one file per family of names (baseC-*.json counts once, through BTC when it exists)
        pick = [f for f in small if "BTC" in f] or small[:3]
        for f in pick[:3]:
            p = os.path.join(dirpath, f)
            try:
                with open(p, encoding="utf-8") as h:
                    data = json.load(h)
            except Exception as e:  # noqa: BLE001
                print(f"{rel} | {f} | unreadable: {e}")
                continue
            found = []
            walk(data, "", found)
            keys = (
                list(data.keys())[:12]
                if isinstance(data, dict)
                else f"list[{len(data)}]"
            )
            rows = data.get("rows") if isinstance(data, dict) else None
            n = data.get("n") if isinstance(data, dict) else None
            dates = sorted(set(d for d, _ in found))
            lo, hi = (dates[0], dates[-1]) if dates else ("", "")
            lokeys = sorted(set(k for d, k in found if d == lo))[:3]
            hikeys = sorted(set(k for d, k in found if d == hi))[:3]
            print(
                f"{rel} | {f} | rows={rows} n={n} | first {lo} {lokeys} | last {hi} {hikeys} | keys {keys}"
            )


main()
