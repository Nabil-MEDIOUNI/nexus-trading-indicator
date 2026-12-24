"""Every picture the script draws, asked on random charts of the trader's 7 markets ("the way you draw has to be flawless, hope you apply
all improvements to any chart or condition", 24 Dec 2026). Each question is asked of the raw candles and the drawn corners, never of the
code that drew them.

python cockpit/lab/ways.py [WEEKS] [MOMENTS] [SEED]     WEEKS a market, MOMENTS a week. It prints each fault and the counts"""

import collections
import concurrent.futures
import json
import os
import random
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..", "tools")]
import playground  # noqa: E402
import reader_count  # noqa: E402

NAME = {"supply": "A", "demand": "B"}


def faults(near, price, rows, draw=playground.way_legs):
    """What is wrong with the picture of this moment: a list of words, empty when nothing is."""
    out, held, h4 = [], near.get("held"), near["h4"]
    if held:
        near = {**near, "held": {**held, "touched": playground.touched(rows, held, h4 / 2)}}  # fmt: skip
        held = near["held"]
        if held["lo"] <= price <= held["hi"] and not held["touched"]:
            out.append("price stands in the zone, the words say not in it yet")
        last = rows[-1]
        # at it: the newest candle in the zone, and no close further than half a 4H candle from it since
        into = [i for i, c in enumerate(rows) if c[3] <= held["hi"] and c[2] >= held["lo"]]  # fmt: skip
        since = [c[4] for c in rows[into[-1] + 1 :]] if into else []
        stayed = bool(into) and all(held["lo"] - h4 / 2 <= p <= held["hi"] + h4 / 2 for p in since)  # fmt: skip
        if held["touched"] and not stayed:
            out.append("said to be at a zone price did not touch, or left")
        if not held["touched"] and last[3] <= held["hi"] and last[2] >= held["lo"]:
            out.append("the last candle is in the zone, the words say not in it yet")
    boxes = playground.picture_of(near)
    # the 4H zone price stands in is on the chart, whole (24 Dec 2026: the zone of a trade made way for a bigger daily one)
    here = near.get("here")
    if here and here["tf"] == "4h" and here["hi"] - here["lo"] <= 2.5 * h4 and not any((z["lo"], z["hi"]) == (here["lo"], here["hi"]) for _, z, _ in boxes):  # fmt: skip
        out.append("price stands in a 4H zone that is not drawn")
    for i, (side, z, mark) in enumerate(boxes):
        if not z["lo"] < z["hi"]:
            out.append("a zone without height")
        for other, x, m in boxes[i + 1 :]:
            over = min(z["hi"], x["hi"]) - max(z["lo"], x["lo"])
            inside = (z["lo"] <= x["lo"] and x["hi"] <= z["hi"]) or (x["lo"] <= z["lo"] and z["hi"] <= x["hi"])  # fmt: skip
            if over > 0 and not mark and not m:
                out.append("two filled zones on each other")
            elif over > 0 and side == other and not inside:
                out.append("an outline cuts through a zone of its side")
    for side, up in (("supply", True), ("demand", False)):
        way, goal = NAME[side], near["goals"][NAME[side]]
        s = 1 if up else -1
        if s * (goal["p"] - price) <= 0:
            out.append(f"{way} goes the wrong way")
            continue
        if not goal["open"] and not any(near_edge(o, z) == goal["p"] for o, z, _ in boxes if o == side):  # fmt: skip
            out.append(f"{way} ends at no drawn zone")
        legs = draw(price, goal["p"], held)
        times, prices = [k for k, _ in legs], [p for _, p in legs]
        if times != sorted(set(times)) or times[0] != 0 or times[-1] != 1:
            out.append(f"{way} does not go forward in time")
        if prices[0] != price or prices[-1] != goal["p"]:
            out.append(f"{way} does not go from price to its goal")
        turn, back = prices[-3], prices[-2]
        if not (s * (turn - back) > 0 and s * (goal["p"] - back) > 0):
            out.append(f"{way} has no step back")
        if s * (goal["p"] - turn) <= 0:
            out.append(f"{way} is past its goal before its end")
        if not held:
            continue
        through = (held["side"] == "supply") == up
        far = held["hi"] if up else held["lo"]
        close = held["lo"] if up else held["hi"]
        if not held["touched"] and prices[1] != (close if through else (held["lo"] if held["side"] == "supply" else held["hi"])):  # fmt: skip
            out.append(f"{way} does not come to the zone first")
        if through and s * (goal["p"] - far) <= 0:
            out.append(f"{way} breaks the zone and ends in it")
        elif through and not (s * (turn - far) > 0 and back == far):
            out.append(f"{way} breaks the zone without a retest of its edge")
        leave = held["hi"] if up else held["lo"]
        if not through and s * (back - leave) < 0:
            out.append(f"{way}: the zone holds, and the step back is in it")
    return out


def near_edge(side, z):
    return z["lo"] if side == "supply" else z["hi"]


def market(coin, weeks, many, seed):
    run = subprocess.run(
        [reader_count.node_path.node(), os.path.join(HERE, "ways-maps.js"), coin, str(many), str(seed)],
        input=json.dumps(weeks), capture_output=True, text=True, check=True, creationflags=reader_count.no_window.flags(0),
    )  # fmt: skip
    return [json.loads(line) for line in run.stdout.splitlines()]


def main():
    weeks, many, seed = (int(sys.argv[i]) if len(sys.argv) > i else d for i, d in ((1, 12), (2, 12), (3, 1)))  # fmt: skip
    rnd = random.Random(seed)
    study = [w for w in reader_count.study_weeks() if reader_count.half(w) == "learn"]
    asked = {c: rnd.sample(study, weeks) for c in reader_count.COINS}
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        jobs = [pool.submit(market, c, w, many, seed + i) for i, (c, w) in enumerate(asked.items())]  # fmt: skip
        rows = [r for j in jobs for r in j.result()]
    wrong = collections.defaultdict(list)
    for r in rows:
        for said in faults(r["near"], r["price"], r["rows"]):
            wrong[said].append(r)
    at = sum(bool(r["near"].get("held")) for r in rows)
    print(f"{len(rows)} random moments, at or near a zone in {at}. Pictures with a fault: {len({(r['coin'], r['t']) for found in wrong.values() for r in found})}")  # fmt: skip
    for said, found in sorted(wrong.items(), key=lambda x: -len(x[1])):
        r = found[0]
        print(f"  {len(found)} {said}   e.g. price {r['price']:.6g} held {short(r['near'].get('held'))} goals {({k: float(format(g['p'], '.6g')) for k, g in r['near']['goals'].items()})} h4 {r['near']['h4']:.3g}")  # fmt: skip


def short(z):
    return z and f"{z['tf']} {z['side']} {z['lo']:.6g} to {z['hi']:.6g}"


if __name__ == "__main__":
    main()
