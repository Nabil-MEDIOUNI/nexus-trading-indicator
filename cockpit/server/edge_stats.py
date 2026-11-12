"""The record of each setup family (D153): how many trades the backtest and the forward test closed, how many won, the R.

One trade is counted once per family: variants of a family often see the same entry (the same coin, side, order time and
entry price), so they are folded together before counting. The trust rank orders the families by the evidence behind
them: the forward record counts first once it has trades, the backtest gives the rest (the lower bound of the win rate,
so a small sample cannot outrank a large one by luck).
"""

import math

import styles


def family_of(name, by_name):
    """The family of a setup's name: setups.json's own family, else the part before the first comma."""
    name = (
        str(name or "").replace(" (forming)", "").replace(" (near)", "")
    )  # D162: a near row is its family too
    fam = by_name.get(name)
    return fam or name.split(", ")[0]


def lower_bound(won, n, z=1.64):
    """Wilson's lower bound of a win rate (90 percent one sided): small samples are pulled down."""
    if n <= 0:
        return 0.0
    p = won / n
    d = 1 + z * z / n
    c = p + z * z / (2 * n)
    m = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return (c - m) / d


def _closed(f):
    r = f.get("result") or {}
    # a loser shown with the stop that would have held is hindsight (D137): it never counts in a record
    return (
        isinstance(r.get("R"), (int, float))
        and f.get("entry")
        and not f.get("adjusted")
    )


FADE_N = 30  # D179: the last 30 forward trades


def fading(results, backtest_win):
    """D179 (00_rules.md, Improving setups safely 1, and the early warning): the last FADE_N forward results clearly below the
    backtest: more than 10 points under its win rate and a one sided binomial chance under 5 percent of doing that badly at the
    backtest's rate. Only a flag for the review: it stops nothing. None while there are fewer than FADE_N forward trades."""
    last = list(results)[-FADE_N:]
    if len(last) < FADE_N or not backtest_win:
        return None
    won = sum(1 for r in last if r > 0)
    p = float(backtest_win)
    tail = sum(
        math.comb(FADE_N, k) * p**k * (1 - p) ** (FADE_N - k) for k in range(won + 1)
    )
    return {
        "n": FADE_N,
        "won": won,
        "win": round(won / FADE_N, 4),
        "backtest": round(p, 4),
        "chance": round(tail, 4),
        "fading": won / FADE_N < p - 0.10 and tail < 0.05,
    }


def families(findings, setups, backtest=None):
    """The families with their backtest and forward record, ranked most trusted first. D174: `backtest`, the families' four
    year records written when the system was applied (04_setups/family-backtest.json), stands for the Backtest list's rows (the
    page holds only the newest of them), so the rank the gate used is the rank Live picks by."""
    by_name = {s.get("name"): s.get("family") for s in setups or [] if s.get("name")}
    out, seen, fwd = {}, set(), {}
    # the trading style of each family (docs/styles/design.md): its setup's, else its first trade's, else Session
    known = styles.load()
    style_of_fam = {}
    for s in setups or []:
        if s.get("name"):
            style_of_fam.setdefault(
                family_of(s["name"], by_name), styles.style_of(s, known)
            )
    written = {b["family"] for b in backtest or []}
    for b in backtest or []:
        out[b["family"]] = {
            "family": b["family"],
            "backtest": {"n": b["n"], "won": b["won"], "R": b["R"]},
            "forward": {"n": 0, "won": 0, "R": 0.0},
        }
        # the record shown is the system's own trades of the family; the rank reads the record the gate picked by
        if b.get("rank"):
            out[b["family"]]["rankBy"] = b["rank"]
    for f in findings or []:
        if not _closed(f):
            continue
        fam = family_of(f.get("setup"), by_name)
        style_of_fam.setdefault(fam, styles.style_of(f, known))
        # the forward test is the detector's (live), the backtest the program's (autopsy, D145); the older Found rows are left out
        part = {"live": "forward", "autopsy": "backtest"}.get(f.get("source"))
        # the written records stand for the rows of the families they list; another family reads its rows as before
        if not part or (part == "backtest" and fam in written):
            continue
        key = (
            fam,
            part,
            f.get("coin"),
            f.get("side"),
            f.get("orderAt"),
            f.get("entry"),
        )
        if key in seen:
            continue
        seen.add(key)
        rec = out.setdefault(
            fam,
            {
                "family": fam,
                "backtest": {"n": 0, "won": 0, "R": 0.0},
                "forward": {"n": 0, "won": 0, "R": 0.0},
            },
        )
        r = f["result"]["R"]
        if part == "forward":
            fwd.setdefault(fam, []).append((f.get("result", {}).get("at") or 0, r))
        rec[part]["n"] += 1
        rec[part]["won"] += 1 if r > 0 else 0
        rec[part]["R"] += r
    for rec in out.values():
        rec["style"] = style_of_fam.get(rec["family"], known["default"])
        for part in ("backtest", "forward"):
            p = rec[part]
            p["R"] = round(p["R"], 2)
            p["win"] = round(p["won"] / p["n"], 4) if p["n"] else None
        # the trust: both records' lower bounds, the forward one weighted by its share of the evidence (it is the honest one)
        b, fw = rec.get("rankBy") or rec["backtest"], rec["forward"]
        lb_b, lb_f = lower_bound(b["won"], b["n"]), lower_bound(fw["won"], fw["n"])
        w = fw["n"] / (fw["n"] + 30) if fw["n"] else 0.0
        rec["trust"] = round((1 - w) * lb_b + w * lb_f, 4)
        rec["fade"] = fading(
            [r for _, r in sorted(fwd.get(rec["family"], []))],
            rec["backtest"]["win"],
        )
    ranked = sorted(
        out.values(),
        key=lambda x: (
            -x["trust"],
            -(x.get("rankBy") or x["backtest"])["n"],
            x["family"],
        ),
    )
    for rec in ranked:
        rec.pop("rankBy", None)
    for i, rec in enumerate(ranked):
        rec["rank"] = i + 1
    return ranked


def setup_key(f):
    """The setup a trade belongs to: a backtest trade's tag (found|COIN|ORDER|SIDE|TAG, base C's a1 to a5 are C1 to C5), a forward
    trade's key (live|COIN|autopsy|KEY|ORDER|SIDE)."""
    p = str(f.get("id") or "").split("|")
    if p[0] == "live":
        return p[3].lower() if len(p) > 4 and p[2] == "autopsy" else None
    if p[0] == "found" and len(p) >= 5:
        t = p[-1].lower()
        return "c" + t[1:] if t.startswith("a") and t[1:].isdigit() else t
    return None


def setups_ranked(findings, setups, fams=None, own=False):
    """D173 (19.4), the trader: "ranking from 1 to 100 ... we need to know the families, it has to be obvious": every running setup
    with its own backtest and forward record, numbered by the same trust as the families (1 the most trusted), with its family
    and the family's number."""
    by_key = {str(s.get("key") or "").lower(): s for s in setups or [] if s.get("key")}
    fam_rank = {x["family"]: x["rank"] for x in fams or []}
    out = {
        k: {
            "key": s.get("key"),
            "name": s.get("name"),
            "family": s.get("family") or str(s.get("name") or "").split(", ")[0],
            "backtest": {"n": 0, "won": 0, "R": 0.0},
            "forward": {"n": 0, "won": 0, "R": 0.0},
        }
        for k, s in by_key.items()
    }
    if own:  # D174: each setup's own four year record (setups.json), not the newest rows the page holds
        for k, s in by_key.items():
            if s.get("n"):
                b = out[k]["backtest"]
                b["n"] = int(s["n"])
                b["won"] = int(round(s["n"] * (s.get("win") or 0)))
                b["R"] = float(s["n"] * (s.get("avgR") or 0))
    for f in findings or []:
        if not _closed(f):
            continue
        k = setup_key(f)
        part = {"live": "forward", "autopsy": "backtest"}.get(f.get("source"))
        if k not in out or not part or (own and part == "backtest"):
            continue
        r = f["result"]["R"]
        rec = out[k][part]
        rec["n"] += 1
        rec["won"] += 1 if r > 0 else 0
        rec["R"] += r
    for rec in out.values():
        for part in ("backtest", "forward"):
            p = rec[part]
            p["R"] = round(p["R"], 2)
            p["win"] = round(p["won"] / p["n"], 4) if p["n"] else None
        b, fw = rec["backtest"], rec["forward"]
        lb_b, lb_f = lower_bound(b["won"], b["n"]), lower_bound(fw["won"], fw["n"])
        w = fw["n"] / (fw["n"] + 30) if fw["n"] else 0.0
        rec["trust"] = round((1 - w) * lb_b + w * lb_f, 4)
        rec["familyRank"] = fam_rank.get(rec["family"])
    ranked = sorted(
        out.values(), key=lambda x: (-x["trust"], -x["backtest"]["n"], str(x["key"]))
    )
    for i, rec in enumerate(ranked):
        rec["rank"] = i + 1
    return ranked
