"""The server's candles: the one candle store, the stored minutes of a coin, the chart's long ranges, how far the
history has come, and the handler's candle answer."""

import os
import threading
import time
import urllib.parse

import candle_store
import kraken_history
import shared
from http_utils import HttpError


# Every closed Kraken candle is kept in cockpit/data/candles.sqlite (see candle_store.py), so a trade's chart never depends on
# Kraken's short window, and a chart only ever asks for the range it needs. Created on first use; tests replace it.
_candles = {"store": None}
_candles_lock = threading.Lock()


def candles():
    with _candles_lock:
        if _candles["store"] is None:
            # Older ranges Kraken's API no longer has come from the local Kraken history (tools/kraken_history.py builds it),
            # when it exists. NEXUS_HISTORY=0 turns it off (the tests do). Kraken only: no Binance candles.
            local = None
            if os.environ.get("NEXUS_HISTORY") != "0" and os.path.exists(
                kraken_history.default_db()
            ):
                local = kraken_history.History()
            _candles["store"] = candle_store.CandleStore(
                os.path.join(shared.JOURNAL_DIR, "candles.sqlite"), local=local
            )
        return _candles["store"]


_status = {"at": 0.0, "answer": None}
BEHIND_MS = (
    15 * 60000
)  # a market whose history ends further back than this is still catching up


def history_status(now_ms=None):
    """How current the Kraken history is, for the footer: the end the slowest market reaches (the whole is no more current
    than that) and the markets still catching up. Read again at most once a minute. Without the history: not available."""
    if not has_history():
        return {"available": False}
    now = time.time()
    if _status["answer"] is not None and now - _status["at"] < 60:
        return _status["answer"]
    local = candles().local
    if local is None:
        return {"available": False}
    now_ms = int(now * 1000) if now_ms is None else now_ms
    ends = {coin: local.covered_until(coin) for coin in kraken_history.PAIRS}
    known = [e for e in ends.values() if e]
    answer = {
        "available": bool(known),
        "until": min(known) if known else None,
        "behind": sorted(c for c, e in ends.items() if not e or now_ms - e > BEHIND_MS),
        "markets": len(ends),
    }
    _status.update(at=now, answer=answer)
    return answer


def has_history():
    """The Kraken history is there to read (asked without opening the candle store: a test server must hold no file)."""
    return os.environ.get("NEXUS_HISTORY") != "0" and os.path.exists(
        kraken_history.default_db()
    )


def _store_candles(coin, tf, frm, to):
    """The candle store's closed candles of a stretch, for reviews_eyes (a take put on its minute)."""
    got = candles().get(coin, tf, frm, to, with_forming=False)
    return got.get("candles", []) if isinstance(got, dict) else got


def minutes_of(coin, frm, to):
    """The stored 1m candles of a coin in [frm, to], at once (never waits on Kraken). read in pieces of 4000 minutes (the
    store answers 5000 at most), so a trade that runs for days is read to its end."""
    out, step = Minutes(), 4000 * 60000
    a = int(frm)
    while a <= to:
        b = min(int(to), a + step - 60000)
        got = candles().get(coin, "1m", a, b, with_forming=False, allow_fetch=False)
        out.extend(got.get("candles") or [])
        out.holes += got.get("holes") or []
        a = b + 60000
    return out


def cut_candles(coin, rows, cut):
    """Candles as they stood at the moment cut (ms): none that opens at or after it, and the one around it built from the
    stored minutes before it only. A chart cut at a trade's order (Mine or not mine) never holds a price from after it."""
    keep = [list(r) for r in rows if r[0] < cut]
    if keep:
        last = keep[-1]
        ms = [m for m in minutes_of(coin, last[0], cut - 60000) if m[0] < cut]
        if ms:
            keep[-1] = [
                last[0],
                ms[0][1],
                max(m[2] for m in ms),
                min(m[3] for m in ms),
                ms[-1][4],
                sum((m[5] if len(m) > 5 else 0) or 0 for m in ms),
            ]
        else:
            keep.pop()  # no minute of it before the cut: it had not begun
    return keep


class Minutes(list):
    """Task 2.10: 1m candles with the minutes the store has no candle for (holes, [a, b] open times), which the strict player
    never reads as a quiet market."""

    def __init__(self, *rows):
        super().__init__(*rows)
        self.holes = []


def tail_minutes(coins, now=None):
    """minutes(coin, frm, to) for backtest_store.settle_live: the stored minutes, and for `coins` the last 10 minutes from Kraken with
    the one still forming."""

    def minutes(coin, frm, to):
        rows = minutes_of(coin, frm, to)
        if coin not in coins:
            return rows
        try:
            tail = (
                candles()
                .get(coin, "1m", max(int(frm), int(to) - 10 * 60000), int(to), now=now)
                .get("candles")
                or []
            )
        except Exception:  # noqa: BLE001 - Kraken out of reach: the stored minutes decide, as before
            return rows
        by = {int(r[0]): r for r in rows}
        by.update({int(r[0]): r for r in tail})
        out = Minutes(by[t] for t in sorted(by))
        # the stored minutes end where the tail begins: what the tail holds is no longer a hole
        first = int(tail[0][0]) if tail else None
        out.holes = [
            [a, b if first is None else min(b, first - 60000)]
            for a, b in getattr(rows, "holes", [])
            if first is None or a < first
        ]
        return out

    return minutes


def history_progress():
    """The least of every coin's minutes (ms), how far the catch up's candles reach; None without the history."""
    local = candles().local
    if local is None:
        return None
    ends = []
    for coin in candle_store.PAIRS:
        try:
            end = local.covered_until(coin)
        except Exception:  # noqa: BLE001 - a coin that cannot be read does not hold the others
            continue
        if end is not None:
            ends.append(end)
    return min(ends) if ends else None


def history_ready(at_ms):
    """True when every coin's stored minutes reach `at_ms` (the 5m close a run reads)."""
    local = candles().local
    if local is None:
        return True
    for coin in candle_store.PAIRS:
        try:
            end = local.covered_until(coin)
        except Exception:  # noqa: BLE001 - a coin that cannot be read does not hold the others
            continue
        if end is not None and end < at_ms:
            return False
    return True


def history_fresh():
    """True when every coin's minutes reach the last few minutes (the keeper caught up after a wake)."""
    local = candles().local
    if local is None:
        return True
    now = int(time.time() * 1000)
    for coin in candle_store.PAIRS:
        try:
            end = local.covered_until(coin)
        except Exception:  # noqa: BLE001 - a coin that cannot be read does not hold the others
            continue
        if end is None or now - end > 6 * 60000:
            return False
    return True


def long_candles(coin, tf, frm, to, now=None, allow_fetch=True):
    """Weekly and monthly candles (Kraken's API has no monthly ones). From the local Kraken history up to where it covers every
    minute; after that, from daily candles of the candle store (Kraken's own, its last 720 days), which add up exactly to weeks
    (Monday 00:00 UTC) and calendar months because days start at 00:00 UTC. The newest candle is the forming one.
    allow_fetch=False: the daily candles from what is stored only, never asking Kraken (fetch=0)."""
    if coin not in candle_store.PAIRS:
        raise HttpError(400, "bad_request", "Unknown coin.")
    local = candles().local
    if local is None or to < frm:
        return {
            "coin": coin,
            "tf": tf,
            "candles": [],
            "forming": None,
            "complete": False,
            "gone": True,
            "missing": False,
        }
    now = int(time.time() * 1000) if now is None else now
    covered = local.covered_until(coin) or 0
    # the candle that holds the end of coverage is not complete from the history: from its start, daily candles take over
    cut = kraken_history.bucket_start(tf, covered) if covered else frm
    rows = [r for r in local.rows(coin, tf, frm, to) if r[0] < cut]
    days = []
    if cut <= to and cut < now:
        try:
            # 2026-11-15: a market with no history yet (just listed or just added) asked for every day of a 1000 week window,
            # over the most one answer may hold, and got no candle at all: the newest days it may hold are asked
            day_end = min(to + 31 * 86400000, now)
            got = candles().get(
                coin,
                "1d",
                max(frm, cut, day_end - (candle_store.MAX_ROWS - 10) * 86400000),
                day_end,
                with_forming=True,
                allow_fetch=allow_fetch,
            )
            days = [list(r) for r in got["candles"]] + (
                [list(got["forming"])] if got.get("forming") else []
            )
        except Exception:  # Kraken unreachable: the history alone
            days = []
    tail = {}
    for d in days:
        if d[0] < cut:
            continue
        b = kraken_history.bucket_start(tf, d[0])
        if b not in tail:
            tail[b] = [b, d[1], d[2], d[3], d[4], d[5] if len(d) > 5 else 0]
        else:
            t = tail[b]
            t[2] = max(t[2], d[2])
            t[3] = min(t[3], d[3])
            t[4] = d[4]
            t[5] += d[5] if len(d) > 5 else 0
    rows += [tail[b] for b in sorted(tail) if frm <= b <= to]
    forming = None
    if rows and kraken_history.bucket_start(tf, now) == rows[-1][0]:
        forming = rows.pop()  # the candle of now is still open
    return {
        "coin": coin,
        "tf": tf,
        "source": "kraken",
        "approx": False,
        "candles": rows,
        "forming": forming,
        "complete": True,
        "gone": False,
        "missing": False,
    }


class MarketRoutes:
    """The handler's market answer: the candles.
    server.AppHandler inherits it."""

    def serve_candles(self, parsed):
        """Candles of one coin and timeframe with open time in [from, to] (ms), plus the forming one when the range reaches now.
        Answer: {candles: [[t, o, h, l, c, v]], forming, complete, gone, missing}."""
        q = urllib.parse.parse_qs(parsed.query)
        one = lambda k: (q.get(k) or [""])[0]  # noqa: E731
        try:
            frm, to = int(one("from")), int(one("to"))
        except ValueError:
            raise HttpError(
                400, "bad_request", "from and to must be milliseconds."
            ) from None
        with_forming = one("forming") != "0"
        allow_fetch = one("fetch") != "0"  # fetch=0: what is stored only, at once
        if one(
            "cut"
        ):  # cut=<ms>: the candles as they stood then, stored only, never one price after it
            try:
                cut = int(one("cut"))
            except ValueError:
                raise HttpError(
                    400, "bad_request", "cut must be milliseconds."
                ) from None
            got = (
                long_candles(
                    one("coin"), one("tf"), frm, min(to, cut), allow_fetch=False
                )
                if one("tf") in ("1w", "1M")
                else candles().get(
                    one("coin"),
                    one("tf"),
                    frm,
                    min(to, cut),
                    with_forming=False,
                    allow_fetch=False,
                )
            )
            got = dict(got) if isinstance(got, dict) else {"candles": got}
            got["candles"] = cut_candles(one("coin"), got.get("candles") or [], cut)
            got["forming"] = None
            self._json(200, got)
            return
        if one("tf") in ("1w", "1M"):
            self._json(
                200,
                long_candles(one("coin"), one("tf"), frm, to, allow_fetch=allow_fetch),
            )
            return
        self._json(
            200,
            candles().get(
                one("coin"),
                one("tf"),
                frm,
                to,
                with_forming=with_forming,
                allow_fetch=allow_fetch,
            ),
        )
