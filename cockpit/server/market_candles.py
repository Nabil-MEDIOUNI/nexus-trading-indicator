"""The server's candles: the one candle store, the stored minutes of a coin, the chart's long ranges, how far the
history has come, and the handler's candle answer."""

import datetime
import os
import threading
import time
import urllib.parse

import candle_store
import clock
import kraken_history
import shared
from http_utils import HttpError


# Every closed Kraken candle is kept in cockpit/data/candles.sqlite (see candle_store.py), so a trade's chart never depends on
# Kraken's short window, and a chart only ever asks for the range it needs. Created on first use; tests replace it.
_candles = {"store": None, "looked": -1e18}
_candles_lock = threading.Lock()
LOOK_AGAIN_S = 10.0  # a store with no history looks for it again at most this often


def _open_history():
    """The local Kraken history (tools/kraken_history.py and the first load build it), when it exists. NEXUS_HISTORY=0
    turns it off (the tests do). Kraken only: no Binance candles."""
    if os.environ.get("NEXUS_HISTORY") != "0" and os.path.exists(
        kraken_history.default_db()
    ):
        return kraken_history.History()
    return None


def candles():
    with _candles_lock:
        store = _candles["store"]
        if store is None:
            # Older ranges Kraken's API no longer has come from the local Kraken history, when it exists.
            store = _candles["store"] = candle_store.CandleStore(
                os.path.join(shared.JOURNAL_DIR, "candles.sqlite"),
                local=_open_history(),
            )
            _candles["looked"] = time.monotonic()
        elif (
            store.local is None
            and time.monotonic() - _candles["looked"] >= LOOK_AGAIN_S
        ):
            # 2026-12-08 (PLATFORM-READY.md block D): the first load makes the history while the server runs. It was
            # looked for once, at the first request: a running server now sees it when it appears, with no restart
            _candles["looked"] = time.monotonic()
            store.local = _open_history()
        return store


_status = {"at": 0.0, "answer": None, "key": None}
_status_reading = threading.Lock()
STATUS_OLD = 600  # seconds: an answer older than this is read again before it is given
BEHIND_MS = (
    15 * 60000
)  # a market whose history ends further back than this is still catching up


def _status_key():
    """What the answer depends on besides the minute: the history file, its write ahead log, the first load's state and
    whether it runs."""
    import first_load_state

    out = []
    for p in (
        kraken_history.default_db(),
        kraken_history.default_db() + "-wal",
        first_load_state.state_path(),
    ):
        try:
            st = os.stat(p)
            out.append((st.st_mtime_ns, st.st_size))
        except OSError:
            out.append(None)
    if (
        out[-1] is not None
    ):  # a job's state file: whether it still runs is a question to its lock
        out.append(first_load_state.running())
    return tuple(out)


def history_status(now_ms=None):
    """Where the history stands, for the footer, the status panel and the banner (history_state.py, block E): its state
    and one plain sentence, the end the slowest market reaches (the whole is no more current than that) and the markets
    still catching up. Kept a minute unless the history file or the first load's state changed. "available": it holds
    candles (an empty file is not a history). While the history only grows, the kept answer is given at once and the new
    one is read beside it (26 Dec 2026: the page stood grey for two seconds, once a minute). A history that comes or
    goes, or a load that begins or ends, is waited for."""
    key = _status_key()
    now = time.time()
    if (
        _status["answer"] is not None
        and now - _status["at"] < 60
        and _status["key"] == key
    ):
        return _status["answer"]
    old = _status["key"]
    if (
        now_ms is None
        and _status["answer"] is not None
        and now - _status["at"] < STATUS_OLD
        and [k is None for k in old[:2]] == [k is None for k in key[:2]]
        and old[2:] == key[2:]
    ):
        if _status_reading.acquire(blocking=False):
            threading.Thread(target=_read_beside, args=(key,), daemon=True).start()
        return _status["answer"]
    return _read_status(key, now_ms)


def _read_beside(key):
    try:
        _read_status(key)
    except Exception as e:  # the next request asks again
        print(f"the history's state could not be read: {e}")
    finally:
        _status_reading.release()


def _read_status(key, now_ms=None):
    import history_state

    now = time.time()
    now_ms = clock.now_ms() if now_ms is None else now_ms
    here = has_history()
    local = candles().local if here else None
    facts = history_state.read_facts(
        local, off=not here and os.environ.get("NEXUS_HISTORY") == "0"
    )
    answer = history_state.answer(facts, now_ms)
    _status.update(at=now, answer=answer, key=key)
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


def closes_at(tf, t):
    """When the candle of a timeframe that opens at t closes. A month is its calendar month."""
    if tf != "1M":
        return t + candle_store.TF_MS.get(tf, 7 * 86400000)  # the store has no week
    d = datetime.datetime.fromtimestamp(t / 1000, datetime.UTC)
    y, m = (d.year + 1, 1) if d.month == 12 else (d.year, d.month + 1)
    return int(datetime.datetime(y, m, 1, tzinfo=datetime.UTC).timestamp() * 1000)


def cut_candles(coin, tf, rows, cut):
    """Candles as they stood at the moment cut (ms): none that opens at or after it, and the one around it built from the
    stored minutes before it only. A chart cut at a trade's order (Mine or not mine) never holds a price from after it.
    A last candle that closed by the cut stays as it is (23 Dec 2026: an older window, asked as the chart scrolls left, had
    every minute from there to the cut in its last candle)."""
    keep = [list(r) for r in rows if r[0] < cut]
    if keep and closes_at(tf, keep[-1][0]) > cut:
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


def coin_ready(coin, at_ms):
    """True when the coin's stored minutes reach `at_ms` (block J: a setting up or an entry rings only then)."""
    local = candles().local
    if local is None:
        return True
    try:
        end = local.covered_until(coin)
    except Exception:  # noqa: BLE001 - a coin that cannot be read is not ready
        return False
    return end is not None and end >= at_ms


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
            if cut <= frm:
                # a window that opens after the cut: nothing of it had happened then (a chart opened at a cut asks the
                # present first, and the 400 of a range ending before it began showed "Did not load")
                self._json(200, {"candles": [], "forming": None})
                return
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
            got["candles"] = cut_candles(
                one("coin"), one("tf"), got.get("candles") or [], cut
            )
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
