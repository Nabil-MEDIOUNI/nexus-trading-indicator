"""Idea 3's trader's trade to the Cockpit's Backtest page, asked by the trader on 2026-11-08 after the verdict: every trade
of the 5m reversal (entry at the line, stop at the sweep extreme, the nearest level of 1R or more, else 1.5R, London to
its close), the learning years and the sealed year, one import of source "autopsy". Each trade is played again by the
one strict player and must give the R that strict.py stored. Nothing to the Reviews page, nothing to the detector.

    python cockpit/research/ideas/idea-03/post.py           counts and the replay check only
    python cockpit/research/ideas/idea-03/post.py --post    one write to the server on 1111
"""

import argparse
import datetime as dt
import json
import os
import sys
import urllib.request
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.normpath(os.path.join(HERE, "..", "lib")))
sys.path.insert(0, HERE)
import candles  # noqa: E402
import strict  # noqa: E402

BERLIN = ZoneInfo("Europe/Berlin")
NEW_YORK = ZoneInfo("America/New_York")
KEY = "line|W0|1.0|level"
LABEL = {"learning": "learning years", "sealed": "sealed year"}
WORDS = (
    "Idea 3, the reversal: London touches an untouched Asia level, the first 5m change of character against the"
    " sweep, a limit at its line, the stop at the sweep extreme, the nearest level of 1R or more (else 1.5R)"
)


def clock(ms):
    t = dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc)
    return f"{t.astimezone(BERLIN).strftime('%H:%M')} Berlin ({t.astimezone(NEW_YORK).strftime('%H:%M')} New York)"


def fill_of(cd, side, line, frm, end):
    """The limit's fill as play_strict takes it: the first minute that trades through the line, at its open on a gap."""
    for t, o, h, lo, _c, _v in cd.after(frm):
        if t >= end:
            return None, None
        if (lo < line) if side == 1 else (h > line):
            gap = o < line if side == 1 else o > line
            return t, (o if gap else line)
    return None, None


def findings():
    out, mismatches = [], 0
    for set_ in ("learning", "sealed"):
        root = strict.data_root(set_)
        frm, to = (strict.ms(d) for d in strict.SETS[set_])
        recs = {}
        with open(os.path.join(root, "paths.jsonl"), encoding="utf-8") as f:
            for x in f:
                if x.strip():
                    r = json.loads(x)
                    if r["path"] == "5m":
                        recs[(r["coin"], r["day"])] = r
        db = candles.open_history()
        holes = candles.holes_of(db, frm - 2 * strict.DAY, to + 32 * strict.DAY)
        for coin in sorted({c for c, _d in recs}):
            name = os.path.join(root, f"strict-{coin}.jsonl")
            if not os.path.exists(name):
                continue
            cd = candles.Candles(
                db, coin, frm - 2 * strict.DAY, to + 32 * strict.DAY, holes
            )
            with open(name, encoding="utf-8") as f:
                for x in f:
                    s = json.loads(x)
                    res = s["res"].get(KEY)
                    if s["path"] != "5m" or not isinstance(res, dict):
                        continue
                    if res["exit"] not in ("target", "stop"):
                        continue
                    r = recs[(coin, s["day"])]
                    side, line, stop = r["side"], r["line"], r["extreme"]
                    risk = side * (line - stop)
                    tp, tr = strict.target_of(r, side, line, risk, "level")
                    got = strict.play_one(
                        cd, side, r["closeAt"], stop, tp, tr, line, r["londonEnd"]
                    )
                    if got.get("R") != res["R"] or got.get("exit") != res["exit"]:
                        mismatches += 1
                        continue
                    fill_at, fill = fill_of(
                        cd, side, line, r["closeAt"], r["londonEnd"]
                    )
                    target = (
                        tp
                        if tp is not None
                        else fill + side * tr * side * (fill - stop)
                    )
                    lv = "low" if side == 1 else "high"
                    out.append(
                        {
                            "id": f"idea-03|reversal|{set_}|{coin}|{r['touchAt']}",
                            "coin": coin,
                            "tf": "5m",
                            "side": side,
                            "kz": "London",
                            "setup": f"{WORDS} ({LABEL[set_]})",
                            "orderAt": fill_at,
                            "touchAt": r["touchAt"],
                            "entry": fill,
                            "stop": stop,
                            "target": target,
                            "facts": [
                                {
                                    "t": r["touchAt"],
                                    "text": f"London reached the Asia {lv} at {clock(r['touchAt'])}, both Asia levels untouched until London",
                                },
                                {
                                    "t": r["closeAt"],
                                    "text": f"the first 5m change of character against the sweep closed at {clock(r['closeAt'])}, its line {round(line, 10)}",
                                },
                                {
                                    "t": fill_at,
                                    "text": f"the limit filled at {clock(fill_at)} at {round(fill, 10)}, the stop {round(stop, 10)}, the target {round(target, 10)} ({round(tr, 2)}R)",
                                },
                            ],
                            "result": {
                                "exit": got["exit"],
                                "R": got["R"],
                                "at": got["at"],
                            },
                        }
                    )
            print(
                f"{set_} {coin}: {sum(1 for o in out if o['coin'] == coin and f'|{set_}|' in o['id'])} trades",
                flush=True,
            )
        db.close()
    return out, mismatches


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--post", action="store_true")
    ap.add_argument("--port", type=int, default=1111)
    a = ap.parse_args()
    items, mismatches = findings()
    for set_ in ("learning", "sealed"):
        mine = [x for x in items if f"|{set_}|" in x["id"]]
        won = sum(1 for x in mine if x["result"]["exit"] == "target")
        total = sum(x["result"]["R"] for x in mine)
        print(f"{set_}: {len(mine)} trades, {won} won, {total:.1f}R")
    print(f"replay against strict.py: {mismatches} differences")
    if a.post:
        if mismatches:
            raise SystemExit("not posted: the replay differs from strict.py")
        req = urllib.request.Request(
            f"http://localhost:{a.port}/api/lab/findings/import",
            json.dumps({"source": "autopsy", "findings": items}).encode("utf8"),
            {"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=300) as r:
            print("imported:", json.loads(r.read().decode("utf8")))


if __name__ == "__main__":
    main()
