"""Trust as numbers (the trader, 26 December 2026, 241: "make trust ... a measurable goal").

Every claim has a number that would prove it, the number of today and what is missing. It reads the played charts of a round, never a price.

  NEXUS_JOURNAL_DIR=<desk> python cockpit/lab/trust.py [ROUND] [FIRST]     ROUND: taken (the default), levels, swing, structure. FIRST: the exam's first chart
"""

import json
import os
import sys
from math import comb

QUIET = 20  # so many charts in a row without a situation never seen on that timeframe: the list is full
SURE = 0.95
TFS = ("5m", "15m", "1h", "4h", "1d")


def least(right, of):
    """The share of right answers that is proven with 95 in 100 certainty: the exact bound. 20 of 20 proves 86 in 100, 299 of 299 proves 99."""
    if not right:
        return 0.0
    low, high = 0.0, 1.0
    for _ in range(50):
        p = (low + high) / 2
        chance = sum(comb(of, k) * p**k * (1 - p) ** (of - k) for k in range(right, of + 1))  # fmt: skip
        low, high = (p, high) if chance < 1 - SURE else (low, p)
    return low


def news(rows):
    """Chart by chart, the situations met for the first time on their timeframe."""
    seen, out = set(), []
    for r in rows:
        if not any("happened" in s for s in r["stops"]):
            out.append(None)  # nobody wrote down what happened: no chart without news
            continue
        here = {(h, r["tf"]) for s in r["stops"] for h in s.get("happened") or []}
        out.append(sorted(f"{h}, {tf}" for h, tf in here - seen))
        seen |= here
    return out


def score(exam, who):
    """Right charts, only where an answer was judged right. Two charts of one day lean on each other, so the bound counts whole days too."""
    n, k = len(exam), sum(r.get(who) is True for r in exam)
    days = {}
    for x, r in enumerate(exam):
        day = r.get("id", x)
        days[day] = days.get(day, True) and r.get(who) is True
    good = sum(days.values())
    return f"{k} of {n} charts right, {good} of {len(days)} days without a miss. Proven: at least {least(good, len(days)) * 100:.0f} in 100 days."  # fmt: skip


def sheet(rows, first=1):
    exam = rows[first - 1 :]
    n = len(exam)
    if not n:
        return ["No chart of the exam is finished yet."]
    out = [f"{name}: {score(exam, who)}" for who, name in (("eye", "Claude's eye"), ("script", "The scripts alone"))]  # fmt: skip
    tfs = [tf for tf in TFS if any(r["tf"] == tf for r in exam)]
    out.append("Claude's eye by timeframe: " + ", ".join(f"{tf} {sum(r.get('eye') is True for r in exam if r['tf'] == tf)} of {sum(r['tf'] == tf for r in exam)}" for tf in tfs) + ".")  # fmt: skip
    clean = sum(not r.get("fault") and r.get("chart") is True for r in exam)
    out.append(f"The drawing: {clean} of {n} charts without a fault. Proven: at least {least(clean, n) * 100:.0f} in 100.")  # fmt: skip
    new = [x for x in news(rows) if x is not None]
    if len(new) < len(rows):
        return [*out, f"Situations: not written down on {len(rows) - len(new)} of {len(rows)} charts, so nothing is said about them."]  # fmt: skip
    calm = next((i for i, x in enumerate(reversed(new)) if x), len(new))
    out.append(f"Situations: {sum(map(len, new))} seen, each counted on its timeframe. {sum(map(len, new[-10:]))} of them for the first time in the last 10 charts. {calm} of {QUIET} charts in a row without a new one.")  # fmt: skip
    return out


def main(a):
    name, first = (a[0] if a else "taken"), int(a[1]) if len(a) > 1 else 1
    p = os.path.join(os.environ["NEXUS_JOURNAL_DIR"], "playground", f"{name}-played.jsonl")  # fmt: skip
    with open(p, encoding="utf-8") as f:
        print("\n".join(sheet([json.loads(x) for x in f if x.strip()], first)))


if __name__ == "__main__":
    main(sys.argv[1:])
