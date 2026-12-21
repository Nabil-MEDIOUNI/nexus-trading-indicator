"""Live and the detector's runner: the server's background work (the history keeper, the detector,
the heartbeat), the open forward trades ended from the stored minutes and from Kraken's newest ones, the day's log and
the Live page's status."""

import json
import logging
import os
import threading
import time
import zoneinfo

import clock
import datetime as dt

import candle_store
import kraken_history
import history_keeper
import simulator_rounds
import readable_days
import backtest_store
import live_detect
import notify
import console_log
import market_map
import shared
import market_candles
import settings_store
import price_alerts
import setup_trades
import accounts_api
import tray
import first_load_state

log = logging.getLogger("nexus")


# ---- the open forward trades ended by the server itself, from the stored minutes
_settled = {"at": 0}
_settle_lock = threading.Lock()


def settle_live():
    """Ends every open forward trade the stored minutes have ended (backtest_store.settle_live). One at a time."""
    if not _settle_lock.acquire(blocking=False):
        return []
    try:
        _settled["at"] = clock.now_s()
        backtest_store.place_exits(
            shared.REVIEWS_DIR, market_candles.minutes_of
        )  # every exit on its minute, no time exit
        return backtest_store.settle_live(shared.REVIEWS_DIR, market_candles.minutes_of)
    finally:
        _settle_lock.release()


# the trader: "closing a trade should be accurate on time, alerted and updated in the application and charts and
# everywhere, and a touch of wick is well enough": the stored minutes come once a minute and the page asks every 30 seconds, so a
# close showed 1 to 3 minutes late. While the trader's book holds an open trade, its coin's newest minutes, the one still forming
# included (a wick that touched is a touch), are read from Kraken every 10 seconds and the trade ends at once; the stored minutes
# stay the record and the check (backtest_store.place_exits puts every exit on its minute).
FAST_SETTLE_S = 10


def mine_open(items):
    """The trader's book's open trades (in it, entered, not ended)."""
    return [
        f
        for f in items
        if (f.get("book") or {}).get("book")
        in (True, "proposed")  # his, or proposed and not yet confirmed
        and f.get("entry")
        and not (f.get("result") or {}).get("exit")
        and (f.get("live") or {}).get("state") in ("active", "entry")
    ]


def settle_mine():
    """One fast settle of the trader's open trades; returns the ids ended (the alerts follow at once)."""
    items, _ = accounts_api.book_now()
    coins = {f["coin"] for f in mine_open(items)}
    if not coins or not _settle_lock.acquire(blocking=False):
        return []
    try:
        got = backtest_store.settle_live(
            shared.REVIEWS_DIR, market_candles.tail_minutes(coins)
        )
    finally:
        _settle_lock.release()
    if got:
        if shared.NOTIFIER is not None:
            shared.NOTIFIER.after_book(*accounts_api.book_now())
    return got


class FastSettle(threading.Thread):
    def __init__(self, every=FAST_SETTLE_S, log=None):
        super().__init__(daemon=True, name="fast-settle")
        self.every, self.log, self._halt = every, log, threading.Event()

    def stop(self):
        self._halt.set()

    def run(self):
        while not self._halt.wait(self.every):
            try:
                settle_mine()
            except Exception as e:  # noqa: BLE001 - the next round tries again; the detector's settle stays the backstop
                if self.log:
                    self.log("fast settle: %s", e)
            try:
                price_alerts.check_alerts()
            except Exception as e:  # noqa: BLE001 - the next round tries again; an open page checks them too
                if self.log:
                    self.log("price alerts: %s", e)


def heartbeat_line(now_ms=None):
    """The hourly sign of life (2026-11-06): how far the history reaches and what the detector does, in one line."""
    now_ms = now_ms or clock.now_ms()
    end = market_candles.history_progress()
    if end is None:
        hist = "no history"
    else:
        late = (now_ms - end) / 60000
        hist = (
            f"history to {dt.datetime.fromtimestamp(end / 1000, console_log.BERLIN):%H:%M} on all {len(candle_store.PAIRS)} markets"
            + (f" ({round(late)} min behind)" if late > 3 else "")
        )
    if shared.DETECTOR is None:
        det = "detector off"
    elif settings_store.load_settings().get("paused"):
        det = "detector paused"
    else:
        n = setup_trades.setups_count()
        det = (
            f"detector running, {n} setup{'s' if n != 1 else ''}"
            if n
            else "detector running, no setup yet"
        )
    return f"{hist}, {det}"


class Heartbeat(threading.Thread):
    def __init__(self, every=3600.0):
        super().__init__(daemon=True, name="heartbeat")
        self.every, self.say, self._halt = (
            every,
            console_log.job("server"),
            threading.Event(),
        )

    def run(self):
        while not self._halt.wait(self.every):
            try:
                self.say(heartbeat_line(), level=logging.INFO)
            except Exception as e:  # noqa: BLE001 - a sign of life never stops the server
                self.say(f"the hourly status could not be read: {e}")


def _jsonl(path):
    try:
        with open(path, encoding="utf-8") as f:
            return [json.loads(x) for x in f if x.strip()]
    except (OSError, ValueError):
        return []


def day_log(day=None):
    """The trader: "there's no assurance on what's going on behind the scenes": one Berlin day of the system, each moment
    at its minute: every check of the detector (said once with its count, each failure apart), every setup that started forming
    and how it ended, every entry and every exit. Newest first."""
    berlin = zoneinfo.ZoneInfo("Europe/Berlin")
    d = dt.date.fromisoformat(day) if day else clock.now(berlin).date()
    t0 = int(dt.datetime(d.year, d.month, d.day, tzinfo=berlin).timestamp() * 1000)
    t1 = t0 + 86400000
    inside = lambda t: isinstance(t, (int, float)) and t0 <= t < t1  # noqa: E731
    runs = [
        r
        for r in _jsonl(os.path.join(shared.REVIEWS_DIR, "detector-runs.jsonl"))
        if inside(r.get("at"))
    ]
    events = []
    for r in runs:
        if not r.get("ok"):
            events.append(
                {
                    "t": r["at"],
                    "kind": "error",
                    "text": f"A check failed: {r.get('error') or 'no answer'}",
                }
            )
        elif r.get("added"):
            events.append(
                {
                    "t": r["at"],
                    "kind": "check",
                    "text": f"A check found {r['added']} new {'row' if r['added'] == 1 else 'rows'}",
                }
            )
    for m in _jsonl(os.path.join(shared.REVIEWS_DIR, "live-moments.jsonl")):
        if inside(m.get("t")):
            events.append(m)
    # which rows were the trader's own (the book took them), so the log can show them apart
    try:
        mine = {
            k
            for k, v in accounts_api.book_now()[1]["marks"].items()
            if (v or {}).get("book") is True
        }
    except Exception:  # noqa: BLE001 (the log never fails on the book)
        mine = set()
    for f in setup_trades.visible_backtest_trades():
        if f.get("source") != "live" or not f.get("entry"):
            continue
        base = {
            "id": f["id"],
            "coin": f.get("coin"),
            "side": f.get("side"),
            "tf": f.get("tf"),
            "kz": f.get("kz"),
            "family": setup_trades.setup_family(f.get("setup")),
            "mine": f["id"] in mine,
        }
        if inside(f.get("orderAt")):
            events.append(
                dict(
                    base,
                    t=f["orderAt"],
                    kind="entry",
                    text=f"Entered at {f['entry']:g}, stop {f.get('stop'):g}, target {f.get('target'):g}",
                )
            )
        r = f.get("result") or {}
        if r.get("exit") and inside(r.get("at")):
            R = r.get("R")
            events.append(
                dict(
                    base,
                    t=r["at"],
                    kind="won" if (R or 0) > 0 else "lost",
                    text=f"{'Won' if (R or 0) > 0 else 'Lost'} {R:+.1f}R at its {r['exit']}"
                    if isinstance(R, (int, float))
                    else f"Ended at its {r['exit']}",
                )
            )
    events.sort(key=lambda e: -e["t"])
    ok = [r for r in runs if r.get("ok")]
    return {
        "day": d.isoformat(),
        "checks": {
            "n": len(runs),
            "ok": len(ok),
            "failed": len(runs) - len(ok),
            "first": runs[0]["at"] if runs else None,
            "last": runs[-1]["at"] if runs else None,
        },
        "events": events,
    }


_brief = {"at": 0.0, "v": None}


def account_brief():
    """The account in a few numbers for the top bar (the book's state), computed at most every 15 seconds."""
    if clock.now_s() - _brief["at"] < 15 and _brief["v"] is not None:
        return _brief["v"]
    items, bk = accounts_api.book_now()
    st = bk["state"]
    # the trader, 2026-10-24: today is the trades that STARTED today, wherever they close (their result at the risk each took)
    d0 = st["today"].get("dayStart") or 0
    # several accounts at once: the top bar shows the first slot's account, by its name, and today counts its trades only
    many = (st.get("slots") or 1) > 1
    today_pct = sum(
        (f.get("result") or {}).get("R") * ((f.get("book") or {}).get("risk") or 0)
        for f in items
        if (f.get("book") or {}).get("book") is True
        and (not many or (f.get("book") or {}).get("accountId") == st["accountId"])
        and (f.get("orderAt") or 0) >= d0
        and isinstance((f.get("result") or {}).get("R"), (int, float))
    )
    v = {
        "n": st["account"],
        "id": st.get("accountId"),
        "slots": st.get("slots") or 1,
        "equityPct": st["equityPct"],
        "targetPct": st["targetPct"],
        "floorPct": st["floorPct"],
        "dayLossPct": st["dayLossPct"],
        "todayPct": round(today_pct, 4),
        "open": st["open"],
    }
    _brief.update(at=clock.now_s(), v=v)
    return v


def live_status():
    """What the page needs to trust what it shows: the detector's state, and last night's self-check and refresh,
    so the top bar says when the system found a fault in itself."""
    out = (
        {"lastRunAt": None, "catchingUp": False, "detector": False}
        if shared.DETECTOR is None
        else dict(shared.DETECTOR.status(), detector=True)
    )
    out["paused"] = bool(settings_store.load_settings().get("paused"))
    out["pageRings"] = (
        notify.page_open()
    )  # a visible page rings the computer itself (block J)
    try:
        out["account"] = account_brief()
    except Exception as e:  # noqa: BLE001 (the status always answers: the chip must never go blank)
        log.warning("the account summary failed: %s", e)
        out["account"] = None
    return out


_work_lock = None  # the open lock file: this server does the computer's background work while it lives
DETECT_SUMMARY_S = 900  # the terminal's line about the detector: after the first run, then once every 15 minutes
_tally = {"runs": 0, "since": None, "states": {}, "first": True}


def after_near():
    """A near warning found between two runs went on its row: the alerts read the account at once."""
    if shared.NOTIFIER is not None:
        shared.NOTIFIER.after_book(*accounts_api.book_now())


def after_detection(rows):
    """After each detector run: the alerts, then the log. Each run is a debug line in the file. The terminal hears from
    the detector after its first run and then once every 15 minutes, with what the runs found (2026-11-06: a quiet terminal
    looked dead, a line every five minutes would be noise)."""
    if shared.NOTIFIER is not None:
        shared.NOTIFIER.after_book(*accounts_api.book_now())
    say, rows = console_log.job("detector"), rows or []
    states = {}
    for f in rows:
        k = (f.get("live") or {}).get("state") or "other"
        states[k] = states.get(k, 0) + 1
    say(f"run done: {len(rows)} trades {states}", level=logging.DEBUG)
    t, now = _tally, clock.now_s()
    t["since"] = t["since"] or now
    t["runs"] += 1
    for k, v in states.items():
        t["states"][k] = max(t["states"].get(k, 0), v)
    if not t["first"] and now - t["since"] < DETECT_SUMMARY_S:
        return
    n = setup_trades.setups_count()
    if not n:
        what = (
            "no setup to run (cockpit/setups/setups.json is empty), nothing to detect"
        )
    else:
        st = t["states"]
        what = (
            f"{n} setup{'s' if n != 1 else ''} on {len(candle_store.PAIRS)} markets: {st.get('forming', 0)} forming, {st.get('entry', 0)} waiting "
            f"for their entry, {st.get('active', 0)} in trade"
        )
    runs = (
        "first run"
        if t["first"]
        else f"{t['runs']} runs in {round((now - t['since']) / 60)} min"
    )
    say(f"{runs}: {what}", level=logging.INFO)
    t.update(runs=0, since=now, states={}, first=False)


class HistoryWork(threading.Thread):
    """What starts once the history is here: the keeper and the detector, and the map refresher once the map is here.
    2026-12-08 (PLATFORM-READY.md block D): the server looked once, at its start, so a history made while it ran was
    never kept current until a restart. Now it looks again every `every` seconds, and starts the first load by itself
    when the history is missing or a load began and did not end (first_load_state.ensure_started, every `load_every`)."""

    def __init__(self, every=30.0, load_every=600.0):
        super().__init__(daemon=True, name="history-work")
        self.every, self.load_every = every, load_every
        self.keeper = self.refresher = self.counter = None
        self.loaded_at = -1e18
        self._halt = threading.Event()

    def stop(self):
        self._halt.set()

    def history(self):
        """The keeper, once: it leaves a market the first load has not finished."""
        local = market_candles.candles().local
        if self.keeper is None and local is not None:
            self.keeper = history_keeper.Keeper(
                local,
                log=console_log.job("history"),
                skip=first_load_state.not_loaded,
                # after a break the markets with an open trade come first (block G)
                first=lambda: backtest_store.open_coins(shared.REVIEWS_DIR),
            )
            self.keeper.start()
        return self.keeper

    def days(self):
        """The Simulator's count of the readable days of every market (readable_days.py), then kept current. It starts once
        the history is in: never while the first load still loads it, so no count is made of half a history."""
        local = market_candles.candles().local
        if (
            self.counter is None
            and local is not None
            and not first_load_state.in_progress()
        ):
            self.counter = readable_days.Counter(
                kraken_history.default_db(),
                simulator_rounds.INDEX(),
                list(kraken_history.PAIRS),
                log=console_log.job("days"),
            )
            self.counter.start()
        return self.counter

    def map(self):
        """The map refresher, once the map exists. It waits while the first load runs: the first build is the job's."""
        if self.refresher is None and shared.MAP.available():
            self.refresher = market_map.Refresher(
                shared.COCKPIT_DIR,
                log=console_log.job("map"),
                hold=self.map_holds,
                full=self.map_full,
            )
            self.refresher.start()
        return self.refresher

    def map_holds(self):
        """The map's small steps wait while the first load runs (its first build is the job's), and while a break of
        months is caught up (the build with no cut follows, map_full)."""
        k = self.keeper
        return first_load_state.in_progress() or bool(k and k.map_waits())

    def map_full(self):
        k = self.keeper
        return k.take_map_full() if k is not None else []

    def detector(self):
        """Runs the validated setups on the live candles every five minutes and keeps the live rows of the backtest
        trades, once the history is here."""
        if (
            shared.DETECTOR is None
            and market_candles.candles().local is not None
            and os.environ.get("NEXUS_LIVE_DETECT", "1") != "0"
        ):
            shared.NOTIFIER = notify.Notifier(
                shared.REVIEWS_DIR,
                ready=market_candles.coin_ready,  # no alert from old candles
                alerts=price_alerts.load_alerts,  # the price alerts a break touched, in its summary
            )
            shared.DETECTOR = live_detect.Detector(
                shared.COCKPIT_DIR,
                shared.REVIEWS_DIR,
                log=console_log.job("detector"),
                settle=settle_live,
                fresh=market_candles.history_fresh,
                progress=market_candles.history_progress,
                keep=setup_trades.live_keep,
                after=after_detection,  # the alerts (only the trader's own trades, with no page open) and the log's summary
                paused=lambda: bool(settings_store.load_settings().get("paused")),
                ready=market_candles.history_ready,
                # the near warning at the minute: told at once, and only read while the trader wants one
                told=after_near,
                near_wanted=lambda: (
                    settings_store.load_settings().get("near") is not None
                ),
            )
            shared.DETECTOR.start()
            FastSettle(
                log=console_log.job("settle")
            ).start()  # the trader's own trade ends the moment a wick touches
        return shared.DETECTOR

    def first_load(self):
        """The first load, started by itself when it is wanted and not running (at most every load_every seconds)."""
        if clock.now_s() - self.loaded_at < self.load_every:
            return None
        self.loaded_at = clock.now_s()
        return first_load_state.ensure_started(
            market_candles.candles().local, log=console_log.job("first-load")
        )

    def once(self):
        for step in (self.first_load, self.history, self.days, self.map, self.detector):
            try:
                step()
            except Exception as e:  # noqa: BLE001 - the next look tries again
                log.warning("the history work could not start a part: %s", e)

    def run(self):
        while True:
            self.once()
            if self._halt.wait(self.every):
                return


def background_work(retry=60.0, started=None):
    """The work one server does for the whole computer: the candle warmer, the history keeper and the map builder. A
    second server on the same computer (another port, a test, an assistant's copy) must not do it too: two wrote the same
    databases ("build-map: database is locked") and shared one Kraken limit ("Too many requests"), seen on 2026-10-05. It
    reads what the first one writes, and takes the work over if that one stops."""
    global _work_lock
    path = kraken_history.default_db() + ".keeper.lock"
    said = False
    while True:
        _work_lock = history_keeper.take_lock(path)
        if _work_lock is not None:
            break
        if not said:
            log.info(
                "another Cockpit server on this computer keeps the candles and the market map current: this one reads "
                "what it writes, and takes over if it stops"
            )
            said = True
        time.sleep(retry)
    if said:
        log.info(
            "the other server stopped: this one keeps the candles and the market map current now"
        )
    # Keeps the 5m, 15m and 1H candles of every watchlist coin in the store, so no candle ever slips out of Kraken's window.
    # While the first load runs, a market it has not loaded yet is left to it.
    candle_store.Warmer(
        market_candles.candles(), quiet=first_load_state.not_loaded
    ).start()
    work = HistoryWork()
    work.history()  # the keeper, then (below) the detector, when the history is here
    work.days()  # the Simulator's readable days, counted once the history is in
    work.map()  # keeps the market map current, once it exists (the first load builds it the first time)
    Heartbeat().start()  # one line an hour in the terminal: the history and the detector
    tray.start_tray()  # the icon beside the Windows clock (tools/tray.ps1)
    # the backup set: the first once the desk is ready, then one a week (desk_backup.py). Only the server that keeps the
    # history makes them, and never a probe or a test (no background work there)
    import desk_backup
    import status_api

    desk_backup.start(status_api.desk_ready)
    import lab_watch

    lab_watch.start()  # the lab's watch on live candles, where the lab is in the checkout (research/lab/watch.js)
    work.detector()
    # the history or the map that appear later (the first load makes them), and the first load started by itself
    work.start()
    if started:
        started()
