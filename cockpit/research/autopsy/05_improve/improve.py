"""D160 (4), the setup's review: a setup's lessons propose what to change, the four years judge it.

The trader (2026-10-19): "how can we make sure the system becomes smart to improve itself ... not include more setups only when
necessary, improve the current, remove the noise, improve the stop loss, take profit, where to enter". One trade's review never
changes a setup. The setup's review counts the causes its reviewed losses were given (the stop, the target, the entry, the
context ...) and tries only the changes those causes point to, each one a single change of the setup's rule:

  stop      the other stop kinds (base L: sweep, zone, swing; base C: A, B)
  target    the other targets (1.5R, 2R, the level)
  entry     the other confirmation (base L: 1 or 2)
  context   one more condition, the best one by the judge (the same conditions the grower uses)
  detector  one condition less (each in turn)

Each change is judged exactly as the program judged the setup (03_judge/grow.py: one trade at a time per coin, at least 120
trades, 60 percent every year and overall, each coin group at 55): a change is offered only when it passes the judge, wins more
often than the setup as it stands and keeps at least 70 percent of its trades. How many changes were tried is said with the
result (each try is a comparison: the more tried, the more one passes by chance). The setup as it stands is evaluated first and
must give its own record back, or nothing is offered.

    python cockpit/research/autopsy/05_improve/improve.py L80 --causes stop,target [--out file.json]
"""

import pathlib
import argparse
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "03_judge"))
import grow  # noqa: E402

SETUPS = os.path.join(
    os.environ.get("NEXUS_SETUPS_DIR") or os.path.join(HERE, "..", "04_setups"),
    "setups.json",
)
KEEP = 0.70  # a change keeps at least this share of the setup's trades (more trades is fine)
_cache = {}


def base_of(b):
    if b not in _cache:
        X, ci, coins = grow.load(b)
        coin = X[:, ci["coin"]].astype(int)
        _cache[b] = {
            "X": X,
            "ci": ci,
            "coin": coin,
            "grp": np.array([0 if coins[c] in grow.GROUP_A else 1 for c in coin]),
            "year": X[:, ci["year"]].astype(int),
            "feats": {},
        }
    return _cache[b]


def feats(B, b, ver):
    key = ver if b == "C" else None
    if key not in B["feats"]:
        B["feats"] = {
            key: grow.build_features(B["X"], B["ci"], b, ver if b == "C" else None)
        }
    return B["feats"][key]


def outcome_of(b, r):
    """The outcome column, the rows a rule may take (its base and segment) and its fill and exit times."""
    B = base_of(b)
    X, ci = B["X"], B["ci"]
    if b == "C":
        col = f"R_{r['stop']}{'15' if r['target'] == 1.5 else '2'}"
        R = X[:, ci[col]]
        valid = ~np.isnan(R)
        if r.get("window") is not None:
            valid &= X[:, ci["window"]] == r["window"]
        t0 = X[:, ci["tmin"]] + 5
        t1 = (
            t0
            + X[:, ci["hours" + r["stop"] + ("15" if r["target"] == 1.5 else "2")]] * 60
        )
    else:
        tg = {1.5: "R15", 2.0: "R2", 0: "level"}[r["target"]]
        pre = "mid_" if r.get("entry") == "mid" else ""  # D173 (19.7a): the limit entry
        R = X[:, ci[f"R_{pre}{r['stopKind']}_{tg}"]]
        valid = (
            ~np.isnan(R)
            & (X[:, ci["conf"]] == r["conf"])
            & (X[:, ci["kind"]] == r["kind"])
        )
        if r["target"] == 0:
            valid &= ~((R > 0) & (R < 1.5))
        if r.get("pair") is not None:
            valid &= X[:, ci["pair"]] == r["pair"]
        t0 = X[:, ci["confAt"]]
        t1 = t0 - X[:, ci["confMin"]] + X[:, ci[f"min_{pre}{r['stopKind']}_{tg}"]]
    return R, valid, t0, t1


def cond_mask(F, names, c):
    j = names.index(c["feature"])
    x = F[:, j]
    op, v = c["op"], c["value"]
    if op == "<=":
        return x <= v
    if op == ">":
        return x > v
    if op == "==":
        return x == v
    if op == "absent":
        return np.isnan(x)
    if op == "present":
        return ~np.isnan(x)
    raise ValueError(op)


def judge(b, r):
    """The rule as the program judged it: {n, win, avgR, years, groups, ok, ids}."""
    B = base_of(b)
    R, valid, t0, t1 = outcome_of(b, r)
    names, _kinds, F = feats(B, b, r.get("stop"))
    m = valid.copy()
    for c in r["conds"]:
        m &= cond_mask(F, names, c)
    ids = np.flatnonzero(m)
    won = R > 0
    keep, C = grow.counted(
        set(ids.tolist()), B["coin"], t0, t1, won, B["year"], B["grp"]
    )
    ok, _ = grow.judge_counts(C[None, :])
    n = int(C[0])
    return {
        "n": n,
        "win": float(C[1] / max(n, 1)),
        "avgR": float(R[keep].mean()) if len(keep) else 0.0,
        "years": [
            [int(C[2 + 2 * y]), float(C[3 + 2 * y] / max(C[2 + 2 * y], 1))]
            for y in range(4)
        ],
        "groups": [
            [int(C[10 + 2 * g]), float(C[11 + 2 * g] / max(C[10 + 2 * g], 1))]
            for g in range(2)
        ],
        "ok": bool(ok[0]),
        "ids": set(keep.tolist()),
    }


def variants(b, rule, causes):
    """[(what changed in words, the changed rule)] for the causes given."""
    out = []
    if "stop" in causes:
        for k in ("A", "B") if b == "C" else ("sweep", "zone", "swing"):
            if k != rule.get("stop" if b == "C" else "stopKind"):
                out.append(
                    (
                        f"the stop {k}",
                        dict(rule, **({"stop": k} if b == "C" else {"stopKind": k})),
                    )
                )
    if "target" in causes:
        for t in (1.5, 2.0) if b == "C" else (1.5, 2.0, 0):
            if t != rule["target"]:
                out.append(
                    (
                        f"the target {'the level' if t == 0 else f'{t}R'}",
                        dict(rule, target=t),
                    )
                )
    if "entry" in causes and b == "L":
        out.append(
            (f"the confirmation {3 - rule['conf']}", dict(rule, conf=3 - rule["conf"]))
        )
    # D160: the trading rules' first line, named by the lessons of cause context (the Daily, 4H and 1H swing all against the
    # trade): the three swings with the trade, written before the run, one change, no search
    if "align" in causes:
        have = {c["feature"] for c in rule["conds"]}
        add = [
            {"feature": f, "op": "==", "value": 1.0}
            for f in ("Daily swing", "4H swing", "1H swing")
            if f not in have
        ]
        if add:
            out.append(
                (
                    "with the Daily, 4H and 1H swing all with the trade",
                    dict(
                        rule,
                        conds=rule["conds"] + add,
                        words=(rule.get("words") or [])
                        + ["Daily, 4H and 1H swing with the trade"],
                    ),
                )
            )
    if "detector" in causes or "invalid" in causes:
        for i, c in enumerate(rule["conds"]):
            out.append(
                (
                    f"without: {rule['words'][i] if i < len(rule.get('words') or []) else c['feature']}",
                    dict(rule, conds=rule["conds"][:i] + rule["conds"][i + 1 :]),
                )
            )
    return out


def best_condition(b, rule, base_res):
    """context: the one condition more that the judge likes best (passes, wins most, keeps 70 percent of the trades)."""
    B = base_of(b)
    R, valid, t0, t1 = outcome_of(b, rule)
    names, kinds, F = feats(B, b, rule.get("stop"))
    m = valid.copy()
    for c in rule["conds"]:
        m &= cond_mask(F, names, c)
    idx = np.flatnonzero(m)
    if len(idx) < grow.MIN_N:
        return None, 0
    conds, M = grow.conditions(F[idx], names, kinds, False)
    have = {c["feature"] for c in rule["conds"]}
    best, tried = None, 0
    for (j, op, v), mk in zip(conds, M):
        if names[j] in have:
            continue
        tried += 1
        if mk.sum() < KEEP * base_res["n"]:
            continue
        c = {"feature": names[j], "op": op, "value": v}
        res = judge(b, dict(rule, conds=rule["conds"] + [c]))
        if (
            res["ok"]
            and res["n"] >= KEEP * base_res["n"]
            and (best is None or res["win"] > best[1]["win"])
        ):
            best = (c, res, grow.words_of((j, op, v), names, kinds))
    return best, tried


def review(key, causes):
    setups = json.loads(pathlib.Path(SETUPS).read_text(encoding="utf-8"))["setups"]
    s = next(x for x in setups if x["key"] == key)
    b, rule = s["base"], dict(s["rule"])
    if b == "C" and "window" not in rule and s.get("segmentCode") is not None:
        rule["window"] = s["segmentCode"]
    now = judge(b, rule)
    same = now["n"] == s["n"] and abs(now["win"] - s["win"]) < 1e-6
    out = {
        "key": key,
        "name": s["name"],
        "causes": sorted(causes),
        "asItStands": {k: v for k, v in now.items() if k != "ids"},
        "record": {"n": s["n"], "win": s["win"]},
        "reproduced": same,
        "tried": 0,
        "changes": [],
    }
    # D160: on a base rebuilt under another exit rule (autopsy-v3) the first record cannot come back; the setup as it stands
    # there is the comparison
    rebuilt = os.path.basename(os.path.normpath(grow.DATA)) != "autopsy"
    out["base"] = os.path.basename(os.path.normpath(grow.DATA))
    if not same and not rebuilt:
        out["say"] = (
            "The setup's own record did not come back from the base data: nothing is offered."
        )
        return out
    for words, r in variants(b, rule, causes):
        out["tried"] += 1
        res = judge(b, r)
        keep = len(res["ids"] & now["ids"]) / max(1, len(now["ids"]))
        out["changes"].append(
            dict(
                {k: v for k, v in res.items() if k != "ids"},
                change=words,
                rule=r,
                keeps=round(keep, 3),
                better=bool(
                    res["ok"]
                    and res["win"] > now["win"]
                    and (
                        res["n"] >= KEEP * now["n"]
                        or words.startswith("with the Daily, 4H and 1H")
                    )
                ),
            )
        )
    if "context" in causes:
        best, tried = best_condition(b, rule, now)
        out["tried"] += tried
        if best:
            c, res, words = best
            keep = len(res["ids"] & now["ids"]) / max(1, len(now["ids"]))
            out["changes"].append(
                dict(
                    {k: v for k, v in res.items() if k != "ids"},
                    change=f"with: {words}",
                    rule=dict(
                        rule,
                        conds=rule["conds"] + [c],
                        words=(rule.get("words") or []) + [words],
                    ),
                    keeps=round(keep, 3),
                    better=bool(res["win"] > now["win"]),
                )
            )
    good = sorted(
        (c for c in out["changes"] if c["better"]), key=lambda c: (-c["win"], -c["n"])
    )
    out["offer"] = good[0] if good else None
    out["say"] = (
        f"{good[0]['change']}: {good[0]['n']} trades, {100 * good[0]['win']:.0f}% won, every year at 60% or more, against {now['n']} trades and {100 * now['win']:.0f}% as it stands. {out['tried']} changes were tried."
        if good
        else f"No change the lessons point to does better on the four years ({out['tried']} tried). The setup stays as it is."
    )
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("key")
    ap.add_argument("--causes", default="stop,target,entry,context,detector")
    ap.add_argument("--out", default=None)
    a = ap.parse_args()
    got = review(a.key, {c.strip() for c in a.causes.split(",") if c.strip()})
    text = json.dumps(got, indent=1, default=float)
    if a.out:
        pathlib.Path(a.out).write_text(text, encoding="utf-8")
    else:
        print(text)


if __name__ == "__main__":
    main()
