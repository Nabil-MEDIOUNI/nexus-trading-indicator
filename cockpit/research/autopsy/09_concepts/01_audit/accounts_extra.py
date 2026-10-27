"""The two lines the result card adds to the account record (00_program.md section 3, item s1.5): the longest losing streak
and the deepest drop in R from a high, both read from a list of R in trade order. A streak counts trades with R under 0 in a
row. The drop is the largest distance from the running high of the cumulative R to a later point, the high starting at 0, so a
sequence that only loses drops by its whole sum. Writes nothing. Import it, or run it on a JSON list of R:

    python cockpit/research/autopsy/09_concepts/01_audit/accounts_extra.py "[1.5, -1, -1, 1.5]"

Tested by cockpit/tests/test_concepts_accounts.py.
"""

import json
import sys


def losing_streak(rs):
    """The longest run of trades with R under 0. An empty list or no loss gives 0."""
    best = run = 0
    for r in rs:
        run = run + 1 if r < 0 else 0
        best = max(best, run)
    return best


def deepest_drop(rs):
    """The deepest drop in R from a running high of the cumulative R, the high starting at 0. Never negative."""
    peak = cum = drop = 0.0
    for r in rs:
        cum += float(r)
        peak = max(peak, cum)
        drop = max(drop, peak - cum)
    return drop


def streak_and_drop(rs):
    """Both lines of the card in one call: (longest losing streak, deepest drop in R)."""
    rs = list(rs)
    return losing_streak(rs), deepest_drop(rs)


def card_extras(rs):
    """The card's two keys, named as 01_audit/score.py names them."""
    streak, drop = streak_and_drop(rs)
    return {"longestLosingStreak": streak, "deepestDropR": drop}


if __name__ == "__main__":
    print(json.dumps(card_extras(json.loads(sys.argv[1]) if len(sys.argv) > 1 else [])))
