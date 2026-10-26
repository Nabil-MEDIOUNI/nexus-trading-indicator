"""The deep research, stage 5 (00_rules.md, "The deep research", "Stage 5, round 1: the changes"): the ten changes, each with
its three fixed values written before this ran, tested alone on the eight families' trades of the learning set (the four years
without the hold out weeks), then the kept ones combined two and three at a time, with the shuffled control beside every
number and the account simulation on the system before and after. The hold out is read only with --holdout, once, at the end
of the round. Writes 08_deep/changes.md and changes.json.

    python cockpit/research/autopsy/08_deep/changes.py [--holdout]
"""

import argparse
import json
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "03_judge"))
sys.path.insert(0, os.path.join(HERE, "..", "05_improve"))
sys.path.insert(0, os.path.join(HERE, "..", "06_picks"))
import grow as G  # noqa: E402
import improve  # noqa: E402
import accounts as ACC  # noqa: E402

LOCAL = os.environ.get("LOCALAPPDATA", os.path.expanduser("~"))
BASE = os.environ.get("AUTOPSY_DATA") or os.path.join(
    LOCAL, "nexus-cockpit", "research", "autopsy-s1"
)
SETUPS = os.path.join(HERE, "..", "04_setups", "setups.json")
EPOCH = 1483228800000
MIN = 60000
Y0_TMIN = (1650844800000 - EPOCH) // MIN
WEEK_MIN = 7 * 24 * 60
LIFT, MIN_N, KEEP_SHARE, PASS_LIFT = 0.03, 120, 2 / 3, 1.0
WCODE = {"Asia": 1, "London": 2, "Out1": 3, "NYAM": 4, "Out2": 5, "NYPM": 6, "Out3": 7}


def family_trades():
    """Each family's trades on the four year base: one row per trade with its own setup's outcome (stop, target, entry)."""
    G.DATA = BASE
    improve._cache.clear()
    setups = json.load(open(SETUPS, encoding="utf-8"))["setups"]
    B = improve.base_of("L")
    X, ci = B["X"], B["ci"]
    rows, R, t0, t1, fam, stop = [], [], [], [], [], []
    seen = set()
    for s in setups:
        rule = s["rule"]
        try:
            j = improve.judge("L", rule)
        except (KeyError, ValueError):
            continue
        Rr, _valid, tt0, tt1 = improve.outcome_of("L", rule)
        for i in sorted(j["ids"]):
            if i in seen:
                continue
            seen.add(i)
            rows.append(i)
            R.append(float(Rr[i]))
            t0.append(float(tt0[i]))
            t1.append(float(tt1[i]))
            fam.append(s["family"])
            stop.append(rule["stopKind"])
    rows = np.array(rows, dtype=int)
    return (
        X,
        ci,
        B,
        rows,
        np.array(R),
        np.array(t0),
        np.array(t1),
        np.array(fam),
        np.array(stop),
    )


def counted_stats(ids_mask, rows, R, t0, t1, B, coins):
    """One trade per coin at a time over the system's trades: n, win, avgR, by year, the kept trades for the accounts."""
    ids = rows[ids_mask]
    if ids.size == 0:
        return {"n": 0, "win": None, "avgR": None, "years": [], "accounts": None}
    # grow.counted works on base row indexes: map the trade's own outcome and times onto arrays indexed by row
    n = B["X"].shape[0]
    Rrow, t0row, t1row = np.full(n, np.nan), np.full(n, np.nan), np.full(n, np.nan)
    Rrow[ids] = R[ids_mask]
    t0row[ids] = t0[ids_mask]
    t1row[ids] = t1[ids_mask]
    keep, C = G.counted(
        set(ids.tolist()), B["coin"], t0row, t1row, Rrow > 0, B["year"], B["grp"]
    )
    nn = int(C[0])
    trades = [
        {
            "coin": coins[B["coin"][i]],
            "orderAt": int(EPOCH + t0row[i] * MIN),
            "result": {
                "R": float(Rrow[i]),
                "at": int(
                    EPOCH
                    + (t1row[i] if np.isfinite(t1row[i]) else t0row[i] + 36 * 60) * MIN
                ),
            },
        }
        for i in keep
    ]
    acc = ACC.simulate(trades)
    return {
        "n": nn,
        "win": float(C[1] / nn) if nn else None,
        "avgR": float(Rrow[keep].mean()) if nn else None,
        "years": [
            (int(C[2 + 2 * y]), float(C[3 + 2 * y] / max(C[2 + 2 * y], 1)))
            for y in range(4)
        ],
        "accounts": {
            "passed": acc["passed"],
            "failed": acc["failed"],
            "trades": acc["trades"],
            "won": acc["won"],
            "byYear": acc["byYear"],
        },
    }


def changes_of(X, ci, rows, side, stop):
    """[(number, words, [(value words, mask or (mask, R override))])]: the ten changes on the family trades' rows."""
    g = lambda c: X[rows, ci[c]]  # noqa: E731
    up = side == 1
    out = []
    out.append(
        (
            "1",
            "Trade only when the 4H EMA is between its lines",
            [("one form", g("ema_4h") * side == 0)],
        )
    )
    turn = g("confMin") - g("touchMin")
    out.append(
        (
            "2",
            "No entry when the turn closed within a few minutes of the take",
            [(f"within {v} minutes", turn > v) for v in (15, 30, 45)],
        )
    )
    out.append(
        (
            "3",
            "No entry when the take candle itself closed straight back inside the level",
            [("one form", g("f2_rejected") == 0)],
        )
    )
    out.append(
        (
            "4",
            "Trade only when the 4H moves",
            [
                (f"4H ATR at least {v} percent", g("atrPct_4h") >= v)
                for v in (1.4, 1.8, 2.45)
            ],
        )
    )
    fvg4 = np.abs(np.where(up, g("fvgAbove_4h"), g("fvgBelow_4h")))
    out.append(
        (
            "5",
            "Room ahead, no 4H FVG near in the trade's direction",
            [(f"no 4H FVG within {v} percent", ~(fvg4 < v)) for v in (3.6, 8.8, 18.7)],
        )
    )
    out.append(
        (
            "6",
            "The sweep took equal highs or lows",
            [("one form", g("f2_takesEq") == 1)],
        )
    )
    out.append(
        (
            "7",
            "A fresh 1H turn",
            [
                (f"the 1H changed character within {v} candles", g("chochAge_1h") <= v)
                for v in (1, 6, 13)
            ],
        )
    )
    out.append(
        (
            "8",
            "A level at the back",
            [
                (
                    f"the nearest level behind within {v}R",
                    g("againstNearestRSweep") <= v,
                )
                for v in (0.3, 1.0, 1.4)
            ],
        )
    )
    out.append(
        (
            "9",
            "Enter at the leg's start",
            [
                (f"position in the swing leg at most {v}", g("swLegPos") <= v)
                for v in (0.002, 0.27, 0.92)
            ],
        )
    )
    return out


def exit_change(X, ci, rows, R, stop):
    """Change 10: the next level instead of 1.5R when it stands at least v R away (the nearest level ahead at the order as the
    distance), else 1.5R. Returns [(value words, R override, t1 override)]."""
    out = []
    near = X[rows, ci["pathNearestRSweep"]]
    for v in (1.5, 2.0, 3.0):
        Rl = np.array([X[r, ci[f"R_{s}_level"]] for r, s in zip(rows, stop)])
        use = np.isfinite(Rl) & (near >= v)
        Rn = np.where(use, Rl, R)
        out.append((f"the next level when at least {v}R away, else 1.5R", Rn, use))
    return out


def shuffled_perm(X, ci, rows, side, rng):
    pair = X[rows, ci["pair"]].astype(int)
    win = np.array([WCODE[G.PAIRS[p].split("|")[0]] for p in pair])
    key = win * 100 + (side.astype(int) + 1) * 10 + X[rows, ci["year"]].astype(int)
    perm = np.arange(rows.size)
    for k in np.unique(key):
        idx = np.flatnonzero(key == k)
        perm[idx] = rng.permutation(idx)
    return perm


def pct(x):
    return "-" if x is None else f"{100 * x:.1f}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument(
        "--holdout",
        action="store_true",
        help="read the hold out once, at the end of the round",
    )
    a = ap.parse_args()
    t_start = time.time()
    X, ci, B, rows, R, t0, t1, fam, stop = family_trades()
    coins = json.load(open(os.path.join(BASE, "baseL-BTC.json"), encoding="utf-8"))[
        "coins"
    ]
    side = X[rows, ci["side"]]
    start = X[rows, ci["confAt"]] - X[rows, ci["confMin"]]
    week = np.floor((start - Y0_TMIN) / WEEK_MIN).astype(int)
    hold = (week % 4) == 3
    learn = ~hold
    rng = np.random.default_rng(11)
    perm = shuffled_perm(X, ci, rows, side, rng)
    Rs, t1s = R[perm], t1[perm]  # the shuffled outcomes move with their exit times
    print(
        f"family trades on the four years: {rows.size}, learning {int(learn.sum())}, hold out {int(hold.sum())}",
        flush=True,
    )
    before = counted_stats(learn, rows, R, t0, t1, B, coins)
    before_s = counted_stats(learn, rows, Rs, t0, t1s, B, coins)
    print(
        f"before: {before['n']} at {pct(before['win'])}, {before['avgR']:+.3f}R, accounts {before['accounts']['passed']} passed {before['accounts']['failed']} failed",
        flush=True,
    )
    results = []
    kept = []
    tests = []
    for num, wordsc, variants in changes_of(X, ci, rows, side, stop):
        for vw, mask in variants:
            tests.append((num, wordsc, vw, mask, None, None))
    for vw, Rn, use in exit_change(X, ci, rows, R, stop):
        tests.append(
            (
                "10",
                "Take the next level instead of 1.5R",
                vw,
                np.ones(rows.size, bool),
                Rn,
                use,
            )
        )
    for num, wordsc, vw, mask, Rn, use in tests:
        m = learn & mask
        if Rn is None:
            after = counted_stats(m, rows, R, t0, t1, B, coins)
            after_s = counted_stats(m, rows, Rs, t0, t1s, B, coins)
        else:
            # the exit: the same trades, another outcome. The shuffled control permutes both outcomes with the same permutation
            Rl = np.array([X[r, ci[f"R_{s}_level"]] for r, s in zip(rows, stop)])
            Rls = Rl[perm]
            Rns = np.where(use[perm], Rls, Rs)
            after = counted_stats(m, rows, Rn, t0, t1, B, coins)
            after_s = counted_stats(m, rows, Rns, t0, t1s, B, coins)
        lift = (after["win"] - before["win"]) if after["win"] is not None else None
        lift_s = (
            (after_s["win"] - before_s["win"]) if after_s["win"] is not None else None
        )
        pass_lift = (
            (after["accounts"]["passed"] - before["accounts"]["passed"]) / 3.0
            if after["accounts"]
            else None
        )
        pass_lift_s = (
            (after_s["accounts"]["passed"] - before_s["accounts"]["passed"]) / 3.0
            if after_s["accounts"]
            else None
        )
        keep_share = after["n"] / max(before["n"], 1)
        holds_win = (
            lift is not None
            and lift >= LIFT
            and after["n"] >= MIN_N
            and keep_share >= KEEP_SHARE
            and (lift_s is None or lift_s < lift / 2)
        )
        holds_pass = (
            pass_lift is not None
            and pass_lift >= PASS_LIFT
            and after["n"] >= MIN_N
            and (pass_lift_s is None or pass_lift_s < pass_lift / 2)
        )
        rec = {
            "change": num,
            "words": wordsc,
            "value": vw,
            "n": after["n"],
            "win": after["win"],
            "avgR": after["avgR"],
            "years": after["years"],
            "lift": lift,
            "shuffledLift": lift_s,
            "keepShare": keep_share,
            "accounts": after["accounts"],
            "passesPerYear": after["accounts"]["passed"] / 3.0,
            "failsPerYear": after["accounts"]["failed"] / 3.0,
            "passLift": pass_lift,
            "shuffledPassLift": pass_lift_s,
            "holds": bool(holds_win or holds_pass),
            "how": "win rate"
            if holds_win
            else "passes per year"
            if holds_pass
            else None,
        }
        results.append(rec)
        print(
            f"  {num} {vw}: {after['n']} at {pct(after['win'])} (lift {lift * 100:+.1f}, shuffled {lift_s * 100:+.1f}), keep {keep_share:.2f}, passes {after['accounts']['passed']} fails {after['accounts']['failed']} (shuffled passes {after_s['accounts']['passed']}) {'HOLDS' if rec['holds'] else ''}",
            flush=True,
        )
        if rec["holds"]:
            kept.append((num, vw, mask, Rn))
    # the combinations of the kept ones, two and three at a time (one value per change, the best held value)
    best_by_change = {}
    for num, vw, mask, Rn in kept:
        r = next(x for x in results if x["change"] == num and x["value"] == vw)
        if num not in best_by_change or (r["lift"] or 0) > (
            best_by_change[num][3]["lift"] or 0
        ):
            best_by_change[num] = (num, vw, mask, r, Rn)
    combos = []
    items = list(best_by_change.values())
    from itertools import combinations

    for k in (2, 3):
        for group in combinations(items, k):
            mask = learn.copy()
            Rn = R
            for num, vw, m, r, Ro in group:
                mask &= m
                if Ro is not None:
                    Rn = Ro
            after = counted_stats(mask, rows, Rn, t0, t1, B, coins)
            after_s = counted_stats(mask, rows, Rs, t0, t1s, B, coins)
            combos.append(
                {
                    "of": [f"{num} {vw}" for num, vw, _, _, _ in group],
                    "n": after["n"],
                    "win": after["win"],
                    "avgR": after["avgR"],
                    "years": after["years"],
                    "lift": (after["win"] - before["win"])
                    if after["win"] is not None
                    else None,
                    "shuffledLift": (after_s["win"] - before_s["win"])
                    if after_s["win"] is not None
                    else None,
                    "accounts": after["accounts"],
                    "passesPerYear": after["accounts"]["passed"] / 3.0,
                }
            )
    out = {
        "written": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "trades": int(rows.size),
        "learning": int(learn.sum()),
        "holdoutTrades": int(hold.sum()),
        "before": before,
        "beforeShuffled": before_s,
        "results": results,
        "kept": [f"{num} {vw}" for num, vw, _, _ in kept],
        "combos": combos,
    }
    if a.holdout:
        # the hold out, once: the system before, and after each kept change and combination
        hb = counted_stats(hold, rows, R, t0, t1, B, coins)
        hold_out = {"before": hb, "after": []}
        for num, vw, mask, Rn in kept:
            ha = counted_stats(
                hold & mask, rows, R if Rn is None else Rn, t0, t1, B, coins
            )
            hold_out["after"].append(
                {"change": f"{num} {vw}", **{k: v for k, v in ha.items()}}
            )
        for c, group in zip(
            combos, [g for k in (2, 3) for g in combinations(items, k)]
        ):
            mask = hold.copy()
            Rn = R
            for num, vw, m, r, Ro in group:
                mask &= m
                if Ro is not None:
                    Rn = Ro
            ha = counted_stats(mask, rows, Rn, t0, t1, B, coins)
            hold_out["after"].append({"change": " and ".join(c["of"]), **ha})
        out["holdOut"] = hold_out
    json.dump(
        out,
        open(os.path.join(HERE, "changes.json"), "w", encoding="utf-8"),
        indent=1,
        default=lambda o: o.tolist() if hasattr(o, "tolist") else str(o),
    )
    write(out)
    print(
        json.dumps(
            {
                "kept": out["kept"],
                "combos": len(combos),
                "seconds": round(time.time() - t_start),
            }
        )
    )


def write(out):
    b, bs = out["before"], out["beforeShuffled"]
    L = ["# The changes of round 1 (stage 5)", ""]
    L.append(
        f"Written {out['written'][:16].replace('T', ' ')} Berlin by `08_deep/changes.py`. The rules and the ten changes with their three values: `00_rules.md`, \"Stage 5, round 1: the changes\", written before this ran. The eight families' trades on the four years ({out['trades']} trades, {out['learning']} in the learning set, {out['holdoutTrades']} in the hold out), each with its own setup's stop, target and entry, one trade per coin at a time, the account rules of the trader. The shuffled control: the same change on outcomes shuffled inside each window, side and year of the learning set. Passes per year: the learning set holds three years of weeks."
    )
    L.append("")
    L.append(
        f"**Before any change (the learning set):** {b['n']} trades at {pct(b['win'])} percent, {b['avgR']:+.3f}R a trade, by year {' / '.join(f'{n} at {pct(w)}' for n, w in b['years'])}, accounts {b['accounts']['passed']} passed and {b['accounts']['failed']} failed ({b['accounts']['passed'] / 3:.1f} passes a year). On shuffled outcomes: {pct(bs['win'])} percent, {bs['accounts']['passed']} passed and {bs['accounts']['failed']} failed."
    )
    L.append("")
    L.append(
        "| Change | Value | Trades | Won | Lift | Shuffled lift | Trades kept | R a trade | By year | Passes | Fails | Passes a year | Shuffled passes a year | Holds |"
    )
    L.append("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|")
    for r in out["results"]:
        yrs = " / ".join(f"{n} at {pct(w)}" for n, w in r["years"])
        L.append(
            f"| {r['change']}. {r['words']} | {r['value']} | {r['n']} | {pct(r['win'])} | {100 * (r['lift'] or 0):+.1f} | {100 * (r['shuffledLift'] or 0):+.1f} | {r['keepShare']:.2f} | {r['avgR']:+.3f} | {yrs} | {r['accounts']['passed']} | {r['accounts']['failed']} | {r['passesPerYear']:.1f} | {(r['passLift'] or 0) * 0 + (b['accounts']['passed'] / 3 + (r['shuffledPassLift'] or 0)):.1f} | {('yes, by ' + r['how']) if r['holds'] else 'no'} |"
        )
    L.append("")
    L.append(f"Held alone: {', '.join(out['kept']) if out['kept'] else 'none'}.")
    if out["combos"]:
        L.append("")
        L.append("## The combinations")
        L.append("")
        L.append(
            "| Changes | Trades | Won | Lift | Shuffled lift | R a trade | By year | Passes | Fails | Passes a year |"
        )
        L.append("|---|---|---|---|---|---|---|---|---|---|")
        for c in out["combos"]:
            yrs = " / ".join(f"{n} at {pct(w)}" for n, w in c["years"])
            L.append(
                f"| {' and '.join(c['of'])} | {c['n']} | {pct(c['win'])} | {100 * (c['lift'] or 0):+.1f} | {100 * (c['shuffledLift'] or 0):+.1f} | {c['avgR']:+.3f} | {yrs} | {c['accounts']['passed']} | {c['accounts']['failed']} | {c['passesPerYear']:.1f} |"
            )
    if out.get("holdOut"):
        h = out["holdOut"]
        L.append("")
        L.append("## The hold out, read once at the end of the round")
        L.append("")
        hb = h["before"]
        L.append(
            f"The system before any change on the hold out weeks: {hb['n']} trades at {pct(hb['win'])} percent, {hb['avgR']:+.3f}R a trade, accounts {hb['accounts']['passed']} passed and {hb['accounts']['failed']} failed (the hold out holds one year of weeks)."
        )
        L.append("")
        L.append("| After | Trades | Won | R a trade | Passed | Failed |")
        L.append("|---|---|---|---|---|---|")
        for x in h["after"]:
            L.append(
                f"| {x['change']} | {x['n']} | {pct(x['win'])} | {(x['avgR'] or 0):+.3f} | {x['accounts']['passed'] if x['accounts'] else '-'} | {x['accounts']['failed'] if x['accounts'] else '-'} |"
            )
    open(os.path.join(HERE, "changes.md"), "w", encoding="utf-8").write(
        "\n".join(L) + "\n"
    )


if __name__ == "__main__":
    main()
