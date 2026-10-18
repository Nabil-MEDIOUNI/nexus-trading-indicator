"""Stage 1 of the autopsy program (D145): winners against losers of every Found trade of the 4 years, per setup and for all
together, per feature. A number is cut at its terciles on the setup's own trades, a code at each value, a flag at 0 and 1. A
bucket is a candidate condition when the setup with it passes A1 to A3 of `00_rules.md` (A4, the random baseline, and A5 are
read in stage 3 where the rule is rerun). The output is `results.md` beside this script and `candidates.json`.

    python cockpit/research/autopsy/01_autopsy/autopsy.py [trades.csv]
"""

import json
import os
import sys

import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = (
    sys.argv[1]
    if len(sys.argv) > 1
    else os.path.join(
        os.environ.get("LOCALAPPDATA", os.path.expanduser("~")),
        "nexus-cockpit",
        "research",
        "autopsy",
        "trades.csv",
    )
)
META = {
    "id",
    "setup",
    "source",
    "coin",
    "group",
    "side",
    "tf",
    "kz",
    "orderAt",
    "year",
    "entry",
    "stop",
    "target",
    "riskPct",
    "targetR",
    "R",
    "won",
    "exit",
    "hours",
    "tmin",
    "open",
    "high",
    "low",
    "close",
    "volume",
    "swLegFrom",
    "swLegTo",
    "inLevel",
    "emaFast",
    "emaSlow",
    "atr",
    "pathNearestKind",
    "againstNearestKind",
}
CODES = {
    "swTrend",
    "swBias",
    "inState",
    "inEvent",
    "inChoch",
    "emaState",
    "inZoneKind",
    "inZoneTf",
    "window",
    "weekday",
    "kzBefore",
    "kzBeforeDid",
    "pdhTaken",
    "pdlTaken",
    "p4hTaken",
    "p4lTaken",
    "pwhTaken",
    "pwlTaken",
    "srInside_15m",
    "srInside_1h",
    "srInside_4h",
    "asiaHighTaken",
    "asiaLowTaken",
    "londonHighTaken",
    "londonLowTaken",
    "nyamHighTaken",
    "nyamLowTaken",
    "nypmHighTaken",
    "nypmLowTaken",
}
for tf in ("5m", "15m", "1h", "4h", "1d", "1w"):
    CODES.update({f"sw_{tf}", f"in_{tf}", f"ema_{tf}"})
MIN_N, MIN_YEAR_N, WIN, YEAR_WIN, GROUP_WIN = 120, 15, 0.60, 0.60, 0.55


def judge(d):
    """A1 to A3 on a set of trades: returns (passes, why)."""
    n = len(d)
    if n < MIN_N:
        return False, f"{n} trades"
    win = d.won.mean()
    if win < WIN:
        return False, f"{100 * win:.0f} percent"
    for y in (1, 2, 3, 4):
        dy = d[d.year == y]
        if len(dy) < MIN_YEAR_N or dy.won.mean() < YEAR_WIN:
            return (
                False,
                f"year {y}: {len(dy)} trades at {100 * dy.won.mean() if len(dy) else 0:.0f} percent",
            )
    for g in ("A", "B"):
        dg = d[d.group == g]
        if len(dg) and dg.won.mean() < GROUP_WIN:
            return False, f"group {g} at {100 * dg.won.mean():.0f} percent"
    return True, ""


def pct(x):
    return f"{100 * x:.0f}%"


def buckets(d, col):
    """The buckets of one feature on these trades: [(label, mask)]."""
    s = d[col]
    if col in CODES or col.startswith("f2_"):
        vals = sorted(v for v in s.dropna().unique())
        if len(vals) > 12:
            return []
        return [
            (f"{col} = {int(v) if float(v).is_integer() else v}", s == v) for v in vals
        ]
    s2 = s.dropna()
    if len(s2) < 30:
        return []
    out = []
    if s.isna().sum() >= 10:
        out.append((f"{col} absent", s.isna()))
        out.append((f"{col} present", s.notna()))
    q1, q2 = s2.quantile(1 / 3), s2.quantile(2 / 3)
    if q1 == q2:
        return out
    out += [
        (f"{col} <= {q1:.4g}", s <= q1),
        (f"{col} in ({q1:.4g}, {q2:.4g}]", (s > q1) & (s <= q2)),
        (f"{col} > {q2:.4g}", s > q2),
        (f"{col} <= {q2:.4g}", s <= q2),
        (f"{col} > {q1:.4g}", s > q1),
    ]
    return out


def table_for(d, title, lines, cands, top=12):
    n = len(d)
    lines.append(f"## {title}")
    lines.append("")
    lines.append(
        f"{n} trades, {pct(d.won.mean())} won, {d.R.mean():+.2f}R a trade. By year: "
        + ", ".join(
            f"year {y} {len(d[d.year == y])} at {pct(d[d.year == y].won.mean()) if len(d[d.year == y]) else '-'}"
            for y in (1, 2, 3, 4)
        )
        + "."
    )
    lines.append("")
    rows = []
    for col in d.columns:
        if col in META or col.startswith("Unnamed"):
            continue
        for label, m in buckets(d, col):
            sub = d[m]
            if len(sub) < 30 or len(sub) == n:
                continue
            w = sub.won.mean()
            ok, why = judge(sub)
            rows.append((w, len(sub), label, ok, why, sub))
    rows.sort(key=lambda r: (-r[0], -r[1]))
    lines.append(
        "The buckets that lift the win rate most (at least 30 trades), then the ones that sink it most:"
    )
    lines.append("")
    lines.append("| Condition | Trades | Won | R a trade | Years | Judge |")
    lines.append("|---|---|---|---|---|---|")
    seen = 0
    for w, k, label, ok, why, sub in rows[:top]:
        years = " ".join(
            pct(sub[sub.year == y].won.mean()) if len(sub[sub.year == y]) else "-"
            for y in (1, 2, 3, 4)
        )
        lines.append(
            f"| {label} | {k} | {pct(w)} | {sub.R.mean():+.2f} | {years} | {'passes A1 to A3' if ok else why} |"
        )
        seen += 1
        if ok:
            cands.append(
                {
                    "setup": title,
                    "condition": label,
                    "n": int(k),
                    "win": float(w),
                    "avgR": float(sub.R.mean()),
                    "ids": sub.id.tolist(),
                }
            )
    lines.append("| ... | | | | | |")
    for w, k, label, ok, why, sub in rows[-6:]:
        years = " ".join(
            pct(sub[sub.year == y].won.mean()) if len(sub[sub.year == y]) else "-"
            for y in (1, 2, 3, 4)
        )
        lines.append(
            f"| {label} | {k} | {pct(w)} | {sub.R.mean():+.2f} | {years} | {why or 'passes A1 to A3'} |"
        )
    lines.append("")
    # pairs of conditions on the best singles: two buckets together
    best = [r for r in rows if r[0] >= 0.55 and r[1] >= 60][:25]
    pairs = []
    for i in range(len(best)):
        for j in range(i + 1, len(best)):
            a, b = best[i], best[j]
            if a[2].split(" ")[0] == b[2].split(" ")[0]:
                continue
            m = d.index.isin(a[5].index) & d.index.isin(b[5].index)
            sub = d[m]
            if len(sub) < MIN_N:
                continue
            ok, why = judge(sub)
            pairs.append((sub.won.mean(), len(sub), f"{a[2]} and {b[2]}", ok, why, sub))
    pairs.sort(key=lambda r: (-r[0], -r[1]))
    if pairs:
        lines.append(
            "Two conditions together (the best singles paired, at least 120 trades):"
        )
        lines.append("")
        lines.append("| Conditions | Trades | Won | R a trade | Years | Judge |")
        lines.append("|---|---|---|---|---|---|")
        for w, k, label, ok, why, sub in pairs[:10]:
            years = " ".join(
                pct(sub[sub.year == y].won.mean()) if len(sub[sub.year == y]) else "-"
                for y in (1, 2, 3, 4)
            )
            lines.append(
                f"| {label} | {k} | {pct(w)} | {sub.R.mean():+.2f} | {years} | {'passes A1 to A3' if ok else why} |"
            )
            if ok:
                cands.append(
                    {
                        "setup": title,
                        "condition": label,
                        "n": int(k),
                        "win": float(w),
                        "avgR": float(sub.R.mean()),
                        "ids": sub.id.tolist(),
                    }
                )
        lines.append("")


def main():
    d = pd.read_csv(SRC, low_memory=False)
    d["setup"] = d["setup"].astype(str)
    lines = [
        "# The autopsy of the losers (stage 1, D145)",
        "",
        f"Read from `trades.csv` ({len(d)} Found trades of 2022-10-17 to 2026-10-16, each with the master dataset's row at its confirmation candle, the 15m, 1H and 4H reads, the path to the target and, for the second round's trades, the 35 features of the confirmation). Rules: `00_rules.md`. Written by `autopsy.py`, nothing edited by hand.",
        "",
        "## How to read it",
        "",
        "Each setup's trades are split by every feature Nexus showed at the entry. A condition passes A1 to A3 when the setup with it has at least 120 trades at 60 percent, each of the 4 years at 60 percent on at least 15 trades, and both coin groups at 55 percent. The years are year 1 2022-10-17 to 2023-10-17, year 2 to 2024-10-16, year 3 to 2025-10-16, year 4 to 2026-10-16. The random baseline (A4) is read in stage 3 on the rerun of each candidate.",
        "",
    ]
    cands = []
    # the trader's own setups first
    mine = d[d.setup.str.contains("London Asia Sweep", regex=False)]
    if len(mine):
        table_for(
            mine, "The trader's own London setup (every variant together)", lines, cands
        )
    for setup, ds in sorted(d.groupby("setup"), key=lambda kv: -len(kv[1])):
        if len(ds) < 60:
            continue
        table_for(ds, setup, lines, cands)
    table_for(d, "All setups together", lines, cands, top=20)
    # the losers' story in numbers: what the losers had more often than the winners, over everything
    lines.append("## What the losers had that the winners did not (all setups)")
    lines.append("")
    lines.append("| Feature | Losers | Winners | Difference |")
    lines.append("|---|---|---|---|")
    diffs = []
    for col in (
        "pathN",
        "pathNearestR",
        "againstNearestR",
        "stopAtr",
        "targetAtr",
        "relVol",
        "relVol_15m",
        "relVol_1h",
        "relVol_4h",
        "rsi",
        "rsi_15m",
        "rsi_1h",
        "rsi_4h",
        "atrPct",
        "swLegPos",
        "minIntoWindow",
        "dayPos",
        "todayPos",
        "riskPct",
        "chochAge_5m",
        "chochAge_15m",
        "chochAge_1h",
    ):
        if col not in d.columns:
            continue
        lo, wi = d[d.won == 0][col].median(), d[d.won == 1][col].median()
        if pd.notna(lo) and pd.notna(wi):
            diffs.append((col, lo, wi))
    for col, lo, wi in diffs:
        lines.append(f"| {col} (median) | {lo:.3g} | {wi:.3g} | {wi - lo:+.3g} |")
    lines.append("")
    lines.append("## The candidates that pass A1 to A3")
    lines.append("")
    if cands:
        for c in sorted(cands, key=lambda c: (-c["win"], -c["n"])):
            lines.append(
                f"- {c['setup']}: **{c['condition']}**, {c['n']} trades, {pct(c['win'])} won, {c['avgR']:+.2f}R."
            )
    else:
        lines.append(
            "None. No single condition and no pair of conditions lifts a setup to 60 percent in each of the 4 years."
        )
    lines.append("")
    with open(os.path.join(HERE, "results.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    with open(os.path.join(HERE, "candidates.json"), "w", encoding="utf-8") as f:
        json.dump(cands, f)
    print(
        json.dumps(
            {
                "trades": len(d),
                "setups": int(d.setup.nunique()),
                "candidates": len(cands),
            }
        )
    )


if __name__ == "__main__":
    main()
