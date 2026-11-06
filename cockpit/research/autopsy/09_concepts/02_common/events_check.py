"""The events table against the independent level calculator (item s3.5 of 09_concepts/00_program.md, section 0.2).

What: draws 30 coin days of a set (seed 20261026, a coin day counts when at least half of the 1,440 minutes of its
Nexus trading day, 20:00 New York the evening before to 20:00 New York, hold a 1m candle), runs
research/audit/check/second_calc.py levels() on each and compares its levels with the level and touch events of
02_common/events.js for the same coin and day: the price, the birth and the first touch minute, both ways.
The kinds both define: the Asia, London, New York AM and New York PM boxes (asia, london, nyam, nypm), the previous UTC
day (utcday against PDH and PDL), the six 4H candles of the day (h4 against P4HH and P4HL), the previous week (week
against PWH and PWL). Left out: the Lunch box (only the events hold it) and pday (only the calculator holds it).
The first touch: the calculator searches ten days, the events table reads a level only through its reading span
(events.md, what SPEC left open 2): a box to the close of After PM of its day (New York PM to the next Asia close), a
daily level for one period to the close of the window holding the period's end. The span is computed here on its own from
the New York wall clock, and the calculator's touch counts as expected only when it falls before the span ends.

Run:  python -I cockpit/research/autopsy/09_concepts/02_common/events_check.py <learning|validation|exam> [--n 30]
Writes %LOCALAPPDATA%/nexus-research/research/concepts/audit/events_check-<set>.json: the coin days drawn, the counts,
the shares both ways and every difference with both sides. Reads kraken-history.sqlite read only and the events-<coin>.jsonl
of the set. Test: python -m unittest discover -s cockpit/tests -p "test_concepts_events_check.py"
"""

import argparse
import json
import os
import random
import sys
import time as clock
from datetime import date, datetime, time, timedelta

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "..", "audit", "check"))
sys.path.insert(
    0,
    os.path.join(
        os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "..", "server"
    ),
)
import data_home  # noqa: E402  (the one home, NEXUS_BUILD sends the outputs to their build)
import second_calc as SC  # noqa: E402

SEED = 20261026
SETS = {
    "learning": ("2022-04-25", "2026-04-25"),
    "discovery": ("2022-04-25", "2024-04-25"),
    "confirmation": ("2024-04-25", "2026-04-25"),
    "validation": ("2020-07-01", "2022-04-25"),
    "exam": ("2019-01-01", "2020-07-01"),
}
ROOT = data_home.data_home("research", "concepts")
HOUR = 3_600_000
DAY = 24 * HOUR
# the calculator's kind base -> the events table's name
NAMES = {
    "asia": "Asia",
    "london": "London",
    "nyam": "NYAM",
    "nypm": "NYPM",
    "utcday": ("PDH", "PDL"),
    "h4": ("P4HH", "P4HL"),
    "week": ("PWH", "PWL"),
}
PERIOD = {"utcday": DAY, "h4": 4 * HOUR, "week": 7 * DAY}
# the window boundaries of the New York wall clock in minutes (SPEC section 1, the windows)
BOUNDS = [0, 120, 300, 570, 660, 720, 780, 810, 960, 1200, 1440]


def ev_name(kind):
    base, side = kind.rsplit("_", 1)
    n = NAMES[base]
    if isinstance(n, tuple):
        return n[0] if side == "high" else n[1]
    return f"{n} {side}"


def window_close_after(t):
    """The close of the New York window that holds the instant t."""
    w = datetime.fromtimestamp(t / 1000, SC.NY)
    m = w.hour * 60 + w.minute
    nxt = next(b for b in BOUNDS if b > m)
    d = w.date()
    if nxt == 1440:
        return SC.ny_ms(d + timedelta(days=1), time(0))
    return SC.ny_ms(d, time(nxt // 60, nxt % 60))


def span_end(lv, day):
    """The end of the reading span of a calculator level of trading day `day`."""
    base = lv["kind"].rsplit("_", 1)[0]
    if base in ("asia", "london", "nyam"):
        return SC.ny_ms(day, time(20, 0))
    if base == "nypm":
        return SC.ny_ms(day + timedelta(days=1), time(0))
    return window_close_after(lv["born_at"] + PERIOD[base] - 1)


def owned(e, day):
    """True when the events level e belongs to the calculator's trading day `day`."""
    name = e["name"]
    if e["levelKind"] == "kz":
        return e.get("ownerDay") == day.isoformat() and not name.startswith("Lunch")
    mid = SC.utc_midnight(day)
    if name in ("PDH", "PDL"):
        return e["born"] == mid
    if name in ("P4HH", "P4HL"):
        return mid <= e["ownerStart"] < mid + DAY
    if name in ("PWH", "PWL"):
        monday = day - timedelta(days=day.weekday())
        return e["ownerStart"] == SC.utc_midnight(monday - timedelta(days=7))
    return False


def compare(calc, evs, touches, day, stats=None):
    """calc: second_calc levels of one coin day. evs: the events levels owned by the day. touches: level id -> tTouch.
    Returns (matched, only_calc, only_events, diffs) where diffs lists every pair or single with its fields. stats, when
    given, counts the matched pairs by touch state (inside the span, after it, none in ten days), the pairs whose span end
    computed here equals the events' expire, and the pairs a compare without the span would call different."""
    by_key = {(e["name"], e["born"]): e for e in evs}
    used, diffs, matched = set(), [], 0
    for lv in calc:
        name = ev_name(lv["kind"])
        end = span_end(lv, day)
        t = lv["touched_at"]
        want = t if t is not None and t < end else None
        e = by_key.get((name, lv["born_at"]))
        row = {
            "name": name,
            "owner": lv["owner"],
            "calc": {
                "price": lv["price"],
                "born": lv["born_at"],
                "touch": t,
                "touch_in_span": want,
                "span_end": end,
            },
        }
        if e is None:
            row["why"] = "only in the calculator"
            diffs.append(row)
            continue
        used.add(id(e))
        got = touches.get(e["id"])
        row["events"] = {
            "id": e["id"],
            "price": e["price"],
            "born": e["born"],
            "touch": got,
            "expire": e["expire"],
        }
        if stats is not None:
            for k, v in (
                ("touched_in_span", want is not None),
                ("touched_after_span", t is not None and want is None),
                ("untouched_10_days", t is None),
                ("span_end_equals_expire", end == e["expire"]),
                ("raw_touch_differs", t != got),
            ):
                stats[k] = stats.get(k, 0) + int(v)
        bad = [
            k
            for k, a, b in (("price", lv["price"], e["price"]), ("touch", want, got))
            if a != b
        ]
        if bad:
            row["why"] = "differ: " + " and ".join(bad)
            diffs.append(row)
        else:
            matched += 1
    only_events = [e for e in evs if id(e) not in used]
    for e in only_events:
        diffs.append(
            {
                "name": e["name"],
                "events": {"id": e["id"], "price": e["price"], "born": e["born"]},
                "why": "only in the events",
            }
        )
    return matched, len(calc) - matched, len(evs) - matched, diffs


def draw(db, set_name, coins, n, rng):
    lo = date.fromisoformat(SETS[set_name][0]) + timedelta(days=9)
    hi = date.fromisoformat(SETS[set_name][1]) - timedelta(days=10)
    span = (hi - lo).days
    out, seen, tried = [], set(), 0
    while len(out) < n:
        tried += 1
        coin = rng.choice(coins)
        day = lo + timedelta(days=rng.randrange(span + 1))
        if (coin, day) in seen:
            continue
        seen.add((coin, day))
        t0, t1 = SC.ny_ms(day - timedelta(days=1), time(20)), SC.ny_ms(day, time(20))
        k = db.execute(
            "SELECT COUNT(*) FROM m1 WHERE pair=? AND t>=? AND t<?", (coin, t0, t1)
        ).fetchone()[0]
        if k * 2 >= (t1 - t0) // 60_000:
            out.append((coin, day, k))
    return out, tried


def read_events(path, days):
    """The level events owned by the drawn days and the touches of every level, from one coin's jsonl."""
    levels, touches = {d: [] for d in days}, {}
    lo = SC.utc_midnight(min(days)) - 10 * DAY
    hi = SC.utc_midnight(max(days)) + 2 * DAY
    with open(path, encoding="utf-8") as f:
        for line in f:
            if line.startswith('{"kind":"level"'):
                e = json.loads(line)
                if lo <= e["born"] < hi:
                    for d in days:
                        if owned(e, d):
                            levels[d].append(e)
            elif line.startswith('{"kind":"touch"'):
                e = json.loads(line)
                touches[e["level"]] = e["tTouch"]
    return levels, touches


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("set", choices=list(SETS))
    ap.add_argument("--n", type=int, default=30)
    a = ap.parse_args(argv)
    t_start = clock.time()
    rng = random.Random(f"{SEED}|{a.set}")
    d = os.path.join(ROOT, a.set)
    coins = []
    for c in sorted(os.listdir(d)):
        if c.startswith("events-") and c.endswith(".json"):
            with open(os.path.join(d, c), encoding="utf-8") as f:
                if json.load(f).get("events"):
                    coins.append(c[7:-5])
    db = SC.open_db()
    try:
        drawn, tried = draw(db, a.set, coins, a.n, rng)
        calc = {(c, dd): SC.levels(db, c, dd, days_after=10) for c, dd, _ in drawn}
    finally:
        db.close()
    days_of = {}
    for c, dd, _ in drawn:
        days_of.setdefault(c, []).append(dd)
    rows, tot = (
        [],
        {"calc": 0, "events": 0, "matched": 0, "only_calc": 0, "only_events": 0},
    )
    stats = {}
    for c, days in sorted(days_of.items()):
        levels, touches = read_events(os.path.join(d, f"events-{c}.jsonl"), days)
        for dd in days:
            cl = [lv for lv in calc[(c, dd)] if not lv["kind"].startswith("pday")]
            m, oc, oe, diffs = compare(cl, levels[dd], touches, dd, stats)
            tot["calc"] += len(cl)
            tot["events"] += len(levels[dd])
            tot["matched"] += m
            tot["only_calc"] += oc
            tot["only_events"] += oe
            minutes = next(k for cc, x, k in drawn if cc == c and x == dd)
            rows.append(
                {
                    "coin": c,
                    "day": dd.isoformat(),
                    "minutes": minutes,
                    "calc": len(cl),
                    "events": len(levels[dd]),
                    "matched": m,
                    "diffs": diffs,
                }
            )
    tot["share_calc_in_events"] = tot["matched"] / tot["calc"] if tot["calc"] else None
    tot["share_events_in_calc"] = (
        tot["matched"] / tot["events"] if tot["events"] else None
    )
    out = {
        "item": "s3.5",
        "set": a.set,
        "seed": f"{SEED}|{a.set}",
        "coins": coins,
        "drawn": len(drawn),
        "draws_tried": tried,
        "totals": tot,
        "pairs": stats,
        "kinds_compared": [
            "asia",
            "london",
            "nyam",
            "nypm",
            "utcday=PDH/PDL",
            "h4=P4HH/P4HL",
            "week=PWH/PWL",
        ],
        "kinds_left_out": {
            "events only": ["Lunch high", "Lunch low"],
            "calculator only": ["pday_high", "pday_low"],
        },
        "days": rows,
        "runtime_sec": round(clock.time() - t_start, 1),
    }
    os.makedirs(os.path.join(ROOT, "audit"), exist_ok=True)
    with open(
        os.path.join(ROOT, "audit", f"events_check-{a.set}.json"), "w", encoding="utf-8"
    ) as f:
        json.dump(out, f, indent=1)
    print(a.set, json.dumps(tot), json.dumps(stats), f"{out['runtime_sec']}s")


if __name__ == "__main__":
    main()
