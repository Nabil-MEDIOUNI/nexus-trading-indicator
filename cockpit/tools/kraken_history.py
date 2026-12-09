#!/usr/bin/env python3
"""Build and check the Kraken candle history (cockpit/server/kraken_history.py).

  python cockpit/tools/kraken_history.py import [COINS]   1m candles from Kraken's archives, read remotely: the full one to
                                                        30 June 2026, then the quarterly ones (to 30 September 2026)
  python cockpit/tools/kraken_history.py fill [COINS]     the gap from the archives' end to now, from Kraken's trades API (a
                                                        futures market: all of it, from Kraken's futures candles)
  python cockpit/tools/kraken_history.py purge-fill [COINS] remove what the fill wrote, to fill again from the archive's end
  python cockpit/tools/kraken_history.py agg [COINS]      rebuild 5m, 15m, 1h, 4h, 1d, 1w and 1M from 1m
  python cockpit/tools/kraken_history.py check-archive [COINS]  compare the built 5m to 1d with Kraken's own archive files
  python cockpit/tools/kraken_history.py check-live [COINS]     compare with Kraken's OHLC API on its last 720 candles
  python cockpit/tools/kraken_history.py repair [COINS]         check the last 30 days against Kraken's own hourly candles,
                                                                the last 120 against its 4-hour candles and the last 720
                                                                against its daily ones, and repair what differs from
                                                                Kraken's trades
  python cockpit/tools/kraken_history.py status [COINS]
  python cockpit/tools/kraken_history.py backup [FOLDER]        a backup set of the whole desk (server/desk_backup.py): the history,
                                                                the market map, your data and your setups of one moment, every
                                                                file with its SHA-256 in the set's record, made while the server
                                                                runs. Default: a backups folder beside the history, the newest set
                                                                kept. The desk makes one a week by itself, and copies it to the
                                                                folder named in Settings (an outside drive).
  python cockpit/tools/kraken_history.py verify SET             check a set: every file against its size and SHA-256. Moves nothing.
  python cockpit/tools/kraken_history.py restore SET [--yes]    put a backup set (its folder) back, with the desk stopped: every
                                                                file is checked first and nothing moves if one differs. Then the
                                                                history, the market map, your data and your setups. What was
                                                                there is moved aside with the Berlin date and time in its name,
                                                                never deleted, on a "y" when it holds candles or data (--yes
                                                                gives it). A backup file of before (one .sqlite) puts back the
                                                                history alone. Once the desk runs, its keeper fills the rest from
                                                                Kraken and the map goes on.
COINS: comma separated (default every market of engine/markets.js). The database: NEXUS_KRAKEN_DB or %LOCALAPPDATA%\\nexus-cockpit\\kraken-history.sqlite.
Every step can be stopped and run again; it continues from where the data ends.
"""

import csv
import datetime
import io
import json
import os
import pathlib
import sqlite3
import sys
import time
import zipfile
import zoneinfo

sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "server")
)
import kraken_history as K  # noqa: E402
import history_keeper  # noqa: E402

MIN = K.MIN
ARCHIVE_TF = {"5m": 5, "15m": 15, "1h": 60, "4h": 240, "1d": 1440}


def coins_arg(args):
    if args and args[0]:
        out = [c.strip().upper() for c in args[0].split(",") if c.strip()]
        bad = [c for c in out if c not in K.PAIRS]
        if bad:
            sys.exit(f"unknown coins: {bad}")
        return out
    return list(K.PAIRS)


def fmt(ms):
    return time.strftime("%Y-%m-%d %H:%M", time.gmtime(ms / 1000)) if ms else "-"


def is_futures(coin):
    return K.markets.is_futures_pair(K.PAIRS[coin])


def first_trade_ms(coin):
    """The minute of a spot coin's first trade on Kraken (its trades from the beginning), for a coin in no archive."""
    trades, _ = K.fetch_trades(K.PAIRS[coin], 0)
    return int(trades[0][2] * 1000) // MIN * MIN if trades else None


def cmd_import(h, coins):
    """Spot coins: the full archive for a coin with no history yet, then each quarterly archive the coin is not covered past.
    A futures market is in no archive: `fill` reads all of it from Kraken's futures candles."""
    spot = [c for c in coins if not is_futures(c)]
    for coin in coins:
        if is_futures(coin):
            print(
                f"{coin}: a futures market ({K.PAIRS[coin]}), its history comes with fill",
                flush=True,
            )
    new = [c for c in spot if not h.covered_until(c)]
    for coin in spot:
        if coin not in new:
            print(
                f"{coin}: already imported, covered to {fmt(h.covered_until(coin))} UTC"
            )
    if new:
        r = K.RemoteParts()
        z = zipfile.ZipFile(r)
        members = K.archive_members(z)
        for coin in new:
            if coin not in members:
                print(f"{coin}: not in the full archive (listed after it)", flush=True)
                continue
            t0 = time.time()
            n, a, b = h.import_archive_member(coin, z, members[coin])
            # its 5m to 1M, as the quarterly import and the fill build theirs (2026-11-19: a rebuild from zero had no days)
            h.rebuild_agg(coin)
            print(
                f"{coin}: {n} candles, {fmt(a)} to {fmt(b)} UTC, {time.time() - t0:.0f} s, {r.fetched / 1e6:.0f} MB read so far",
                flush=True,
            )
    for name, q0, q1 in K.QUARTERS:
        todo = [c for c in spot if (h.covered_until(c) or 0) < q1]
        if not todo:
            continue
        r = K.RemoteParts(name=name, parts=0)
        z = zipfile.ZipFile(r)
        members = K.archive_members(z)
        for coin in todo:
            cov = h.covered_until(coin)
            if coin not in members:
                print(f"{coin}: not in {name}", flush=True)
                continue
            if cov and cov < q0:
                print(
                    f"{coin}: covered only to {fmt(cov)} UTC, before {name} starts: fill closes it, {name} is left out",
                    flush=True,
                )
                continue
            t0 = time.time()
            n, a, b = h.import_archive_member(
                coin, z, members[coin], start_ms=q0, end_ms=q1
            )
            h.rebuild_agg(coin, frm=q0 if cov else None)
            print(
                f"{coin}: {name}, {n} candles, {fmt(a)} to {fmt(b)} UTC, {time.time() - t0:.0f} s",
                flush=True,
            )
    for coin in spot:
        if not h.covered_until(coin):
            print(f"{coin}: in no archive, fill starts at its first trade", flush=True)


def cmd_fill(h, coins, slice_calls=200):
    """Fill in slices of `slice_calls` calls; after each slice the higher timeframes of what it added are rebuilt, so a fill that
    is stopped (a time limit, a closed window) always leaves complete weekly and monthly candles up to where it got."""
    for coin in coins:
        t0, calls = time.time(), 0
        while True:
            before = h.covered_until(coin)
            start = None
            if before is None and not is_futures(coin):
                start = first_trade_ms(
                    coin
                )  # a coin in no archive starts at its first trade
            n = h.fill_trades(
                coin,
                log=lambda m: print(m, flush=True),
                max_calls=slice_calls,
                start_ms=start,
            )
            calls += n
            h.rebuild_agg(coin, frm=before)  # the buckets the slice touched
            if n < slice_calls or h.covered_until(coin) == before:
                break
        print(
            f"{coin}: covered to {fmt(h.covered_until(coin))} UTC, {calls} calls, {time.time() - t0:.0f} s",
            flush=True,
        )


def cmd_purge_fill(h, coins):
    """Remove everything written after the archive (1m candles, their coverage, the higher timeframes from then on), so the
    gap can be filled again from scratch."""
    for coin in coins:
        with h.lock:
            n = h.db.execute(
                "DELETE FROM m1 WHERE pair=? AND t>=?", (coin, K.ARCHIVE_END_MS)
            ).rowcount
            h.db.execute(
                "DELETE FROM span WHERE pair=? AND source IN ('trades', 'ohlc')",
                (coin,),
            )
            for tf in K.AGG_TFS:
                h.db.execute(
                    "DELETE FROM agg WHERE pair=? AND tf=? AND t>=?",
                    (coin, tf, K.bucket_start(tf, K.ARCHIVE_END_MS)),
                )
        print(
            f"{coin}: removed {n} filled candles, covered to {fmt(h.covered_until(coin))} UTC",
            flush=True,
        )


def cmd_agg(h, coins):
    for coin in coins:
        t0 = time.time()
        h.rebuild_agg(coin)
        print(
            f"{coin}: higher timeframes rebuilt in {time.time() - t0:.0f} s", flush=True
        )


def compare(ours, theirs, label):
    """ours / theirs: {t: (o, h, l, c, v)}. Returns the number of differences, printing the first few."""
    diffs, shown = 0, 0
    for t in sorted(set(ours) | set(theirs)):
        a, b = ours.get(t), theirs.get(t)
        ok = (
            a is not None
            and b is not None
            and all(abs(x - y) <= 1e-9 * max(1.0, abs(y)) for x, y in zip(a[:4], b[:4]))
            and abs(a[4] - b[4]) <= 1e-6 * max(1.0, b[4])
        )
        if not ok:
            diffs += 1
            if shown < 5:
                print(f"  {label} {fmt(t)}: ours {a} kraken {b}")
                shown += 1
    return diffs


def cmd_check_archive(h, coins):
    """Our 5m to 1d, built from Kraken's 1m, against the 5m to 1d files Kraken built itself, over the whole archive."""
    z = zipfile.ZipFile(K.RemoteParts())
    names = {n.split("/")[-1]: n for n in z.namelist()}
    bad = 0
    for coin in coins:
        pair = K.PAIRS[coin]
        if is_futures(coin) or f"{pair}_1.csv" not in names:
            print(
                f"{coin}: not in the full archive, nothing to check against", flush=True
            )
            continue
        for tf, m in ARCHIVE_TF.items():
            theirs = {}
            with z.open(names[f"{pair}_{m}.csv"]) as raw:
                for rec in csv.reader(io.TextIOWrapper(raw, encoding="utf-8")):
                    if rec and rec[0].strip().isdigit():
                        t = int(rec[0]) * 1000
                        if t + m * MIN <= K.ARCHIVE_END_MS:
                            theirs[t] = tuple(float(x) for x in rec[1:6])
            lo, hi = min(theirs), max(theirs)
            ours = {r[0]: tuple(r[1:6]) for r in h.rows(coin, tf, lo, hi)}
            d = compare(ours, theirs, f"{coin} {tf}")
            bad += d
            print(
                f"{coin} {tf}: {len(theirs)} Kraken candles, {len(ours)} built, {d} differences",
                flush=True,
            )
    print("archive check:", "PASS" if not bad else f"FAIL ({bad} differences)")
    return bad


def cmd_check_live(h, coins):
    """Our candles against Kraken's OHLC API (its last 720 closed candles). Kraken's API fills a minute without trades with a
    candle of count 0 at the previous close; those are not candles in the archive or here, so they are left out."""
    bad, unread = 0, []
    for coin in coins:
        for tf, m in {"1m": 1, **ARCHIVE_TF}.items():
            # a futures market: its last 720 candles too (its feed answers from the date asked, not from the end)
            since = int(time.time()) - 720 * m * 60 if is_futures(coin) else 0
            # 2026-11-19: one "connection forcibly closed" ended the check of 73 markets after 24. A read that fails is
            # tried again, one that keeps failing is counted as not read and the check goes on.
            rows, err = None, None
            for wait in (0, 10, 30):
                if wait:
                    time.sleep(wait)
                try:
                    rows = K.fetch_ohlc(K.PAIRS[coin], m, since)[
                        :-1
                    ]  # the last row is the open candle
                    break
                except Exception as e:  # noqa: BLE001 - the network, Kraken's limit: counted below
                    err = e
            if not rows:
                unread.append(f"{coin} {tf}")
                print(
                    f"{coin} {tf}: not read ({str(err or 'no candles')[:100]})",
                    flush=True,
                )
                continue
            theirs = {
                int(r[0]) * 1000: (
                    float(r[1]),
                    float(r[2]),
                    float(r[3]),
                    float(r[4]),
                    float(r[6]),
                )
                for r in rows
                if int(r[7]) > 0
            }
            lo, hi = int(rows[0][0]) * 1000, int(rows[-1][0]) * 1000
            covered = h.covered_until(coin) or 0
            hi = min(
                hi, (covered // (m * MIN)) * (m * MIN) - m * MIN
            )  # only candles whose minutes are all covered
            theirs = {t: v for t, v in theirs.items() if lo <= t <= hi}
            ours = {r[0]: tuple(r[1:6]) for r in h.rows(coin, tf, lo, hi)}
            d = compare(ours, theirs, f"{coin} {tf}")
            bad += d
            print(
                f"{coin} {tf}: {len(theirs)} Kraken candles to {fmt(hi)} UTC, {d} differences",
                flush=True,
            )
            time.sleep(1.1)
    if unread:
        print(f"not read: {', '.join(unread)}")
    print(
        "live check:",
        "PASS"
        if not bad and not unread
        else f"FAIL ({bad} differences, {len(unread)} not read)",
    )
    return bad + len(unread)


def cmd_repair(h, coins):
    """Each coin against Kraken's own candles: the last 720 hourly ones (30 days), then the last 720 4-hour ones (120 days,
    further back than the hourly reach), then the last 720 daily ones (720 days). One that differs is built again from
    Kraken's trades (History.audit). The keeper does the same for the last 72 hours while the server runs."""

    def say(m):
        print(" ", m, flush=True)

    left = 0
    for coin in coins:
        res = h.audit(coin, hours=720, max_repairs=None, log=say)
        time.sleep(1.1)
        res += h.audit(coin, hours=720, interval=240, max_repairs=None, log=say)
        time.sleep(1.1)
        res += h.audit(coin, hours=720, interval=1440, max_repairs=None, log=say)
        fixed = sum(1 for r in res if r["fixed"])
        left += len(res) - fixed
        print(f"{coin}: {len(res)} candles differed, {fixed} repaired", flush=True)
        time.sleep(1.1)
    print(
        "repair:",
        "all equal Kraken's own candles"
        if not left
        else f"{left} candles Kraken's trades do not add up to",
    )
    return 0


def cmd_status(h, coins):
    for coin in coins:
        s = h.status(coin)
        print(
            f"{coin}: {s['candles']} candles, {fmt(s['first'])} to {fmt(s['last'])} UTC, covered {[(fmt(a), fmt(b)) for a, b in s['spans']]}"
            + (
                f", higher candles still to build from {fmt(min(s['pending'].values()))} UTC (any writing command builds them)"
                if s.get("pending")
                else ""
            )
        )


# ---------------------------------------------------------------- restore (PLATFORM-READY.md block M)
BERLIN = zoneinfo.ZoneInfo("Europe/Berlin")
# the writers of a history: the keeper of a running server and the first load. Each holds its lock beside the history.
WRITER_LOCKS = (".keeper.lock", ".first-load.lock")
# what SQLite keeps beside a history: the write ahead log, its index and a rollback journal. They move with the main file.
SIDE_FILES = ("", "-wal", "-shm", "-journal")


class Refused(Exception):
    """A restore that does nothing. Its text is the one line the command says."""


def berlin(ms, fmt="%d %B %Y %H:%M"):
    return datetime.datetime.fromtimestamp(ms / 1000, BERLIN).strftime(fmt)


def _open_ro(path):
    """Read only, and writing nothing beside the file: a read only open of a file in WAL mode leaves an empty -wal and -shm
    beside it. With no -wal there is nothing in one to read, so the file is opened as immutable. With a -wal, SQLite reads
    it (its candles count). as_uri escapes the path, as the backup's check does: a "#" or a "%" in a folder name."""
    path = os.path.abspath(path)
    mode = "?mode=ro" if os.path.exists(path + "-wal") else "?mode=ro&immutable=1"
    return sqlite3.connect(pathlib.Path(path).as_uri() + mode, uri=True)


def check_history_file(path):
    """SQLite's full integrity check of a history file, then its candles. Returns (problem, last ms): problem is None when the
    file is a whole history with candles, else one plain sentence. last: the end of its latest covered range."""
    try:
        c = _open_ro(path)
    except sqlite3.Error as e:
        return f"{path} cannot be opened ({e})", None
    try:
        try:
            got = c.execute("PRAGMA integrity_check").fetchall()
        except (
            sqlite3.DatabaseError
        ) as e:  # a page too broken to walk, or no SQLite file at all
            return f"{path} failed SQLite's check ({e})", None
        if [r[0] for r in got] != ["ok"]:
            return f"{path} failed SQLite's check: {got[0][0]}", None
        if not c.execute("SELECT 1 FROM m1 LIMIT 1").fetchone():
            return f"{path} holds no candles", None
        last = c.execute("SELECT max(t1) FROM span").fetchone()[0]
        if last is None:
            return f"{path} holds candles but no covered range", None
        return None, int(last)
    except sqlite3.Error as e:
        return f"{path} is not a candle history ({e})", None
    finally:
        c.close()


def holds_candles(path):
    """True when the history at path holds candles. A file that cannot be read counts as holding them: it is asked about."""
    try:
        c = _open_ro(path)
        try:
            return bool(c.execute("SELECT 1 FROM m1 LIMIT 1").fetchone())
        finally:
            c.close()
    except sqlite3.Error:
        return True


def aside_name(dest, stamp):
    """The name beside the history its old files move to: kraken-history.before-restore-<Berlin date and time>.sqlite, its
    -wal and -shm keeping SQLite's names so the three still open together."""
    root, ext = os.path.splitext(dest)
    base, n = f"{root}.before-restore-{stamp}", 1
    while any(
        os.path.exists(f"{base}{'' if n == 1 else f'-{n}'}{ext}{s}") for s in SIDE_FILES
    ):
        n += 1
    return f"{base}{'' if n == 1 else f'-{n}'}{ext}"


def move_aside(dest, stamp):
    """Moves the history's files that exist to the name aside, all or none. Returns [(from, to)]. Never writes over a file."""
    target, moved = aside_name(dest, stamp), []
    try:
        for s in SIDE_FILES:
            if os.path.exists(dest + s):
                os.rename(dest + s, target + s)
                moved.append((dest + s, target + s))
    except OSError as e:
        for a, b in reversed(moved):
            os.rename(b, a)
        raise Refused(
            f"the old history could not be moved aside ({e}): stop the desk first (npm run background:off), then run restore again"
        ) from e
    return moved


def restore(src, dest=None, ask=None, log=print, now_ms=None):
    """Puts the backup `src` in the history's place `dest` (NEXUS_KRAKEN_DB or the default). In this order, so a stop at any
    point leaves either the old files where they were, or the old place empty with the old files aside, or the whole new
    file, never half of one:
      1. refuses while a writer holds the history (the keeper of a running desk, the first load)
      2. checks the backup with SQLite's integrity check, and that it holds candles and their covered range
      3. asks before it moves old files that hold candles (ask() answers True for "y"), and does nothing without a yes
      4. copies the backup beside the history as a .part file, and checks the copy again
      5. moves the old files aside (the main file, its -wal, -shm and -journal), then renames the copy into place
    Nothing is ever deleted, only the copy of its own when a step fails. Raises Refused with the one line to say.
    Returns {"path", "aside", "last"}: last is the end of the backup's latest covered range."""
    src = os.path.abspath(src)
    dest = os.path.abspath(dest or K.default_db())
    if not os.path.isfile(src):
        raise Refused(f"no restore: {src} is not a file")
    if os.path.normcase(src) == os.path.normcase(dest):
        raise Refused(f"no restore: {src} is the history itself")
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    locks = []
    try:
        for suffix in WRITER_LOCKS:
            f = history_keeper.take_lock(dest + suffix)
            if f is None:
                raise Refused(
                    "no restore: the desk or the first load is writing the history. Stop the desk first "
                    "(npm run background:off, or close the server's window), then run restore again"
                )
            locks.append(f)
        log(f"restore: checking {src}")
        t0 = time.time()
        problem, last = check_history_file(src)
        if problem:
            raise Refused(f"no restore: {problem}. Nothing was moved")
        log(f"restore: the backup is whole ({time.time() - t0:.0f} s)")
        old = [dest + s for s in SIDE_FILES if os.path.exists(dest + s)]
        if old and holds_candles(dest):
            if not (
                ask
                and ask(
                    f"{dest} holds candles. Move it aside and put the backup in its place?"
                )
            ):
                raise Refused(
                    "no restore: the history holds candles and the answer was not y. Nothing was moved"
                )
        now_ms = now_ms or int(time.time() * 1000)
        stamp = berlin(now_ms, "%Y%m%d-%H%M%S")
        part = f"{dest}.restore-{stamp}.part"
        try:
            log("restore: copying")
            s = _open_ro(src)
            try:
                d = sqlite3.connect(part)
                try:
                    s.backup(d)
                    # a plain file like the backup: the server's History puts it in WAL mode when it opens it
                    d.execute("PRAGMA journal_mode=DELETE")
                finally:
                    d.close()
            finally:
                s.close()
            with open(part, "rb+") as f:
                os.fsync(f.fileno())
            problem, _ = check_history_file(part)
            if problem:
                raise Refused(f"no restore: the copy {problem}. Nothing was moved")
            moved = move_aside(dest, stamp)
            try:
                os.rename(part, dest)
            except OSError as e:  # the old files go back where they were
                for a, b in reversed(moved):
                    os.rename(b, a)
                raise Refused(
                    f"no restore: the copy could not take the history's place ({e}). Nothing was moved"
                ) from e
            for a, b in moved:
                log(f"restore: moved {a} to {b}")
        except BaseException:
            if os.path.exists(part):
                os.remove(
                    part
                )  # only the copy of its own, never a file of the trader's
            raise
    finally:
        for f in locks:
            f.close()
    return {"path": dest, "aside": [b for _, b in moved], "last": last}


def check_map_file(path):
    """SQLite's quick check of a market map, then its built markets. Returns (problem, markets): problem None when whole."""
    try:
        c = _open_ro(path)
    except sqlite3.Error as e:
        return f"{path} cannot be opened ({e})", 0
    try:
        try:
            ok = c.execute("PRAGMA quick_check").fetchone()[0]
            if ok != "ok":
                return f"{path} is damaged ({ok})", 0
            n = c.execute("SELECT COUNT(DISTINCT coin) FROM built").fetchone()[0]
        except sqlite3.DatabaseError as e:
            return f"{path} is not a market map ({e})", 0
        return (None, n) if n else (f"{path} holds no market's map", 0)
    finally:
        c.close()


def restore_map(src, dest=None, log=print, now_ms=None):
    """The market map of a set put in its place, as restore() does the history: refused while a writer runs, checked,
    copied as .part and checked again, the old files moved aside (a map is rebuilt from the history, so no question)."""
    import market_map

    src = os.path.abspath(src)
    dest = os.path.abspath(dest or market_map.default_db())
    locks = []
    moved = []
    try:
        hist = K.default_db()
        for suffix in WRITER_LOCKS:
            f = history_keeper.take_lock(hist + suffix)
            if f is None:
                raise Refused(
                    "no restore: the desk or the first load is running. Stop the desk first (npm run background:off), "
                    "then run restore again"
                )
            locks.append(f)
        problem, _ = check_map_file(src)
        if problem:
            raise Refused(f"no restore of the map: {problem}")
        stamp = berlin(now_ms or int(time.time() * 1000), "%Y%m%d-%H%M%S")
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        part = f"{dest}.restore-{stamp}.part"
        try:
            log("restore: copying the market map")
            s = _open_ro(src)
            try:
                d = sqlite3.connect(part)
                try:
                    s.backup(d)
                    d.execute("PRAGMA journal_mode=DELETE")
                finally:
                    d.close()
            finally:
                s.close()
            problem, _ = check_map_file(part)
            if problem:
                raise Refused(f"no restore of the map: the copy {problem}")
            moved = move_aside(dest, stamp)
            try:
                os.rename(part, dest)
            except OSError as e:
                for a, b in reversed(moved):
                    os.rename(b, a)
                raise Refused(
                    f"no restore of the map: the copy could not take its place ({e})"
                ) from e
            for a, b in moved:
                log(f"restore: moved {a} to {b}")
        except BaseException:
            if os.path.exists(part):
                os.remove(part)
            raise
    finally:
        for f in locks:
            f.close()
    return {"path": dest, "aside": [b for _, b in moved]}


def restore_set(folder, ask=None, log=print, now_ms=None):
    """A backup set (server/desk_backup.py) put back: its record read, its map checked before anything moves, then the
    history (restore) and the map (restore_map)."""
    import desk_backup

    folder = os.path.abspath(folder)
    try:
        with open(os.path.join(folder, desk_backup.RECORD_FILE), encoding="utf-8") as f:
            rec = json.load(f)
    except (OSError, ValueError) as e:
        raise Refused(
            f"no restore: {folder} is not a backup set (no readable {desk_backup.RECORD_FILE}: {e})"
        ) from e
    # every file against its size and SHA-256 in the record, before anything moves: a set copied from a drive that
    # dropped a byte is refused whole, never half put back
    log("checking every file of the set against its record")
    bad = desk_backup.verify(folder)
    if bad:
        more = f" (and {len(bad) - 1} more)" if len(bad) > 1 else ""
        raise Refused(
            f"no restore: the set is not whole: {bad[0]}{more}. Nothing was moved"
        )
    hist = os.path.join(folder, desk_backup.HISTORY_FILE)
    mp = os.path.join(folder, desk_backup.MAP_FILE) if rec.get("map") else None
    if mp:
        problem, _ = check_map_file(mp)
        if problem:
            raise Refused(
                f"no restore: the set's market map: {problem}. Nothing was moved"
            )
    got = restore(hist, ask=ask, log=log, now_ms=now_ms)
    got["map"] = restore_map(mp, log=log, now_ms=now_ms) if mp else None
    got["data"] = restore_data(folder, ask=ask, log=log, now_ms=now_ms)
    got["made"] = rec.get("made")
    return got


def restore_data(folder, ask=None, log=print, now_ms=None):
    """The trader's data and setups of a set put in place. Data already there (anything but what builds itself again) is
    moved aside into before-restore-<time> inside the data folder, after a yes: never deleted, never mixed with the set's.
    Returns {"path", "aside", "files"} or None when the set holds no data (or the trader said no)."""
    import shutil

    import desk_backup

    src = os.path.join(folder, desk_backup.DATA_DIR)
    if not os.path.isdir(src):
        return None
    target = desk_backup.data_dir()
    os.makedirs(target, exist_ok=True)
    present = sorted(n for n in os.listdir(target) if not desk_backup._skip(n))
    stamp = time.strftime(
        "%Y%m%d-%H%M%S", time.localtime((now_ms or time.time() * 1000) / 1000)
    )
    aside = os.path.join(target, f"before-restore-{stamp}")
    if present:
        q = f"{target} holds data ({', '.join(present[:4])}{', ...' if len(present) > 4 else ''}). Move it aside into before-restore-{stamp} there and put the set's data in its place?"
        if not (ask or ask_terminal)(q):
            log("your data was left as it is: the set's data was not put back")
            return None
        os.makedirs(aside, exist_ok=True)
        for n in present:
            shutil.move(os.path.join(target, n), os.path.join(aside, n))
        log(f"the data that was there is in {aside}")
    shutil.copytree(src, target, dirs_exist_ok=True)
    n = sum(len(fs) for _r, _d, fs in os.walk(src))
    s = os.path.join(folder, desk_backup.SETUPS_FILE)
    if os.path.isfile(s):
        cur = desk_backup.setups_file()
        if os.path.isfile(cur) and open(cur, "rb").read() != open(s, "rb").read():
            os.makedirs(aside, exist_ok=True)
            shutil.copy2(cur, os.path.join(aside, desk_backup.SETUPS_FILE))
        os.makedirs(os.path.dirname(cur), exist_ok=True)
        shutil.copy2(s, cur)
    log(f"your data is back: {n} files in {target}")
    return {
        "path": target,
        "aside": aside if os.path.isdir(aside) else None,
        "files": n,
    }


def ask_terminal(question):
    """y or n on the terminal. No terminal, or anything but y, is a no."""
    try:
        return input(f"{question} (y or n) ").strip().lower() == "y"
    except EOFError:
        return False


def cmd_restore(args):
    yes = "--yes" in args
    files = [a for a in args if a != "--yes"]
    if len(files) != 1:
        print(
            "restore: name one backup file, for example: python cockpit/tools/kraken_history.py restore D:\\backup.sqlite"
        )
        return 2
    try:
        got = (restore_set if os.path.isdir(files[0]) else restore)(
            files[0],
            ask=(lambda q: True) if yes else ask_terminal,
            log=lambda m: print(m, flush=True),
        )
    except Refused as e:
        print(e, flush=True)
        return 1
    print(f"restore done: {got['path']}")
    if got.get("data"):
        print(f"your data: {got['data']['files']} files in {got['data']['path']}")
    if got.get("map"):
        print(f"the market map: {got['map']['path']}")
    elif os.path.isdir(files[0]):
        print("The set holds no market map: the desk builds it once it runs.")
    print(
        f"The backup's last minute is {berlin(got['last'] - MIN)} Berlin time. Start the desk: its keeper fills every "
        "market from there to now by itself."
    )
    return 0


def cmd_verify(args):
    import desk_backup

    if len(args) != 1:
        print("verify: name one backup set folder")
        return 2
    bad = desk_backup.verify(args[0])
    for b in bad:
        print(f"not whole: {b}")
    print(
        "the set is whole: every file has its size and SHA-256 of the record"
        if not bad
        else f"{len(bad)} problems"
    )
    return 0 if not bad else 1


def main(argv):
    if argv and argv[0] == "restore":
        return cmd_restore(argv[1:])
    if argv and argv[0] == "verify":
        return cmd_verify(argv[1:])
    if argv and argv[0] == "backup":
        import desk_backup

        try:
            got = desk_backup.make(
                argv[1] if len(argv) > 1 else None,
                say=lambda m: print(f"backup: {m}", flush=True),
            )
        except RuntimeError as e:
            print(e, flush=True)
            return 1
        size = sum(v["bytes"] for v in got["record"]["files"].values())
        print(f"backup done: {got['path']}, {size / 1e9:.1f} GB, every file checked")
        return 0
    if not argv or argv[0] not in (
        "import",
        "fill",
        "agg",
        "check-archive",
        "check-live",
        "status",
        "purge-fill",
        "repair",
    ):
        print(__doc__)
        return 2
    h = K.History()
    print(f"database: {h.path}")
    if argv[0] in ("import", "fill", "agg", "repair", "purge-fill", "check-archive"):
        # a stop between a market's minutes and its higher candles: built first, from the minutes (blocks D and G)
        h.finish_pending(log=lambda m: print(m, flush=True))
    cmd = {
        "import": cmd_import,
        "fill": cmd_fill,
        "purge-fill": cmd_purge_fill,
        "agg": cmd_agg,
        "check-archive": cmd_check_archive,
        "check-live": cmd_check_live,
        "status": cmd_status,
        "repair": cmd_repair,
    }[argv[0]]
    res = cmd(h, coins_arg(argv[1:]))
    return 1 if isinstance(res, int) and res else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
