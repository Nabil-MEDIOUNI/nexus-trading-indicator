"""D179: the last days of the forward test replayed through the trader's book, candle by candle, beside the research's own way
of choosing (trader_book.choose, first come, as best_trade.py plays it). At each 5 minute candle where trades entered while
the book's hands were free, the trade the book marks as taken must be the one choose() picks, and none may be taken while a
trade is open or the day is stopped.

    python cockpit/tools/book-replay.py [--days 7] [--url http://127.0.0.1:8000]

Reads the running server's live rows (the same the page reads); writes nothing.
"""

import argparse
import json
import os
import sys
import time
import urllib.request

sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "server")
)
import trader_book as TB  # noqa: E402

M5 = 300000


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=float, default=7)
    ap.add_argument("--url", default="http://127.0.0.1:8000")
    a = ap.parse_args()
    got = json.load(
        urllib.request.urlopen(a.url + "/api/lab/findings?live=1&brief=1", timeout=120)
    )
    rows = [
        f
        for f in got["findings"]
        if f.get("source") == "live" and not f.get("archived")
    ]
    cfg = json.load(urllib.request.urlopen(a.url + "/api/settings", timeout=30))[
        "settings"
    ]
    acc = cfg.get("account") or {}
    book_cfg = {
        "riskPct": float(cfg.get("riskPct") or 1),
        "dayBudgetPct": float(acc.get("dayBudgetPct") or 1),
        "brakeAtPct": -float(acc.get("brakePct") or 3),
        "floorPct": -float(acc.get("floorPct") or 6),
        "targetPct": float(acc.get("passPct") or 10),
        "maxOpen": int(acc.get("maxOpen") or 1),
    }
    now = int(time.time() * 1000)
    start = max(
        now - int(a.days * 86400000), int(acc.get("startAt") or 0)
    )  # the book counts from the account's first minute
    marks = {f["id"]: f["book"] for f in rows if f.get("book")}
    entered = sorted(
        (
            f
            for f in rows
            if f.get("entry")
            and isinstance(f.get("orderAt"), (int, float))
            and not f.get("folded")
            and f["orderAt"] >= start
        ),
        key=lambda f: f["orderAt"],
    )
    by_t = {}
    for f in entered:
        by_t.setdefault(f["orderAt"] - f["orderAt"] % M5, []).append(f)
    b = TB._Book(TB.settings(book_cfg), start)
    ok = bad = free = 0
    problems = []
    for t in sorted(by_t):
        group = by_t[t]
        s = b.state(t)
        taken = [f for f in group if (marks.get(f["id"]) or {}).get("book") is True]
        hands_free = not b.open and not (
            s["lost"] + s["risk"] > min(book_cfg["dayBudgetPct"], 3.0) + TB.EPS
        )
        if not hands_free:
            if taken and all(
                f["id"] not in {x["id"] for x, _, _ in b.open} for f in taken
            ):
                # a trade the page marks taken while this replay's book was busy: said, then followed as the page did
                problems.append(
                    f"{time.strftime('%a %H:%M', time.localtime(t / 1000))}: the page took {taken[0]['coin']} while this replay's book was busy"
                )
                bad += 1
            for f in taken:
                b.take(f, s["risk"])
            continue
        free += 1
        cands = [
            {"value": 0.0, "rank": (i,), "f": f, "t": t}
            for i, f in enumerate(
                sorted(group, key=lambda f: (f["orderAt"], str(f["id"])))
            )
        ]
        # the page's own rank decides ties inside one candle; choose() first come takes the first by that rank
        page_first = taken[0] if taken else None
        pick = TB.choose(cands, [], "A")
        if page_first is None:
            problems.append(
                f"{time.strftime('%a %H:%M', time.localtime(t / 1000))}: hands free, {len(group)} entered, the page took none"
            )
            bad += 1
            continue
        same_candle = pick and pick[1]["f"]["orderAt"] == page_first["orderAt"]
        if same_candle:
            ok += 1
        else:
            bad += 1
            problems.append(
                f"{time.strftime('%a %H:%M', time.localtime(t / 1000))}: the research takes {pick[1]['f']['coin']}, the page {page_first['coin']}"
            )
        b.take(page_first, s["risk"])
    print(
        json.dumps(
            {
                "days": a.days,
                "candles": len(by_t),
                "handsFree": free,
                "same": ok,
                "different": bad,
                "problems": problems[:20],
            },
            indent=1,
        )
    )
    return 0 if bad == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
