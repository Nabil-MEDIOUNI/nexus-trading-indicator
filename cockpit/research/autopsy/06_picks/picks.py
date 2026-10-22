"""D177, the picks (00_rules.md "The picks", written before this ran): which of the system's trades the trader is told to take.
The system's trades as traded (04_setups/found-system.json), each joined to its base row (the swing of the Daily, 4H and 1H at
its confirmation), played under the trader's limits in time order, the five variants judged on the first three years and the
chosen one confirmed on the last year.

    python cockpit/research/autopsy/06_picks/picks.py [--out picks.json]
"""

import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
AUT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(AUT, "05_improve"))
import system_gate as G  # noqa: E402

DATA = os.environ.get("AUTOPSY_DATA") or os.path.join(
    os.environ.get("LOCALAPPDATA", os.path.expanduser("~")),
    "nexus-cockpit",
    "research",
    "autopsy-v3",
)
EPOCH = 1483228800000  # the base's minutes count from 2017-01-01 UTC
MIN, DAY = 60000, 86400000
PROP_DAY = 30 * MIN  # the prop account's day starts at 00:30 UTC
SIDE_MAX, DAY_MAX, DAY_STOP = 3, 5, 1.0


def wilson_lb(p, n, z=1.2816):  # 90 percent, one sided
    if n <= 0:
        return 0.0
    d = 1 + z * z / n
    c = p + z * z / (2 * n)
    m = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return (c - m) / d


def swings(coins):
    """(coin, pair, kind, conf, side, confirmation minute) -> (sw_1d, sw_4h, sw_1h), one coin at a time."""
    out = {}
    for coin in coins:
        m = json.load(open(os.path.join(DATA, f"baseL-{coin}.json"), encoding="utf-8"))
        cols = m.get("columns") or m.get("cols")
        ci = {c: i for i, c in enumerate(cols)}
        X = np.memmap(
            os.path.join(DATA, f"baseL-{coin}.f32"), dtype=np.float32, mode="r"
        ).reshape(-1, len(cols))
        keep = ["pair", "kind", "conf", "side", "confAt", "sw_1d", "sw_4h", "sw_1h"]
        Y = np.asarray(X[:, [ci[c] for c in keep]])
        Y = Y[~np.isnan(Y[:, 4])]  # a row without a confirmation has no trade
        Y[:, 5:] = np.nan_to_num(Y[:, 5:])  # a swing not known yet is no direction
        for r in Y:
            out[
                (coin, int(r[0]), int(r[1]), int(r[2]), int(r[3]), int(round(r[4])))
            ] = (int(r[5]), int(r[6]), int(r[7]))
        del X, Y
    return out


def play(trades):
    """The trader's limits in time order: the day ends at its first loss (known from its exit), 3 open on a side, 5 a day."""
    taken, by_day = [], {}
    for t in sorted(trades, key=lambda x: x["orderAt"]):
        o = t["orderAt"]
        day = (o - PROP_DAY) // DAY
        today = by_day.setdefault(day, [])
        lost = sum(1 for x in today if x["R"] < 0 and x["exitAt"] <= o)
        if lost >= DAY_STOP or len(today) >= DAY_MAX:
            continue
        open_side = sum(
            1
            for x in taken
            if x["side"] == t["side"] and x["orderAt"] <= o < x["exitAt"]
        )
        busy = any(
            x["coin"] == t["coin"] and x["orderAt"] <= o < x["exitAt"] for x in taken
        )
        if open_side >= SIDE_MAX or busy:
            continue
        taken.append(t)
        today.append(t)
    return taken


def evaluation(seq):
    """+10R before -6R at 1R a trade, started on every day that has a trade: the share that passes."""
    seq = sorted(seq, key=lambda x: x["orderAt"])
    starts = sorted({(x["orderAt"] - PROP_DAY) // DAY for x in seq})
    ok = bad = 0
    j = 0
    for d in starts:
        while j < len(seq) and (seq[j]["orderAt"] - PROP_DAY) // DAY < d:
            j += 1
        eq = 0.0
        for x in seq[j:]:
            eq += x["R"]
            if eq >= 10:
                ok += 1
                break
            if eq <= -6:
                bad += 1
                break
    return ok / (ok + bad) if ok + bad else 0.0, ok + bad


def summary(xs, lo, hi):
    ys = [x for x in xs if lo <= x["orderAt"] < hi]
    n = len(ys)
    weeks = (hi - lo) / (7 * DAY)
    p, starts = evaluation(ys)
    return {
        "n": n,
        "win": round(sum(1 for x in ys if x["R"] > 0) / n, 4) if n else 0.0,
        "R": round(sum(x["R"] for x in ys), 1),
        "perWeek": round(n / weeks, 2),
        "RperWeek": round(sum(x["R"] for x in ys) / weeks, 2),
        "pass": round(p, 4),
        "starts": starts,
    }


def main():
    out_path = (
        sys.argv[sys.argv.index("--out") + 1]
        if "--out" in sys.argv
        else os.path.join(HERE, "picks.json")
    )
    S = {
        s["key"].lower(): s
        for s in json.load(
            open(os.path.join(AUT, "04_setups", "setups.json"), encoding="utf-8")
        )["setups"]
    }
    system = json.load(
        open(os.path.join(AUT, "04_setups", "found-system.json"), encoding="utf-8")
    )
    every = json.load(
        open(os.path.join(AUT, "04_setups", "found.json"), encoding="utf-8")
    )
    sides = {}
    for f in every:
        sides.setdefault((f["coin"], f.get("touchAt") or f["orderAt"]), set()).add(
            f["side"]
        )
    sw = swings(sorted({f["coin"] for f in system}))
    trades, missed = [], 0
    for f in system:
        k = G.trade_key(f["id"])
        s = S.get(k)
        r = f.get("result") or {}
        if not s or r.get("R") is None:
            continue
        rule = s["rule"]
        h = None
        if (
            s.get("base") == "L"
        ):  # base C has no pair: its direction is not joined, it never counts as with the trend
            key = (
                f["coin"],
                int(rule.get("pair") or 0),
                int(rule["kind"]),
                int(rule["conf"]),
                int(f["side"]),
                int(round((f["orderAt"] - EPOCH) / MIN)),
            )
            h = sw.get(key)
            if h is None:
                missed += 1
        side = f["side"]
        trades.append(
            {
                "id": f["id"],
                "coin": f["coin"],
                "side": side,
                "orderAt": f["orderAt"],
                "exitAt": r.get("at") or f["orderAt"],
                "R": r["R"],
                "htf": h is not None and all(v == side for v in h),
                "record": s["n"] >= 150 and wilson_lb(s["win"], s["n"]) >= 0.57,
                "opposite": len(
                    sides.get((f["coin"], f.get("touchAt") or f["orderAt"]), set())
                )
                > 1,
            }
        )
    end = max(t["orderAt"] for t in trades)
    y4, y3 = end - 4 * 365 * DAY, end - 365 * DAY
    variants = {
        "V0": lambda t: True,
        "V1": lambda t: t["htf"],
        "V2": lambda t: t["record"],
        "V3": lambda t: t["htf"] and t["record"],
        "V4": lambda t: t["htf"] and not t["opposite"],
    }
    res = {}
    for name, keep in variants.items():
        taken = play([t for t in trades if keep(t)])
        res[name] = {
            "first3": summary(taken, y4, y3),
            "last": summary(taken, y3, end + 1),
            "all": summary(taken, y4, end + 1),
        }
    ok = [v for v in ("V1", "V2", "V3", "V4") if res[v]["first3"]["perWeek"] >= 3]
    chosen = (
        max(ok, key=lambda v: (res[v]["first3"]["pass"], res[v]["first3"]["win"]))
        if ok
        else None
    )
    confirmed = bool(
        chosen
        and res[chosen]["last"]["win"] >= res["V0"]["last"]["win"] + 0.03
        and res[chosen]["last"]["pass"] >= res["V0"]["last"]["pass"]
    )
    report = {
        "trades": len(trades),
        "joinMissed": missed,
        "variants": res,
        "chosen": chosen,
        "confirmed": confirmed,
    }
    json.dump(report, open(out_path, "w", encoding="utf-8"), indent=1)
    print(
        json.dumps(
            {
                "trades": len(trades),
                "joinMissed": missed,
                "chosen": chosen,
                "confirmed": confirmed,
            }
        )
    )
    for name, r in res.items():
        a, b = r["first3"], r["last"]
        print(
            f"{name}: first three years {a['n']} taken, {100 * a['win']:.1f}%, {a['perWeek']}/week, {a['RperWeek']}R/week, pass {100 * a['pass']:.1f}% | last year {b['n']}, {100 * b['win']:.1f}%, {b['perWeek']}/week, {b['RperWeek']}R/week, pass {100 * b['pass']:.1f}%"
        )


if __name__ == "__main__":
    main()
