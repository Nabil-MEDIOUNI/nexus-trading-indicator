"""D179, the best trade study (00_rules.md "The scout and the bodyguard", written before this ran).

The system's trades as traded (04_setups/found-system.json) and every take of the four years (takes.py's cache) replayed one
trade at a time with the account guard of the page's own book (server/trader_book.py: the account, the Berlin day, the day
stop, the value of a candidate and the ways of choosing). Five variants (A first come, B best entering, C30 and C60 the
waiting rule, D random over 200 seeds), judged on weekly starts in years 2, 3 and 4; then the brakes and the protections on
the chosen variant; the bad luck test for each.

    python cockpit/research/autopsy/06_picks/best_trade.py [--seeds 200] [--shuffles 10000]

Out: 06_picks/best_trade.json (every number) and the table printed. Reads only; writes nothing the scout owns.
"""

import argparse
import bisect
import json
import os
import random
import re
import statistics
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
AUT = os.path.dirname(HERE)
SERVER = os.path.join(AUT, "..", "..", "server")
sys.path.insert(0, SERVER)
import edge_stats  # noqa: E402
import trader_book as TB  # noqa: E402

ROOT = os.path.join(
    os.environ.get("LOCALAPPDATA") or os.path.expanduser("~"),
    "nexus-cockpit",
    "research",
)
TAKES = os.path.join(ROOT, "picks")
BASE = os.path.join(ROOT, "autopsy-v3")
Y0, Y4 = 1666310400000, 1792540800000
YEAR = (Y4 - Y0) / 4
WEEK = 7 * TB.DAY
COINS = "BTC ETH SOL XRP DOGE LTC ADA ALGO BNB DOT JUP ATOM CRV LINK JTO".split()
CFG = dict(
    TB.DEFAULTS, brakeAtPct=-1e9
)  # the study's own brakes replace the old halving one ("none" is no brake)
FAM_RE = re.compile(r" (high or low|high|low) (reversal|break)$")


def year_of(t):
    return 1 + int((t - Y0) // YEAR)


def year_start(y):
    return Y0 + (y - 1) * YEAR


def load():
    setups = json.load(
        open(os.path.join(AUT, "04_setups", "setups.json"), encoding="utf-8")
    )["setups"]
    by_key = {s["key"].lower(): s for s in setups}
    pairs = json.load(open(os.path.join(BASE, "baseL-BTC.json"), encoding="utf-8"))[
        "pairs"
    ]
    fams = {}
    for s in setups:
        f = fams.setdefault(s["family"], {"pairs": set(), "confs": set(), "keys": []})
        f["keys"].append(s["key"].lower())
        if s["base"] == "L" and s["rule"].get("pair") is not None:
            f["pairs"].add(pairs[s["rule"]["pair"]])
            f["confs"].add("5" if s["rule"]["conf"] == 1 else "15")
        m = FAM_RE.search(s["family"])
        f["kind"] = ("rev" if m.group(2) == "reversal" else "cont") if m else None
        f["sides"] = (
            {1, -1}
            if m and m.group(1) == "high or low"
            else {1}
            if m and m.group(1) == "high"
            else {-1}
            if m
            else set()
        )
    fb = (
        json.load(
            open(
                os.path.join(AUT, "04_setups", "family-backtest.json"), encoding="utf-8"
            )
        ).get("families")
        or []
    )
    lb = {
        b["family"]: edge_stats.lower_bound(
            (b.get("rank") or b)["won"], (b.get("rank") or b)["n"]
        )
        for b in fb
    }
    trades = []
    for f in json.load(
        open(os.path.join(AUT, "04_setups", "found-system.json"), encoding="utf-8")
    ):
        r = f.get("result") or {}
        k = f["id"].split("|")[-1].lower()
        s = by_key.get(k)
        if s is None or not isinstance(r.get("R"), (int, float)) or not r.get("at"):
            continue
        trades.append(
            {
                "id": f["id"],
                "coin": f["coin"],
                "side": f["side"],
                "setup": f["setup"],
                "key": k,
                "family": s["family"],
                "orderAt": f["orderAt"],
                "touchAt": f.get("touchAt"),
                "entry": f.get("entry") or 1,
                "result": {"R": r["R"], "at": r["at"]},
                "rank": (
                    -lb.get(s["family"], 0.0),
                    -(s.get("n") or 0),
                    f["orderAt"],
                    f["id"],
                ),
            }
        )
    trades.sort(key=lambda f: (f["orderAt"], f["rank"]))
    return setups, fams, trades


def episodes(fams, trades):
    """Every family setting up on every take of its level: (family, coin, touch, end, traded at)."""
    traded = {}
    for f in trades:
        if f["touchAt"]:
            k = (f["family"], f["coin"], f["touchAt"])
            traded[k] = min(traded.get(k, f["orderAt"]), f["orderAt"])
    by_pair = {}
    for name, fm in fams.items():
        for p in fm["pairs"]:
            by_pair.setdefault(p, []).append(name)
    out, matched = [], set()
    for coin in COINS:
        rows = json.load(
            open(os.path.join(TAKES, f"takes-{coin}.json"), encoding="utf-8")
        )
        for pair, first, start, end, touch, r5, r15, c5, c15 in rows:
            for name in by_pair.get(pair, ()):
                fm = fams[name]
                if first not in fm["sides"]:
                    continue
                k = (name, coin, touch)
                at = traded.get(k)
                if at is not None:
                    matched.add(k)
                    stop = at
                else:
                    T = (
                        {"5": r5, "15": r15}
                        if fm["kind"] == "rev"
                        else {"5": c5, "15": c15}
                    )
                    ts = [T[c] for c in fm["confs"] if T.get(c) and T[c] >= touch]
                    stop = max(ts) if ts else (end or touch + 6 * 3600000)
                out.append((touch, stop, name, coin, at))
    out.sort()
    l_trades = sum(1 for k in traded if fams[k[0]]["pairs"])
    return out, {"takesMatched": len(matched), "tradedTakes": l_trades}


def training(fams, trades, eps, y):
    """The numbers of year y from the years before it: the average, each setup, each family and its chance, the bands."""
    t1 = year_start(y)
    tr = [f for f in trades if f["result"]["at"] < t1]
    avg_r = TB.record(tr)
    avg = {
        "p": avg_r["won"] / max(1, avg_r["n"]),
        "winR": avg_r["winR"] or 1.5,
        "lossR": avg_r["lossR"] or 1.0,
        "hours": avg_r["hours"] or 2.0,
    }
    by_set, by_fam = {}, {}
    for f in tr:
        by_set.setdefault(f["key"], []).append(f)
        by_fam.setdefault(f["family"], []).append(f)
    takes, took = {}, {}
    for touch, _stop, name, _coin, at in eps:
        if touch >= t1:
            break
        takes[name] = takes.get(name, 0) + 1
        if at is not None:
            took[name] = took.get(name, 0) + 1
    avg_chance = sum(took.values()) / max(1, sum(takes.values()))
    no_take = sum(1 for n, fm in fams.items() if fm["pairs"] and not takes.get(n))
    setv = {k: TB.value(TB.record(v), avg) for k, v in by_set.items()}
    famv = {
        n: TB.value(
            TB.record(by_fam.get(n, [])),
            avg,
            chance=(took.get(n, 0) / takes[n]) if takes.get(n) else avg_chance,
        )
        for n in fams
    }
    weighted = sorted(
        v["value"] for k, v in setv.items() for _ in range(max(1, v["n"]))
    )

    def q(p):
        return (
            weighted[min(len(weighted) - 1, int(p * len(weighted)))]
            if weighted
            else 0.0
        )

    return {
        "avg": avg,
        "set": setv,
        "fam": famv,
        "defaultSet": TB.value(None, avg),
        "bands": {"band": q(0.67), "top": q(0.90)},
        "avgChance": avg_chance,
        "familiesWithoutTakes": no_take,
    }


class World:
    def __init__(self, fams, trades, eps):
        self.trades = trades
        self.groups = {}
        for f in trades:
            self.groups.setdefault(f["orderAt"], []).append(f)
        self.times = sorted(self.groups)
        self.eps = eps
        self.by_take = {}
        for f in trades:
            if f["touchAt"]:
                self.by_take.setdefault(
                    (f["family"], f["coin"], f["touchAt"]), []
                ).append(f)
        self.train = {y: training(fams, trades, eps, y) for y in (2, 3, 4, 5)}
        # the families setting up at each moment a trade enters
        self.active = {}
        live, j = [], 0
        for t in self.times:
            while j < len(eps) and eps[j][0] <= t:
                live.append(eps[j])
                j += 1
            live = [e for e in live if e[1] > t]
            here = {(f["family"], f["coin"], f["touchAt"]) for f in self.groups[t]}
            self.active[t] = [e for e in live if (e[2], e[3], e[0]) not in here]

    def tr(self, t):
        return self.train[min(5, max(2, year_of(t)))]

    def val_trade(self, f):
        T = self.tr(f["orderAt"])
        return T["set"].get(f["key"]) or T["defaultSet"]


def play(
    W,
    start,
    mode="A",
    brake="none",
    wait_min=60,
    rng=None,
    ease=False,
    after_loss=False,
    until=None,
    first_only=True,
):
    """One account from `start` (first_only: until it passes or touches the floor; else until `until` with restarts)."""
    b = TB._Book(CFG, start)
    i = bisect.bisect_left(W.times, start)
    free_at, stopped_days, per_day, low_room = start, set(), {}, None
    taken = []

    def risk_now(t, s):
        r = CFG["riskPct"]
        if ease and s["equity"] >= 8 - TB.EPS:
            r = 0.5
        if after_loss and (TB._day(t) - 1) in stopped_days:
            r = 0.5
        return r

    def try_take(f, t):
        nonlocal low_room
        s = b.state(t)
        r = risk_now(t, s)
        left = s["equity"] - CFG["floorPct"]
        if left <= TB.EPS:
            return False
        r = min(
            r, left
        )  # the book's own sizing: a trade may touch the floor, never cross it
        if b.open or s["lost"] + r > CFG["dayBudgetPct"] + TB.EPS:
            return False
        b.take(f, r)
        taken.append((f, r))
        per_day[TB._day(t)] = per_day.get(TB._day(t), 0) + 1
        room = s["equity"] - r - CFG["floorPct"]
        low_room = room if low_room is None else min(low_room, room)
        return True

    while i < len(W.times):
        t = W.times[i]
        i += 1
        if until is not None and t >= until:
            break
        if t < free_at:
            continue
        s = b.state(t)
        if first_only and b.accounts[0]["result"]:
            break
        if b.open:
            continue
        d = TB._day(t)
        if s["lost"] + CFG["riskPct"] > CFG["dayBudgetPct"] + TB.EPS:
            stopped_days.add(d)
            continue
        T = W.tr(t)
        room = s["equity"] - CFG["floorPct"]
        if mode == "D" and brake == "none":
            # the random baseline: one candidate of all, each with the same chance, picked before any is built (fast)
            g, act = W.groups[t], W.active[t]
            k = rng.randrange(len(g) + len(act))
            if k < len(g):
                try_take(g[k], t)
                continue
            ch = ("wait", {"ep": act[k - len(g)]}, t + 60 * 60000)
        else:
            ch = pick(W, t, T, room, d, per_day, mode, brake, wait_min, rng)
        if not ch:
            continue
        if ch[0] == "take":
            try_take(ch[1]["f"], t)
            continue
        touch, stop, name, coin, at = ch[1]["ep"]
        until_w = ch[2]
        if at is not None and at <= until_w:
            cands = W.by_take.get((name, coin, touch)) or []
            cands = [f for f in cands if f["orderAt"] == at]
            if cands:
                f = min(cands, key=lambda f: (-W.val_trade(f)["value"], f["rank"]))
                try_take(f, at)
                free_at = at + 1
                continue
        free_at = min(until_w, stop)
    return finish(b, start, until, first_only, taken, low_room, stopped_days)


def pick(W, t, T, room, d, per_day, mode, brake, wait_min, rng):
    """The candidates on this candle and the book's choice among them (trader_book.choose)."""
    ent = []
    for f in W.groups[t]:
        v = W.val_trade(f)
        ent.append({"value": v["value"], "rank": f["rank"], "f": f, "t": t})
    setting = []
    for touch, stop, name, coin, at in W.active[t]:
        v = T["fam"][name]
        setting.append(
            {
                "value": v["value"],
                "rank": (0,),
                "ep": (touch, stop, name, coin, at),
                "t": t,
            }
        )
    if brake != "none":
        n = per_day.get(d, 0)
        ent = [c for c in ent if TB.brake_allows(c, room, brake, T["bands"], n)]
        setting = [c for c in setting if TB.brake_allows(c, room, brake, T["bands"], n)]
    return TB.choose(ent, setting, mode=mode, wait_min=wait_min, rng=rng)


def finish(b, start, until, first_only, taken, low_room, stopped_days):
    """The first account's numbers once the play ends: its result, days, drawdown (closed balance) and lowest room."""
    end = b.accounts[0]["end"] or Y4 + 400 * TB.DAY
    b.state(end if first_only or until is None else until)
    a0 = b.accounts[0]
    eq = peak = dd = 0.0
    for x in sorted(
        (x for x in a0["trades"] if x.get("exitAt")), key=lambda x: x["exitAt"]
    ):
        eq += x["pnlPct"]
        peak = max(peak, eq)
        dd = max(dd, peak - eq)
    return {
        "result": a0["result"],
        "days": (a0["end"] - start) / TB.DAY if a0["end"] else None,
        "dd": dd,
        "lowRoom": low_room,
        "taken": taken,
        "accounts": b.accounts,
        "stoppedDays": len(stopped_days),
    }


def evaluations(W, y, **kw):
    out = []
    s = year_start(y)
    while s < year_start(y + 1):
        out.append(play(W, int(s), **kw))
        s += WEEK
    return out


def summary(evs):
    fin = [e for e in evs if e["result"]]
    ps = sorted(e["days"] for e in fin if e["result"] == "passed")
    won = sum(1 for e in evs for f, _ in e["taken"] if f["result"]["R"] > 0)
    n = sum(len(e["taken"]) for e in evs)
    return {
        "starts": len(evs),
        "finished": len(fin),
        "passRate": len(ps) / len(fin) if fin else None,
        "medianDays": statistics.median(ps) if ps else None,
        "slowest": max(ps) if ps else None,
        "worstDD": max((e["dd"] for e in evs), default=0.0),
        "lowRoom": min(
            (e["lowRoom"] for e in evs if e["lowRoom"] is not None), default=None
        ),
        "winRate": won / n if n else None,
        "trades": n,
        "stoppedDays": sum(e["stoppedDays"] for e in evs),
    }


def year_run(W, y, **kw):
    """One account from the year's start, restarted at each pass or floor, to the year's end: the trades as taken."""
    r = play(
        W, int(year_start(y)), until=int(year_start(y + 1)), first_only=False, **kw
    )
    return r


def bad_luck(rs, per_day, n=10000, seed=7):
    rng = random.Random(seed)
    floor = 0
    days = []
    for _ in range(n):
        x = rs[:]
        rng.shuffle(x)
        eq = 0.0
        for k, r in enumerate(x, 1):
            eq += r * CFG["riskPct"]
            if eq <= CFG["floorPct"] + TB.EPS:
                floor += 1
                break
            if eq >= CFG["targetPct"] - TB.EPS:
                days.append(k / per_day)
                break
    days.sort()

    def q(p):
        return days[min(len(days) - 1, int(p * len(days)))] if days else None

    return {
        "floorChance": floor / n,
        "fast10": q(0.1),
        "median": q(0.5),
        "slow10": q(0.9),
    }


def variant(W, name, mode, wait_min=60, brake="none", seeds=None, shuffles=10000, **kw):
    t0 = time.time()
    years = {}
    pooled = []
    rs, span = [], 0.0
    for y in (2, 3, 4):
        if mode == "D":
            evs = []
            for k in range(seeds or 1):
                evs.append(
                    evaluations(
                        W,
                        y,
                        mode="D",
                        wait_min=60,
                        brake=brake,
                        rng=random.Random(1000 * k + y),
                        **kw,
                    )
                )
            years[y] = [summary(e) for e in evs]
            continue
        evs = evaluations(W, y, mode=mode, wait_min=wait_min, brake=brake, **kw)
        years[y] = summary(evs)
        pooled += evs
        run = year_run(W, y, mode=mode, wait_min=wait_min, brake=brake, **kw)
        rs += [f["result"]["R"] for f, _ in run["taken"]]
        span += YEAR / TB.DAY
        years[y]["yearTrades"] = len(run["taken"])
        years[y]["yearWinRate"] = sum(
            1 for f, _ in run["taken"] if f["result"]["R"] > 0
        ) / max(1, len(run["taken"]))
        years[y]["yearAccounts"] = [
            (a["result"], round(a["equityPct"], 2)) for a in run["accounts"]
        ]
    out = {"name": name, "years": years, "secs": round(time.time() - t0, 1)}
    if mode != "D":
        out["pooled"] = summary(pooled)
        out["pooled"]["yearWinRate"] = sum(1 for r in rs if r > 0) / max(1, len(rs))
        out["badLuck"] = bad_luck(rs, len(rs) / span if span else 1, n=shuffles)
    return out


def judge(v, a, seeds_med=None):
    """The written judge: safety first, then the yearly pass rates, then speed or win rate, then the random seeds."""
    P, A = v["pooled"], a["pooled"]
    why = []
    if (P["slowest"] or 0) > (A["slowest"] or 0) + 1e-9:
        why.append("slower slowest pass")
    if P["worstDD"] > A["worstDD"] + 1e-9:
        why.append("deeper drawdown")
    if (P["lowRoom"] if P["lowRoom"] is not None else 99) < (
        A["lowRoom"] if A["lowRoom"] is not None else 99
    ) - 1e-9:
        why.append("closer to the floor")
    if v["badLuck"]["floorChance"] > a["badLuck"]["floorChance"] + 1e-12:
        why.append("higher floor chance in the bad luck test")
    for y in (2, 3, 4):
        if (v["years"][y]["passRate"] or 0) < (a["years"][y]["passRate"] or 0) - 1e-12:
            why.append(f"lower pass rate in year {y}")
    fast = (
        P["medianDays"] is not None
        and A["medianDays"] is not None
        and P["medianDays"] <= 0.9 * A["medianDays"]
    )
    better = (P["yearWinRate"] or 0) >= (A["yearWinRate"] or 0) + 0.02
    if not (fast or better):
        why.append("neither 10 percent faster nor 2 points more won")
    if seeds_med is not None:
        beat = sum(
            1
            for m in seeds_med
            if m is not None and P["medianDays"] is not None and P["medianDays"] < m
        )
        if beat < 0.95 * len(seeds_med):
            why.append(f"beats only {beat} of {len(seeds_med)} random seeds")
    return {"wins": not why, "why": why}


def safer(v, a):
    """The brakes' judge: safer on one safety number at least, worse on none, no yearly pass rate lower."""
    P, A = v["pooled"], a["pooled"]
    worse = (
        (P["slowest"] or 0) > (A["slowest"] or 0) + 1e-9
        or P["worstDD"] > A["worstDD"] + 1e-9
        or (P["lowRoom"] or 0) < (A["lowRoom"] or 0) - 1e-9
        or v["badLuck"]["floorChance"] > a["badLuck"]["floorChance"] + 1e-12
        or any(
            (v["years"][y]["passRate"] or 0) < (a["years"][y]["passRate"] or 0) - 1e-12
            for y in (2, 3, 4)
        )
    )
    better = (
        (P["slowest"] or 0) < (A["slowest"] or 0) - 1e-9
        or P["worstDD"] < A["worstDD"] - 1e-9
        or (P["lowRoom"] or 0) > (A["lowRoom"] or 0) + 1e-9
        or v["badLuck"]["floorChance"] < a["badLuck"]["floorChance"] - 1e-12
    )
    return {"wins": better and not worse, "worse": worse, "better": better}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seeds", type=int, default=200)
    ap.add_argument("--shuffles", type=int, default=10000)
    args = ap.parse_args()
    t0 = time.time()
    setups, fams, trades = load()
    eps, match = episodes(fams, trades)
    W = World(fams, trades, eps)
    print(
        f"loaded {len(trades)} trades, {len(eps)} setting up episodes, {match} in {time.time() - t0:.0f}s",
        flush=True,
    )
    data = {
        "trades": len(trades),
        "episodes": len(eps),
        "match": match,
        "training": {
            y: {
                "avg": W.train[y]["avg"],
                "bands": W.train[y]["bands"],
                "avgChance": W.train[y]["avgChance"],
                "familiesWithoutTakes": W.train[y]["familiesWithoutTakes"],
            }
            for y in (2, 3, 4)
        },
    }
    res = {}
    for name, mode, wait in [
        ("A", "A", 0),
        ("B", "B", 0),
        ("C30", "C", 30),
        ("C60", "C", 60),
    ]:
        res[name] = variant(W, name, mode, wait_min=wait, shuffles=args.shuffles)
        print(
            name,
            json.dumps(res[name]["pooled"]),
            json.dumps(res[name]["badLuck"]),
            flush=True,
        )
    d = variant(W, "D", "D", seeds=args.seeds)
    seeds_med = []
    for k in range(args.seeds):
        ds = sorted(
            x
            for y in (2, 3, 4)
            for x in [d["years"][y][k]["medianDays"]]
            if x is not None
        )
        seeds_med.append(statistics.median(ds) if ds else None)
    res["D"] = {
        "name": "D",
        "seedMedianDays": seeds_med,
        "yearsPassRate": {y: [s["passRate"] for s in d["years"][y]] for y in (2, 3, 4)},
    }
    print(
        "D seeds median days: min",
        min(m for m in seeds_med if m),
        "median",
        statistics.median([m for m in seeds_med if m]),
        flush=True,
    )
    verdicts = {n: judge(res[n], res["A"], seeds_med) for n in ("B", "C30", "C60")}
    winners = [n for n in ("B", "C30", "C60") if verdicts[n]["wins"]]
    chosen = (
        max(
            winners,
            key=lambda n: (
                res[n]["pooled"]["passRate"] or 0,
                -(res[n]["pooled"]["medianDays"] or 1e9),
            ),
        )
        if winners
        else "A"
    )
    mode, wait = {"A": ("A", 0), "B": ("B", 0), "C30": ("C", 30), "C60": ("C", 60)}[
        chosen
    ]
    brakes = {}
    for br in ("gentle", "strict"):
        brakes[br] = variant(
            W, f"{chosen}+{br}", mode, wait_min=wait, brake=br, shuffles=args.shuffles
        )
        brakes[br]["verdict"] = safer(brakes[br], res[chosen])
        print(br, json.dumps(brakes[br]["pooled"]), brakes[br]["verdict"], flush=True)
    brake = next(
        (b for b in ("strict", "gentle") if brakes[b]["verdict"]["wins"]), "none"
    )
    base = res[chosen] if brake == "none" else brakes[brake]
    prot = {}
    for pn, kw in (("ease", {"ease": True}), ("afterLoss", {"after_loss": True})):
        prot[pn] = variant(
            W,
            f"{chosen}+{brake}+{pn}",
            mode,
            wait_min=wait,
            brake=brake,
            shuffles=args.shuffles,
            **kw,
        )
        prot[pn]["verdict"] = judge(prot[pn], base)
        prot[pn]["safer"] = safer(prot[pn], base)
        print(pn, json.dumps(prot[pn]["pooled"]), prot[pn]["verdict"], flush=True)
    data.update(
        variants=res,
        verdicts=verdicts,
        chosen=chosen,
        brakes=brakes,
        brake=brake,
        protections=prot,
        secs=round(time.time() - t0),
    )
    with open(os.path.join(HERE, "best_trade.json"), "w", encoding="utf-8") as fh:
        json.dump(data, fh, indent=1, default=str)
    print(
        "chosen", chosen, "brake", brake, "verdicts", json.dumps(verdicts), flush=True
    )


if __name__ == "__main__":
    main()
