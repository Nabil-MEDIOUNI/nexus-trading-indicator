"""The deep research, stage 2 (00_rules.md, "The deep research", stage 2): the 11,306 trades of the eight families
(04_setups/found.json) joined to their base rows (autopsy-s1-full), to the 5m replay (03_judge/loss_autopsy.js, autopsyL) and
to the 1m reading of the stop (stop_1m.js). Winners and losers apart: what stood at the order, how the stop was hit, what the
losers' best excursion was, what 1R and the next level would have paid. The five biggest differences are the features with
the largest gap in win rate between their lowest and highest quarter (500 trades or more in each). Then which of them the 98
setups' conditions already use. No change is made here. Writes 08_deep/winners_losers.md and .json.

    python cockpit/research/autopsy/08_deep/winners_losers.py
"""

import glob
import json
import os
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
LOCAL = os.environ.get("LOCALAPPDATA", os.path.expanduser("~"))
DEEP = os.environ.get("DEEP_OUT") or os.path.join(
    LOCAL, "nexus-cockpit", "research", "deep"
)
BASE = os.path.join(LOCAL, "nexus-cockpit", "research", "autopsy-s1-full")
SETUPS = os.path.join(HERE, "..", "04_setups")
EPOCH = 1483228800000
MIN = 60000
MIN_Q = 500
WNAME = {
    1: "Asia",
    2: "London",
    3: "after London",
    4: "New York AM",
    5: "New York midday",
    6: "New York PM",
    7: "after New York PM",
}
WD = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]


def load_base():
    rows, cols, acols = {}, None, None
    for f in sorted(glob.glob(os.path.join(BASE, "baseL-*.json"))):
        m = json.load(open(f, encoding="utf-8"))
        X = np.fromfile(f[:-5] + ".f32", dtype=np.float32).reshape(
            m["n"], len(m["cols"])
        )
        cols = m["cols"]
        ci = {c: i for i, c in enumerate(cols)}
        af = f.replace("baseL-", "autopsyL-")
        am = json.load(open(af, encoding="utf-8"))
        AX = np.fromfile(af[:-5] + ".f32", dtype=np.float32).reshape(
            am["n"], len(am["cols"])
        )
        acols = am["cols"]
        arow = {int(r): k for k, r in enumerate(AX[:, 0])}
        for r in range(m["n"]):
            key = (
                m["coin"],
                int(X[r, ci["confAt"]]),
                int(X[r, ci["side"]]),
                int(X[r, ci["conf"]]),
            )
            rows[key] = (X[r], AX[arow[r]] if r in arow else None)
    return rows, {c: i for i, c in enumerate(cols)}, {c: i for i, c in enumerate(acols)}


def main():
    t0 = time.time()
    found = json.load(open(os.path.join(SETUPS, "found.json"), encoding="utf-8"))
    setups = json.load(open(os.path.join(SETUPS, "setups.json"), encoding="utf-8"))[
        "setups"
    ]
    fam_of = {s["name"]: s["family"] for s in setups}
    stop1m = json.load(open(os.path.join(DEEP, "stop1m.json"), encoding="utf-8"))
    rows, ci, ai = load_base()
    # one record per distinct base row (a trade two setups of one family share is one trade)
    recs, seen = [], set()
    for t in found:
        key = (
            t["coin"],
            (t["orderAt"] - EPOCH) // MIN,
            t["side"],
            1 if t["tf"] == "5m" else 2,
        )
        if key in seen or key not in rows:
            continue
        seen.add(key)
        X, A = rows[key]
        s1 = stop1m.get(t["id"], {})
        recs.append((t, X, A, s1, fam_of.get(t["setup"]) or t["setup"].split(",")[0]))
    n = len(recs)
    R = np.array([r[0]["result"]["R"] for r in recs])
    won = R > 0
    side = np.array([r[1][ci["side"]] for r in recs])
    up = side == 1

    def col(c):
        return np.array([r[1][ci[c]] if c in ci else np.nan for r in recs], dtype=float)

    def acol(c):
        return np.array(
            [r[2][ai[c]] if r[2] is not None else np.nan for r in recs], dtype=float
        )

    def s1col(c):
        return np.array(
            [r[3].get(c, np.nan) if r[3] else np.nan for r in recs], dtype=float
        )

    feats = {}
    # the structure at the order, with the trade (1), against (-1), none (0)
    for tf, w in (
        ("15m", "15m"),
        ("1h", "1H"),
        ("4h", "4H"),
        ("1d", "Daily"),
        ("1w", "Weekly"),
    ):
        feats[f"{w} swing structure"] = ("code", side * col(f"sw_{tf}"))
        feats[f"{w} internal structure"] = ("code", side * col(f"in_{tf}"))
        feats[f"{w} EMA"] = ("code", side * col(f"ema_{tf}"))
        feats[f"candles since the {w} change of character"] = (
            "num",
            col(f"chochAge_{tf}"),
        )
    feats["5m swing bias"] = ("code", side * col("swBias"))
    feats["5m EMA"] = ("code", side * col("emaState"))
    # where the entry sat
    feats["position in the swing leg"] = ("num", col("swLegPos"))
    feats["position in the previous day's range toward the trade"] = (
        "num",
        np.where(up, col("dayPos"), 1 - col("dayPos")),
    )
    feats["position in today's range toward the trade"] = (
        "num",
        np.where(up, col("todayPos"), 1 - col("todayPos")),
    )
    feats["the window's open in yesterday's range"] = ("num", col("openPosPD"))
    # what stood ahead
    feats["levels in the path before 1.5R"] = ("num", col("pathNSweep"))
    feats["nearest level ahead in R"] = ("num", col("pathNearestRSweep"))
    feats["nearest level behind in R"] = ("num", col("againstNearestRSweep"))
    for nm, hi, lo in (
        ("previous day", "pdh", "pdl"),
        ("previous 4H", "p4h", "p4l"),
        ("previous week", "pwh", "pwl"),
    ):
        feats[f"{nm} level distance ahead"] = (
            "num",
            np.abs(np.where(up, col(hi + "Dist"), col(lo + "Dist"))),
        )
    for tf in ("own", "1h", "4h"):
        w = {"own": "5m", "1h": "1H", "4h": "4H"}[tf]
        feats[f"FVG {w} distance ahead"] = (
            "num",
            np.abs(np.where(up, col(f"fvgAbove_{tf}"), col(f"fvgBelow_{tf}"))),
        )
        feats[f"order block {w} distance ahead"] = (
            "num",
            np.abs(np.where(up, col(f"obAbove_{tf}"), col(f"obBelow_{tf}"))),
        )
    for tf in ("15m", "1h", "4h"):
        w = {"15m": "15m", "1h": "1H", "4h": "4H"}[tf]
        feats[f"S/R channel {w} distance ahead"] = (
            "num",
            np.abs(np.where(up, col(f"srAbove_{tf}"), col(f"srBelow_{tf}"))),
        )
    for tf in ("15m", "1h"):
        w = {"15m": "15m", "1h": "1H"}[tf]
        feats[f"Liquidity Swings {w} distance ahead"] = (
            "num",
            np.abs(np.where(up, col(f"liqAbove_{tf}"), col(f"liqBelow_{tf}"))),
        )
    # the sweep and the turn
    feats["the sweep's depth in 1H ATRs"] = ("num", col("depthAtr"))
    feats["risk percent with the sweep stop"] = ("num", col("riskPctSweep"))
    feats["sweep stop in ATRs"] = ("num", col("stopAtrSweep"))
    feats["the reference range percent"] = ("num", col("refRangePct"))
    feats["minutes from the take to the turn"] = (
        "num",
        col("confMin") - col("touchMin"),
    )
    feats["minutes from the window's start to the take"] = ("num", col("touchMin"))
    feats["minutes from the window's start to the confirmation"] = (
        "num",
        col("confMin"),
    )
    feats["the confirmation is a change of character"] = ("code", col("confChoch"))
    # volume
    feats["5m relative volume at the turn"] = ("num", col("relVol"))
    for tf, w in (("15m", "15m"), ("1h", "1H"), ("4h", "4H")):
        feats[f"{w} relative volume"] = ("num", col(f"relVol_{tf}"))
        feats[f"{w} RSI on the trade's side"] = ("num", side * (col(f"rsi_{tf}") - 50))
        feats[f"{w} ATR percent"] = ("num", col(f"atrPct_{tf}"))
    feats["5m RSI on the trade's side"] = ("num", side * (col("rsi") - 50))
    feats["5m ATR percent"] = ("num", col("atrPct"))
    for f2 in (
        "zone",
        "zoneHTF",
        "zoneFvg",
        "zoneOb",
        "zoneSr",
        "premium",
        "trendWith",
        "trendAgainst",
        "topDown",
        "d1IntWith",
        "h4IntWith",
        "h1With",
        "m15With",
        "volTake",
        "volConf",
        "volLeg",
        "shallow",
        "quick",
        "disp",
        "weekend",
        "takesPD",
        "takesP4",
        "takesEq",
        "rejected",
        "lateTake",
        "firstHalf",
        "htfLevel",
        "liqLevel",
        "tightRef",
        "clearPath",
        "refReversed",
        "refContinued",
        "refNothing",
        "trapTurn",
    ):
        feats[f"second round: {f2}"] = ("code", col(f"f2_{f2}"))
    feats["weekday"] = ("code", col("weekday"))
    feats["what London did today"] = ("code", col("seqLondon"))
    feats["what New York AM did today"] = ("code", col("seqNYAM"))
    feats["the 5m turn before the 15m turn"] = ("code", col("m5Before"))
    feats["year of the four"] = ("code", col("year"))
    feats["hour New York"] = ("num", col("hourNY"))
    # the difference of each feature between winners and losers
    diffs = []
    for name, (kind, v) in feats.items():
        f = np.isfinite(v)
        if f.sum() < 2 * MIN_Q:
            continue
        rec = {
            "feature": name,
            "kind": kind,
            "n": int(f.sum()),
            "meanWin": float(v[f & won].mean()),
            "meanLoss": float(v[f & ~won].mean()),
        }
        if kind == "num":
            qs = np.quantile(v[f], [0.25, 0.5, 0.75])
            bins = np.digitize(v, qs)  # 0 lowest quarter .. 3 highest
            parts = []
            for b in range(4):
                m = f & (bins == b)
                parts.append(
                    {
                        "quarter": b + 1,
                        "n": int(m.sum()),
                        "win": float(won[m].mean()) if m.any() else None,
                        "lo": float(v[m].min()) if m.any() else None,
                        "hi": float(v[m].max()) if m.any() else None,
                    }
                )
            okq = [p for p in parts if p["n"] >= MIN_Q]
            if len(okq) >= 2:
                rec["quarters"] = parts
                rec["gap"] = max(p["win"] for p in okq) - min(p["win"] for p in okq)
                rec["lowWin"] = okq[0]["win"]
                rec["highWin"] = okq[-1]["win"]
                rec["direction"] = (
                    "higher is better"
                    if okq[-1]["win"] > okq[0]["win"]
                    else "lower is better"
                )
        else:
            vals = np.unique(v[f])
            parts = []
            for x in vals:
                m = f & (v == x)
                parts.append(
                    {"value": float(x), "n": int(m.sum()), "win": float(won[m].mean())}
                )
            okq = [p for p in parts if p["n"] >= MIN_Q]
            if len(okq) >= 2:
                rec["values"] = parts
                rec["gap"] = max(p["win"] for p in okq) - min(p["win"] for p in okq)
                best = max(okq, key=lambda p: p["win"])
                worst = min(okq, key=lambda p: p["win"])
                rec["direction"] = (
                    f"{best['value']:g} wins {100 * best['win']:.1f} on {best['n']}, {worst['value']:g} wins {100 * worst['win']:.1f} on {worst['n']}"
                )
        if "gap" in rec:
            diffs.append(rec)
    diffs.sort(key=lambda r: -r["gap"])
    # the losers' and winners' anatomy
    lose = ~won
    anat = {
        "trades": int(n),
        "won": int(won.sum()),
        "winRate": float(won.mean()),
        "avgR": float(R.mean()),
        "losers": {
            "n": int(lose.sum()),
            "stopWicked5m": float(np.nanmean(acol("closeThrough")[lose] == 0)),
            "stopWicked1m": float(np.nanmean(s1col("closeThrough1m")[lose] == 0)),
            "backWithin3": float(np.nanmean(acol("back3")[lose])),
            "backWithin6": float(np.nanmean(acol("back6")[lose])),
            "backWithin12": float(np.nanmean(acol("back12")[lose])),
            "back15min": float(np.nanmean(s1col("back15")[lose])),
            "back30min": float(np.nanmean(s1col("back30")[lose])),
            "back60min": float(np.nanmean(s1col("back60")[lose])),
            "pastStopR_1m_quartiles": [
                float(x)
                for x in np.nanpercentile(s1col("pastStopR")[lose], [25, 50, 75])
            ],
            "earlyEntry48": float(np.nanmean(acol("early48")[lose])),
            "neverTurn": float(np.nanmean(acol("neverTurn")[lose])),
            "bestR_quartiles": [
                float(x) for x in np.nanpercentile(acol("bestR")[lose], [25, 50, 75])
            ],
            "bestOver05R": float(np.nanmean(acol("bestR")[lose] >= 0.5)),
            "bestOver1R": float(np.nanmean(acol("bestR")[lose] >= 1.0)),
            "oneRWouldPay": float(np.nanmean(col("R_sweep_R1")[lose] > 0)),
            "levelWouldPay": float(np.nanmean(col("R_sweep_level")[lose] > 0)),
            "levelKnown": float(np.mean(np.isfinite(col("R_sweep_level")[lose]))),
            "minutesToStop_quartiles": [
                float(x) for x in np.nanpercentile(s1col("stopMin")[lose], [25, 50, 75])
            ],
        },
        "winners": {
            "n": int(won.sum()),
            "worst1m_quartiles": [
                float(x) for x in np.nanpercentile(s1col("worst")[won], [25, 50, 75])
            ],
            "worstUnderMinus05R": float(np.nanmean(s1col("worst")[won] <= -0.5)),
            "minutesToTarget_quartiles": [
                float(x)
                for x in np.nanpercentile(s1col("targetMin")[won], [25, 50, 75])
            ],
            "twoRWouldPay": float(np.nanmean(col("R_sweep_R2")[won] > 0)),
            "levelWouldPay": float(np.nanmean(col("R_sweep_level")[won] > 0)),
        },
        "all": {
            "oneR_win": float(np.nanmean(col("R_sweep_R1") > 0)),
            "oneR_avgR": float(np.nanmean(col("R_sweep_R1"))),
            "twoR_win": float(np.nanmean(col("R_sweep_R2") > 0)),
            "twoR_avgR": float(np.nanmean(col("R_sweep_R2"))),
            "level_win": float(np.nanmean(col("R_sweep_level") > 0)),
            "level_avgR": float(np.nanmean(col("R_sweep_level"))),
            "level_n": int(np.isfinite(col("R_sweep_level")).sum()),
        },
    }
    # by family and by window
    fams = sorted(set(r[4] for r in recs))
    by_family = {}
    for fm in fams:
        m = np.array([r[4] == fm for r in recs])
        by_family[fm] = {
            "n": int(m.sum()),
            "win": float(won[m].mean()),
            "neverTurn": float(np.nanmean(acol("neverTurn")[m & lose])),
            "stopWicked": float(np.nanmean(acol("closeThrough")[m & lose] == 0)),
            "back6": float(np.nanmean(acol("back6")[m & lose])),
        }
    # which of the differences the setups' conditions use
    used = {}
    for s in setups:
        for c in s["rule"]["conds"]:
            used[c["feature"]] = used.get(c["feature"], 0) + 1
    alias = {
        "5m relative volume at the turn": "5m relative volume",
        "minutes from the take to the turn": None,
        "year of the four": None,
    }
    for d in diffs:
        nm = alias.get(d["feature"], d["feature"])
        d["usedBySetups"] = used.get(nm, 0) if nm else 0
    out = {
        "written": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "anatomy": anat,
        "byFamily": by_family,
        "differences": diffs,
    }
    json.dump(
        out,
        open(os.path.join(HERE, "winners_losers.json"), "w", encoding="utf-8"),
        indent=1,
    )
    write(out)
    print(
        json.dumps(
            {"trades": n, "features": len(diffs), "seconds": round(time.time() - t0)}
        )
    )


def pct(x):
    return "-" if x is None else f"{100 * x:.1f}"


def write(out):
    a = out["anatomy"]
    L = ["# The winners and the losers of the eight families (stage 2)", ""]
    L.append(
        f"Written {out['written'][:16].replace('T', ' ')} Berlin by `08_deep/winners_losers.py`. The 11,306 trades of `04_setups/found.json` (the last four years to today), {a['trades']} distinct trades once a trade two setups of one family share is counted once, joined to their base rows (`autopsy-s1-full`), the 5m replay (`autopsyL`) and the 1m reading of the stop (`stop_1m.js`). {a['won']} won, {pct(a['winRate'])} percent, {a['avgR']:+.2f}R a trade. A gap of 4 points between two quarters of about 2,800 trades is three standard errors."
    )
    L.append("")
    L.append("## The losers")
    L.append("")
    lo = a["losers"]
    L.append(
        f"- {lo['n']} losers. The stop was wicked and not closed through on the 5m candle in {pct(lo['stopWicked5m'])} percent, on the 1m candle in {pct(lo['stopWicked1m'])}."
    )
    L.append(
        f"- Price was back at the entry within 3, 6 and 12 candles after the stop in {pct(lo['backWithin3'])}, {pct(lo['backWithin6'])} and {pct(lo['backWithin12'])} percent, within 15, 30 and 60 minutes on the 1m candles in {pct(lo['back15min'])}, {pct(lo['back30min'])} and {pct(lo['back60min'])}."
    )
    L.append(
        f"- How far past the stop price went within the hour, in R: {' / '.join(f'{x:.2f}' for x in lo['pastStopR_1m_quartiles'])} (quartiles)."
    )
    L.append(
        f"- The target came within 48 candles after the stop (an early entry) in {pct(lo['earlyEntry48'])} percent. The turn was never a turn (the next candle closed back, no excursion past 0.3R) in {pct(lo['neverTurn'])}."
    )
    L.append(
        f"- The losers' best excursion before the stop, in R: {' / '.join(f'{x:.2f}' for x in lo['bestR_quartiles'])} (quartiles). {pct(lo['bestOver05R'])} percent reached 0.5R, {pct(lo['bestOver1R'])} reached 1R."
    )
    L.append(
        f"- 1R would have paid in {pct(lo['oneRWouldPay'])} percent of the losers. The next level (known for {pct(lo['levelKnown'])} percent of them) would have paid in {pct(lo['levelWouldPay'])}."
    )
    L.append(
        f"- Minutes from the entry to the stop: {' / '.join(f'{x:.0f}' for x in lo['minutesToStop_quartiles'])} (quartiles)."
    )
    L.append("")
    L.append("## The winners")
    L.append("")
    w = a["winners"]
    L.append(
        f"- {w['n']} winners. Their worst excursion before the target, in R on the 1m candles: {' / '.join(f'{x:.2f}' for x in w['worst1m_quartiles'])} (quartiles). {pct(w['worstUnderMinus05R'])} percent went under -0.5R first."
    )
    L.append(
        f"- Minutes from the entry to the target: {' / '.join(f'{x:.0f}' for x in w['minutesToTarget_quartiles'])} (quartiles)."
    )
    L.append(
        f"- 2R would have paid in {pct(w['twoRWouldPay'])} percent of the winners, the next level in {pct(w['levelWouldPay'])}."
    )
    L.append("")
    L.append("## The exits on all the trades")
    L.append("")
    al = a["all"]
    L.append("| Exit | Won | R a trade |")
    L.append("|---|---|---|")
    L.append(f"| 1R | {pct(al['oneR_win'])} | {al['oneR_avgR']:+.2f} |")
    L.append(f"| 1.5R (the families' own) | {pct(a['winRate'])} | {a['avgR']:+.2f} |")
    L.append(f"| 2R | {pct(al['twoR_win'])} | {al['twoR_avgR']:+.2f} |")
    L.append(
        f"| The next level, on the {al['level_n']} trades where it stood 1.5R or more away | {pct(al['level_win'])} | {al['level_avgR']:+.2f} |"
    )
    L.append("")
    L.append("## By family")
    L.append("")
    L.append(
        "| Family | Trades | Won | Losers never a turn | Stop wicked | Back at the entry within 6 candles |"
    )
    L.append("|---|---|---|---|---|---|")
    for fm, x in sorted(out["byFamily"].items(), key=lambda kv: -kv[1]["n"]):
        L.append(
            f"| {fm} | {x['n']} | {pct(x['win'])} | {pct(x['neverTurn'])} | {pct(x['stopWicked'])} | {pct(x['back6'])} |"
        )
    L.append("")
    L.append("## Every feature, by its gap in win rate")
    L.append("")
    L.append(
        "Numbers: the win rate of the lowest and the highest quarter of the feature (the quarters' edges in brackets) and the gap between the best and the worst quarter. Codes: the win rate per value. Used: how many of the 98 setups have a condition on it."
    )
    L.append("")
    L.append(
        "| Feature | Trades | Lowest quarter | Highest quarter | Gap | Direction | Used by setups |"
    )
    L.append("|---|---|---|---|---|---|---|")
    for d in out["differences"]:
        if d["kind"] == "num":
            q = [p for p in d["quarters"] if p["n"] >= MIN_Q]
            q = [q[0], None, None, q[-1]]
            L.append(
                f"| {d['feature']} | {d['n']} | {pct(q[0]['win'])} (up to {q[0]['hi']:.3g}) | {pct(q[3]['win'])} (from {q[3]['lo']:.3g}) | {100 * d['gap']:.1f} | {d['direction']} | {d['usedBySetups']} |"
            )
        else:
            vals = ", ".join(
                f"{p['value']:g}: {pct(p['win'])} on {p['n']}"
                for p in d["values"]
                if p["n"] >= 100
            )
            L.append(
                f"| {d['feature']} | {d['n']} | {vals} | | {100 * d['gap']:.1f} | {d['direction']} | {d['usedBySetups']} |"
            )
    open(os.path.join(HERE, "winners_losers.md"), "w", encoding="utf-8").write(
        "\n".join(L) + "\n"
    )


if __name__ == "__main__":
    main()
