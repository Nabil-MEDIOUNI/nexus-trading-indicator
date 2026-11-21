"""The blind chart's candles (docs/simulator-level1-plan.md step 2).

A round's chart gets nothing after its moment: a candle is sent closed only when it closed at or before the moment, and the
candle the moment is inside is built from the 1 minute candles that closed before it (the project's no lookahead rule, kept
on the server). Prices are scaled so the day's 07:00 open is 100: a scale, never a shift, so every feature that reads a ratio
reads the same. Rows are [open time ms, open, high, low, close, volume]."""

M = 60000
TF_MS = {
    "1m": M,
    "5m": 5 * M,
    "15m": 15 * M,
    "1h": 60 * M,
    "4h": 240 * M,
    "1d": 1440 * M,
    "1w": 7 * 1440 * M,
}


def fetch(coin, tf, frm, to):
    """The stored candles of tf with open time in [frm, to], at once, never a call to Kraken (tests replace it here)."""
    import market_candles  # here: the module reads the candle store, which needs the server's paths

    got = market_candles.candles().get(
        coin, tf, frm, to, with_forming=False, allow_fetch=False
    )
    return (got.get("candles") or []) if isinstance(got, dict) else list(got or [])


def minutes(coin, frm, to):
    """The stored 1 minute candles in [frm, to] (tests replace it here)."""
    import market_candles

    return market_candles.minutes_of(
        coin, frm, to
    )  # a list with .holes: a gap is known, never read as quiet


def clip(candles, ones, tf, moment):
    """(closed, forming): the candles of tf that closed at or before the moment, and the one the moment is inside built from
    the 1 minute candles of it that closed before the moment (None when none has)."""
    span = TF_MS[tf]
    closed = [list(c) for c in candles if c[0] + span <= moment]
    inside = [c for c in candles if c[0] <= moment < c[0] + span]
    if not inside:
        return closed, None
    start = inside[-1][0]
    mins = [m for m in ones if start <= m[0] and m[0] + M <= moment]
    if not mins:
        return closed, None
    forming = [
        start,
        mins[0][1],
        max(m[2] for m in mins),
        min(m[3] for m in mins),
        mins[-1][4],
        float(sum(m[5] for m in mins)),
    ]
    return closed, forming


DAY = 1440 * M


def day_base(ones, at):
    """The price the scale counts from: the close of the last 1 minute candle that ended at or before `at` (the day's 07:00),
    a price known at that moment, never one after it. None when the day before holds none (a fresh review, 2026-11-21: the
    first minute after 07:00 was a price from after the moment when the 07:00 minute was missing)."""
    best = None
    for m in ones:
        if at - DAY <= m[0] and m[0] + M <= at and (best is None or m[0] > best[0]):
            best = m
    return best[4] if best else None


def _week_start(t):
    """The Monday 00:00 UTC a moment's week starts on (TradingView's and Kraken's week). 1970-01-01 was a Thursday."""
    day = t - t % DAY  # the UTC day first
    return day - ((day // DAY + 3) % 7) * DAY


def weekly(days, ones, moment):
    """(closed, forming) weekly candles from daily ones (the store keeps no week): a week is closed only when it ended at or
    before the moment, the forming one holds its closed days and the day the moment is inside, built from the minutes before
    the moment."""

    def merge(rows):
        return [
            rows[0][0],
            rows[0][1],
            max(r[2] for r in rows),
            min(r[3] for r in rows),
            rows[-1][4],
            float(sum(r[5] for r in rows)),
        ]

    weeks = {}
    for d in sorted(days, key=lambda r: r[0]):
        weeks.setdefault(_week_start(d[0]), []).append(d)
    closed = [
        [w] + merge(rows)[1:]
        for w, rows in sorted(weeks.items())
        if w + 7 * DAY <= moment
    ]
    w = _week_start(moment)
    done = [d for d in weeks.get(w, []) if d[0] + DAY <= moment]
    _, today = clip(days, ones, "1d", moment)
    rows = done + ([today] if today else [])
    return closed, ([w] + merge(rows)[1:] if rows else None)


def scale(rows, open_price):
    """Copies of the rows with every price times 100 / open_price: the day's open reads 100, volume stays as it is."""
    k = 100.0 / open_price
    return [[r[0], r[1] * k, r[2] * k, r[3] * k, r[4] * k, r[5]] for r in rows]
