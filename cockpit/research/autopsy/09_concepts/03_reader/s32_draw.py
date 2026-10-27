"""Item s3.2, part one: the moments for the chart reader (00_program.md 0.1 and 0.2).

Draws 60 touches of the learning years (seed 20261027) over the 15 coins, the four
learning years and the ten windows, the moment being the touch minute, and 10 of them
again (seed 20261028) as repeats with new ids. The 70 ids r01 to r70 are shuffled so
an id says nothing. Writes, under %LOCALAPPDATA%/nexus-cockpit/research/concepts/reader:

- s32-moments.json  the list shoot.js reads ({id, coin, at})
- s32-key.json      the id to coin, minute, touch and repeat (never shown to a reader),
                    with the machine's reading (reading.js) of every touch drawn
- s32-levels.json   per id the touched level's name and price and the two prices 1.5R away
                    from it (beyond and back, rules.md 2026-10-27 04:25 point 3), all a
                    reader may know

    python -I cockpit/research/autopsy/09_concepts/03_reader/s32_draw.py

Round 2 (item s3.2-r2, rules.md 2026-10-27 04:25) draws new moments from another build with
a new seed, ids m01 to m70 apart from the question ids, files s32b-*.json, and leaves out
the touches round 1 drew:

    python -I .../s32_draw.py --seed 20261029 --dir <build>/learning --name s32b --prefix m
        --exclude <reader>/s32-key.json
"""

import argparse
import json
import os
import random
import sys
from datetime import UTC, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import numpy as np

SEED = 20261027
COINS = [
    "BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO",
    "BNB", "DOT", "JUP", "ATOM", "CRV", "LINK", "JTO",
]  # fmt: skip
YEARS = ["2022-04-25", "2023-04-25", "2024-04-25", "2025-04-25", "2026-04-25"]
WINDOWS = {
    1: "Asia", 2: "Gap", 3: "London", 4: "AfterLondon", 5: "NYAM",
    6: "BeforeLunch", 7: "Lunch", 8: "BeforePM", 9: "NYPM", 10: "AfterPM",
}  # fmt: skip
N_MOMENTS = 60
N_REPEATS = 10
PER_COIN = N_MOMENTS // len(COINS)
EXTRA_PER_YEAR = N_MOMENTS // (len(YEARS) - 1) - len(WINDOWS)
BERLIN = ZoneInfo("Europe/Berlin")
NEW_YORK = ZoneInfo("America/New_York")

LOCAL = Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local"))
ROOT = LOCAL / "nexus-cockpit" / "research" / "concepts"
OUT = ROOT / "reader"


def learning_dir(given: str | None = None) -> Path:
    """The learning set's folder: the one given, else the v35 build's when a rebuild moved it."""
    if given:
        d = Path(given)
        if (d / "events-BTC.jsonl").exists() and (d / "reading-BTC.json").exists():
            return d
        sys.exit(f"{d}: no events and reading files")
    for name in ("v35-build/learning", "v35-build", "learning"):
        d = ROOT / name
        if (d / "events-BTC.jsonl").exists() and (d / "reading-BTC.json").exists():
            return d
    sys.exit("no learning set with events and reading files")


def ms_of(day: str) -> int:
    return int(datetime.fromisoformat(day).replace(tzinfo=UTC).timestamp() * 1000)


YEAR_MS = [ms_of(d) for d in YEARS]


def year_of(t: int) -> int | None:
    for k in range(len(YEAR_MS) - 1):
        if YEAR_MS[k] <= t < YEAR_MS[k + 1]:
            return k + 1
    return None


def load_touches(d: Path, coin: str) -> list[dict]:
    """Every touch event of a coin in file order: list index i is reading row i."""
    out = []
    with open(d / f"events-{coin}.jsonl", encoding="utf8") as f:
        for line in f:
            if '"kind":"touch"' not in line:
                continue
            e = json.loads(line)
            if e.get("kind") != "touch":
                continue
            out.append(
                {
                    "i": len(out),
                    "t": e["tTouch"],
                    "w": e["w"],
                    "key": e["key"],
                    "day": e["day"],
                    "level": e["level"],
                    "name": e["name"],
                    "price": e["price"],
                    "side": e["side"],
                    "rel": e.get("rel"),
                    "minIntoWindow": e.get("minIntoWindow"),
                }
            )
    return out


def value(v: float) -> int | float | None:
    """A reading cell for the key: null for NaN, a whole state as an integer."""
    if np.isnan(v):
        return None
    f = float(v)
    return int(f) if f.is_integer() else round(f, 6)


def clock(t: int) -> dict:
    u = datetime.fromtimestamp(t / 1000, UTC)
    return {
        "utc": u.strftime("%Y-%m-%d %H:%M"),
        "berlin": u.astimezone(BERLIN).strftime("%Y-%m-%d %H:%M"),
        "newYork": u.astimezone(NEW_YORK).strftime("%Y-%m-%d %H:%M"),
    }


def reach_prices(price: float, side: int, rtyp: float | None) -> dict:
    """The prices 1.5R beyond the level (above a high, below a low) and back from it.

    reading.js: reach = L * 1.5 * rTyp / 100, the continuation side runs to L + side * reach.
    """
    if rtyp is None or not np.isfinite(rtyp):
        return {"beyond15R": None, "back15R": None, "r15Pct": None}
    reach = price * 1.5 * rtyp / 100
    sig = lambda x: float(f"{x:.6g}")  # noqa: E731
    return {
        "beyond15R": sig(price + side * reach),
        "back15R": sig(price - side * reach),
        "r15Pct": round(1.5 * rtyp, 4),
    }


def draw(cells: dict, rng: random.Random) -> list[dict]:
    """60 (coin, year, window) picks: every year holds every window, each coin 4."""
    slots = []
    for y in range(1, len(YEARS)):
        ws = list(WINDOWS)
        slots += [(y, w) for w in ws]
        slots += [(y, w) for w in rng.sample(ws, EXTRA_PER_YEAR)]
    rng.shuffle(slots)
    left = dict.fromkeys(COINS, PER_COIN)
    picks = []
    for y, w in slots:
        able = [c for c in COINS if cells.get((c, y, w))]
        best = [c for c in able if left[c] == max(left[c2] for c2 in able)]
        coin = rng.choice(best)
        left[coin] -= 1
        pool = [x for x in cells[(coin, y, w)] if x["t"] not in {p["t"] for p in picks}]
        picks.append({"coin": coin, "year": y, **rng.choice(pool)})
    return picks


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int, default=SEED)
    ap.add_argument("--dir", default=None, help="the learning folder to draw from")
    ap.add_argument("--name", default="s32", help="the file stem: <name>-key.json")
    ap.add_argument("--prefix", default="r", help="the id letter")
    ap.add_argument("--exclude", default=None, help="a key whose touches are left out")
    a = ap.parse_args(argv)
    seed = a.seed
    d = learning_dir(a.dir)
    rng = random.Random(seed)
    touches, reading, cols = {}, {}, None
    for coin in COINS:
        touches[coin] = load_touches(d, coin)
        meta = json.loads((d / f"reading-{coin}.json").read_text(encoding="utf8"))
        cols = meta["cols"]
        if meta["n"] != len(touches[coin]):
            sys.exit(f"{coin}: {len(touches[coin])} touches, {meta['n']} reading rows")
        raw = np.fromfile(d / f"reading-{coin}.f32", dtype="<f4")
        reading[coin] = raw.reshape(meta["n"], len(cols))
        print(f"{coin}: {len(touches[coin])} touches", flush=True)
    drawn_before: set = set()
    if a.exclude:
        old = json.loads(Path(a.exclude).read_text(encoding="utf8"))["ids"]
        drawn_before = {(v["coin"], v["at"]) for v in old.values()}
    cells: dict = {}
    for coin, rows in touches.items():
        for x in rows:
            y = year_of(x["t"])
            if (coin, x["t"]) in drawn_before:
                continue
            if y is not None and x["t"] % 60000 == 0:
                cells.setdefault((coin, y, x["w"]), []).append(x)
    picks = draw(cells, rng)
    repeats = random.Random(seed + 1).sample(range(N_MOMENTS), N_REPEATS)
    shots = [(k, None) for k in range(N_MOMENTS)] + [(k, k) for k in repeats]
    rng.shuffle(shots)
    ids = [f"{a.prefix}{n:02d}" for n in range(1, len(shots) + 1)]
    first = {}
    for rid, (k, rep) in zip(ids, shots, strict=True):
        if rep is None:
            first[k] = rid
    key, moments, levels = {}, [], {}
    for rid, (k, rep) in zip(ids, shots, strict=True):
        p = picks[k]
        row = reading[p["coin"]][p["i"]]
        machine = {c: value(v) for c, v in zip(cols, row, strict=True)}
        key[rid] = {
            "coin": p["coin"],
            "at": p["t"],
            **clock(p["t"]),
            "touchIndex": p["i"],
            "levelId": p["level"],
            "name": p["name"],
            "price": p["price"],
            "side": p["side"],
            "w": p["w"],
            "window": p["key"],
            "day": p["day"],
            "rel": p["rel"],
            "minIntoWindow": p["minIntoWindow"],
            "year": p["year"],
            "draw": k,
            "repeat": rep is not None,
            "repeatOf": first[k] if rep is not None else None,
            "machine": machine,
        }
        moments.append({"id": rid, "coin": p["coin"], "at": p["t"]})
        levels[rid] = {
            "level": p["name"],
            "price": p["price"],
            **reach_prices(p["price"], p["side"], machine.get("rTyp")),
        }
    OUT.mkdir(parents=True, exist_ok=True)
    head = {
        "item": "s3.2" if a.name == "s32" else f"s3.2 ({a.name})",
        "written": datetime.now(UTC).strftime("%Y-%m-%dT%H:%MZ"),
        "seed": seed,
        "repeatSeed": seed + 1,
        "source": str(d),
        "excluded": a.exclude,
        "note": "never shown to a reader",
    }
    (OUT / f"{a.name}-key.json").write_text(
        json.dumps({**head, "ids": key}, indent=1), encoding="utf8"
    )
    (OUT / f"{a.name}-moments.json").write_text(
        json.dumps(moments, indent=1), encoding="utf8"
    )
    lv = {
        "note": "all a reader may know: the touched level, its price, the prices 1.5R beyond"
        " the level (above a high, below a low) and back from it",
        **levels,
    }
    (OUT / f"{a.name}-levels.json").write_text(
        json.dumps(lv, indent=1), encoding="utf8"
    )
    by = lambda f: sorted({str(f(picks[k])) for k in range(N_MOMENTS)})  # noqa: E731
    print("coins", len(by(lambda p: p["coin"])), "years", by(lambda p: p["year"]))
    print("windows", by(lambda p: p["w"]), "moments", len(moments))
    rt = np.concatenate([r[:, cols.index("rTyp")] for r in reading.values()])
    q = np.nanpercentile(1.5 * rt, [25, 50, 75])
    print("1.5R in percent of the level, quartiles", q.round(3).tolist())
    return 0


if __name__ == "__main__":
    sys.exit(main())
