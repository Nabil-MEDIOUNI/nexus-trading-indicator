"""The mirror (docs/simulator-level2-plan.md step 2): it predicts the trader's read at a stop before he gives it.

It knows no trading rule. At a stop it reads the chart's facts (the level 1 tools on each timeframe, as words of a fixed
set, never a price or a date) and votes with his own earlier reads whose facts were closest, each fact weighted by how much
it has told about his side. Everything it knows comes from his reads, and only from reads given before the stop it
predicts. Judgmental bootstrapping (Goldberg 1970, "Man vs. Model of Man"): a model of a judge's own use of the cues, which
answers the same case the same way every time."""

import json
import math
import os
import subprocess

import simulator_rounds as S

TOOL = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "tools",
    "entry-state.js",
)
K = 15  # the closest earlier reads that vote
FIRST = (
    10  # below this many earlier reads, the mirror gives the shares of his sides so far
)
TIMEOUT = 10  # seconds: the tool takes about 0.2 s on the real history (2026-11-21), and the game waits while it runs


class FactsFailed(Exception):
    """The facts tool did not answer (no node, a timeout, a locked history, a crash): unlike a gap, it may answer later."""


def facts_at(coin, at, price=None):
    """Every tool on every timeframe at the moment, from the history (read only) through tools/entry-state.js: each frame
    keeps only candles closed by the moment, the forming one read from the minutes before it. `price` is where above and
    below are read from (the price at the moment). {} when the history holds no frame there (a gap). Raises FactsFailed
    when the tool does not answer. Tests replace it here."""
    args = ["node", "--no-warnings", TOOL, str(coin), str(int(at))]
    if price is not None:
        args.append(repr(float(price)))
    try:
        r = subprocess.run(
            args,
            capture_output=True,
            text=True,
            timeout=TIMEOUT,
            stdin=subprocess.DEVNULL,
        )
    except (OSError, subprocess.SubprocessError) as e:
        raise FactsFailed(str(e)) from e
    if r.returncode != 0:
        raise FactsFailed((r.stderr or "").strip()[:200] or f"exit {r.returncode}")
    try:
        got = json.loads(r.stdout or "{}")
    except ValueError as e:
        raise FactsFailed("not JSON") from e
    if not isinstance(got, dict):
        raise FactsFailed("not an object")
    return got


def words(state, tfs):
    """The facts as {slot: word}: on each timeframe the swing's side, the internal state, the last break, the EMA channel,
    where the gaps are, the last swept side and the volume. A timeframe the state lacks gives no slot."""
    out = {}
    for tf in tfs:
        f = (state or {}).get(tf)
        if not isinstance(f, dict):
            continue
        sw, it, em = f.get("swing") or {}, f.get("internal") or {}, f.get("ema") or {}
        out[f"{tf} swing"] = str(sw.get("bias"))
        out[f"{tf} internal"] = str(it.get("state"))
        b = it.get("lastBreak")
        out[f"{tf} break"] = (
            f"{b.get('kind')} {b.get('dir')}" if isinstance(b, dict) else "none"
        )
        out[f"{tf} ema"] = str(em.get("state"))
        gap = f.get("fvg") or {}
        if gap.get("inside"):
            out[f"{tf} gap"] = "inside " + str(gap["inside"].get("dir"))
        else:
            out[f"{tf} gap"] = {
                (True, True): "above and below",
                (True, False): "above",
                (False, True): "below",
            }.get((bool(gap.get("above")), bool(gap.get("below"))), "none")
        swept = [
            x
            for x in (f.get("liquidity") or {}).get("swept") or []
            if isinstance(x, dict)
        ]
        last = max(swept, key=lambda x: x.get("sweptAt") or 0) if swept else None
        out[f"{tf} swept"] = str(last.get("side")) if last else "none"
        vol = f.get("volume") or {}
        v = vol.get("lastVsAverage")
        out[f"{tf} volume"] = (
            "none" if v is None else "above average" if v >= 1 else "below average"
        )
        legs = vol.get("legs")
        ratio = legs.get("ratio") if isinstance(legs, dict) else None
        out[f"{tf} legs"] = (
            "none"
            if ratio is None
            else f"{legs.get('last')} leg {'heavier' if ratio >= 1 else 'lighter'}"
        )  # a leg with no ratio is not a light one (a fresh review, N5)
    return out


def weights(rows):
    """How much each slot has told about his side in his own earlier reads: the mutual information between the slot's word
    and his side, in bits, over the reads that have the slot, less the Miller and Madow bias (words - 1)(sides - 1) /
    (2 n ln 2). A slot he does not follow weighs near nothing, so it cannot outvote the one he does (feature weighting for
    nearest neighbours, Wettschereck, Aha and Mohri 1997). Uncorrected, 55 slots of noise were weighed at 0.05 to 0.3 bits
    each over his first 60 reads (a fresh review, 2026-11-21): corrected, the mirror was as good or better on every player
    tried (two facts 0.897 to 0.924, one fact with noise 0.837 to 0.860, a random player 0.456 to 0.451)."""
    by = {}
    for x in rows:
        for k, v in (x[0] or {}).items():
            by.setdefault(k, []).append((v, x[1]))
    out = {}
    for k, pairs in by.items():
        n, cw, cs, cj = len(pairs), {}, {}, {}
        for v, s in pairs:
            cw[v] = cw.get(v, 0) + 1
            cs[s] = cs.get(s, 0) + 1
            cj[(v, s)] = cj.get((v, s), 0) + 1
        mi = sum(c / n * math.log2(c * n / (cw[v] * cs[s])) for (v, s), c in cj.items())
        out[k] = max(0.0, mi - (len(cw) - 1) * (len(cs) - 1) / (2 * n * math.log(2)))
    return out


def distance(a, b, w=None):
    """How far two stops' facts are: the weight of every slot that differs (a slot one side lacks differs), summed in the
    slots' order so a tie is the same tie in every process. Without weights, every slot counts one."""
    return sum(
        (1.0 if w is None else w.get(k, 0.0))
        for k in sorted(set(a) | set(b))
        if a.get(k) != b.get(k)
    )


def predict(rows, facts):
    """The mirror's read at a stop. rows: his earlier reads [[facts, side, round, at], ...] in the order he gave them.
    Returns {"p": {side: share}, "side", "basis": neighbours|shares|no facts, "near": [[round, at], ...], "reads": how
    many earlier reads it had}. One count of each side is added, so a new game is never sure. A tie goes to up, then down,
    then neither. Among reads at the same distance the newer ones vote, so a change in how he reads shows soon."""
    rows = [x for x in rows if isinstance(x, list) and len(x) >= 2 and x[1] in S.SIDES]
    near = []
    if not facts:
        basis, used = "no facts", rows
    elif len(rows) < FIRST:
        basis, used = "shares", rows
    else:
        w = weights(rows)
        order = sorted(
            range(len(rows)), key=lambda i: (distance(rows[i][0] or {}, facts, w), -i)
        )
        used = [rows[i] for i in order[:K]]
        basis = "neighbours"
        near = [[rows[i][2], rows[i][3]] for i in order[:3] if len(rows[i]) >= 4]
    counts = {s: 1 for s in S.SIDES}
    for x in used:
        counts[x[1]] += 1
    total = sum(counts.values())
    p = {s: round(counts[s] / total, 4) for s in S.SIDES}
    side = max(S.SIDES, key=lambda s: (counts[s], -S.SIDES.index(s)))
    return {"p": p, "side": side, "basis": basis, "near": near, "reads": len(rows)}
