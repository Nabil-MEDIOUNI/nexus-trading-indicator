"""The loss autopsy loop (00_rules.md, "The loss autopsy loop", written 2026-10-25 before the first round).

Round by round: the losers of the four years counted by what the 5m candles say (loss_autopsy.js), the ten lessons of the
rules each tested alone on every take, on the eight families and on the scenarios (one trade per coin at a time, the shuffled
control beside every real number), the kept ones combined two and three at a time, the exam read once at the end of the
round and written down, the account simulation on the trades after the kept lessons. A kept or a failed lesson is never
tried again. Stops after five rounds, when a round keeps nothing, or when the exam fails twice in a row.

    python cockpit/research/autopsy/03_judge/lessons.py --train DIR --exam DIR [--out DIR] [--rounds 5]
"""

import argparse
import glob
import json
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "..", "05_improve"))
sys.path.insert(0, os.path.join(HERE, "..", "06_picks"))
import grow as G  # noqa: E402
import improve  # noqa: E402
import scenarios as S  # noqa: E402
import accounts as ACC  # noqa: E402

COCKPIT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
SETUPS = os.path.join(COCKPIT, "research", "autopsy", "04_setups", "setups.json")
MIN = 60000
LIFT, MIN_YEAR, KEEP_SHARE, EXAM_N, EXAM_BAR = 0.03, 120, 2 / 3, 10, 0.60


def load_autopsy(folder, n_rows):
    """The autopsy arrays aligned to the base's rows (NaN where no trade was played)."""
    files = sorted(glob.glob(os.path.join(folder, "autopsyL-*.json")))
    cols = None
    offset = 0
    out = None
    metas = {json.load(open(f, encoding="utf-8"))["coin"]: f for f in files}
    base_files = sorted(glob.glob(os.path.join(folder, "baseL-*.json")))
    for bf in base_files:
        bm = json.load(open(bf, encoding="utf-8"))
        f = metas.get(bm["coin"])
        if f:
            m = json.load(open(f, encoding="utf-8"))
            A = np.fromfile(f[:-5] + ".f32", dtype=np.float32).reshape(
                m["n"], len(m["cols"])
            )
            if cols is None:
                cols = m["cols"]
                out = np.full((n_rows, len(cols)), np.nan, np.float32)
            rows = A[:, 0].astype(int) + offset
            out[rows] = A
            out[rows, 0] = rows
        offset += bm["n"]
    return out, {c: i for i, c in enumerate(cols)}


class Pool:
    """A base with its autopsy: the takes that have a 1.5R trade with the sweep stop."""

    def __init__(self, folder):
        self.b = S.Base(folder)
        b = self.b
        self.A, self.ai = load_autopsy(folder, b.n)
        self.has = np.isfinite(self.A[:, self.ai["bestR"]]) & b.has
        self.t1_15 = b.t1
        self.shuffle_key = b.win * 100 + ((b.side > 0).astype(int) + 1) * 10 + b.year

    def a(self, c):
        return self.A[:, self.ai[c]]


def stats(pool, mask, R, t1, label=""):
    """One trade per coin at a time on the rows of mask with the outcome R: n, win, R per trade, by year, by window."""
    b = pool.b
    ids = np.where(mask & np.isfinite(R))[0]
    if ids.size == 0:
        return {"n": 0, "win": None, "years": [], "byWindow": {}}
    won = R > 0
    keep, C = G.counted(ids, b.coin, b.t0, t1, won, b.year, b.grp)
    n = int(C[0])
    out = {
        "n": n,
        "win": float(C[1] / n) if n else None,
        "avgR": float(R[keep].mean()) if n else None,
    }
    out["years"] = [
        (int(C[2 + 2 * y]), float(C[3 + 2 * y] / max(C[2 + 2 * y], 1)))
        for y in range(4)
    ]
    byw = {}
    for k, code in S.WCODE.items():
        m = b.win[keep] == code
        if m.any():
            byw[S.WNAME[k]] = (int(m.sum()), float(won[keep][m].mean()))
    out["byWindow"] = byw
    out["ids"] = keep
    return out


# ---- the lessons: each returns (mask, R15, R1, R2, t1); None for an outcome a lesson does not know


def lessons_of(p, base15=None, t1=None):
    b, a = p.b, p.a
    base15 = b.R15 if base15 is None else base15
    t1 = p.t1_15 if t1 is None else t1
    base1, base2 = b.R1, b.R2
    L = []
    # 1 the second close
    r2 = a("R2nd")
    L.append(
        (
            "1",
            "Wait for the second 5m close beyond the turn before entering",
            [
                (
                    "one form",
                    (np.isfinite(r2), r2, None, None, b.t0 + a("min2nd") * 5, True),
                )
            ],
        )
    )
    # 2 the stop widened
    L.append(
        (
            "2",
            "Put the stop past the sweep plus a share of the 1H ATR",
            [
                (
                    f"plus {w} of a 1H ATR",
                    (np.isfinite(a(c)), a(c), None, None, b.t0 + a(mc) * 5, True),
                )
                for w, c, mc in (
                    ("a quarter", "Rw025", "minW025"),
                    ("a half", "Rw05", "minW05"),
                    ("one", "Rw10", "minW10"),
                )
            ],
        )
    )
    near = b.col("pathNearestRSweep")
    L.append(
        (
            "3",
            "No entry while a level stands within some R ahead",
            [
                (f"within {v}R", (~(near < v), base15, base1, base2, t1, False))
                for v in (1.0, 1.5, 2.0)
            ],
        )
    )
    L.append(
        (
            "4",
            "Take 1R instead of 1.5R",
            [
                (
                    "one form",
                    (
                        np.isfinite(base1),
                        base1,
                        base1,
                        None,
                        np.where(
                            np.isfinite(b.col("min_sweep_R1")),
                            b.t0 - b.col("confMin") + b.col("min_sweep_R1"),
                            t1,
                        ),
                        True,
                    ),
                )
            ],
        )
    )
    depth = b.col("depthAtr")
    L.append(
        (
            "5",
            "No entry when the sweep went deeper than some 1H ATRs past the level",
            [
                (f"deeper than {v}", (~(depth > v), base15, base1, base2, t1, False))
                for v in (1.0, 1.5, 2.0)
            ],
        )
    )
    cm = b.col("confMin")
    L.append(
        (
            "6",
            "No entry later than some minutes after the window opened",
            [
                (f"later than {v} minutes", (cm <= v, base15, base1, base2, t1, False))
                for v in (60, 90, 120)
            ],
        )
    )
    vol = b.col("relVol")
    L.append(
        (
            "7",
            "No entry when the turn's 5m volume is under its usual",
            [
                (f"under {v} times", (vol >= v, base15, base1, base2, t1, False))
                for v in (0.8, 1.0, 1.2)
            ],
        )
    )
    L.append(
        (
            "8",
            "Enter only when the turn is a change of character",
            [("one form", (b.col("confChoch") == 1, base15, base1, base2, t1, False))],
        )
    )
    L.append(
        (
            "9",
            "Enter only with the Daily swing structure",
            [
                (
                    "one form",
                    (b.col("sw_1d") * b.side == 1, base15, base1, base2, t1, False),
                )
            ],
        )
    )
    rr = b.col("refRangePct")
    L.append(
        (
            "10",
            "No entry when the reference range is wider than some percent of the price",
            [
                (
                    f"wider than {v} percent",
                    (~(rr > v), base15, base1, base2, t1, False),
                )
                for v in (1.0, 2.0, 3.0)
            ],
        )
    )
    return L


def apply(p, pool_mask, variant, R_override=None):
    mask, R15, R1, R2, t1, _alt = variant
    m = pool_mask & mask
    R = R15 if R_override is None else R_override
    return m, R, R1, R2, t1


def lift_of(base_st, st):
    """The lift per year and whether the lesson holds on these numbers."""
    if not st["n"] or not base_st["n"]:
        return None, False
    lifts = []
    ok = st["n"] >= KEEP_SHARE * base_st["n"]
    for (bn, bw), (n, w) in zip(base_st["years"], st["years"]):
        lifts.append((n, (w - bw) if bn and n else None))
        ok &= n >= MIN_YEAR and bn > 0 and (w - bw) >= LIFT
    return lifts, bool(ok)


def shuffled(p, seed):
    """The outcomes shuffled inside each window, side and year (the rows move together)."""
    rng = np.random.default_rng(seed)
    perm = np.arange(p.b.n)
    for k in np.unique(p.shuffle_key):
        idx = np.flatnonzero(p.shuffle_key == k)
        perm[idx] = rng.permutation(idx)
    return perm


def family_ids(folder, setups):
    """Each family's rows on a base (improve.judge on every setup, the union per family)."""
    G.DATA = folder
    improve._cache.clear()
    fam = {}
    for s in setups:
        try:
            got = improve.judge("L", s["rule"])
        except (KeyError, ValueError):
            continue
        fam.setdefault(s["family"], set()).update(got["ids"])
    return {k: np.array(sorted(v), dtype=int) for k, v in fam.items()}


def mask_of(n, ids):
    m = np.zeros(n, bool)
    m[ids] = True
    return m


def trades_of(p, st, R):
    """The trades of a record for the account simulation."""
    b = p.b
    out = []
    for i in st.get("ids", []):
        t0 = int(S.EPOCH + b.t0[i] * MIN)
        t1 = (
            int(S.EPOCH + st.get("t1", b.t1)[i] * MIN)
            if "t1" in st
            else int(S.EPOCH + b.t1[i] * MIN)
        )
        out.append(
            {
                "coin": b.coins[b.coin[i]],
                "orderAt": t0,
                "result": {"R": float(R[i]), "at": max(t1, t0 + MIN)},
            }
        )
    return out


def pct(x):
    return "-" if x is None else f"{100 * x:.1f}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--train", required=True)
    ap.add_argument("--exam", required=True)
    ap.add_argument(
        "--out", default=os.path.join(COCKPIT, "research", "autopsy", "07_scenarios")
    )
    ap.add_argument("--rounds", type=int, default=5)
    a = ap.parse_args()
    t_start = time.time()
    tr, ex = Pool(a.train), Pool(a.exam)
    setups = json.load(open(SETUPS, encoding="utf-8"))["setups"]
    fam_tr, fam_ex = family_ids(a.train, setups), family_ids(a.exam, setups)
    fam_mask_tr = (
        mask_of(tr.b.n, np.concatenate(list(fam_tr.values())))
        if fam_tr
        else np.zeros(tr.b.n, bool)
    )
    fam_mask_ex = (
        mask_of(ex.b.n, np.concatenate(list(fam_ex.values())))
        if fam_ex
        else np.zeros(ex.b.n, bool)
    )
    scen_tr = [(n, m) for _, _, fn in S.SCENARIOS for n, m in fn(tr.b)]
    report = [
        "# The loss autopsy loop",
        "",
        f'Run on {time.strftime("%Y-%m-%d %H:%M")} Berlin. The rules: `00_rules.md`, "The loss autopsy loop", written before this run. The four years ({int(tr.has.sum())} takes with a 1.5R trade), the exam months ({int(ex.has.sum())}) apart, every number one trade per coin at a time, the shuffled control beside every real one. The scenarios column counts the variants whose raw win rate lifts 3 points with 120 trades.',
    ]
    state = {"kept": [], "failed": [], "rounds": []}
    pool_mask = tr.has.copy()
    pool_R15 = tr.b.R15.copy()
    pool_t1 = tr.t1_15.copy()
    exam_mask, exam_R15, exam_t1 = ex.has.copy(), ex.b.R15.copy(), ex.t1_15.copy()
    exam_fails = 0
    for rnd in range(1, a.rounds + 1):
        R = {"round": rnd, "lessons": [], "combos": [], "exam": None}
        report += ["", f"## Round {rnd}", ""]
        # 2. the autopsy of the losers that remain
        base_st = stats(tr, pool_mask, pool_R15, pool_t1)
        lose = pool_mask & (pool_R15 < 0)
        ids = np.where(lose)[0]
        A = tr.a
        shares = {
            "losers": int(ids.size),
            "stopWicked": float(np.nanmean(A("closeThrough")[ids] == 0)),
            "backWithin3": float(np.nanmean(A("back3")[ids])),
            "backWithin6": float(np.nanmean(A("back6")[ids])),
            "backWithin12": float(np.nanmean(A("back12")[ids])),
            "earlyEntry": float(np.nanmean(A("early48")[ids])),
            "neverTurned": float(np.nanmean(A("neverTurn")[ids])),
            "bestOver05R": float(np.nanmean(A("bestR")[ids] >= 0.5)),
            "bestOver1R": float(np.nanmean(A("bestR")[ids] >= 1.0)),
            "oneRWouldPay": float((tr.b.R1[ids] > 0).mean()),
            "levelWouldPay": float((tr.b.col("R_sweep_level")[ids] > 0).mean()),
        }
        by = {}
        for name, m in (
            ("reversal", tr.b.kind == 1),
            ("break", tr.b.kind == 2),
            ("5m", tr.b.conf == 1),
            ("15m", tr.b.conf == 2),
        ):
            mm = lose & m
            if mm.any():
                by[name] = {
                    "losers": int(mm.sum()),
                    "stopWicked": float(np.nanmean(A("closeThrough")[mm] == 0)),
                    "backWithin6": float(np.nanmean(A("back6")[mm])),
                    "earlyEntry": float(np.nanmean(A("early48")[mm])),
                    "neverTurned": float(np.nanmean(A("neverTurn")[mm])),
                    "bestOver1R": float(np.nanmean(A("bestR")[mm] >= 1.0)),
                }
        byw = {}
        for k, code in S.WCODE.items():
            mm = lose & (tr.b.win == code)
            if mm.any():
                byw[S.WNAME[k]] = {
                    "losers": int(mm.sum()),
                    "stopWicked": float(np.nanmean(A("closeThrough")[mm] == 0)),
                    "backWithin6": float(np.nanmean(A("back6")[mm])),
                    "earlyEntry": float(np.nanmean(A("early48")[mm])),
                    "neverTurned": float(np.nanmean(A("neverTurn")[mm])),
                    "bestOver1R": float(np.nanmean(A("bestR")[mm] >= 1.0)),
                }
        R["autopsy"] = {
            "all": shares,
            "by": by,
            "byWindow": byw,
            "pool": {k: v for k, v in base_st.items() if k != "ids"},
        }
        report += [
            f"The pool: {base_st['n']} trades at {pct(base_st['win'])} (R per trade {base_st['avgR']:+.3f}), {shares['losers']} losing takes before the one at a time count.",
            "",
            "What the 5m candles say about the losers:",
            "",
        ]
        report += [
            f"- the stop was wicked, not closed through: {pct(shares['stopWicked'])} percent",
            f"- price was back at the entry within 3, 6, 12 candles after the stop: {pct(shares['backWithin3'])}, {pct(shares['backWithin6'])}, {pct(shares['backWithin12'])} percent",
            f"- the target came within 48 candles after the stop (an early entry): {pct(shares['earlyEntry'])} percent",
            f"- the turn was never a turn (the next candle closed back against it, no excursion past 0.3R): {pct(shares['neverTurned'])} percent",
            f"- the best excursion reached 0.5R: {pct(shares['bestOver05R'])}, reached 1R: {pct(shares['bestOver1R'])} percent",
            f"- 1R would have paid: {pct(shares['oneRWouldPay'])}, the next level would have paid: {pct(shares['levelWouldPay'])} percent",
            "",
        ]
        report += [
            "| Losers by | Count | Stop wicked | Back within 6 | Early entry | Never a turn | Reached 1R |",
            "|---|---|---|---|---|---|---|",
        ]
        for name, q in list(by.items()) + list(byw.items()):
            report.append(
                f"| {name} | {q['losers']} | {pct(q['stopWicked'])} | {pct(q['backWithin6'])} | {pct(q['earlyEntry'])} | {pct(q['neverTurned'])} | {pct(q['bestOver1R'])} |"
            )
        # 3 and 4. the lessons alone
        perm = shuffled(tr, 11 + rnd)
        held = []
        report += [
            "",
            "The lessons alone, on every take (the pool), the families and the scenarios:",
            "",
            "| Lesson | Form | Trades | Won | Lift by year | R at 1R | R at 1.5R | R at 2R | Shuffled lift | Families | Scenarios lifted | Holds |",
            "|---|---|---|---|---|---|---|---|---|---|---|---|",
        ]
        for lid, lname, variants in lessons_of(tr, pool_R15, pool_t1):
            if lid in state["kept"] or lid in state["failed"]:
                continue
            for vname, variant in variants:
                m, Rv, R1v, R2v, t1v = apply(tr, pool_mask, variant)
                st = stats(tr, m, Rv, t1v)
                lifts, ok = lift_of(base_st, st)
                real_lift = (
                    (st["win"] - base_st["win"]) if st["n"] and base_st["n"] else None
                )
                # the shuffled control: the same lesson on shuffled outcomes
                Rs = pool_R15[perm]
                m_s, Rvs = m, (Rv[perm] if variant[5] else Rs)
                base_s = stats(tr, pool_mask, Rs, pool_t1)
                st_s = stats(tr, m_s, Rvs, t1v)
                lift_s = (
                    (st_s["win"] - base_s["win"]) if st_s["n"] and base_s["n"] else None
                )
                # the guard of 00_rules.md: a lift the shuffled outcomes show too comes from the payoff, not from the selection
                if (
                    ok
                    and lift_s is not None
                    and real_lift is not None
                    and lift_s > 0.5 * real_lift
                ):
                    ok = False
                # the families
                fam_before = stats(tr, pool_mask & fam_mask_tr, pool_R15, pool_t1)
                fam_after = stats(tr, m & fam_mask_tr, Rv, t1v)
                # the scenarios: how many variants lift 3 points with 120 trades
                lifted = 0
                for (
                    sname,
                    sm,
                ) in scen_tr:  # raw counts here (said in the report), the one at a time count is on the pool and the families
                    m0, m1 = (
                        pool_mask & sm & np.isfinite(pool_R15),
                        m & sm & np.isfinite(Rv),
                    )
                    if (
                        m0.sum() >= 120
                        and m1.sum() >= 120
                        and (Rv[m1] > 0).mean() - (pool_R15[m0] > 0).mean() >= LIFT
                    ):
                        lifted += 1
                r1 = (
                    float(np.nanmean(R1v[st["ids"]]))
                    if R1v is not None and st["n"]
                    else None
                )
                r2 = (
                    float(np.nanmean(R2v[st["ids"]]))
                    if R2v is not None and st["n"]
                    else None
                )
                rec = {
                    "lesson": lid,
                    "name": lname,
                    "form": vname,
                    "n": st["n"],
                    "win": st["win"],
                    "avgR15": st.get("avgR"),
                    "avgR1": r1,
                    "avgR2": r2,
                    "lifts": lifts,
                    "shuffledLift": lift_s,
                    "families": {
                        "before": {"n": fam_before["n"], "win": fam_before["win"]},
                        "after": {"n": fam_after["n"], "win": fam_after["win"]},
                    },
                    "scenariosLifted": lifted,
                    "holds": ok,
                    "byWindow": st.get("byWindow"),
                }
                R["lessons"].append(rec)
                ly = (
                    "-"
                    if not lifts
                    else "/".join(
                        f"{100 * lv:+.1f}" if lv is not None else "-" for _, lv in lifts
                    )
                )
                report.append(
                    f"| {lid}. {lname} | {vname} | {st['n']} | {pct(st['win'])} | {ly} | {'-' if r1 is None else f'{r1:+.2f}'} | {'-' if st.get('avgR') is None else format(st['avgR'], '+.2f')} | {'-' if r2 is None else f'{r2:+.2f}'} | {'-' if lift_s is None else f'{100 * lift_s:+.1f}'} | {fam_before['n']} at {pct(fam_before['win'])} to {fam_after['n']} at {pct(fam_after['win'])} | {lifted} of {len(scen_tr)} | {'yes' if ok else 'no'} |"
                )
                if ok:
                    held.append((lid, lname, vname, variant))
        # 5. the combinations of held lessons, two then three
        kept_now = []
        best_by_lesson = {}
        for lid, lname, vname, variant in held:
            st = stats(
                tr, *apply(tr, pool_mask, variant)[:2], apply(tr, pool_mask, variant)[4]
            )
            if lid not in best_by_lesson or st["n"] > best_by_lesson[lid][1]:
                best_by_lesson[lid] = ((lid, lname, vname, variant), st["n"])
        held1 = [v[0] for v in best_by_lesson.values()]
        combos_ok = []
        import itertools

        for k in (2, 3):
            for group in itertools.combinations(held1, k):
                alt = [g for g in group if g[3][5]]
                if len(alt) > 1:
                    R["combos"].append(
                        {
                            "of": [g[2] and f"{g[0]} {g[2]}" for g in group],
                            "note": "two lessons that change the entry or the stop were not played together",
                        }
                    )
                    continue
                m = pool_mask.copy()
                Rv, t1v = pool_R15, pool_t1
                for g in group:
                    m &= g[3][0]
                    if g[3][5]:
                        Rv, t1v = g[3][1], g[3][4]
                st = stats(tr, m, Rv, t1v)
                lifts, ok = lift_of(base_st, st)
                R["combos"].append(
                    {
                        "of": [f"{g[0]} {g[2]}" for g in group],
                        "n": st["n"],
                        "win": st["win"],
                        "lifts": lifts,
                        "holds": ok,
                    }
                )
                if ok:
                    combos_ok.append((group, st))
        report += [
            "",
            f"Held alone this round: {', '.join(f'{g[0]} ({g[2]})' for g in held1) or 'none'}. Combinations that hold: {len(combos_ok)}.",
        ]
        if not held1:
            report.append("")
            report.append("The round keeps nothing. The loop stops.")
            state["rounds"].append(R)
            break
        # 6. the exam, once: the kept lessons applied to the exam pool and to the families on the exam
        ex_defs = {
            lid: dict((vn, var) for vn, var in vs)
            for lid, _, vs in lessons_of(ex, exam_R15, exam_t1)
        }
        exam_rec = []
        for g in held1:
            lid, lname, vname, _ = g
            var = ex_defs[lid][vname]
            m, Rv, _, _, t1v = apply(ex, exam_mask, var)
            pool_e = stats(ex, exam_mask, exam_R15, exam_t1)
            st_e = stats(ex, m, Rv, t1v)
            fam_e0 = stats(ex, exam_mask & fam_mask_ex, exam_R15, exam_t1)
            fam_e1 = stats(ex, m & fam_mask_ex, Rv, t1v)
            passed = bool(
                fam_e1["n"] >= EXAM_N
                and fam_e1["win"] is not None
                and fam_e1["win"] >= EXAM_BAR
            )
            exam_rec.append(
                {
                    "lesson": lid,
                    "form": vname,
                    "pool": {
                        "before": (pool_e["n"], pool_e["win"]),
                        "after": (st_e["n"], st_e["win"]),
                    },
                    "families": {
                        "before": (fam_e0["n"], fam_e0["win"]),
                        "after": (fam_e1["n"], fam_e1["win"]),
                    },
                    "passed": passed,
                }
            )
            if passed:
                state["kept"].append(lid)
                kept_now.append(g)
            else:
                state["failed"].append(lid)
        R["exam"] = exam_rec
        report += [
            "",
            "The exam, read once:",
            "",
            "| Lesson | Form | Exam pool before | after | Families on the exam before | after | Passed |",
            "|---|---|---|---|---|---|---|",
        ]
        for e in exam_rec:
            report.append(
                f"| {e['lesson']} | {e['form']} | {e['pool']['before'][0]} at {pct(e['pool']['before'][1])} | {e['pool']['after'][0]} at {pct(e['pool']['after'][1])} | {e['families']['before'][0]} at {pct(e['families']['before'][1])} | {e['families']['after'][0]} at {pct(e['families']['after'][1])} | {'yes' if e['passed'] else 'no, failed'} |"
            )
        if not kept_now:
            exam_fails += 1
        else:
            exam_fails = 0

        # 7. the accounts after the kept lessons, the four years and the exam apart
        def after(pool, mask, R15, t1, defs, keep):
            m, Rv, t1v = mask.copy(), R15, t1
            for g in keep:
                var = defs[g[0]][g[2]]
                m &= var[0]
                if var[5]:
                    Rv, t1v = var[1], var[4]
            return m, Rv, t1v

        tr_defs = {
            lid: dict((vn, var) for vn, var in vs)
            for lid, _, vs in lessons_of(tr, pool_R15, pool_t1)
        }
        m_tr, R_tr, t1_tr = after(tr, pool_mask, pool_R15, pool_t1, tr_defs, kept_now)
        m_ex, R_ex, t1_ex = after(ex, exam_mask, exam_R15, exam_t1, ex_defs, kept_now)
        acc = {}
        for label, pool, m, Rv, t1v, fm in (
            ("four years", tr, m_tr, R_tr, t1_tr, fam_mask_tr),
            ("exam", ex, m_ex, R_ex, t1_ex, fam_mask_ex),
        ):
            st = stats(pool, m & fm, Rv, t1v)
            st["t1"] = t1v
            acc[label] = ACC.simulate(trades_of(pool, st, Rv))
            acc[label].pop("list", None)
        R["accounts"] = acc
        report += [
            "",
            "The accounts on the families' trades after the kept lessons:",
            "",
        ]
        for label, q in acc.items():
            report.append(
                f"- {label}: {q['accounts']} accounts, {q['passed']} passed, {q['failed']} failed, {q['open']} open, {q['trades']} trades at {pct(q['winRate'])}, a pass in {q['daysPerPass'] and round(q['daysPerPass'])} days"
            )
        state["rounds"].append(R)
        # 8. the next round starts from what remains
        pool_mask, pool_R15, pool_t1 = m_tr, R_tr, t1_tr
        exam_mask, exam_R15, exam_t1 = m_ex, R_ex, t1_ex
        if exam_fails >= 2:
            report += ["", "The exam failed twice in a row. The loop stops."]
            break
    report += [
        "",
        "## What stands after the loop",
        "",
        f"Kept lessons: {', '.join(state['kept']) or 'none'}. Failed on the exam: {', '.join(state['failed']) or 'none'}. Nothing changed the detector: a family with kept lessons that holds 60 percent on the exam is written as a candidate only by hand, and the trader decides.",
    ]
    json.dump(
        state,
        open(os.path.join(a.out, "lessons.json"), "w", encoding="utf-8"),
        indent=1,
        default=lambda o: o.tolist() if hasattr(o, "tolist") else str(o),
    )
    open(os.path.join(a.out, "lessons.md"), "w", encoding="utf-8").write(
        "\n".join(report) + "\n"
    )
    print(
        f"done in {round(time.time() - t_start)} s: kept {state['kept']}, failed {state['failed']}, rounds {len(state['rounds'])}"
    )


if __name__ == "__main__":
    main()
