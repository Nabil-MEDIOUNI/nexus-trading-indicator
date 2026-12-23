"""The count's own zero: a rule run on made up markets that have no direction at all, minute by minute, through the same orders, the
same strict player and the same way to value a trade still open at the end. Whatever it earns there is no edge but a fault of the
measure, or luck. The gate asks for within 0.03R of zero before a rule may touch weeks nobody has seen (24 Dec 2026).

  python cockpit/lab/null_walk.py [WALKS] [--rule='{"rule":"four","entry":"now","n":1}'] [--r=1,2,3]

A dozen walks said +0.07R (t 2) by luck, sixty more said -0.02R: so 48 at least, and the error is counted by whole walks."""

import collections
import concurrent.futures
import json
import math
import os
import random
import subprocess
import sys

import feature_count as fc
import reader_count as rc

HERE = os.path.dirname(os.path.abspath(__file__))
MIN, DAY, START, DAYS, WARM = 60000, 86400000, 1514764800000, 420, 60
FOLDS = {"15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1d": DAY, "1w": 7 * DAY}
ASK = """let s="";process.stdin.on("data",(x)=>{s+=x}).on("end",()=>{const a=JSON.parse(s),B=require(a.file);
const bars=Object.fromEntries(Object.entries(a.bars).map(([tf,l])=>[tf,l.map(([time,open,high,low,close])=>({time,open,high,low,close,volume:1}))]));
const shut=new Map(bars["15m"].map((c)=>[c.time+900000,c.close]));
process.stdout.write(JSON.stringify(B.orders({bars,from:a.from,use:a.use}).map((o)=>({t:o.t,dir:o.dir,price:shut.get(o.t),until:o.until,order:o.order}))))})"""
FILES = {"four": "four-hour.js", "his": "his-way.js", "leg": "leg.js", "card": "card.js"}  # fmt: skip


def walk(seed, days=DAYS):
    """Minutes with calm and wild stretches and no direction: every step is as likely up as down."""
    g, p, size, out = random.Random(seed), 1000.0, 1.0, []
    for i in range(days * 1440):
        if i % 240 == 0:
            size = 0.35 * math.exp(g.gauss(0, 0.4))
        o = h = low = p
        for _ in range(4):
            p += g.gauss(0, size)
            h, low = max(h, p), min(low, p)
        out.append((START + i * MIN, *(round(x, 2) for x in (o, h, low, p))))
    return out


def fold(rows, ms):
    out = []
    for t, o, h, low, c in rows:
        at = START + (t - START) // ms * ms
        if not out or out[-1][0] != at:
            out.append([at, o, h, low, c])
        else:
            b = out[-1]
            b[2], b[3], b[4] = max(b[2], h), min(b[3], low), c
    return out


def one(seed, rule, targets):
    """[(target in R, R)] of one walk. On every other walk the history ends two weeks after the order's week began."""
    rows = walk(seed)
    ask = {"bars": {k: fold(rows, ms) for k, ms in FOLDS.items()}, "from": START + WARM * DAY, "use": rule, "file": os.path.join(HERE, FILES[rule.get("rule", "four")])}  # fmt: skip
    run = subprocess.run([rc.node_path.node(), "-e", ASK], input=json.dumps(ask), capture_output=True, text=True, check=True, creationflags=rc.no_window.flags(0))  # fmt: skip
    out = []
    for o in json.loads(run.stdout):
        first = (o["t"] - START) // MIN
        last = ((o["t"] - START) // (7 * DAY) * 7 + 14) * 1440 if seed % 2 else len(rows)  # fmt: skip
        left = rows[first:last]
        if not left:
            continue
        times, e, s = [x[0] for x in left], o["order"]["entry"], o["order"]["stop"]
        for r in targets:
            order = {**o["order"], "target": e + r * (e - s)} if r else o["order"]
            got = rc.played(left, times, o["t"], o["dir"], o["price"], order, 0.01, o.get("until"))[0]  # fmt: skip
            got = fc.valued(got, order, o["dir"], left[-1][4])
            if got is not None:
                out.append((r, got))
    return out


def zero(walks):
    """walks: [[R, ...], ...] -> (trades, the mean, its error by whole walks)"""
    n = sum(map(len, walks))
    mean = sum(map(sum, walks)) / n
    return n, mean, math.sqrt(sum((sum(w) - mean * len(w)) ** 2 for w in walks)) / n


def main():
    flags = dict(x[2:].split("=", 1) for x in sys.argv[1:] if x.startswith("--"))
    count = next((int(x) for x in sys.argv[1:] if x.isdigit()), 48)
    rule = json.loads(flags.get("rule", '{"rule":"four","entry":"now","n":1}'))
    targets = [float(x) for x in flags.get("r", "0").split(",")]  # 0: the rule's own
    by = collections.defaultdict(list)
    with concurrent.futures.ProcessPoolExecutor(3) as pool:
        for got in pool.map(one, range(count), [rule] * count, [targets] * count):
            for r in targets:
                by[r].append([x for k, x in got if k == r])
    for r, walks in by.items():
        n, mean, error = zero(walks)
        name = f"{r:g}R" if r else "its own target"
        print(f"{name:<16}{n:>7} trades {mean:+.3f}R, error {error:.3f}: {'fair' if abs(mean) <= 0.03 else 'NOT within 0.03R of zero'}")  # fmt: skip


if __name__ == "__main__":
    main()
