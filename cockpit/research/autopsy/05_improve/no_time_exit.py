"""D160: the backtest without the 36 hours.

The research engine (engine/session-edge2.js CAP) ended a trade 36 hours after its order and counted it won when price stood
above the entry then. The trading rules (2026-09-23) and the trader (2026-10-19: "if the trade is open, still running, never
close it. It will close itself") have no time exit: a trade ends when a minute's wick reaches its stop or its target, the stop
when one minute reaches both. This plays every backtest trade the 36 hours ended on the 1m history to its real end, recounts
each setup one trade at a time per coin (a longer trade keeps the coin busy longer: a later trade of the same setup and coin
that would start inside it is dropped, as the judge does) and judges each setup again: at least 120 trades, 60 percent overall
and in each of the last four years (365 days each, back from the newest trade), each coin group at 55.

Nothing is tuned here: the rule is the trading rule, written before this ran.

    python cockpit/research/autopsy/05_improve/no_time_exit.py [--out cockpit/research/autopsy/05_improve/no_time_exit.json]
"""

import pathlib
import argparse
import collections
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "..", "server"))
import kraken_history  # noqa: E402

FOUND = os.path.join(HERE, "..", "04_setups", "found.json")
SETUPS = os.path.join(HERE, "..", "04_setups", "setups.json")
GROUP_A = {"BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO"}
M, CHUNK, LONGEST = (
    60000,
    4000 * 60000,
    120 * 86400000,
)  # read in pieces, at most 120 days


def play(h, f):
    """The trade to its stop or target on the minutes: {exit, R, at} or None when neither came within 120 days."""
    side, e, s, t = f["side"], f["entry"], f["stop"], f["target"]
    risk = abs(e - s)
    a = int(f["orderAt"])
    while a < f["orderAt"] + LONGEST:
        for row in h.rows(f["coin"], "1m", a, a + CHUNK - M):
            tm, _o, hi, lo = row[0], row[1], row[2], row[3]
            if tm < f["orderAt"]:
                continue
            if (lo <= s) if side == 1 else (hi >= s):
                return {"exit": "stop", "R": -1.0, "at": tm}
            if (hi >= t) if side == 1 else (lo <= t):
                return {"exit": "target", "R": round(abs(t - e) / risk, 3), "at": tm}
        a += CHUNK
    return None


def judge(trades, end):
    n = len(trades)
    won = sum(1 for x in trades if x["R"] > 0)
    years = []
    for y in range(4):
        hi, lo = end - y * 365 * 86400000, end - (y + 1) * 365 * 86400000
        ys = [x for x in trades if lo < x["orderAt"] <= hi]
        years.append(
            [len(ys), (sum(1 for x in ys if x["R"] > 0) / len(ys)) if ys else 0.0]
        )
    groups = []
    for g in (True, False):
        gs = [x for x in trades if (x["coin"] in GROUP_A) == g]
        groups.append(
            [len(gs), (sum(1 for x in gs if x["R"] > 0) / len(gs)) if gs else 0.0]
        )
    win = won / n if n else 0.0
    ok = (
        n >= 120
        and win >= 0.60
        and all(yn >= 15 and yw >= 0.60 for yn, yw in years)
        and all(gn == 0 or gw >= 0.55 for gn, gw in groups)
    )
    return {
        "n": n,
        "win": round(win, 4),
        "avgR": round(sum(x["R"] for x in trades) / n, 3) if n else 0,
        "years": [[a, round(b, 4)] for a, b in reversed(years)],
        "groups": groups,
        "ok": ok,
    }


def one_at_a_time(trades):
    """Per coin in order of the order: a trade that starts before the coin's last trade ended is dropped."""
    out, by = [], collections.defaultdict(list)
    for x in trades:
        by[x["coin"]].append(x)
    for xs in by.values():
        xs.sort(key=lambda x: x["orderAt"])
        busy = -1
        for x in xs:
            if x["orderAt"] < busy:
                continue
            out.append(x)
            busy = x["at"] if x.get("at") else x["orderAt"] + 36 * 3600000
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(HERE, "no_time_exit.json"))
    a = ap.parse_args()
    found = json.loads(pathlib.Path(FOUND).read_text(encoding="utf-8"))
    setups = {
        s["key"].lower(): s
        for s in json.loads(pathlib.Path(SETUPS).read_text(encoding="utf-8"))["setups"]
    }
    h = kraken_history.History()
    played, lost_track = 0, 0
    trades = []
    for f in found:
        r = f.get("result") or {}
        x = {
            "id": f["id"],
            "coin": f["coin"],
            "orderAt": f["orderAt"],
            "key": f["id"].split("|")[-1],
            "R": r.get("R"),
            "at": r.get("at"),
            "was": r.get("exit"),
            "exit": r.get("exit"),
        }
        if r.get("exit") == "time":
            got = play(h, f)
            played += 1
            if got is None:
                lost_track += 1
                continue  # neither in 120 days: left out, counted below
            x.update(R=got["R"], at=got["at"], exit=got["exit"])
        if x["R"] is None:
            continue
        trades.append(x)
        if played and played % 200 == 0 and r.get("exit") == "time":
            print(f"  {played} capped trades played", flush=True)
    end = max(x["orderAt"] for x in trades)
    by = collections.defaultdict(list)
    for x in trades:
        by[x["key"]].append(x)
    rows = []
    for key, xs in by.items():
        s = setups.get(key)
        new = judge(one_at_a_time(xs), end)
        rows.append(
            {
                "key": key,
                "name": s["name"] if s else key,
                "record": {"n": s["n"], "win": s["win"]} if s else None,
                "capped": sum(1 for x in xs if x["was"] == "time"),
                "after": new,
            }
        )
    # the record as the program had it, from found.json as it was (the 36 hours' exits counted)
    for r_ in rows:
        xs = by[r_["key"]]
        r_["capped_then_to_target"] = sum(
            1 for x in xs if x["was"] == "time" and x["exit"] == "target"
        )
        r_["capped_then_to_stop"] = sum(
            1 for x in xs if x["was"] == "time" and x["exit"] == "stop"
        )
    keep = [r_ for r_ in rows if r_["after"]["ok"]]
    allc = sum(r_["capped"] for r_ in rows)
    summary = {
        "trades": len(found),
        "capped": played,
        "capped_to_target": sum(r_["capped_then_to_target"] for r_ in rows),
        "capped_to_stop": sum(r_["capped_then_to_stop"] for r_ in rows),
        "capped_no_end_in_120_days": lost_track,
        "setups": len(rows),
        "setups_passing_after": len(keep),
        "trades_of_passing_setups": sum(r_["after"]["n"] for r_ in keep),
        "capped_in_setups": allc,
    }
    pathlib.Path(a.out).write_text(
        json.dumps(
            {
                "summary": summary,
                "setups": sorted(
                    rows, key=lambda r_: (not r_["after"]["ok"], -r_["after"]["win"])
                ),
            },
            indent=1,
        ),
        encoding="utf-8",
    )
    print(json.dumps(summary, indent=1))


if __name__ == "__main__":
    main()
