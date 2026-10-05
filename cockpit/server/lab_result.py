"""How a position did (docs/cockpit.md D49, D51): played through 1m candles from its entry. Pure, no files: server.py gives it
the candles.

The trade opens on the first minute that trades through the entry price (a wick counts), from the minute that holds the entry's
moment on; it ends on the first minute that touches the stop or the target (both in one minute: the stop, like the rules).
R after fees: 0.05 % of the price on each side (Kraken futures taker), counted in R, as the rules' outcomes are."""

FEE = 0.0005
MIN = 60000


def play(rows, side, entry_time, entry, stop, target, fee=FEE):
    """rows: [t, o, h, l, c, v] 1m candles in time order. Returns {exit, R, at, mins} with exit "target", "stop", "open" (it
    opened and has not ended in the candles given) or "not triggered" (price never reached the entry)."""
    risk = abs(entry - stop)
    if risk <= 0:
        return {"exit": "not triggered", "R": None, "at": None, "mins": None}
    opened = None
    for t, _o, h, lo, _c, *_ in rows:
        if t + MIN <= entry_time:
            continue
        if opened is None:
            if lo <= entry <= h:
                opened = max(t, entry_time)
            else:
                continue
        hit_stop = lo <= stop if side == 1 else h >= stop
        hit_target = h >= target if side == 1 else lo <= target
        if hit_stop or hit_target:
            price = stop if hit_stop else target
            gross = (price - entry) * side / risk
            fees = fee * (entry + price) / risk
            return {
                "exit": "stop" if hit_stop else "target",
                "R": round(gross - fees, 3),
                "at": t,
                "mins": round((t - opened) / MIN),
            }
    if opened is None:
        return {"exit": "not triggered", "R": None, "at": None, "mins": None}
    return {"exit": "open", "R": None, "at": None, "mins": None}
