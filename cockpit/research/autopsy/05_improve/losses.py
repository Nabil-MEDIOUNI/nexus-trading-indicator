"""D169 5, the self-improvement (the trader, 2026-10-20: "it involves reviewing the trade that lost and understand why they
lost, and to make sure how to improve them ... the same setup is improved with more conditions, or we will invent a new setup,
or there are conditions that makes the setup not to detect such losing trades ... the secret sauce is right here").

For every setup the detector runs that has forward losses inside the research data:

  1. The autopsy. Each forward trade is found in the four years' rows (its coin, its side, its minute), with the facts the
     research measured at its entry (structure, RSI, EMA, the levels, FVG, order blocks, volume ...). For each loss, the facts
     where it stands apart from the setup's own backtest winners (outside the middle 90 percent of theirs) are said in words.
  2. The proposals, judged on the four years exactly as the program judged the setup (03_judge/grow.py: one trade at a time
     per coin, 120 trades at least, 60 percent overall and every year, each coin group at 55):
       condition   one more condition that keeps the setup away from the losses' situation (the program's own condition
                   cuts, improve.best_condition's set)
       exits       another stop, another target, another confirmation (improve.variants)
       other way   the same take traded the other way (a reversal for a break that keeps failing, a break for a reversal):
                   the setup's other kind with its conditions, then its best condition more
  3. The forward rule (D168) on each: every forward winner of the setup still taken and still won, every forward loss gone or
     won. A proposal can be used only when it passes the judge, wins more often than the setup as it stands (a new setup of
     the other way: passes the judge on its own), and keeps the forward rule. The number of proposals tried is said with them:
     the more tried, the more one passes by chance.

The losses suggest, the four years prove, the forward winners protect. No Claude. Nothing changes here: Use it (the Improve
page, make_version.py apply-rule) makes a proposal a new version.

    python cockpit/research/autopsy/05_improve/losses.py [--url http://127.0.0.1:8000] [--out file.json] [--key L80]
"""

import pathlib
import argparse
import json
import os
import sys
import time
import urllib.request

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import make_version  # noqa: E402  (sets AUTOPSY_DATA)
import improve  # noqa: E402

sys.path.insert(0, os.path.join(HERE, "..", "..", "..", "server"))
import edge_stats  # noqa: E402  (D179: the early warning, the gate of a review)

grow = improve.grow
SWAP_JUDGED = 20  # the swaps per setup that go to the full judge
EPOCH = 1483228800000  # Date.UTC(2017, 0, 1), engine/features.js
M = 60000


def forward_by_setup(url):
    """The closed forward trades of the setups that run, by their setup key (the detector's rows, visible ones only)."""
    out = {}
    for f in json.load(
        urllib.request.urlopen(url + "/api/lab/findings?live=1", timeout=120)
    )["findings"]:
        parts, r = str(f.get("id") or "").split("|"), f.get("result") or {}
        if (
            len(parts) > 4
            and parts[2] == "autopsy"
            and r.get("exit")
            and isinstance(r.get("R"), (int, float))
        ):
            out.setdefault(parts[3], []).append(
                {
                    "id": f["id"],
                    "coin": f["coin"],
                    "side": f["side"],
                    "orderAt": f["orderAt"],
                    "R": r["R"],
                    "exit": r["exit"],
                }
            )
    return out


def row_times(b):
    """Each row's order time (ms), coin index and side: base L orders at its confirmation's close, base C at the event
    candle's close (found_l.js, found_c.js)."""
    B = improve.base_of(b)
    X, ci = B["X"], B["ci"]
    t = X[:, ci["confAt"]] if b == "L" else X[:, ci["tmin"]] + 5
    return (
        (EPOCH + t.astype(np.float64) * M).astype(np.int64),
        B["coin"],
        X[:, ci["side"]].astype(int),
    )


def locate(b, rule, trades, coins):
    """The row of each forward trade among the rows the setup's rule may take (its kind, confirmation, pair or window), by
    coin, side and minute; None when the research data does not hold it."""
    _R, valid, _t0, _t1 = improve.outcome_of(b, rule)
    at, coin, side = row_times(b)
    ok = np.flatnonzero(valid)
    key = {}
    for i in ok:
        key.setdefault((int(coin[i]), int(side[i]), int(at[i])), int(i))
    cidx = {c: k for k, c in enumerate(coins)}
    return [
        key.get((cidx.get(t["coin"], -1), int(t["side"]), int(t["orderAt"])))
        for t in trades
    ]


def autopsy(b, rule, rows, trades):
    """For each forward loss, the facts at its entry where it stands apart from the setup's backtest winners."""
    B = improve.base_of(b)
    R, valid, _t0, _t1 = improve.outcome_of(b, rule)
    names, kinds, F = improve.feats(B, b, rule.get("stop"))
    m = valid.copy()
    for c in rule["conds"]:
        m &= improve.cond_mask(F, names, c)
    win = np.flatnonzero(m & (R > 0))
    out = []
    if len(win) < 20:
        return out
    lo, hi = np.nanpercentile(F[win], 5, axis=0), np.nanpercentile(F[win], 95, axis=0)
    for t, i in zip(trades, rows):
        if i is None or t["R"] > 0:
            continue
        facts = []
        for j, name in enumerate(names):
            v = F[i, j]
            if np.isnan(v) or np.isnan(lo[j]) or lo[j] == hi[j]:
                continue
            if v < lo[j] or v > hi[j]:
                facts.append(
                    {
                        "feature": name,
                        "value": round(float(v), 4),
                        "winners": [round(float(lo[j]), 4), round(float(hi[j]), 4)],
                        "say": f"{name} {float(v):g}, the setup's winners {float(lo[j]):g} to {float(hi[j]):g}",
                    }
                )
        out.append(
            {
                "id": t["id"],
                "coin": t["coin"],
                "orderAt": t["orderAt"],
                "facts": facts[:6],
            }
        )
    return out


def forward_rule_rows(b, rule, rows, trades):
    """D168 on the rows: each forward trade the setup's backtest holds, under the proposal: still taken and won (a winner),
    gone or won (a loss)."""
    B = improve.base_of(b)
    R, valid, _t0, _t1 = improve.outcome_of(b, rule)
    names, _kinds, F = improve.feats(B, b, rule.get("stop"))
    m = valid.copy()
    for c in rule["conds"]:
        m &= improve.cond_mask(F, names, c)
    res = {
        "judged": 0,
        "outside": 0,
        "winnersKept": 0,
        "winnersLost": [],
        "losersGone": 0,
        "losersWon": 0,
        "losersStill": [],
    }
    for t, i in zip(trades, rows):
        if i is None:
            res["outside"] += 1
            continue
        res["judged"] += 1
        taken, r = bool(m[i]), float(R[i]) if not np.isnan(R[i]) else None
        if t["R"] > 0:
            if taken and r is not None and r > 0:
                res["winnersKept"] += 1
            else:
                res["winnersLost"].append(t["id"])
        elif not taken:
            res["losersGone"] += 1
        elif r is not None and r > 0:
            res["losersWon"] += 1
        else:
            res["losersStill"].append(t["id"])
    res["ok"] = not res["winnersLost"] and not res["losersStill"] and res["judged"] > 0
    return res


def judge(b, rule):
    """improve.judge, and a rule that takes no row at all said as no trade (grow.counted cannot index an empty set)."""
    B = improve.base_of(b)
    _R, valid, _t0, _t1 = improve.outcome_of(b, rule)
    names, _kinds, F = improve.feats(B, b, rule.get("stop"))
    m = valid.copy()
    for c in rule["conds"]:
        m &= improve.cond_mask(F, names, c)
    if not m.any():
        return {
            "n": 0,
            "win": 0.0,
            "avgR": 0.0,
            "years": [[0, 0.0]] * 4,
            "groups": [[0, 0.0]] * 2,
            "ok": False,
            "ids": set(),
        }
    return improve.judge(b, rule)


def summary(res):
    return {k: v for k, v in res.items() if k != "ids"}


def proposals_for(s, trades, coins):
    b, rule = s["base"], dict(s["rule"])
    if b == "C" and "window" not in rule and s.get("segmentCode") is not None:
        rule["window"] = s["segmentCode"]
    now = judge(b, rule)
    rows = locate(b, rule, trades, coins)
    out = {
        "key": s["key"],
        "name": s["name"],
        "family": s.get("family") or s["name"].split(", ")[0],
        "base": b,
        "asItStands": summary(now),
        "forward": {
            "trades": len(trades),
            "losses": sum(1 for t in trades if t["R"] <= 0),
            "inData": sum(1 for i in rows if i is not None),
        },
        "autopsy": autopsy(b, rule, rows, trades),
        "proposals": [],
        "tried": 0,
    }
    if not out["forward"]["inData"]:
        out["note"] = (
            "Its forward trades are newer than the research data: run the backtest first."
        )
        return out
    cands = [
        ("exits", w, r)
        for w, r in improve.variants(b, rule, {"stop", "target", "entry"})
    ]
    # condition: the program's own cuts, those that keep every forward winner's row and drop at least one forward loss's
    B = improve.base_of(b)
    R, valid, _t0, _t1 = improve.outcome_of(b, rule)
    names, kinds, F = improve.feats(B, b, rule.get("stop"))
    m = valid.copy()
    for c in rule["conds"]:
        m &= improve.cond_mask(F, names, c)
    idx = np.flatnonzero(m)
    win_rows = [i for t, i in zip(trades, rows) if i is not None and t["R"] > 0]
    loss_rows = [i for t, i in zip(trades, rows) if i is not None and t["R"] <= 0]
    have = {c["feature"] for c in rule["conds"]}
    if len(idx) >= grow.MIN_N and loss_rows:
        conds, Mk = grow.conditions(F[idx], names, kinds, False)
        for (j, op, v), _mk in zip(conds, Mk):
            if names[j] in have:
                continue
            c = {"feature": names[j], "op": op, "value": v}
            keep = improve.cond_mask(F, names, c)
            if all(keep[i] for i in win_rows) and any(not keep[i] for i in loss_rows):
                cands.append(
                    (
                        "condition",
                        "with: " + grow.words_of((j, op, v), names, kinds),
                        dict(
                            rule,
                            conds=rule["conds"] + [c],
                            words=(rule.get("words") or [])
                            + [grow.words_of((j, op, v), names, kinds)],
                        ),
                    )
                )
    # D169: a condition swapped for a better one. A setup near the criteria's 120 trades has no room for a condition more,
    # so one of its conditions gives way to another of the program's cuts, read on the rows the setup takes without it; only
    # a swap that keeps every forward winner's row, drops a forward loss's and keeps 120 trades is judged
    words_of, swaps = rule.get("words") or [], []
    for k, ck in enumerate(rule["conds"]):
        rest = rule["conds"][:k] + rule["conds"][k + 1 :]
        mi = valid.copy()
        for c in rest:
            mi &= improve.cond_mask(F, names, c)
        idx_i = np.flatnonzero(mi)
        if len(idx_i) < grow.MIN_N or not loss_rows:
            continue
        have_i = {c["feature"] for c in rest} | {ck["feature"]}
        conds_i, _Mi = grow.conditions(F[idx_i], names, kinds, False)
        for j, op, v in conds_i:
            if names[j] in have_i:
                continue
            c = {"feature": names[j], "op": op, "value": v}
            m2 = mi & improve.cond_mask(F, names, c)
            if (
                m2.sum() < grow.MIN_N
                or not all(m2[i] for i in win_rows)
                or all(m2[i] for i in loss_rows)
            ):
                continue
            w = grow.words_of((j, op, v), names, kinds)
            gone = words_of[k] if k < len(words_of) else ck["feature"]
            rr = R[m2]
            swaps.append(
                (
                    float((rr > 0).mean()),
                    int(m2.sum()),
                    (
                        "swap",
                        f"instead of: {gone}, with: {w}",
                        dict(
                            rule,
                            conds=rest + [c],
                            words=words_of[:k] + words_of[k + 1 :] + [w],
                        ),
                    ),
                )
            )
    # the full judge (one trade at a time per coin, every year) is the slow part: the 20 swaps with the best plain win rate on
    # their rows go to it; every swap scored is counted as tried
    swaps.sort(key=lambda x: (-x[0], -x[1]))
    out["tried"] += max(0, len(swaps) - SWAP_JUDGED)
    cands += [x[2] for x in swaps[:SWAP_JUDGED]]
    for kind, words, r in cands:
        out["tried"] += 1
        res = judge(b, r)
        fr = forward_rule_rows(b, r, rows, trades)
        better = bool(
            res["ok"]
            and res["win"] > now["win"]
            and res["n"] >= improve.KEEP * now["n"]
        )
        out["proposals"].append(
            {
                "kind": kind,
                "change": words,
                "rule": r,
                **summary(res),
                "better": better,
                "forwardRule": fr,
                "usable": bool(better and fr["ok"]),
            }
        )
    # the other way: the setup's other kind on the same take, as a new setup of its own (base L only: base C reads one event)
    if b == "L":
        other = dict(
            rule,
            kind=3 - rule["kind"],
            conds=list(rule["conds"]),
            words=list(rule.get("words") or []),
        )
        res0 = judge(b, other)
        best, tried = (
            improve.best_condition(b, other, res0)
            if res0["n"] >= grow.MIN_N
            else (None, 0)
        )
        out["tried"] += 1 + tried
        for r, res in [(other, res0)] + (
            [
                (
                    dict(
                        other,
                        conds=other["conds"] + [best[0]],
                        words=other["words"] + [best[2]],
                    ),
                    best[1],
                )
            ]
            if best
            else []
        ):
            if res["ok"]:
                out["proposals"].append(
                    {
                        "kind": "other way",
                        "change": f"a new setup: the same take traded the other way ({'a break' if r['kind'] == 2 else 'a reversal'}){', with: ' + r['words'][-1] if r is not other and r['words'] else ''}",
                        "rule": r,
                        **summary(res),
                        "better": True,
                        "forwardRule": None,
                        "usable": True,
                        "newSetup": True,
                    }
                )
    out["proposals"].sort(key=lambda p: (not p["usable"], -p["win"], -p["n"]))
    out["proposals"] = out["proposals"][:12]
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:8000")
    ap.add_argument("--out")
    ap.add_argument("--key")
    a = ap.parse_args()
    t0 = time.time()
    setups = json.loads(pathlib.Path(improve.SETUPS).read_text(encoding="utf-8"))[
        "setups"
    ]
    fw = forward_by_setup(a.url)
    coins = {}
    res, held = [], []
    for s in setups:
        trades = fw.get(s["key"]) or []
        if (a.key and s["key"] != a.key) or not any(t["R"] <= 0 for t in trades):
            continue
        # D179 (00_rules.md, Improving setups safely 1): a setup is reviewed only when its last 30 forward trades sit clearly
        # under its backtest; one bad week is not a reason. The others are said, not touched.
        fd = edge_stats.fading(
            [t["R"] for t in sorted(trades, key=lambda t: t["orderAt"])], s.get("win")
        )
        if not (fd and fd["fading"]):
            held.append(
                {
                    "key": s["key"],
                    "name": s.get("name"),
                    "forward": len(trades),
                    "why": "fewer than 30 forward trades"
                    if fd is None
                    else f"its last 30 forward trades won {round(100 * fd['win'])} percent, not clearly under its backtest's {round(100 * fd['backtest'])}",
                }
            )
            continue
        b = s["base"]
        if b not in coins:
            meta = sorted(
                p
                for p in os.listdir(make_version.DATA)
                if p.startswith(f"base{b}-") and p.endswith(".json")
            )[0]
            coins[b] = json.load(
                open(os.path.join(make_version.DATA, meta), encoding="utf-8")
            )["coins"]
        res.append(proposals_for(s, trades, coins[b]))
    out = {
        "at": int(time.time() * 1000),
        "seconds": round(time.time() - t0),
        "setups": res,
        "held": held,  # D179: setups with forward losses that the safe improvement rule leaves as they are
        "usable": sum(1 for r in res for p in r["proposals"] if p["usable"]),
        "tried": sum(r["tried"] for r in res),
    }
    txt = json.dumps(out, default=float)
    if a.out:
        pathlib.Path(a.out).write_text(txt, encoding="utf-8")
    print(
        json.dumps(
            {k: out[k] for k in ("seconds", "usable", "tried")} | {"setups": len(res)}
        )
    )


if __name__ == "__main__":
    main()
