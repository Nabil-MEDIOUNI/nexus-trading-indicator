"""What price did after a trade ended, by the same questions every time. The trader, 23 Dec 2026: "there's learning from seeing what
the price did after hitting TP/SL ... it tells you more of your decisions you took and how to improve".

It looks at what nobody could know at the entry, so it never says a decision was good or bad. It sorts trades by what the stop, the
target and the entry met afterwards. A rule changes only when many trades say the same, and is then tried on new charts."""

MIN = 60000
AFTER = (
    2 * 1440 * MIN
)  # looked at so long after the end: his trades run hours to two days
NEAR = 0.25  # of the risk: a stop missed by this much or less was too near, an entry missed by it too deep

WORDS = {
    "stop too near": "price passed the stop by a little, then went to the target",
    "right way, too early": "price went far past the stop, and to the target after that",
    "wrong way": "price did not reach the target after the stop",
    "target early": "price went on for another 1R or more before it came back to the entry",
    "target right": "price did not go on for another 1R before it came back to the entry",
    "entry too deep": "price turned just before the order and went to the target without it",
    "never came back": "price went to the target without coming near the order",
    "not needed": "price did not go to the target after the order was taken off",
}


def look(rows, side, entry, stop, target, kind, filled, end):
    """rows: the minutes (t, open, high, low, close) from the order on. kind: how it ended (stop, target, gone, off), filled: the
    minute of its fill or None, end: when it was over. Everything in R of the trade: { name, ... }, or None without a later candle."""
    risk = abs(entry - stop)
    best = lambda r: side * ((r[2] if side == 1 else r[3]) - entry) / risk  # noqa: E731
    worst = lambda r: side * ((r[3] if side == 1 else r[2]) - entry) / risk  # noqa: E731
    goal = side * (target - entry) / risk
    later = [r for r in rows if end <= r[0] < end + AFTER]
    if not later:
        return None
    out = {"hours": round((later[-1][0] + MIN - end) / (60 * MIN))}
    if filled is not None:
        # the minute it ended in may hold both sides in any order, so it is left out of the way there
        held = [r for r in rows if filled < r[0] < end - MIN]
        out["best"] = max([0.0, *map(best, held)])
        out["worst"] = min([0.0, *map(worst, held)])
    else:
        # how near price came to the order while it stood
        stood = [r for r in rows if r[0] < end]
        out["missed"] = max(0.0, min(map(worst, stood), default=0.0))
    if kind == "target":
        ran = goal
        for r in later:
            if worst(r) <= 0:
                out["back"] = r[0]
                break
            ran = max(ran, best(r))
        out.update(further=ran - goal)
        out["name"] = "target early" if ran - goal >= 1 else "target right"
        return out
    hit = next((i for i, r in enumerate(later) if best(r) >= goal), None)
    if kind == "stop":
        past = [worst(r) for r in later[:hit]] + [-1.0]
        out.update(
            beyond=-1 - min(past), reached=None if hit is None else later[hit][0]
        )
        out["name"] = "wrong way" if hit is None else "stop too near" if out["beyond"] <= NEAR else "right way, too early"  # fmt: skip
    elif kind == "gone":
        out["name"] = "entry too deep" if out["missed"] <= NEAR else "never came back"
    else:
        near = "entry too deep" if out["missed"] <= NEAR else "never came back"
        out["name"] = "not needed" if hit is None else near
    return out


def say(x):
    """The look in one line of plain words."""
    if x is None:
        return "After it: no candles."
    said = [f"{x['name']}: {WORDS[x['name']]}"]
    if "further" in x:
        said.append(f"{x['further']:.2f}R further")
    if "beyond" in x:
        said.append(f"{x['beyond']:.2f}R past the stop")
    if "missed" in x:
        said.append(f"the order was missed by {x['missed']:.2f}R")
    if "best" in x:
        said.append(
            f"while open at best {x['best']:+.2f}R, at worst {x['worst']:+.2f}R"
        )
    return f"After it, {x['hours']} hours: " + ". ".join(said) + "."
