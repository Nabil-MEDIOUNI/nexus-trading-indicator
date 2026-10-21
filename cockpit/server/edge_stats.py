"""The record of each setup family (D153): how many trades the backtest and the forward test closed, how many won, the R.

One trade is counted once per family: variants of a family often see the same entry (the same coin, side, order time and
entry price), so they are folded together before counting. The trust rank orders the families by the evidence behind
them: the forward record counts first once it has trades, the backtest gives the rest (the lower bound of the win rate,
so a small sample cannot outrank a large one by luck).
"""

import math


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


def families(findings, setups):
    """The families with their backtest and forward record, ranked most trusted first."""
    by_name = {s.get("name"): s.get("family") for s in setups or [] if s.get("name")}
    out, seen = {}, set()
    for f in findings or []:
        if not _closed(f):
            continue
        fam = family_of(f.get("setup"), by_name)
        # the forward test is the detector's (live), the backtest the program's (autopsy, D145); the older Found rows are left out
        part = {"live": "forward", "autopsy": "backtest"}.get(f.get("source"))
        if not part:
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
        rec[part]["n"] += 1
        rec[part]["won"] += 1 if r > 0 else 0
        rec[part]["R"] += r
    for rec in out.values():
        for part in ("backtest", "forward"):
            p = rec[part]
            p["R"] = round(p["R"], 2)
            p["win"] = round(p["won"] / p["n"], 4) if p["n"] else None
        # the trust: both records' lower bounds, the forward one weighted by its share of the evidence (it is the honest one)
        b, fw = rec["backtest"], rec["forward"]
        lb_b, lb_f = lower_bound(b["won"], b["n"]), lower_bound(fw["won"], fw["n"])
        w = fw["n"] / (fw["n"] + 30) if fw["n"] else 0.0
        rec["trust"] = round((1 - w) * lb_b + w * lb_f, 4)
    ranked = sorted(
        out.values(), key=lambda x: (-x["trust"], -x["backtest"]["n"], x["family"])
    )
    for i, rec in enumerate(ranked):
        rec["rank"] = i + 1
    return ranked
