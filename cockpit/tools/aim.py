"""The aim in numbers (FULL_RUN_PROMPT.md section 6, phase 2, task 2.5): passes per year on the trader's account at a win rate
and a target, three signals a day, computed twice and independently.

The account (section 2, point 5): 1 percent a trade, one trade at a time, the day stopped after 1R lost from midnight Berlin,
pass at +10 percent, the static floor 6 under the start, the next account on the next trade. A trade wins its target in R or
loses 1R. Three signals a day, each decided before the next.

  simulated  synthetic trades (seeded) played through the Cockpit's own account simulation,
             research/autopsy/06_picks/accounts.py simulate(), over many years
  exact      the long run rate of a Markov chain over (the account's equity in tenths of R, the signal of the day), solved
             as a linear system, no simulation and no shared code with the first

Run: python cockpit/tools/aim.py [--years 400] writes %LOCALAPPDATA%/nexus-trading-indicator/data-check/aim.json and prints the table.
"""

import argparse
import datetime as dt
import json
import os
import random
import sys
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "server"))
sys.path.insert(0, os.path.join(HERE, "..", "research", "autopsy", "06_picks"))
import data_home  # noqa: E402
import accounts  # noqa: E402

BERLIN = ZoneInfo("Europe/Berlin")
PASS, FLOOR, DAY_STOP = 10.0, -6.0, 1.0
SIGNAL_HOURS = (9, 13, 17)  # Berlin, each trade decided within the hour


def simulated(p, r, years=400, signals=3, seed=20261031):
    """Passes, fails and passes per year from synthetic trades through accounts.simulate."""
    rng = random.Random(seed)
    day0 = dt.datetime(2001, 1, 1, tzinfo=BERLIN)
    trades = []
    for d in range(int(365 * years)):
        day = day0 + dt.timedelta(days=d)
        for h in SIGNAL_HOURS[:signals]:
            at = int((day + dt.timedelta(hours=h)).timestamp() * 1000)
            R = r if rng.random() < p else -1.0
            trades.append({"orderAt": at, "result": {"R": R, "at": at + 30 * 60000}})
    out = accounts.simulate(trades)
    return {
        "passed": out["passed"],
        "failed": out["failed"],
        "passesPerYear": out["passed"] / years,
        "failsPerYear": out["failed"] / years,
    }


def exact(p, r, signals=3):
    """The long run passes and fails per year of the chain. States: (equity in tenths of R, the signal of the day). A loss
    of 1R reaches the day stop, so the day ends at the first loss. An account that ends starts again at 0. The stationary
    distribution is solved as a linear system (a chain that always wins or always loses is a cycle, which no iteration
    settles)."""
    import numpy as np

    win, top, bottom = round(r * 10), round(PASS * 10), round(FLOOR * 10)
    states = [(e, k) for e in range(bottom + 1, top) for k in range(signals)]
    index = {s: i for i, s in enumerate(states)}
    n = len(states)
    P = np.zeros((n, n))
    pass_p, fail_p, end_p = np.zeros(n), np.zeros(n), np.zeros(n)
    for (e, k), i in index.items():
        nk = k + 1 if k + 1 < signals else 0
        if e + win >= top:
            P[i, index[(0, nk)]] += p
            pass_p[i] = p
        else:
            P[i, index[(e + win, nk)]] += p
        if e - 10 <= bottom:
            P[i, index[(0, 0)]] += 1 - p
            fail_p[i] = 1 - p
        else:
            P[i, index[(e - 10, 0)]] += 1 - p
        end_p[i] = (1 - p) + (p if k == signals - 1 else 0.0)
    # pi P = pi and sum(pi) = 1: the least squares solution of the stacked system (exact when the chain has one class)
    A = np.vstack([P.T - np.eye(n), np.ones((1, n))])
    b = np.zeros(n + 1)
    b[-1] = 1.0
    pi = np.linalg.lstsq(A, b, rcond=None)[0]
    # pi is the share of trades taken in each state: trades a day = 1 / (the share of trades that end a day)
    trades_per_day = 1.0 / float(pi @ end_p)
    return {
        "passesPerYear": float(pi @ pass_p) * trades_per_day * 365,
        "failsPerYear": float(pi @ fail_p) * trades_per_day * 365,
        "tradesPerDay": trades_per_day,
    }


def table(years):
    rows = []
    for r in (1.2, 1.5, 2.0):
        for p in (0.55, 0.60, 0.65, 0.70):
            a, b = simulated(p, r, years), exact(p, r)
            rows.append({"win": p, "R": r, "simulated": a, "exact": b})
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--years", type=int, default=400)
    a = ap.parse_args()
    rows = table(a.years)
    out = data_home.data_home("data-check")
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "aim.json"), "w", encoding="utf-8") as f:
        json.dump({"years": a.years, "rows": rows}, f, indent=1)
    print(
        "| Win rate | Target | Passes a year (simulated) | Passes a year (exact) | Fails a year (simulated) | Fails a year (exact) |"
    )
    print("|---|---|---|---|---|---|")
    for x in rows:
        s, e = x["simulated"], x["exact"]
        print(
            f"| {round(100 * x['win'])} | {x['R']}R | {s['passesPerYear']:.1f} | {e['passesPerYear']:.1f} |"
            f" {s['failsPerYear']:.1f} | {e['failsPerYear']:.1f} |"
        )


if __name__ == "__main__":
    main()
