"""The deep research, stage 3 (00_rules.md, "The deep research", stage 3): the judge on the pairs with 500 takes or more in
the learning set and no setup of the eight families on them, every trigger, every exit, up to four conditions, on the
learning set only (the hold out weeks are never read here), the shuffled control beside it. Two bases: L, the session, day
and overnight pairs (autopsy-s1, engine/session-edge2.js), and T, the indicator levels (level_takes.js). The beam is
grow.py's (DEPTH 4), with the best rule by win rate kept beside the passers so a pair's shape is written, held or not.
Writes one JSON per run under %LOCALAPPDATA%/nexus-cockpit/research/deep/search/.

    python cockpit/research/autopsy/08_deep/search.py L [--shuffle] [--pairs 0,1,2]
    python cockpit/research/autopsy/08_deep/search.py T --kind 11 [--shuffle]
"""

import argparse
import glob
import json
import os
import subprocess
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "03_judge"))
sys.path.insert(0, os.path.join(HERE, "..", "06_picks"))
import grow as G  # noqa: E402
import accounts as ACC  # noqa: E402

COCKPIT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
LOCAL = os.environ.get("LOCALAPPDATA", os.path.expanduser("~"))
DEEP = os.environ.get("DEEP_OUT") or os.path.join(
    LOCAL, "nexus-cockpit", "research", "deep"
)
BASE_L = os.environ.get("AUTOPSY_DATA") or os.path.join(
    LOCAL, "nexus-cockpit", "research", "autopsy-s1"
)
OUT = os.path.join(DEEP, "search")
MIN = 60000
EPOCH = 1483228800000
Y0_TMIN = (
    1650844800000 - EPOCH
) // MIN  # Monday 2022-04-25 00:00 UTC in minutes since 2017
WEEK_MIN = 7 * 24 * 60
MIN_TAKES = 500
G.DEPTH = 4
WCODE = {"Asia": 1, "London": 2, "Out1": 3, "NYAM": 4, "Out2": 5, "NYPM": 6, "Out3": 7}
WNAME = {
    1: "Asia",
    2: "London",
    3: "after London",
    4: "New York AM",
    5: "New York midday",
    6: "New York PM",
    7: "after New York PM",
}
FAMILIES = {
    ("Out1|London", 1),
    ("Out3|NYPM", 1),
    ("Out2|NYAM", 1),
    ("London|Asia", 2),
    ("London|Asia", 1),
    ("Asia|pNYPM", 2),
    ("Asia|pDay", 1),
    ("NYPM|NYAM", 1),
}
TRIG_T = {
    "c5": "the 5m close back",
    "i5": "the 5m event",
    "c15": "the 15m close back",
    "i15": "the 15m event",
    "i15x": "the 15m event with the 5m event before it",
    "m1": "the 1m close back",
}
TRIG_L = {
    1: "the 5m turn",
    2: "the 15m turn",
    3: "the 15m turn with the 5m turn before it",
}
# the features of base T measured at the 5m close back: not known at the 1m close back, which comes before it (round.py reads them too)
LATER_T = {
    "the sweep's depth in 1H ATRs",
    "risk percent with the sweep stop",
    "sweep stop in ATRs",
    "levels in the path before 1.5R",
    "nearest level ahead in R",
    "nearest level behind in R",
    "the confirmation is a change of character",
    "minutes from the window's start to the confirmation",
}
EARLY_F2_T = {
    "second round: trendWith",
    "second round: trendAgainst",
    "second round: h1With",
    "second round: m15With",
    "second round: lateTake",
    "second round: weekend",
}
TGT_WORDS = {
    "R1": "1R",
    "R15": "1.5R",
    "R2": "2R",
    "lvl": "the next level",
    "level": "the next level",
    "half": "half at 1R, the rest at 2R",
}


def week_of(start_tmin):
    return np.floor((start_tmin - Y0_TMIN) / WEEK_MIN).astype(int)


def holdout_of(start_tmin):
    return (week_of(start_tmin) % 4) == 3


# ---- the bases


def load_L():
    G.DATA = BASE_L
    X, ci, coins = G.load("L")
    start = X[:, ci["confAt"]] - X[:, ci["confMin"]]
    hold = holdout_of(start)
    pair = X[:, ci["pair"]].astype(int)
    win = np.array([WCODE[G.PAIRS[p].split("|")[0]] for p in pair])
    return X, ci, coins, hold, win


def load_R():
    files = sorted(glob.glob(os.path.join(DEEP, "baseR-*.json")))
    parts, meta = [], None
    for f in files:
        m = json.load(open(f, encoding="utf-8"))
        if m["n"] == 0:
            continue
        parts.append(
            np.fromfile(f[:-5] + ".f32", dtype=np.float32).reshape(
                m["n"], len(m["cols"])
            )
        )
        meta = m
    X = np.concatenate(parts, axis=0)
    ci = {c: i for i, c in enumerate(meta["cols"])}
    hold = X[:, ci["holdout"]] == 1
    win = np.where(np.isfinite(X[:, ci["window"]]), X[:, ci["window"]], 0).astype(int)
    return X, ci, meta["coins"], hold, win, meta["variants"]


def load_T(kind_idx=None):
    files = sorted(glob.glob(os.path.join(DEEP, "baseT-*.json")))
    parts, meta = [], None
    for f in files:
        m = json.load(open(f, encoding="utf-8"))
        if m["n"] == 0:
            continue
        X = np.fromfile(f[:-5] + ".f32", dtype=np.float32).reshape(
            m["n"], len(m["cols"])
        )
        if kind_idx is not None:
            X = X[X[:, m["cols"].index("lvKind")] == kind_idx]
        parts.append(X)
        meta = m
    X = np.concatenate(parts, axis=0)
    ci = {c: i for i, c in enumerate(meta["cols"])}
    hold = X[:, ci["holdout"]] == 1
    win = X[:, ci["window"]].astype(int)
    return X, ci, meta["coins"], hold, win, meta["kinds"]


# ---- the beam with the shape kept


def grow_shape(F, names, kinds, won, year, grp, R, big, log):
    """grow.grow with the best rule by win rate (120 trades or more) kept at every depth, passers or not."""
    n = F.shape[0]
    conds, M = G.conditions(F, names, kinds, big)
    if not conds:
        return [], None
    passers, best = [], None
    beam = [(np.ones(n, bool), [])]
    seen = set()
    Mf = M.astype(
        np.float32
    )  # once per run: grow.counts_for converts the whole matrix again at every beam node
    for depth in range(1, G.DEPTH + 1):
        cand = []
        for pmask, pconds in beam:
            C = (Mf @ G.indicators(pmask, won, year, grp)).astype(np.float64)
            G.TRIED[0] += C.shape[0]
            ok, win = G.judge_counts(C)
            used = {c[0] for c in pconds}
            nn = C[:, 0]
            score = np.where(ok, 1e6 + nn, np.where(nn >= G.MIN_N, win * 1000, -1))
            for i in np.argsort(-score)[: G.BEAM * 3]:
                if score[i] < 0 or conds[i][0] in used or nn[i] >= pmask.sum() - 5:
                    continue
                key = tuple(sorted(pconds + [conds[i]]))
                if key in seen:
                    continue
                seen.add(key)
                cand.append((score[i], ok[i], pmask & M[i], pconds + [conds[i]], C[i]))
        cand.sort(key=lambda c: -c[0])
        for sc, ok, m, cs, C in cand:
            rec = {
                "conds": cs,
                "n": int(C[0]),
                "win": float(C[1] / C[0]),
                "avgR": float(R[m].mean()),
                "years": [
                    (int(C[2 + 2 * y]), float(C[3 + 2 * y] / max(C[2 + 2 * y], 1)))
                    for y in range(4)
                ],
                "groups": [
                    (int(C[10 + 2 * g]), float(C[11 + 2 * g] / max(C[10 + 2 * g], 1)))
                    for g in range(2)
                ],
                "mask": m,
            }
            if ok:
                passers.append(rec)
            if rec["n"] >= G.MIN_N and (best is None or rec["win"] > best["win"]):
                best = rec
        beam = [(c[2], c[3]) for c in cand[: G.BEAM]]
        if not beam:
            break
    return passers, best


def words(r, names, kinds):
    return [G.words_of(c, names, kinds) for c in r["conds"]]


def verified(r, idx, X, ci, coin, year, grp, R, t0, t1):
    """The rule's trades one at a time per coin (grow.counted): the counts, the kept rows."""
    ids = idx[r["mask"]]
    keep, C = G.counted(ids, coin, t0, t1, R > 0, year, grp)
    ok, _ = G.judge_counts(C[None, :])
    return {
        "n": int(C[0]),
        "win": float(C[1] / max(C[0], 1)),
        "avgR": float(R[keep].mean()) if len(keep) else 0.0,
        "years": [
            (int(C[2 + 2 * y]), float(C[3 + 2 * y] / max(C[2 + 2 * y], 1)))
            for y in range(4)
        ],
        "groups": [
            (int(C[10 + 2 * g]), float(C[11 + 2 * g] / max(C[10 + 2 * g], 1)))
            for g in range(2)
        ],
        "ok": bool(ok[0]),
        "ids": keep,
    }


def account_trades(keep, coins, coin, R, t0, t1):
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


def accounts_of(trades):
    r = ACC.simulate(trades)
    yrs = r["byYear"]
    return {
        "accounts": r["accounts"],
        "passed": r["passed"],
        "failed": r["failed"],
        "trades": r["trades"],
        "won": r["won"],
        "byYear": yrs,
        "passesPerYear": r["passed"]
        / 3.0,  # the learning set holds 157 weeks, three years
        "failsPerYear": r["failed"] / 3.0,
    }


def baseline_of(
    rules, X, ci, coins, coin, side, t0, risk_col, win_col, tf_of, seed_dir
):
    """A4 on the passers: the same trades on random candles of the same coin and window (03_judge/baseline.js)."""
    if not rules:
        return {}
    close, risk, wd = X[:, ci["close"]], X[:, ci[risk_col]], X[:, ci["weekday"]]
    rq = {}
    for k, r in enumerate(rules):
        trades = []
        for i in r["ids"]:
            if not np.isfinite(risk[i]) or risk[i] <= 0:
                continue
            e, s = float(close[i]), float(side[i])
            rk = e * float(risk[i]) / 100
            trades.append(
                {
                    "coin": coins[coin[i]],
                    "time": int(EPOCH + t0[i] * MIN),
                    "side": s,
                    "entry": e,
                    "stop": e - s * rk,
                    "target": e + s * r["tgR"] * rk,
                    "window": int(win_col[i]),
                    "weekday": int(wd[i]) if np.isfinite(wd[i]) else 1,
                    "tf": tf_of(r),
                }
            )
        rq[str(k)] = trades
    fin, fout = (
        os.path.join(seed_dir, "bl-in.json"),
        os.path.join(seed_dir, "bl-out.json"),
    )
    json.dump({"rules": rq}, open(fin, "w", encoding="utf-8"))
    env = dict(os.environ)
    env.setdefault(
        "EDGE_OUT", os.path.join(LOCAL, "nexus-cockpit", "research", "edge", "v2")
    )
    try:
        subprocess.run(
            ["node", os.path.join(HERE, "..", "03_judge", "baseline.js"), fin, fout],
            check=True,
            cwd=COCKPIT,
            env=env,
            capture_output=True,
        )
        return json.load(open(fout, encoding="utf-8"))
    except Exception as e:  # noqa: BLE001
        return {"error": str(e)}


# ---- one segment and outcome


def run_outcome(ctx, seg, valid, R, t0, t1, label, log, big_from=60000):
    X, ci, coins, coin, year, grp, F, names, kinds = (
        ctx["X"],
        ctx["ci"],
        ctx["coins"],
        ctx["coin"],
        ctx["year"],
        ctx["grp"],
        ctx["F"],
        ctx["names"],
        ctx["kinds"],
    )
    idx = np.flatnonzero(valid)
    rec = {"label": label, "candidates": int(idx.size)}
    if idx.size < G.MIN_N:
        rec["skipped"] = "fewer than 120 candidates"
        return rec
    won = R > 0
    rec["rawWin"] = float(won[idx].mean())
    rec["rawAvgR"] = float(R[idx].mean())
    tried0 = G.TRIED[0]
    passers, best = grow_shape(
        F[idx],
        names,
        kinds,
        won[idx],
        year[idx],
        grp[idx],
        R[idx],
        idx.size > big_from,
        log,
    )
    rec["rulesTried"] = G.TRIED[0] - tried0
    rec["passedRaw"] = len(passers)
    # the fold is quadratic in the passers: at 1R thousands of rules pass, the 100 with the most trades are folded and verified
    passers.sort(key=lambda p: (-p["n"], -p["win"]))
    passers = passers[:100]
    for p in passers:
        p["ids"] = set(idx[p["mask"]].tolist())
    folded = G.fold(passers) if passers else []
    kept = []
    for p in folded:
        v = verified(p, idx, X, ci, coin, year, grp, R, t0, t1)
        if not v["ok"]:
            continue
        acc = accounts_of(account_trades(v["ids"], coins, coin, R, t0, t1))
        kept.append(
            {
                "words": words(p, names, kinds),
                "conds": [
                    {"feature": names[c[0]], "op": c[1], "value": c[2]}
                    for c in p["conds"]
                ],
                "n": v["n"],
                "win": v["win"],
                "avgR": v["avgR"],
                "years": v["years"],
                "groups": v["groups"],
                "accounts": acc,
                "ids": v["ids"],
            }
        )
    kept.sort(key=lambda r: (-r["n"], -r["win"]))
    rec["passed"] = len(kept)
    rec["rules"] = kept[:20]
    if best is not None:
        v = verified(best, idx, X, ci, coin, year, grp, R, t0, t1)
        rec["shape"] = {
            "words": words(best, names, kinds),
            "n": v["n"],
            "win": v["win"],
            "avgR": v["avgR"],
            "years": v["years"],
            "groups": v["groups"],
            "accounts": accounts_of(account_trades(v["ids"], coins, coin, R, t0, t1))
            if v["n"]
            else None,
        }
    return rec


def serial(rec):
    out = dict(rec)
    if "rules" in out:
        out["rules"] = [
            dict(r, ids=sorted(int(i) for i in r["ids"])) for r in out["rules"]
        ]
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("base", choices=["L", "T", "R"])
    ap.add_argument("--shuffle", action="store_true")
    ap.add_argument(
        "--kind", type=int, default=None, help="base T: the level kind index"
    )
    ap.add_argument(
        "--pairs", default=None, help="base L: pair indexes, comma separated"
    )
    ap.add_argument("--max-seg", type=int, default=None)
    a = ap.parse_args()
    t_start = time.time()
    os.makedirs(OUT, exist_ok=True)
    tag = f"{a.base}{'-k' + str(a.kind) if a.kind is not None else ''}{'-shuffled' if a.shuffle else ''}"
    out_file = os.path.join(OUT, f"{tag}.json")
    log_lines = []

    def log(s):
        log_lines.append(s)
        print(s, flush=True)

    rng = np.random.default_rng(11)
    if a.base == "L":
        X, ci, coins, hold, win = load_L()
        kinds_names = None
    elif a.base == "R":
        X, ci, coins, hold, win, kinds_names = load_R()
    else:
        X, ci, coins, hold, win, kinds_names = load_T(a.kind)
        G.BEAM = 30  # the level kinds hold ten times the rows of a session pair: a narrower beam, written here
    n = X.shape[0]
    learn = ~hold
    coin = X[:, ci["coin"]].astype(int)
    grp = np.array([0 if coins[c] in G.GROUP_A else 1 for c in coin])
    year = X[:, ci["year"]].astype(int)
    side = X[:, ci["side"]]
    log(
        f"base {a.base}: {n} rows, {int(learn.sum())} in the learning set{' (shuffled outcomes)' if a.shuffle else ''}"
    )
    # the outcomes: (label, R column or derived, t0, t1, valid extra, tgR)
    outcomes = []
    if a.base == "L":
        for conf in (1, 2):
            for kind in (1, 2):
                for st in ("sweep", "zone", "swing"):
                    for tg in ("R15", "R2", "level"):
                        outcomes.append((conf, kind, st, tg))
                outcomes.append((conf, kind, "sweep", "R1"))
                outcomes.append((conf, kind, "sweep", "half"))
        # the shuffle: every outcome column moves with its row inside the window, side and year
        if a.shuffle:
            key = win * 100 + (side.astype(int) + 1) * 10 + year
            ocols = [ci[c] for c in ci if c.startswith("R_") or c.startswith("min_")]
            for k in np.unique(key):
                idx = np.flatnonzero(key == k)
                perm = rng.permutation(idx)
                for oc in ocols:
                    X[idx, oc] = X[perm, oc]
        names, kinds, F = G.build_features(X, ci, "L")
        ctx = {
            "X": X,
            "ci": ci,
            "coins": coins,
            "coin": coin,
            "year": year,
            "grp": grp,
            "F": F,
            "names": names,
            "kinds": kinds,
        }
        pair = X[:, ci["pair"]].astype(int)
        segs = []
        for p in range(len(G.PAIRS)):
            m = (pair == p) & learn
            takes = int(
                np.unique(X[m, ci["confAt"]] - X[m, ci["confMin"]]).size
            )  # one take per window
            if takes >= MIN_TAKES:
                segs.append(p)
        if a.pairs:
            segs = [int(x) for x in a.pairs.split(",")]
        results = []
        m5 = X[:, ci["m5Before"]]
        for p in segs[: a.max_seg] if a.max_seg else segs:
            key = G.PAIRS[p]
            for conf, kind, st, tg in outcomes:
                if (key, kind) in FAMILIES:
                    continue
                for trig in (1,) if conf == 1 else (2, 3):
                    if tg == "half":
                        R = 0.5 * (X[:, ci["R_sweep_R1"]] + X[:, ci["R_sweep_R2"]])
                        t1 = (
                            X[:, ci["confAt"]]
                            - X[:, ci["confMin"]]
                            + np.fmax(
                                X[:, ci["min_sweep_R1"]], X[:, ci["min_sweep_R2"]]
                            )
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
                        & learn
                    )
                    if trig == 3:
                        valid &= m5 == 1
                    if tg == "level":
                        valid &= ~((R > 0) & (R < 1.5))
                    label = {
                        "pair": key,
                        "segment": key.replace("|", " against "),
                        "window": WNAME[WCODE[key.split("|")[0]]],
                        "kind": "reversal" if kind == 1 else "break",
                        "trigger": TRIG_L[trig],
                        "conf": conf,
                        "trig": trig,
                        "stop": st,
                        "target": tg,
                        "exit": f"stop past the {st}, target {TGT_WORDS[tg]}",
                    }
                    log(f"  {key} {label['kind']} {label['trigger']} {label['exit']}")
                    rec = run_outcome(ctx, p, valid, R, t0, t1, label, log)
                    log(
                        f"    -> {rec.get('candidates')} candidates, {rec.get('passed', 0)} pass, shape {rec.get('shape', {}).get('win') if rec.get('shape') else None}, {int(time.time() - t_start)} s"
                    )
                    results.append(serial(rec))
                    json.dump(
                        {
                            "base": "L",
                            "shuffled": a.shuffle,
                            "rulesTried": G.TRIED[0],
                            "results": results,
                            "seconds": int(time.time() - t_start),
                        },
                        open(out_file, "w", encoding="utf-8"),
                    )
    elif a.base == "R":
        # the retracement entry: one segment per order variant and clearness, the fill's window as a feature and a segment
        if a.shuffle:
            # the outcomes shuffled inside each window, side and year among the filled orders (an unfilled order has none)
            key = win * 100 + (side.astype(int) + 1) * 10 + year
            has = (X[:, ci["cancel"]] == 0) & np.isfinite(X[:, ci["R_R15"]])
            ocols = [
                ci[c]
                for c in ci
                if c.startswith("R_") or c.startswith("end_") or c.startswith("min_")
            ]
            for k in np.unique(key[has]):
                idx = np.flatnonzero(has & (key == k))
                perm = rng.permutation(idx)
                for oc in ocols:
                    X[idx, oc] = X[perm, oc]
        names, kinds, F = G.build_features(X, ci, "L")
        ctx = {
            "X": X,
            "ci": ci,
            "coins": coins,
            "coin": coin,
            "year": year,
            "grp": grp,
            "F": F,
            "names": names,
            "kinds": kinds,
        }
        variant = X[:, ci["variant"]].astype(int)
        clear = X[:, ci["clear"]] == 1
        filled = X[:, ci["cancel"]] == 0
        results = []
        CLEAR = {
            "any": np.ones(n, bool),
            "clear": clear,
            "with the FVG": X[:, ci["hasFvg"]] == 1,
            "no wick back": (X[:, ci["wickBack"]] == 0) & (X[:, ci["hasOb"]] == 1),
        }
        for v in range(len(kinds_names)):
            for cname, cmask in CLEAR.items():
                for w in [None] + list(range(1, 8)):
                    base_m = (
                        (variant == v)
                        & cmask
                        & filled
                        & learn
                        & ((win == w) if w is not None else True)
                    )
                    if int(base_m.sum()) < G.MIN_N:
                        continue
                    for tg in ("R1", "R15", "R2", "lvl", "half"):
                        if tg == "half":
                            R = 0.5 * (X[:, ci["R_R1"]] + X[:, ci["R_R2"]])
                            t1 = np.fmax(X[:, ci["end_R1"]], X[:, ci["end_R2"]])
                        else:
                            R = X[:, ci[f"R_{tg}"]]
                            t1 = X[:, ci[f"end_{tg}"]]
                        t0 = X[:, ci["fillTmin"]]
                        valid = base_m & np.isfinite(R)
                        label = {
                            "variant": kinds_names[v],
                            "variantIdx": v,
                            "clear": cname,
                            "window": WNAME[w] if w else "every window",
                            "windowCode": w,
                            "segment": f"{kinds_names[v]}, {cname}, {WNAME[w] if w else 'every window'}",
                            "kind": "retracement",
                            "trigger": "the limit order after the 1H change of character",
                            "stop": "past the leg's origin",
                            "target": tg,
                            "exit": f"stop past the leg's origin, target {TGT_WORDS[tg]}",
                            "orders": int(
                                (
                                    (variant == v)
                                    & cmask
                                    & learn
                                    & ((win == w) if w is not None else True)
                                ).sum()
                            ),
                            "fills": int(base_m.sum()),
                        }
                        log(f"  {label['segment']} {label['exit']}")
                        rec = run_outcome(
                            ctx, (v, cname, w), valid, R, t0, t1, label, log
                        )
                        log(
                            f"    -> {rec.get('candidates')} candidates, {rec.get('passed', 0)} pass, shape {rec.get('shape', {}).get('win') if rec.get('shape') else None}, {int(time.time() - t_start)} s"
                        )
                        results.append(serial(rec))
                json.dump(
                    {
                        "base": "R",
                        "shuffled": a.shuffle,
                        "rulesTried": G.TRIED[0],
                        "results": results,
                        "seconds": int(time.time() - t_start),
                    },
                    open(out_file, "w", encoding="utf-8"),
                )
    else:
        if a.shuffle:
            # the outcomes shuffled inside each window, side and year, among the rows that have a trade on that trigger (a row
            # without a turn or outside the tradable minutes has no outcome to move: mixing them in would thin the control)
            key = win * 100 + (side.astype(int) + 1) * 10 + year
            for g in ("c5", "i5", "c15", "i15", "m1"):
                has = (X[:, ci[f"ok_{g}"]] == 1) & np.isfinite(X[:, ci[f"R_{g}_R15"]])
                ocols = [
                    ci[c]
                    for c in ci
                    if c.startswith(f"R_{g}_") or c.startswith(f"end_{g}_")
                ]
                for k in np.unique(key[has]):
                    idx = np.flatnonzero(has & (key == k))
                    perm = rng.permutation(idx)
                    for oc in ocols:
                        X[idx, oc] = X[perm, oc]
        # 2026-10-25 22:00, found on the first run: base T's m5Before says whether a 15m event came after the 5m event inside the
        # window, which is future to every trigger run here (the 15m event trigger is not run), so it is blanked. The features
        # measured at the 5m close back (the sweep's depth, the risk, the levels in the path, the turn's own flags) are known at
        # the 5m, the 5m event and the 15m close back entries, which come at or after it, and not at the 1m close back, which
        # comes before it: the 1m trigger reads a feature matrix without them.
        X[:, ci["m5Before"]] = np.nan
        names, kinds, F = G.build_features(X, ci, "L")
        F_m1 = F.copy()
        for j, nm in enumerate(names):
            if nm in LATER_T or (
                nm.startswith("second round: ") and nm not in EARLY_F2_T
            ):
                F_m1[:, j] = np.nan
        ctx = {
            "X": X,
            "ci": ci,
            "coins": coins,
            "coin": coin,
            "year": year,
            "grp": grp,
            "F": F,
            "names": names,
            "kinds": kinds,
        }
        ctx_m1 = dict(ctx, F=F_m1)
        lk = X[:, ci["lvKind"]].astype(int)
        kind_col = X[:, ci["kind"]].astype(int)
        m5 = X[:, ci["m5Before"]]
        results = []
        kinds_here = sorted(set(lk.tolist()))
        for k in kinds_here:
            for w in range(1, 8):
                takes = int(((lk == k) & (win == w) & learn & (kind_col == 1)).sum())
                if takes < MIN_TAKES:
                    continue
                for kind in (1, 2):
                    for trig in (
                        "c5",
                        "i5",
                        "c15",
                        "m1",
                    ):  # the 15m close back stands for the 5m confirmed by the 15m, the 15m event is rare on these levels
                        g = "i15" if trig == "i15x" else trig
                        for tg in ("R1", "R15", "R2", "lvl", "half"):
                            if tg == "half":
                                R = 0.5 * (
                                    X[:, ci[f"R_{g}_R1"]] + X[:, ci[f"R_{g}_R2"]]
                                )
                                t1 = np.fmax(
                                    X[:, ci[f"end_{g}_R1"]], X[:, ci[f"end_{g}_R2"]]
                                )
                            else:
                                R = X[:, ci[f"R_{g}_{tg}"]]
                                t1 = X[:, ci[f"end_{g}_{tg}"]]
                            t0 = X[:, ci[f"fill_{g}"]]
                            valid = (
                                np.isfinite(R)
                                & (X[:, ci[f"ok_{g}"]] == 1)
                                & (kind_col == kind)
                                & (lk == k)
                                & (win == w)
                                & learn
                            )
                            if trig == "i15x":
                                valid &= m5 == 1
                            label = {
                                "level": kinds_names[k],
                                "levelIdx": k,
                                "window": WNAME[w],
                                "windowCode": w,
                                "segment": f"{kinds_names[k]} in {WNAME[w]}",
                                "kind": "reversal" if kind == 1 else "break",
                                "trigger": TRIG_T[trig],
                                "trig": trig,
                                "stop": "sweep" if trig != "m1" else "1m extreme",
                                "target": tg,
                                "exit": f"stop past the {'sweep' if trig != 'm1' else '1m extreme'}, target {TGT_WORDS[tg]}",
                                "takes": takes,
                            }
                            log(
                                f"  {label['segment']} {label['kind']} {label['trigger']} {label['exit']}"
                            )
                            rec = run_outcome(
                                ctx_m1 if trig == "m1" else ctx,
                                (k, w),
                                valid,
                                R,
                                t0,
                                t1,
                                label,
                                log,
                                big_from=20000,
                            )
                            log(
                                f"    -> {rec.get('candidates')} candidates, {rec.get('passed', 0)} pass, shape {rec.get('shape', {}).get('win') if rec.get('shape') else None}, {int(time.time() - t_start)} s"
                            )
                            results.append(serial(rec))
                json.dump(
                    {
                        "base": "T",
                        "kind": a.kind,
                        "shuffled": a.shuffle,
                        "rulesTried": G.TRIED[0],
                        "results": results,
                        "seconds": int(time.time() - t_start),
                    },
                    open(out_file, "w", encoding="utf-8"),
                )
    json.dump(
        {
            "base": a.base,
            "kind": a.kind,
            "shuffled": a.shuffle,
            "rulesTried": G.TRIED[0],
            "results": results,
            "seconds": int(time.time() - t_start),
            "done": True,
        },
        open(out_file, "w", encoding="utf-8"),
    )
    open(out_file.replace(".json", ".log"), "w", encoding="utf-8").write(
        "\n".join(log_lines)
    )
    log(
        json.dumps(
            {
                "rulesTried": G.TRIED[0],
                "runs": len(results),
                "passed": sum(r.get("passed", 0) for r in results),
                "seconds": int(time.time() - t_start),
            }
        )
    )


if __name__ == "__main__":
    main()
