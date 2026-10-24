"""D179: every level take of the four years in a compact cache, for the best trade study (best_trade.py).

From the take rows of session-edge2 (every take, the ones that never turned too): the coin, the pair, the side taken, the
window's start and end, the take's minute and each kind's turn on the 5m and the 15m. One file per coin:

    python cockpit/research/autopsy/06_picks/takes.py [COIN ...]

Out: %LOCALAPPDATA%/nexus-cockpit/research/picks/takes-<COIN>.json (lists: pair, first, start, end, touchAt, rev5, rev15,
cont5, cont15)."""

import json
import os
import sys

ROOT = os.path.join(
    os.environ.get("LOCALAPPDATA") or os.path.expanduser("~"),
    "nexus-cockpit",
    "research",
)
ROWS = os.path.join(ROOT, "session-edge2", "v5")
OUT = os.path.join(ROOT, "picks")
Y0, Y4 = 1666310400000, 1792540800000  # the base's four years (baseL meta from and to)
COINS = "BTC ETH SOL XRP DOGE LTC ADA ALGO BNB DOT JUP ATOM CRV LINK JTO".split()


def turn(x, kind, conf):
    k = ((x.get("k") or {}).get(kind) or {}).get("T") or {}
    return k.get(conf)


def run(coin):
    src = os.path.join(ROWS, f"rows-{coin}.jsonl")
    if not os.path.exists(src):
        return 0
    out = []
    with open(src, encoding="utf-8") as fh:
        for line in fh:
            i = line.find('"start":')
            st = int(line[i + 8 : line.index(",", i)])
            if st < Y0 or st >= Y4:
                continue
            x = json.loads(line)
            if not x.get("first") or not x.get("touchAt"):
                continue
            out.append(
                [
                    x["pair"],
                    x["first"],
                    x["start"],
                    x.get("end"),
                    x["touchAt"],
                    turn(x, "rev", "c5"),
                    turn(x, "rev", "c15"),
                    turn(x, "cont", "c5"),
                    turn(x, "cont", "c15"),
                ]
            )
    os.makedirs(OUT, exist_ok=True)
    tmp = os.path.join(OUT, f"takes-{coin}.json.tmp")
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(out, fh)
    os.replace(tmp, os.path.join(OUT, f"takes-{coin}.json"))
    return len(out)


if __name__ == "__main__":
    for c in sys.argv[1:] or COINS:
        print(c, run(c), flush=True)
