"""The readable days of each market (docs/simulator.md "A readable day").

A day of a market is readable when enough of its 5 minute candles exist: the course's share (80 percent by default) of the
candles its Berlin date can hold, 288 on a common day, 276 on the day Europe moves its clocks forward, 300 on the day it moves
them back. Counting them in the 7 GB history on every deal is too slow, so a small index keeps, for each market and Berlin
date, the count of its 5 minute candles. It is built from the history's 5 minute table, opened read only, and brought up to
date by counting again only the last days (the day still running gets its candles later)."""

import calendar
import functools
import os
import pathlib

import clock
import sqlite3
import threading
import time

import reviews_clock

H = 3600000
RECOUNT_MS = (
    48 * H
)  # an update counts again from the Berlin midnight before this: the running day and the one before


def _off(ms):
    return reviews_clock.berlin_offset_hours(ms)


def date_of(ms):
    """The Berlin date of a moment, as YYYY-MM-DD."""
    return time.strftime("%Y-%m-%d", time.gmtime(ms / 1000 + _off(ms) * 3600))


def midnight(date):
    """The moment a Berlin date starts. The clocks change at 01:00 UTC, never at a Berlin midnight, so the offset two hours
    before the date's UTC midnight is the one at its Berlin midnight."""
    y, m, d = (int(x) for x in date.split("-"))
    u = calendar.timegm((y, m, d, 0, 0, 0)) * 1000
    return u - _off(u - 2 * H) * H


def next_date(date):
    y, m, d = (int(x) for x in date.split("-"))
    return time.strftime(
        "%Y-%m-%d", time.gmtime(calendar.timegm((y, m, d, 12, 0, 0)) + 86400)
    )


@functools.lru_cache(
    maxsize=65536
)  # a date's length never changes: counted once a date
def expected(date):
    """The 5 minute candles a Berlin date can hold: its length in hours, 12 an hour."""
    return (midnight(next_date(date)) - midnight(date)) // H * 12


def _open_history(path):
    return sqlite3.connect(
        pathlib.Path(path).as_uri() + "?mode=ro", uri=True, timeout=120
    )


def _open_index(path):
    db = sqlite3.connect(path, timeout=30)
    cols = [r[1] for r in db.execute("PRAGMA table_info(days)")]
    if (
        cols and "full" not in cols
    ):  # an index of the first shape: counted again in the shape below
        db.execute(
            "DROP TABLE IF EXISTS days"
        )  # two connections may both see the old shape
        db.execute("DROP TABLE IF EXISTS upto")
    # each day keeps what it can hold and its weekday, so the pool is one query (a fresh review, 2026-11-21: checking each
    # date in Python took seconds a deal)
    db.execute(
        "CREATE TABLE IF NOT EXISTS days (coin TEXT NOT NULL, date TEXT NOT NULL, n INTEGER NOT NULL, full INTEGER NOT NULL,"
        " wd INTEGER NOT NULL, PRIMARY KEY (coin, date)) WITHOUT ROWID"
    )
    db.execute(
        "CREATE TABLE IF NOT EXISTS upto (coin TEXT PRIMARY KEY, hour INTEGER NOT NULL)"
    )
    db.execute("CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)")
    return db


def last_full(index_path):
    """When every date was last counted from its start (seconds), kept in the index: the server restarts often."""
    idx = _open_index(index_path)
    try:
        row = idx.execute("SELECT v FROM meta WHERE k='full'").fetchone()
    finally:
        idx.close()
    return float(row[0]) if row else 0.0


def _weekday(date):
    y, m, d = (int(x) for x in date.split("-"))
    return calendar.weekday(y, m, d)


def write_days(index_path, coin, per, since=""):
    """Keep a market's counts {date: candles}, replacing its dates from `since` on (every date when it is empty)."""
    idx = _open_index(index_path)
    try:
        with idx:
            idx.execute("DELETE FROM days WHERE coin=? AND date >= ?", (coin, since))
            idx.executemany(
                "INSERT INTO days VALUES (?,?,?,?,?)",
                [(coin, d, n, expected(d), _weekday(d)) for d, n in per.items()],
            )
    finally:
        idx.close()


def build(history_path, index_path, coins, full=False):
    """Count each market's 5 minute candles per Berlin date into the index. A market counted before is counted again only
    from the Berlin midnight before its last counted hour less two days, or from its start when `full` (old gaps the keeper
    filled since). Returns the hours counted per market."""
    hist = _open_history(history_path)
    counted = {}
    try:
        for coin in coins:
            idx = _open_index(index_path)
            try:
                row = (
                    None
                    if full
                    else idx.execute(
                        "SELECT hour FROM upto WHERE coin=?", (coin,)
                    ).fetchone()
                )
            finally:
                idx.close()
            start = (
                midnight(date_of(row[0] * H - RECOUNT_MS)) if row and row[0] > 0 else 0
            )  # hour 0: nothing counted yet
            hours = hist.execute(
                "SELECT t / ?, count(*) FROM agg WHERE pair=? AND tf='5m' AND t >= ? GROUP BY 1",
                (H, coin, start),
            ).fetchall()
            counted[coin] = len(hours)
            per = {}
            for hour, n in hours:
                d = date_of(hour * H)
                per[d] = per.get(d, 0) + n
            if per:
                write_days(index_path, coin, per, date_of(start) if start else "")
            idx = _open_index(index_path)
            try:
                with idx:
                    last = max((h for h, _ in hours), default=row[0] if row else 0)
                    idx.execute(
                        "INSERT INTO upto VALUES (?,?) ON CONFLICT(coin) DO UPDATE SET hour=excluded.hour",
                        (coin, last),
                    )
            finally:
                idx.close()
    finally:
        hist.close()
    return counted


def ready(index_path, coins):
    """True when every one of these markets has been counted at least once (a deal before that would draw from a part)."""
    if not os.path.isfile(index_path):
        return False
    idx = _open_index(index_path)
    try:
        got = {r[0] for r in idx.execute("SELECT coin FROM upto")}
    finally:
        idx.close()
    return set(coins) <= got


def progress(index_path, coins):
    """How many of these markets have been counted at least once: the first count writes a market's row of `upto` when
    it ends that market, so this is how far the first count is (the Simulator says it while it waits)."""
    if not os.path.isfile(index_path):
        return 0
    idx = _open_index(index_path)
    try:
        got = {r[0] for r in idx.execute("SELECT coin FROM upto")}
    finally:
        idx.close()
    return len(set(coins) & got)


def count(index_path, coin, date):
    """(candles counted, candles the date can hold) of a market's Berlin date."""
    idx = _open_index(index_path)
    try:
        row = idx.execute(
            "SELECT n FROM days WHERE coin=? AND date=?", (coin, date)
        ).fetchone()
    finally:
        idx.close()
    return (row[0] if row else 0, expected(date))


def readable(index_path, coin, date, pct):
    n, full = count(index_path, coin, date)
    return n > 0 and n * 100 >= full * pct


def pool(index_path, coins, pct, before, weekends, seen=()):
    """The dates each market can deal: readable at pct, before the date `before` (the sealed months start there), a weekday
    unless weekends are dealt, not seen. Sorted, the oldest first. One query a market, the checks in SQL."""
    seen = set(seen)
    idx = _open_index(index_path)
    try:
        out = {}
        for coin in coins:
            rows = idx.execute(
                "SELECT date FROM days WHERE coin=? AND date < ? AND n > 0 AND n * 100 >= full * ? AND (? OR wd < 5)"
                " ORDER BY date",
                (coin, before, pct, 1 if weekends else 0),
            ).fetchall()
            out[coin] = [r[0] for r in rows if r[0] not in seen]
        return out
    finally:
        idx.close()


class Counter(threading.Thread):
    """The server's background job: counts the readable days at once (about a minute for every market the first time), then
    again every cycle (a fraction of a second: the last days only). Started by the server that keeps the history."""

    def __init__(self, history_path, index_path, coins, cycle=1800, log=None):
        super().__init__(daemon=True, name="readable-days")
        self.history_path, self.index_path, self.coins = (
            history_path,
            index_path,
            list(coins),
        )
        self.cycle, self.log = cycle, log or (lambda m: None)
        self._halt = threading.Event()

    def stop(self):
        self._halt.set()

    def run(self):
        first = True
        while not self._halt.is_set():
            started = time.monotonic()
            try:
                # once a day every date is counted again: an old gap the keeper filled since becomes readable. The time is kept
                # in the index, so a server that restarts often still recounts (a fresh review, 2026-11-21)
                full = (
                    os.path.isfile(self.index_path)
                    and clock.now_s() - last_full(self.index_path) > 86400
                )
                build(self.history_path, self.index_path, self.coins, full=full)
                if full or not last_full(self.index_path):
                    idx = _open_index(self.index_path)
                    try:
                        with idx:
                            idx.execute(
                                "INSERT OR REPLACE INTO meta VALUES ('full', ?)",
                                (str(clock.now_s()),),
                            )
                    finally:
                        idx.close()
                if first:
                    self.log(
                        f"readable days counted for {len(self.coins)} markets in {time.monotonic() - started:.0f} s"
                    )
                    first = False
            except Exception as e:  # noqa: BLE001 - a failed count is tried again next cycle, never the end of the job
                self.log(
                    f"counting the readable days failed: {str(e)[:160]}, trying again in {self.cycle // 60} minutes"
                )
            self._halt.wait(self.cycle)
