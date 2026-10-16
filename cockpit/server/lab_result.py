"""How a position did (docs/cockpit.md D49, D51): played through 1m candles from its entry. Pure, no files: server.py gives it
the candles.

The trade opens on the first minute that trades through the entry price (a wick counts), from the minute that holds the entry's
moment on; it ends on the first minute that touches the stop or the target (both in one minute: the stop, like the rules).
R only, no fees (D52): the trader's rule, so the panel and the replay show the same R.

market: a rules setup. It is in at its entry moment, at the trigger candle's close, wherever the price goes next (the study
enters like that); a position the trader draws waits for its price. Without it a setup whose price left at once "entered"
hours or days later, when the price came back: another trade (D60)."""

MIN = 60000


def crossed(prev, h, lo, entry):
    """D135: the minute reached the entry: its range holds it, or it jumped over it from the previous minute's close (BNB 21 Apr:
    632.96 all minute after a close under a sell at 632.848). A minute that only starts beyond it from the entry itself has
    not crossed it."""
    if lo <= entry <= h:
        return True
    return prev is not None and ((prev < entry < lo) or (h < entry < prev))


def play(rows, side, entry_time, entry, stop, target, market=False):
    """rows: [t, o, h, l, c, v] 1m candles in time order. Returns {exit, R, at, mins} with exit "target", "stop", "open" (it
    opened and has not ended in the candles given) or "not triggered" (price never reached the entry)."""
    risk = abs(entry - stop)
    if risk <= 0:
        return {"exit": "not triggered", "R": None, "at": None, "mins": None}
    opened, prev = None, None
    for t, _o, h, lo, c, *_ in rows:
        if t + MIN <= entry_time:
            prev = c
            continue
        if opened is None:
            if market or crossed(prev, h, lo, entry):
                opened = max(t, entry_time)
            else:
                prev = c
                continue
        hit_stop = lo <= stop if side == 1 else h >= stop
        hit_target = h >= target if side == 1 else lo <= target
        if hit_stop or hit_target:
            price = stop if hit_stop else target
            return {
                "exit": "stop" if hit_stop else "target",
                "R": round((price - entry) * side / risk, 3),
                "at": t,
                "mins": round((t - opened) / MIN),
            }
    if opened is None:
        return {"exit": "not triggered", "R": None, "at": None, "mins": None}
    return {"exit": "open", "R": None, "at": None, "mins": None}
