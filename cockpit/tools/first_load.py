#!/usr/bin/env python3
"""The first load of the Kraken candle history, as one job (PLATFORM-READY.md, blocks D and F).

  npm run first-load                                  says the job's state, and starts it in the background if it does not run
  python cockpit/tools/first_load.py status           says the job's state only
  python cockpit/tools/first_load.py run [COINS]      the job itself, in this terminal (the server and npm run first-load
                                                      start it so, detached: it outlives them, the terminal and the browser)

What it does, in this order, with the calls of `kraken_history.py import` then `fill`, so the candles are the same:
  1. the higher candles a stop left out, built from the minutes (History.finish_pending)
  2. the free space, and a judgment of how long
  3. the archive of every market, BTC, ETH and SOL in front, one reader (Kraken's blocks came no faster four at once)
  4. the trades since the archive in the same order, up to WORKERS markets side by side, each on its own connection, one
     call a second each (Kraken answered 8 pairs side by side with no refusal, measured on 8 December). A futures market
     comes from Kraken's futures candles here, as `fill` does it
  5. the higher candles made whole again
  6. every spot market checked against Kraken's own candles, as `kraken_history.py repair` does it: the last 720 hourly,
     4-hour and daily ones. A candle that differs is built again from Kraken's trades (Kraken's archive file is short of
     trades on some days: 2026-06-23 in 14 markets, found on 9 December)
  7. the first build of the market map, market by market, with no cut
It writes its state to the jobs folder (desk_status.write_job) a few times a minute, logs its pace once an hour to its own
file beside the server's log, keeps Windows awake while it runs, and goes on after any break: run again, it continues from
where the data ends. One job at a time (a lock file beside the history). Nothing is ever deleted to make room.
"""

import collections
import logging
import os
import shutil
import subprocess
import sys
import threading
import time
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "server"))
import console_log  # noqa: E402
import no_window  # noqa: E402

no_window.install()  # the job runs under pythonw: node, the map's builder, opens no blank window (no_window.py)
import desk_status  # noqa: E402
import first_load_state as S  # noqa: E402
import history_keeper  # noqa: E402
import kraken_history as K  # noqa: E402
import markets  # noqa: E402
import node_path  # noqa: E402
import power  # noqa: E402

MIN = K.MIN
WORKERS = 8  # the cap: markets filled side by side (Kraken's trades answered 8 pairs at once, 8 December)
PAUSE = 1.1  # seconds between two calls of one market, as `fill` waits
SLICE_CALLS = (
    200  # as `fill`: after each slice the higher candles of what it added are built
)
FRONT = ("BTC", "ETH", "SOL")
MARGIN_BYTES = (
    2 * 10**9
)  # free space kept before each market: the load stops before the disk is full
WHOLE_BYTES = (
    10 * 10**9
)  # a judgment: the whole history of the 73 markets and its map ("7 GB or more", CLAUDE.md)
WRITE_EVERY_S = 15.0  # the state file, a few times a minute
PACE_LOG_EVERY_S = 3600.0  # the pace in the log, once an hour
PACE_WINDOW_S = 600.0  # the pace is measured over the last ten minutes
RETRY_MAX_S = (
    600.0  # a failed step waits 30 s, then twice as long each time, at most 10 minutes
)
LOCK_WAIT_S = 5.0
MAP_SCRIPT = os.path.join(HERE, "build-map.js")
REPAIR_INTERVALS = (
    60,
    240,
    1440,
)  # Kraken's hourly, 4-hour and daily candles, as `kraken_history.py repair`
# judgments for the time it says before it begins (the repo's timing of ALGO: 2.7 minutes of import, 19.1 of fill for
# about 10 weeks of trades), never shown as a measure
JUDGE_ARCHIVE_S = 3 * 60
JUDGE_FILL_S_PER_WEEK = 2 * 60
JUDGE_MAP_S = 60


class Stop(Exception):
    """The job stops and says why (the disk is nearly full). The next start goes on from where the data ends."""


class Halted(Exception):
    """The job was asked to end (the trader paused it): raised at the next wait between two calls to Kraken. Each piece
    ends whole or not at all, as after any stop, and the next start goes on from where the data ends."""


def is_futures(coin):
    return markets.is_futures_pair(K.PAIRS[coin])


def first_trade_ms(coin):
    """The minute of a spot market's first trade on Kraken, for a market in no archive (as kraken_history.py fill)."""
    trades, _ = K.fetch_trades(K.PAIRS[coin], 0)
    return int(trades[0][2] * 1000) // MIN * MIN if trades else None


def ordered(coins):
    """BTC, ETH and SOL in front, then the list's own order."""
    coins = list(coins)
    return [c for c in FRONT if c in coins] + [c for c in coins if c not in FRONT]


def map_command(coin, full=True):
    """The builder of the market map for one market (tools/build-map.js, unchanged). full: from its start. Without it the
    builder goes on from where the market's map ends, and builds from the start by itself when it has no map or one of an
    older version (a continued map equals a full one: tests/build-map.test.js)."""
    return [node_path.node(), "--no-warnings", MAP_SCRIPT, "--coins", coin] + (
        ["--full"] if full else []
    )


def berlin(ms, now_ms=None):
    """A Berlin time: 14:05 today, Fri 18:02 another day of the week, 3 Dec 18:02 later."""
    return desk_status.when(ms, now_ms or int(time.time() * 1000)) if ms else "-"


def gb(n):
    return f"{n / 1e9:.1f} GB"


class Pace:
    """Units of work (markets, a market's part counted as its share) against time, over the last ten minutes."""

    def __init__(self, window=PACE_WINDOW_S):
        self.window, self.samples = window, collections.deque()

    def add(self, t, units):
        self.samples.append((t, units))
        while len(self.samples) > 2 and self.samples[1][0] <= t - self.window:
            self.samples.popleft()

    def reset(self):
        self.samples.clear()

    def per_hour(self):
        """Measured units an hour over the window (the oldest sample read at the window's start), or None while less
        than a minute is measured or nothing moved."""
        if len(self.samples) < 2:
            return None
        (t0, u0), (t1, u1) = self.samples[0], self.samples[-1]
        start = max(t0, t1 - self.window)
        if (
            start > t0
        ):  # the units at the window's start, read between the two samples around it
            (a, ua), (b, ub) = self.samples[0], self.samples[1]
            u0 = ua + (ub - ua) * (start - a) / (b - a) if b > a else ub
        if t1 - start < 60 or u1 <= u0:
            return None
        return (u1 - u0) / (t1 - start) * 3600


class Job:
    def __init__(
        self,
        coins=None,
        path=None,
        log=None,
        disk=shutil.disk_usage,
        clock=time.time,
        sleep=None,
        map_cmd=None,
        workers=WORKERS,
    ):
        self.coins = ordered(coins or K.PAIRS)
        self.path = path or K.default_db()
        self.say = log or console_log.job("first-load")
        self.disk, self.clock, self.workers = disk, clock, workers
        self.map_cmd = map_cmd or (lambda coin, full=True: map_command(coin, full))
        self.halt = threading.Event()
        self.paused = False  # the trader paused it (first_load_state.set_paused)
        self.sleep = sleep or self.halt.wait
        self.lock = threading.RLock()
        self.step = None
        self.stopped = None
        self.markets = {
            c: {"step": None, "reach": None, "done": False} for c in self.coins
        }
        self.mapped = []
        self.checked = []  # the markets checked against Kraken's own candles (the repair step)
        # the markets whose candles the check repaired: their map is built from the start, the past changed under it. Any
        # other market's map goes on from where it ends (2026-12-09: a run on a full history built all 73 maps again)
        self.repaired = []
        self.repairs_known = True  # False: a run before this one checked markets without keeping which it repaired
        # each market's share of a step's work, for the time left: its minutes of history in the steps that read the
        # candles (a market of 8 years is not a market of 8 months). Equal in the steps that load them
        self.weights = {}
        # the last failed try of the step and when the next one comes: said on the page until the step goes on
        self.retry = None
        self.in_work = []
        self.units = {}  # coin -> its share of the step done, 0 to 1
        self.pace = Pace()
        self.started_at = int(self.clock() * 1000)
        self.paced_at = self.clock()
        self.h = None

    # ---- the state file
    def carry_over(self, h):
        """A job run again keeps what the last one finished: a market done (the keeper owns it now) and its map."""
        prev = S.read(fresh=True)
        if not prev:
            return
        for c, m in (prev.get("markets") or {}).items():
            if c in self.markets and m.get("done") and h.covered_until(c) is not None:
                self.markets[c].update(
                    done=True, step=m.get("step"), reach=m.get("reach")
                )
        # a market mapped by a run before stays mapped only while the map holds it: a map lost or replaced since (a restore)
        # would else be skipped for ever, and the server start the job again every ten minutes
        built = S.built_maps()
        self.mapped = [
            c
            for c in prev.get("mapped") or []
            if c in self.markets
            and self.markets[c]["done"]
            and (built is None or c in built)
        ]
        self.checked = [
            c
            for c in prev.get("checked") or []
            if c in self.markets and self.markets[c]["done"]
        ]
        self.repaired = [c for c in prev.get("repaired") or [] if c in self.markets]
        # a run of the code before 2026-12-09 checked markets but kept no list of the repaired: any of them may have changed
        # under its map, so every map still to build is built from the start (a continued map would keep stale events)
        self.repairs_known = isinstance(prev.get("repaired"), list) or not prev.get(
            "checked"
        )

    def snapshot(self, state="running", reason=None):
        with self.lock:
            now = self.clock()
            # every step counts every market (2026-12-09: the archives counted 66, then the trades 73, and the trader saw
            # the total change): a futures market has no archive, it is done with that step at once
            total = len(self.coins)
            done = round(sum(1 for v in self.units.values() if v >= 1))
            units = self.work_done()
            self.pace.add(now, units)
            per = self.pace.per_hour()
            eta = (
                int((now + (total - units) / per * 3600) * 1000)
                if per and state == "running"
                else None
            )
            return {
                "job": S.JOB,
                "pid": os.getpid(),
                "state": state,
                "step": self.step,
                "reason": reason,
                "startedAt": self.started_at,
                "updatedAt": int(now * 1000),
                "done": done if state != "done" else len(self.coins),
                "total": total if state != "done" else len(self.coins),
                "current": self.in_work[0] if self.in_work else None,
                "markets": {c: dict(m) for c, m in self.markets.items()},
                "pace": {
                    "perHour": round(per, 2),
                    "over": "the whole step"
                    if self.step == "map"
                    else "the last ten minutes",
                }
                if per
                else None,
                "eta": eta,
                # the step's work done, 0 to 1, each market weighed by its history (the top bar's loader)
                "share": 1.0
                if state == "done"
                else round(units / total, 4)
                if total
                else 0.0,
                # beyond the shape of desk_status: what a run again needs, and where the log is
                "mapped": list(self.mapped),
                "checked": list(self.checked),
                # None while not known: an empty list would tell the next run that nothing was repaired (2026-12-09: a run
                # restarted after one that did not know continued every map)
                "repaired": list(self.repaired) if self.repairs_known else None,
                "retry": dict(self.retry) if self.retry else None,
                "inWork": list(self.in_work),
                "log": console_log.log_file("first-load.log"),
            }

    def write(self, state="running", reason=None):
        snap = self.snapshot(state, reason)
        desk_status.write_job(snap)
        S._cache.update(at=-1e18)  # the server in this process (a test) reads it again
        return snap

    def work_done(self):
        """The step's work done, in markets: each market's share of it weighed by its weight (all equal: the markets done)."""
        w = self.weights
        if not w:
            return sum(min(1.0, v) for v in self.units.values())
        total = sum(w.get(c, 1.0) for c in self.coins) or 1.0
        done = sum(min(1.0, self.units.get(c, 0.0)) * w.get(c, 1.0) for c in self.coins)
        return done / total * len(self.coins)

    def step_weights(self, step):
        """Each market's minutes of history, for the steps that read the candles. Equal (empty) for the steps that load them."""
        if step not in ("higher", "repair", "map") or getattr(self, "h", None) is None:
            return {}
        out = {}
        for c in self.coins:
            try:
                out[c] = max(1.0, sum(b - a for a, b in self.h.spans(c)) / 60000)
            except Exception:  # noqa: BLE001 - a market not readable counts as one minute
                out[c] = 1.0
        return out

    def set_step(self, step):
        weights = self.step_weights(step)
        with self.lock:
            self.step = step
            self.units = {}
            self.weights = weights
            # the map's build is the computer's own work, steady: its pace over the whole step, so one market of 11 minutes
            # never swings the time left (2026-12-09, measured: 0.4 s to 11 minutes a market). The steps that fetch from
            # Kraken keep the last ten minutes: the line changes, the time left follows it
            self.pace = Pace(window=float("inf") if step == "map" else PACE_WINDOW_S)
        self.write()

    def writer(self):
        """The state a few times a minute, and the pace in the log once an hour, until the job ends. Each second it looks
        for the trader's pause (the page's button): the job then ends at its next call to Kraken."""
        wrote = time.monotonic()
        while not self.halt.wait(1.0):
            if self.pause_asked():
                return
            if time.monotonic() - wrote < WRITE_EVERY_S:
                continue
            wrote = time.monotonic()
            try:
                self.tick()
            except Exception as e:  # noqa: BLE001 - the next write tries again
                self.say(f"the state file could not be written: {e}")

    def pause_asked(self):
        if S.pause_asked():
            self.paused = True
            self.halt.set()
        return self.paused

    def nap(self, seconds):
        """The wait between two calls to Kraken: it ends the job's work at once when the job is asked to end."""
        if self.halt.is_set():
            raise Halted()
        if seconds > 0:
            self.halt.wait(seconds)
        if self.halt.is_set():
            raise Halted()

    def tick(self):
        snap = self.write()
        if self.clock() - self.paced_at >= PACE_LOG_EVERY_S:
            self.paced_at = self.clock()
            self.say(self.pace_line(snap), level=logging.INFO)
        return snap

    def pace_line(self, snap):
        per = (snap.get("pace") or {}).get("perHour")
        left = (
            f"this step ends about {berlin(snap['eta'], snap['updatedAt'])} Berlin"
            if snap.get("eta")
            else "the time left is not measured yet"
        )
        work = ", ".join(snap.get("inWork") or []) or "none"
        return (
            f"pace: {snap['step']}, {snap['done']} of {snap['total']} markets, in work {work}, "
            + (f"{per:g} markets an hour over the last ten minutes, " if per else "")
            + left
        )

    # ---- the free space
    def free(self):
        folder = os.path.dirname(os.path.abspath(self.path))
        os.makedirs(folder, exist_ok=True)
        return self.disk(folder).free

    def check_space(self, coin=None):
        free = self.free()
        if free < MARGIN_BYTES:
            where = f" before {coin}" if coin else ""
            raise Stop(
                f"The disk is nearly full: {gb(free)} free{where}, the load keeps {gb(MARGIN_BYTES)}. "
                "Make room, then it goes on by itself"
            )
        return free

    def judge(self):
        """Before it begins: the free space and a judgment of how long, in one line each."""
        free = self.check_space()
        try:
            size = os.path.getsize(self.path)
        except OSError:
            size = 0
        need = max(0, WHOLE_BYTES - size)
        self.say(
            f"free space {gb(free)}, the history holds {gb(size)} and needs about {gb(need)} more (a judgment)",
            level=logging.INFO,
        )
        if free - need < MARGIN_BYTES:
            raise Stop(
                f"The disk is too small for the history: {gb(free)} free, about {gb(need)} needed and "
                f"{gb(MARGIN_BYTES)} kept. Make room, then it goes on by itself"
            )
        now = int(self.clock() * 1000)
        todo = [c for c in self.coins if not self.markets[c]["done"]]
        archives = sum(
            1 for c in todo if not is_futures(c) and self.h.covered_until(c) is None
        )
        weeks = sum(
            (now - (self.h.covered_until(c) or K.QUARTERS[-1][2])) / (7 * 86400000)
            for c in todo
        )
        secs = (
            archives * JUDGE_ARCHIVE_S
            + weeks * JUDGE_FILL_S_PER_WEEK / max(1, min(self.workers, len(todo) or 1))
            + (len(self.coins) - len(self.mapped)) * JUDGE_MAP_S
        )
        self.say(
            f"{len(todo)} markets to load, {archives} of them from the archives: about {secs / 3600:.1f} hours "
            "(a judgment, the measured pace follows in the log every hour)",
            level=logging.INFO,
        )
        return secs

    # ---- the steps
    def spot(self):
        return [c for c in self.coins if not is_futures(c)]

    def working(self, coin, on=True):
        with self.lock:
            if on and coin not in self.in_work:
                self.in_work.append(coin)
            elif not on and coin in self.in_work:
                self.in_work.remove(coin)

    def archives(self):
        """Every spot market's archive, as `kraken_history.py import` does it: the full archive for a market with no
        history, then each quarterly archive it is not covered past. One market after the other, one reader."""
        h, opened = self.h, {}

        def archive(name, parts):
            if name not in opened:
                r = K.RemoteParts(base=K.ARCHIVE_BASE, name=name, parts=parts)
                z = zipfile.ZipFile(r)
                opened[name] = (r, z, K.archive_members(z))
            return opened[name]

        for coin in self.coins:
            if is_futures(coin):
                self.markets[coin]["step"] = "archives"
                self.units[coin] = 1  # no archive: nothing to load in this step
        for coin in self.spot():
            m = self.markets[coin]
            if m["done"] or (h.covered_until(coin) or 0) >= K.QUARTERS[-1][2]:
                self.units[coin] = 1
                continue
            if self.halt.is_set():
                return
            self.check_space(coin)
            m["step"] = "archives"
            self.working(coin)
            try:
                if not h.covered_until(coin):
                    r, z, members = archive(K.ARCHIVE_FULL, K.ARCHIVE_PARTS)
                    if coin not in members:
                        self.say(
                            f"{coin}: not in the full archive (listed after it)",
                            level=logging.INFO,
                        )
                    else:
                        t0 = time.time()
                        n, a, b = h.import_archive_member(coin, z, members[coin])
                        h.rebuild_agg(coin)
                        self.say(
                            f"{coin}: {n} candles from the full archive, {time.time() - t0:.0f} s",
                            level=logging.INFO,
                        )
                for name, q0, q1 in K.QUARTERS:
                    cov = h.covered_until(coin)
                    if (cov or 0) >= q1:
                        continue
                    r, z, members = archive(name, 0)
                    if coin not in members:
                        self.say(f"{coin}: not in {name}", level=logging.DEBUG)
                        continue
                    if cov and cov < q0:
                        self.say(
                            f"{coin}: covered only to before {name} starts: the trades close it",
                            level=logging.DEBUG,
                        )
                        continue
                    t0 = time.time()
                    n, a, b = h.import_archive_member(
                        coin, z, members[coin], start_ms=q0, end_ms=q1
                    )
                    h.rebuild_agg(coin, frm=q0 if cov else None)
                    self.say(
                        f"{coin}: {n} candles from {name}, {time.time() - t0:.0f} s",
                        level=logging.INFO,
                    )
                m["reach"] = h.covered_until(coin)
                self.units[coin] = 1
            finally:
                self.working(coin, False)

    def fill_one(self, h, coin):
        """One market from the end of its coverage to now, as `kraken_history.py fill` does it: slices of SLICE_CALLS
        calls, the higher candles of each slice built after it."""
        m = self.markets[coin]
        m["step"] = "trades"
        start_reach = h.covered_until(coin)
        t0, calls = time.time(), 0
        while not self.halt.is_set():
            self.check_space(coin)
            before = h.covered_until(coin)
            start = None
            if before is None and not is_futures(coin):
                start = first_trade_ms(
                    coin
                )  # a market in no archive starts at its first trade
                if start is None:
                    self.say(
                        f"{coin}: no trade on Kraken yet, nothing to load",
                        level=logging.INFO,
                    )
                    break
            n = h.fill_trades(
                coin,
                log=lambda x: self.say(x, level=logging.DEBUG),
                max_calls=SLICE_CALLS,
                start_ms=start,
                pause=PAUSE,
                sleep=self.nap,
            )
            calls += n
            h.rebuild_agg(coin, frm=before)
            reach = h.covered_until(coin)
            with self.lock:
                m["reach"] = reach
                a = start_reach if start_reach is not None else start
                now = self.clock() * 1000
                if reach and a is not None and now > a:
                    self.units[coin] = min(0.99, max(0.0, (reach - a) / (now - a)))
            if n < SLICE_CALLS or reach == before:
                break
        else:
            return False
        with self.lock:
            m["done"] = True
            self.units[coin] = 1
        self.write()  # at once: the keeper takes this market over, a job run again leaves it
        self.say(
            f"{coin}: loaded to now, {calls} calls, {time.time() - t0:.0f} s",
            level=logging.INFO,
        )
        return True

    def trades(self):
        """Every market not done, up to self.workers side by side. A market is in one worker only, and each worker has
        its own connection to the history. A failure waits and goes on from where the data ends."""
        todo = collections.deque(c for c in self.coins if not self.markets[c]["done"])
        for c in self.coins:
            if self.markets[c]["done"]:
                self.units[c] = 1
        take = threading.Lock()
        problems = []

        def worker():
            h = K.History(self.path)
            try:
                while not self.halt.is_set():
                    with take:
                        if not todo:
                            return
                        coin = todo.popleft()
                    self.working(coin)
                    wait = 30.0
                    try:
                        while not self.halt.is_set():
                            try:
                                if self.fill_one(h, coin) is not None:
                                    break
                            except Stop as e:
                                problems.append(e)
                                self.halt.set()
                                return
                            except Halted:
                                return
                            except Exception as e:  # noqa: BLE001 - the line, Kraken's limit, a locked file: go on
                                self.say(
                                    f"{coin}: the load failed: {str(e)[:160]}, trying again in {wait:.0f} s"
                                )
                                self.sleep(wait)
                                wait = min(RETRY_MAX_S, wait * 2)
                    finally:
                        self.working(coin, False)
            finally:
                h.close()

        threads = [
            threading.Thread(target=worker, daemon=True, name=f"first-load-{i}")
            for i in range(max(1, min(self.workers, len(todo))))
        ]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        if problems:
            raise problems[0]

    def repairs(self):
        """Every market against Kraken's own candles, as `kraken_history.py repair` does it: its last 720 hourly, 4-hour
        and daily candles (30, 120 and 720 days). A candle that differs is built again from Kraken's trades (History.audit).
        A futures market's minutes are Kraken's own candles: nothing to check. A market checked stays checked: a job run
        again checks the ones that are left, and a day it already tried is not tried again (History.audit's record)."""
        for coin in self.coins:
            if coin in self.checked:
                self.units[coin] = 1
        for coin in self.coins:
            if coin in self.checked or self.halt.is_set():
                continue
            self.markets[coin]["step"] = "repair"
            self.working(coin)
            try:
                tried = []
                if not is_futures(coin) and self.h.covered_until(coin) is not None:
                    for i, interval in enumerate(REPAIR_INTERVALS):
                        if i:
                            self.nap(PAUSE)
                        tried += self.h.audit(
                            coin,
                            hours=720,
                            interval=interval,
                            max_repairs=None,
                            pause=PAUSE,
                            sleep=self.nap,
                            log=lambda x: self.say(x, level=logging.INFO),
                        )
                if self.halt.is_set():
                    return
                fixed = sum(1 for r in tried if r["fixed"])
                with self.lock:
                    self.checked.append(coin)
                    if fixed:
                        self.repaired.append(coin)
                    self.units[coin] = 1
                self.write()  # at once: a job run again never checks it twice
                self.say(
                    f"{coin}: checked against Kraken's own candles, {len(tried)} differed, {fixed} repaired",
                    level=logging.INFO,
                )
            finally:
                self.working(coin, False)

    def maps(self):
        """The first build of the market map, market by market, each timed, with no cut. A market built stays built: a
        job run again builds the ones that are left."""
        for coin in self.coins:
            if coin in self.mapped:
                self.units[coin] = 1
        for coin in self.coins:
            if coin in self.mapped or self.halt.is_set():
                continue
            self.check_space(coin)
            self.markets[coin]["step"] = "map"
            self.working(coin)
            try:
                t0 = time.time()
                p = subprocess.Popen(
                    self.map_cmd(coin, coin in self.repaired or not self.repairs_known),
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                    text=True,
                )
                while (
                    True
                ):  # no time limit: never cut, only ended by the trader's pause
                    try:
                        out, err = p.communicate(timeout=1.0)
                        break
                    except subprocess.TimeoutExpired:
                        if self.pause_asked():
                            p.kill()
                            p.communicate()
                            raise Halted()
                if p.returncode != 0:
                    raise RuntimeError(
                        f"{coin}: the map build failed: {(err or out or '').strip()[-300:]}"
                    )
                with self.lock:
                    self.mapped.append(coin)
                    self.units[coin] = 1
                self.write()  # at once: a job run again never builds it twice
                self.say(
                    f"{coin}: map built in {time.time() - t0:.1f} s", level=logging.INFO
                )
            finally:
                self.working(coin, False)

    def until_done(self, step, fn):
        """A step run until it ends: a failure (the line, Kraken, a locked file) waits, longer each time, and goes on
        from where the data ends. A Stop ends the job."""
        self.set_step(step)
        wait = 30.0
        while not self.halt.is_set():
            try:
                fn()
                self.retry = None
                return
            except Stop:
                raise
            except Halted:
                return
            except Exception as e:  # noqa: BLE001 - goes on after any break
                self.say(
                    f"the {step} step failed: {str(e)[:200]}, trying again in {wait:.0f} s"
                )
                at = int(self.clock() * 1000)
                self.retry = {
                    "step": step,
                    "why": str(e)[:200],
                    "at": at,
                    "next": at + int(wait * 1000),
                }
                self.write()
                self.sleep(wait)
                wait = min(RETRY_MAX_S, wait * 2)

    # ---- the whole job
    def run(self):
        """The job. Returns 0 when done, 1 when stopped (its reason is in the state file and the log), 2 when another
        job holds the lock."""
        lock = None
        t_end = time.monotonic() + LOCK_WAIT_S
        while lock is None:
            lock = history_keeper.take_lock(S.lock_path())
            if lock is None:
                if time.monotonic() >= t_end:
                    self.say(
                        "the first load already runs: this one ends", level=logging.INFO
                    )
                    return 2
                time.sleep(0.25)
        awake = power.keep_awake(True)
        writer = None
        t0 = time.time()
        end = ("stopped", "the job ended before its end")

        def info(x):
            self.say(x, level=logging.INFO)

        try:
            self.h = K.History(self.path)
            self.carry_over(self.h)
            self.write()
            info(
                f"the first load starts: {len(self.coins)} markets, history {self.path}"
            )
            writer = threading.Thread(
                target=self.writer, daemon=True, name="first-load-state"
            )
            writer.start()
            self.h.finish_pending(log=info)  # what a stop left out, first
            if self.pause_asked():
                end = ("paused", None)
                info("the first load is paused: it goes on when you resume it")
                return 3
            self.judge()
            self.until_done("archives", self.archives)
            self.until_done("trades", self.trades)
            self.until_done("higher", lambda: self.h.finish_pending(log=info))
            self.until_done("repair", self.repairs)
            self.until_done("map", self.maps)
            if self.paused:
                # paused, or resumed while it was ending: then the server starts it again at once
                end = ("paused", None) if S.pause_asked() else ("running", None)
                info("the first load is paused: it goes on when you resume it")
                return 3
            end = ("done", None)
            info(f"the first load is done in {(time.time() - t0) / 3600:.1f} hours")
            return 0
        except Stop as e:
            end = ("stopped", str(e))
            self.say(f"the first load stopped: {e}", level=logging.WARNING)
            return 1
        finally:
            self.halt.set()
            if writer is not None:
                writer.join(timeout=WRITE_EVERY_S + 5)
            try:
                self.write(*end)  # after the writer: nothing writes over the last word
            finally:
                if awake:
                    power.keep_awake(False)
                if self.h is not None:
                    self.h.close()
                lock.close()


def status_lines(state=None, run=None):
    """What `npm run first-load` says: one plain sentence a line."""
    s = S.read(fresh=True) if state is None else state
    run = S.running() if run is None else run
    if not s:
        return ["The first load has not started on this computer."] + (
            ["It runs now."] if run else []
        )
    word = {
        "running": "runs now" if run else "ended without a word (killed, or a break)",
        "paused": "is paused",
        "done": "is done",
        "stopped": "stopped",
    }.get(s["state"], s["state"])
    out = [
        f"The first load {word}.",
        f"Step: {s.get('step') or 'none yet'}, {s.get('done', 0)} of {s.get('total', 0)} markets.",
    ]
    if s.get("inWork"):
        out.append(f"In work: {', '.join(s['inWork'])}.")
    if s.get("pace"):
        out.append(
            f"Pace: {s['pace']['perHour']:g} markets an hour over {s['pace']['over']}."
        )
    if s.get("eta"):
        out.append(f"This step ends about {berlin(s['eta'])} Berlin.")
    if s.get("reason"):
        out.append(f"Why: {s['reason'].rstrip('.')}.")
    if s.get("log"):
        out.append(f"Its log: {s['log']}")
    return out


def main(argv):
    cmd = argv[0] if argv else "start"
    if cmd == "run":
        coins = None
        if len(argv) > 1 and argv[1]:
            coins = [c.strip().upper() for c in argv[1].split(",") if c.strip()]
            bad = [c for c in coins if c not in K.PAIRS]
            if bad:
                print(f"unknown markets: {bad}")
                return 2
        console_log.setup(file_name="first-load.log")
        try:
            return Job(coins).run()
        finally:
            console_log.flush()
    if cmd not in ("start", "status"):
        print(__doc__)
        return 2
    for line in status_lines():
        print(line)
    if cmd == "start":
        if S.pause_asked():  # typed: his word to go on
            S.set_paused(False, starter=lambda: None)
            print("The pause is lifted.")
        if S.running():
            print("It runs already: nothing more to do.")
        else:
            p = S.start()
            print(
                f"Started in the background (process {p.pid}). It goes on when this terminal closes."
            )
            print(f"Its log: {console_log.log_file('first-load.log')}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
