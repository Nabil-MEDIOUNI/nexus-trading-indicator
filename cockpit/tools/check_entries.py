"""D165, the trader: "the entry has to be accurately correct with the candles, a wick is enough ... stress tested": every system
trade checked against the stored candles.

  entry   the setups enter at the close of the confirmation candle: the 5m (or 15m) candle that ends at the order must close at
          the entry, and it must be a close past the last internal swing point the trade's way
  exit    from the order, the first 1m candle whose wick reaches the stop or the target ends it (both in one minute: the stop),
          the same rule as lab_store.outcome_from_minutes; the recorded exit must agree

    python cockpit/tools/check_entries.py [--source live|autopsy] [--sample 300] [--url http://127.0.0.1:8000]
"""

import argparse
import json
import random
import sys
import urllib.parse
import urllib.request

M = 60000
TF = {"5m": 5 * M, "15m": 15 * M}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", default="live")
    ap.add_argument("--sample", type=int, default=0)
    ap.add_argument("--url", default="http://127.0.0.1:8000")
    ap.add_argument(
        "--skip-archived", action="store_true"
    )  # D166: the trades the system runs now (the self-check)
    a = ap.parse_args()
    get = lambda p: json.load(urllib.request.urlopen(a.url + p, timeout=120))  # noqa: E731
    rows = [
        f
        for f in get("/api/lab/findings?archived=1")["findings"]
        if f.get("source") == a.source
        and f.get("entry")
        and not (a.skip_archived and f.get("archived"))
    ]
    if a.sample and len(rows) > a.sample:
        random.seed(7)
        rows = random.sample(rows, a.sample)
    bad_entry, bad_exit, checked, open_ = [], [], 0, 0
    for f in rows:
        ms = TF.get(f.get("tf"), 5 * M)
        q = urllib.parse.urlencode(
            {
                "coin": f["coin"],
                "tf": f.get("tf") or "5m",
                "from": f["orderAt"] - ms,
                "to": f["orderAt"] - ms,
                "forming": 0,
            }
        )
        c = [
            b
            if isinstance(b, dict)
            else {"time": b[0], "open": b[1], "high": b[2], "low": b[3], "close": b[4]}
            for b in (get("/api/candles?" + q).get("candles") or [])
        ]
        bar = next((b for b in c if b["time"] == f["orderAt"] - ms), None)
        # D179: a limit entry stands at the middle of the turn, past the close the trade's way back (a short above it, a long
        # under it), and fills when a wick reaches it after the order (the server's settle and the detector read it the same way)
        limit = (
            "limit entry" in str(f.get("setup") or "")
            or "|london|"
            in f["id"]  # the London setup's entry is a limit order too (D173)
            or (f.get("live") or {}).get("state") == "entry"
        )
        if bar is None:
            bad_entry.append((f["id"], "no candle ending at the order"))
        elif limit:
            side = f.get("side") or 0
            if side * (bar["close"] - f["entry"]) < -1e-9 * abs(f["entry"]):
                bad_entry.append(
                    (
                        f["id"],
                        f"limit entry {f['entry']} on the wrong side of the close {bar['close']}",
                    )
                )
            elif (f.get("live") or {}).get("state") in ("active", "closed"):
                since = int((f.get("live") or {}).get("since") or f["orderAt"])
                q2 = urllib.parse.urlencode(
                    {
                        "coin": f["coin"],
                        "tf": "1m",
                        "from": f["orderAt"],
                        # the detector fills on 5m candles (since is that 5m candle); a closed one, up to its exit
                        "to": int(
                            (f.get("result") or {}).get("at") or since + 5 * M - M // 5
                        ),
                        "forming": 0,
                    }
                )
                mins = [
                    b
                    if isinstance(b, dict)
                    else {"time": b[0], "high": b[2], "low": b[3]}
                    for b in (get("/api/candles?" + q2).get("candles") or [])
                ]
                reach = [
                    b
                    for b in mins
                    if (
                        b["high"] >= f["entry"]
                        if side == -1
                        else b["low"] <= f["entry"]
                    )
                ]
                if not reach:
                    bad_entry.append(
                        (
                            f["id"],
                            f"limit entry {f['entry']} in the trade but no minute from the order reached it",
                        )
                    )
                elif (f.get("live") or {}).get("state") == "active" and not (
                    since <= reach[0]["time"] < since + 5 * M
                ):  # a closed trade from before D179 keeps its order minute as since
                    bad_entry.append(
                        (
                            f["id"],
                            f"limit entry filled at {reach[0]['time']} but the trade says since {since}",
                        )
                    )
        elif abs(bar["close"] - f["entry"]) > 1e-9 * max(1, abs(f["entry"])):
            bad_entry.append(
                (f["id"], f"entry {f['entry']} but the candle closed {bar['close']}")
            )
        chk = get("/api/lab/findings/check?id=" + urllib.parse.quote(f["id"]))
        checked += 1
        r = f.get("result") or {}
        if not r.get("exit"):
            open_ += 1
            if chk.get("checked") and chk.get("exit"):
                bad_exit.append(
                    (
                        f["id"],
                        f"still open but the minutes say {chk['exit']} at {chk.get('at')}",
                    )
                )
        elif chk.get("checked") and chk.get("exit") != r.get("exit"):
            bad_exit.append(
                (
                    f["id"],
                    f"recorded {r.get('exit')}, the minutes say {chk.get('exit')}",
                )
            )
    print(
        json.dumps(
            {
                "source": a.source,
                "trades": len(rows),
                "open": open_,
                "entry_wrong": len(bad_entry),
                "exit_wrong": len(bad_exit),
            }
        )
    )
    for x in (bad_entry + bad_exit)[:20]:
        print("  ", x)
    sys.exit(1 if bad_entry or bad_exit else 0)


if __name__ == "__main__":
    main()
