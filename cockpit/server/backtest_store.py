"""The Backtest and Forward lists (backtest-trades.json): the trades the backtest and the detector found, as one kind of
record. An import replaces every untouched trade of its source. A trade is taken into the reviews, set aside with the
trader's reason or reopened. The open forward trades are ended from the stored 1m candles by the strict player
(position_result.play_strict). Pure file storage, no HTTP: server.py maps the routes onto these functions."""

import json
import os
import re
import time

import clock

import position_result

import reviews_store
import reviews_files
from reviews_files import (
    BACKTEST_FILE,
    COINS,
    StoreError,
    StoreUnavailable,
    TFS,
    _check_position,
    _file_now,
    _lock,
    _num,
    _text,
)


# the killzones and the windows outside them: after London, between New York AM and PM, after New York PM
KILLZONES = (
    "London",
    "NYAM",
    "NYPM",
    "Out1",
    "Out2",
    "Out3",
    "Asia",
)


def _backtest_trades_path(reviews_dir):
    return os.path.join(reviews_dir, _file_now.get(BACKTEST_FILE, BACKTEST_FILE))


# the backtest trades file is 12 MB and read on every poll (Live, the alerts, the lists): parsed once, read again only when the
# file changes (its time and size); callers get their own list, the rows are never changed in place (writers copy them)
_backtest_trades_cache = {}


def backtest_trades_key(reviews_dir):
    """The file's version: its path, time, size and id (None when it does not exist), for caches built on the backtest
    trades. Two quick writes on Windows can share one time and one size: a file put in place by a replace has a new id."""
    path = _backtest_trades_path(reviews_dir)
    try:
        st = os.stat(path)
    except OSError:
        return None
    return (path, st.st_mtime_ns, st.st_size, st.st_ino)


def backtest_trades(reviews_dir):
    """Every backtest trade, newest order first."""
    key = backtest_trades_key(reviews_dir)
    hit = _backtest_trades_cache.get(_backtest_trades_path(reviews_dir))
    if key is not None and hit and hit[0] == key:
        return list(hit[1])
    # a read that fails (the file replaced under it, 2026-10-19: every list came back empty until the next write) is
    # never cached: it is tried again, and an empty answer for a file that is not empty is not kept
    items = None
    if not os.path.exists(_backtest_trades_path(reviews_dir)):
        return []  # no file yet is no trade yet, at once (a missing file was retried as a failed read)
    # half a second at most, the time another thread needs to swap the file in
    for _ in range(10):
        items = reviews_files._read_json(_backtest_trades_path(reviews_dir), None)
        if isinstance(items, list):
            break
        time.sleep(0.05)
    path = _backtest_trades_path(reviews_dir)
    if not isinstance(items, list):
        # a file that holds rows but cannot be read now (OneDrive or a scanner has it) answers empty to the readers, and
        # no writer may save over it until a read succeeds again: an empty read once replaced the whole forward record with a
        # run's two days
        try:
            if os.path.getsize(path) > 2:
                _backtest_trades_bad.add(path)
        except OSError:
            pass
        return []
    _backtest_trades_bad.discard(path)
    items = sorted(items, key=lambda x: -(x.get("orderAt") or 0))
    if not items and key is not None and key[2] > 2:
        return []  # the file holds rows the read did not give: the next call reads again
    for x in items:  # older rows said "Mine: " before the setup's name
        if isinstance(x.get("setup"), str) and x["setup"].startswith("Mine: "):
            x["setup"] = x["setup"][6:]
    if key is not None:
        _backtest_trades_cache[_backtest_trades_path(reviews_dir)] = (key, items)
    return list(items)


_backtest_trades_bad = set()  # the backtest trades files whose last read failed


def _write_backtest_trades(reviews_dir, items):
    path = _backtest_trades_path(reviews_dir)
    if path in _backtest_trades_bad:
        raise StoreUnavailable(
            "The trades could not be read just now, so nothing was saved. The next run tries again."
        )
    _backtest_trades_cache.pop(path, None)
    os.makedirs(reviews_dir, exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        # the text made in one piece, then one write (see reviews_store._write)
        f.write(json.dumps(items, indent=1))
    reviews_files.replace_file(tmp, path)


def _log_moments(reviews_dir, old, out, extra=()):
    """The trader: "a couple of them was forming and then they disappeared all of a sudden ... there's no assurance on
    what's going on behind the scenes": each setup that starts forming and each that ends without a trade is written down when
    it happens (the store keeps an ended one two hours only), for Today's log. Entries and exits stay in the store for good."""
    lines = []
    for x in out:
        if x.get("source") != "live":
            continue
        was, st = old.get(x["id"]) or {}, (x.get("live") or {}).get("state")
        was_st = (was.get("live") or {}).get("state")
        base = {
            "id": x["id"],
            "coin": x.get("coin"),
            "side": x.get("side"),
            "family": _family(x.get("setup")),
        }
        if st == "forming" and not was:
            fact = ((x.get("facts") or [{}])[0] or {}).get("text") or ""
            lines.append(
                dict(
                    base,
                    kind="forming",
                    t=x.get("touchAt") or x.get("orderAt"),
                    text=fact.split(": ")[0],
                )
            )
        elif st == "expired" and was_st != "expired":
            why = (x.get("live") or {}).get(
                "why"
            ) or "The window ended before the turn closed: no trade"
            lines.append(
                dict(
                    base,
                    kind="ended",
                    t=(x.get("live") or {}).get("expiredAt") or reviews_files._now(),
                    text=why,
                )
            )
    # one line a take: the variants of one take shown late (or read otherwise) together say it once
    said = set()
    for e in extra:
        k = (e.get("kind"), e.get("coin"), e.get("family"), e.get("text"), e.get("t"))
        if k not in said:
            said.add(k)
            lines.append(e)
    if not lines:
        return
    path = os.path.join(reviews_dir, "live-moments.jsonl")
    try:
        with open(path, "a", encoding="utf-8") as f:
            for ln in lines:
                f.write(json.dumps(ln) + chr(10))
    except OSError:
        pass


def _plan(p, side):
    """A forming or near row's plan: the level taken and the close each timeframe waits for., the trader: "none of
    them is showing the position drawn, i have no clue what am i waiting for exactly": with the expected position of its best
    waiting variant (the entry at its trigger, the stop and the target by its rules), kept only when it is a real position."""
    if not isinstance(p, dict) or side not in (1, -1):
        return None
    out = {
        k: float(p[k])
        for k in ("level", "need5", "need15")
        if _num(p.get(k)) and p[k] > 0
    }
    # the trader (BNB, 24 Oct): "the drawing is just floating out there": the candle each trigger's swing point was made
    # on, so its line starts there and not at the take
    for k in ("need5At", "need15At"):
        if _num(p.get(k)) and p[k] > 0 and k[:-2] in out:
            out[k] = int(p[k])
    e, st, tg = p.get("entry"), p.get("stop"), p.get("target")
    if (
        p.get("expected")
        and all(_num(v) and v > 0 for v in (e, st, tg))
        and side * (e - st) > 0
        and side * (tg - e) > 0
    ):
        out.update(
            entry=float(e),
            stop=float(st),
            target=float(tg),
            expected=True,
            key=str(p.get("key") or "")[:12],
        )
        if p.get("wide"):
            out["wide"] = (
                True  # its stop is past 3 percent, no trade by the rules, drawn so the trader sees why
            )
        # a one-order card (tools/condition-live.js): when it formed, when its levels were read, the latest it stands,
        # its near warning, where a plan read again moved from, and a market plan (no warning before it)
        for k in ("formedAt", "readAt", "endsBy", "nearAt"):
            if _num(p.get(k)) and p[k] > 0:
                out[k] = int(p[k])
        for k in ("nearMin", "nearAtr", "nearPrice", "movedFrom"):
            if _num(p.get(k)):
                out[k] = float(p[k])
        if p.get("atMarket") is True:
            out["atMarket"] = True
        # one order a session whose coin is decided at its order minute (setups/near7): the minute it is decided and every
        # candidate, nearest first, each with its buy and its sell price. Its alert names them (web/forming-text.js)
        cands = _candidates(p.get("candidates"))
        if cands and _num(p.get("decideAt")) and p["decideAt"] > 0:
            out["decideAt"] = int(p["decideAt"])
            out["candidates"] = cands
    elif isinstance(p.get("noPos"), str) and p["noPos"].strip():
        out["noPos"] = p["noPos"].strip()[:200]  # why no variant gives a position yet
    return out or None


def _candidates(c):
    """A plan's candidates: at most 20, each a coin with its side (1 or -1) and its buy price above its sell price."""
    if not isinstance(c, list):
        return []
    out = []
    for x in c[:20]:
        if not isinstance(x, dict):
            continue
        coin, b, s = x.get("coin"), x.get("buy"), x.get("sell")
        if (
            isinstance(coin, str)
            and 0 < len(coin) <= 12
            and x.get("side") in (1, -1)
            and not isinstance(x.get("side"), bool)
            and _num(b)
            and _num(s)
            and b > s > 0
        ):
            out.append(
                {
                    "coin": coin,
                    "side": int(x["side"]),
                    "buy": float(b),
                    "sell": float(s),
                }
            )
    return out


def _stop_entry(x):
    """A stop entry's own fields, kept only when all four are real: stopEntry, order, targetR and expiresAt. filledAt
    too once it filled. Any other row has none of them."""
    if not (
        x.get("stopEntry") is True
        and _num(x.get("order"))
        and x["order"] > 0
        and _num(x.get("targetR"))
        and x["targetR"] > 0
        and _num(x.get("expiresAt"))
    ):
        return {}
    out = {
        "stopEntry": True,
        "order": float(x["order"]),
        "targetR": float(x["targetR"]),
        "expiresAt": int(x["expiresAt"]),
    }
    if _num(x.get("filledAt")):
        out["filledAt"] = int(x["filledAt"])
    return out


def _slip(x):
    """A setup's own slip in percent of the price, a side (setups/near7 gives 0.02, as its lab run plays it), kept only when
    it is a real number above 0 and at most 1. The strict player reads it (outcome_from_minutes). Any other row has none."""
    v = x.get("slipPct")
    return {"slipPct": float(v)} if _num(v) and 0 < v <= 1 else {}


def _backtest_trade(x):
    """One backtest trade from the finder, checked: the coin, the timeframe, the killzone, the position, the facts as words."""
    if not isinstance(x, dict):
        raise StoreError("a backtest trade is an object")
    if x.get("coin") not in COINS or x.get("tf") not in TFS:
        raise StoreError("a backtest trade needs a known coin and timeframe")
    if x.get("kz") not in KILLZONES:
        raise StoreError(
            "a backtest trade is in London, New York AM, New York PM or a window between them"
        )
    pos = {
        "side": x.get("side"),
        "entryTime": x.get("orderAt"),
        "entry": x.get("entry"),
        "stop": x.get("stop"),
        "target": x.get("target"),
    }
    live = x.get("live") if isinstance(x.get("live"), dict) else None
    raw = live
    live = (
        {
            "state": live["state"],
            "since": live.get("since") if _num(live.get("since")) else x.get("orderAt"),
        }
        if live
        and live.get("state")
        in ("near", "forming", "expired", "entry", "active", "closed")
        else None
    )
    if live and live["state"] == "active" and raw.get("order") == "limit":
        # in the trade through a limit placed at its order (tools/condition-live.js): played as a limit from the order
        live["order"] = "limit"
    if live and live["state"] == "expired":
        # a setup that ended without a trade, said by the detector with its reason and its end
        if _num(raw.get("expiredAt")):
            live["expiredAt"] = raw["expiredAt"]
        if isinstance(raw.get("why"), str) and raw["why"].strip():
            live["why"] = _text(raw["why"][:300], 300)
    if live and live["state"] in (
        "near",
        "forming",
        "expired",
    ):  # near the level, before the take; ended without a trade
        # a forming setup has no position yet: the side and the time are enough
        if x.get("side") not in (1, -1) or not _num(x.get("orderAt")):
            raise StoreError("a forming setup needs its side and its time")
        pos = {
            "side": x["side"],
            "entryTime": x["orderAt"],
            "entry": None,
            "stop": None,
            "target": None,
        }
    else:
        _check_position(pos)
    facts = []
    for f in (x.get("facts") or [])[:12]:
        if isinstance(f, dict) and _num(f.get("t")) and isinstance(f.get("text"), str):
            facts.append({"t": f["t"], "text": _text(f["text"], 300)})
    return {
        "id": _text(x.get("id") or "", 120)
        or f"found|{x['coin']}|{x['orderAt']}|{x['side']}",
        "coin": x["coin"],
        "tf": x["tf"],
        "side": x["side"],
        "kz": x["kz"],
        "setup": _text(
            x.get("setup") or "", 300
        ),  # a setup's name carries its conditions
        # the system that found it (a simulation he made a system, docs/simulator-design.md), None for a trade of no system
        "system": x["system"]
        if isinstance(x.get("system"), str)
        and re.fullmatch(r"c_[a-z0-9]{6,24}", x["system"])
        else None,
        "orderAt": x["orderAt"],
        "touchAt": x.get("touchAt") if _num(x.get("touchAt")) else None,
        "entry": pos["entry"],
        "stop": pos["stop"],
        "target": pos["target"],
        "live": live,
        # another trade of this coin is open when this one fires; the trader decides, the system hides nothing
        "busy": (
            {
                "setup": _text(x["busy"].get("setup") or "", 300),
                "since": x["busy"].get("since")
                if _num(x["busy"].get("since"))
                else None,
                "higherWin": x["busy"].get("higherWin")
                if x["busy"].get("higherWin") in (True, False)
                else None,
                "longerBacktest": x["busy"].get("longerBacktest")
                if x["busy"].get("longerBacktest") in (True, False)
                else None,
            }
            if isinstance(x.get("busy"), dict)
            else None
        ),
        "facts": facts,
        # the indicators the trade's rules used (the chart's Nexus parts and Volume): a Backtest trade's chart shows only these,
        # fixed (the trader, 2026-11-12: "only apply the indicators used in that specific trade"). None: not given, the chart
        # shows the trader's own indicators
        "uses": [k for k in x["uses"] if k in INDICATOR_KEYS][: len(INDICATOR_KEYS)]
        if isinstance(x.get("uses"), list)
        else None,
        # the trader: "forming trades don't draw a position, I'm not sure forming where exactly": the level taken, and for a
        # reversal the position if the confirmation closed now (as the setup's own module gives it)
        "plan": _plan(x.get("plan"), x.get("side"))
        if live and live["state"] in ("forming", "near")  # a near row carries its level
        else None,
        # a stop entry (a buy stop above the price, a sell stop below it): its order's price, its target in R from the
        # fill and the minute its order is cancelled, what the strict player needs to play it as the backtest does
        # (outcome_from_minutes), and the minute it filled, which the choosing reads (live_choosing.py)
        **_stop_entry(x),
        # the setup's own slip, which the strict player plays (outcome_from_minutes)
        **_slip(x),
        "study": _text(x.get("study") or "", 400),
        # the second look: Claude's view of the order, as the import gave it
        "claude": (
            {
                "why": _text(x["claude"].get("why") or "", 400),
                "against": _text(x["claude"].get("against") or "", 300),
            }
            if isinstance(x.get("claude"), dict)
            else None
        ),
        # how it went (the trader, 2026-10-16: "the found trades should give the same indication if it's won or loss like the my
        # trades list"): the exit, its R and its minute, as the Review's result of a trade
        "result": (
            {
                "exit": x["result"]["exit"],
                "R": float(x["result"]["R"]),
                "at": x["result"].get("at") if _num(x["result"].get("at")) else None,
            }
            if isinstance(x.get("result"), dict)
            and x["result"].get("exit")
            in (
                "target",
                "stop",
                "time",
            )  # a day trade closed 36 hours after its fill
            and _num(x["result"].get("R"))
            else None
        ),
        # a loser shown with the stop that would have held, in hindsight (its facts say what it was)
        "adjusted": bool(x.get("adjusted")),
        # which run found it: a posted book ("backtest") or the detector ("live")
        "source": x.get("source")
        if x.get("source") in BACKTEST_TRADE_SOURCES
        else "backtest",
        "status": "new",
    }


# the chart's indicators a trade may name in "uses" (web/nexus-chart.js NEXUS_PARTS, and Volume)
INDICATOR_KEYS = (
    "swings",
    "breaks",
    "ema",
    "sessions",
    "levels",
    "equal",
    "table",
    "fvg",
    "liquidity",
    "srchannel",
    "rsi",
    "volume",
)

BACKTEST_TRADE_SOURCES = (
    "backtest",  # the backtest's trades, imported in one go
    "live",  # the detector's, forming, entry, active or closed
)


SHOWN_LATE_MS = (
    12 * 60000
)  # two detector runs and some: a trade shown later than this was not seen in time


def import_backtest_trades(reviews_dir, items, source="backtest", system=None):
    """A run of one source (a posted book, the detector): its backtest trades replace the ones of the same source the
    trader has not touched yet; a backtest trade taken or set aside keeps its state, and the other source's backtest trades stay. Returns the
    counts. system: a system's own backtest, replacing only that system's trades (each row is tagged with it)."""
    if source not in BACKTEST_TRADE_SOURCES:
        raise StoreError("unknown source of backtest trades")
    # the system's four years of trades, one per take (13,070 on 2026-10-22), go in as one list
    if not isinstance(items, list) or len(items) > 50000:
        raise StoreError("backtest trades come as a list of at most 50000")
    fresh = [
        _backtest_trade(
            dict(x, source=source, **({"system": system} if system else {}))
            if isinstance(x, dict)
            else x
        )
        for x in items
    ]
    with _lock:
        old = {x["id"]: x for x in backtest_trades(reviews_dir)}
        fresh_ids = {x["id"] for x in fresh}
        kept = [
            x
            for x in old.values()
            if x.get("status") != "new"
            or (x.get("source") or "backtest") != source
            # a backtest is a system's own, a run of no system leaves the systems' too. The detector's live rows come all at
            # once, every system's together, so they are never split by system
            or (source == "backtest" and x.get("system") != system)
            # the forward record: a detected trade with a position stays when it leaves the detector's two day window
            or (
                source == "live"
                and x["id"] not in fresh_ids
                and x.get("entry")
                and (x.get("live") or {}).get("state") != "forming"
            )
        ]
        # a trade taken to review still gets the detector's news (its fill, its result); the trader's state stays
        fresh_by = {x["id"]: x for x in fresh}
        kept = [
            (
                dict(
                    fresh_by[x["id"]],
                    **{k: x[k] for k in _TRADER_KEYS if k in x},
                    foundAt=x.get("foundAt"),
                    # an ended trade stays ended whatever a run on stale candles says
                    **(
                        {"result": x["result"], "live": x.get("live")}
                        if (x.get("result") or {}).get("exit")
                        and not (fresh_by[x["id"]].get("result") or {}).get("exit")
                        else {}
                    ),
                )
                if x["id"] in fresh_by and x.get("status") != "new"
                else x
            )
            for x in kept
        ]
        # the trader: "the forming trades all gone after a refresh ... when the killzones finish". By the setups' rules the
        # turn must close inside the window, so a forming setup whose window ended can no longer trade: it stays two hours as
        # "expired" (Live says the window ended without the turn), then leaves. One that became a trade gives way to the trade.
        if source == "live":
            # the trader: "I need forming trades to form way before ... to take my time to review": when its forming row
            # first showed, kept on the trade, so the forward test says how long each trade could be seen coming
            formed = {}
            for x in old.values():
                if not x.get("entry") and x.get("touchAt") and x.get("foundAt"):
                    k = (x["coin"], x.get("touchAt"), _family(x.get("setup")))
                    formed[k] = min(formed.get(k, x["foundAt"]), x["foundAt"])
            fresh = [
                dict(
                    x,
                    formingSince=formed[
                        (x["coin"], x.get("touchAt"), _family(x.get("setup")))
                    ],
                )
                if x.get("entry")
                and (x["coin"], x.get("touchAt"), _family(x.get("setup"))) in formed
                and not (old.get(x["id"]) or {}).get("formingSince")
                else x
                for x in fresh
            ]
            now, traded = (
                reviews_files._now(),
                {
                    (x["coin"], x.get("touchAt"), _family(x.get("setup")))
                    for x in fresh
                    if x.get("entry")
                },
            )
            for x in old.values():
                st = (x.get("live") or {}).get("state")
                if (
                    x.get("source") != "live"
                    or x["id"] in fresh_ids
                    or x.get("status") != "new"
                    or st
                    not in (
                        "forming",
                        "expired",
                    )  # a near row leaves with the next run that no longer sees it
                ):
                    continue
                if (x["coin"], x.get("touchAt"), _family(x.get("setup"))) in traded:
                    continue
                since = (x.get("live") or {}).get("expiredAt") or now
                if now - since < EXPIRED_KEEP_MS:
                    kept.append(
                        dict(
                            x,
                            live=dict(
                                x.get("live") or {}, state="expired", expiredAt=since
                            ),
                        )
                    )
        seen = {x["id"] for x in kept}
        out, added, guards = list(kept), 0, []
        for x in fresh:
            if x["id"] in seen:
                continue
            seen.add(x["id"])
            was = old.get(x["id"], {})
            # the trader: "It has to be certain that if it's forming, showing forming, that means it's certain ... If not, then
            # it's no longer forming": a forming row keeps the expected position it was first shown with; when a later run puts the
            # stop beyond it (price went past the expected stop before the turn closed), the row ends with that reason and stays ended
            xp, wp = x.get("plan") or {}, was.get("plan") or {}
            if source == "live" and (x.get("live") or {}).get("state") == "forming":
                wlive = was.get("live") or {}
                if wlive.get("state") == "expired" and str(
                    wlive.get("why") or ""
                ).startswith(
                    (
                        "Price went past the expected stop",
                        "The shown position no longer holds",
                    )
                ):
                    out.append(was)
                    continue
                # a one-order card read again on a new day (its plan's readAt changed): the new levels are the plan
                # now, where it moved from said on the row and in its alert (autolab/questioner/forming.md, change 3)
                if (
                    xp.get("readAt")
                    and wp.get("readAt")
                    and xp["readAt"] != wp["readAt"]
                    and xp.get("entry")
                ):
                    x = dict(x, plan=dict(xp, movedAt=reviews_files._now()))
                # the trader: "The positions are gone again": a later run that gives no position ends the row as well
                elif wp.get("entry") and not wp.get(
                    "wide"
                ):  # a wide one is no trade: the next run may give the real one
                    side = x.get("side") or 0
                    gone = not xp.get("entry")
                    if gone or (
                        xp.get("stop")
                        and side * (xp["stop"] - wp["stop"]) < -1e-9 * abs(wp["stop"])
                    ):
                        why = (
                            "The shown position no longer holds: its rule gives no stop and target now"
                            if gone
                            else f"Price went past the expected stop ({wp['stop']:g}) before the entry candle. The shown position no longer holds"
                        )[:300]
                        x = dict(
                            x,
                            plan=wp,
                            live=dict(
                                x.get("live") or {},
                                state="expired",
                                expiredAt=reviews_files._now(),
                                why=why,
                            ),
                        )
                    else:
                        # the trader (2026-10-24, BNB): "the forming trades and drawing are not accurate": the row kept the
                        # position of the swing point it first waited for (717.21) while its trigger line followed the newer one
                        # (719.09, as TradingView's candles have it). The position stays as shown while the trigger stays; when the
                        # turn it waits for moves to a newer swing point, the position is the new trigger's, said on the row.
                        trig = lambda p: p.get("need5") or p.get("need15")  # noqa: E731
                        wt, xt = trig(wp), trig(xp)
                        if (
                            wt
                            and xt
                            and abs(float(xt) - float(wt)) > 1e-9 * abs(float(wt))
                            and xp.get("entry")
                        ):
                            x = dict(
                                x,
                                plan=dict(
                                    xp,
                                    movedFrom=wp.get("entry"),
                                    movedAt=reviews_files._now(),
                                    triggerFrom=wt,
                                ),
                            )
                        else:
                            x = dict(
                                x,
                                plan=dict(
                                    xp,
                                    **{
                                        k: wp[k]
                                        for k in (
                                            "entry",
                                            "stop",
                                            "target",
                                            "key",
                                            "movedFrom",
                                            "movedAt",
                                            "triggerFrom",
                                        )
                                        if k in wp
                                    },
                                ),
                            )
            # the trader: "forming a trade, it should not be redrawing every time now and then": a trade once shown keeps
            # its entry, stop and target; a run that reads them otherwise is written down as moved, never shown
            if source == "live" and was.get("entry") and x.get("entry"):
                moved = [
                    k
                    for k in ("entry", "stop", "target")
                    if was.get(k) is not None
                    and x.get(k) is not None
                    and abs(float(was[k]) - float(x[k]))
                    > 1e-9 * max(1.0, abs(float(was[k])))
                ]
                if moved:
                    guards.append(
                        {
                            "id": x["id"],
                            "coin": x.get("coin"),
                            "side": x.get("side"),
                            "family": _family(x.get("setup")),
                            "kind": "moved",
                            "t": reviews_files._now(),
                            "text": "A run read its "
                            + " and ".join(moved)
                            + " otherwise: the trade keeps the ones it was shown with",
                        }
                    )
                    x = dict(x, **{k: was[k] for k in ("entry", "stop", "target")})
            if (
                source == "live" and (x.get("result") or {}).get("exit") == "time"
            ):  # the engine's 36 hours end nothing forward
                x = dict(x, result=None, live=dict(x.get("live") or {}, state="active"))
            # a trade the server already ended stays ended (the detector may have read candles the keeper had not caught
            # up yet, after the computer slept)
            if (was.get("result") or {}).get("exit") and not (
                x.get("result") or {}
            ).get("exit"):
                x = dict(
                    x,
                    result=was["result"],
                    live=was.get("live"),
                    settledBy=was.get("settledBy"),
                )
            if was.get("keptOut"):  # taken out of review by the trader, it stays out
                x = dict(x, keptOut=True)
            # the exit the server put on its 1m minute stays there (the detector stamps the 5m candle's open)
            wr, xr = was.get("result") or {}, x.get("result") or {}
            if wr.get("minute") and wr.get("exit") == xr.get("exit"):
                x = dict(x, result=wr)
            if was.get("formingSince") and not x.get("formingSince"):
                x = dict(x, formingSince=was["formingSince"])
            found_at = was.get("foundAt") or reviews_files._now()
            # a trade first shown more than one run after its order says so (after the computer slept the detector
            # catches up, and that is honest only when it is said): the minutes late, on the trade and in the day's log
            if (
                source == "live"
                and x.get("entry")
                and not was
                and isinstance(x.get("orderAt"), (int, float))
                and found_at - x["orderAt"] > SHOWN_LATE_MS
            ):
                late = int((found_at - x["orderAt"]) // 60000)
                x = dict(x, shownLate=late)
                guards.append(
                    {
                        "id": x["id"],
                        "coin": x.get("coin"),
                        "side": x.get("side"),
                        "family": _family(x.get("setup")),
                        "kind": "late",
                        "t": found_at,
                        "text": f"Shown {late} minutes after its entry",
                    }
                )
            elif was.get("shownLate") and not x.get("shownLate"):
                x = dict(x, shownLate=was["shownLate"])
            out.append(dict(x, foundAt=found_at))
            added += 0 if x["id"] in old else 1
        _write_backtest_trades(reviews_dir, out)
        if source == "live":
            _log_moments(reviews_dir, old, out, guards)
    return {"trades": len(out), "added": added, "kept": len(kept)}


def _set_backtest_trade(reviews_dir, fid, fn):
    with _lock:
        items = backtest_trades(reviews_dir)
        for i, x in enumerate(items):
            if x.get("id") == fid:
                items[i] = fn(dict(x))
                _write_backtest_trades(reviews_dir, items)
                return items[i]
    raise StoreError("unknown backtest trade")


EXPIRED_KEEP_MS = 2 * 3600 * 1000


def _family(setup):
    s = str(setup or "")
    for tail in (" (forming)", " (near)"):
        s = s[: -len(tail)] if s.endswith(tail) else s
    return s.split(", ")[0]


_TRADER_KEYS = (
    "status",
    "tradeId",
    "takenAt",
    "why",
    "dismissedAt",
    "keptOut",
)


_TICKS = {}
TICK_DAYS = 30


def coin_tick(coin, minutes, before):
    """The coin's tick for the strict player: the smallest price step of its 1m candles over the 30 days before `before`
    (position_result.tick_of_rows). Kept per coin once it is read from a full month."""
    if coin in _TICKS:
        return _TICKS[coin]
    rows = minutes(coin, int(before) - TICK_DAYS * 86400000, int(before)) or []
    tick = position_result.tick_of_rows(rows)
    if tick and len(rows) >= TICK_DAYS * 1440 // 2:
        _TICKS[coin] = tick
    return tick


def outcome_from_minutes(f, rows, now, tick=None, holes=None):
    """Task 2.10: how a system trade went, played by the strict player of the backtest (position_result.play_strict), on the 1m
    candles [[t, o, h, l, c, v], ...] from its order. A trade in at its order (live state "active") is a market entry, filled
    at the open of the order's minute. An order that waits (live state "entry"), or one the detector saw fill as a limit
    (live state "active", order "limit"), is a limit, filled at the first minute that
    trades through it. The stop counts on a touch and fills at the worse of the stop and the minute's open, the target on a
    trade through by one tick, a minute reaching both counts the stop. A minute the store has no candle for (holes, or
    rows.holes) is never read as a quiet market: the trade waits there. no time exit. A row's slipPct (the setup's own slip,
    setups/near7) makes its fill and a stop exit that much worse. tick: the coin's tick, else read
    from the rows. Returns {exit, at, R, filledAt}: exit None while a filled trade runs, "no trade" when the fill is already
    beyond its stop or target, None while the order waits."""
    side, entry, stop, target = (
        f.get("side"),
        f.get("entry"),
        f.get("stop"),
        f.get("target"),
    )
    if not (entry and stop and target) or side not in (1, -1):
        return None
    start = int(f["orderAt"])
    # a stop entry is played from its order, at the order's price, whatever state the detector gave it: the backtest's
    # own rule (position_result.play_strict stop_entry), never a market entry at the order's minute
    stop_entry = f.get("stopEntry") is True
    # a limit: an order that waits (state "entry"), or one that filled as a limit (state "active", order "limit")
    lv = f.get("live") or {}
    market = (
        not stop_entry and lv.get("state") != "entry" and lv.get("order") != "limit"
    )
    price = (f.get("order") or entry) if stop_entry else entry
    target_r = f.get("targetR") if stop_entry else None
    expires = f.get("expiresAt") if stop_entry else None
    holes = list(getattr(rows, "holes", ()) if holes is None else holes)
    tick = tick or position_result.tick_of_rows(rows)
    if not tick:
        return None
    got = position_result.play_strict(
        rows,
        side,
        start,
        price,
        stop,
        None if target_r else target,
        market,
        holes,
        tick,
        target_r,
        expires_at=expires,
        stop_entry=stop_entry,
        slip_pct=_slip(f).get("slipPct", 0.0),
    )
    filled = None
    for r in rows:
        if r[0] < start:
            continue
        if stop_entry:
            hit = (r[2] >= price) if side == 1 else (r[3] <= price)
        else:
            hit = market or ((r[3] < entry) if side == 1 else (r[2] > entry))
        if hit:
            filled = int(r[0])
            break
    if got["exit"] in ("stop", "target"):
        return {
            "exit": got["exit"],
            "at": int(got["at"]),
            "R": got["R"],
            "filledAt": filled,
        }
    if got["exit"] == "no trade":
        return {
            "exit": "no trade",
            "at": filled,
            "R": None,
            "why": got["why"],
            "filledAt": filled,
        }
    if got["exit"] == "open" or (
        got["exit"] == "unknown" and filled is not None and filled < got["from"]
    ):
        return {"exit": None, "filledAt": filled}
    return None


def place_exits(reviews_dir, minutes, now=None, limit=50):
    """A forward trade the detector ended carries the open of the 5m candle its exit fell in (16:00 for a target touched
    at 16:02): the exit is put on its 1m minute, once, when the minutes agree on the exit. A trade a time exit closed (the
    engine's 36 hours) opens again and runs to its stop or target. Returns the ids changed."""
    now = clock.now_ms() if now is None else now
    todo = [
        x
        for x in backtest_trades(reviews_dir)
        if x.get("source") == "live"
        and x.get("entry")
        and (x.get("result") or {}).get("exit")
        and not (x.get("result") or {}).get("minute")
    ][:limit]
    got = {}
    for x in todo:
        r = x["result"]
        try:
            to = (
                now
                if r["exit"] == "time"
                else min(now, int(r.get("at") or now) + 15 * 60000)
            )
            rows = minutes(x["coin"], int(x["orderAt"]), to)
        except Exception:  # noqa: BLE001
            continue
        live = dict(
            x.get("live") or {}, state="active"
        )  # the setups enter at the confirmation close: filled at the order
        g = outcome_from_minutes(
            dict(x, live=live),
            rows or [],
            now,
            coin_tick(x["coin"], minutes, int(x["orderAt"])),
        )
        if r["exit"] == "time":
            got[x["id"]] = (
                {"reopen": True}
                if not (g and g["exit"])
                else {
                    "result": {
                        "exit": g["exit"],
                        "R": g["R"],
                        "at": g["at"],
                        "minute": True,
                    }
                }
            )
        elif g and g["exit"] == r["exit"]:
            got[x["id"]] = {"result": dict(r, at=g["at"], at5=r.get("at"), minute=True)}
        else:
            got[x["id"]] = {
                "result": dict(r, minute=True, unchecked=True)
            }  # the minutes say otherwise or are missing: kept, said
    if not got:
        return []
    with _lock:
        items = backtest_trades(reviews_dir)
        for i, x in enumerate(items):
            g = got.get(x["id"])
            if not g:
                continue
            if g.get("reopen"):
                items[i] = dict(
                    x, result=None, live=dict(x.get("live") or {}, state="active")
                )
            else:
                items[i] = dict(
                    x,
                    result=g["result"],
                    live=dict(x.get("live") or {}, state="closed"),
                )
        _write_backtest_trades(reviews_dir, items)
    return list(got)


def open_live(items):
    """The forward trades still open: entered by the detector, waiting for their fill or in the trade, with no exit yet."""
    return [
        x
        for x in items
        if x.get("source") == "live"
        and x.get("entry")
        and not (x.get("result") or {}).get("exit")
        and (x.get("live") or {}).get("state") in ("entry", "active")
    ]


def open_coins(reviews_dir):
    """The markets with an open trade, the oldest order first: the history keeper asks them first after a break
    (PLATFORM-READY.md block G), so each ends on its true minute as soon as the line is back."""
    out = []
    for x in sorted(
        open_live(backtest_trades(reviews_dir)), key=lambda x: x.get("orderAt") or 0
    ):
        if x.get("coin") and x["coin"] not in out:
            out.append(x["coin"])
    return out


# ---- the near warning at the minute (autolab/questioner/forming.md): between two 5m runs the detector reads, every minute,
# only the markets of a one-order plan that waits on its near (live_detect.Detector.near_once), and its near goes on the
# stored row at once, so its alert rings at the minute the price came near and not at the next 5m close.
_NEAR_KEYS = ("nearAt", "nearMin", "nearAtr", "nearPrice")


def _waits_near(x):
    p = x.get("plan") or {}
    return (
        x.get("source") == "live"
        and (x.get("live") or {}).get("state") == "forming"
        and p.get("key") == "limit"
        and not p.get("atMarket")
        and not p.get("nearAt")
    )


def near_coins(reviews_dir):
    """The markets with a one-order plan that waits on its near warning, in order."""
    out = []
    for x in backtest_trades(reviews_dir):
        if _waits_near(x) and x.get("coin") and x["coin"] not in out:
            out.append(x["coin"])
    return out


def set_near(reviews_dir, items):
    """Puts the near a run between two closes found on the stored rows that wait on it: the same row (its id), the same
    reading of its plan (readAt). Nothing else of a row changes. The next 5m run reads the same near with the same reader
    (tools/condition-reader.js), so the two agree. Returns the ids changed."""
    fresh = {}
    for x in items or []:
        p = (x or {}).get("plan") if isinstance(x, dict) else None
        if isinstance(p, dict) and _num(p.get("nearAt")) and p["nearAt"] > 0:
            fresh[x.get("id")] = p
    if not fresh:
        return []
    with _lock:
        rows, changed = backtest_trades(reviews_dir), []
        for i, x in enumerate(rows):
            p = fresh.get(x.get("id"))
            if p is None or not _waits_near(x):
                continue
            if p.get("readAt") != (x.get("plan") or {}).get("readAt"):
                continue  # read again since: the next 5m run brings its own
            plan = dict(x["plan"])
            plan["nearAt"] = int(p["nearAt"])
            for k in _NEAR_KEYS[1:]:
                if _num(p.get(k)):
                    plan[k] = float(p[k])
            rows[i] = dict(x, plan=plan)
            changed.append(x["id"])
        if changed:
            _write_backtest_trades(reviews_dir, rows)
    return changed


def settle_live(reviews_dir, minutes, now=None):
    """The trader: "it shows trades that already closed as still in trade": the server ends every open forward trade itself
    from the stored 1m candles (minutes(coin, from, to) -> rows), whatever the detector last said and however old the trade
    is (the detector reads only its window). A loss goes to review as at import. Returns the trades ended."""
    now = clock.now_ms() if now is None else now
    opened = open_live(backtest_trades(reviews_dir))
    ended = {}
    for x in opened:
        try:
            rows = minutes(
                x["coin"], int(x["orderAt"]), now
            )  # no time exit, every minute to now
        except Exception:  # noqa: BLE001 - a coin whose candles cannot be read waits for the next round
            continue
        got = outcome_from_minutes(
            x, rows or [], now, coin_tick(x["coin"], minutes, int(x["orderAt"]))
        )
        waits = (x.get("live") or {}).get("state") == "entry"
        if got and (got["exit"] or waits):  # ended, or a waiting order that filled
            ended[x["id"]] = got
    if not ended:
        return []
    with _lock:
        items = backtest_trades(reviews_dir)
        for i, x in enumerate(items):
            g = ended.get(x["id"])
            if not g or (x.get("result") or {}).get("exit"):
                continue
            if g["exit"]:
                items[i] = dict(
                    x,
                    result={"exit": g["exit"], "R": g["R"], "at": g["at"]},
                    live=dict(x.get("live") or {}, state="closed"),
                    settledBy="server",
                )
            else:  # the order filled: in the trade since its fill
                items[i] = dict(
                    x,
                    live=dict(x.get("live") or {}, state="active", since=g["filledAt"]),
                )
        _write_backtest_trades(reviews_dir, items)
    return [fid for fid, g in ended.items() if g["exit"]]


def _review_name(setup, n=120):
    s = str(setup or "").strip()
    if len(s) <= n:
        return s
    cut = s[:n].rsplit(", ", 1)[0]
    return cut if len(cut) >= 20 else s[:n]


def untake_backtest_trade(reviews_dir, fid):
    """The trader: "I want to be able to remove it from review as well, and not delete the trade itself": the review copy
    goes to the bin (Restore brings it back), the system's trade stays in Forward or Backtest, ready to be added again, and a
    loss taken out is not sent back to review by itself."""
    x = next((f for f in backtest_trades(reviews_dir) if f.get("id") == fid), None)
    if x is None:
        raise StoreError("unknown backtest trade")
    if x.get("tradeId"):
        try:
            reviews_store.delete(reviews_dir, x["tradeId"])
        except StoreError:
            pass  # the review was gone already
    return _set_backtest_trade(
        reviews_dir,
        fid,
        lambda f: dict(
            {k: v for k, v in f.items() if k not in ("tradeId", "takenAt")},
            status="new",
            keptOut=True,
        ),
    )


def take_backtest_trade(reviews_dir, fid):
    """The trader takes a backtest trade to the review: a new trade of their own at its position, named as its setup, waiting for Go. The backtest trade remembers the trade."""
    x = next((f for f in backtest_trades(reviews_dir) if f.get("id") == fid), None)
    if x is None:
        raise StoreError("unknown backtest trade")
    if x.get("status") == "taken" and x.get("tradeId"):
        return x, reviews_store.get(reviews_dir, x["tradeId"])
    trade = reviews_store.create(
        reviews_dir,
        {
            "coin": x["coin"],
            "tf": x["tf"],
            "side": x["side"],
            "entryTime": x["orderAt"],
            "entry": x["entry"],
            "stop": x["stop"],
            "target": x["target"],
            # a review's name holds 120 characters, a setup's name up to 300 (its conditions): the family, then as much of
            # the rest as fits (a long name made every import fail from 2026-10-18 22:06 on)
            "name": _family(x.get("setup") or "")
            or _review_name(
                x.get("setup") or ""
            ),  # the family, one name for every variant
        },
    )
    done = _set_backtest_trade(
        reviews_dir,
        fid,
        lambda f: dict(
            f,
            status="taken",
            tradeId=trade["id"],
            takenAt=reviews_files._now(),
        ),
    )
    return done, trade


def reopen_backtest_trade(reviews_dir, fid):
    return _set_backtest_trade(
        reviews_dir,
        fid,
        lambda f: {
            k: v
            for k, v in dict(f, status="new").items()
            if k not in ("why", "dismissedAt")
        },
    )


# the trader: "a reset button in settings where it deletes all forward tests and reviews and the deleted trades ... and
# delete accounts ... So it only keeps the system with its setups and families": the forward test (the live rows), every review
# and the bin, the day's logs and what was notified go, each file copied whole into `backup_dir` first. The backtest rows,
# the setups and the families stay.
FRESH_FILES = (
    "backtest-trades.json",
    "trades.json",
    "trades-log.jsonl",
    "live-moments.jsonl",
    "detector-runs.jsonl",
    "notified.json",
    "system-notes.json",
    "live-shown.json",
)


def start_fresh(reviews_dir, backup_dir):
    import shutil

    with _lock:
        os.makedirs(backup_dir, exist_ok=True)
        for name in FRESH_FILES:
            src = (
                _backtest_trades_path(reviews_dir)
                if name == BACKTEST_FILE
                else os.path.join(reviews_dir, name)
            )
            if os.path.exists(src):
                shutil.copy2(src, os.path.join(backup_dir, name))
        old = backtest_trades(reviews_dir)
        kept = [x for x in old if x.get("source") != "live"]
        _write_backtest_trades(reviews_dir, kept)
        path, log = reviews_store._paths(reviews_dir)
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump([], f)
        reviews_files.replace_file(tmp, path)
        for name in FRESH_FILES[2:]:
            try:
                os.remove(os.path.join(reviews_dir, name))
            except FileNotFoundError:
                pass
        return {"forward": len(old) - len(kept), "kept": len(kept)}
