"""The second reading of idea 1's event table (docs/ideas/idea-01/rules.md, 2026-11-07 18:00, step 1): a seeded sample of
stored day lines read again from the trader's words alone, in Python on the raw 1m candles, with the earlier study's second reading
(its `stored` and `read_day`, unchanged, the words are the same event), on idea 1's folder. Any disagreement not explained
by a silence fails the step.

    python cockpit/research/ideas/idea-01/second_reading.py <learning|check> [--n 1000] [--seed 20261107] [--state event]
"""

import argparse
import importlib.util
import json
import os
import random
import sqlite3
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "..", "server"))
import data_home  # noqa: E402

spec = importlib.util.spec_from_file_location(
    "event_second_reading",
    os.path.join(os.path.dirname(__file__), "event", "second_reading.py"),
)
SR = importlib.util.module_from_spec(spec)
spec.loader.exec_module(SR)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("set", choices=("learning", "check"))
    ap.add_argument("--n", type=int, default=1000)
    ap.add_argument("--seed", type=int, default=20261107)
    ap.add_argument("--state", default=None)
    a = ap.parse_args()
    folder = data_home.data_home("idea-01", a.set)
    if os.path.exists(os.path.join(folder, "SEALED")):
        raise SystemExit(f"{folder} is sealed")
    lines = []
    for f in sorted(os.listdir(folder)):
        if f.startswith("days-") and f.endswith(".jsonl"):
            with open(os.path.join(folder, f), encoding="utf-8") as fh:
                lines += [json.loads(line) for line in fh if line.strip()]
    if a.state:
        lines = [x for x in lines if x["state"] == a.state]
    sample = lines if len(lines) <= a.n else random.Random(a.seed).sample(lines, a.n)
    sample.sort(key=lambda x: (x["coin"], x["day"]))
    db = sqlite3.connect(
        "file:" + data_home.history_db().replace(os.sep, "/") + "?mode=ro", uri=True
    )
    diffs, counts = [], {}
    try:
        for x in sample:
            counts[x["state"]] = counts.get(x["state"], 0) + 1
            s, m = SR.stored(x), SR.read_day(db, x["coin"], x["day"])
            bad = {
                k: (s.get(k), m.get(k)) for k in set(s) | set(m) if s.get(k) != m.get(k)
            }
            if bad:
                diffs.append({"coin": x["coin"], "day": x["day"], "differences": bad})
    finally:
        db.close()
    out = {
        "idea": 3,
        "set": a.set,
        "n": len(sample),
        "seed": a.seed,
        "states": counts,
        "agree": len(sample) - len(diffs),
        "differences": diffs,
    }
    name = (
        "second-reading"
        + (f"-{a.state.replace(' ', '-')}" if a.state else "")
        + ".json"
    )
    with open(os.path.join(folder, name), "w", encoding="utf-8", newline="\n") as f:
        json.dump(out, f, indent=1)
    print(
        f"idea 1 {a.set}: {out['agree']} of {out['n']} days agree with the words, {len(diffs)} differ, states {counts}"
    )
    for d in diffs[:5]:
        print(" ", d)


if __name__ == "__main__":
    main()
