"""The Statistics page's trades: the journal's and the backtest's, each with its session, kept until the files
change."""

import datetime
import zoneinfo

import reviews_store
import backtest_store
import shared
import journal_api
import setup_trades


_MEMO = {}


def memo(name, build):
    """An answer computed from the backtest trades, kept until the backtest trades file changes (Live and the pages poll it)."""
    key = backtest_store.backtest_trades_key(shared.REVIEWS_DIR)
    hit = _MEMO.get(name)
    if key is not None and hit and hit[0] == key:
        return hit[1]
    value = build()
    _MEMO[name] = (key, value)
    return value


def statistics_trades():
    """The trader's own trades with a result, for Statistics: the reviewed trades whose position is locked (their result
    is in R without fees) and the journal's closed trades (their R after fees, as the Journal shows it)."""
    out = []
    for t in reviews_store.load(shared.REVIEWS_DIR):
        r = t.get("result") or {}
        if (
            t.get("source") == "mine"
            and not t.get("deletedAt")
            and r.get("exit") in ("target", "stop")
            and isinstance(r.get("R"), (int, float))
        ):
            out.append(
                {
                    "id": t["id"],
                    "source": "review",
                    "coin": t.get("coin"),
                    "tf": t.get("tf"),
                    "side": t.get("side"),
                    "entryTime": t.get("entryTime"),
                    "exitAt": r.get("at") or t.get("entryTime"),
                    "R": r["R"],
                    "name": t.get("name") or "",
                    "grade": t.get("grade"),
                    "sess": sess_of(t.get("entryTime")),
                    "journalId": t.get("journalId"),
                }
            )
    for e in journal_api.load_journal():
        if e.get("status") == "closed" and isinstance(e.get("rMultiple"), (int, float)):
            out.append(
                {
                    "id": e.get("id"),
                    "source": "journal",
                    "coin": e.get("coin"),
                    "tf": e.get("tf"),
                    "side": e.get("dir"),
                    "entryTime": e.get("time"),
                    "exitAt": e.get("resolvedTime") or e.get("time"),
                    "R": e["rMultiple"],
                    "name": e.get("setup") or e.get("pattern") or "",
                    "grade": e.get("grade"),
                    "sess": e.get("sess") or sess_of(e.get("time")),
                    "mistakes": e.get("mistakes") or [],
                    "emotions": e.get("emotions") or [],
                    "reviewId": e.get("reviewId"),
                }
            )
    # the forward test (the detector's trades, source live) and the backtest (the posted books' trades, source backtest),
    # each with its result; the variants of a family that saw the same entry are one trade (setup_stats.families counts them the
    # same way), a stop moved in hindsight never counts
    out.extend(memo("statistics_backtest_trades", _statistics_backtest_trades))
    return {"trades": out}


def _statistics_backtest_trades():
    # the trader: "statistics show so much more forward tests than the actual forward tests ... things are not connected":
    # the trades Forward, Backtest and the families' records read (visible_backtest_trades: a forward trade of a setup the detector no
    # longer runs is archived), never every row ever recorded
    out = []
    seen = set()
    for f in setup_trades.trades_for_records():
        part = {"live": "forward", "backtest": "backtest"}.get(f.get("source"))
        if not part:
            continue
        r = f.get("result") or {}
        fam = (
            (f.get("setup") or "")
            .replace(" (forming)", "")
            .replace(" (near)", "")
            .split(", ")[0]
        )
        key = (
            part,
            fam,
            f.get("coin"),
            f.get("side"),
            f.get("orderAt"),
            f.get("entry"),
        )
        if key in seen:
            continue
        if (
            not f.get("adjusted")
            and f.get("entry")
            and r.get("exit") in ("target", "stop", "time")
            and isinstance(r.get("R"), (int, float))
        ):
            out.append(
                {
                    "id": f["id"],
                    "source": part,
                    "coin": f.get("coin"),
                    "tf": f.get("tf"),
                    "side": f.get("side"),
                    "entryTime": f.get("orderAt"),
                    "exitAt": r.get("at") or f.get("orderAt"),
                    "R": r["R"],
                    "name": fam,
                    "grade": None,
                    "sess": sess_of(f.get("orderAt")),
                }
            )
            seen.add(key)
    return out


_NY = zoneinfo.ZoneInfo("America/New_York")
_SESS = (  # the Nexus sessions on the New York clock (engine/market.js sessionOf), minutes of the day
    ("Asia", 20 * 60, 24 * 60),
    ("London", 2 * 60, 5 * 60),
    ("NYAM", 9 * 60 + 30, 11 * 60),
    ("NYLunch", 11 * 60, 13 * 60 + 30),
    ("NYPM", 13 * 60 + 30, 16 * 60),
)


def sess_of(ms):
    """The session of a moment (the Nexus sessions, New York clock), for the Analytics' killzone table. None between them."""
    if not isinstance(ms, (int, float)):
        return None
    d = datetime.datetime.fromtimestamp(ms / 1000, tz=_NY)
    m = d.hour * 60 + d.minute
    return next((n for n, a, b in _SESS if a <= m < b), None)
