"""The funnel of idea 2 (rules.md 2026-11-06 15:18 and 15:26): the case files split from broad to narrow by the readings at the
touch, each branch's trade built only from its own cases, played on the Cockpit's strict player against the random entry
after the touch, by year and coin group, both records, the account.

    python cockpit/research/ideas/idea-02/funnel.py discovery
"""

import argparse
import datetime as dt
import importlib.util
import json
import os
import random
import statistics
import sys
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "lib"))
import candles as CD  # noqa: E402

_spec = importlib.util.spec_from_file_location(
    "accounts", os.path.join(HERE, "..", "..", "autopsy", "06_picks", "accounts.py")
)
accounts = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(accounts)

with open(os.path.join(HERE, "thresholds.json"), encoding="utf-8") as _f:
    TH = json.load(_f)
GROUP_A = set(TH["groupA"])
NY = ZoneInfo("America/New_York")
BERLIN = ZoneInfo("Europe/Berlin")
MIN, HOUR, DAY = 60000, 3600000, 86400000
MIN_CASES, MIN_DAYS, MIN_GAP, MAX_DEPTH = 150, 100, 0.10, 3
NEAR = 0.05
HOLD_STOP, REACH_TARGET = 0.8, 0.6
R_LO, R_HI = 1.2, 3.0
DELAY = 2 * MIN
KINDS = (
    "fvg15m", "fvg1h", "fvg4h", "fvg1d", "sr15m", "sr1h", "sr4h", "zone15m", "zone1h", "zone4h",
    "lq15m", "lq1h", "lq4h", "eq5m", "eq15m", "eq1h", "pd", "p4h", "pw",
)  # fmt: skip


def band(x, edges, names):
    if x is None:
        return None
    for e, n in zip(edges, names):
        if x < e:
            return n
    return names[-1]


def rel(v, beyond):
    if v is None:
        return None
    return "with" if v == beyond else "against" if v == -beyond else "flat"


def readings(c):
    """The readings a branch may split on (rules.md 15:18 point 1), each a state or None."""
    a, beyond = c["at"], 1 if c["side"] == "high" else -1
    t = a["table"]
    out = {
        "full": {1: "with", -1: "against", 0: "neither"}.get(
            a["full"]["swing"] * beyond if a["full"]["swing"] else 0
        ),
        "swing.d": rel(t.get("d_swing"), beyond),
        "swing.h4": rel(t.get("h4_swing"), beyond),
        "swing.h1": rel(t.get("h1_swing"), beyond),
        "swing.m15": rel(t.get("m15_swing"), beyond),
        "internal.h1": rel(t.get("h1_internal"), beyond),
        "internal.m15": rel(t.get("m15_internal"), beyond),
    }
    # the nearest level of each kind beyond and inside, in A
    near = {}
    for kind, _p, d in c["levels"]:
        if kind not in KINDS or d is None:
            continue
        way = "beyond" if d > 0 else "inside"
        k = f"{kind}.{way}"
        if k not in near or abs(d) < near[k]:
            near[k] = abs(d)
    for kind in KINDS:
        for way in ("beyond", "inside"):
            out[f"dist.{kind}.{way}"] = (
                band(
                    near.get(f"{kind}.{way}"),
                    [0.25, 0.5, 1],
                    ["under 0.25", "0.25 to 0.5", "0.5 to 1", "1 and more"],
                )
                if f"{kind}.{way}" in near
                else "none"
            )
    for tf, v in (a.get("rsi") or {}).items():
        x = None if v is None else (v if beyond == 1 else 100 - v)
        out[f"rsi.{tf}"] = band(
            x, [30, 50, 70], ["under 30", "30 to 50", "50 to 70", "70 and more"]
        )
    out["volume"] = band(
        a.get("volRel"), [1, 2, 4], ["under 1", "1 to 2", "2 to 4", "4 and more"]
    )
    mins = (c["touchAt"] - (c["londonEnd"] - 3 * HOUR)) / MIN
    out["minutesIntoLondon"] = band(
        mins, [30, 90], ["under 30", "30 to 89", "90 and more"]
    )
    out["moveFromLondonOpen"] = band(
        (a.get("move") or {}).get("fromLondonOpen"), [0.5], ["under 0.5", "0.5 to 1"]
    )
    out["asiaRange"] = (a.get("asiaRange") or {}).get("state")
    out["atr4h"] = (a.get("atr4h") or {}).get("state")
    out["weekday"] = dt.datetime.fromtimestamp(c["touchAt"] / 1000, NY).strftime("%A")
    return out


def cont_share(cases):
    paid = [c for c in cases if c["after"]["paid"] in ("continuation", "reversal")]
    return (
        sum(c["after"]["paid"] == "continuation" for c in paid) / len(paid)
    ) if paid else None, len(paid)


def big(cases):
    return len(cases) >= MIN_CASES and len({c["day"] for c in cases}) >= MIN_DAYS


def best_split(cases, names, tries):
    """The reading whose qualifying states differ most in the share of continuation, the gap 10 points or more, the same
    sign in every year (rules.md 15:18 point 2)."""
    best = None
    for name in names:
        tries.append(name)
        groups = {}
        for c in cases:
            s = c["r"].get(name)
            if s is not None:
                groups.setdefault(s, []).append(c)
        ok = {s: g for s, g in groups.items() if big(g)}
        if len(ok) < 2:
            continue
        shares = {s: cont_share(g)[0] for s, g in ok.items()}
        hi, lo = max(shares, key=shares.get), min(shares, key=shares.get)
        gap = shares[hi] - shares[lo]
        if gap < MIN_GAP:
            continue
        years = sorted({c["day"][:4] for c in cases})
        steady = True
        for y in years:
            a, _ = cont_share([c for c in ok[hi] if c["day"][:4] == y])
            b, _ = cont_share([c for c in ok[lo] if c["day"][:4] == y])
            if a is None or b is None or a <= b:
                steady = False
                break
        if steady and (best is None or gap > best[1]):
            best = (name, gap, ok)
    return best


def grow(cases, names, path, depth, tries, leaves):
    split = best_split(cases, names, tries) if depth < MAX_DEPTH else None
    if not split:
        if big(cases):
            leaves.append((path, cases))
        return
    name, _gap, ok = split
    rest = [c for c in cases if c["r"].get(name) not in ok]
    for s, g in sorted(ok.items()):
        grow(
            g,
            [n for n in names if n != name],
            path + [(name, s)],
            depth + 1,
            tries,
            leaves,
        )
    if big(rest):
        leaves.append((path + [(name, "other")], rest))


def nearest(c, kind, side_sign, ref):
    """The case's nearest level of `kind` on side `side_sign` of price `ref` (1 above, -1 below), or None."""
    best = None
    for k, p, _d in c["levels"]:
        if (
            k == kind
            and side_sign * (p - ref) > 0
            and (best is None or abs(p - ref) < abs(best - ref))
        ):
            best = p
    return best


def build_trade(cases):
    """The branch's trade from its own cases that paid its side (rules.md 15:18 point 3, 15:26 point 1)."""
    share, _n = cont_share(cases)
    side_name = "continuation" if share is not None and share >= 0.5 else "reversal"
    mine = [c for c in cases if c["after"]["paid"] == side_name]
    if not mine:
        return None

    def dir_of(c):
        return (1 if c["side"] == "high" else -1) * (
            1 if side_name == "continuation" else -1
        )

    depths = [
        c["after"]["pullback"]["depth"]
        for c in mine
        if c["after"]["pullback"]["depth"] is not None
    ]
    entry_kind = None
    if statistics.median(depths) >= 0.1:
        held = [
            c["after"]["pullback"]["heldBy"]
            for c in mine
            if c["after"]["pullback"]["heldBy"]
        ]
        entry_kind = max(set(held), key=held.count) if held else None
    kinds = set(KINDS) | {
        "asiaLevel",
        "asiaOther",
        "asiaOpposite",
        "swing5m",
        "swing15m",
        "swing1h",
    }

    def entry_of(c):
        if entry_kind is None:
            return c["level"]
        if entry_kind == "asiaLevel":
            return c["level"]
        return nearest(
            c, entry_kind, -dir_of(c), c["level"] + dir_of(c) * 1e-12 * c["level"]
        )

    # the stop: the nearest kind on the protective side that 8 of 10 pullbacks did not cross
    best_stop = None
    for k in kinds:
        held = n = 0
        dists = []
        for c in mine:
            e = entry_of(c)
            if e is None:
                continue
            p = nearest(c, k, -dir_of(c), e)
            if p is None:
                continue
            n += 1
            dists.append(abs(e - p) / c["A"])
            if dir_of(c) * (c["after"]["pullback"]["price"] - p) >= 0:
                held += 1
        if n >= 0.5 * len(mine) and held / n >= HOLD_STOP:
            md = statistics.median(dists)
            if best_stop is None or md < best_stop[1]:
                best_stop = (k, md, held / n, n)
    best_target = None
    for k in kinds:
        hit = n = 0
        dists = []
        for c in mine:
            e = entry_of(c)
            if e is None:
                continue
            p = nearest(c, k, dir_of(c), e)
            if p is None:
                continue
            n += 1
            dists.append(abs(p - e) / c["A"])
            if dir_of(c) * (c["after"]["move"]["price"] - p) >= 0:
                hit += 1
        if n >= 0.5 * len(mine) and hit / n >= REACH_TARGET:
            md = statistics.median(dists)
            if best_target is None or md > best_target[1]:
                best_target = (k, md, hit / n, n)
    if not best_stop or not best_target:
        return {
            "side": side_name,
            "entry": entry_kind or "market at the touch",
            "stop": best_stop,
            "target": best_target,
            "playable": False,
        }
    return {
        "side": side_name,
        "entry": entry_kind or "market at the touch",
        "entryKind": entry_kind,
        "stop": best_stop,
        "target": best_target,
        "playable": True,
        "dir_of": dir_of,
        "entry_of": entry_of,
    }


def orders(cases, tr):
    out = []
    for c in cases:
        d = tr["dir_of"](c)
        e = tr["entry_of"](c)
        if e is None:
            continue
        s = nearest(c, tr["stop"][0], -d, e)
        t = nearest(c, tr["target"][0], d, e)
        if s is None or t is None:
            continue
        stop = s - d * NEAR * c["A"]
        R = d * (t - e) / (d * (e - stop)) if d * (e - stop) > 0 else None
        if R is None or not (R_LO <= R <= 5):
            continue
        out.append(
            {
                "c": c,
                "dir": d,
                "entry": e,
                "stop": stop,
                "target": t,
                "R": R,
                "market": tr["entryKind"] is None,
            }
        )
    return out


def summarize(rows, key):
    rs, mins, days, yr, gr, open_ = [], [], set(), {}, {}, 0
    for o, res in rows:
        x = res.get(key)
        if not x:
            continue
        if x["exit"] in ("open", "unknown"):
            open_ += 1
            continue
        if x["exit"] not in ("target", "stop"):
            continue
        r = x["R"]
        rs.append(r)
        mins.append(x.get("mins") or 0)
        days.add(o["c"]["day"])
        yr.setdefault(o["c"]["day"][:4], []).append(r)
        gr.setdefault("A" if o["c"]["coin"] in GROUP_A else "B", []).append(r)

    def m(v):
        return round(sum(v) / len(v), 4) if v else None

    return {
        "trades": len(rs),
        "days": len(days),
        "win": round(sum(1 for r in rs if r > 0) / len(rs), 4) if rs else None,
        "R": m(rs),
        "notEnded": open_,
        "within36h": round(
            sum(1 for x in mins if x <= 36 * 60) / (len(mins) + open_), 4
        )
        if mins
        else None,
        "byYear": {k: m(v) for k, v in sorted(yr.items())},
        "byGroup": {k: m(v) for k, v in sorted(gr.items())},
    }


def account(rows, key, delay):
    trades = []
    for o, res in rows:
        x = res.get(key)
        if not x or x["R"] is None or x["exit"] not in ("target", "stop"):
            continue
        trades.append(
            {
                "coin": o["c"]["coin"],
                "orderAt": o["c"]["touchAt"] + MIN + delay,
                "result": {"R": x["R"], "at": x["at"]},
            }
        )
    sim = accounts.simulate(trades)
    return {k: v for k, v in sim.items() if k != "list"}


def play_branch(db, holes, ords, span):
    by = {}
    for o in ords:
        by.setdefault(o["c"]["coin"], []).append(o)
    rows = []
    for coin, os_ in sorted(by.items()):
        cd = CD.Candles(db, coin, span[0], span[1], holes)
        for o in os_:
            c, d = o["c"], o["dir"]
            tick = cd.tick(c["touchAt"])
            at, end = c["touchAt"] + MIN, c["londonEnd"]
            res = {
                "sys": cd.play(
                    d,
                    at,
                    o["stop"],
                    o["target"],
                    tick,
                    entry=None if o["market"] else o["entry"],
                    expires=end,
                )
            }
            at2 = at + DELAY
            if at2 < end and dt.datetime.fromtimestamp(at2 / 1000, BERLIN).hour >= 6:
                res["trader"] = cd.play(
                    d,
                    at2,
                    o["stop"],
                    o["target"],
                    tick,
                    entry=None if o["market"] else o["entry"],
                    expires=end,
                )
            # the random entry after the touch inside London: a market, the stop the same percent, the same R
            rng = random.Random(f"{c['coin']}|{c['day']}|{c['side']}|funnel")
            m = (
                c["touchAt"]
                + MIN
                + rng.randrange(max(1, (end - c["touchAt"] - MIN) // MIN)) * MIN
            )
            ot, op = cd.open_at(m)
            if ot is not None and ot < end:
                pct = abs(o["entry"] - o["stop"]) / o["entry"]
                res["random"] = cd.play(
                    d, m, op * (1 - d * pct), None, tick, target_r=o["R"]
                )
            rows.append((o, res))
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("set", choices=["discovery"])
    a = ap.parse_args()
    folder = CD.data_home.data_home("idea-02", a.set)
    cases = []
    for f in sorted(os.listdir(folder)):
        if f.startswith("cases-") and f.endswith(".jsonl"):
            with open(os.path.join(folder, f), encoding="utf-8") as fh:
                cases += [json.loads(line) for line in fh if line.strip()]
    for c in cases:
        c["r"] = readings(c)
    names = sorted({k for c in cases for k in c["r"]})
    tries, leaves = [], []
    grow(cases, names, [], 0, tries, leaves)
    frm, to = TH["sets"][a.set]
    f0 = int(
        dt.datetime.fromisoformat(frm).replace(tzinfo=dt.timezone.utc).timestamp()
        * 1000
    )
    t0 = int(
        dt.datetime.fromisoformat(to).replace(tzinfo=dt.timezone.utc).timestamp() * 1000
    )
    span = (f0 - 31 * DAY, t0 + CD.REACH + DAY)
    db = CD.open_history()
    out = {
        "rule": "rules.md 2026-11-06 15:18 and 15:26",
        "cases": len(cases),
        "splitTries": len(tries),
        "branches": [],
    }
    try:
        holes = CD.holes_of(db, *span)
        for path, bc in leaves:
            share, npaid = cont_share(bc)
            br = {
                "path": [f"{n} = {s}" for n, s in path] or ["all events"],
                "cases": len(bc),
                "days": len({c["day"] for c in bc}),
                "continuationShare": round(share, 4) if share is not None else None,
                "paid": npaid,
            }
            tr = build_trade(bc)
            br["trade"] = {
                k: v for k, v in (tr or {}).items() if k not in ("dir_of", "entry_of")
            }
            if tr and tr["playable"]:
                ords = orders(bc, tr)
                br["orders"] = len(ords)
                br["medianR"] = (
                    round(statistics.median([o["R"] for o in ords]), 3)
                    if ords
                    else None
                )
                if ords and R_LO <= br["medianR"] <= R_HI:
                    rows = play_branch(db, holes, ords, span)
                    br["system"] = summarize(rows, "sys")
                    br["trader"] = summarize(rows, "trader")
                    br["random"] = summarize(rows, "random")
                    br["accountSystem"] = account(rows, "sys", 0)
                    br["accountTrader"] = account(rows, "trader", DELAY)
                    s, r = br["system"], br["random"]
                    br["holds"] = bool(
                        s["R"] is not None
                        and r["R"] is not None
                        and s["R"] - r["R"] >= 0.10
                        and all(
                            v is not None and v > 0
                            for v in list(s["byYear"].values())
                            + list(s["byGroup"].values())
                        )
                        and len(s["byYear"]) >= 4
                        and len(s["byGroup"]) == 2
                    )
            out["branches"].append(br)
    finally:
        db.close()
    with open(
        os.path.join(folder, "funnel.json"), "w", encoding="utf-8", newline="\n"
    ) as f:
        json.dump(out, f, indent=1, default=str)
    print(
        json.dumps(
            {
                "cases": out["cases"],
                "splitTries": out["splitTries"],
                "branches": len(out["branches"]),
            }
        )
    )
    for b in out["branches"]:
        print(
            "\n" + " > ".join(b["path"]),
            f"| cases {b['cases']} days {b['days']} continuation {b['continuationShare']}",
        )
        print("  trade:", json.dumps(b["trade"], default=str))
        if "system" in b:
            print(f"  orders {b['orders']} median R {b['medianR']}")
            for k in ("system", "trader", "random"):
                x = b[k]
                print(
                    f"  {k:7} n={x['trades']} win={x['win']} R={x['R']} years={x['byYear']} groups={x['byGroup']}"
                )
            print(
                "  account",
                b["accountSystem"].get("passed"),
                "passed",
                b["accountSystem"].get("failed"),
                "failed | trader",
                b["accountTrader"].get("passed"),
                b["accountTrader"].get("failed"),
                "| holds",
                b["holds"],
            )


if __name__ == "__main__":
    main()
