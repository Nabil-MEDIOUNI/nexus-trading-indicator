"""The counts of the events table over every coin of the three sets (item s2.1).

Reads %LOCALAPPDATA%/nexus-research/research/concepts/<set>/events-<coin>.json (written by events.js) for the sets learning,
validation and exam and the 15 coins, and prints the tables events.md quotes: the coins built, the events and the touches
per set, the touches per window and per level kind with the shares before, within, after and none, the never counts, the
share of first 5m and 15m closes beyond the level, the pre-check subset (the killzone chain and the previous day's level
inside a killzone) and the runtime. Nothing is written but %LOCALAPPDATA%/nexus-research/research/concepts/events-counts.json.

    python -I cockpit/research/autopsy/09_concepts/02_common/events_counts.py
"""

import json
import os
import sys

sys.path.insert(
    0,
    os.path.join(
        os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "..", "server"
    ),
)
import data_home  # noqa: E402  (the one home, NEXUS_BUILD sends the outputs to their build)

ROOT = data_home.data_home("research", "concepts")
SETS = ["discovery", "confirmation", "validation", "exam"]
COINS = [
    "BTC",
    "ETH",
    "SOL",
    "XRP",
    "DOGE",
    "LTC",
    "ADA",
    "ALGO",
    "BNB",
    "DOT",
    "JUP",
    "ATOM",
    "CRV",
    "LINK",
    "JTO",
]
WINDOWS = {
    1: "Asia",
    2: "Gap",
    3: "London",
    4: "AfterLondon",
    5: "NYAM",
    6: "BeforeLunch",
    7: "Lunch",
    8: "BeforePM",
    9: "NYPM",
    10: "AfterPM",
}
KEYS = [
    "n",
    "before",
    "within",
    "after",
    "none",
    "closes5",
    "beyond5",
    "closes15",
    "beyond15",
]


def empty():
    return {k: 0 for k in KEYS}


def add(total, part):
    for k in KEYS:
        total[k] += part.get(k, 0)


def pct(a, b):
    return f"{100 * a / b:.1f}" if b else "n/a"


def row(name, v):
    n = v["n"]
    return (
        f"| {name} | {n:,} | {pct(v['before'], n)} | {pct(v['within'], n)} | {pct(v['after'], n)} | {pct(v['none'], n)} "
        f"| {pct(v['beyond5'], v['closes5'])} | {pct(v['beyond15'], v['closes15'])} | {n - v['closes5']:,} |"
    )


HEAD = "| | touches | before % | within % | after % | none % | beyond 5m % | beyond 15m % | no 5m close |\n|---|---|---|---|---|---|---|---|---|"


def main():
    out = {}
    for s in SETS:
        built, missing, empty_coins = [], [], []
        tot = {
            "events": 0,
            "touches": 0,
            "never": 0,
            "windows": 0,
            "levels": 0,
            "runtime": 0.0,
            "minutes": 0,
            "afterExpiry": 0,
        }
        by_w, by_kind, by_name, never_w = {}, {}, {}, {}
        pre = {
            "touches": 0,
            "closes5": 0,
            "beyond5": 0,
            "within": {"touches": 0, "closes5": 0, "beyond5": 0},
            "after": {"touches": 0, "closes5": 0, "beyond5": 0},
        }
        per_coin = {}
        for c in COINS:
            p = os.path.join(ROOT, s, f"events-{c}.json")
            if not os.path.exists(p):
                missing.append(c)
                continue
            with open(p, encoding="utf-8") as f:
                d = json.load(f)
            if not d["events"]:
                empty_coins.append(c)
                continue
            built.append(c)
            t = d["touches"]
            per_coin[c] = {
                "events": d["events"],
                "touches": t["n"],
                "runtimeSec": d["runtimeSec"],
                "precheck": d["precheck"]["touches"],
            }
            tot["events"] += d["events"]
            tot["touches"] += t["n"]
            tot["never"] += d["never"]["n"]
            tot["windows"] += d["windows"]["n"]
            tot["levels"] += sum(d["levels"].values())
            tot["runtime"] += d["runtimeSec"]
            tot["minutes"] += d["minutes"]
            tot["afterExpiry"] += d["touchedAfterExpiry"]
            for k, v in t["byWindow"].items():
                add(by_w.setdefault(int(k), empty()), v)
            for k, v in t["byLevelKind"].items():
                add(by_kind.setdefault(k, empty()), v)
            for k, v in t["byName"].items():
                add(by_name.setdefault(k, empty()), v)
            for k, v in d["never"]["byWindow"].items():
                never_w[int(k)] = never_w.get(int(k), 0) + v
            for k in ("touches", "closes5", "beyond5"):
                pre[k] += d["precheck"][k]
                for rel in ("within", "after"):
                    pre[rel][k] += d["precheck"].get(rel, {}).get(k, 0)
        out[s] = {
            "built": built,
            "empty": empty_coins,
            "missing": missing,
            "totals": tot,
            "byWindow": by_w,
            "byLevelKind": by_kind,
            "byName": by_name,
            "neverByWindow": never_w,
            "precheck": pre,
            "perCoin": per_coin,
        }
        print(
            f"\n## {s}: {len(built)} coins built ({', '.join(built)}), no candles: {', '.join(empty_coins) or 'none'}, missing files: {', '.join(missing) or 'none'}"
        )
        print(
            f"events {tot['events']:,}, touches {tot['touches']:,}, never {tot['never']:,}, windows {tot['windows']:,}, levels {tot['levels']:,}, minutes {tot['minutes']:,}, touched after their reading span {tot['afterExpiry']:,}, runtime {tot['runtime']:.0f} s"
        )
        print(HEAD)
        for w in sorted(by_w):
            print(row(f"{w} {WINDOWS[w]} (never {never_w.get(w, 0):,})", by_w[w]))
        for k in sorted(by_kind):
            print(row(k, by_kind[k]))
        for k in sorted(by_name):
            print(row(k, by_name[k]))
        allv = empty()
        for v in by_w.values():
            add(allv, v)
        print(row("all", allv))
        print(
            f"pre-check subset (killzone chain and previous day's level, inside a killzone): {pre['touches']:,} touches, "
            f"{pct(pre['beyond5'], pre['closes5'])} percent beyond on the 5m close, within only {pre['within']['touches']:,} at "
            f"{pct(pre['within']['beyond5'], pre['within']['closes5'])}, after only {pre['after']['touches']:,} at {pct(pre['after']['beyond5'], pre['after']['closes5'])}"
        )
        print(
            "per coin: "
            + ", ".join(
                f"{c} {v['touches']:,} touches {v['runtimeSec']}s"
                for c, v in per_coin.items()
            )
        )
    with open(os.path.join(ROOT, "events-counts.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, indent=1)
    return 0


if __name__ == "__main__":
    sys.exit(main())
