"""Item s3.2, a side check: two machine columns recomputed from the Kraken 1m history.

For the 60 first moments of the chart reader (reader/s32-key.json), from the history opened
read only:

- the EMA channel (EMA 8 and EMA 14 of the closes) at the last closed 1H and 15m candle,
  traded candles only, against ema_1h and ema_15m (questions q04 and q05)
- the last closed 5m candle's volume against the mean of the 20 traded candles before it,
  against vol (question q12)

It tells a reader's misreading from a machine column that differs from the candles.

    python -I cockpit/research/autopsy/09_concepts/03_reader/s32_history.py
      -> reader/s32-history.json

Round 2: `--round b` reads reader/s32b-key.json and writes reader/s32b-history.json.
"""

import json
import os
import sqlite3
import sys
from pathlib import Path

LOCAL = Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local"))
ROOT = LOCAL / "nexus-cockpit"
READER = ROOT / "research" / "concepts" / "reader"
NAME = {1: "up", -1: "down", 0: "mixed"}
M5, M15, H1 = 300_000, 900_000, 3_600_000


def ema(xs: list[float], n: int) -> float:
    a = 2 / (n + 1)
    e = sum(xs[:n]) / n
    for x in xs[n:]:
        e = a * x + (1 - a) * e
    return e


def bars(db, coin: str, t: int, ms: int, span: int) -> dict:
    """Closed candles of ms before t, traded ones only: start -> [close, volume]."""
    out: dict = {}
    q = "select t, c, v from m1 where pair=? and t>=? and t<? order by t"
    for tm, c, v in db.execute(q, (coin, t - span * ms, t)):
        s = tm - tm % ms
        b = out.setdefault(s, [c, 0.0])
        b[0] = c
        b[1] += v
    return {s: b for s, b in out.items() if s + ms <= t}


def ema_state(db, coin: str, t: int, ms: int) -> dict:
    b = bars(db, coin, t, ms, 900)
    closes = [b[s][0] for s in sorted(b)]
    f, s_, c = ema(closes, 8), ema(closes, 14), closes[-1]
    up = f > s_ and c > f and c > s_
    down = f < s_ and c < f and c < s_
    return {"state": 1 if up else -1 if down else 0, "fast": f, "slow": s_, "close": c}


def vol_state(db, coin: str, t: int) -> dict:
    b = bars(db, coin, t, M5, 300)
    s = sorted(b)
    last, before = b[s[-1]][1], [b[k][1] for k in s[-21:-1]]
    ratio = last / (sum(before) / len(before)) if sum(before) > 0 else None
    return {
        "state": None if ratio is None else int(ratio > 1.5),
        "ratio": ratio,
        "lastStart": s[-1],
    }


def main() -> int:
    stem = "s32b" if "--round" in sys.argv and sys.argv[-1] == "b" else "s32"
    key = json.loads((READER / f"{stem}-key.json").read_text(encoding="utf8"))["ids"]
    path = (ROOT / "kraken-history.sqlite").as_posix()
    db = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    rows, tally = {}, {"ema_1h": [0, 0], "ema_15m": [0, 0], "vol": [0, 0]}
    for rid in sorted(key):
        k = key[rid]
        if k["repeat"]:
            continue
        m = k["machine"]
        r = {
            "coin": k["coin"],
            "berlin": k["berlin"],
            "ema_1h": ema_state(db, k["coin"], k["at"], H1),
            "ema_15m": ema_state(db, k["coin"], k["at"], M15),
            "vol": vol_state(db, k["coin"], k["at"]),
        }
        for col in tally:
            same = r[col]["state"] == m.get(col)
            r[col]["machine"] = m.get(col)
            r[col]["same"] = same
            tally[col][0] += same
            tally[col][1] += 1
        rows[rid] = r
    out = {
        "item": "s3.2",
        "note": "machine columns recomputed from the Kraken 1m history, traded candles only",
        "tally": {c: {"same": a, "of": b} for c, (a, b) in tally.items()},
        "differ": {
            rid: [c for c in tally if not r[c]["same"]]
            for rid, r in rows.items()
            if not all(r[c]["same"] for c in tally)
        },
        "rows": rows,
    }
    (READER / f"{stem}-history.json").write_text(
        json.dumps(out, indent=1), encoding="utf8"
    )
    print(json.dumps(out["tally"]), json.dumps(out["differ"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
