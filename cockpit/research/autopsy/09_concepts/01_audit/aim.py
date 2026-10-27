"""The aim in numbers (00_program.md, stage 0, item s0.7): what passes per year a win rate and a target give on your trades.

Synthetic trade sequences with independent outcomes, win rate w in 55, 60, 65 and 70 percent and target T in 1.2, 1.5 and
2R (a win is +T, a loss is 1R, no ties), about 3 signals a day (Poisson) inside your hours 06:00 to 24:00 Berlin at random
minutes, each trade lasting a random time drawn from the families' real durations (04_setups/found.json, result.at minus
orderAt), 2,000 synthetic years per cell, each 365 days on the real 2025 Berlin calendar, played through
06_picks/accounts.py simulate() exactly as it is (1 percent a trade, one trade at a time, the day stopped after 1R lost
from midnight Berlin, pass at +10, floor at 6 under the start, the next account on the next trade). The same at 1, 2 and
4 signals a day for 60 percent at 1.5R. Seed 20261026, one child seed per cell, so every number is reproducible.

Run (about one to two minutes on 16 cores, run it detached through run_detached.ps1 with -Name aim-numbers):
    python -I cockpit/research/autopsy/09_concepts/01_audit/aim.py [--years 2000] [--out-dir <folder>]

Writes:
    %LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/aim.json   every number, per cell and per year summary
    cockpit/research/autopsy/09_concepts/01_audit/aim.md            the tables and three plain sentences
    cockpit/research/autopsy/09_concepts/results/s0.7.json          the item's result for check.py
"""

import argparse
import datetime as dt
import hashlib
import importlib.util
import json
import os
import subprocess
from concurrent.futures import ProcessPoolExecutor
from zoneinfo import ZoneInfo

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
AUTOPSY = os.path.abspath(os.path.join(HERE, "..", ".."))
REPO = os.path.abspath(os.path.join(AUTOPSY, "..", "..", ".."))
FOUND = os.path.join(AUTOPSY, "04_setups", "found.json")
ACCOUNTS = os.path.join(AUTOPSY, "06_picks", "accounts.py")
RESULTS = os.path.join(HERE, "..", "results")
OUT_DIR = os.path.join(
    os.environ.get("LOCALAPPDATA", os.path.expanduser("~")),
    "nexus-cockpit",
    "research",
    "concepts",
    "audit",
)
BERLIN = ZoneInfo("Europe/Berlin")
SEED = 20261026
DAYS = 365
HOUR_FROM, HOUR_TO = 6, 24
WIN_RATES = (55, 60, 65, 70)
TARGETS = (1.2, 1.5, 2.0)
PER_DAY = 3
EXTRA_PER_DAY = (1, 2, 4)
STREAK_BAR, DROP_BAR = 6, 6.0


def load_accounts():
    spec = importlib.util.spec_from_file_location("accounts", ACCOUNTS)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


accounts = load_accounts()


class Result(dict):
    """A trade's result. simulate() reads result["R"] with [] only for a trade it takes (the filter uses .get), so the
    first [] read of R marks the trade taken. simulate() itself is not changed."""

    __slots__ = ("taken",)

    def __init__(self, *a, **k):
        super().__init__(*a, **k)
        self.taken = False

    def __getitem__(self, key):
        if key == "R":
            self.taken = True
        return super().__getitem__(key)


def day_starts(days=DAYS, year=2025):
    """Midnight Berlin of each day of the calendar year, in ms, the real clock change included."""
    out = []
    d0 = dt.date(year, 1, 1)
    for i in range(days):
        d = d0 + dt.timedelta(days=i)
        out.append(
            int(dt.datetime(d.year, d.month, d.day, tzinfo=BERLIN).timestamp() * 1000)
        )
    return np.array(out, dtype=np.int64)


def durations_ms(found=FOUND):
    trades = json.load(open(found, encoding="utf-8"))
    if isinstance(trades, dict):
        trades = trades.get("findings") or trades.get("trades") or []
    ds = [
        int(t["result"]["at"] - t["orderAt"])
        for t in trades
        if t.get("result") and t["result"].get("at") and t.get("orderAt")
    ]
    return np.array(sorted(ds), dtype=np.int64)


def one_year(rng, starts, durs, w, T, per_day):
    """One synthetic year of signals as the trade dicts simulate() reads."""
    n_per_day = rng.poisson(per_day, size=len(starts))
    n = int(n_per_day.sum())
    day_idx = np.repeat(np.arange(len(starts)), n_per_day)
    minutes = rng.integers(0, (HOUR_TO - HOUR_FROM) * 60, size=n)
    order = starts[day_idx] + (HOUR_FROM * 60 + minutes) * 60000
    order = np.sort(order)
    lasting = rng.choice(durs, size=n)
    wins = rng.random(n) < w / 100.0
    trades = []
    for i in range(n):
        trades.append(
            {
                "coin": "SYN",
                "orderAt": int(order[i]),
                "result": Result(
                    R=(T if wins[i] else -1.0), at=int(order[i] + lasting[i])
                ),
            }
        )
    return trades


def streak_and_drop(trades):
    """The longest losing streak and the deepest drop in R from a high, on the taken trades in order."""
    streak = best = 0
    equity = peak = 0.0
    drop = 0.0
    for t in trades:
        r = t["result"]
        if not r.taken:
            continue
        R = float(r["R"])
        if R < 0:
            streak += 1
            best = max(best, streak)
        else:
            streak = 0
        equity += R
        peak = max(peak, equity)
        drop = max(drop, peak - equity)
    return best, drop


def run_cell(args):
    w, T, per_day, years, seed = args
    rng = np.random.default_rng([SEED, seed])
    starts = day_starts()
    durs = durations_ms()
    rows = []
    pass_days, fail_days = [], []
    for _ in range(years):
        trades = one_year(rng, starts, durs, w, T, per_day)
        out = accounts.simulate(trades)
        taken = [t for t in trades if t["result"].taken]
        assert len(taken) == out["trades"], (len(taken), out["trades"])
        streak, drop = streak_and_drop(trades)
        total_r = sum(float(t["result"]["R"]) for t in taken)
        for a in out["list"]:
            if a["endAt"] is None:
                continue
            (pass_days if a["passed"] else fail_days).append(a["days"])
        rows.append(
            (
                out["passed"],
                out["failed"],
                out["open"],
                out["trades"],
                out["won"],
                len(trades),
                streak,
                drop,
                total_r,
            )
        )
    a = np.array(rows, dtype=float)
    passed, failed, opened, taken, won, signals, streaks, drops, total_r = a.T

    def q(x, p):
        return float(np.percentile(x, p))

    n_pass, n_fail = int(passed.sum()), int(failed.sum())
    return {
        "winRate": w,
        "target": T,
        "perDay": per_day,
        "years": years,
        "seed": [SEED, seed],
        "passesPerYear": {
            "mean": float(passed.mean()),
            "p5": q(passed, 5),
            "p95": q(passed, 95),
        },
        "failsPerYear": {
            "mean": float(failed.mean()),
            "p5": q(failed, 5),
            "p95": q(failed, 95),
        },
        "openPerYear": float(opened.mean()),
        "daysPerPass": (sum(pass_days) / n_pass) if n_pass else None,
        "daysPerFail": (sum(fail_days) / n_fail) if n_fail else None,
        "signalsPerYear": float(signals.mean()),
        "tradesPerYear": {
            "mean": float(taken.mean()),
            "p5": q(taken, 5),
            "p95": q(taken, 95),
        },
        "takenShare": float(taken.sum() / signals.sum()),
        "winRateTaken": float(won.sum() / taken.sum()),
        "rPerTrade": float(total_r.sum() / taken.sum()),
        "rPerYear": float(total_r.mean()),
        "longestLosingStreak": {
            "mean": float(streaks.mean()),
            "p95": q(streaks, 95),
            "max": float(streaks.max()),
            "shareOfYearsAtOrOver6": float((streaks >= STREAK_BAR).mean()),
        },
        "deepestDropR": {
            "mean": float(drops.mean()),
            "p95": q(drops, 95),
            "max": float(drops.max()),
            "shareOfYearsAtOrOver6R": float((drops >= DROP_BAR).mean()),
        },
        "tradesPerPass": (float(taken.sum()) / n_pass) if n_pass else None,
        "totals": {"passed": n_pass, "failed": n_fail, "trades": int(taken.sum())},
    }


def f1(x):
    return "none" if x is None else f"{x:.1f}"


def f2(x):
    return "none" if x is None else f"{x:.2f}"


def cell_row(c):
    p, f = c["passesPerYear"], c["failsPerYear"]
    s, d = c["longestLosingStreak"], c["deepestDropR"]
    return (
        f"| {c['winRate']} | {c['target']} | {c['perDay']} | {f1(p['mean'])} ({f1(p['p5'])} to {f1(p['p95'])}) | "
        f"{f1(f['mean'])} ({f1(f['p5'])} to {f1(f['p95'])}) | {f1(c['daysPerPass'])} | {f1(c['daysPerFail'])} | "
        f"{f1(c['tradesPerYear']['mean'])} of {f1(c['signalsPerYear'])} | {f1(c['tradesPerPass'])} | "
        f"{f1(s['mean'])} (p95 {f1(s['p95'])}, {100 * s['shareOfYearsAtOrOver6']:.0f}% of years at 6 or more) | "
        f"{f1(d['mean'])} (p95 {f1(d['p95'])}, {100 * d['shareOfYearsAtOrOver6R']:.0f}% of years at 6R or more) | "
        f"{f2(c['rPerTrade'])} |"
    )


HEADER = (
    "| Win rate % | Target R | Signals a day | Passes a year (5th to 95th) | Fails a year (5th to 95th) | Days per pass | "
    "Days per fail | Trades a year taken of signals | Trades per pass | Longest losing streak | Deepest drop in R | "
    "R per trade |\n|---|---|---|---|---|---|---|---|---|---|---|---|"
)


def write_md(cells, extra, meta, durs, path):
    by = {(c["winRate"], c["target"], c["perDay"]): c for c in cells + extra}
    base = by[(60, 1.5, 3)]
    need_trades = 50 * base["tradesPerPass"]
    taken_a_day = base["tradesPerYear"]["mean"] / DAYS
    c55 = by[(55, 1.5, 3)]
    c12 = {w: by[(w, 1.2, 3)] for w in WIN_RATES}
    lines = [
        "# The aim in numbers (s0.7)",
        "",
        f"Written {meta['date']} by `01_audit/aim.py`, seed {SEED}, commit {meta['commit']}, {meta['years']:,} synthetic "
        f"years per cell, each 365 days on the 2025 Berlin calendar. Signals come about {PER_DAY} a day (Poisson) at random "
        f"minutes from 06:00 to 24:00 Berlin (00:00 to 18:00 New York), outcomes independent, a win +T and a loss 1R. Each "
        f"trade lasts a time drawn from the {len(durs):,} real durations of the families' trades in `04_setups/found.json` "
        f"(SHA-256 {meta['foundSha'][:12]}, median {np.median(durs) / 60000:.0f} minutes, 90th percentile "
        f"{np.percentile(durs, 90) / 60000:.0f} minutes, longest {durs.max() / 60000:.0f} minutes). Every sequence is played "
        f"through `06_picks/accounts.py` simulate() unchanged: 1 percent a trade, one trade at a time, the day stopped after "
        f"1R lost from midnight Berlin, pass at +10, floor at 6 under the start, the next account on the next trade. The "
        f"longest losing streak and the deepest drop are read on the taken trades of each year in order, across accounts. "
        f"Every number is in `%LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/aim.json`.",
        "",
        "## The twelve cells at about 3 signals a day",
        "",
        HEADER,
    ]
    lines += [cell_row(c) for c in cells]
    lines += [
        "",
        "## 60 percent at 1.5R, by signals a day",
        "",
        HEADER,
    ]
    lines += [cell_row(by[(60, 1.5, n)]) for n in sorted({1, 2, 3, 4})]
    lines += [
        "",
        "## What it means",
        "",
        f"200 passes in four years is 50 a year. At 60 percent and 1.5R with about 3 signals a day the simulation takes "
        f"{f1(base['tradesPerYear']['mean'])} trades a year of {f1(base['signalsPerYear'])} signals (one trade at a time "
        f"and the day stop skip the rest), passes {f1(base['passesPerYear']['mean'])} accounts a year and fails "
        f"{f1(base['failsPerYear']['mean'])}, at {f1(base['tradesPerPass'])} taken trades per pass, so 50 passes a year need "
        f"about {need_trades:.0f} taken trades a year, about {need_trades / DAYS:.1f} a day taken against the "
        f"{taken_a_day:.1f} a day that 3 signals leave, and at 1, 2 and 4 signals a day the same rate gives "
        f"{f1(by[(60, 1.5, 1)]['passesPerYear']['mean'])}, {f1(by[(60, 1.5, 2)]['passesPerYear']['mean'])} and "
        f"{f1(by[(60, 1.5, 4)]['passesPerYear']['mean'])} passes a year.",
        "",
        f"55 percent at 1.5R with 3 signals a day gives {f1(c55['passesPerYear']['mean'])} passes and "
        f"{f1(c55['failsPerYear']['mean'])} fails a year on {f1(c55['tradesPerYear']['mean'])} taken trades, "
        f"{f2(c55['rPerTrade'])}R a trade, a longest losing streak of {f1(c55['longestLosingStreak']['mean'])} in a "
        f"typical year and a deepest drop of {f1(c55['deepestDropR']['mean'])}R, against "
        f"{f1(base['passesPerYear']['mean'])} passes and {f1(base['failsPerYear']['mean'])} fails at 60 percent.",
        "",
        f"1.2R with 3 signals a day gives {f1(c12[55]['passesPerYear']['mean'])} passes and "
        f"{f1(c12[55]['failsPerYear']['mean'])} fails a year at 55 percent, {f1(c12[60]['passesPerYear']['mean'])} and "
        f"{f1(c12[60]['failsPerYear']['mean'])} at 60 percent, {f1(c12[65]['passesPerYear']['mean'])} and "
        f"{f1(c12[65]['failsPerYear']['mean'])} at 65 percent, {f1(c12[70]['passesPerYear']['mean'])} and "
        f"{f1(c12[70]['failsPerYear']['mean'])} at 70 percent, so at 1.2R a trade earns {f2(c12[60]['rPerTrade'])}R at "
        f"60 percent against {f2(base['rPerTrade'])}R at 1.5R and needs {f1(c12[60]['tradesPerPass'])} trades per pass "
        f"against {f1(base['tradesPerPass'])}.",
        "",
        "The percentiles are over the synthetic years. Days per pass and per fail are the mean over every closed account of "
        "the cell. An account still open at the year's end counts neither as a pass nor as a fail.",
        "",
    ]
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(lines))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--years", type=int, default=2000)
    ap.add_argument("--out-dir", default=OUT_DIR)
    ap.add_argument("--workers", type=int, default=None)
    a = ap.parse_args()
    os.makedirs(a.out_dir, exist_ok=True)
    os.makedirs(RESULTS, exist_ok=True)
    jobs = [(w, T, PER_DAY) for w in WIN_RATES for T in TARGETS]
    extra = [(60, 1.5, n) for n in EXTRA_PER_DAY]
    tasks = [(w, T, n, a.years, i) for i, (w, T, n) in enumerate(jobs + extra)]
    t0 = dt.datetime.now()
    with ProcessPoolExecutor(max_workers=a.workers) as ex:
        results = list(ex.map(run_cell, tasks))
    cells, extra_cells = results[: len(jobs)], results[len(jobs) :]
    durs = durations_ms()
    try:
        commit = subprocess.run(
            ["git", "rev-parse", "--short", "HEAD"],
            cwd=REPO,
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()
    except Exception:
        commit = "unknown"
    found_sha = hashlib.sha256(open(FOUND, "rb").read()).hexdigest()
    today = dt.datetime.now(BERLIN).strftime("%Y-%m-%d")
    meta = {
        "date": today,
        "commit": commit,
        "seed": SEED,
        "years": a.years,
        "foundSha": found_sha,
        "durations": {
            "count": int(len(durs)),
            "medianMinutes": float(np.median(durs) / 60000),
            "p90Minutes": float(np.percentile(durs, 90) / 60000),
            "maxMinutes": float(durs.max() / 60000),
        },
        "hoursBerlin": [HOUR_FROM, HOUR_TO],
        "runSeconds": (dt.datetime.now() - t0).total_seconds(),
    }
    json.dump(
        {"meta": meta, "cells": cells, "bySignalsPerDay": extra_cells},
        open(os.path.join(a.out_dir, "aim.json"), "w", encoding="utf-8"),
        indent=1,
    )
    write_md(cells, extra_cells, meta, durs, os.path.join(HERE, "aim.md"))
    base = next(c for c in cells if c["winRate"] == 60 and c["target"] == 1.5)
    json.dump(
        {
            "item": "s0.7",
            "date": today,
            "number": f"{base['passesPerYear']['mean']:.1f} passes a year at 60 percent and 1.5R with 3 signals a day",
            "pass": True,
            "evidence": ["01_audit/aim.py", "01_audit/aim.md"],
            "note": (
                f"{a.years:,} synthetic years per cell through accounts.simulate unchanged, seed {SEED}, every number in "
                f"%LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/aim.json."
            ),
        },
        open(os.path.join(RESULTS, "s0.7.json"), "w", encoding="utf-8"),
        indent=1,
    )
    print(
        json.dumps(
            {
                "seconds": meta["runSeconds"],
                "cells": [
                    [
                        c["winRate"],
                        c["target"],
                        c["perDay"],
                        round(c["passesPerYear"]["mean"], 2),
                    ]
                    for c in cells + extra_cells
                ],
            }
        )
    )


if __name__ == "__main__":
    main()
