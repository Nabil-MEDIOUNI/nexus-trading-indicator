"""Stage 3 of the autopsy program (D145): the rule grower and the judge, on base C (every 5m internal event) or base L (every
level take with a turn), over the 4 years. Rules: `00_rules.md`, written before this ran.

A rule is a base (the window or any, the stop and the target; for base L the window pair or any, the kind, the confirmation,
the stop and the target) and at most three conditions. A condition is a feature against a cut at one of its deciles (above
or below), a feature absent or present, or a code equal to a value. Features are read on the trade's side ("ahead" is above
the price for a buy and below it for a sell, "with the trade" is the state in the trade's direction), so one rule can hold
both sides. The beam keeps the 60 best rules at each depth: the ones at the bar first, by their trades, then the rest by win
rate, each with at least 120 trades. The judge is A1 to A3 here (A4, the random baseline, runs on the accepted rules in
`baseline.js`; A5 is the depth). Rules that share more than 70 percent of their trades with a better one fold into it.

    python cockpit/research/autopsy/03_judge/grow.py C|L [--shuffle] [--out name]
"""

import argparse
import glob
import json
import os
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.environ.get(
    "AUTOPSY_DATA"
) or os.path.join(  # D160: a rebuilt base beside the first
    os.environ.get("LOCALAPPDATA", os.path.expanduser("~")),
    "nexus-cockpit",
    "research",
    "autopsy",
)
MIN_N, MIN_YEAR_N, BAR, GROUP_BAR, BEAM, DEPTH, FOLD = 120, 15, 0.60, 0.55, 60, 3, 0.70
GROUP_A = {"BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO"}
WINDOW = {
    1: "Asia",
    2: "London",
    3: "after London",
    4: "New York AM",
    5: "New York midday",
    6: "New York PM",
    7: "after New York PM",
}
PAIRS = [
    "London|Asia",
    "NYAM|London",
    "NYAM|Asia",
    "NYPM|NYAM",
    "NYPM|London",
    "Out1|London",
    "Out1|Asia",
    "Out2|NYAM",
    "Out2|London",
    "Out3|NYPM",
    "Out3|NYAM",
    "Asia|pNYPM",
    "Asia|pNYAM",
    "Asia|pDay",
    "London|pNYPM",
    "London|pNYAM",
    "London|pDay",
    "NYAM|pDay",
    "NYPM|pDay",
    "London|pLondon",
    "NYAM|pNYAM",
    "NYAM|pNYPM",
    "NYPM|pNYPM",
    "NYPM|pNYAM",
    "Out1|pDay",
    "Out2|pDay",
    "Out3|pDay",
    "Asia|p2Day",
    "London|p2Day",
    "NYAM|p2Day",
    "NYPM|p2Day",
    "London|p2NYPM",
    "NYAM|p2NYPM",
    "NYPM|p2NYPM",
    "NYPM|p2NYAM",
    "Asia|gap",
    "London|gap",
    "NYAM|gap",
    "NYPM|gap",
]  # the engine's pairs (session-edge2.js), no early take (D183)
SHORT = {
    "London": "London",
    "NYAM": "New York AM",
    "NYPM": "New York PM",
    "Out1": "after London",
    "Out2": "New York midday",
    "Out3": "after New York PM",
    "Asia": "Asia",
    "pLondon": "yesterday's London",
    "pNYAM": "yesterday's New York AM",
    "pNYPM": "yesterday's New York PM",
    "pDay": "yesterday",
    "p2NYAM": "New York AM two days ago",
    "p2NYPM": "New York PM two days ago",
    "p2Day": "two days ago",
    "gap": "the overnight level",
}
TFW = {
    "own": "5m",
    "15m": "15m",
    "1h": "1H",
    "4h": "4H",
    "1d": "Daily",
    "1w": "Weekly",
    "5m": "5m",
}

# ---- the features on the trade's side


def build_features(X, ci, base, version=None):
    """Returns (names, kinds, F) with F an n x len(names) float32 matrix, kinds 'num' or 'code'."""
    n = X.shape[0]
    side = X[:, ci["side"]]
    up = side == 1
    feats = []

    def add(name, arr, kind="num"):
        feats.append((name, kind, np.asarray(arr, dtype=np.float32)))

    def col(c):
        return X[:, ci[c]] if c in ci else np.full(n, np.nan, np.float32)

    def ahead(name, upc, downc, absval=True):
        a = np.where(up, col(upc), col(downc))
        b = np.where(up, col(downc), col(upc))
        if absval:
            a, b = np.abs(a), np.abs(b)
        add(name + " ahead", a)
        add(name + " behind", b)

    for tf in ("own", "1h", "4h"):
        ahead(f"FVG {TFW[tf]} distance", f"fvgAbove_{tf}", f"fvgBelow_{tf}")
        ahead(f"FVG {TFW[tf]} size", f"fvgAboveSize_{tf}", f"fvgBelowSize_{tf}")
        ahead(f"order block {TFW[tf]} distance", f"obAbove_{tf}", f"obBelow_{tf}")
        ahead(f"order block {TFW[tf]} size", f"obAboveSize_{tf}", f"obBelowSize_{tf}")
    for tf in ("15m", "1h", "4h"):
        ahead(f"S/R channel {TFW[tf]} distance", f"srAbove_{tf}", f"srBelow_{tf}")
        add(f"inside an S/R channel {TFW[tf]}", col(f"srInside_{tf}"), "code")
    for tf in ("15m", "1h"):
        ahead(
            f"Liquidity Swings {TFW[tf]} distance", f"liqAbove_{tf}", f"liqBelow_{tf}"
        )
    for tf in ("own", "15m", "1h"):
        ahead(
            f"equal highs or lows {TFW[tf]} distance", f"eqhDist_{tf}", f"eqlDist_{tf}"
        )
    for nm, hi, lo in (
        ("previous day", "pdh", "pdl"),
        ("previous 4H", "p4h", "p4l"),
        ("previous week", "pwh", "pwl"),
    ):
        ahead(f"{nm} level distance", hi + "Dist", lo + "Dist")
        add(
            f"{nm} level ahead taken",
            np.where(up, col(hi + "Taken"), col(lo + "Taken")),
            "code",
        )
        add(
            f"{nm} level behind taken",
            np.where(up, col(lo + "Taken"), col(hi + "Taken")),
            "code",
        )
    for s, w in (
        ("asia", "Asia"),
        ("london", "London"),
        ("nyam", "New York AM"),
        ("nypm", "New York PM"),
    ):
        ahead(f"{w} session level distance", s + "HighDist", s + "LowDist")
        add(
            f"{w} level ahead taken",
            np.where(up, col(s + "HighTaken"), col(s + "LowTaken")),
            "code",
        )
        add(
            f"{w} level behind taken",
            np.where(up, col(s + "LowTaken"), col(s + "HighTaken")),
            "code",
        )
    # the structure and the EMA with or against the trade
    for c, w in (
        ("swTrend", "5m swing trend"),
        ("swBias", "5m swing bias"),
        ("inState", "5m internal structure"),
        ("emaState", "5m EMA"),
    ):
        add(w, side * col(c), "code")
    for tf in ("15m", "1h", "4h", "1d", "1w"):
        add(f"{TFW[tf]} swing", side * col(f"sw_{tf}"), "code")
        add(f"{TFW[tf]} internal", side * col(f"in_{tf}"), "code")
        add(f"{TFW[tf]} EMA", side * col(f"ema_{tf}"), "code")
        add(f"candles since the {TFW[tf]} change of character", col(f"chochAge_{tf}"))
    add("candles since the 5m change of character", col("chochAge_5m"))
    add("the event is a change of character", col("inChoch"), "code")
    add("5m RSI on the trade's side", side * (col("rsi") - 50))
    for tf in ("15m", "1h", "4h"):
        add(f"{TFW[tf]} RSI on the trade's side", side * (col(f"rsi_{tf}") - 50))
        add(f"{TFW[tf]} relative volume", col(f"relVol_{tf}"))
        add(f"{TFW[tf]} ATR percent", col(f"atrPct_{tf}"))
    add("5m relative volume", col("relVol"))
    add("5m ATR percent", col("atrPct"))
    add("position in the swing leg", col("swLegPos"))
    add(
        "position in the previous day's range toward the trade",
        np.where(up, col("dayPos"), 1 - col("dayPos")),
    )
    add(
        "position in today's range toward the trade",
        np.where(up, col("todayPos"), 1 - col("todayPos")),
    )
    add("minutes into the window", col("minIntoWindow"))
    add("hour New York", col("hourNY"))
    add("weekday", col("weekday"), "code")
    add("window", col("window"), "code")
    add("the killzone before", col("kzBefore"), "code")
    add("what the killzone before did", col("kzBeforeDid"), "code")
    add("inside a zone", col("inZoneKind"), "code")
    add("the zone's timeframe", col("inZoneTf"), "code")
    add("side", side, "code")
    if base == "C":
        v = version
        add("risk percent", col(f"riskPct{v}"))
        add("stop in ATRs", col(f"stopAtr{v}"))
        add("levels in the path before 1.5R", col(f"pathN{v}"))
        add("nearest level ahead in R", col(f"pathNearestR{v}"))
        add("nearest level behind in R", col(f"againstNearestR{v}"))
    else:
        add("the window pair", col("pair"), "code")
        add(
            "the first side taken", side * 0 + col("first") * side, "code"
        )  # 1 the take was on the trade's side (a continuation), -1 against (a reversal)
        add("before the window", col("before"), "code")
        add("what the reference session did", col("refDuring"), "code")
        add("the confirmation is a change of character", col("confChoch"), "code")
        add("minutes from the window's start to the take", col("touchMin"))
        add("minutes from the window's start to the confirmation", col("confMin"))
        add("the reference range percent", col("refRangePct"))
        add("risk percent with the sweep stop", col("riskPctSweep"))
        add("sweep stop in ATRs", col("stopAtrSweep"))
        add("levels in the path before 1.5R", col("pathNSweep"))
        add("nearest level ahead in R", col("pathNearestRSweep"))
        add("nearest level behind in R", col("againstNearestRSweep"))
        for c in ci:
            if c.startswith("f2_"):
                add("second round: " + c[3:], col(c), "code")
        # 2026-10-25, the scenario research (00_rules.md): the scenario columns as conditions of the full search
        add("the window's open in yesterday's range", col("openPosPD"))
        add("what London did today", col("seqLondon"), "code")
        add("what New York AM did today", col("seqNYAM"), "code")
        add("the 5m turn before the 15m turn", col("m5Before"), "code")
        add("the sweep's depth in 1H ATRs", col("depthAtr"))
    names = [f[0] for f in feats]
    kinds = [f[1] for f in feats]
    F = np.stack([f[2] for f in feats], axis=1)
    return names, kinds, F


# ---- the conditions of a segment


def conditions(F, names, kinds, big):
    """[(feature index, op, value)] and the bool matrix M (conds x rows)."""
    n = F.shape[0]
    conds, masks = [], []
    qs = (0.2, 0.4, 0.6, 0.8) if big else (0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9)
    for j, (nm, kd) in enumerate(zip(names, kinds)):
        x = F[:, j]
        nan = np.isnan(x)
        if nan.all():
            continue
        if kd == "code":
            vals = np.unique(x[~nan])
            if len(vals) > 12 or len(vals) < 2:
                continue
            for v in vals:
                m = x == v
                conds.append((j, "==", float(v)))
                masks.append(m)
            continue
        if nan.mean() >= 0.05:
            conds.append((j, "absent", 0.0))
            masks.append(nan)
            conds.append((j, "present", 0.0))
            masks.append(~nan)
        cuts = np.unique(np.quantile(x[~nan], qs))
        for c in cuts:
            conds.append((j, "<=", float(c)))
            masks.append(x <= c)
            conds.append((j, ">", float(c)))
            masks.append(x > c)
    M = np.stack(masks, axis=0) if masks else np.zeros((0, n), bool)
    sup = M.sum(axis=1)
    keep = (sup >= MIN_N) & (sup <= n - MIN_N)
    return [c for c, k in zip(conds, keep) if k], M[keep]


def counts_for(M, V, chunk=20000):
    """M (conds x n) bool, V (n x k) float32: M @ V in chunks."""
    out = np.zeros((M.shape[0], V.shape[1]), np.float64)
    for a in range(0, M.shape[1], chunk):
        out += M[:, a : a + chunk].astype(np.float32) @ V[a : a + chunk]
    return out


def indicators(mask, won, year, grp):
    cols = [mask, mask & won]
    for y in (1, 2, 3, 4):
        my = mask & (year == y)
        cols += [my, my & won]
    for g in (0, 1):
        mg = mask & (grp == g)
        cols += [mg, mg & won]
    return np.stack(cols, axis=1).astype(np.float32)


def judge_counts(C, bar=BAR):
    """C (k x 14): n, won, y1n, y1w, ..., gAn, gAw, gBn, gBw. Returns pass (bool k), win (k)."""
    n, w = C[:, 0], C[:, 1]
    with np.errstate(divide="ignore", invalid="ignore"):
        win = np.where(n > 0, w / np.maximum(n, 1), 0)
        ok = (n >= MIN_N) & (win >= bar)
        for y in range(4):
            yn, yw = C[:, 2 + 2 * y], C[:, 3 + 2 * y]
            ok &= (yn >= MIN_YEAR_N) & (yw / np.maximum(yn, 1) >= bar)
        for g in range(2):
            gn, gw = C[:, 10 + 2 * g], C[:, 11 + 2 * g]
            ok &= (gn == 0) | (gw / np.maximum(gn, 1) >= GROUP_BAR)
    return ok, win


TRIED = [
    0
]  # D183 (no luck): every rule the beam scores, counted and reported with the result


def grow(F, names, kinds, won, year, grp, R, big, log):
    """The beam search on one segment. Returns the rules that pass A1 to A3 at the bar: [{conds, n, win, avgR, years, groups, mask}]."""
    n = F.shape[0]
    conds, M = conditions(F, names, kinds, big)
    if not conds:
        return []
    passers = []
    beam = [(np.ones(n, bool), [])]
    seen = set()
    for depth in range(1, DEPTH + 1):
        cand = []
        for pmask, pconds in beam:
            C = counts_for(M, indicators(pmask, won, year, grp))
            TRIED[0] += C.shape[0]
            ok, win = judge_counts(C)
            used = {c[0] for c in pconds}
            nn = C[:, 0]
            score = np.where(ok, 1e6 + nn, np.where(nn >= MIN_N, win * 1000, -1))
            # a condition must cut the parent and not reuse its features
            for i in np.argsort(-score)[: BEAM * 3]:
                if score[i] < 0 or conds[i][0] in used or nn[i] >= pmask.sum() - 5:
                    continue
                key = tuple(sorted(pconds + [conds[i]]))
                if key in seen:
                    continue
                seen.add(key)
                cand.append((score[i], ok[i], pmask & M[i], pconds + [conds[i]], C[i]))
        cand.sort(key=lambda c: -c[0])
        for sc, ok, m, cs, C in cand:
            if ok:
                passers.append(
                    {
                        "conds": cs,
                        "n": int(C[0]),
                        "win": float(C[1] / C[0]),
                        "avgR": float(R[m].mean()),
                        "years": [
                            (
                                int(C[2 + 2 * y]),
                                float(C[3 + 2 * y] / max(C[2 + 2 * y], 1)),
                            )
                            for y in range(4)
                        ],
                        "groups": [
                            (
                                int(C[10 + 2 * g]),
                                float(C[11 + 2 * g] / max(C[10 + 2 * g], 1)),
                            )
                            for g in range(2)
                        ],
                        "mask": m,
                    }
                )
        beam = [(c[2], c[3]) for c in cand[:BEAM]]
        log(
            f"    depth {depth}: {len(cand)} candidates, {sum(1 for c in cand if c[1])} pass, beam {len(beam)}"
        )
        if not beam:
            break
    return passers


def counted(ids, coinv, t0, t1, won, year, grp):
    """D147: a rule's trades one at a time per coin, the same candle never twice. Returns (kept ids, the 14 counts)."""
    ids = np.asarray(
        sorted(ids), dtype=int
    )  # D170: a rule that takes no row counts no trade (an empty float array cannot index)
    order = np.lexsort((t0[ids], coinv[ids]))
    ids = ids[order]
    keep = []
    last_coin, last_end, last_t0 = -1, -np.inf, None
    for i in ids:
        c = coinv[i]
        if c != last_coin:
            last_coin, last_end, last_t0 = c, -np.inf, None
        if t0[i] == last_t0 or t0[i] < last_end:
            continue
        keep.append(int(i))
        last_end, last_t0 = t1[i] if np.isfinite(t1[i]) else t0[i] + 36 * 60, t0[i]
    keep = np.asarray(keep, dtype=int)
    m = np.zeros(len(coinv), bool)
    m[keep] = True
    C = indicators(m, won, year, grp).sum(axis=0)
    return keep, C


def fold(rules):
    """Rules that share more than 70 percent of their trades with a better one (more trades) fold into it."""
    rules.sort(key=lambda r: (-r["n"], -r["win"]))
    kept = []
    for r in rules:
        ids = r["ids"]
        same = None
        for k in kept:
            inter = len(ids & k["ids"])
            if inter > FOLD * min(len(ids), len(k["ids"])):
                same = k
                break
        if same is not None:
            same["folded"] = same.get("folded", 0) + 1
            continue
        kept.append(r)
    return kept


def words_of(cond, names, kinds):
    j, op, v = cond
    nm = names[j]
    if op == "absent":
        return f"no {nm}" if "distance" in nm or "size" in nm else f"{nm} absent"
    if op == "present":
        return f"{nm} present"
    if op == "==":
        iv = int(v)
        if (
            nm in ("5m swing trend", "5m swing bias", "5m internal structure", "5m EMA")
            or nm.endswith(" swing")
            or nm.endswith(" internal")
            or nm.endswith(" EMA")
        ):
            return f"{nm} {'with the trade' if iv == 1 else 'against the trade' if iv == -1 else 'mixed or none'}"
        if nm == "side":
            return "buy" if iv == 1 else "sell"
        if nm == "window":
            return f"in {WINDOW.get(iv, iv)}"
        if nm == "the window pair":
            w, r = PAIRS[iv].split("|")
            return f"{SHORT[w]} against {SHORT[r]}'s range"
        if nm == "the first side taken":
            return (
                "a continuation through the level"
                if iv == 1
                else "a reversal at the level"
            )
        if nm == "before the window":
            return (
                [
                    "neither side taken before",
                    "the high taken before",
                    "the low taken before",
                    "both sides taken before",
                ][iv]
                if 0 <= iv <= 3
                else nm
            )
        if nm == "weekday":
            return (
                [
                    "Sunday",
                    "Monday",
                    "Tuesday",
                    "Wednesday",
                    "Thursday",
                    "Friday",
                    "Saturday",
                ][iv]
                if 0 <= iv <= 6
                else nm
            )
        if nm == "the killzone before":
            return {
                0: "no killzone finished yet today",
                2: "London the last killzone",
                4: "New York AM the last killzone",
                6: "New York PM the last killzone",
            }.get(iv, nm)
        if nm in ("what the killzone before did", "what the reference session did"):
            return (
                nm + " " + ["nothing", "a reversal", "a continuation", "both sides"][iv]
                if 0 <= iv <= 3
                else nm
            )
        if nm == "inside a zone":
            return (
                [
                    "not inside a zone",
                    "inside an FVG",
                    "inside an order block",
                    "inside an S/R channel",
                ][iv]
                if 0 <= iv <= 3
                else nm
            )
        if nm == "the zone's timeframe":
            return (
                [
                    "no zone",
                    "the zone of 5m",
                    "the zone of 1H",
                    "the zone of 4H",
                    "the zone of 15m",
                ][iv]
                if 0 <= iv <= 4
                else nm
            )
        if nm in ("what London did today", "what New York AM did today"):
            who = "London" if "London" in nm else "New York AM"
            ref = "Asia" if who == "London" else "London"
            words = {
                1: "reversed",
                2: "continued",
                3: "went both ways",
                0: "did nothing",
            }
            return f"{who} took {ref}'s {'high' if iv < 4 else 'low'} and {words.get(iv % 4, nm)}"
        if nm == "the 5m turn before the 15m turn":
            return "the 5m turned before the 15m" if iv else "no 5m turn before the 15m"
        if nm.startswith("second round: "):
            return f"{nm[14:]} {'yes' if iv else 'no'}"
        if (
            nm.endswith(" taken")
            or nm.startswith("inside an S/R")
            or nm == "the event is a change of character"
            or nm == "the confirmation is a change of character"
        ):
            return f"{nm}: {'yes' if iv else 'no'}"
        return f"{nm} = {iv}"
    val = f"{v:.3g}"
    return f"{nm} {'at most' if op == '<=' else 'more than'} {val}"


def load(base):
    files = sorted(glob.glob(os.path.join(DATA, f"base{base}-*.json")))
    parts, metas = [], []
    for f in files:
        m = json.load(open(f, encoding="utf-8"))
        a = np.fromfile(f[:-5] + ".f32", dtype=np.float32).reshape(
            m["n"], len(m["cols"])
        )
        parts.append(a)
        metas.append(m)
    X = np.concatenate(parts, axis=0)
    cols = metas[0]["cols"]
    return X, {c: i for i, c in enumerate(cols)}, metas[0]["coins"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("base", choices=["C", "L"])
    ap.add_argument("--shuffle", action="store_true")
    ap.add_argument("--out", default=None)
    ap.add_argument(
        "--only",
        default=None,
        help="limit to one segment for a test, e.g. 4 (a window code or a pair index)",
    )
    # D174: the third search reads only the pairs it adds (from this index on), the earlier ones were searched before
    ap.add_argument("--from-seg", type=int, default=None)
    # D183 (00_rules.md "The rebuild on clean levels"): the trader's trading rules built in. --entries mid: the limit at the
    # turn's middle only (a retracement, never chasing); --direction: the side with the Daily, 4H and 1H swing at the confirmation
    ap.add_argument("--entries", default="close,mid")
    ap.add_argument("--direction", action="store_true")
    a = ap.parse_args()
    t0 = time.time()
    X, ci, coins = load(a.base)
    n = X.shape[0]
    log_lines = []

    def log(s):
        log_lines.append(s)
        print(s, flush=True)

    log(
        f"base {a.base}: {n} rows, {len(ci)} columns{' (shuffled outcomes)' if a.shuffle else ''}"
    )
    coin = X[:, ci["coin"]].astype(int)
    grp = np.array([0 if coins[c] in GROUP_A else 1 for c in coin])
    year = X[:, ci["year"]].astype(int)
    side = X[:, ci["side"]]
    rng = np.random.default_rng(11)
    if a.base == "C":
        outcomes = [
            (f"R_{v}{t}", v, 1.5 if t == "15" else 2.0, None)
            for v in ("A", "B")
            for t in ("15", "2")
        ]
        segcol, segs, segname = (
            ci["window"],
            [None] + list(range(1, 8)),
            lambda s: "every window" if s is None else WINDOW[s],
        )
    else:
        outcomes = []
        # D173 (19.7a): the market entry at the turn's close and the limit entry at the turn's middle
        entries = [
            e for e in a.entries.split(",") if e == "close" or "R_mid_sweep_R15" in ci
        ]
        for en in entries:
            for conf in (1, 2):
                for kind in (1, 2):
                    for st in ("sweep", "zone", "swing"):
                        for tg in ("R15", "R2", "level"):
                            outcomes.append(
                                (
                                    f"R_{'' if en == 'close' else 'mid_'}{st}_{tg}",
                                    (conf, kind, st, en),
                                    1.5 if tg == "R15" else 2.0 if tg == "R2" else 0,
                                    (conf, kind),
                                )
                            )
        segcol, segs, segname = (
            ci["pair"],
            [None] + list(range(len(PAIRS))),
            lambda s: (
                "every window"
                if s is None
                else PAIRS[s]
                .replace("|early", ", taken before")
                .replace("|", " against ")
            ),
        )
    if a.from_seg is not None:
        segs = [s for s in segs if s is not None and s >= a.from_seg]
    if a.only is not None:
        segs = (
            [None] if a.only == "all" else [int(a.only)]
        )  # D173: "all" is every window together
    # the shuffle: the outcomes of a row move together, inside the row's window, side and year
    if a.shuffle:
        key = X[:, ci["window"]].astype(int) * 100 + (side.astype(int) + 1) * 10 + year
        ocols = [ci[o[0]] for o in outcomes]
        for k in np.unique(key):
            idx = np.flatnonzero(key == k)
            perm = rng.permutation(idx)
            for oc in ocols:
                X[idx, oc] = X[perm, oc]
    all_rules = []
    feats_cache = {}
    for oname, ver, tgt, sub in outcomes:
        R = X[:, ci[oname]]
        valid = ~np.isnan(R)
        if a.base == "L":
            conf, kind, st, _en = ver
            valid &= (X[:, ci["conf"]] == conf) & (X[:, ci["kind"]] == kind)
            if a.direction:  # D183: the side with the Daily, the 4H and the 1H swing
                valid &= (X[:, ci["f2_trendWith"]] == 1) & (X[:, ci["f2_h1With"]] == 1)
            if tgt == 0:
                valid &= ~(
                    (R > 0) & (R < 1.5)
                )  # a level target under 1.5R is no trade (criterion 7)
        won = R > 0
        fkey = ver if a.base == "C" else None
        if fkey not in feats_cache:
            feats_cache.clear()
            feats_cache[fkey] = build_features(
                X, ci, a.base, ver if a.base == "C" else None
            )
        names, kinds, F = feats_cache[fkey]
        for s in segs:
            m = valid if s is None else valid & (X[:, segcol] == s)
            if m.sum() < MIN_N:
                continue
            idx = np.flatnonzero(m)
            log(
                f"  {oname} {segname(s)}: {len(idx)} candidates, {100 * won[idx].mean():.0f}% won"
            )
            rules = grow(
                F[idx],
                names,
                kinds,
                won[idx],
                year[idx],
                grp[idx],
                R[idx],
                len(idx) > 60000,
                log,
            )
            for r in rules:
                r["ids"] = set(idx[r["mask"]].tolist())
                del r["mask"]
                r["outcome"] = oname
                r["segment"] = segname(s)
                r["segmentCode"] = None if s is None else int(s)
                r["target"] = tgt
                r["words"] = [words_of(c, names, kinds) for c in r["conds"]]
                r["conds"] = [
                    {"feature": names[c[0]], "op": c[1], "value": c[2]}
                    for c in r["conds"]
                ]
                if a.base == "C":
                    r["stop"] = ver
                else:
                    r["conf"], r["kind"], r["stopKind"], r["entry"] = ver
            all_rules.extend(rules)
            log(
                f"    -> {len(rules)} rules pass, {len(all_rules)} so far, {int(time.time() - t0)} s"
            )
    folded = fold(all_rules)
    # D147: each rule verified on its own trades one at a time per coin (the same candle never twice); only the verified pass
    tmin = X[:, ci["tmin"]]

    def times_for(r):
        if a.base == "C":
            t0 = tmin + 5
            t1 = (
                t0
                + X[:, ci["hours" + r["stop"] + ("15" if r["target"] == 1.5 else "2")]]
                * 60
            )
        else:
            t0 = X[:, ci["confAt"]]
            tg = {1.5: "R15", 2.0: "R2", 0: "level"}[r["target"]]
            pre = "mid_" if r.get("entry") == "mid" else ""
            t1 = t0 - X[:, ci["confMin"]] + X[:, ci[f"min_{pre}{r['stopKind']}_{tg}"]]
        return t0, t1

    kept = []
    for r in folded:
        R = X[:, ci[r["outcome"]]]
        fill_at, exit_at = times_for(r)
        keep_ids, C = counted(r["ids"], coin, fill_at, exit_at, R > 0, year, grp)
        ok, _ = judge_counts(C[None, :])
        r["raw"] = {
            "n": r["n"],
            "win": r["win"],
            "avgR": r["avgR"],
            "years": r["years"],
            "groups": r["groups"],
        }
        r["n"] = int(C[0])
        r["win"] = float(C[1] / max(C[0], 1))
        r["avgR"] = float(R[keep_ids].mean()) if len(keep_ids) else 0.0
        r["years"] = [
            (int(C[2 + 2 * y]), float(C[3 + 2 * y] / max(C[2 + 2 * y], 1)))
            for y in range(4)
        ]
        r["groups"] = [
            (int(C[10 + 2 * g]), float(C[11 + 2 * g] / max(C[10 + 2 * g], 1)))
            for g in range(2)
        ]
        r["ids"] = set(keep_ids.tolist())
        if ok[0]:
            kept.append(r)
    log(
        f"rules: {len(all_rules)} passed raw, {len(folded)} after folding, {len(kept)} verified one at a time per coin"
    )
    # the curve: the kept rules at 65 and 70 percent too
    curve = {}
    for bar in (0.60, 0.65, 0.70):
        rs = [
            r for r in kept if r["win"] >= bar and all(w >= bar for _, w in r["years"])
        ]
        ids = set().union(*[r["ids"] for r in rs]) if rs else set()
        curve[f"{int(100 * bar)}"] = {"rules": len(rs), "trades": len(ids)}
    out_name = a.out or f"rules_{a.base}{'_shuffled' if a.shuffle else ''}.json"
    serial = []
    for r in kept:
        d = dict(r)
        ids = sorted(r["ids"])
        d["ids"] = ids
        # the rows a setup builder needs: base C the candle (coin, tmin, side); base L the window (pair, first, kind, conf, the confirmation's close and the window's start)
        d["rows"] = [
            [int(coin[i]), float(X[i, ci["tmin"]]), int(side[i])]
            + (
                [
                    float(X[i, ci["confAt"]]),
                    int(X[i, ci["pair"]]),
                    int(X[i, ci["first"]]),
                    int(X[i, ci["kind"]]),
                    int(X[i, ci["conf"]]),
                    float(X[i, ci["confAt"]] - X[i, ci["confMin"]]),
                ]
                if a.base == "L"
                else []
            )
            for i in ids
        ]
        serial.append(d)
    with open(os.path.join(HERE, out_name), "w", encoding="utf-8") as f:
        json.dump(
            {
                "base": a.base,
                "shuffled": a.shuffle,
                "rows": int(n),
                "rulesTried": TRIED[0],
                "rulesBeforeFold": len(all_rules),
                "rulesAfterFold": len(folded),
                "rules": len(kept),
                "curve": curve,
                "seconds": int(time.time() - t0),
                "coins": coins,
                "list": serial,
            },
            f,
        )
    with open(
        os.path.join(HERE, out_name.replace(".json", ".log")), "w", encoding="utf-8"
    ) as f:
        f.write("\n".join(log_lines))
    log(
        json.dumps(
            {
                "rulesTried": TRIED[0],
                "rulesBeforeFold": len(all_rules),
                "rules": len(kept),
                "curve": curve,
                "seconds": int(time.time() - t0),
            }
        )
    )


if __name__ == "__main__":
    main()
