"""D177, the trader's book played over the four years with the page's own function (server/trader_book.py): the system's
trades as traded (04_setups/found-system.json), the evaluation started every week (+10 before -6, the prop's 3 percent day
loss a failure too, the open trades counted at their stops), for a few budgets and risks.

    python cockpit/research/autopsy/06_picks/book_play.py
"""

import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
AUT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(AUT, "..", "..", "server"))
import trader_book as TB  # noqa: E402

DAY, WEEK = TB.DAY, 7 * TB.DAY


def attempt(trades, cfg, start):
    """One evaluation from `start`: the book from there, its closed results in exit order, pass or fail and its days."""
    b = TB.book(trades, cfg, start=start)
    taken = [
        (f, b["marks"][f["id"]]["risk"])
        for f in trades
        if (b["marks"].get(f["id"]) or {}).get("book") is True
    ]
    events = sorted(
        ((f["result"]["at"], f["result"]["R"] * r, f) for f, r in taken),
        key=lambda e: e[0],
    )
    eq, day, dl = 0.0, None, 0.0
    for at, pnl, _ in events:
        d = TB._day(at)
        if d != day:
            day, dl = d, 0.0
        eq += pnl
        dl += min(0.0, pnl)
        if dl <= -3 - TB.EPS:
            return "fail", (at - start) / DAY, taken
        if eq >= cfg["targetPct"] - TB.EPS:
            return "pass", (at - start) / DAY, taken
        if eq <= cfg["floorPct"] + TB.EPS:
            return "fail", (at - start) / DAY, taken
    return None, None, taken


def main():
    found = json.load(
        open(os.path.join(AUT, "04_setups", "found-system.json"), encoding="utf-8")
    )
    trades = [
        f
        for f in found
        if (f.get("result") or {}).get("R") is not None
        and (f.get("result") or {}).get("at")
    ]
    t0, t1 = min(f["orderAt"] for f in trades), max(f["orderAt"] for f in trades)
    weeks = (t1 - t0) / WEEK
    print(
        "budget | risk | trades taken (4 years) | won | percent a week | evaluations passed | median days | slowest"
    )
    for budget, risk in [
        (1.0, 0.5),
        (1.5, 0.5),
        (2.0, 0.5),
        (2.5, 0.5),
        (1.0, 1.0),
        (2.0, 1.0),
        (1.0, 0.25),
    ]:
        cfg = dict(
            TB.DEFAULTS, dayBudgetPct=budget, riskPct=risk, brakeRiskPct=risk / 2
        )
        _, _, whole = attempt(trades, cfg, t0)
        won = sum(1 for f, _ in whole if f["result"]["R"] > 0) / max(1, len(whole))
        gain = sum(f["result"]["R"] * r for f, r in whole) / weeks
        res = [attempt(trades, cfg, s) for s in range(t0, t1 - 60 * DAY, WEEK)]
        done = [(r, d) for r, d, _ in res if r]
        ok = [d for r, d in done if r == "pass"]
        ok.sort()
        print(
            f"{budget}% | {risk}% | {len(whole)} | {100 * won:.1f}% | {gain:.2f}% | {100 * len(ok) / max(1, len(done)):.1f}% of {len(done)} | {ok[len(ok) // 2] if ok else 0:.1f} | {ok[-1] if ok else 0:.1f}",
            flush=True,
        )


if __name__ == "__main__":
    main()
