"""A round of the school laid side by side: what each blind reader did on a chart and what his way as code did, order by order
(.claude/skills/blind-trial/references/training.md). It judges nobody: it shows where they differ, the candles settle it.

  python cockpit/lab/school_compare.py LOG LOG [--days ID,ID]     the readers' logs, one JSON object a line

The code trades the day by the trader's account rules: one trade at a time, no trade after a stop, an order off at 22:00. An
agreement is the same side within an hour, with entry, stop and target each within a tenth of the risk. A chart both left out
is counted apart: two who always wait would agree on all of them."""

import json
import os
import re
import sys

sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tools")
)
import playground as G  # noqa: E402

HOUR = 3600000
NEAR = 0.1  # of the risk


def at(text, start):
    """The clock of a log line, "10:45" or "01:15 (Friday)", as a moment of the day dealt."""
    m = re.match(r"\s*(\d{1,2}:\d{2})", str(text))
    return G.moment(f"d+0 {m[1]}", start, None) if m else None


def of_log(path, day, start):
    """A reader's first reading of a day. One dealt again was seen before, so what it says is not blind."""
    readings = [[]]
    with open(path, encoding="utf-8") as f:
        for line in f:
            e = json.loads(line) if line.strip() else {}
            if e.get("day") != day:
                continue
            if e.get("kind") == "again":
                readings.append([])
            else:
                readings[-1].append({**e, "t": at(e.get("at"), start)})
    read = lambda rows: any(e.get("kind") in ("places", "turn", "order") for e in rows)  # noqa: E731
    rows = next(filter(read, readings), [])
    orders = [dict(e, result=None) for e in rows if e.get("kind") == "order"]
    ends = [e for e in rows if e.get("kind") == "end"]
    for o, end in zip(orders, ends, strict=False):
        o["result"] = end.get("result")
    return {"orders": orders, "turns": [e for e in rows if e.get("kind") == "turn"]}


def of_code(day, start):
    """The orders the code would have had, one after the other, and every turn it saw."""
    end = G.moment("d+0 22:00", start, None)
    turns, orders, free = G.his_turns(day, end), [], 0
    for e in turns:
        if e["kind"] != "order" or e["t"] < free:
            continue
        o = e["order"]
        ask = (day, e["dir"], e["t"], o["entry"], o["stop"], o["target"])
        out = G.played_to_its_end(*ask, "limit")
        said = {
            "target": f"+{o['r']:.2f}R",
            "stop": "-1R",
            "gone": "not filled",
            "off": "not filled",
        }
        orders.append(
            {
                "t": e["t"],
                "side": "long" if e["dir"] == 1 else "short",
                **o,
                "result": said.get(out["kind"], out["kind"]),
                "after": G.after_exit.say(G.after(*ask, out)),
            }
        )
        free = out["end"]
        if out["kind"] == "stop":
            break
    seen = [
        {
            "t": e["t"],
            "side": "long" if e["dir"] == 1 else "short",
            "line": e["line"],
            "why": e["why"] or "an order",
        }
        for e in turns
    ]
    return {"orders": orders, "turns": seen}


def same(a, b):
    """Whether two orders are one trade, and which of their prices differ."""
    if a["side"] != b["side"] or abs(a["t"] - b["t"]) > HOUR:
        return None
    risk = abs(a["entry"] - a["stop"])
    return [k for k in ("entry", "stop", "target") if abs(a[k] - b[k]) > NEAR * risk]


def agree(x, y):
    """How many orders of the two are one trade, how many of those to the price, and how many each has alone."""
    left, pairs, exact = list(y["orders"]), 0, 0
    for a in x["orders"]:
        b = next((b for b in left if same(a, b) is not None), None)
        if b is None:
            continue
        left.remove(b)
        pairs += 1
        exact += not same(a, b)
    return {
        "same": pairs,
        "exact": exact,
        "alone": [len(x["orders"]) - pairs, len(left)],
    }


def text(o, start):
    r = abs(o["target"] - o["entry"]) / abs(o["entry"] - o["stop"])
    return f"{G.clock(o['t'], start)[4:]} {o['side']} {o['entry']:.2f} / {o['stop']:.2f} / {o['target']:.2f}, {r:.2f}R: {o['result']}"


def main(args):
    logs = [a for a in args if not a.startswith("--")]
    days = next((a[7:].split(",") for a in args if a.startswith("--days=")), None)
    if not days:
        with open(logs[0], encoding="utf-8") as f:
            days = list(dict.fromkeys(json.loads(x)["day"] for x in f if x.strip()))
    names = [f"reader {i + 1}" for i in range(len(logs))] + ["the code"]
    totals = {}
    for day in days:
        start = G.blind_days.start(G.blind_days.one(day))
        who = [of_log(p, day, start) for p in logs] + [of_code(day, start)]
        print(f"\n{day}, {G.clock(start, start)[4:7]}")
        for name, x in zip(names, who, strict=True):
            print(
                f"  {name}: "
                + ("; ".join(text(o, start) for o in x["orders"]) or "no order")
            )
            for o in x["orders"]:
                if o.get("after"):
                    print(f"    {o['after']}")
        for i, x in enumerate(who):
            for o in x["orders"]:
                for j, y in enumerate(who):
                    if i == j or any(same(o, b) is not None for b in y["orders"]):
                        continue
                    near = [
                        e
                        for e in y["turns"]
                        if e["side"] == o["side"]
                        and e["t"]
                        and abs(e["t"] - o["t"]) <= HOUR
                    ]
                    why = (
                        min(near, key=lambda e: abs(e["t"] - o["t"]))["why"]
                        if near
                        else "saw no turn there"
                    )
                    print(
                        f"    {names[i]}'s {G.clock(o['t'], start)[8:]} {o['side']}, {names[j]}: {why}"
                    )
        for i in range(len(who)):
            for j in range(i + 1, len(who)):
                a, t = (
                    agree(who[i], who[j]),
                    totals.setdefault(
                        (i, j),
                        {
                            "charts": 0,
                            "whole": 0,
                            "empty": 0,
                            "same": 0,
                            "exact": 0,
                            "alone": [0, 0],
                        },
                    ),
                )
                t["charts"] += 1
                t["whole"] += a["alone"] == [0, 0] and 0 < a["same"] == a["exact"]
                t["empty"] += a["alone"] == [0, 0] and not a["same"]
                t["same"] += a["same"]
                t["exact"] += a["exact"]
                t["alone"] = [
                    p + q for p, q in zip(t["alone"], a["alone"], strict=True)
                ]
    print()
    for (i, j), t in totals.items():
        print(
            f"{names[i]} and {names[j]}: {t['whole']} of {t['charts']} charts with orders the same to the price, {t['empty']} left out by both. {t['same']} shared orders, {t['exact']} to the price. Alone: {t['alone'][0]} and {t['alone'][1]}."
        )


if __name__ == "__main__":
    main(sys.argv[1:])
