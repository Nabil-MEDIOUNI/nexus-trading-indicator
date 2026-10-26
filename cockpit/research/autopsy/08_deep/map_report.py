"""The deep research, stage 1 (00_rules.md, "The deep research", "The words of the map"): the map of what happens at every
level in every window, from the session map (map_sessions.js, mapS-<coin>.f32) and the indicator level base (level_takes.js,
baseT-<coin>.f32). Counts of takes are given for the learning set and the hold out apart (a count reads no outcome). Every
outcome (turns, excursions, trades) is read on the learning set only. Writes 08_deep/map.md (the tables) and map.json.

    python cockpit/research/autopsy/08_deep/map_report.py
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
WNAME = {
    0: "between Asia and London (no window)",
    1: "Asia",
    2: "London",
    3: "after London",
    4: "New York AM",
    5: "New York midday",
    6: "New York PM",
    7: "after New York PM",
}
WCODE = {"Asia": 1, "London": 2, "Out1": 3, "NYAM": 4, "Out2": 5, "NYPM": 6, "Out3": 7}
REF = {
    "Asia": "Asia's high and low",
    "London": "London's high and low",
    "NYAM": "New York AM's high and low",
    "NYPM": "New York PM's high and low",
    "pLondon": "yesterday's London",
    "pNYAM": "yesterday's New York AM",
    "pNYPM": "yesterday's New York PM",
    "pDay": "yesterday's range",
    "p2NYAM": "New York AM two days ago",
    "p2NYPM": "New York PM two days ago",
    "p2Day": "the range of two days ago",
    "gap": "the overnight range",
}
# the eight families that run (04_setups/setups.md): pair key and kind
FAMILIES = {
    ("Out1|London", 1),
    ("Out3|NYPM", 1),
    ("Out2|NYAM", 1),
    ("London|Asia", 2),
    ("London|Asia", 1),
    ("Asia|pNYPM", 2),
    ("Asia|pDay", 1),
    ("NYPM|NYAM", 1),
}


def load(prefix, cols_keep=None):
    files = sorted(glob.glob(os.path.join(DEEP, f"{prefix}-*.json")))
    parts, meta = [], None
    for f in files:
        m = json.load(open(f, encoding="utf-8"))
        if m["n"] == 0:
            continue
        X = np.fromfile(f[:-5] + ".f32", dtype=np.float32).reshape(
            m["n"], len(m["cols"])
        )
        if cols_keep:
            idx = [m["cols"].index(c) for c in cols_keep]
            X = X[:, idx]
        parts.append(X)
        meta = m
    if not parts:
        return None, None, None
    X = np.concatenate(parts, axis=0)
    cols = cols_keep or meta["cols"]
    return X, {c: i for i, c in enumerate(cols)}, meta


def q(v):
    v = v[np.isfinite(v)]
    if v.size == 0:
        return None
    a = np.percentile(v, [25, 50, 75])
    return [float(x) for x in a]


def fq(x):
    return "-" if x is None else f"{x[0]:.2f} / {x[1]:.2f} / {x[2]:.2f}"


def pct(a, b):
    return "-" if not b else f"{100 * a / b:.1f}"


def share(v):
    f = np.isfinite(v)
    return (int(f.sum()), float((v[f] > 0).mean()) if f.any() else None)


def win_str(n, w):
    return "-" if not n else f"{n} at {100 * w:.1f}"


def avg_r(v):
    f = np.isfinite(v)
    return float(v[f].mean()) if f.any() else None


def r_str(x):
    return "-" if x is None else f"{x:+.2f}"


def sessions():
    X, ci, meta = load("mapS")
    pairs = meta["pairs"]
    learn = X[:, ci["holdout"]] == 0
    out = []
    for pi, key in enumerate(pairs):
        m = X[:, ci["pair"]] == pi
        if not m.any():
            continue
        kz, ref = key.split("|")
        L = X[m & learn]
        n_all, n_hold = int(m.sum()), int((m & ~learn).sum())
        rec = {
            "pair": key,
            "window": WNAME[WCODE[kz]],
            "level": REF.get(ref, ref),
            "takes": n_all,
            "takesLearn": int(L.shape[0]),
            "takesHold": n_hold,
        }
        nL = L.shape[0]
        back = np.isfinite(L[:, ci["backMin"]])
        c5 = np.isfinite(L[:, ci["rev_c5_T"]])
        c15 = np.isfinite(L[:, ci["rev_c15_T"]])
        brk = np.isfinite(L[:, ci["cont_c5_T"]])
        rec["turn5close"] = float(back.mean()) if nL else None
        rec["turn5event"] = float(c5.mean()) if nL else None
        rec["turn15event"] = float(c15.mean()) if nL else None
        rec["break5"] = float(brk.mean()) if nL else None
        rec["reversalByClose"] = float((L[:, ci["during"]] == 1).mean()) if nL else None
        sh = L[:, ci["shadowFirst"]] != 0
        rec["shadowReversal"] = (
            float((L[sh, ci["shadow"]] == 1).mean()) if sh.any() else None
        )
        rec["favRange"] = q(L[:, ci["favRange"]])
        rec["advRange"] = q(L[:, ci["advRange"]])
        rec["favR"] = q(L[:, ci["favR"]])
        rec["advR"] = q(L[:, ci["advR"]])
        rec["depthRange"] = q(L[:, ci["depthRange"]])
        rec["oppKz"] = float(np.nanmean(L[:, ci["oppKz"]])) if nL else None
        rec["oppDay"] = float(np.nanmean(L[:, ci["oppDay"]])) if nL else None
        rec["touchMin"] = q(L[:, ci["touchMin"]])
        rec["turnMin"] = q(L[:, ci["rev_c5_T"]] - L[:, ci["touchMin"]])
        for k in ("rev", "cont"):
            for c in ("c5", "c15"):
                n15, w15 = share(L[:, ci[f"{k}_{c}_sweep_R15"]])
                n2, w2 = share(L[:, ci[f"{k}_{c}_sweep_R2"]])
                nl, wl = share(L[:, ci[f"{k}_{c}_sweep_level"]])
                rec[f"{k}_{c}"] = {
                    "n": n15,
                    "win15": w15,
                    "r15": avg_r(L[:, ci[f"{k}_{c}_sweep_R15"]]),
                    "win2": w2,
                    "r2": avg_r(L[:, ci[f"{k}_{c}_sweep_R2"]]),
                    "nLevel": nl,
                    "levelReached": wl,
                    "rLevel": avg_r(L[:, ci[f"{k}_{c}_sweep_level"]]),
                }
        rec["family"] = [
            "reversal" if (key, 1) in FAMILIES else None,
            "break" if (key, 2) in FAMILIES else None,
        ]
        out.append(rec)
    return out, X, ci, meta


def levels():
    cols = [
        "pair",
        "lvKind",
        "window",
        "holdout",
        "kind",
        "side",
        "takeDir",
        "minInto",
        "favWinR",
        "favWinAtr",
        "fav24R",
        "fav24Atr",
        "advWinAtr",
        "depthAtr",
        "best_c5",
        "best_m1",
        "best_c15",
        "T_c5",
        "T_i5",
        "T_c15",
        "T_i15",
        "T_m1",
        "ok_c5",
        "ok_i5",
        "ok_c15",
        "ok_i15",
        "ok_m1",
        "risk_c5",
        "risk_m1",
        "risk_c15",
        "coin",
        "year",
    ]
    for g in ("c5", "i5", "c15", "i15", "m1"):
        for t in ("R1", "R15", "R2", "lvl"):
            cols.append(f"R_{g}_{t}")
    X, ci, meta = load("baseT", cols)
    if X is None:
        return None, None, None, None
    kinds = meta["kinds"]
    learn = X[:, ci["holdout"]] == 0
    out = []
    for ki, kname in enumerate(kinds):
        for w in range(8):
            m = (X[:, ci["lvKind"]] == ki) & (X[:, ci["window"]] == w)
            if not m.any():
                continue
            rev = m & (X[:, ci["kind"]] == 1)
            n_all, n_hold = int(rev.sum()), int((rev & ~learn).sum())
            R = X[rev & learn]
            C = X[m & learn & (X[:, ci["kind"]] == 2)]
            nL = R.shape[0]
            rec = {
                "level": kname,
                "window": WNAME[w],
                "windowCode": w,
                "takes": n_all,
                "takesLearn": nL,
                "takesHold": n_hold,
            }
            for g in ("c5", "i5", "c15", "i15", "m1"):
                rec[f"turn_{g}"] = (
                    float(np.isfinite(R[:, ci[f"T_{g}"]]).mean()) if nL else None
                )
            rec["break_c5"] = (
                float(np.isfinite(C[:, ci["T_c5"]]).mean()) if C.shape[0] else None
            )
            rec["favWinR"] = q(R[:, ci["favWinR"]])
            rec["favWinAtr"] = q(R[:, ci["favWinAtr"]])
            rec["fav24R"] = q(R[:, ci["fav24R"]])
            rec["advWinAtr"] = q(R[:, ci["advWinAtr"]])
            rec["depthAtr"] = q(R[:, ci["depthAtr"]])
            rec["best_c5"] = q(R[:, ci["best_c5"]])
            rec["best_m1"] = q(R[:, ci["best_m1"]])
            rec["turnMin"] = q(R[:, ci["T_c5"]])
            rec["riskPct_c5"] = q(R[:, ci["risk_c5"]])
            rec["riskPct_m1"] = q(R[:, ci["risk_m1"]])
            for k, Z in (("rev", R), ("cont", C)):
                for g in ("c5", "i5", "c15", "i15", "m1"):
                    ok = Z[:, ci[f"ok_{g}"]] == 1
                    n15, w15 = share(Z[ok, ci[f"R_{g}_R15"]])
                    n2, w2 = share(Z[ok, ci[f"R_{g}_R2"]])
                    n1, w1 = share(Z[ok, ci[f"R_{g}_R1"]])
                    nl, wl = share(Z[ok, ci[f"R_{g}_lvl"]])
                    rec[f"{k}_{g}"] = {
                        "n": n15,
                        "win1": w1,
                        "r1": avg_r(Z[ok, ci[f"R_{g}_R1"]]),
                        "win15": w15,
                        "r15": avg_r(Z[ok, ci[f"R_{g}_R15"]]),
                        "win2": w2,
                        "r2": avg_r(Z[ok, ci[f"R_{g}_R2"]]),
                        "nLevel": nl,
                        "levelReached": wl,
                        "rLevel": avg_r(Z[ok, ci[f"R_{g}_lvl"]]),
                    }
            out.append(rec)
    return out, X, ci, meta


def write(sess, lev, totals):
    L = []
    L.append("# The map of the levels and the windows (stage 1)")
    L.append("")
    L.append(
        f'Written {time.strftime("%Y-%m-%d %H:%M")} Berlin by `08_deep/map_report.py`. The rules and the words: `00_rules.md`, "The deep research", "The words of the map". The four years 2022-04-25 to 2026-04-25 on 15 coins. Takes are counted on the learning set (157 weeks) and the hold out (52 weeks) apart. Every outcome (a turn, an excursion, a trade) is read on the learning set only. Quartiles are written as the first quartile / the median / the third quartile. A trade: the entry at the turn\'s close, the stop past the sweep, counted when its entry fell inside the window\'s tradable minutes (after the first 30, before the last 10) and its stop within 3 percent. One trade per take here (the one at a time count is the judge\'s, in stage 3).'
    )
    L.append("")
    L.append("## The 65,700 question")
    L.append("")
    for t in totals:
        L.append(f"- {t}")
    L.append("")
    L.append("## 1. The session, day and overnight references, by window")
    L.append("")
    L.append(
        "The reference's high and low taken inside the window (the first side taken), from the engine's own rows. Turn by close: the first 5m close back inside after the take. Turn by event: the first 5m (15m) internal change of character or break of structure against the take. Reversal by the window's close: the window closed back inside the range (the engine's label), beside the same label on a random range at matched distances (the shadow). After the take: how far price came back through the level by the day's end, in units of the reference range (1.0 is the opposite side), and in R of the sweep stop at the close back. The opposite side: reached by the window's end, by the day's end."
    )
    L.append("")
    L.append(
        "| Window | Level | Takes (learn + hold out) | Turn by 5m close | 5m event | 15m event | Break by 5m close | Reversal by the window's close | Shadow | Back through the level, in ranges | In R | Past the level, in ranges | Opposite side by window's end | By day's end | Minutes to the take | Minutes take to turn | Families |"
    )
    L.append("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|")
    for r in sorted(sess, key=lambda r: -r["takes"]):
        fam = ", ".join(x for x in r["family"] if x) or "-"
        L.append(
            f"| {r['window']} | {r['level']} | {r['takesLearn']} + {r['takesHold']} | {pct(r['turn5close'] or 0, 1) if r['turn5close'] is not None else '-'} | {pct(r['turn5event'] or 0, 1) if r['turn5event'] is not None else '-'} | {pct(r['turn15event'] or 0, 1) if r['turn15event'] is not None else '-'} | {pct(r['break5'] or 0, 1) if r['break5'] is not None else '-'} | {pct(r['reversalByClose'] or 0, 1) if r['reversalByClose'] is not None else '-'} | {pct(r['shadowReversal'] or 0, 1) if r['shadowReversal'] is not None else '-'} | {fq(r['favRange'])} | {fq(r['favR'])} | {fq(r['advRange'])} | {pct(r['oppKz'] or 0, 1) if r['oppKz'] is not None else '-'} | {pct(r['oppDay'] or 0, 1) if r['oppDay'] is not None else '-'} | {fq(r['touchMin'])} | {fq(r['turnMin'])} | {fam} |"
        )
    L.append("")
    L.append("### The trades the engine played on them, one per take")
    L.append("")
    L.append(
        "| Window | Level | Reversal 5m: trades at 1.5R | R a trade | At 2R | R | Next level reached | R | Reversal 15m at 1.5R | R | Break 5m at 1.5R | R | Break 15m at 1.5R | R |"
    )
    L.append("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|")
    for r in sorted(sess, key=lambda r: -r["takes"]):
        a, b, c, d = r["rev_c5"], r["rev_c15"], r["cont_c5"], r["cont_c15"]
        L.append(
            f"| {r['window']} | {r['level']} | {win_str(a['n'], a['win15'])} | {r_str(a['r15'])} | {pct(a['win2'] or 0, 1) if a['win2'] is not None else '-'} | {r_str(a['r2'])} | {win_str(a['nLevel'], a['levelReached'])} | {r_str(a['rLevel'])} | {win_str(b['n'], b['win15'])} | {r_str(b['r15'])} | {win_str(c['n'], c['win15'])} | {r_str(c['r15'])} | {win_str(d['n'], d['win15'])} | {r_str(d['r15'])} |"
        )
    if lev:
        L.append("")
        L.append("## 2. The indicator levels, by window")
        L.append("")
        L.append(
            "The previous day, 4H and week high and low, the equal highs and lows of 5m, 15m and 1H, the Liquidity Swings levels of 15m and 1H, the S/R channel edges of 15m, 1H and 4H, the FVG and order block edges of 5m, 1H and 4H, and today's session highs and lows (a cross check of the table above), each taken by a 1m wick inside the window, from the master dataset. The turns: the 5m close back, the 5m event, the 15m close back, the 15m event, the 1m close back. After the take: how far price came back through the level by the window's end, in R of the sweep stop at the 5m close back and in 1H ATRs. After the turn: the best excursion of the 5m close back trade before its stop, in R. The depth: how far the sweep went past the level up to the 5m turn, in 1H ATRs."
        )
        L.append("")
        L.append(
            "| Level | Window | Takes (learn + hold out) | 5m close | 5m event | 15m close | 15m event | 1m close | Break 5m close | Back through the level, in R | In ATRs | Past the level by window's end, in ATRs | Depth at the turn, ATRs | Best after the turn, R | Minutes to the 5m turn | Risk percent at the 5m turn | At the 1m turn |"
        )
        L.append(
            "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|"
        )
        for r in sorted(lev, key=lambda r: -r["takes"]):
            t = lambda g: (  # noqa: E731
                "-" if r[f"turn_{g}"] is None else f"{100 * r[f'turn_{g}']:.1f}"
            )
            L.append(
                f"| {r['level']} | {r['window']} | {r['takesLearn']} + {r['takesHold']} | {t('c5')} | {t('i5')} | {t('c15')} | {t('i15')} | {t('m1')} | {'-' if r['break_c5'] is None else f'{100 * r["break_c5"]:.1f}'} | {fq(r['favWinR'])} | {fq(r['favWinAtr'])} | {fq(r['advWinAtr'])} | {fq(r['depthAtr'])} | {fq(r['best_c5'])} | {fq(r['turnMin'])} | {fq(r['riskPct_c5'])} | {fq(r['riskPct_m1'])} |"
            )
        L.append("")
        L.append("### The trades on them, one per take, the stop past the sweep")
        L.append("")
        L.append(
            "| Level | Window | Reversal 5m close: at 1R | At 1.5R | R a trade | At 2R | Next level | R | 5m event at 1.5R | 15m close at 1.5R | 15m event at 1.5R | 1m close at 1.5R | R | Break 5m close at 1.5R | R | Break 1m at 1.5R |"
        )
        L.append("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|")
        for r in sorted(lev, key=lambda r: -r["takes"]):
            a, e, b, f, m = (
                r["rev_c5"],
                r["rev_i5"],
                r["rev_c15"],
                r["rev_i15"],
                r["rev_m1"],
            )
            c, cm = r["cont_c5"], r["cont_m1"]
            L.append(
                f"| {r['level']} | {r['window']} | {win_str(a['n'], a['win1'])} | {pct(a['win15'] or 0, 1) if a['win15'] is not None else '-'} | {r_str(a['r15'])} | {pct(a['win2'] or 0, 1) if a['win2'] is not None else '-'} | {win_str(a['nLevel'], a['levelReached'])} | {r_str(a['rLevel'])} | {win_str(e['n'], e['win15'])} | {win_str(b['n'], b['win15'])} | {win_str(f['n'], f['win15'])} | {win_str(m['n'], m['win15'])} | {r_str(m['r15'])} | {win_str(c['n'], c['win15'])} | {r_str(c['r15'])} | {win_str(cm['n'], cm['win15'])} |"
            )
    open(os.path.join(HERE, "map.md"), "w", encoding="utf-8").write("\n".join(L) + "\n")


def main():
    t0 = time.time()
    sess, XS, ciS, mS = sessions()
    lev, XL, ciL, mL = levels()
    totals = []
    n_sess = sum(r["takes"] for r in sess)
    n_sess_learn = sum(r["takesLearn"] for r in sess)
    totals.append(
        "The trader's reference: 65,700 killzone windows in four years (3 killzones, 15 coins, 365 days, 4 years), 16,425 a year."
    )
    totals.append(
        f"Session, day and overnight references: {n_sess:,} takes in the four years over the 39 window pairs ({n_sess_learn:,} in the learning set), {n_sess / 4:,.0f} a year. One window that takes several references (the session before it, yesterday's, the overnight range) is counted once per reference, so the same minute can stand in several pairs."
    )
    if lev:
        n_lev = sum(r["takes"] for r in lev if r["windowCode"] != 0)
        n_lev_learn = sum(r["takesLearn"] for r in lev if r["windowCode"] != 0)
        n_no = sum(r["takes"] for r in lev if r["windowCode"] == 0)
        by_kind = {}
        for r in lev:
            if r["windowCode"] == 0:
                continue
            by_kind[r["level"]] = by_kind.get(r["level"], 0) + r["takes"]
        totals.append(
            f"Indicator levels inside the seven windows: {n_lev:,} takes in the four years ({n_lev_learn:,} in the learning set), {n_lev / 4:,.0f} a year, and {n_no:,} more in the two hours between Asia and London that no window trades. By level: "
            + ", ".join(
                f"{k} {v:,}" for k, v in sorted(by_kind.items(), key=lambda x: -x[1])
            )
            + "."
        )
        # the turns and trades in the seven windows
        turn = sum(
            r["takesLearn"] * (r["turn_c5"] or 0) for r in lev if r["windowCode"] != 0
        )
        trades = sum(r["rev_c5"]["n"] for r in lev if r["windowCode"] != 0)
        totals.append(
            f"Of the indicator level takes in the learning set, {turn:,.0f} turned by a 5m close back inside the window, and {trades:,} of those turns fell in the tradable minutes with a stop within 3 percent: the reversal trades the 5m close back offers, before any condition, {trades * 209 / 157 / 4:,.0f} a year scaled to four years."
        )
    write(sess, lev, totals)
    json.dump(
        {
            "written": time.strftime("%Y-%m-%dT%H:%M:%S"),
            "sessions": sess,
            "levels": lev,
            "totals": totals,
        },
        open(os.path.join(HERE, "map.json"), "w", encoding="utf-8"),
        indent=1,
    )
    print(
        json.dumps(
            {
                "sessions": len(sess),
                "levels": len(lev or []),
                "seconds": round(time.time() - t0),
            }
        )
    )


if __name__ == "__main__":
    main()
