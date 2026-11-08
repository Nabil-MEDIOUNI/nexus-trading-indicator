"""A combination of facts per story, chosen walk-forward (docs/ideas/idea-01/rules.md, 2026-11-08 11:26, phase 3 round 6).

For each story of a decided setup (the push first, the 5m reversal first), a logistic regression on the facts known at
the order, fit only on the years before each test year, and the probability cut chosen on those years. The cut kept trades
of the test years are the result, beside every trade of the same years.

Run: python cockpit/research/ideas/idea-01/model.py [setup]   (default D1)
"""

import json
import math
import os
import sys
from datetime import datetime
from zoneinfo import ZoneInfo

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import strict  # noqa: E402

SETS = ["unseen", "learning", "sealed"]
TEST = ["2022", "2023", "2024", "2025", "2026"]
COINS = "ADA ALGO ATOM BNB BTC CRV DOGE DOT ETH JTO JUP LINK LTC SOL XRP".split()
BERLIN = ZoneInfo("Europe/Berlin")
NAMES = [
    "daily swing",
    "4H swing",
    "1H swing",
    "1H internal",
    "15m swing",
    "15m internal",
    "BTC daily",
    "BTC 4H",
    "BTC 1H",
    "other coins turned the same way before",
    "other coins turned the other way before",
    "coins at the same Asia side",
    "touch minutes into London",
    "minutes from the touch to the order",
    "a straight path to the touch",
    "a fake move first",
    "Asia's range against its median",
    "London open in the box",
    "touch volume (log)",
    "5m RSI on the trade's side",
    "15m RSI on the trade's side",
    "a divergence against the push",
    "risk in percent of the price",
    "target in R",
]


def lines(p):
    if not os.path.exists(p):
        return []
    with open(p, encoding="utf-8") as f:
        return [json.loads(x) for x in f if x.strip()]


def rel(v, side):
    if v in ("up", 1):
        return 1.0 if side == 1 else -1.0
    if v in ("down", -1):
        return 1.0 if side == -1 else -1.0
    return 0.0


def num(v, d=0.0):
    return float(v) if isinstance(v, (int, float)) else d


def facts(t, c, trig):
    s = t["side"]
    before = [x for x in trig if x["coin"] != t["coin"] and x["closeAt"] < t["orderAt"]]
    pos = num(c["london"].get("london_open_pos"), 0.5)
    rsi5, rsi15 = num(c["sweep"].get("m5_rsi"), 50), num(c["sweep"].get("m15_rsi"), 50)
    against = "bearish" if c["side"] == "high" else "bullish"
    return [
        rel(c["week"].get("d_swing"), s),
        rel(c["dayBefore"].get("h4_swing"), s),
        rel(c["night"].get("h1_swing"), s),
        rel(c["night"].get("h1_internal"), s),
        rel(c["sweep"].get("m15_swing"), s),
        rel(c["sweep"].get("m15_internal"), s),
        rel(c["london"].get("btc_swing_d"), s),
        rel(c["london"].get("btc_swing_h4"), s),
        rel(c["london"].get("btc_swing_h1"), s),
        float(sum(1 for x in before if x["side"] == s)),
        float(sum(1 for x in before if x["side"] != s)),
        num(c["london"].get("same_side_by_now")),
        num(c["london"].get("minutes_in")),
        (t["orderAt"] - c["touchAt"]) / 60000,
        1.0 if c["london"].get("path_to_touch") == "straight" else 0.0,
        1.0 if c["london"].get("path_to_touch") == "fake first" else 0.0,
        num(c["night"].get("asia_range_rel"), 1),
        pos if s == 1 else 1 - pos,
        math.log(max(num(c["sweep"].get("touch_vol_rel"), 1), 0.01)),
        rsi5 if s == 1 else 100 - rsi5,
        rsi15 if s == 1 else 100 - rsi15,
        1.0
        if against in (c["sweep"].get("m5_div"), c["sweep"].get("m15_div"))
        else 0.0,
        num(t.get("riskPct")),
        num(t.get("targetR"), 1.5),
    ]


def fit(X, y, lam=1.0, steps=600, lr=0.5):
    w, b, n = np.zeros(X.shape[1]), 0.0, len(y)
    for _ in range(steps):
        p = 1 / (1 + np.exp(-(X @ w + b)))
        w -= lr * (X.T @ (p - y) / n + lam * w / n)
        b -= lr * float(np.mean(p - y))
    return w, b


def accounts(trades, risk=1.0):
    eq, day, dl, passed, failed = 0.0, None, 0.0, 0, 0
    for t in sorted(trades, key=lambda x: x["fillAt"]):
        d = datetime.fromtimestamp(t["fillAt"] / 1000, BERLIN).date()
        if d != day:
            day, dl = d, 0.0
        if dl <= -1:
            continue
        r = t["R"] * risk
        eq += r
        dl += min(0.0, r)
        if eq >= 10:
            passed, eq = passed + 1, 0.0
        elif eq <= -6:
            failed, eq = failed + 1, 0.0
    return passed, failed


def summary(trades):
    if not trades:
        return "no trades"
    w = sum(1 for t in trades if t["exit"] == "target")
    p, f = accounts(trades)
    return f"{len(trades)} trades ({len(trades) / 4.85:.0f} a year), {100 * w / len(trades):.1f} percent, {np.mean([t['R'] for t in trades]):.3f}R, {p} passed, {f} failed"


def main():
    setup = sys.argv[1] if len(sys.argv) > 1 else "D1"
    rows = []
    for s in SETS:
        root = strict.data_root(s)
        cases = {}
        for coin in COINS:
            for c in lines(os.path.join(root, f"cases-{coin}.jsonl")):
                cases[(coin, c["day"])] = c
        trig = {}
        for p in lines(os.path.join(root, "paths.jsonl")):
            if p["path"] == "5m":
                trig.setdefault(p["day"], []).append(
                    {"coin": p["coin"], "closeAt": p["closeAt"], "side": p["side"]}
                )
        for t in lines(os.path.join(root, f"play3-{setup}.jsonl")):
            c = cases.get((t["coin"], t["day"]))
            if c is None or t["exit"] not in ("target", "stop") or t.get("R") is None:
                continue
            t["x"] = facts(t, c, trig.get(t["day"], []))
            rows.append(t)
    for story in ("push", "reversal"):
        S = [t for t in rows if t.get("story") == story]
        kept, every, won = [], [], 0
        print(f"\n{setup}, the {story} story: {len(S)} trades 2019 to 2026")
        last = None
        for Y in TEST:
            tr = [t for t in S if t["year"] < Y]
            te = [t for t in S if t["year"] == Y]
            X = np.array([t["x"] for t in tr])
            mu, sd = X.mean(0), X.std(0) + 1e-9
            w, b = fit(
                (X - mu) / sd,
                np.array([1.0 if t["exit"] == "target" else 0.0 for t in tr]),
            )
            ptr = 1 / (1 + np.exp(-(((X - mu) / sd) @ w + b)))
            Rtr = np.array([t["R"] for t in tr])
            best, cut = None, 0.0
            for q in np.quantile(ptr, np.linspace(0, 0.8, 41)):
                m = Rtr[ptr >= q]
                if len(m) >= 0.2 * len(Rtr) and (best is None or m.mean() > best):
                    best, cut = m.mean(), q
            pte = 1 / (
                1 + np.exp(-(((np.array([t["x"] for t in te]) - mu) / sd) @ w + b))
            )
            k = [t for t, p in zip(te, pte) if p >= cut]
            kept += k
            every += te
            better = (
                k
                and np.mean([t["R"] for t in k]) > np.mean([t["R"] for t in te])
                and np.mean([t["exit"] == "target" for t in k])
                > np.mean([t["exit"] == "target" for t in te])
            )
            won += 1 if better else 0
            print(f"  {Y}: every trade {summary(te)} | kept {summary(k)}")
            last = (w, mu, sd)
        print(f"  test years 2022 to 2026, every trade: {summary(every)}")
        print(
            f"  test years 2022 to 2026, the facts kept: {summary(kept)} | better in {won} of 5 years"
        )
        w = last[0]
        order = np.argsort(-np.abs(w))[:6]
        print(
            "  the facts weighing most in the last model:",
            "; ".join(
                f"{NAMES[i]} {'+' if w[i] > 0 else '-'}{abs(w[i]):.2f}" for i in order
            ),
        )


if __name__ == "__main__":
    main()
