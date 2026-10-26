"""The deep research, stages 5 and 6 (00_rules.md, "The deep research"): the end of a round. Every rule the searches kept at
the bar on the learning set with a first target of 1.5R or more (search_summary.json: the session pairs, the indicator
levels, the retracement entry) is read once on the hold out weeks, unchanged, and the account simulation runs on the system
before (the eight families) and after (the families with the new rules), on the learning set and on the hold out apart.
Nothing is chosen on the hold out: every kept rule goes in, held or not, and the result is written down. --dry reads the
learning set in place of the hold out to check the mechanics and writes nothing to the round's report.

    python cockpit/research/autopsy/08_deep/round.py [--round 1] [--dry] [--min-target 1.5]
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
import changes as CH  # noqa: E402
import search as SE  # noqa: E402

LOCAL = os.environ.get("LOCALAPPDATA", os.path.expanduser("~"))
DEEP = os.environ.get("DEEP_OUT") or os.path.join(
    LOCAL, "nexus-cockpit", "research", "deep"
)
EPOCH = 1483228800000
MIN = 60000
HOLD_N, HOLD_BAR = 10, 0.60
FIRST_TARGET = {"R1": 1.0, "R15": 1.5, "R2": 2.0, "lvl": 1.5, "level": 1.5, "half": 1.0}


def cond_mask(F, names, c):
    return improve.cond_mask(F, names, c)


def trades_of(keep, coins, coin, R, t0, t1):
    out = []
    for i in keep:
        a = int(EPOCH + t0[i] * MIN)
        z = int(EPOCH + (t1[i] if np.isfinite(t1[i]) else t0[i] + 36 * 60) * MIN)
        out.append(
            {
                "coin": coins[coin[i]],
                "orderAt": a,
                "result": {"R": float(R[i]), "at": max(z, a + MIN)},
            }
        )
    return out


def stats(ids, coin, t0, t1, R, year, grp, coins):
    if len(ids) == 0:
        return {"n": 0, "win": None, "avgR": None, "trades": []}
    keep, C = G.counted(set(int(i) for i in ids), coin, t0, t1, R > 0, year, grp)
    n = int(C[0])
    return {
        "n": n,
        "win": float(C[1] / n) if n else None,
        "avgR": float(R[keep].mean()) if n else None,
        "years": [
            (int(C[2 + 2 * y]), float(C[3 + 2 * y] / max(C[2 + 2 * y], 1)))
            for y in range(4)
        ],
        "trades": trades_of(keep, coins, coin, R, t0, t1),
    }


class Base:
    def __init__(self, kind, key=None):
        self.kind = kind
        if kind == "L":
            X, ci, coins, hold, win = SE.load_L()
            self.kinds_names = None
        elif kind == "R":
            X, ci, coins, hold, win, self.kinds_names = SE.load_R()
        else:
            X, ci, coins, hold, win, self.kinds_names = SE.load_T(key)
        self.X, self.ci, self.coins, self.hold, self.win = X, ci, coins, hold, win
        self.coin = X[:, ci["coin"]].astype(int)
        self.grp = np.array([0 if coins[c] in G.GROUP_A else 1 for c in self.coin])
        self.year = X[:, ci["year"]].astype(int)
        if kind == "T":
            X[:, ci["m5Before"]] = (
                np.nan
            )  # as search.py reads base T (the 15m event after the entry is future)
        self.names, self.kinds, self.F = G.build_features(X, ci, "L")
        self.F_m1 = None
        if kind == "T":
            self.F_m1 = self.F.copy()
            for j, nm in enumerate(self.names):
                if nm in SE.LATER_T or (
                    nm.startswith("second round: ") and nm not in SE.EARLY_F2_T
                ):
                    self.F_m1[:, j] = np.nan

    def outcome(self, rule):
        """R, t0, t1 and the base validity of a kept rule (its segment, trigger and exit), as search.py read them."""
        X, ci = self.X, self.ci
        tg = rule["target"]
        if self.kind == "L":
            pair = X[:, ci["pair"]].astype(int)
            p = G.PAIRS.index(rule["segment"].replace(" against ", "|"))
            conf = 1 if rule["trigger"] == "the 5m turn" else 2
            kind = 1 if rule["kind"] == "reversal" else 2
            st = rule["exit"].split("stop past the ")[1].split(",")[0]
            if tg == "half":
                R = 0.5 * (X[:, ci["R_sweep_R1"]] + X[:, ci["R_sweep_R2"]])
                t1 = (
                    X[:, ci["confAt"]]
                    - X[:, ci["confMin"]]
                    + np.fmax(X[:, ci["min_sweep_R1"]], X[:, ci["min_sweep_R2"]])
                )
            else:
                R = X[:, ci[f"R_{st}_{tg}"]]
                t1 = (
                    X[:, ci["confAt"]]
                    - X[:, ci["confMin"]]
                    + X[:, ci[f"min_{st}_{tg}"]]
                )
            t0 = X[:, ci["confAt"]]
            valid = (
                np.isfinite(R)
                & (X[:, ci["conf"]] == conf)
                & (X[:, ci["kind"]] == kind)
                & (pair == p)
            )
            if rule["trigger"].startswith("the 15m turn with"):
                valid &= X[:, ci["m5Before"]] == 1
            if tg == "level":
                valid &= ~((R > 0) & (R < 1.5))
            return R, t0, t1, valid
        if self.kind == "R":
            v = self.kinds_names.index(rule["segment"].split(", ")[0])
            cname = rule["segment"].split(", ")[1]
            wname = rule["segment"].split(", ")[2]
            clear = X[:, ci["clear"]] == 1
            CLEAR = {
                "any": np.ones(X.shape[0], bool),
                "clear": clear,
                "with the FVG": X[:, ci["hasFvg"]] == 1,
                "no wick back": (X[:, ci["wickBack"]] == 0) & (X[:, ci["hasOb"]] == 1),
            }
            valid = (
                (X[:, ci["variant"]].astype(int) == v)
                & CLEAR[cname]
                & (X[:, ci["cancel"]] == 0)
            )
            if wname != "every window":
                valid &= self.win == {v: k for k, v in SE.WNAME.items()}[wname]
            if tg == "half":
                R = 0.5 * (X[:, ci["R_R1"]] + X[:, ci["R_R2"]])
                t1 = np.fmax(X[:, ci["end_R1"]], X[:, ci["end_R2"]])
            else:
                R = X[:, ci[f"R_{tg}"]]
                t1 = X[:, ci[f"end_{tg}"]]
            return R, X[:, ci["fillTmin"]], t1, valid & np.isfinite(R)
        # T
        g = {v: k for k, v in SE.TRIG_T.items()}[rule["trigger"]]
        g = "i15" if g == "i15x" else g
        lk = X[:, ci["lvKind"]].astype(int)
        k = self.kinds_names.index(rule["segment"].split(" in ")[0])
        w = {v: kk for kk, v in SE.WNAME.items()}[rule["segment"].split(" in ")[1]]
        kind = 1 if rule["kind"] == "reversal" else 2
        if tg == "half":
            R = 0.5 * (X[:, ci[f"R_{g}_R1"]] + X[:, ci[f"R_{g}_R2"]])
            t1 = np.fmax(X[:, ci[f"end_{g}_R1"]], X[:, ci[f"end_{g}_R2"]])
        else:
            R = X[:, ci[f"R_{g}_{tg}"]]
            t1 = X[:, ci[f"end_{g}_{tg}"]]
        valid = (
            np.isfinite(R)
            & (X[:, ci[f"ok_{g}"]] == 1)
            & (X[:, ci["kind"]] == kind)
            & (lk == k)
            & (self.win == w)
        )
        if rule["trigger"].endswith("before it"):
            valid &= X[:, ci["m5Before"]] == 1
        return R, X[:, ci[f"fill_{g}"]], t1, valid

    def read(self, rule, mask):
        R, t0, t1, valid = self.outcome(rule)
        m = valid & mask
        F = (
            self.F_m1
            if (
                self.kind == "T"
                and rule["trigger"] == "the 1m close back"
                and self.F_m1 is not None
            )
            else self.F
        )
        for c in rule["conds"]:
            m &= cond_mask(F, self.names, c)
        return stats(
            np.flatnonzero(m), self.coin, t0, t1, R, self.year, self.grp, self.coins
        )


def families(hold_mode):
    """The eight families' trades on the learning set and the hold out (changes.family_trades)."""
    X, ci, B, rows, R, t0, t1, fam, stop = CH.family_trades()
    coins = json.load(open(os.path.join(CH.BASE, "baseL-BTC.json"), encoding="utf-8"))[
        "coins"
    ]
    start = X[rows, ci["confAt"]] - X[rows, ci["confMin"]]
    week = np.floor((start - CH.Y0_TMIN) / CH.WEEK_MIN).astype(int)
    hold = (week % 4) == 3
    learn = ~hold
    out = {}
    for name, m in (
        ("learn", learn),
        ("hold", hold if not hold_mode == "dry" else learn),
    ):
        st = CH.counted_stats(m, rows, R, t0, t1, B, coins)
        n = B["X"].shape[0]
        Rrow, t0row, t1row = np.full(n, np.nan), np.full(n, np.nan), np.full(n, np.nan)
        ids = rows[m]
        Rrow[ids], t0row[ids], t1row[ids] = R[m], t0[m], t1[m]
        keep, _ = G.counted(
            set(ids.tolist()), B["coin"], t0row, t1row, Rrow > 0, B["year"], B["grp"]
        )
        st["trades"] = trades_of(keep, coins, B["coin"], Rrow, t0row, t1row)
        out[name] = st
    return out


def robustness(trades):
    """00_rules.md, the robustness test: each day capped at its first three trades (the capped count and win rate), and the
    share of the trades the busiest day holds. Days on the Berlin clock."""
    import datetime as dt
    from zoneinfo import ZoneInfo

    by = {}
    for x in sorted(trades, key=lambda x: x["orderAt"]):
        d = dt.datetime.fromtimestamp(
            x["orderAt"] / 1000, ZoneInfo("Europe/Berlin")
        ).date()
        by.setdefault(d, []).append(x["result"]["R"] > 0)
    if not by:
        return {"cappedN": 0, "cappedWin": None, "busiestShare": None, "days": 0}
    capped = [w for lst in by.values() for w in lst[:3]]
    busiest = max(len(lst) for lst in by.values())
    return {
        "cappedN": len(capped),
        "cappedWin": float(np.mean(capped)) if capped else None,
        "busiestShare": busiest / max(1, len(trades)),
        "days": len(by),
    }


def acc_of(trades):
    r = ACC.simulate(trades)
    return {
        "accounts": r["accounts"],
        "passed": r["passed"],
        "failed": r["failed"],
        "open": r["open"],
        "trades": r["trades"],
        "won": r["won"],
        "winRate": r["winRate"],
        "byYear": r["byYear"],
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--round", type=int, default=1)
    ap.add_argument(
        "--dry",
        action="store_true",
        help="read the learning set in place of the hold out (the mechanics only)",
    )
    ap.add_argument("--min-target", type=float, default=1.5)
    ap.add_argument(
        "--min-learn",
        type=int,
        default=120,
        help="round 2: a kept rule needs this many trades on the learning set (the search's own count)",
    )
    a = ap.parse_args()
    t_start = time.time()
    summary = json.load(
        open(os.path.join(HERE, "search_summary.json"), encoding="utf-8")
    )
    kept = list(
        summary["kept"]
    )  # every kept rule is read, the system takes only a first target of 1.5R or more
    print(
        f"kept rules: {len(kept)}, with a first target of {a.min_target}R or more: {sum(1 for r in kept if FIRST_TARGET.get(r['target'], 0) >= a.min_target)}",
        flush=True,
    )
    bases = {}
    results = []
    new_learn, new_hold = [], []
    for r in kept:
        bkey = r["base"]
        if bkey not in bases:
            kind = "L" if bkey == "L" else "R" if bkey == "R" else "T"
            key = int(bkey.split("k")[1]) if kind == "T" else None
            bases[bkey] = Base(kind, key)
            print(f"  loaded {bkey}: {bases[bkey].X.shape[0]} rows", flush=True)
        b = bases[bkey]
        learn_mask, hold_mask = ~b.hold, (b.hold if not a.dry else ~b.hold)
        sl = b.read(r, learn_mask)
        sh = b.read(r, hold_mask)
        rec = {
            k: r[k]
            for k in (
                "base",
                "segment",
                "kind",
                "trigger",
                "exit",
                "target",
                "words",
                "conds",
            )
        }
        rec["learn"] = {
            "n": sl["n"],
            "win": sl["win"],
            "avgR": sl["avgR"],
            "years": sl.get("years"),
        }
        rec["robust"] = robustness(sl["trades"])
        # 00_rules.md, the robustness test (written 2026-10-25 before the scenario research): each day capped at its first three
        # trades, the capped count at least 100 at 57 percent, no single day more than 5 percent of the trades. A kept rule that
        # fails it is read on the hold out and reported, and stays out of the system.
        rb = rec["robust"]
        rec["robustOk"] = bool(
            rb["cappedN"] >= 100
            and (rb["cappedWin"] or 0) >= 0.57
            and (rb["busiestShare"] or 1) <= 0.05
        )
        rec["searchLearn"] = {"n": r["n"], "win": r["win"], "avgR": r["avgR"]}
        rec["hold"] = {"n": sh["n"], "win": sh["win"], "avgR": sh["avgR"]}
        rec["held"] = bool(
            sh["n"] >= HOLD_N and sh["win"] is not None and sh["win"] >= HOLD_BAR
        )
        rec["shuffledKeptHere"] = r.get("shuffledKeptHere")
        rec["atBar"] = (
            FIRST_TARGET.get(r["target"], 0) >= a.min_target and r["n"] >= a.min_learn
        )
        rec["inSystem"] = rec["atBar"] and rec["robustOk"]
        results.append(rec)
        if rec["inSystem"]:
            new_learn += sl["trades"]
            new_hold += sh["trades"]
    fam = families("dry" if a.dry else "real")

    # the system before and after, one trade at a time on the account (the simulation skips overlapping trades itself)
    def dedupe(trades):
        seen, out = set(), []
        for t in sorted(trades, key=lambda t: t["orderAt"]):
            k = (t["coin"], t["orderAt"])
            if k in seen:
                continue
            seen.add(k)
            out.append(t)
        return out

    system = {}
    for name in ("learn", "hold"):
        before = fam[name]["trades"]
        new = new_learn if name == "learn" else new_hold
        system[name] = {
            "before": acc_of(before),
            "newAlone": acc_of(dedupe(new)),
            "after": acc_of(dedupe(before + new)),
            "beforeTrades": len(before),
            "newTrades": len(dedupe(new)),
            "newWin": float(np.mean([t["result"]["R"] > 0 for t in dedupe(new)]))
            if new
            else None,
        }
    sys_rules = [r for r in results if r["inSystem"]]
    not_robust = [r for r in results if r["atBar"] and not r["robustOk"]]
    one_r = [r for r in results if not r["atBar"]]
    held = [r for r in sys_rules if r["held"]]
    out = {
        "written": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "round": a.round,
        "dry": a.dry,
        "minLearn": a.min_learn,
        "minTarget": a.min_target,
        "keptRules": len(sys_rules),
        "keptNotRobust": len(not_robust),
        "heldNotRobust": sum(1 for r in not_robust if r["held"]),
        "notRobustTradesHold": sum(r["hold"]["n"] for r in not_robust),
        "notRobustWinHold": float(
            sum(r["hold"]["n"] * (r["hold"]["win"] or 0) for r in not_robust)
            / max(1, sum(r["hold"]["n"] for r in not_robust))
        ),
        "keptOneR": len(one_r),
        "heldOnHoldOut": len(held),
        "heldOneR": sum(1 for r in one_r if r["held"]),
        "heldTradesHold": sum(r["hold"]["n"] for r in held),
        "allNewTradesHold": sum(r["hold"]["n"] for r in sys_rules),
        "allNewWinHold": float(
            sum(r["hold"]["n"] * (r["hold"]["win"] or 0) for r in sys_rules)
            / max(1, sum(r["hold"]["n"] for r in sys_rules))
        ),
        "oneRTradesHold": sum(r["hold"]["n"] for r in one_r),
        "oneRWinHold": float(
            sum(r["hold"]["n"] * (r["hold"]["win"] or 0) for r in one_r)
            / max(1, sum(r["hold"]["n"] for r in one_r))
        ),
        "oneRAvgRHold": float(
            sum(r["hold"]["n"] * (r["hold"]["avgR"] or 0) for r in one_r)
            / max(1, sum(r["hold"]["n"] for r in one_r))
        ),
        "expectedHeldByChance": None,
        "families": {
            k: {kk: vv for kk, vv in v.items() if kk != "trades"}
            for k, v in fam.items()
        },
        "system": system,
        "rules": results,
    }
    # how many of the kept rules would reach 60 percent on 10 trades by chance at the pool's own hold out rate
    pool = out["allNewWinHold"]
    if pool and len(results):
        from math import exp as mexp, lgamma, log

        def p_at_least(n, p, k):
            # the binomial tail in logs (comb overflows a float past a few hundred trades)
            return sum(
                mexp(
                    lgamma(n + 1)
                    - lgamma(j + 1)
                    - lgamma(n - j + 1)
                    + j * log(p)
                    + (n - j) * log(1 - p)
                )
                for j in range(k, n + 1)
            )

        exp = 0.0
        for r in sys_rules:
            n = r["hold"]["n"]
            if n >= HOLD_N:
                exp += p_at_least(n, pool, int(np.ceil(HOLD_BAR * n)))
        out["expectedHeldByChance"] = exp
    name = f"round{a.round}{'-dry' if a.dry else ''}"
    json.dump(
        out, open(os.path.join(HERE, f"{name}.json"), "w", encoding="utf-8"), indent=1
    )
    if not a.dry:
        write(out, os.path.join(HERE, f"{name}.md"))
    print(
        json.dumps(
            {
                "kept": len(kept),
                "held": len(held),
                "system": {
                    k: {
                        kk: (vv["passed"], vv["failed"])
                        for kk, vv in v.items()
                        if isinstance(vv, dict)
                    }
                    for k, v in system.items()
                },
                "seconds": round(time.time() - t_start),
            }
        )
    )


def pct(x):
    return "-" if x is None else f"{100 * x:.1f}"


def write(out, path):
    a_min_target = out.get("minTarget", 1.5)
    L = [f"# Round {out['round']}: the hold out, read once (stages 5 and 6)", ""]
    if out.get("minLearn", 120) > 120:
        L.append(
            f"Round {out['round']}'s rule (00_rules.md, stage 6): a new rule needs at least {out['minLearn']} trades on the learning set. The rules under it are read and reported, and stay out of the system."
        )
        L.append("")
    L.append(
        f"Written {out['written'][:16].replace('T', ' ')} Berlin by `08_deep/round.py`. Every rule the searches kept at the bar on the learning set with a first target of 1.5R or more ({out['keptRules']} rules: the session pairs, the indicator levels, the retracement entry) read once on the hold out weeks, unchanged. A rule holds on the hold out with 10 trades at 60 percent, the exam's own bar. Nothing was chosen on the hold out: every kept rule is in the system after, held or not."
    )
    L.append("")
    L.append(
        f"**The new rules on the hold out:** {out['heldOnHoldOut']} of {out['keptRules']} hold ({out['heldTradesHold']} trades), {out['expectedHeldByChance']:.1f} expected by chance at the pool's own rate. All of them together: {out['allNewTradesHold']} hold out trades at {pct(out['allNewWinHold'])} percent."
    )
    L.append("")
    L.append(
        f"**The rules at the bar that fail the robustness test of the rules** (each day capped at its first three trades, 100 trades at 57 percent, no day above 5 percent): {out['keptNotRobust']} rules, {out['heldNotRobust']} at 60 percent on the hold out, together {out['notRobustTradesHold']} hold out trades at {pct(out['notRobustWinHold'])} percent. They are read and reported, and stay out of the system."
    )
    L.append("")
    L.append(
        f"**The rules whose first target is 1R** (under the trader's bar, judged by R per trade and passes per year only): {out['keptOneR']} kept on the learning set, {out['heldOneR']} at 60 percent on the hold out, all of them together {out['oneRTradesHold']} hold out trades at {pct(out['oneRWinHold'])} percent for {out['oneRAvgRHold']:+.2f}R a trade. They are not in the system below."
    )
    L.append("")
    L.append("## The system before and after")
    L.append("")
    L.append(
        "| Set | System | Trades offered | Taken | Won | Passed | Failed | Open | Passes a year |"
    )
    L.append("|---|---|---|---|---|---|---|---|---|")
    for name, yrs in (("learn", 3.0), ("hold", 1.0)):
        s = out["system"][name]
        for key, label in (
            ("before", "the eight families"),
            ("newAlone", "the new rules alone"),
            ("after", "the families with the new rules"),
        ):
            x = s[key]
            offered = (
                s["beforeTrades"]
                if key == "before"
                else s["newTrades"]
                if key == "newAlone"
                else s["beforeTrades"] + s["newTrades"]
            )
            L.append(
                f"| {'the learning set (157 weeks)' if name == 'learn' else 'the hold out (52 weeks)'} | {label} | {offered} | {x['trades']} | {pct(x['winRate'])} | {x['passed']} | {x['failed']} | {x['open']} | {x['passed'] / yrs:.1f} |"
            )
    L.append("")
    L.append("## Every rule of the system, learning set and hold out")
    L.append("")
    L.append(
        "The rules under the first target, under the minimum or not robust are in the JSON beside this page, not here."
    )
    L.append("")
    L.append(
        "| Base | Pair | Kind | Trigger | Exit | Conditions | Learning set | R a trade | Capped at three a day | Busiest day | Hold out | R a trade | Holds | In the system | Shuffled rules kept on this run |"
    )
    L.append("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|")
    for r in sorted(
        [r for r in out["rules"] if r["inSystem"]],
        key=lambda r: (-(r["hold"]["win"] or 0), -r["hold"]["n"]),
    ):
        L.append(
            f"| {r['base']} | {r['segment']} | {r['kind']} | {r['trigger']} | {r['exit']} | {', '.join(r['words'])} | {r['learn']['n']} at {pct(r['learn']['win'])} | {(r['learn']['avgR'] or 0):+.2f} | {r['robust']['cappedN']} at {pct(r['robust']['cappedWin'])} | {pct(r['robust']['busiestShare'])} percent | {r['hold']['n']} at {pct(r['hold']['win'])} | {(r['hold']['avgR'] or 0):+.2f} | {'yes' if r['held'] else 'no'} | {'yes' if r['inSystem'] else ('no, 1R' if FIRST_TARGET.get(r['target'], 0) < a_min_target else 'no, under the minimum') if not r['atBar'] else 'no, not robust'} | {r['shuffledKeptHere'] if r['shuffledKeptHere'] is not None else '-'} |"
        )
    open(path, "w", encoding="utf-8").write("\n".join(L) + "\n")


if __name__ == "__main__":
    if len(sys.argv) > 2 and sys.argv[1] == "--rewrite":
        _o = json.load(open(sys.argv[2], encoding="utf-8"))
        write(_o, sys.argv[2].replace(".json", ".md"))
        print("rewritten", sys.argv[2].replace(".json", ".md"))
    else:
        main()
