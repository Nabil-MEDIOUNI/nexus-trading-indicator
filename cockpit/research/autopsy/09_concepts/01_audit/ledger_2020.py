"""The level ledger audit rerun on 2020 data (item s1.3 of the killzone research).

Picks 12 days of 2020 with a seeded random (seed 20261026) over BTC, ETH, LTC, XRP and ADA, skips a coin day whose UTC day
has under 50 percent of its minutes traded, and on every other coin day runs the two level calculators:
  the engine's reading   ledger_2020_mine.js (killzone-setups.js, session-edge2.js days, features.js levels, level-ledger.js)
  the independent one    research/audit/check/second_calc.py, written from the rules alone
Then it compares them level by level: the same price, the same birth, the same first touch minute. The 2026 audit day
BTC 2026-10-03 runs first as the calibration (the audit found 0 disagreements on it).

Run from the repo root:  python -I cockpit/research/autopsy/09_concepts/01_audit/ledger_2020.py
Writes:
  cockpit/research/autopsy/09_concepts/01_audit/ledger_2020.md       the report
  cockpit/research/autopsy/09_concepts/results/s1.3.json             the result file check.py reads
  %LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/ledger_2020.json   every level of every coin day, both readings
The history is opened read only and never written.
"""

import json
import os
import random
import subprocess
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[4]
CHECK = ROOT / "cockpit" / "research" / "audit" / "check"
sys.path.insert(0, str(CHECK))
import second_calc  # noqa: E402

COINS = ["BTC", "ETH", "LTC", "XRP", "ADA"]
SEED = 20261026
DAYS = 12
THIN = 0.5
CALIBRATION = ("BTC", "2026-10-03")
OUT_DIR = (
    Path(os.environ.get("LOCALAPPDATA", ""))
    / "nexus-cockpit"
    / "research"
    / "concepts"
    / "audit"
)
UTC = timezone.utc


def pick_days():
    year = [date(2020, 1, 1) + timedelta(days=i) for i in range(366)]
    return sorted(random.Random(SEED).sample(year, DAYS))


def minutes_traded(db, coin, day):
    t0 = int(datetime.combine(day, datetime.min.time(), tzinfo=UTC).timestamp() * 1000)
    t1 = t0 + 86_400_000
    return db.execute(
        "SELECT COUNT(*) FROM m1 WHERE pair=? AND t>=? AND t<?", (coin, t0, t1)
    ).fetchone()[0]


def mine(coin, day):
    cmd = ["node", str(HERE / "ledger_2020_mine.js"), coin, day, "10"]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    return json.loads(res.stdout)


def compare(a_rows, b_rows):
    a = {(r["kind"], r["owner"]): r for r in a_rows}
    b = {(r["kind"], r["owner"]): r for r in b_rows}
    diffs = []
    for key in sorted(set(a) | set(b)):
        if key not in a or key not in b:
            diffs.append(
                {
                    "level": key,
                    "what": "missing",
                    "engine": key in a,
                    "second": key in b,
                }
            )
            continue
        x, y = a[key], b[key]
        bad = [f for f in ("price", "born_at", "touched_at") if x[f] != y[f]]
        if bad:
            diffs.append(
                {
                    "level": key,
                    "what": bad,
                    "engine": {
                        f: x[f] for f in ("price", "born_at_iso", "touched_at_iso")
                    },
                    "second": {
                        f: y[f] for f in ("price", "born_at_iso", "touched_at_iso")
                    },
                }
            )
    return len(set(a) & set(b)), diffs


def run_day(db, coin, day):
    eng = mine(coin, day)
    sec = second_calc.levels(db, coin, day, 10)
    compared, diffs = compare(eng, sec)
    return {
        "coin": coin,
        "day": day,
        "engine": eng,
        "second": sec,
        "compared": compared,
        "diffs": diffs,
    }


def fmt_t(t):
    return datetime.fromtimestamp(t / 1000, UTC).strftime("%Y-%m-%d %H:%M") + " UTC"


def main():
    db = second_calc.open_db()
    days = pick_days()
    cal = run_day(db, *CALIBRATION)
    runs, skipped = [], []
    for day in days:
        for coin in COINS:
            n = minutes_traded(db, coin, day)
            if n < THIN * 1440:
                skipped.append({"coin": coin, "day": day.isoformat(), "minutes": n})
                continue
            r = run_day(db, coin, day.isoformat())
            r["minutes"] = n
            runs.append(r)
    db.close()

    compared = sum(r["compared"] for r in runs)
    all_diffs = [
        dict(d, coin=r["coin"], day=r["day"]) for r in runs for d in r["diffs"]
    ]
    agree = compared - sum(1 for d in all_diffs if d["what"] != "missing")
    missing = [d for d in all_diffs if d["what"] == "missing"]
    coin_days = len(runs)
    distinct_days = len({r["day"] for r in runs})
    engine_levels = sum(len(r["engine"]) for r in runs)
    second_levels = sum(len(r["second"]) for r in runs)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    (OUT_DIR / "ledger_2020.json").write_text(
        json.dumps(
            {
                "seed": SEED,
                "days": [d.isoformat() for d in days],
                "calibration": cal,
                "runs": runs,
                "skipped": skipped,
            }
        ),
        encoding="utf-8",
    )

    lines = [
        "# The level ledger audit rerun on 2020 data (item s1.3, 2026-10-26)",
        "",
        "The audit of 2026-10-25 compared the engine's levels with an independent calculator written from the rules alone",
        "(`research/audit/check/second_calc.py`) and found 0 disagreements on 60 days of 2026. This rerun asks the same question",
        "on 2020 data, the validation and final exam years. The engine's reading is `01_audit/ledger_2020_mine.js`: the session",
        "boxes of `engine/killzone-setups.js`, yesterday's range as `engine/session-edge2.js` builds it, the previous UTC day,",
        "the 4H and week candles as `engine/features.js` reads them, and the first 1m touch from `engine/level-ledger.js`. The",
        "audit's own `mine_levels.js` was never committed, so this script rebuilds it from the same engine modules. The driver is",
        "`01_audit/ledger_2020.py`, every level of every coin day is in `%LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/ledger_2020.json`.",
        "",
        "A level agrees when both readings give the same price, the same birth and the same first touch minute (searched up to",
        "UTC midnight after the day plus 10 days). Each day gives up to 26 levels: the four sessions, yesterday's range, the",
        "previous UTC day, the six 4H candles and the previous week, each a high and a low.",
        "",
        "## The calibration on the 2026 audit day",
        "",
        f"BTC 2026-10-03: {cal['compared']} levels compared, {cal['compared'] - len(cal['diffs'])} agree, {len(cal['diffs'])} differences.",
        "",
        "## The days",
        "",
        f"12 days of 2020 drawn with `random.Random({SEED}).sample` over the 366 days of the year, sorted: "
        + ", ".join(d.isoformat() for d in days)
        + ".",
        "",
        f"5 coins (BTC, ETH, LTC, XRP, ADA), 60 coin days. A coin day is skipped when its UTC day has under {int(THIN * 100)} percent of",
        f"its 1,440 minutes traded. {len(skipped)} coin days skipped, {coin_days} run on {distinct_days} distinct days.",
        "",
        "| Coin | Day | Minutes traded | Levels compared | Agree | Differences |",
        "|---|---|---|---|---|---|",
    ]
    for r in runs:
        lines.append(
            f"| {r['coin']} | {r['day']} | {r['minutes']} | {r['compared']} | {r['compared'] - sum(1 for d in r['diffs'] if d['what'] != 'missing')} | {len(r['diffs'])} |"
        )
    lines += ["", "### Skipped coin days (thin)", ""]
    if skipped:
        lines.append("| Coin | Day | Minutes traded of 1,440 |")
        lines.append("|---|---|---|")
        for s in skipped:
            lines.append(f"| {s['coin']} | {s['day']} | {s['minutes']} |")
    else:
        lines.append("None.")
    lines += [
        "",
        "## The count",
        "",
        f"{compared} levels compared on {coin_days} coin days ({distinct_days} distinct days), {agree} agree on price, birth and first touch minute,",
        f"{compared - agree} differ. The engine listed {engine_levels} levels and the independent calculator {second_levels}, {len(missing)} levels",
        "present on one side only.",
        "",
        "## Every difference and its cause",
        "",
    ]
    if not all_diffs:
        lines.append("None.")
    for d in all_diffs:
        if d["what"] == "missing":
            side = (
                "the engine only" if d["engine"] else "the independent calculator only"
            )
            lines.append(
                f"- {d['coin']} {d['day']}, {d['level'][0]} of {d['level'][1]}: listed by {side}. Cause: see below."
            )
        else:
            e, s = d["engine"], d["second"]
            lines.append(
                f"- {d['coin']} {d['day']}, {d['level'][0]} of {d['level'][1]}, {', '.join(d['what'])} differ. Engine: price {e['price']}, born {e['born_at_iso']}, touch {e['touched_at_iso']}. Second: price {s['price']}, born {s['born_at_iso']}, touch {s['touched_at_iso']}. Cause: see below."
            )
    lines += ["", "## The verdict", ""]
    if compared and agree == compared:
        lines.append(
            f"The engine's level rules hold on 2020 data as they did on 2026: {agree} of {compared} levels agree, 0 differences,"
            f" on {coin_days} coin days of {distinct_days} days of 2020, with the calibration day of 2026 at {cal['compared']} of {cal['compared']}."
        )
    else:
        lines.append(
            f"{agree} of {compared} levels agree. The differences above must each be traced to the data before the rules count as holding."
        )
    report = "\n".join(lines) + "\n"
    (HERE / "ledger_2020.md").write_text(report, encoding="utf-8")

    result = {
        "item": "s1.3",
        "date": "2026-10-26",
        "number": f"{agree} of {compared} levels agree",
        "pass": bool(compared) and agree == compared and not missing,
        "evidence": [
            "01_audit/ledger_2020.py",
            "01_audit/ledger_2020_mine.js",
            "01_audit/ledger_2020.md",
            "results/s1.3.json",
        ],
        "note": (
            f"{coin_days} coin days of 2020 on {distinct_days} days (seed {SEED}), {len(skipped)} thin coin days skipped, {compared - agree} differences,"
            f" calibration BTC 2026-10-03 at {cal['compared'] - len(cal['diffs'])} of {cal['compared']}."
        ),
    }
    (HERE.parent / "results" / "s1.3.json").write_text(
        json.dumps(result, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps({k: result[k] for k in ("number", "pass", "note")}, indent=1))
    print("skipped", len(skipped), "diffs", len(all_diffs))


if __name__ == "__main__":
    main()
