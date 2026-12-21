"""The accounts of a Blind Trial (tools/trial.js accounts and system): a list of trades played as Kraken accounts by the
platform's own book (server/trader_book.py) under the trader's rules (server/live_guard.py, the bodyguard). It adds no
rule of its own.

One JSON job on stdin, one JSON answer on stdout:
  {"trades": [{id, coin, side, orderAt, entry, stop, target, result: {R, at}}], "account": {riskPct, targetPct, floorPct,
   dayLossPct}, "rules": {...his rules...}, "shuffles": 1000, "seed": 1, "slots": 1, "draw": 5}
  -> {"real": {...}, "proof": {...}, "shuffled": {...}}
  real      the trades in their own order: accounts passed, failed, payouts, and each account with its trades
  proof     what his rules did in the real order: the trades refused by each rule, the days his day stop refused a trade,
            and `draw` trades the book took, chosen by the seed (never by result)
  shuffled  the same outcomes dealt to the same entry minutes in `shuffles` seeded orders (Davey's Monte Carlo): accounts
            passed and failed, payouts, the days to pass from the 10th to the 90th percentile, the worst drawdown
An evaluation still running when the trades end is unfinished: neither passed nor failed (his rules may leave it no room,
the bodyguard never takes a trade whose stop would touch the floor).
An evaluation that reaches the target passed, one that ends at the floor or the daily loss limit failed. A funded account
that reaches the target is a payout.
"""

import json
import os
import random
import sys

sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "server")
)

import live_guard  # noqa: E402
import trader_book  # noqa: E402

DAY = 86400000


def _book(trades, account, rules, slots):
    """The book from the first entry to the last exit: every trade settled, the first account started at the first entry."""
    if not trades:
        return trader_book.book([], account)
    start = min(t["orderAt"] for t in trades)
    now = max(max(t["result"]["at"], t["orderAt"]) for t in trades)
    return live_guard.play(trades, account, rules, now=now, start=start, slots=slots)


def _accounts(got):
    ev = [a for a in got["accounts"] if a["phase"] == "evaluation" and a["result"]]
    passed = [a for a in ev if a["result"] == "passed"]
    failed = [a for a in ev if a["result"] == "failed"]
    payouts = [
        a for a in got["accounts"] if a["phase"] == "funded" and a["result"] == "passed"
    ]
    return passed, failed, payouts


def _pct(xs, q):
    if not xs:
        return None
    s = sorted(xs)
    at = (len(s) - 1) * q
    lo, hi = int(at), min(len(s) - 1, int(at) + 1)
    return round(s[lo] + (s[hi] - s[lo]) * (at - lo), 1)


def real(trades, account, rules, slots=1, draw=5, seed=1):
    got = _book(trades, account, rules, slots)
    passed, failed, payouts = _accounts(got)
    marks = got["marks"]
    refused = {}
    stop_days = set()
    for t in trades:
        m = marks.get(t["id"]) or {}
        if m.get("book") == "left":
            w = m.get("why") or "other"
            refused[w] = refused.get(w, 0) + 1
            if w == "dayStop":
                stop_days.add(trader_book._day(t["orderAt"]))
    taken = [t for t in trades if (marks.get(t["id"]) or {}).get("book") is True]
    rnd = random.Random(seed)
    drawn = (
        sorted(rnd.sample(taken, min(draw, len(taken))), key=lambda t: t["orderAt"])
        if draw
        else []
    )
    accounts = [
        {
            k: a[k]
            for k in (
                "id",
                "n",
                "slot",
                "phase",
                "start",
                "end",
                "result",
                "endedBy",
                "equityPct",
                "peakPct",
                "lowPct",
            )
        }
        | {
            "trades": [
                {
                    k: x.get(k)
                    for k in (
                        "id",
                        "coin",
                        "side",
                        "orderAt",
                        "exitAt",
                        "R",
                        "pnlPct",
                        "riskPct",
                    )
                }
                for x in a["trades"]
            ]
        }
        for a in got["accounts"]
    ]
    return {
        "real": {
            "trades": len(trades),
            "taken": len(taken),
            "passed": len(passed),
            "failed": len(failed),
            "payouts": len(payouts),
            "unfinished": sum(
                1
                for a in got["accounts"]
                if a["phase"] == "evaluation" and not a["result"]
            ),
            "accounts": accounts,
        },
        "proof": {
            "refused": refused,
            "dayStops": len(stop_days),
            "drawn": [
                {
                    k: t.get(k)
                    for k in (
                        "id",
                        "coin",
                        "side",
                        "orderAt",
                        "entry",
                        "stop",
                        "target",
                    )
                }
                | {"R": t["result"]["R"], "at": t["result"]["at"]}
                for t in drawn
            ],
        },
    }


def shuffled(trades, account, rules, runs=1000, seed=1, slots=1):
    """The outcomes of the trades dealt again to the same entry minutes, in `runs` seeded orders. Each outcome keeps its own
    market, side, levels, R and length."""
    order = sorted(trades, key=lambda t: (t["orderAt"], str(t["id"])))
    times = [t["orderAt"] for t in order]
    rnd = random.Random(seed)
    n_pass = n_fail = n_pay = n_open = 0
    days, worst = [], 0.0
    for _ in range(max(0, int(runs))):
        deal = order[:]
        rnd.shuffle(deal)
        items = []
        for k, (t, at) in enumerate(zip(deal, times)):
            held = t["result"]["at"] - t["orderAt"]
            items.append(
                {
                    **t,
                    "id": f"{k:07d}",
                    "orderAt": at,
                    "result": {"R": t["result"]["R"], "at": at + held},
                }
            )
        got = _book(items, account, rules, slots)
        passed, failed, payouts = _accounts(got)
        n_pass += len(passed)
        n_fail += len(failed)
        n_pay += len(payouts)
        n_open += sum(
            1 for a in got["accounts"] if a["phase"] == "evaluation" and not a["result"]
        )
        days += [(a["end"] - a["start"]) / DAY for a in passed]
        worst = min([worst] + [a["lowPct"] for a in got["accounts"]])
    return {
        "runs": int(runs),
        "passed": n_pass,
        "failed": n_fail,
        "payouts": n_pay,
        "unfinished": n_open,
        "daysToPass": {
            "p10": _pct(days, 0.1),
            "p50": _pct(days, 0.5),
            "p90": _pct(days, 0.9),
        }
        if days
        else None,
        "worstPct": round(worst, 2),
    }


def run(job):
    trades = job.get("trades") or []
    account = job.get("account") or {}
    rules = live_guard.check(job.get("rules")) if job.get("rules") is not None else None
    slots = int(job.get("slots") or 1)
    seed = int(job.get("seed") or 1)
    out = real(trades, account, rules, slots, int(job.get("draw", 5)), seed)
    out["shuffled"] = shuffled(
        trades, account, rules, job.get("shuffles", 1000), seed, slots
    )
    return out


if __name__ == "__main__":
    json.dump(run(json.load(sys.stdin)), sys.stdout)
