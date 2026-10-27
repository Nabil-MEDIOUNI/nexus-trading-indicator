# aim_check.py: the second, independent computation of the aim in numbers (item s0.7).
#
# What it does. It writes the account rules of rules.md section 1 from scratch (nothing imported from
# 06_picks/accounts.py, nothing read from 01_audit/aim.py) and plays synthetic years through them:
#   1 percent a trade (one R), one trade at a time, the day stopped after 1R lost from midnight Berlin,
#   pass at +10R, static floor at 6R under the start, the next account on the next trade.
# Signals come Poisson with a mean of 3 a day (1, 2 and 4 in the second table) at random moments from
# 06:00 to 24:00 Berlin (00:00 to 18:00 New York), outcomes independent at the cell's win rate, a win +T
# and a loss 1R, each trade lasting a time drawn with replacement from the real durations of the families'
# trades in 04_setups/found.json (result.at minus orderAt). Each year is 365 days on the 2025 Berlin
# calendar with its clock changes. A trade that starts in the year settles after it if it must. An account
# still open at the year's end is neither a pass nor a fail.
# Choices this script makes where the rule text leaves room (written here before the run):
#   a trade's R counts for the day stop on the Berlin day of its close,
#   the day stop belongs to the trader's day, so a new account opened on a stopped day waits for the next day,
#   an account starts at its first trade's entry and its days run to the close of the trade that ends it,
#   the longest losing streak and the deepest drop are read on the taken trades of the year in order, across accounts.
# Agreement with the first script (aim.json): for passes a year, fails a year and days per pass of the headline
# cell (60 percent, 1.5R, 3 signals a day) the second mean lies inside the first script's 5th to 95th band
# (where the first script gives one) and within 10 percent of its mean. Fails a year are also shown as an
# absolute difference because 10 percent of 0.1 fails a year is below the noise of 2,000 years.
#
# How to run (any working directory, no arguments for the full grid):
#   python -I "cockpit/research/autopsy/09_concepts/01_audit/aim_check.py" [--years 2000] [--quick]
#   --quick runs 20 years a cell to check the script, and writes nothing but a line per cell.
#
# What it writes:
#   %LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/aim_check.json   every number of every cell
#   cockpit/research/autopsy/09_concepts/01_audit/aim_check.md             both scripts side by side
#   cockpit/research/autopsy/09_concepts/results/s0.7-check.json           the item's result

import hashlib
import json
import os
import sys
import time
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
CONCEPTS = os.path.dirname(HERE)
FOUND = os.path.normpath(os.path.join(CONCEPTS, "..", "04_setups", "found.json"))
OUT_DIR = os.path.join(
    os.environ["LOCALAPPDATA"], "nexus-cockpit", "research", "concepts", "audit"
)
FIRST_JSON = os.path.join(OUT_DIR, "aim.json")
OUT_JSON = os.path.join(OUT_DIR, "aim_check.json")
OUT_MD = os.path.join(HERE, "aim_check.md")
OUT_RESULT = os.path.join(CONCEPTS, "results", "s0.7-check.json")

SEED = 20261026
YEAR = 2025
DAYS = 365
EXTRA_DAYS = 45
HOUR_FROM = 6
HOUR_TO = 24
PASS_R = 10.0
FLOOR_R = -6.0
DAY_STOP_R = -1.0
LOSS_R = 1.0

GRID = [(w, t, 3) for w in (55, 60, 65, 70) for t in (1.2, 1.5, 2.0)]
BY_SIGNALS = [(60, 1.5, n) for n in (1, 2, 4)]
HEADLINE = (60, 1.5, 3)


def berlin_midnights():
    tz = ZoneInfo("Europe/Berlin")
    first = datetime(YEAR, 1, 1)
    out = []
    for i in range(DAYS + EXTRA_DAYS + 1):
        local = (first + timedelta(days=i)).replace(tzinfo=tz)
        out.append(local.timestamp())
    return np.array(out)


def load_durations():
    raw = open(FOUND, "rb").read()
    sha = hashlib.sha256(raw).hexdigest()
    trades = json.loads(raw)
    mins = []
    for tr in trades:
        res = tr.get("result")
        if isinstance(res, dict) and res.get("at") and tr.get("orderAt"):
            mins.append((res["at"] - tr["orderAt"]) / 60000.0)
    arr = np.array(mins, dtype=float)
    info = {
        "count": int(arr.size),
        "medianMinutes": float(np.median(arr)),
        "p90Minutes": float(np.percentile(arr, 90)),
        "maxMinutes": float(arr.max()),
        "minMinutes": float(arr.min()),
    }
    return arr, sha, info


def one_year(rng, mid, durations, win_rate, target, per_day):
    """Plays one synthetic year and returns its counts."""
    n_per_day = rng.poisson(per_day, DAYS)
    day_idx = np.repeat(np.arange(DAYS), n_per_day)
    n = day_idx.size
    day_len = mid[day_idx + 1] - mid[day_idx]
    start = (
        mid[day_idx]
        + HOUR_FROM * 3600.0
        + rng.random(n) * (day_len - HOUR_FROM * 3600.0)
    )
    order = np.argsort(start, kind="stable")
    start = start[order]
    day_idx = day_idx[order]
    dur = durations[rng.integers(0, durations.size, n)] * 60.0
    exit_t = start + dur
    exit_day = np.searchsorted(mid, exit_t, side="right") - 1
    win = rng.random(n) < win_rate / 100.0

    starts = start.tolist()
    days = day_idx.tolist()
    exits = exit_t.tolist()
    exit_days = exit_day.tolist()
    wins = win.tolist()
    day_r = [0.0] * mid.size

    busy_until = -1.0
    equity = 0.0
    acct_start = None
    passes = 0
    fails = 0
    pass_days = 0.0
    fail_days = 0.0
    taken = 0
    won = 0
    r_sum = 0.0
    streak = 0
    longest = 0
    cum = 0.0
    peak = 0.0
    drop = 0.0

    for i in range(n):
        t0 = starts[i]
        if t0 < busy_until:
            continue
        if day_r[days[i]] <= DAY_STOP_R:
            continue
        if acct_start is None:
            acct_start = t0
        busy_until = exits[i]
        r = target if wins[i] else -LOSS_R
        day_r[exit_days[i]] += r
        taken += 1
        r_sum += r
        equity += r
        cum += r
        if r > 0:
            won += 1
            streak = 0
            if cum > peak:
                peak = cum
        else:
            streak += 1
            if streak > longest:
                longest = streak
            if peak - cum > drop:
                drop = peak - cum
        if equity >= PASS_R:
            passes += 1
            pass_days += (exits[i] - acct_start) / 86400.0
            equity = 0.0
            acct_start = None
        elif equity <= FLOOR_R:
            fails += 1
            fail_days += (exits[i] - acct_start) / 86400.0
            equity = 0.0
            acct_start = None

    return {
        "signals": n,
        "taken": taken,
        "won": won,
        "r": r_sum,
        "passes": passes,
        "fails": fails,
        "open": 1 if acct_start is not None else 0,
        "passDays": pass_days,
        "failDays": fail_days,
        "longest": longest,
        "drop": drop,
    }


def run_cell(index, mid, durations, win_rate, target, per_day, years):
    rng = np.random.default_rng([SEED, index])
    rows = [
        one_year(rng, mid, durations, win_rate, target, per_day) for _ in range(years)
    ]
    passes = np.array([r["passes"] for r in rows], dtype=float)
    fails = np.array([r["fails"] for r in rows], dtype=float)
    taken = np.array([r["taken"] for r in rows], dtype=float)
    longest = np.array([r["longest"] for r in rows], dtype=float)
    drop = np.array([r["drop"] for r in rows], dtype=float)
    total_pass = int(passes.sum())
    total_fail = int(fails.sum())
    total_taken = int(taken.sum())
    total_won = sum(r["won"] for r in rows)
    total_r = sum(r["r"] for r in rows)
    return {
        "winRate": win_rate,
        "target": target,
        "perDay": per_day,
        "years": years,
        "seed": [SEED, index],
        "passesPerYear": {
            "mean": float(passes.mean()),
            "p5": float(np.percentile(passes, 5)),
            "p95": float(np.percentile(passes, 95)),
        },
        "failsPerYear": {
            "mean": float(fails.mean()),
            "p5": float(np.percentile(fails, 5)),
            "p95": float(np.percentile(fails, 95)),
        },
        "openPerYear": float(np.mean([r["open"] for r in rows])),
        "daysPerPass": (sum(r["passDays"] for r in rows) / total_pass)
        if total_pass
        else None,
        "daysPerFail": (sum(r["failDays"] for r in rows) / total_fail)
        if total_fail
        else None,
        "signalsPerYear": float(np.mean([r["signals"] for r in rows])),
        "tradesPerYear": {
            "mean": float(taken.mean()),
            "p5": float(np.percentile(taken, 5)),
            "p95": float(np.percentile(taken, 95)),
        },
        "winRateTaken": (total_won / total_taken) if total_taken else None,
        "rPerTrade": (total_r / total_taken) if total_taken else None,
        "rPerYear": total_r / years,
        "longestLosingStreak": {
            "mean": float(longest.mean()),
            "p95": float(np.percentile(longest, 95)),
            "max": float(longest.max()),
            "shareOfYearsAtOrOver6": float(np.mean(longest >= 6)),
        },
        "deepestDropR": {
            "mean": float(drop.mean()),
            "p95": float(np.percentile(drop, 95)),
            "max": float(drop.max()),
            "shareOfYearsAtOrOver6R": float(np.mean(drop >= 6)),
        },
        "tradesPerPass": (total_taken / total_pass) if total_pass else None,
        "totals": {"passed": total_pass, "failed": total_fail, "trades": total_taken},
    }


def rel(a, b):
    if a is None or b is None:
        return None
    if a == 0 and b == 0:
        return 0.0
    base = abs(a) if a else abs(b)
    return abs(b - a) / base


def compare(first_cell, second):
    """first_cell is the first script's cell, second this script's. Returns the three checks."""
    out = {}
    for key, band in (
        ("passesPerYear", True),
        ("failsPerYear", True),
        ("daysPerPass", False),
    ):
        a = (
            first_cell[key]["mean"]
            if isinstance(first_cell[key], dict)
            else first_cell[key]
        )
        b = second[key]["mean"] if isinstance(second[key], dict) else second[key]
        row = {
            "first": a,
            "second": b,
            "relative": rel(a, b),
            "absolute": None if (a is None or b is None) else abs(b - a),
        }
        row["withinTenPercent"] = (
            row["relative"] is not None and row["relative"] <= 0.10
        )
        if band:
            lo, hi = first_cell[key]["p5"], first_cell[key]["p95"]
            row["band"] = [lo, hi]
            row["inBand"] = b is not None and lo <= b <= hi
        else:
            row["band"] = None
            row["inBand"] = True
        row["agrees"] = row["withinTenPercent"] and row["inBand"]
        out[key] = row
    return out


def fmt(x, nd=1):
    if x is None:
        return "none"
    return f"{x:.{nd}f}"


def pct(x):
    return "none" if x is None else f"{100 * x:.1f} percent"


def write_md(result, first_meta, dur_info, run_seconds):
    lines = []
    lines.append("# The aim in numbers, checked by a second script (s0.7)")
    lines.append("")
    lines.append(
        f"Written {result['meta']['date']} by `01_audit/aim_check.py`, seed {SEED}, {result['meta']['years']:,} synthetic years per cell, "
        f"each 365 days on the 2025 Berlin calendar, run in {run_seconds:.0f} seconds. The script writes the account rules of `rules.md` section 1 "
        "itself and reads nothing from `01_audit/aim.py` or `06_picks/accounts.py`: 1 percent a trade, one trade at a time, the day stopped after "
        "1R lost from midnight Berlin, pass at +10R, static floor at 6R under the start, the next account on the next trade. Signals come Poisson "
        "at the cell's mean a day at random moments from 06:00 to 24:00 Berlin (00:00 to 18:00 New York), outcomes independent, a win +T and a loss 1R, "
        f"each trade lasting a time drawn from the {dur_info['count']:,} real durations of `04_setups/found.json` (SHA-256 {result['meta']['foundSha'][:12]}, "
        f"median {dur_info['medianMinutes']:.0f} minutes, 90th percentile {dur_info['p90Minutes']:.0f} minutes, longest {dur_info['maxMinutes']:.0f} minutes). "
        f"The first script ran {first_meta.get('years', 0):,} years per cell at commit {first_meta.get('commit', 'unknown')} on the same durations file (SHA-256 {str(first_meta.get('foundSha', ''))[:12]})."
    )
    lines.append("")
    lines.append(
        "Choices made where the rule text leaves room, written before the run: a trade's R counts for the day stop on the Berlin day of its close, "
        "the day stop is the trader's day so a new account opened on a stopped day waits for the next day, an account's days run from its first "
        "entry to the close of the trade that ends it, the losing streak and the deepest drop are read on the year's taken trades in order across accounts."
    )
    lines.append("")
    lines.append(
        "Agreement: the second mean inside the first script's 5th to 95th percentile band (where it gives one) and within 10 percent of its mean, "
        "on passes a year, fails a year and days per pass. The item passes on the headline cell, 60 percent at 1.5R with 3 signals a day. "
        "Random draws differ, so trade for trade equality is not expected."
    )
    lines.append("")
    lines.append("## Both scripts side by side")
    lines.append("")
    lines.append(
        "| Win rate % | Target R | Signals a day | Passes a year, first (5th to 95th) | Passes a year, second | Difference | Fails a year, first (5th to 95th) | Fails a year, second | Difference | Days per pass, first | Days per pass, second | Difference | Agrees |"
    )
    lines.append("|---|---|---|---|---|---|---|---|---|---|---|---|---|")
    for cell in result["cells"]:
        c = cell["compare"]
        if c is None:
            lines.append(
                f"| {cell['winRate']} | {cell['target']} | {cell['perDay']} | not in aim.json | {fmt(cell['passesPerYear']['mean'])} | | | {fmt(cell['failsPerYear']['mean'])} | | | {fmt(cell['daysPerPass'])} | | |"
            )
            continue
        p, f, d = c["passesPerYear"], c["failsPerYear"], c["daysPerPass"]
        lines.append(
            f"| {cell['winRate']} | {cell['target']} | {cell['perDay']} "
            f"| {fmt(p['first'])} ({fmt(p['band'][0])} to {fmt(p['band'][1])}) | {fmt(p['second'])} | {pct(p['relative'])} "
            f"| {fmt(f['first'])} ({fmt(f['band'][0])} to {fmt(f['band'][1])}) | {fmt(f['second'])} | {pct(f['relative'])}, {fmt(f['absolute'], 2)} a year "
            f"| {fmt(d['first'])} | {fmt(d['second'])} | {pct(d['relative'])} "
            f"| {'yes' if cell['agrees'] else 'no'} |"
        )
    lines.append("")
    lines.append("## The second script's other numbers")
    lines.append("")
    lines.append(
        "| Win rate % | Target R | Signals a day | Trades a year taken of signals | Trades per pass | Days per fail | Longest losing streak (p95, share of years at 6 or more) | Deepest drop in R (p95, share of years at 6R or more) | R per trade |"
    )
    lines.append("|---|---|---|---|---|---|---|---|---|")
    for cell in result["cells"]:
        ls = cell["longestLosingStreak"]
        dd = cell["deepestDropR"]
        lines.append(
            f"| {cell['winRate']} | {cell['target']} | {cell['perDay']} | {fmt(cell['tradesPerYear']['mean'])} of {fmt(cell['signalsPerYear'])} "
            f"| {fmt(cell['tradesPerPass'])} | {fmt(cell['daysPerFail'])} | {fmt(ls['mean'])} ({fmt(ls['p95'])}, {100 * ls['shareOfYearsAtOrOver6']:.0f}%) "
            f"| {fmt(dd['mean'])} ({fmt(dd['p95'])}, {100 * dd['shareOfYearsAtOrOver6R']:.0f}%) | {fmt(cell['rPerTrade'], 2)} |"
        )
    lines.append("")
    lines.append("## What it means")
    lines.append("")
    v = result["verdict"]
    lines.append(v["sentence"])
    lines.append("")
    lines.append(
        "Every number is in `%LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/aim_check.json`. The percentiles are over the synthetic years. "
        "Days per pass and per fail are the mean over every closed account of the cell. An account still open at the year's end counts neither as a pass nor as a fail."
    )
    lines.append("")
    with open(OUT_MD, "w", encoding="utf-8", newline="\n") as fh:
        fh.write("\n".join(lines))


def main():
    args = sys.argv[1:]
    years = 2000
    quick = "--quick" in args
    if "--years" in args:
        years = int(args[args.index("--years") + 1])
    if quick:
        years = min(years, 20)

    t_start = time.time()
    mid = berlin_midnights()
    durations, found_sha, dur_info = load_durations()
    first = json.load(open(FIRST_JSON, encoding="utf-8"))
    first_cells = {}
    for c in first.get("cells", []) + first.get("bySignalsPerDay", []):
        first_cells[(c["winRate"], float(c["target"]), c["perDay"])] = c

    cells = []
    for index, (w, t, n) in enumerate(GRID + BY_SIGNALS):
        t0 = time.time()
        cell = run_cell(index, mid, durations, w, t, n, years)
        key = (w, float(t), n)
        fc = first_cells.get(key)
        cell["compare"] = compare(fc, cell) if fc else None
        cell["agrees"] = bool(cell["compare"]) and all(
            cell["compare"][k]["agrees"] for k in cell["compare"]
        )
        cells.append(cell)
        print(
            f"cell {w} {t} {n}: passes {cell['passesPerYear']['mean']:.2f} fails {cell['failsPerYear']['mean']:.3f} "
            f"days per pass {fmt(cell['daysPerPass'])} trades {cell['tradesPerYear']['mean']:.1f} agrees {cell['agrees']} ({time.time() - t0:.0f}s)",
            flush=True,
        )

    if quick:
        return

    head = next(
        c for c in cells if (c["winRate"], float(c["target"]), c["perDay"]) == HEADLINE
    )
    hc = head["compare"]
    head_rel = max(hc[k]["relative"] for k in hc)
    grid_rel = max(
        c["compare"][k]["relative"]
        for c in cells
        if c["compare"]
        for k in c["compare"]
        if c["compare"][k]["relative"] is not None
    )
    agree_count = sum(1 for c in cells if c["agrees"])
    fail_abs_max = max(
        c["compare"]["failsPerYear"]["absolute"] for c in cells if c["compare"]
    )
    passed = bool(head["agrees"])
    sentence = (
        f"At 60 percent and 1.5R with 3 signals a day the second script gives {head['passesPerYear']['mean']:.1f} passes a year "
        f"(5th to 95th percentile {head['passesPerYear']['p5']:.0f} to {head['passesPerYear']['p95']:.0f}) against the first script's {hc['passesPerYear']['first']:.1f} "
        f"({hc['passesPerYear']['band'][0]:.0f} to {hc['passesPerYear']['band'][1]:.0f}), {head['failsPerYear']['mean']:.2f} fails a year against {hc['failsPerYear']['first']:.2f}, "
        f"and {head['daysPerPass']:.1f} days per pass against {hc['daysPerPass']['first']:.1f}. The largest relative difference on the headline cell is "
        f"{100 * head_rel:.1f} percent, so the two scripts {'agree' if passed else 'do not agree'} on the aim in numbers. Over the {len(cells)} cells "
        f"{agree_count} agree on all three measures, the largest relative difference in the grid is {100 * grid_rel:.1f} percent and the largest absolute "
        f"difference in fails a year is {fail_abs_max:.2f}."
    )
    result = {
        "meta": {
            "date": datetime.now().strftime("%Y-%m-%d"),
            "seed": SEED,
            "years": years,
            "foundSha": found_sha,
            "durations": dur_info,
            "hoursBerlin": [HOUR_FROM, HOUR_TO],
            "firstScript": FIRST_JSON,
            "runSeconds": time.time() - t_start,
        },
        "cells": cells,
        "verdict": {
            "pass": passed,
            "headlineLargestRelative": head_rel,
            "gridLargestRelative": grid_rel,
            "cellsAgreeing": agree_count,
            "cellsCompared": sum(1 for c in cells if c["compare"]),
            "sentence": sentence,
        },
    }
    os.makedirs(OUT_DIR, exist_ok=True)
    with open(OUT_JSON, "w", encoding="utf-8") as fh:
        json.dump(result, fh, indent=1)
    write_md(result, first.get("meta", {}), dur_info, result["meta"]["runSeconds"])
    os.makedirs(os.path.dirname(OUT_RESULT), exist_ok=True)
    item = {
        "item": "s0.7-check",
        "date": result["meta"]["date"],
        "number": f"{100 * head_rel:.1f} percent largest relative difference on the headline cell",
        "pass": passed,
        "evidence": ["01_audit/aim_check.py", "01_audit/aim_check.md"],
        "note": (
            f"Second independent simulator, {years:,} years per cell, seed {SEED}: {head['passesPerYear']['mean']:.1f} passes a year against {hc['passesPerYear']['first']:.1f}, "
            f"{head['failsPerYear']['mean']:.2f} fails against {hc['failsPerYear']['first']:.2f}, {head['daysPerPass']:.1f} days per pass against {hc['daysPerPass']['first']:.1f}, "
            f"{agree_count} of {len(cells)} cells agree on all three measures, numbers in %LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/aim_check.json."
        ),
    }
    with open(OUT_RESULT, "w", encoding="utf-8") as fh:
        json.dump(item, fh, indent=1)
    print(sentence)
    print("wrote", OUT_JSON, OUT_MD, OUT_RESULT)


if __name__ == "__main__":
    main()
