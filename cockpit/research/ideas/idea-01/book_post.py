"""Idea 1's current book (docs/ideas/idea-01/rules.md, B5 since 2026-11-08 19:05) for the Cockpit's Backtest page. `findings()`
gives its trades, each named by its category with its period beside. The page gets every idea's book in one import through
cockpit/research/ideas/lib/post_books.py (an import replaces its source, so one idea alone must never post).

    python cockpit/research/ideas/idea-01/book_post.py           counts only
"""

import datetime as dt
import json
import os
import sys
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import strict  # noqa: E402

sys.path.insert(0, os.path.join(HERE, "..", "lib"))
from post_books import price  # noqa: E402

BERLIN = ZoneInfo("Europe/Berlin")
NEW_YORK = ZoneInfo("America/New_York")
SETS = {
    "unseen": "2019 to 2021",
    "learning": "2022 to 2025",
    "sealed": "Nov 2025 to Nov 2026",
}
WORDS = {
    "G1": "Idea 1, 15m reversal: the 15m change of character within 60 min of the touch, at its close, stop half the sweep, 2R",
    "C5": "Idea 1, continuation after a fake move: the first 5m close beyond, stop 1 ATR past the far side, 2R, skips",
    "RVMK": "Idea 1, 5m reversal after a retrace first, the daily with it: at the 5m change of character's close, the nearest level",
    "CX2 absorption": "Idea 1, continuation after absorption at the touch: the first 5m close beyond, stop 1 ATR past the far side, 2R",
    "RVM": "Idea 1, 5m reversal on every touch, not in the book: at the 5m change of character's close, stop a quarter ATR past the sweep, the nearest level",
    # phase 8 round 13, confirmed on the strict player (rules.md 2026-11-08 18:08): the fake move family at 1.2R
    "K1-5c": "Idea 1, fake move continuation: London moved the other way first, the first 5m close beyond, stop 1 ATR past the far side, 1.2R, skips",
    "K1-15c": "Idea 1, fake move continuation: London moved the other way first, the first 15m close beyond, stop 1 ATR past the far side, 1.2R, skips",
    "K1-5b": "Idea 1, fake move continuation: London moved the other way first, the first 5m break with the push, stop 1 ATR past the far side, 1.2R, skips",
    "K1-15b": "Idea 1, fake move continuation: London moved the other way first, the first 15m break with the push, stop 1 ATR past the far side, 1.2R, skips",
    # phase 8 round 15 (rules.md 2026-11-08 18:29): the pullback reversal, every period above 0R
    "K2": "Idea 1, pullback reversal: London retraced first, the daily swing with the trade, at the 5m change of character's close, stop 0.25 ATR past the sweep, 1.2R",
    # phase 8 round 18 (rules.md 2026-11-08 19:05): the first 5m close beyond without the wide Asia skip, in the book B5
    "K1W-5c": "Idea 1, fake move continuation: London moved the other way first, the first 5m close beyond, stop 1 ATR past the far side, 1.2R, the coins skip only",
    "R5": "Idea 1, the 5m reversal, your style (not in the book, 48.5 percent, -0.04R over 2019 to 2026, shown for the last year): at the 5m change of character's close, stop 0.25 ATR past the sweep, 1R",
    # phase 8 round 19b (rules.md 2026-11-08 19:35): the trader's straight day trades, apart from the book
    # phase 8 round 17 (rules.md 2026-11-08 18:53): the 15m reversal on days that are not straight
    "K3": "Idea 1, 15m reversal off straight days: London moved the other way or pulled back first, the 15m change of character within 60 min, stop half the sweep, 2R",
    "S1": "Idea 1, straight day reversal like the trader's (not in the book, break even 2019 to 2026): 5m change of character, daily against, stop 0.1 ATR past the sweep, 1.5R",
}


# the chart's indicators each category's rules use (the Backtest chart shows only these, fixed): the sessions (the Asia box
# and its high and low, the level London takes) and, for the categories entered at a change of character, CHoCH / BOS
USES = {
    k: ["sessions", "breaks"]
    if k in ("K2", "K3", "R5", "S1", "G1", "RVM", "RVMK")
    else ["sessions"]
    for k in WORDS
}


def clock(ms):
    t = dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc)
    return f"{t.astimezone(BERLIN).strftime('%H:%M')} Berlin ({t.astimezone(NEW_YORK).strftime('%H:%M')} New York)"


def findings():
    out = []
    for set_, label in SETS.items():
        root = strict.data_root(set_)
        # the current book (B5, rules.md 2026-11-08 19:05), the trades it takes under their category names, and the
        # trader's straight day trades apart (S1, not in the book). The older books are left off: B5 replaces them
        with open(os.path.join(root, "play3-B5.jsonl"), encoding="utf-8") as f:
            rows = [json.loads(x) for x in f if x.strip()]
        # round 22 (rules.md 19:53): the plain 5m reversal at 1R, the trader's style, apart from the book: it finds 19 of the 23
        # locked winners by its own rule and sits just under 0R over 2019 to 2026
        # (the last year only, where the trader's Reviews trades are, so the book's own numbers stay readable on the page)
        if set_ == "sealed":
            with open(os.path.join(root, "play3-RVM10.jsonl"), encoding="utf-8") as f:
                rows += [
                    dict(json.loads(x), cat="R5")
                    for x in f
                    if x.strip() and json.loads(x).get("exit") in ("target", "stop")
                ]
        for t in rows:
            words = WORDS[t["cat"]]
            out.append(
                {
                    "id": f"idea-01|{t['cat'].replace(' ', '-')}|{set_}|{t['coin']}|{t['orderAt']}",
                    "coin": t["coin"],
                    "tf": "15m"
                    if t["cat"] in ("G1", "K3", "K1-15c", "K1-15b")
                    else "5m",
                    "side": t["side"],
                    "kz": "London",
                    "setup": f"{words} ({label})"[:300],
                    "orderAt": t["orderAt"],
                    "touchAt": t["alertAt"],
                    "entry": t["entry"],
                    "stop": t["stop"],
                    "target": t["target"],
                    "facts": [
                        {
                            "t": t["alertAt"],
                            "text": f"London reached an untouched Asia level at {clock(t['alertAt'])}",
                        },
                        {
                            "t": t["orderAt"],
                            "text": f"the order at {clock(t['orderAt'])}, entry {price(t['entry'])}, stop {price(t['stop'])}, target {price(t['target'])}",
                        },
                    ],
                    "result": {"exit": t["exit"], "R": t["R"], "at": t["exitAt"]},
                    "uses": USES[t["cat"]],
                }
            )
    return out


def main():
    by = {}
    for x in findings():
        by.setdefault(x["id"].split("|")[1], []).append(x)
    for k, v in by.items():
        w = sum(1 for x in v if x["result"]["exit"] == "target")
        print(f"{k}: {len(v)} trades, {w} won, {sum(x['result']['R'] for x in v):.1f}R")


if __name__ == "__main__":
    main()
