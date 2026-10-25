"""The account simulation (00_rules.md, "The scenario research", 2026-10-25): the system's trades played through evaluation
accounts over the four years, first come first served, one trade at a time on the account, 1R a trade (1 percent), the day
stopped after 1R lost from midnight Berlin, an account closed at +10 percent or at the static floor 6 percent under its start
and the next one started on the next trade. Reads a Found file (research/autopsy/04_setups/found.json or any list of trades
with coin, orderAt, result.R, result.at). Writes nothing by itself: prints the record, --out writes it as JSON.

    python cockpit/research/autopsy/06_picks/accounts.py [--found FILE] [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--out FILE]
"""

import argparse
import datetime as dt
import json
import os
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
FOUND = os.path.join(HERE, "..", "04_setups", "found.json")
BERLIN = ZoneInfo("Europe/Berlin")
TARGET, FLOOR, RISK, DAY_STOP = 10.0, -6.0, 1.0, 1.0


def day_of(ms):
    return dt.datetime.fromtimestamp(ms / 1000, BERLIN).date()


def simulate(trades, risk=RISK, target=TARGET, floor=FLOOR, day_stop=DAY_STOP):
    """Returns {accounts: [...], passed, failed, open, trades, won, days}."""
    trades = sorted(
        (
            t
            for t in trades
            if t.get("result")
            and t["result"].get("R") is not None
            and t["result"].get("at")
        ),
        key=lambda t: t["orderAt"],
    )
    accounts, acc = [], None
    open_until = -1
    day, day_loss = None, 0.0
    n_taken = n_won = 0
    for t in trades:
        at = t["orderAt"]
        if acc is None:
            acc = {
                "startAt": at,
                "equity": 0.0,
                "trades": 0,
                "won": 0,
                "peak": 0.0,
                "low": 0.0,
            }
        d = day_of(at)
        if d != day:
            day, day_loss = d, 0.0
        if at < open_until:
            continue  # one trade at a time on the account
        if day_loss <= -day_stop:
            continue  # the day is stopped
        R = float(t["result"]["R"])
        pnl = R * risk
        open_until = t["result"]["at"]
        acc["equity"] += pnl
        acc["trades"] += 1
        acc["won"] += 1 if R > 0 else 0
        acc["peak"] = max(acc["peak"], acc["equity"])
        acc["low"] = min(acc["low"], acc["equity"])
        n_taken += 1
        n_won += 1 if R > 0 else 0
        # the day's loss is read at the close in Berlin's day of the order (a trade closing later still counts to its day)
        if pnl < 0:
            day_loss += pnl
        if acc["equity"] >= target or acc["equity"] <= floor:
            acc["endAt"] = t["result"]["at"]
            acc["passed"] = acc["equity"] >= target
            acc["days"] = max(1, (acc["endAt"] - acc["startAt"]) / 864e5)
            accounts.append(acc)
            acc = None
            open_until = t["result"]["at"]
    if acc is not None:
        acc["endAt"] = None
        acc["passed"] = None
        accounts.append(acc)
    closed = [x for x in accounts if x["endAt"] is not None]
    passed = sum(1 for x in closed if x["passed"])
    out = {
        "accounts": len(accounts),
        "passed": passed,
        "failed": len(closed) - passed,
        "open": len(accounts) - len(closed),
        "trades": n_taken,
        "won": n_won,
        "winRate": n_won / n_taken if n_taken else None,
        "daysPerPass": (sum(x["days"] for x in closed if x["passed"]) / passed)
        if passed
        else None,
        "daysPerFail": (
            sum(x["days"] for x in closed if not x["passed"]) / (len(closed) - passed)
        )
        if len(closed) - passed
        else None,
        "byYear": {},
        "list": accounts,
    }
    for x in closed:
        y = str(dt.datetime.fromtimestamp(x["endAt"] / 1000, BERLIN).year)
        q = out["byYear"].setdefault(y, {"passed": 0, "failed": 0})
        q["passed" if x["passed"] else "failed"] += 1
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--found", default=FOUND)
    ap.add_argument("--from", dest="from_", default=None)
    ap.add_argument("--to", default=None)
    ap.add_argument("--out", default=None)
    a = ap.parse_args()
    trades = json.load(open(a.found, encoding="utf-8"))
    if isinstance(trades, dict):
        trades = trades.get("findings") or trades.get("trades") or []
    if a.from_:
        f = (
            dt.datetime.fromisoformat(a.from_)
            .replace(tzinfo=dt.timezone.utc)
            .timestamp()
            * 1000
        )
        trades = [t for t in trades if t["orderAt"] >= f]
    if a.to:
        z = (
            dt.datetime.fromisoformat(a.to).replace(tzinfo=dt.timezone.utc).timestamp()
            * 1000
        )
        trades = [t for t in trades if t["orderAt"] < z]
    r = simulate(trades)
    summary = {k: v for k, v in r.items() if k != "list"}
    print(json.dumps(summary, indent=1))
    if a.out:
        json.dump(r, open(a.out, "w", encoding="utf-8"), indent=1)


if __name__ == "__main__":
    main()
