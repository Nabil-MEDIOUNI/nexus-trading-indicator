"""The independent recount of item s2.8 (00_program.md section 8): from the validation trades and the setups copy alone,
without the judge's code, the system's trades, wins and win rate on both records and how many of the 98 setups held, are low
trust, failed or were not judged. Compares with results/s2.8.json and prints the differences. Writes nothing.

    python -I cockpit/research/autopsy/09_concepts/02_common/validation_families_check.py
"""

import datetime as dt
import json
import os
from collections import defaultdict
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
LOCAL = os.path.join(
    os.environ.get("LOCALAPPDATA", os.path.expanduser("~")),
    "nexus-research",
    "research",
    "concepts",
)
TZ = ZoneInfo("Europe/Berlin")


def main():
    trades = json.load(
        open(
            os.path.join(LOCAL, "validation", "found_validation.json"), encoding="utf-8"
        )
    )
    setups = json.load(
        open(
            os.path.join(LOCAL, "audit", "setups_copy", "setups.json"), encoding="utf-8"
        )
    )["setups"]
    n = len(trades)
    won = len([t for t in trades if t["result"]["R"] == 1.5])
    mine = [
        t
        for t in trades
        if dt.datetime.fromtimestamp(t["orderAt"] / 1000, TZ).hour >= 6
        and abs(t["stop"] / t["entry"] - 1) <= 0.03
    ]
    mine_won = len([t for t in mine if t["result"]["R"] == 1.5])
    per = defaultdict(lambda: [0, 0, set()])
    for t in trades:
        q = per[t["id"].rsplit("|", 1)[1].upper()]
        q[0] += 1
        q[1] += t["result"]["R"] == 1.5
        q[2].add(dt.datetime.fromtimestamp(t["orderAt"] / 1000, TZ).date())
    tally = {"held": 0, "low trust": 0, "failed": 0, "not judged": 0}
    for s in setups:
        k, w, d = per.get(s["key"], [0, 0, set()])
        if k < 30 or len(d) < 80:
            tally["not judged"] += 1
        elif w >= 0.6 * k:
            tally["held"] += 1
        elif w >= 0.55 * k:
            tally["low trust"] += 1
        else:
            tally["failed"] += 1
    mine_rate = 100 * mine_won / len(mine) if mine else 0
    print(
        f"system {n} trades, {won} won, {100 * won / n:.1f} percent, yours {len(mine)} trades, {mine_won} won, "
        f"{mine_rate:.1f} percent"
    )
    print(json.dumps(tally))
    res = json.load(
        open(
            os.path.join(os.path.dirname(HERE), "results", "s2.8.json"),
            encoding="utf-8",
        )
    )
    want = (
        f"system {100 * won / n:.1f} percent on {n} trades, setups held {tally['held']}, low trust "
        f"{tally['low trust']}, failed {tally['failed']}, not judged {tally['not judged']}"
    )
    print(
        "the number matches"
        if res["number"] == want
        else f"DIFFERS: {res['number']} against {want}"
    )


if __name__ == "__main__":
    main()
