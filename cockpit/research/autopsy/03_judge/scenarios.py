"""The scenario research on clean levels (00_rules.md, "The scenario research", written 2026-10-25 before this ran).

Seven scenarios in the trader's words, each tested alone on base L: the count, the win rate and the R per trade at 1R, 1.5R
and 2R with the stop past the sweep and the entry at the turn's close, by window, by year and by coin group, one trade per
coin at a time (grow.counted), the four years and the six exam months apart, the random baseline on the held ones (A4,
baseline.js). Only a scenario that holds alone is combined, with one condition from another scenario. Every variant is
reported, held or not.

    python cockpit/research/autopsy/03_judge/scenarios.py --train DIR --exam DIR [--out DIR] [--no-baseline]
"""

import argparse
import glob
import json
import os
import subprocess
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import grow as G  # noqa: E402

COCKPIT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
MIN = 60000
EPOCH = 1483228800000  # engine/features.js EPOCH (2017-01-01)
PAIRS = G.PAIRS
WCODE = {"Asia": 1, "London": 2, "Out1": 3, "NYAM": 4, "Out2": 5, "NYPM": 6, "Out3": 7}
WNAME = {
    "Asia": "Asia",
    "London": "London",
    "Out1": "after London",
    "NYAM": "New York AM",
    "Out2": "New York midday",
    "NYPM": "New York PM",
    "Out3": "after New York PM",
}
KIND = {1: "reversal", 2: "break"}
CONF = {1: "5m", 2: "15m"}
EXAM_N, EXAM_BAR, A4_GAP = 10, 0.60, 0.10


def load(folder):
    files = sorted(glob.glob(os.path.join(folder, "baseL-*.json")))
    if not files:
        raise SystemExit(f"no baseL files in {folder}")
    parts, meta = [], None
    for f in files:
        m = json.load(open(f, encoding="utf-8"))
        parts.append(
            np.fromfile(f[:-5] + ".f32", dtype=np.float32).reshape(
                m["n"], len(m["cols"])
            )
        )
        meta = m
    X = np.concatenate(parts, axis=0)
    return X, {c: i for i, c in enumerate(meta["cols"])}, meta["coins"]


class Base:
    """The rows of one period with the arrays the judge reads."""

    def __init__(self, folder):
        self.X, self.ci, self.coins = load(folder)
        X, ci = self.X, self.ci
        self.n = X.shape[0]
        col = lambda c: X[:, ci[c]] if c in ci else np.full(self.n, np.nan, np.float32)  # noqa: E731
        self.col = col
        self.side = col("side")
        self.kind = col("kind").astype(int)
        self.conf = col("conf").astype(int)
        self.pair = col("pair").astype(int)
        self.coin = col("coin").astype(int)
        self.year = col("year").astype(int)
        self.grp = np.array([0 if self.coins[c] in G.GROUP_A else 1 for c in self.coin])
        kz = np.array(
            [PAIRS[p].split("|")[0] if 0 <= p < len(PAIRS) else "" for p in self.pair]
        )
        self.win = np.array([WCODE.get(k, 0) for k in kz])
        self.t0 = col("confAt")
        m15 = col("min_sweep_R15")
        self.t1 = np.where(
            np.isfinite(m15), self.t0 - col("confMin") + m15, self.t0 + 36 * 60
        )
        self.R1, self.R15, self.R2 = (
            col("R_sweep_R1"),
            col("R_sweep_R15"),
            col("R_sweep_R2"),
        )
        self.has = np.isfinite(self.R15)
        self.won = self.R15 > 0


def judge(b, mask):
    """A variant's record on a base: one trade per coin at a time, the counts of the judge, the R per trade, by window."""
    ids = np.where(mask & b.has)[0]
    raw = int(ids.size)
    if raw == 0:
        return {"raw": 0, "n": 0, "win": None, "ids": np.zeros(0, int)}
    keep, C = G.counted(ids, b.coin, b.t0, b.t1, b.won, b.year, b.grp)
    n = int(C[0])
    out = {
        "raw": raw,
        "n": n,
        "win": float(C[1] / n) if n else None,
        "years": [
            (int(C[2 + 2 * y]), float(C[3 + 2 * y] / max(C[2 + 2 * y], 1)))
            for y in range(4)
        ],
        "groups": [
            (int(C[10 + 2 * g]), float(C[11 + 2 * g] / max(C[10 + 2 * g], 1)))
            for g in range(2)
        ],
        "ids": keep,
    }
    for nm, arr in (("R1", b.R1), ("R15", b.R15), ("R2", b.R2)):
        v = arr[keep]
        v = v[np.isfinite(v)]
        out["avg" + nm] = float(v.mean()) if v.size else None
        out["win" + nm] = float((v > 0).mean()) if v.size else None
    byw = {}
    for code, name in [(WCODE[k], WNAME[k]) for k in WCODE]:
        m = b.win[keep] == code
        if m.any():
            byw[name] = (int(m.sum()), float(b.won[keep][m].mean()))
    out["byWindow"] = byw
    ok, _ = G.judge_counts(C[None, :])
    out["A123"] = bool(ok[0])
    return out


# ---- the scenarios, each a list of (plain name, mask function)


def kc(b, kind, conf):
    return (b.kind == kind) & (b.conf == conf)


def scenario_1(b):
    out = []
    for kz in ("Asia", "London", "NYAM", "NYPM"):
        p = PAIRS.index(f"{kz}|gap")
        for kind in (1, 2):
            for conf in (1, 2):
                out.append(
                    (
                        f"{WNAME[kz]}: the overnight level {KIND[kind]}, {CONF[conf]} entry",
                        (b.pair == p) & kc(b, kind, conf),
                    )
                )
    return out


def scenario_2(b):
    pos, first = b.col("openPosPD"), b.col("first")
    cls = [
        ("opens in the lower half of yesterday's range", (pos >= 0) & (pos < 0.5)),
        ("opens in the upper half of yesterday's range", (pos >= 0.5) & (pos <= 1)),
        ("opens above yesterday's high", pos > 1),
        ("opens below yesterday's low", pos < 0),
    ]
    out = []
    for cn, cm in cls:
        for fn, fm in (
            ("takes the reference high first", first == 1),
            ("takes the reference low first", first == -1),
        ):
            for kind in (1, 2):
                for conf in (1, 2):
                    out.append(
                        (
                            f"The window {cn} and {fn}: {KIND[kind]}, {CONF[conf]} entry",
                            cm & fm & kc(b, kind, conf),
                        )
                    )
    return out


SEQ = {
    1: "took Asia's high and reversed",
    2: "took Asia's high and continued",
    3: "took Asia's high, both ways",
    5: "took Asia's low and reversed",
    6: "took Asia's low and continued",
    7: "took Asia's low, both ways",
}
SEQ_NY = {k: v.replace("Asia's", "London's") for k, v in SEQ.items()}


def scenario_3(b):
    out = []
    sl, sn = b.col("seqLondon"), b.col("seqNYAM")
    later = np.isin(b.win, [3, 4, 5, 6, 7])
    for code, words in SEQ.items():
        for kind in (1, 2):
            for conf in (1, 2):
                out.append(
                    (
                        f"London {words}, then a later window: {KIND[kind]}, {CONF[conf]} entry",
                        later & (sl == code) & kc(b, kind, conf),
                    )
                )
    later2 = np.isin(b.win, [5, 6, 7])
    for code, words in SEQ_NY.items():
        for kind in (1, 2):
            for conf in (1, 2):
                out.append(
                    (
                        f"New York AM {words}, then a later window: {KIND[kind]}, {CONF[conf]} entry",
                        later2 & (sn == code) & kc(b, kind, conf),
                    )
                )
    return out


def scenario_4(b):
    age, h1 = b.col("chochAge_1h"), b.col("in_1h") * b.side
    recent = (age <= 12) & (h1 == 1)
    fvg, ob, leg = (
        b.col("f2_zoneFvg") == 1,
        b.col("f2_zoneOb") == 1,
        (b.col("swLegPos") >= 0.4) & (b.col("swLegPos") <= 0.6),
    )
    out = []
    for zn, zm in (
        ("inside an FVG", fvg),
        ("inside an order block", ob),
        ("at the leg's 0.5", leg),
        ("in any of the three", fvg | ob | leg),
    ):
        for kind in (1, 2):
            for conf in (1, 2):
                out.append(
                    (
                        f"The 1H changed character toward the trade within 12 candles and the turn is {zn}: {KIND[kind]}, {CONF[conf]} entry",
                        recent & zm & kc(b, kind, conf),
                    )
                )
    return out


def scenario_5(b):
    m5 = b.col("m5Before")
    out = []
    for tn, tm in (
        ("the 5m turn", b.conf == 1),
        ("the 15m turn", b.conf == 2),
        ("the 5m turn confirmed by the 15m", (b.conf == 2) & (m5 == 1)),
        ("the 15m turn with no 5m turn before it", (b.conf == 2) & (m5 == 0)),
    ):
        for kind in (1, 2):
            out.append((f"The trigger is {tn}: {KIND[kind]}", tm & (b.kind == kind)))
    return out


def scenario_6(b):
    d = b.col("depthAtr")
    out = []
    for dn, dm in (
        ("under a quarter of a 1H ATR", d < 0.25),
        ("a quarter to one 1H ATR", (d >= 0.25) & (d < 1)),
        ("one to two 1H ATRs", (d >= 1) & (d < 2)),
        ("more than two 1H ATRs", d >= 2),
    ):
        for kind in (1, 2):
            for conf in (1, 2):
                out.append(
                    (
                        f"The sweep went {dn} past the level: {KIND[kind]}, {CONF[conf]} entry",
                        dm & kc(b, kind, conf),
                    )
                )
    return out


def scenario_7(b):
    d1 = b.col("sw_1d") * b.side
    out = []
    for rn, rm in (
        ("with the trade", d1 == 1),
        ("against the trade", d1 == -1),
        ("mixed or none", d1 == 0),
    ):
        for kind in (1, 2):
            for conf in (1, 2):
                out.append(
                    (
                        f"The Daily swing structure is {rn}: {KIND[kind]}, {CONF[conf]} entry",
                        rm & kc(b, kind, conf),
                    )
                )
    return out


SCENARIOS = [
    ("1", "The overnight level", scenario_1),
    ("2", "The open inside yesterday", scenario_2),
    ("3", "The day's sequence", scenario_3),
    ("4", "The retracement entry", scenario_4),
    ("5", "The trigger", scenario_5),
    ("6", "The depth of the sweep", scenario_6),
    ("7", "The regime", scenario_7),
]


def baseline_of(b, variants, seed_dir):
    """A4: the random baseline of every held variant's trades (baseline.js), {name: {n, win}}."""
    rules = {}
    close, risk, wd = b.col("close"), b.col("riskPctSweep"), b.col("weekday")
    for name, ids in variants:
        trades = []
        for i in ids:
            if not np.isfinite(risk[i]) or risk[i] <= 0:
                continue
            e, s = float(close[i]), float(b.side[i])
            r = e * float(risk[i]) / 100
            trades.append(
                {
                    "coin": b.coins[b.coin[i]],
                    "time": int(EPOCH + b.t0[i] * MIN),
                    "side": s,
                    "entry": e,
                    "stop": e - s * r,
                    "target": e + s * 1.5 * r,
                    "window": int(b.win[i]),
                    "weekday": int(wd[i]) if np.isfinite(wd[i]) else 1,
                    "tf": CONF[b.conf[i]],
                }
            )
        rules[name] = trades
    if not rules:
        return {}
    fin, fout = (
        os.path.join(seed_dir, "baseline-in.json"),
        os.path.join(seed_dir, "baseline-out.json"),
    )
    json.dump({"rules": rules}, open(fin, "w", encoding="utf-8"))
    subprocess.run(
        ["node", os.path.join(HERE, "baseline.js"), fin, fout], check=True, cwd=COCKPIT
    )
    return json.load(open(fout, encoding="utf-8"))


def pct(x):
    return "-" if x is None else f"{100 * x:.1f}"


def r_of(x):
    return "-" if x is None else f"{x:+.2f}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--train", required=True)
    ap.add_argument("--exam", required=True)
    ap.add_argument(
        "--out", default=os.path.join(COCKPIT, "research", "autopsy", "07_scenarios")
    )
    ap.add_argument("--no-baseline", action="store_true")
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    t0 = time.time()
    tr, ex = Base(a.train), Base(a.exam)
    print(f"train {tr.n} rows, exam {ex.n} rows", flush=True)
    results = []
    held = []
    for sid, sname, fn in SCENARIOS:
        vt, ve = fn(tr), fn(ex)
        for (name, mt), (_, me) in zip(vt, ve):
            jt, je = judge(tr, mt), judge(ex, me)
            rec = {
                "scenario": sid,
                "scenarioName": sname,
                "name": name,
                "train": {k: v for k, v in jt.items() if k != "ids"},
                "exam": {k: v for k, v in je.items() if k not in ("ids", "byWindow")},
            }
            rec["examOk"] = bool(
                je["n"] >= EXAM_N and je["win"] is not None and je["win"] >= EXAM_BAR
            )
            rec["A123"] = bool(jt.get("A123"))
            results.append(rec)
            if rec["A123"]:
                held.append((name, jt["ids"], mt, sid))
        print(
            f"scenario {sid} {sname}: {len(vt)} variants, {sum(1 for r in results if r['scenario'] == sid and r['A123'])} pass A1 to A3",
            flush=True,
        )
    # A4 on the held ones
    base = (
        {}
        if a.no_baseline
        else baseline_of(tr, [(n, ids) for n, ids, _, _ in held], a.out)
    )
    for rec in results:
        bl = base.get(rec["name"])
        rec["random"] = bl
        rec["A4"] = (
            bool(
                bl
                and rec["train"]["win"] is not None
                and rec["train"]["win"] - bl["win"] >= A4_GAP
            )
            if bl
            else None
        )
        rec["holds"] = bool(rec["A123"] and (rec["A4"] is not False) and rec["examOk"])
    # the combinations: a held variant with one condition from another scenario
    combos = []
    masks_by = {}
    for sid, sname, fn in SCENARIOS:
        masks_by[sid] = [(n, m) for n, m in fn(tr)]
    masks_ex = {sid: fn(ex) for sid, _, fn in SCENARIOS}
    for name, ids, mt, sid in held:
        if not next(r for r in results if r["name"] == name)["holds"]:
            continue
        for sid2, sname2, _ in SCENARIOS:
            if sid2 == sid:
                continue
            for (n2, m2), (_, me2) in zip(masks_by[sid2], masks_ex[sid2]):
                m = mt & m2
                jt = judge(tr, m)
                if not jt.get("A123"):
                    continue
                me = (
                    next(
                        v
                        for k, v in zip(
                            [x[0] for x in masks_by[sid]], [x[1] for x in masks_ex[sid]]
                        )
                        if k == name
                    )
                    & me2
                )
                je = judge(ex, me)
                combos.append(
                    {
                        "of": name,
                        "with": n2,
                        "train": {k: v for k, v in jt.items() if k != "ids"},
                        "exam": {
                            k: v for k, v in je.items() if k not in ("ids", "byWindow")
                        },
                        "examOk": bool(
                            je["n"] >= EXAM_N
                            and je["win"] is not None
                            and je["win"] >= EXAM_BAR
                        ),
                    }
                )
    # the whole picture per scenario and per window
    json.dump(
        {
            "written": time.strftime("%Y-%m-%dT%H:%M:%S"),
            "train": a.train,
            "exam": a.exam,
            "results": results,
            "combos": combos,
        },
        open(os.path.join(a.out, "scenarios.json"), "w", encoding="utf-8"),
        indent=1,
        default=lambda o: o.tolist() if hasattr(o, "tolist") else str(o),
    )
    write_report(a, tr, ex, results, combos)
    print(
        f"done in {round(time.time() - t0)} s: {len(results)} variants, {sum(1 for r in results if r['holds'])} hold, {len(combos)} combinations pass A1 to A3",
        flush=True,
    )


def write_report(a, tr, ex, results, combos):
    L = []
    L.append("# The scenario research on clean levels")
    L.append("")
    L.append(
        f'Run on {time.strftime("%Y-%m-%d %H:%M")} Berlin. The rules: `00_rules.md`, "The scenario research", written before this run. The four years {a.train.split(os.sep)[-1]} ({tr.n} candidate rows), the six exam months ({ex.n} rows) apart. Every number: one trade per coin at a time, the entry at the turn\'s close, the stop past the sweep. Won means the first target at 1.5R reached. R at 1R, 1.5R and 2R: the R per trade with that target.'
    )
    L.append("")
    L.append(
        "A variant holds when it has 120 trades at 60 percent on the four years, every year at 60 with 15 trades, both coin groups at 55, 10 points over random, and 60 percent on the exam with 10 trades. Every variant is listed, held or not."
    )
    L.append("")
    L.append(
        f"**In one line:** {sum(1 for r in results if r['holds'])} of {len(results)} variants hold, {sum(1 for r in results if r['A123'])} pass the four years alone, {sum(1 for r in results if r['examOk'])} reach 60 percent on the exam."
    )
    for sid, sname, _ in SCENARIOS:
        rs = [r for r in results if r["scenario"] == sid]
        L.append("")
        L.append(f"## {sid}. {sname}")
        L.append("")
        L.append(
            "| Variant | Trades | Won | R at 1R | R at 1.5R | R at 2R | Years at 60 | Groups | Exam | Random | Holds |"
        )
        L.append("|---|---|---|---|---|---|---|---|---|---|---|")
        for r in sorted(rs, key=lambda r: -(r["train"]["n"] or 0)):
            t, e = r["train"], r["exam"]
            yrs = (
                "-"
                if not t.get("years")
                else "/".join(
                    "y" if (yn >= 15 and yw >= 0.6) else "n" for yn, yw in t["years"]
                )
            )
            grp = (
                "-"
                if not t.get("groups")
                else "/".join(pct(gw) for gn, gw in t["groups"])
            )
            exam = f"{e['n']} at {pct(e['win'])}" if e["n"] else "0"
            rnd = pct(r["random"]["win"]) if r.get("random") else "-"
            L.append(
                f"| {r['name']} | {t['n']} | {pct(t['win'])} | {r_of(t.get('avgR1'))} | {r_of(t.get('avgR15'))} | {r_of(t.get('avgR2'))} | {yrs} | {grp} | {exam} | {rnd} | {'yes' if r['holds'] else 'no'} |"
            )
        # by window, the scenario's best variants
        top = [r for r in rs if r["A123"]]
        if top:
            L.append("")
            L.append("By window, the variants that pass the four years:")
            L.append("")
            L.append("| Variant | " + " | ".join(WNAME[k] for k in WCODE) + " |")
            L.append("|---|" + "---|" * len(WCODE))
            for r in top:
                bw = r["train"].get("byWindow", {})
                L.append(
                    f"| {r['name']} | "
                    + " | ".join(
                        f"{bw[WNAME[k]][0]} at {pct(bw[WNAME[k]][1])}"
                        if WNAME[k] in bw
                        else "-"
                        for k in WCODE
                    )
                    + " |"
                )
    L.append("")
    L.append("## The combinations")
    L.append("")
    if not combos:
        L.append(
            "No variant held alone, so nothing was combined."
            if not any(r["holds"] for r in results)
            else "No combination passes the four years."
        )
    else:
        L.append("| Held variant | With | Trades | Won | Exam |")
        L.append("|---|---|---|---|---|")
        for c in sorted(combos, key=lambda c: -c["train"]["n"]):
            L.append(
                f"| {c['of']} | {c['with']} | {c['train']['n']} | {pct(c['train']['win'])} | {c['exam']['n']} at {pct(c['exam']['win'])} |"
            )
    open(os.path.join(a.out, "scenarios.md"), "w", encoding="utf-8").write(
        "\n".join(L) + "\n"
    )


if __name__ == "__main__":
    main()
