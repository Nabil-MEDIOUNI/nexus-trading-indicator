"""D162 (14.5), the system gate: the setups together, traded the way the trader trades them.

Each setup of 04_setups/setups.json meets the criteria on its own trades. The trader trades one system: one trade per take (one
coin, one level taken at one moment), and when several setups read one take, the reading of the setup the record ranks first
(Live shows it that way, D160). This judges that system on the Backtest list (04_setups/found.json, the true exits) against the
criteria: 60 percent overall and in each of the four years, both coin groups at 55, and says which setups pull it down: each
setup's own win rate on the takes where its reading is the one kept, and how often it fires. Nothing is changed here: the
trader decides what leaves.

    python cockpit/research/autopsy/05_improve/system_gate.py [http://127.0.0.1:8000] [--out system_gate.json]
"""

import pathlib
import collections
import json
import os
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
FOUND = os.path.join(HERE, "..", "04_setups", "found.json")
SETUPS = os.path.join(HERE, "..", "04_setups", "setups.json")
GROUP_A = {"BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO"}
YEAR = 365 * 86400000


BAR = (
    float(sys.argv[sys.argv.index("--bar") + 1]) if "--bar" in sys.argv else 0.60
)  # the whole system's bar (D164: 62, a margin over the criteria's 60)


def trade_key(fid):
    """The setup key of a Backtest trade: found|COIN|ORDER|SIDE|TAG. Base C's trades are tagged a1 to a5 (found_c.js) for the
    setups C1 to C5 (D165: the gate and the list missed them)."""
    tag = fid.split("|")[-1].lower()
    return "c" + tag[1:] if tag.startswith("a") and tag[1:].isdigit() else tag


def judge(trades, end, bar=None):
    bar = BAR if bar is None else bar
    n = len(trades)
    won = sum(1 for x in trades if x["R"] > 0)
    years = []
    for y in range(4):
        hi, lo = end - y * YEAR, end - (y + 1) * YEAR
        ys = [x for x in trades if lo < x["orderAt"] <= hi]
        years.append(
            [
                len(ys),
                round(sum(1 for x in ys if x["R"] > 0) / len(ys), 4) if ys else 0.0,
            ]
        )
    groups = []
    for g in (True, False):
        gs = [x for x in trades if (x["coin"] in GROUP_A) == g]
        groups.append(
            [
                len(gs),
                round(sum(1 for x in gs if x["R"] > 0) / len(gs), 4) if gs else 0.0,
            ]
        )
    win = won / n if n else 0.0
    ok = (
        n >= 120
        and win >= bar
        and all(yn >= 15 and yw >= bar for yn, yw in years)
        and all(gn == 0 or gw >= 0.55 for gn, gw in groups)
    )
    return {
        "n": n,
        "win": round(win, 4),
        "avgR": round(sum(x["R"] for x in trades) / n, 3) if n else 0.0,
        "years": list(reversed(years)),
        "groups": groups,
        "ok": ok,
    }


def system_of(rows, keys, setups, rank):
    """The system of these setups (D162): one trade per take, the reading of the setup the record ranks first (then the one
    with the longer backtest, then the earlier), and one trade per coin at a time (a take while the coin's trade runs is skipped)."""
    by = collections.defaultdict(list)
    for x in rows:
        if x["key"] in keys:
            by[x["take"]].append(x)
    picked = []
    for xs in by.values():
        xs.sort(
            key=lambda x: (
                rank(x),
                -(setups.get(x["key"]) or {}).get("n", 0),
                x["orderAt"],
            )
        )
        picked.append(xs[0])
    picked.sort(key=lambda x: x["orderAt"])
    busy, out = {}, []
    for x in picked:
        if x["orderAt"] < busy.get(x["coin"], -1):
            continue
        out.append(x)
        busy[x["coin"]] = x["exitAt"]
    return out


def grow(rows, setups, rank, end, keep, rest, bar=None):
    """D164: from the starting setups, the weakest leave until the system meets the bar; then every other setup, in the order
    given (the best record first), joins only while the whole system stays at the bar in every year. A setup with no trade in
    the list proves nothing and never joins (D165). Returns keep, added, dropped, the start's judgement and the final one."""
    keep, dropped, added = set(keep), [], []
    while (
        len(keep) > 1 and not judge(system_of(rows, keep, setups, rank), end, bar)["ok"]
    ):
        worst = min(keep, key=lambda k: (setups[k]["win"], setups[k]["n"]))
        keep.discard(worst)
        dropped.append(worst)
    start = judge(system_of(rows, keep, setups, rank), end, bar)
    have = {x["key"] for x in rows}
    for k in rest:
        if (
            k in have
            and k not in keep
            and judge(system_of(rows, keep | {k}, setups, rank), end, bar)["ok"]
        ):
            keep.add(k)
            added.append(k)
    return (
        keep,
        added,
        dropped,
        start,
        judge(system_of(rows, keep, setups, rank), end, bar),
    )


def main():
    url = next(
        (a for a in sys.argv[1:] if a.startswith("http")), "http://127.0.0.1:8000"
    ).rstrip("/")
    out_path = (
        sys.argv[sys.argv.index("--out") + 1]
        if "--out" in sys.argv
        else os.path.join(HERE, "system_gate.json")
    )
    fams = {
        f["family"]: f
        for f in json.load(
            urllib.request.urlopen(url + "/api/edge/families", timeout=120)
        )["families"]
    }
    setups = {
        s["key"].lower(): s
        for s in json.loads(pathlib.Path(SETUPS).read_text(encoding="utf-8"))["setups"]
    }
    fam = lambda s: str(s or "").split(", ")[0]  # noqa: E731
    # --found FILE and --setups FILE: another list and another setups file (the 199 kept as found-199.json, setups-199.json)
    if "--found" in sys.argv:
        found_path = sys.argv[sys.argv.index("--found") + 1]
    else:
        found_path = FOUND
    if "--setups" in sys.argv:
        setups = {
            s["key"].lower(): s
            for s in json.load(
                open(sys.argv[sys.argv.index("--setups") + 1], encoding="utf-8")
            )["setups"]
        }
    found = json.loads(pathlib.Path(found_path).read_text(encoding="utf-8"))
    rows = []
    for f in found:
        r = f.get("result") or {}
        if r.get("R") is None:
            continue
        key = trade_key(f["id"])
        rows.append(
            {
                "coin": f["coin"],
                "orderAt": f["orderAt"],
                "take": (f["coin"], f.get("touchAt") or f["orderAt"]),
                "R": r["R"],
                "key": key,
                "family": fam(f["setup"]),
                "side": f["side"],
                "exitAt": r.get("at") or f["orderAt"],
            }
        )
    end = max(x["orderAt"] for x in rows)
    rank = lambda x: (fams.get(x["family"]) or {}).get("rank", 10**6)  # noqa: E731
    # --one-per-family: one setup per idea first (D162, 14.5): the family's variants share their winners and spread their
    # losers, so the union of 55 variants of one family wins less than each alone; here each family keeps only the setup with
    # the best record (the win rate on its own trades, then more trades), before the one reading per take
    if "--one-per-family" in sys.argv:
        best = {}
        for key, s in setups.items():
            f = fam(s["name"])
            if f not in best or (s["win"], s["n"]) > (
                setups[best[f]]["win"],
                setups[best[f]]["n"],
            ):
                best[f] = key
        keep = set(best.values())
        rows = [x for x in rows if x["key"] in keep]
        print(f"one setup per family: {len(keep)} setups")
    # --max (D164): the most trades the criteria allow. Start from one setup per family (the best record), then add the other
    # setups one at a time, the best record first, and keep each only while the whole system, one trade per take and one per
    # coin, still meets the criteria in every year. The order is fixed before the run (the record), no search.
    if "--max" in sys.argv:
        best = {}
        for key, s in setups.items():
            f = fam(s["name"])
            if f not in best or (s["win"], s["n"]) > (
                setups[best[f]]["win"],
                setups[best[f]]["n"],
            ):
                best[f] = key
        keep = set(best.values())
        # --current FILE (D164, the refresh): the setups running now stay while they meet the criteria themselves and the
        # system holds, so a day's small differences never swap setups in and out (and archive their forward trades); the
        # worst of them leaves only when the system as a whole is under the bar
        if "--current" in sys.argv:
            cur = {
                s["key"].lower()
                for s in json.load(
                    open(sys.argv[sys.argv.index("--current") + 1], encoding="utf-8")
                )["setups"]
            }
            keep = {k for k in cur if k in setups} or keep
        rest = sorted(
            (k for k in setups if k not in keep),
            key=lambda k: (-setups[k]["win"], -setups[k]["n"]),
        )

        keep, added, dropped, base_j, final = grow(rows, setups, rank, end, keep, rest)
        print(
            f"start: {len(keep) - len(added)} setups, {base_j['n']} trades, {100 * base_j['win']:.1f}%, ok {base_j['ok']}"
        )
        print(
            f"max: {len(keep)} setups ({len(added)} added), {final['n']} trades, {100 * final['win']:.1f}%, years {[round(w, 3) for _, w in final['years']]}"
        )
        pathlib.Path(os.path.join(HERE, "system_gate_max.json")).write_text(
            json.dumps(
                {
                    "keep": sorted(keep),
                    "added": added,
                    "dropped": dropped,
                    "system": final,
                    "start": base_j,
                },
                indent=1,
            ),
            encoding="utf-8",
        )
        return
    # one reading per take: the best ranked family, then the setup with more trades
    by_take = collections.defaultdict(list)
    for x in rows:
        by_take[x["take"]].append(x)
    picked = []
    for xs in by_take.values():
        xs.sort(
            key=lambda x: (
                rank(x),
                -(setups.get(x["key"]) or {}).get("n", 0),
                x["orderAt"],
            )
        )
        picked.append(xs[0])
    # one trade per coin at a time: a trade that starts while the coin's last trade runs is not taken (the busy label)
    picked.sort(key=lambda x: x["orderAt"])
    busy, system = {}, []
    for x in picked:
        if x["orderAt"] < busy.get(x["coin"], -1):
            continue
        system.append(x)
        busy[x["coin"]] = x["exitAt"]
    whole = judge(system, end)
    per = collections.defaultdict(list)
    for x in system:
        per[x["family"]].append(x)
    families = []
    for name, xs in per.items():
        j = judge(xs, end)
        families.append(
            dict(
                j,
                family=name,
                rank=(fams.get(name) or {}).get("rank"),
                perYear=round(len(xs) / 4, 1),
                drag=round((0.60 - j["win"]) * len(xs), 1),
            )
        )
    families.sort(key=lambda f: -f["drag"])
    # the system without the families that drag it most, one at a time (the order fixed before: the drag), until it passes
    removed, now = [], list(system)
    for f in families:
        if whole["ok"] or judge(now, end)["ok"]:
            break
        if f["win"] >= 0.60:
            break
        now = [x for x in now if x["family"] != f["family"]]
        removed.append(f["family"])
    after = judge(now, end)
    out = {
        "takes": len(by_take),
        "oneReadingPerTake": len(picked),
        "oneTradePerCoin": len(system),
        "system": whole,
        "families": families,
        "removedUntilItPasses": removed,
        "systemAfter": after,
    }
    pathlib.Path(out_path).write_text(json.dumps(out, indent=1), encoding="utf-8")
    print(
        json.dumps(
            {
                k: out[k]
                for k in (
                    "takes",
                    "oneReadingPerTake",
                    "oneTradePerCoin",
                    "system",
                    "removedUntilItPasses",
                    "systemAfter",
                )
            },
            indent=1,
        )
    )
    for f in families[:12]:
        print(
            f"  drag {f['drag']:6.1f}  #{f['rank']} {f['family']}: {f['n']} trades, {100 * f['win']:.0f}%, {f['perYear']} a year"
        )


if __name__ == "__main__":
    main()
