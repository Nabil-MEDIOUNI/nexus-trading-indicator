"""The loop's read (IDEA_02_PROMPT.md section 5 C): every variant's card (trades, days, win, R a trade, by year and group,
against its random), why its losers lost (never ran 0.5R, stopped then reached the target, ran 1R or more and came back), and
every piece of the big picture read on its trades (R a trade in each state against the variant's, the p from whole days, by
year), so each lesson rests on numbers.

    python cockpit/research/ideas/idea-02/learn.py discovery [--prefix r2]
"""

import argparse
import json
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "lib"))
import candles as CD  # noqa: E402

with open(os.path.join(HERE, "thresholds.json"), encoding="utf-8") as _f:
    GROUP_A = set(json.load(_f)["groupA"])
MIN_STATE = 80
N_RESAMPLE = 2000


def r_of(t):
    return t["R"] if t["result"] == "win" else -1.0


def rnd_of(t):
    return (
        None
        if t.get("random") not in ("win", "loss")
        else (t["R"] if t["random"] == "win" else -1.0)
    )


def mean(v):
    return sum(v) / len(v) if v else None


def band(x, edges, names):
    if x is None:
        return None
    for e, n in zip(edges, names):
        if x < e:
            return n
    return names[-1]


def states(pic):
    out = {}
    for k, v in pic.items():
        if v is None:
            continue
        if isinstance(v, str):
            out[k] = v
        elif k.endswith(".position"):
            out[k] = band(
                v,
                [0, 0.33, 0.67, 1],
                [
                    "under the range",
                    "low third",
                    "middle third",
                    "high third",
                    "past the range",
                ],
            )
        elif k.endswith(".emaDist") or k.endswith(".move20"):
            out[k] = band(
                v, [-1, 0, 1], ["under -1", "-1 to 0", "0 to 1", "1 and more"]
            )
        elif k.startswith("vol."):
            out[k] = band(
                v,
                [0.75, 1.25, 2],
                ["under 0.75", "0.75 to 1.25", "1.25 to 2", "2 and more"],
            )
    # the top down count: how many of the Weekly, Daily, 4H and 1H swings are with the touch's beyond side
    n = sum(1 for tf in ("1w", "1d", "4h", "1h") if pic.get(f"{tf}.swing") == "with")
    out["topdown.swing.with"] = str(n)
    n = sum(1 for tf in ("1w", "1d", "4h", "1h") if pic.get(f"{tf}.ema") == "with")
    out["topdown.ema.with"] = str(n)
    return out


class Days:
    def __init__(self, days, seed=20261106):
        self.days = sorted(set(days))
        self.pos = {d: i for i, d in enumerate(self.days)}
        rng = random.Random(seed)
        self.draws = [
            [rng.randrange(len(self.days)) for _ in self.days] for _ in range(200)
        ]

    def p(self, days, vals):
        """Two sided p of mean(vals) against 0 from whole days resampled (200 draws: a screen, the final rule reads 2,000)."""
        if len(vals) < 20:
            return None
        sums = [0.0] * len(self.days)
        cnts = [0] * len(self.days)
        for d, v in zip(days, vals):
            sums[self.pos[d]] += v
            cnts[self.pos[d]] += 1
        ms = []
        for dr in self.draws:
            s = sum(sums[i] for i in dr)
            c = sum(cnts[i] for i in dr)
            if c:
                ms.append(s / c)
        m = mean(ms)
        sd = (
            math.sqrt(sum((x - m) ** 2 for x in ms) / (len(ms) - 1))
            if len(ms) > 1
            else 0
        )
        if not sd:
            return None
        z = mean(vals) / sd
        return math.erfc(abs(z) / math.sqrt(2))


def card(ts):
    dec = [t for t in ts if t["result"] in ("win", "loss")]
    rs = [r_of(t) for t in dec]
    rnd = [rnd_of(t) for t in dec if rnd_of(t) is not None]
    yr, gr = {}, {}
    for t in dec:
        yr.setdefault(t["day"][:4], []).append(r_of(t))
        gr.setdefault("A" if t["coin"] in GROUP_A else "B", []).append(r_of(t))
    losers = [t for t in dec if t["result"] == "loss"]
    winners = [t for t in dec if t["result"] == "win"]
    nl = len(losers) or 1
    return {
        "trades": len(dec),
        "days": len({t["day"] for t in dec}),
        "win": round(len(winners) / len(dec), 4) if dec else None,
        "medianR": round(sorted(t["R"] for t in dec)[len(dec) // 2], 2)
        if dec
        else None,
        "R": round(mean(rs), 4) if rs else None,
        "random": round(mean(rnd), 4) if rnd else None,
        "byYear": {k: round(mean(v), 3) for k, v in sorted(yr.items())},
        "byGroup": {k: round(mean(v), 3) for k, v in sorted(gr.items())},
        "open": sum(1 for t in ts if t["result"] in ("open", "unknown")),
        "losers": {
            "neverHalfR": round(sum(1 for t in losers if t["best"] < 0.5) / nl, 3),
            "stoppedThenTarget": round(
                sum(1 for t in losers if t["targetAfterStop"]) / nl, 3
            ),
            "ran1RThenBack": round(sum(1 for t in losers if t["best"] >= 1) / nl, 3),
        },
        "winnersHeat": round(sorted(-t["worst"] for t in winners)[len(winners) // 2], 3)
        if winners
        else None,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("set", choices=["discovery"])
    ap.add_argument("--prefix", default="r2")
    a = ap.parse_args()
    folder = CD.data_home.data_home("idea-02", a.set)
    trades = []
    for f in sorted(os.listdir(folder)):
        if f.startswith(f"{a.prefix}-trades-") and f.endswith(".jsonl"):
            with open(os.path.join(folder, f), encoding="utf-8") as fh:
                trades += [json.loads(line) for line in fh if line.strip()]
    by = {}
    for t in trades:
        by.setdefault(t["key"], []).append(t)
    D = Days([t["day"] for t in trades])
    out = {"prefix": a.prefix, "cards": {}, "pieces": []}
    for k, ts in sorted(by.items()):
        out["cards"][k] = card(ts)
        dec = [t for t in ts if t["result"] in ("win", "loss")]
        if len(dec) < 300:
            continue
        base = mean([r_of(t) for t in dec])
        groups = {}
        for t in dec:
            for name, s in states(t["pic"]).items():
                groups.setdefault((name, s), []).append(t)
        for (name, s), g in groups.items():
            if len(g) < MIN_STATE:
                continue
            rs = [r_of(t) for t in g]
            yr = {}
            for t in g:
                yr.setdefault(t["day"][:4], []).append(r_of(t))
            out["pieces"].append(
                {
                    "variant": k,
                    "piece": name,
                    "state": s,
                    "trades": len(g),
                    "R": round(mean(rs), 4),
                    "variantR": round(base, 4),
                    "p": D.p([t["day"] for t in g], [x - base for x in rs]),
                    "byYear": {y: round(mean(v), 3) for y, v in sorted(yr.items())},
                }
            )
    out["pieceTries"] = len(out["pieces"])
    with open(
        os.path.join(folder, f"{a.prefix}-learn.json"),
        "w",
        encoding="utf-8",
        newline="\n",
    ) as f:
        json.dump(out, f, indent=1)
    for k, c in out["cards"].items():
        print(
            f"{k:32} n={c['trades']:5} d={c['days']:4} win={c['win']} medR={c['medianR']} R={c['R']} rnd={c['random']} yrs={c['byYear']} grp={c['byGroup']} losers={c['losers']} heat={c['winnersHeat']}"
        )
    print("pieces read:", out["pieceTries"])


if __name__ == "__main__":
    main()
