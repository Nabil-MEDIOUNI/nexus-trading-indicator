"""Item s0.3, the second independent count: how many candidates the session edge second round (D139 to D141) judged on the
years 2019-01-01 to 2022-10-17, the hold out that contains the program's validation years (2020-07-01 to 2022-04-24) and its
final exam years (2019-01-01 to 2020-06-30).

Reads the three holdout.csv files of the second round from git (commit e7c8596, the last commit that held them, they were
deleted from the tree in 1554c6b) and counts per iteration the candidates judged, the candidates accepted and the trades
read on 2019 to 2022 (the column earlyN). Prints one line per iteration and a total. Writes nothing.

Run from the repo root:  python -I cockpit/research/autopsy/09_concepts/01_audit/holdout_reads.py
"""

import csv
import io
import subprocess

COMMIT = "e7c8596"
FILES = ["v1/i1/holdout.csv", "v2/i2/holdout.csv", "v2/i3/holdout.csv"]


def main():
    total = {"candidates": 0, "accepted": 0, "trades": 0}
    for f in FILES:
        text = subprocess.run(
            ["git", "show", f"{COMMIT}:cockpit/research/session-edge2/{f}"],
            capture_output=True,
            text=True,
            check=True,
        ).stdout
        rows = list(csv.DictReader(io.StringIO(text)))
        accepted = sum(1 for r in rows if r["accepted"] in ("true", "True", "1"))
        trades = sum(int(r["earlyN"]) for r in rows if r["earlyN"])
        print(
            f"{f}: {len(rows)} candidates judged on 2019-01-01 to 2022-10-17, {accepted} accepted, {trades} trades read"
        )
        total["candidates"] += len(rows)
        total["accepted"] += accepted
        total["trades"] += trades
    print(
        f"total: {total['candidates']} candidates, {total['accepted']} accepted, {total['trades']} trades read on 2019 to 2022"
    )


main()
