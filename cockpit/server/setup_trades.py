"""The backtest and forward trades by setup: the setups that run, the trades that count (archived, before the
setup's first live moment, retired), each setup's record, the trades like this one, and a trade checked again on the
1m candles."""

import json
import os
import re
import time

import reviews_store
import backtest_store
import reviews_files
import shared
import market_candles
import settings_store
import reviews_api
from http_utils import HttpError


def setup_family(setup):
    """The family of a setup's name: the words before the first comma, without "(forming)" (as the pages group them)."""
    s = str(setup or "")
    for tail in (" (forming)", " (near)"):
        s = s[: -len(tail)] if s.endswith(tail) else s
    return s.split(", ")[0]


_active = {"key": None, "keys": frozenset()}


def running_setups():
    """The setups the detector runs (setups.json), an empty list when there are none yet or no file."""
    data = shared.read_json_file(shared.SETUPS_FILE, {}) or {}
    got = data.get("setups") if isinstance(data, dict) else data
    return got if isinstance(got, list) else []


NO_SETUPS = "No setup runs yet. A setup runs once the trader adds it."  # one sentence for every page and API


def setups_count():
    try:
        with open(shared.SETUPS_FILE, encoding="utf-8") as f:
            return len(json.load(f).get("setups") or [])
    except (OSError, ValueError):
        return 0


def setup_files():
    """Every setups file the detector runs: setups.json, then each graduated system's own (data/systems/<id>/setups.json,
    system_rules.py), the list read again at most every 5 seconds (archived() asks for every trade of a page)."""
    import glob

    now = time.time()
    if _files["at"] is None or now - _files["at"] > 5:
        _files["list"] = sorted(
            glob.glob(os.path.join(shared.JOURNAL_DIR, "systems", "*", "setups.json"))
        )
        _files["at"] = now
    return [shared.SETUPS_FILE] + _files["list"]


_files = {"at": None, "list": []}


def active_setup_keys():
    """The keys of the setups the detector runs now (setups.json and every system's), read again when a file changes."""
    stamp = []
    for path in setup_files():
        try:
            st = os.stat(path)
            stamp.append((path, st.st_mtime_ns, st.st_size))
        except OSError:
            continue
    if not stamp:
        _active["key"] = None  # no file: no setup is known to have left
        return frozenset()
    key = tuple(stamp)
    if _active["key"] != key:
        keys = set()
        for path, _, _ in stamp:
            data = shared.read_json_file(path, {}) or {}
            keys |= {str(s.get("key") or "").lower() for s in data.get("setups") or []}
        _active["keys"] = frozenset(keys)
        _active["key"] = key
    return _active["keys"]


def backtest_trade_key(f):
    """The setup key a detector row was raised by (live|COIN|KEY|...), or None for a row that is not the detector's."""
    parts = str(f.get("id") or "").split("|")
    return parts[2].lower() if len(parts) > 3 and parts[0] == "live" else None


def archived(f):
    """The trader: "once we correct a setup, the forward and backtesting have to be fresh": a forward trade of a setup
    the detector no longer runs (it left, or a new version replaced it) is archived: out of Forward, Live and Statistics, kept
    in the file, its review kept in Reviews."""
    if f.get("source") != "live":
        return False
    k = backtest_trade_key(f)
    keys = active_setup_keys()
    # a setups file that holds no setup (the archive of the setups built on broken levels) means every setup left; a
    # missing file means nothing is known, and nothing is archived
    if bool(k) and (bool(keys) or _active["key"] is not None) and k not in keys:
        return True
    # a trade ordered before its setup ran live was never a live trade (a setup used during the day filled in the day's
    # earlier trades: ATOM L201 on 2026-10-21): history, out of the forward test
    return (
        bool(k)
        and bool(f.get("entry"))
        and (f.get("orderAt") or 0) < _since_cached().get(k, 0)
    )


def visible_backtest_trades():
    """The backtest trades the pages read: the archived forward trades left out."""
    return [
        f
        for f in reviews_api.reviews_call(backtest_store.backtest_trades)
        if not archived(f)
    ]


def trades_for_records():
    """The backtest trades the records read (Statistics, the families, the setups' ranks): the visible ones. Every trade
    counts."""
    return visible_backtest_trades()


# the trader: "it was forming since 11 a.m. Then boom, it was added to a trade ... it entered long time ago": a setup that
# joined the detector during the day (ATOM L201, used at 15:01 on 2026-10-21) brought that day's trades from before it ran, its
# 11:40 order shown at 15:06 as a forward trade already near its stop. The forward test holds what the system took live: each
# setup's first moment live is kept (data/reviews/setup-since.json, stamped the first time the server sees its key) and a trade
# ordered before it never enters.
def _since_path():
    return os.path.join(
        shared.REVIEWS_DIR, "setup-since.json"
    )  # read at each call: the tests point REVIEWS_DIR at their own folder


def setup_since(now=None):
    """Each running setup's first moment live, in ms: the keys of setups.json, a new one stamped now. The first time the file is
    made, the setups running then count from the start (0)."""
    keys = active_setup_keys()
    path = _since_path()
    have = shared.read_json_file(path, None)
    first = not isinstance(have, dict)
    have = {} if first else dict(have)
    t = int(time.time() * 1000) if now is None else int(now)
    new = [k for k in keys if k not in have]
    for k in new:
        have[k] = 0 if first else t
    if new:
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(have, fh, indent=1, sort_keys=True)
        reviews_files.replace_file(tmp, path)
    return have


_since = {"key": None, "map": {}}


def _since_cached():
    """setup-since.json read again only when the file changes (archived() asks for every backtest trade)."""
    try:
        st = os.stat(_since_path())
        key = (st.st_mtime_ns, st.st_size)
    except OSError:
        return {}
    if _since["key"] != key:
        _since["map"] = shared.read_json_file(_since_path(), {}) or {}
        _since["key"] = key
    return _since["map"]


def drop_before_live(items):
    """A detector trade of a setup ordered before that setup ran live stays out (forming and ended rows carry no setup key
    and pass), unless it is already in the list."""
    since = setup_since()
    have = None
    out = []
    for x in items:
        k = backtest_trade_key(x) if isinstance(x, dict) else None
        if k and x.get("entry") and (x.get("orderAt") or 0) < since.get(k, 0):
            if have is None:
                have = {
                    f.get("id")
                    for f in backtest_store.backtest_trades(shared.REVIEWS_DIR)
                }
            if x.get("id") not in have:
                continue
        out.append(x)
    return out


def live_keep(items):
    """What the server lets in of the detector's rows: a retired family's new rows out (it was only applied to the
    HTTP import, never to the detector's own run), a setup's trades from before it ran live out."""
    return drop_before_live(drop_retired(items))


def drop_retired(items):
    """A retired family raises no new trade: the detector's rows of it stay out, unless the trade is already in the
    list (an open one runs to its end and keeps its record)."""
    retired = set(settings_store.load_settings().get("retired") or [])
    if not retired:
        return items
    have = {x.get("id") for x in backtest_store.backtest_trades(shared.REVIEWS_DIR)}
    return [
        x
        for x in items
        if not isinstance(x, dict)
        or setup_family(x.get("setup")) not in retired
        or (x.get("id") in have and x.get("entry"))
    ]


# ---- the setups' numbers: every setup name in Backtest and in Reviews, with its record. The Backtest page, the
# Review's Similar trades and Analytics (the backtest beside the live trades) read the same numbers.
def _record(rs):
    done = [r for r in rs if isinstance(r, (int, float))]
    n = len(done)
    return {
        "n": n,
        "won": sum(1 for r in done if r > 0),
        "avgR": round(sum(done) / n, 2) if n else None,
        "totalR": round(sum(done), 2) if n else 0,
    }


def _stem(name):
    return re.sub(r",\s*target.*$", "", (name or "").strip().lower())


def setup_records():
    backtest, mine = {}, {}
    for f in backtest_store.backtest_trades(shared.REVIEWS_DIR):
        name = (f.get("setup") or "").replace(" (forming)", "").replace(" (near)", "")
        if not name:
            continue
        r = (f.get("result") or {}).get("R")
        backtest.setdefault(name, []).append(r if isinstance(r, (int, float)) else None)
    for t in reviews_store.load(shared.REVIEWS_DIR):
        if t.get("deletedAt") or t.get("source") != "mine" or not t.get("name"):
            continue
        r = (t.get("result") or {}).get("R")
        mine.setdefault(t["name"], []).append(
            r if isinstance(r, (int, float)) else None
        )
    names = sorted(set(backtest) | set(mine), key=lambda k: -len(backtest.get(k, [])))
    return [
        {
            "name": k,
            "backtest": dict(
                _record(backtest.get(k, [])),
                open=sum(1 for r in backtest.get(k, []) if r is None),
            ),
            "mine": _record(mine.get(k, [])),
        }
        for k in names
    ]


def similar_trades(trade_id):
    """The trades that carry the same name as this one: the trader's own (each listed) and Backtest's record under the name,
    exact or by its stem (the name before ", target")."""
    trades = reviews_store.load(shared.REVIEWS_DIR)
    t = next((x for x in trades if x.get("id") == trade_id), None)
    if t is None:
        raise HttpError(404, "not_found", "No such trade.")
    name = (t.get("name") or "").strip()
    if not name:
        return {"name": "", "mine": [], "backtest": None}
    mine = [
        {
            "id": x["id"],
            "coin": x.get("coin"),
            "side": x.get("side"),
            "entryTime": x.get("entryTime"),
            "R": (x.get("result") or {}).get("R"),
            "submitted": bool(x.get("submitted")),
        }
        for x in trades
        if x.get("source") == "mine"
        and not x.get("deletedAt")
        and x.get("id") != trade_id
        and (x.get("name") or "").strip().lower() == name.lower()
    ]
    mine.sort(key=lambda x: -(x.get("entryTime") or 0))
    recs = setup_records()
    hit = next(
        (r for r in recs if r["name"].lower() == name.lower() and r["backtest"]["n"]),
        None,
    ) or next(
        (r for r in recs if _stem(r["name"]) == _stem(name) and r["backtest"]["n"]),
        None,
    )
    return {
        "name": name,
        "mine": mine,
        "backtest": dict(hit["backtest"], name=hit["name"])
        if hit and hit["backtest"]["n"]
        else None,
    }


def check_backtest_trade(fid):
    """The trader: "review it, make sure it's accurate": a system trade read again on the 1m candles. From the order (a
    market entry at the confirmation's close) the first minute that reaches the stop or the target ends it; a minute that
    reaches both counts the stop. The answer says what the candles say and whether the record agrees."""
    f = next(
        (
            x
            for x in backtest_store.backtest_trades(shared.REVIEWS_DIR)
            if x.get("id") == fid
        ),
        None,
    )
    if f is None:
        raise HttpError(404, "not_found", "No such trade.")
    side, entry, stop, target = (
        f.get("side"),
        f.get("entry"),
        f.get("stop"),
        f.get("target"),
    )
    if not (entry and stop and target) or side not in (1, -1):
        return {"checked": False, "why": "no position"}
    # no time exit: every stored minute from the order to now, read in pieces (the check stopped at 36 hours and
    # called a trade that reached its target at 45 hours "not ended")
    start, now = int(f["orderAt"]), int(time.time() * 1000)
    stored = market_candles.minutes_of(f["coin"], start, now)
    rows = market_candles.Minutes(c for c in stored if c[0] >= start)
    rows.holes = getattr(stored, "holes", [])
    if not rows:
        return {"checked": False, "why": "no 1m candles"}
    got = (
        backtest_store.outcome_from_minutes(
            f,
            rows,
            now,
            backtest_store.coin_tick(f["coin"], market_candles.minutes_of, start),
        )
        or {}
    )
    exit_, at, r = got.get("exit"), got.get("at"), got.get("R")
    if exit_ == "target":
        r = round(r, 2)
    rec = f.get("result") or {}
    same_exit = exit_ == rec.get("exit") if rec.get("exit") else exit_ is None
    # the record stamps an exit with the 5m candle it fell in, the check with its minute
    same_time = (
        exit_ is None
        or not rec.get("at")
        or exit_ == "time"
        or int(rec["at"]) - 60000 <= at < int(rec["at"]) + 5 * 60000
    )
    return {
        "checked": True,
        "exit": exit_,
        "at": at,
        "R": r,
        "minutes": len(rows),
        "agrees": bool(same_exit and same_time),
        "recorded": {"exit": rec.get("exit"), "at": rec.get("at"), "R": rec.get("R")},
    }
