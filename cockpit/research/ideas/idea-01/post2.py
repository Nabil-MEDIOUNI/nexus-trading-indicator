"""Idea 1's phase 2 and 3 setups to the Cockpit's Backtest page (docs/ideas/idea-01/prompt.md section 7, "When phase 2 is done"): the
reversal G1 and the continuation C1, their play_strict trades from judge.py on 2019 to 2026 (the unseen years, the search
years and the year read in step 7, labelled), one import of source "autopsy". It replaces the phase 1 import. Nothing to
the Reviews page, nothing to the detector.

    python cockpit/research/ideas/idea-01/post2.py           counts only
    python cockpit/research/ideas/idea-01/post2.py --post    one write to the server on 1111
"""

import argparse
import datetime as dt
import json
import os
import sys
import urllib.request
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import strict  # noqa: E402

BERLIN = ZoneInfo("Europe/Berlin")
NEW_YORK = ZoneInfo("America/New_York")
SETS = {
    "unseen": "2019 to 2021",
    "learning": "2022 to 2025",
    "sealed": "Nov 2025 to Nov 2026",
}
SETUPS = {
    "G1": (
        "G",
        "Idea 1 reversal G1: London touches an untouched Asia level, the 15m change of character against the sweep"
        " within 60 minutes, a market at its close, the stop at half the sweep, 2R",
    ),
    # phase 3 (2026-11-08 10:41): C5 replaces C1, whose trades closed within minutes, read from play3.py
    "C5": (
        "play3",
        "Idea 1 continuation C5: after a fake move, a market at the first 5m close beyond the Asia level, the"
        " stop 1 ATR (15m) past the far side, 2R. Skipped with 4 or more coins at the side, a wide Asia or a risk"
        " over 1 percent",
    ),
}


def clock(ms):
    t = dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc)
    return f"{t.astimezone(BERLIN).strftime('%H:%M')} Berlin ({t.astimezone(NEW_YORK).strftime('%H:%M')} New York)"


def lines(p):
    with open(p, encoding="utf-8") as f:
        return [json.loads(x) for x in f if x.strip()]


def findings():
    out = []
    for set_, label in SETS.items():
        root = strict.data_root(set_)
        touch = {}
        for name in os.listdir(root):
            if name.startswith("cases-") and name.endswith(".jsonl"):
                for c in lines(os.path.join(root, name)):
                    touch[(c["coin"], c["day"])] = (c["touchAt"], c["side"])
        for setup, (group, words) in SETUPS.items():
            src = (
                f"play3-{setup}.jsonl"
                if group == "play3"
                else f"judge-{group}-trades.jsonl"
            )
            for t in lines(os.path.join(root, src)):
                if group == "play3":
                    if t["exit"] not in ("target", "stop"):
                        continue
                    t = {
                        **t,
                        "closeAt": t["orderAt"],
                        "at": t["exitAt"],
                        "finalists": [setup],
                    }
                if setup not in t["finalists"]:
                    continue
                touch_at, lv = touch[(t["coin"], t["day"])]
                what = (
                    "the 15m change of character against the sweep closed"
                    if group == "G"
                    else "the first 5m close beyond the level"
                )
                item = {
                    "id": f"idea-01|{setup}|{set_}|{t['coin']}|{t['closeAt']}",
                    "coin": t["coin"],
                    "tf": "15m" if group == "G" else "5m",
                    "side": t["side"],
                    "kz": "London",
                    "setup": f"{words} ({label})",
                    "orderAt": t["closeAt"],
                    "touchAt": touch_at,
                    "entry": t["entry"],
                    "stop": t["stop"],
                    "target": t["target"],
                    "facts": [
                        {
                            "t": touch_at,
                            "text": f"London reached the Asia {lv} at {clock(touch_at)}, both Asia levels untouched until London",
                        },
                        {
                            "t": t["closeAt"],
                            "text": f"{what} at {clock(t['closeAt'])}, a market at {round(t['entry'], 10)}, the stop {round(t['stop'], 10)}, the target {round(t['target'], 10)} (2R)",
                        },
                    ],
                }
                if t["exit"] in ("target", "stop") and t.get("R") is not None:
                    item["result"] = {"exit": t["exit"], "R": t["R"], "at": t["at"]}
                out.append(item)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--post", action="store_true")
    ap.add_argument("--port", type=int, default=1111)
    a = ap.parse_args()
    items = findings()
    for setup in SETUPS:
        for set_ in SETS:
            mine = [x for x in items if x["id"].startswith(f"idea-01|{setup}|{set_}|")]
            done = [x for x in mine if "result" in x]
            won = sum(1 for x in done if x["result"]["exit"] == "target")
            total = sum(x["result"]["R"] for x in done)
            print(
                f"{setup} {set_}: {len(mine)} trades, {won} won, {total:.1f}R",
                flush=True,
            )
    if a.post:
        req = urllib.request.Request(
            f"http://localhost:{a.port}/api/lab/findings/import",
            json.dumps({"source": "autopsy", "findings": items}).encode("utf8"),
            {"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=300) as r:
            print("imported:", json.loads(r.read().decode("utf8")))


if __name__ == "__main__":
    main()
