#!/usr/bin/env python3
"""Build and check the Kraken candle history (cockpit/server/kraken_history.py).

  python cockpit/tools/kraken_history.py import [COINS]   1m candles from Kraken's archive, read remotely, to 30 June 2026
  python cockpit/tools/kraken_history.py fill [COINS]     the gap from the archive's end to now, from Kraken's trades API
  python cockpit/tools/kraken_history.py purge-fill [COINS] remove what the fill wrote, to fill again from the archive's end
  python cockpit/tools/kraken_history.py agg [COINS]      rebuild 5m, 15m, 1h, 4h, 1d, 1w and 1M from 1m
  python cockpit/tools/kraken_history.py check-archive [COINS]  compare the built 5m to 1d with Kraken's own archive files
  python cockpit/tools/kraken_history.py check-live [COINS]     compare with Kraken's OHLC API on its last 720 candles
  python cockpit/tools/kraken_history.py repair [COINS]         check the last 30 days against Kraken's own hourly candles and
                                                                the last 120 against its 4-hour candles, and repair what
                                                                differs from Kraken's trades
  python cockpit/tools/kraken_history.py status [COINS]
COINS: comma separated (default all 15). The database: NEXUS_KRAKEN_DB or %LOCALAPPDATA%\\nexus-cockpit\\kraken-history.sqlite.
Every step can be stopped and run again; it continues from where the data ends.
"""

import csv
import io
import os
import sys
import time
import zipfile

sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "server")
)
import kraken_history as K  # noqa: E402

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


def cmd_import(h, coins):
    r = K.RemoteParts()
    z = zipfile.ZipFile(r)
    members = K.archive_members(z)
    for coin in coins:
        if h.covered_until(coin):
            print(
                f"{coin}: already imported, covered to {fmt(h.covered_until(coin))} UTC"
            )
            continue
        t0 = time.time()
        n, a, b = h.import_archive_member(coin, z, members[coin])
        print(
            f"{coin}: {n} candles, {fmt(a)} to {fmt(b)} UTC, {time.time() - t0:.0f} s, {r.fetched / 1e6:.0f} MB read so far",
            flush=True,
        )


def cmd_fill(h, coins, slice_calls=200):
    """Fill in slices of `slice_calls` calls; after each slice the higher timeframes of what it added are rebuilt, so a fill that
    is stopped (a time limit, a closed window) always leaves complete weekly and monthly candles up to where it got."""
    for coin in coins:
        t0, calls = time.time(), 0
        while True:
            before = h.covered_until(coin)
            n = h.fill_trades(
                coin, log=lambda m: print(m, flush=True), max_calls=slice_calls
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
    bad = 0
    for coin in coins:
        for tf, m in {"1m": 1, **ARCHIVE_TF}.items():
            rows = K.fetch_ohlc(K.PAIRS[coin], m)[
                :-1
            ]  # the last row is the open candle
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
    print("live check:", "PASS" if not bad else f"FAIL ({bad} differences)")
    return bad


def cmd_repair(h, coins):
    """Each coin against Kraken's own candles: the last 720 hourly ones (30 days), then the last 720 4-hour ones (120 days,
    further back than the hourly reach). One that differs is built again from Kraken's trades (History.audit). The keeper does
    the same for the last 72 hours while the server runs."""

    def say(m):
        print(" ", m, flush=True)

    left = 0
    for coin in coins:
        res = h.audit(coin, hours=720, max_repairs=None, log=say)
        time.sleep(1.1)
        res += h.audit(coin, hours=720, interval=240, max_repairs=None, log=say)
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
        )


def main(argv):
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
