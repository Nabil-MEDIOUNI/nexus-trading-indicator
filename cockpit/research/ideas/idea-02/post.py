"""Idea 2's setups A and B to the Cockpit's Backtest page (IDEA_02_PROMPT.md section 5 D): the strict player's trades of both
setups, the learning years and the sealed year, one import of source "autopsy" (an import replaces that source's untouched
findings, so everything goes in one). Nothing to the Reviews page.

    python cockpit/research/ideas/idea-02/post.py           counts only
    python cockpit/research/ideas/idea-02/post.py --post    one write to the server on 1111
"""

import argparse
import datetime as dt
import json
import os
import sys
import urllib.request
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "lib"))
import candles as CD  # noqa: E402

BERLIN = ZoneInfo("Europe/Berlin")
NEW_YORK = ZoneInfo("America/New_York")
WORDS = {
    "A": "Idea 2, setup A (failed the sealed year): 60 minutes after London touched an untouched Asia level, price still beyond, fade it, stop beyond the extreme, 2R",
    "C": "Idea 2, setup C (the trader's reading, being forward tested): the 1H swing with the break, the 5m RSI under 60, the first 15m close beyond the Asia level, stop 0.1 Asia range inside, 2R",
    "B": "Idea 2, setup B (failed the sealed year): quiet Asia, the 1H not stretched, the first 15m close beyond the Asia level, stop 0.1 Asia range inside, 2R",
}
SETS = {
    "discovery": "learning years",
    "heldout": "sealed year",
    "early": "2019 to 2022, unseen",
    "late": "since April 2026, unseen",
}


def clock(ms):
    t = dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc)
    return f"{t.astimezone(BERLIN).strftime('%H:%M')} Berlin ({t.astimezone(NEW_YORK).strftime('%H:%M')} New York)"


def findings():
    out = []
    for set_, label in SETS.items():
        folder = CD.data_home.data_home("idea-02", set_)
        for name in ("A", "B", "C"):
            p = os.path.join(folder, f"setup-{name}-trades.jsonl")
            if not os.path.exists(p):
                continue
            with open(p, encoding="utf-8") as f:
                for line in f:
                    t = json.loads(line)
                    x = t["strict"]["sys"]
                    lv = "high" if t["side"] == "high" else "low"
                    item = {
                        "id": f"idea-02|setup{name}|{set_}|{t['coin']}|{t['touchAt']}",
                        "coin": t["coin"],
                        "tf": "5m",
                        "side": t["dir"],
                        "kz": "London",
                        "setup": f"{WORDS[name]} ({label})",
                        "orderAt": t["fillAt"],
                        "touchAt": t["touchAt"],
                        "entry": t["fill"],
                        "stop": t["stop"],
                        "target": t["target"],
                        "facts": [
                            {
                                "t": t["touchAt"],
                                "text": f"London reached the Asia {lv} at {clock(t['touchAt'])}, both Asia levels untouched until London",
                            },
                            {
                                "t": t["fillAt"],
                                "text": f"the market at {clock(t['fillAt'])}, the stop {round(t['stop'], 10)}, the target {round(t['target'], 10)} (2R)",
                            },
                        ],
                    }
                    if x and x["exit"] in ("target", "stop") and x.get("R") is not None:
                        item["result"] = {"exit": x["exit"], "R": x["R"], "at": x["at"]}
                    out.append(item)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--post", action="store_true")
    ap.add_argument("--port", type=int, default=1111)
    a = ap.parse_args()
    items = findings()
    for name in ("A", "B", "C"):
        for set_ in SETS:
            mine = [
                x for x in items if x["id"].startswith(f"idea-02|setup{name}|{set_}|")
            ]
            won = sum(
                1 for x in mine if (x.get("result") or {}).get("exit") == "target"
            )
            print(f"setup {name} {set_}: {len(mine)} trades, {won} won")
    if a.post:
        req = urllib.request.Request(
            f"http://localhost:{a.port}/api/lab/findings/import",
            json.dumps({"source": "autopsy", "findings": items}).encode("utf8"),
            {"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=120) as r:
            print("imported:", json.loads(r.read().decode("utf8")))


if __name__ == "__main__":
    main()
