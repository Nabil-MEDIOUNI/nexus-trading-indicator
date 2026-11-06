"""The exchange's silences (docs/research/rules.md, 2026-10-31 13:30 and 22:00 point 3, finding F1 of docs/findings.md): a
stretch of 15 minutes or more inside the covered history in which BTC, the most liquid coin, has no 1m candle, or of 3 minutes
or more in which BTC and ETH both have none (the exchange stopped, not the coins). It is a hole for every coin: what price did
meanwhile is not known, so a trade not decided before it is unknown. The twin of engine/silences.js, both held to
tests/fixtures/silences-cases.json.

silences_of(times, frm, to, min_run=15) -> [[a, b]]: the open times of the first and the last minute without a candle, cut at
the ends of [frm, to), as the candle store's holes are written. The one coin reader: the 15 minute rule alone.
silences_of_both(btc, eth, frm, to) -> [[a, b]]: a BTC stretch of 15 minutes or more whole, and in a shorter one the minutes
where ETH has no candle either, when they run 3 minutes or more. In order, never overlapping.
load(db, frm, to) reads BTC's and ETH's minutes over [frm, to) from the history (a sqlite connection, read only) and gives
silences_of_both. With min_run it reads BTC alone and gives silences_of."""

import bisect

MIN = 60000
MIN_RUN = 15
MIN_BOTH = 3


def silences_of(times, frm, to, min_run=MIN_RUN):
    out = []
    prev = (
        frm - MIN
    )  # the minute before the range: a silence may start at its first minute

    def add(nxt):
        if (nxt - prev) // MIN - 1 >= min_run:
            out.append([prev + MIN, nxt - MIN])

    for t in times:
        if t < frm or t >= to:
            continue
        add(t)
        prev = t
    add(to)
    return out


def silences_of_both(btc, eth, frm, to):
    eth_in = [t for t in eth if frm <= t < to]
    out = []
    for a, b in silences_of(btc, frm, to, MIN_BOTH):
        if (b - a) // MIN + 1 >= MIN_RUN:
            out.append([a, b])
            continue
        inside = eth_in[
            bisect.bisect_left(eth_in, a) : bisect.bisect_left(eth_in, b + MIN)
        ]
        out += silences_of(inside, a, b + MIN, MIN_BOTH)
    return out


def _times(db, pair, frm, to):
    rows = db.execute(
        "SELECT t FROM m1 WHERE pair = ? AND t >= ? AND t < ? ORDER BY t",
        (pair, frm, to),
    )
    return [t for (t,) in rows]


def load(db, frm, to, min_run=None):
    btc = _times(db, "BTC", frm, to)
    if min_run is not None:
        return silences_of(btc, frm, to, min_run)
    return silences_of_both(btc, _times(db, "ETH", frm, to), frm, to)
