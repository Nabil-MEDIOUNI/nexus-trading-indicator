"""How a position did (): played through 1m candles from its entry. Pure, no files: server.py gives it
the candles.

The trade opens on the first minute that trades through the entry price (a wick counts), from the minute that holds the entry's
moment on; it ends on the first minute that touches the stop or the target (both in one minute: the stop, like the rules).
R only, so the panel and the replay show the same R.

market: a rules setup. It is in at its entry moment, at the trigger candle's close, wherever the price goes next (the study
enters like that); a position the trader draws waits for its price. Without it a setup whose price left at once "entered"
hours or days later, when the price came back: another trade."""

MIN = 60000


def crossed(prev, h, lo, entry):
    """The minute reached the entry: its range holds it, or it jumped over it from the previous minute's close (BNB 21 Apr:
    632.96 all minute after a close under a sell at 632.848). A minute that only starts beyond it from the entry itself has
    not crossed it."""
    if lo <= entry <= h:
        return True
    return prev is not None and ((prev < entry < lo) or (h < entry < prev))


def blind_from(holes, entry_time):
    """2026-10-31: the first minute from the entry on that has no known candle ([a, b] open times the candle store has no
    candles for), or None when every minute is known."""
    first = None
    entry_minute = entry_time - entry_time % MIN
    for a, b in holes or ():
        if b + MIN <= entry_minute:
            continue  # wholly before the entry's minute: it does not matter
        a = max(int(a), entry_minute)
        first = a if first is None else min(first, a)
    return first


def unknown(frm):
    return {"exit": "unknown", "R": None, "at": None, "mins": None, "from": frm}


EPS = 0.02  # in ticks: float noise, far under any real price step (the same in engine/position-play.js)


def tick_of_rows(rows):
    """A coin's tick read from its 1m candles: the smallest positive step between any two of their prices (open, high,
    low, close). 0 when they show no step."""
    vals = sorted({float(v) for r in rows for v in r[1:5]})
    best = min((b - a for a, b in zip(vals, vals[1:])), default=0)
    return float(f"{best:.6g}") if best > 0 else 0


def no_trade(why):
    return {"exit": "no trade", "why": why, "R": None, "at": None, "mins": None}


def play_strict(
    rows,
    side,
    entry_time,
    entry,
    stop,
    target,
    market,
    holes,
    tick,
    target_r,
    cancel_on_target=False,
    expires_at=None,
    stop_entry=False,
    info=None,
    slip_pct=0.0,
):
    """The strict mode (tests/fixtures/position-play-strict-cases.json), the rules
    the backtest, the forward test and the accounts play by, the twin of engine/position-play.js playStrict. Only minutes from
    the entry moment on are read. A market entry fills at the open of the first of them. A limit fills on the first that trades
    through it (strictly beyond its price, so a limit off the tick grid fills on one real trade through), at its price, or at the minute's open when that open
    is already beyond it. A fill already beyond the stop or the target is "no trade" with its why. The stop counts on a
    touch from the fill minute on and fills at the worse of the stop and the minute's open, at its price on the fill minute
    (that open came before the fill). The target counts on a trade
    through by one tick, from the fill minute when the fill was at its open, else from the next one. A minute touching both
    counts the stop. target_r sets the target from the fill instead of target. R is measured on the typed risk, entry to
    stop, as a person sizes the order before it fills (ADA 2020-09-03, autolab/theses/ROADA/run.md: a limit that gapped to
    near its stop came to -63R on the fill's distance). A market entry has no typed price: its risk is from its fill. The
    order's own rules, each asked for: cancel_on_target (the best price from the order to the minute before the fill already a
    tick through the target: cancelled), expires_at (minutes from it on no longer fill a limit). stop_entry: the order is a stop
    entry, not a limit: it fills on the first minute that touches its price from the other side (a buy stop at or above it, a
    sell stop at or below it), at the worse of its price and the minute's open, as the stop exit does (an entry
    when price trades back through a level). Off by default, nothing else changes. slip_pct: a setup's own slip in percent
    of the price, a side (setups/near7: 0.02, as its lab run plays it). The fill is that much worse, a target_r is
    measured from it, and a stop exit fills that much worse too. The target fills at its price. The typed risk stays entry
    to stop. 0 by default: every
    other setup plays as before. info: a dict the caller gives to learn more
    than the result, never read here: "fill" and "filled_at" once the order filled, and "touched" when a minute reached a
    limit's price without trading through it while it waited."""
    if not tick or tick <= 0:
        raise ValueError("the strict mode needs the coin's tick")
    if target_r is None and target is None:
        raise ValueError("the strict mode needs a target or a target_r")
    none = {"exit": "not triggered", "R": None, "at": None, "mins": None}
    blind = blind_from(holes, entry_time)
    thr = tick * (1 - EPS)
    fill = filled_at = frm = risk = best = None
    for t, o, h, lo, c, *_ in rows:
        if t < entry_time:
            continue
        if blind is not None and t >= blind:
            return unknown(blind)
        if fill is None:
            if not market and expires_at is not None and t >= expires_at:
                return none
            if market:
                fill, frm = o, t
            elif stop_entry:
                if not ((h >= entry) if side == 1 else (lo <= entry)):
                    continue
                gap = o > entry if side == 1 else o < entry
                fill, frm = (o, t) if gap else (entry, t + MIN)
            elif (lo < entry) if side == 1 else (h > entry):
                gap = o < entry if side == 1 else o > entry
                fill, frm = (o, t) if gap else (entry, t + MIN)
            else:
                if info is not None and ((lo <= entry) if side == 1 else (h >= entry)):
                    info["touched"] = True  # at its price and not through it: no fill
                fav = h if side == 1 else lo
                if best is None:
                    best = fav
                else:
                    best = max(best, fav) if side == 1 else min(best, fav)
                continue
            filled_at = t
            if slip_pct:
                fill = fill * (1 + side * slip_pct / 100)
            if info is not None:
                info["fill"], info["filled_at"] = fill, t
            risk = side * (fill - stop)
            if not risk > 0:
                return no_trade("fill beyond the stop")
            sized = (
                risk if market else side * (entry - stop)
            )  # the risk the size was typed on
            if not sized > 0:
                return no_trade("entry beyond the stop")
            if target_r is not None:
                target = fill + side * target_r * risk
            if not side * (target - fill) > 0:
                return no_trade("fill beyond the target")
            if cancel_on_target and best is not None and side * (best - target) >= thr:
                return {
                    "exit": "cancelled",
                    "why": "the target reached before the fill",
                    "R": None,
                    "at": None,
                    "mins": None,
                }
        hit_stop = lo <= stop if side == 1 else h >= stop
        hit_target = t >= frm and (
            h - target >= thr if side == 1 else target - lo >= thr
        )
        if hit_stop or hit_target:
            if hit_stop:
                # a stop is a market order once touched (Kraken: it may fill worse than its price). A later
                # minute that opens past it fills at that open. On the fill minute the open came before the fill.
                past = t != filled_at and (o < stop if side == 1 else o > stop)
                price = o if past else stop
                if slip_pct:
                    price = price * (1 - side * slip_pct / 100)
            else:
                price = target
            return {
                "exit": "stop" if hit_stop else "target",
                "R": round(side * (price - fill) / sized, 3),
                "at": t,
                "mins": round((t - filled_at) / MIN),
            }
    if blind is not None:
        return unknown(blind)
    if fill is None:
        return none
    return {"exit": "open", "R": None, "at": None, "mins": None}


def play(
    rows,
    side,
    entry_time,
    entry,
    stop,
    target,
    market=False,
    holes=(),
    strict=False,
    tick=None,
    target_r=None,
    cancel_on_target=False,
    expires_at=None,
):
    """rows: [t, o, h, l, c, v] 1m candles in time order. holes: [a, b] open times with no known candle (the candle store's
    holes). Returns {exit, R, at, mins} with exit "target", "stop", "open" (it opened and has not ended in the candles given),
    "not triggered" (price never reached the entry, every minute known) or "unknown" (with "from": the first missing minute,
    reached before the trade was decided: nothing can be said from there until those minutes are in). strict with the coin's
    tick plays by play_strict, the strict rules, else by the touch rules below."""
    if strict:
        return play_strict(
            rows,
            side,
            entry_time,
            entry,
            stop,
            target,
            market,
            holes,
            tick,
            target_r,
            cancel_on_target,
            expires_at,
        )
    risk = abs(entry - stop)
    if risk <= 0:
        return {"exit": "not triggered", "R": None, "at": None, "mins": None}
    blind = blind_from(holes, entry_time)
    opened, prev = None, None
    for t, _o, h, lo, c, *_ in rows:
        if t + MIN <= entry_time:
            prev = c
            continue
        if blind is not None and t >= blind:
            return unknown(blind)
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
    if blind is not None:
        return unknown(blind)
    if opened is None:
        return {"exit": "not triggered", "R": None, "at": None, "mins": None}
    return {"exit": "open", "R": None, "at": None, "mins": None}
