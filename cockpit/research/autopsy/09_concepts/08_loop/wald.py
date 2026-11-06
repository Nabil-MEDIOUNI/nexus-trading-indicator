"""Wald's sequential probability ratio test for a family on the new weeks (item s0.10 of the concepts program).

What it does: judges a family's running record of wins and losses between two rates. H0 is the break even rate at the
family's target (p0 = 1 / (1 + T), so 0.40 at 1.5R) and H1 is the family's bar (p1 = 0.60). The log likelihood ratio is
the sum of wins times log(p1 / p0) plus losses times log((1 - p1) / (1 - p0)). It passes when the ratio reaches
A = log((1 - beta) / alpha) and fails when it reaches B = log(beta / (1 - alpha)). Nothing is judged before min_n trades.

How to run:
    python -I wald.py --wins 19 --losses 11                  prints the state at p0 0.4 and p1 0.6
    python -I wald.py --wins 19 --losses 11 --p0 0.4 --p1 0.6 --alpha 0.05 --beta 0.05 --min-n 30
    python -I wald.py --simulate                             prints the expected trades to a decision and the error rates
    python -I wald.py --simulate --runs 10000 --seed 20261026 --rates 0.40,0.50,0.60,0.65

What it writes: nothing. It prints to standard output. The numbers for wald.md come from the simulate command.
"""

import argparse
import math
import sys


def bounds(alpha=0.05, beta=0.05):
    """The two bounds of the test: upper A (pass) and lower B (fail)."""
    upper = math.log((1.0 - beta) / alpha)
    lower = math.log(beta / (1.0 - alpha))
    return upper, lower


def weights(p0, p1):
    """What one win and one loss add to the log likelihood ratio."""
    if not (0.0 < p0 < 1.0 and 0.0 < p1 < 1.0):
        raise ValueError("p0 and p1 must lie strictly between 0 and 1")
    if p1 <= p0:
        raise ValueError("p1 (the bar) must be above p0 (break even)")
    win = math.log(p1 / p0)
    loss = math.log((1.0 - p1) / (1.0 - p0))
    return win, loss


def break_even(target_r):
    """The break even win rate at a target in R: 1 / (1 + T), so 0.40 at 1.5R."""
    return 1.0 / (1.0 + float(target_r))


def sprt(wins, losses, p0, p1, alpha=0.05, beta=0.05, min_n=30):
    """The state of the test after wins and losses.

    Returns a dict: state ("continue", "pass" or "fail"), llr (the log likelihood ratio), upper (A), lower (B) and n.
    The state is "continue" while n is under min_n, whatever the ratio says.
    """
    if wins < 0 or losses < 0:
        raise ValueError("wins and losses cannot be negative")
    win_w, loss_w = weights(p0, p1)
    upper, lower = bounds(alpha, beta)
    llr = wins * win_w + losses * loss_w
    n = wins + losses
    if n < min_n:
        state = "continue"
    elif llr >= upper:
        state = "pass"
    elif llr <= lower:
        state = "fail"
    else:
        state = "continue"
    return {
        "state": state,
        "llr": llr,
        "upper": upper,
        "lower": lower,
        "n": n,
        "wins": wins,
        "losses": losses,
    }


def walk_weeks(weeks, p0, p1, alpha=0.05, beta=0.05, min_n=30):
    """Walk weekly results in order and return the first week the test decided.

    weeks is a list of (wins, losses) pairs, one per week, oldest first. Returns a dict: week (1 based, None when the test
    never decided), state, llr, wins and losses (the running totals at that week), and weeks (how many were read).
    """
    wins = 0
    losses = 0
    last = None
    for i, (w, lost) in enumerate(weeks, start=1):
        wins += int(w)
        losses += int(lost)
        last = sprt(wins, losses, p0, p1, alpha, beta, min_n)
        if last["state"] != "continue":
            return {
                "week": i,
                "state": last["state"],
                "llr": last["llr"],
                "wins": wins,
                "losses": losses,
                "weeks": i,
            }
    if last is None:
        last = sprt(0, 0, p0, p1, alpha, beta, min_n)
    return {
        "week": None,
        "state": "continue",
        "llr": last["llr"],
        "wins": wins,
        "losses": losses,
        "weeks": len(weeks),
    }


def walk_trades(outcomes, p0, p1, alpha=0.05, beta=0.05, min_n=30):
    """Walk single trades (True for a win, False for a loss) and return the first trade the test decided, same shape as
    walk_weeks with trade in place of week."""
    result = walk_weeks(
        [(1, 0) if o else (0, 1) for o in outcomes], p0, p1, alpha, beta, min_n
    )
    result["trade"] = result.pop("week")
    result["trades"] = result.pop("weeks")
    return result


def expected_trades(p_true, p0, p1, alpha=0.05, beta=0.05):
    """Wald's closed form for the expected trades to a decision at a true rate, without the min_n floor."""
    win_w, loss_w = weights(p0, p1)
    upper, lower = bounds(alpha, beta)
    drift = p_true * win_w + (1.0 - p_true) * loss_w
    # The chance the walk ends at the upper bound, from the Wald identity with the loss at the fail bound.
    # Use the operating characteristic: for p_true at p0 it is alpha, at p1 it is 1 - beta.
    if abs(p_true - p0) < 1e-12:
        p_pass = alpha
    elif abs(p_true - p1) < 1e-12:
        p_pass = 1.0 - beta
    else:
        # Solve for h with sum p * exp(h z) = 1 by bisection, then the operating characteristic.
        def g(h):
            return (
                p_true * math.exp(h * win_w)
                + (1.0 - p_true) * math.exp(h * loss_w)
                - 1.0
            )

        lo, hi = -50.0, 50.0
        # g(0) = 0 is the trivial root, look on the other side of zero from the drift.
        if drift > 0:
            lo, hi = -50.0, -1e-9
        else:
            lo, hi = 1e-9, 50.0
        for _ in range(200):
            mid = 0.5 * (lo + hi)
            if g(lo) * g(mid) <= 0:
                hi = mid
            else:
                lo = mid
        h = 0.5 * (lo + hi)
        p_pass = (1.0 - math.exp(h * lower)) / (
            math.exp(h * upper) - math.exp(h * lower)
        )
    if abs(drift) < 1e-12:
        return float("nan"), p_pass
    return (p_pass * upper + (1.0 - p_pass) * lower) / drift, p_pass


def simulate(
    p_true,
    p0,
    p1,
    alpha=0.05,
    beta=0.05,
    min_n=30,
    runs=10000,
    seed=20261026,
    max_n=2000,
):
    """Simulate runs sequences of trades at a true rate and report the trades to a decision and the outcomes.

    Returns a dict: rate, runs, mean_n, median_n, p90_n, max_n (the longest decided), passed, failed, undecided (counts).
    Needs numpy.
    """
    import numpy as np

    rng = np.random.default_rng(seed)
    win_w, loss_w = weights(p0, p1)
    upper, lower = bounds(alpha, beta)
    wins_flag = rng.random((runs, max_n)) < p_true
    cum_wins = np.cumsum(wins_flag, axis=1)
    n = np.arange(1, max_n + 1)[None, :]
    llr = cum_wins * win_w + (n - cum_wins) * loss_w
    ok = n >= min_n
    hit_pass = ok & (llr >= upper)
    hit_fail = ok & (llr <= lower)
    hit = hit_pass | hit_fail
    first = np.where(hit.any(axis=1), hit.argmax(axis=1), -1)
    decided = first >= 0
    first_n = first[decided] + 1
    passed = int(hit_pass[np.arange(runs)[decided], first[decided]].sum())
    failed = int(decided.sum()) - passed
    out = {
        "rate": p_true,
        "runs": runs,
        "passed": passed,
        "failed": failed,
        "undecided": int(runs - decided.sum()),
        "mean_n": float(first_n.mean()) if first_n.size else float("nan"),
        "median_n": float(np.median(first_n)) if first_n.size else float("nan"),
        "p90_n": float(np.percentile(first_n, 90)) if first_n.size else float("nan"),
        "max_n": int(first_n.max()) if first_n.size else 0,
    }
    return out


def _cli(argv=None):
    ap = argparse.ArgumentParser(
        description="Wald's sequential test for a family (concepts program, item s0.10)"
    )
    ap.add_argument("--wins", type=int, default=None)
    ap.add_argument("--losses", type=int, default=None)
    ap.add_argument(
        "--p0",
        type=float,
        default=0.4,
        help="break even rate at the target, 1 / (1 + T)",
    )
    ap.add_argument("--p1", type=float, default=0.6, help="the family's bar")
    ap.add_argument("--alpha", type=float, default=0.05)
    ap.add_argument("--beta", type=float, default=0.05)
    ap.add_argument("--min-n", type=int, default=30)
    ap.add_argument(
        "--simulate",
        action="store_true",
        help="print the expected trades to a decision and the error rates",
    )
    ap.add_argument("--runs", type=int, default=10000)
    ap.add_argument("--seed", type=int, default=20261026)
    ap.add_argument("--rates", type=str, default="0.40,0.50,0.60,0.65")
    args = ap.parse_args(argv)

    if args.simulate:
        print(
            f"p0 {args.p0} p1 {args.p1} alpha {args.alpha} beta {args.beta} min_n {args.min_n} runs {args.runs} seed {args.seed}"
        )
        print(
            "rate   mean   median  p90   longest  pass    fail    undecided  wald_formula"
        )
        for r in [float(x) for x in args.rates.split(",") if x.strip()]:
            s = simulate(
                r,
                args.p0,
                args.p1,
                args.alpha,
                args.beta,
                args.min_n,
                args.runs,
                args.seed,
            )
            formula, _ = expected_trades(r, args.p0, args.p1, args.alpha, args.beta)
            print(
                f"{r:.2f}   {s['mean_n']:6.1f} {s['median_n']:6.1f} {s['p90_n']:6.1f} {s['max_n']:7d}  "
                f"{s['passed'] / s['runs']:.4f}  {s['failed'] / s['runs']:.4f}  {s['undecided']:9d}  {formula:6.1f}"
            )
        return 0

    if args.wins is None or args.losses is None:
        ap.error("give --wins and --losses, or --simulate")
    s = sprt(
        args.wins, args.losses, args.p0, args.p1, args.alpha, args.beta, args.min_n
    )
    print(
        f"{s['state']}  n {s['n']}  wins {s['wins']}  losses {s['losses']}  llr {s['llr']:.3f}  "
        f"pass at {s['upper']:.3f}  fail at {s['lower']:.3f}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(_cli())
