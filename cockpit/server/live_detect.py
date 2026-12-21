"""Live detection of the validated setups: the server that keeps the data runs `tools/detect-live.js`
every five minutes, 40 seconds after the 5m close so the keeper has the candle, and imports what it prints into the backtest trades
under the source "live" (backtest_store.import_backtest_trades replaces the untouched live trades each time, a taken one keeps its state).
One run at a time, four minutes at most., the trader: "I closed my laptop and when I reopened it it shows trades that already closed as still in trade ... I can't
have the system miss the trades it could have detected". The loop ticks every 15 seconds on the wall clock: a jump of the wall
clock is a wake, and then the detector waits for the keeper to bring every coin's minutes up to date (two minutes at most) and
runs at once, reading back to its last run (14 days at most). Every minute, and after each run, the server ends the open trades
itself from the stored minutes (settle, backtest_store.settle_live). `status()` says when it last ran and whether it is catching up.
Between two runs, 20 seconds after each minute, it reads only the markets of a one-order plan that waits on its near warning
(near_once), so the warning rings at the minute the price came near and not at the next 5m close."""

import json
import os
import subprocess
import threading
import time

import clock

import backtest_store
import node_path
import reviews_files


class Detector(threading.Thread):
    def __init__(
        self,
        cockpit_dir,
        reviews_dir,
        cycle=300.0,
        log=None,
        run=None,
        settle=None,
        fresh=None,
        tick=15.0,
        clock=None,
        progress=None,
        keep=None,
        after=None,
        paused=None,
        ready=None,
        near_run=None,
        told=None,
        near_wanted=None,
    ):
        super().__init__(daemon=True, name="live-detector")
        # what the server lets in of a run's rows (a retired family's new rows out, a setup's trades from before it ran
        # live out); the tests leave it None
        self.keep = keep
        self.after = (
            after  # told the run's rows after each import (server notify.Notifier)
        )
        # the trader paused the system (Settings, the top bar): no run, no catch up; the open trades still settle, and the
        # time paused is never looked back over (the mark moves on with the clock, so resuming starts from that minute)
        self.paused = paused or (lambda: False)
        # (XRP short, 24 Oct 20:10 Berlin: entered at 1.2737, the 20:08 minute's close, while the 5m candle closed at
        # 1.27573): a run on the clock read a coin whose last minute the keeper had not stored yet. A run waits until every coin's
        # minutes reach the 5m close it reads (ready(ms)), 90 seconds at most; the detector never reads past a coin's minutes
        self.ready = ready or (lambda at: True)
        # the near warning at the minute (autolab/questioner/forming.md): a run of the markets that wait on a near only
        # (the tests feed a fake), the alerts told after a near went on a row, and whether the trader wants a near at all
        self._near_run = near_run or self._node_near
        self.told = told
        self.near_wanted = near_wanted or (lambda: True)
        self.script = os.path.join(cockpit_dir, "tools", "detect-live.js")
        self.reviews_dir = reviews_dir
        self.cycle = cycle
        self.log = log or (lambda m: None)
        self._halt = threading.Event()
        self._run = run or self._node  # the tests feed a fake run
        self.last = (
            None  # the last import's counts, for /api/version readers and the tests
        )
        self.settle = settle or (
            lambda: None
        )  # ends the open trades from the stored minutes (server.settle_live)
        self.fresh = fresh or (
            lambda: True
        )  # True when every coin's minutes are up to date (the keeper caught up)
        self.tick = tick
        self.clock = clock or time.time
        # how far every coin's minutes reach (ms, the least of them), for the page's "candles to Tue 14:00"
        self.progress = progress or (lambda: None)
        # the start of the gap being caught up (the last run before it): every look back reaches it until the minutes
        # are complete, so a week closed loses no trade
        self.gap_from = None
        self.catch_tries = 0
        # the wall clock (ms) of the last run that imported, kept on disk: a restart that missed no run is not a gap (the trader,
        # 2026-10-19: "the catching up is stuck forever": every restart had counted as one)
        self._mark = os.path.join(reviews_dir, "detector.json")
        self.last_ok = self._read_mark()
        self.last_error = None  # the last failure in words, for the page (None once a run went through)
        self.last_error_at = None  # and when it happened (ms)
        self.retry_at = (
            0  # a catch up that failed tries again after a minute, not every tick
        )
        # the wall clock (ms) of the gap still being caught up (a start after a gap, a wake), else None
        self.woke_at = int(self.clock() * 1000) if self.needs_catch_up() else None
        # block J: the last wake (ms), kept after the catch up ends, so a step from before it never rings as news; and
        # the break a run is reading back ({from, to, final}, None outside a catch up), for the one summary after it
        self.last_wake = self.woke_at
        self.run_break = None
        # what a catch up is doing (the trader: "it takes so long, I don't know why"): "candles" while the keeper brings the
        # minutes up to date (seconds: the page waits), "detecting" while the run back reads them (the page shows its rows, which
        # the server already ended from the fresh minutes)
        self.phase = "candles" if self.woke_at else None
        # the moments a setup asked a run at (tools/detect-live.js wake: an order minute), ms, from the last run. The next
        # one past is run 20 seconds after its minute, once the keeper stored that minute (wake_due)
        self.wakes = []

    def stop(self):
        self._halt.set()

    def _node(self, since=None):
        args = [node_path.node(), "--no-warnings", self.script]
        if since:
            args += ["--since", str(int(since))]
        r = subprocess.run(
            args,
            capture_output=True,
            text=True,
            # a run that makes a coin's zone seed from the whole history (a first start, a month closed) takes a few minutes
            timeout=900,
            # the trader: "it takes time to switch between pages and coins": a run takes the computer's cores for about 14
            # seconds every five minutes, below normal priority the page and the server answer first
            creationflags=getattr(subprocess, "BELOW_NORMAL_PRIORITY_CLASS", 0),
        )
        if r.returncode != 0:
            raise RuntimeError((r.stderr or r.stdout or "")[-300:])
        return json.loads(r.stdout or "{}")

    def _node_near(self, coins):
        """The detector on these markets only, read to this moment: the minutes closed since the last 5m close too."""
        r = subprocess.run(
            [
                node_path.node(),
                "--no-warnings",
                self.script,
                "--coins",
                ",".join(coins),
            ],
            capture_output=True,
            text=True,
            timeout=120,
            creationflags=getattr(subprocess, "BELOW_NORMAL_PRIORITY_CLASS", 0),
        )
        if r.returncode != 0:
            raise RuntimeError((r.stderr or r.stdout or "")[-300:])
        return json.loads(r.stdout or "{}")

    def near_once(self):
        """One read of the markets whose one-order plan waits on its near warning. A near found goes on its row at once
        (backtest_store.set_near) and the alerts are told. Returns the ids changed."""
        coins = backtest_store.near_coins(self.reviews_dir)
        if not coins or not self.near_wanted():
            return []
        got = self._near_run(coins)
        trades = got.get("trades") if isinstance(got, dict) else None
        if not isinstance(trades, list):
            raise RuntimeError("the detector printed no trades")
        if self.keep:
            trades = self.keep(trades)
        changed = backtest_store.set_near(self.reviews_dir, trades)
        if changed and self.told:
            try:
                self.told()
            except Exception as e:  # a notification never stops detection
                self.log(f"the notification failed: {e}")
        return changed

    def wake_due(self, now):
        """The wake to run now (ms) or None: the first asked moment whose minute closed 20 seconds ago or more. Moments
        already past by more than a 5m cycle are dropped (the 5m run read them)."""
        now_ms = now * 1000
        self.wakes = [t for t in self.wakes if now_ms - t < self.cycle * 1000]
        for t in self.wakes:
            if now_ms >= t + 20_000:
                return t
        return None

    def near_due(self, now):
        """The next near read: 20 seconds after the next minute, when the keeper has stored the minute that closed."""
        return now - (now % 60) + 20 + (60 if now % 60 >= 20 else 0)

    def _read_mark(self):
        try:
            with open(self._mark, encoding="utf-8") as f:
                v = json.load(f).get("lastRunAt")
            return int(v) if isinstance(v, (int, float)) else None
        except (OSError, ValueError):
            return None

    def _write_mark(self):
        try:
            tmp = self._mark + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump({"lastRunAt": self.last_ok}, f)
            reviews_files.replace_file(tmp, self._mark)
        except OSError:
            pass  # the next run writes it again

    def needs_catch_up(self):
        """A gap: no run kept yet, or the last one older than a cycle and two minutes (runs were missed)."""
        return (
            self.last_ok is None
            or self.clock() * 1000 - self.last_ok > (self.cycle + 120) * 1000
        )

    def status(self):
        """What the page needs to trust what it shows: when the last detection ran, and whether one is catching up."""
        now = self.clock() * 1000
        behind = (
            self.last_ok is not None and now - self.last_ok > (self.cycle + 120) * 1000
        )
        return {
            "lastRunAt": self.last_ok,
            # only a start or a wake is catching up; a detector that fell behind (runs failing) says so apart
            "catchingUp": bool(self.woke_at),
            "phase": (self.phase or "candles") if self.woke_at else None,
            "gapFrom": self.gap_from
            if self.woke_at
            else None,  # the look back reaches this moment
            "coveredUntil": self.progress()
            if self.woke_at
            else None,  # the least of every coin's minutes
            "lastError": self.last_error,
            "behind": bool(behind and not self.woke_at),
            "wokeAt": self.woke_at,
        }

    def once(self, since=None):
        """One detection and import. Returns the import's counts."""
        try:
            got = self._run(since) if since else self._run()
        except TypeError:  # a run that takes no window (the tests' fakes)
            got = self._run()
        trades = got.get("trades") if isinstance(got, dict) else None
        if not isinstance(trades, list):
            raise RuntimeError("the detector printed no trades")
        self.wakes = sorted(
            int(t)
            for t in (got.get("wake") or [])
            if isinstance(t, (int, float)) and not isinstance(t, bool)
        )
        for e in (got.get("errors") or [])[:3]:
            self.log(f"live detection skipped a coin: {e}")
        if self.keep:
            trades = self.keep(trades)
        counts = backtest_store.import_backtest_trades(self.reviews_dir, trades, "live")
        if self.after:
            try:
                self.after(trades)
            except Exception as e:  # a notification never stops detection
                self.log(f"the notification failed: {e}")
        self.last = dict(counts, at=clock.now_ms(), live=len(trades))
        self.record(
            ok=True,
            rows=len(trades),
            added=counts.get("added", 0),
            skipped=len(got.get("errors") or []),
        )
        self.last_ok = int(self.clock() * 1000)
        self.last_error = None
        self._write_mark()
        self._settle()
        return self.last

    def record(self, **line):
        """Every check in the day's log (Live's footer, Today's log): when, how many rows, how many new, any error. Kept in
        the reviews folder, so a restart keeps the day; the file keeps its last 3000 lines."""
        path = os.path.join(self.reviews_dir, "detector-runs.jsonl")
        try:
            with open(path, "a", encoding="utf-8") as f:
                f.write(json.dumps(dict(line, at=clock.now_ms())) + chr(10))
            if os.path.getsize(path) > 600_000:
                with open(path, encoding="utf-8") as f:
                    keep = f.readlines()[-3000:]
                with open(path, "w", encoding="utf-8") as f:
                    f.writelines(keep)
        except OSError:
            pass

    def _settle(self):
        try:
            self.settle()
        except Exception as e:  # noqa: BLE001 (the next minute tries again)
            self.log(f"settling the open trades failed: {str(e)[-300:]}")

    def catch_up(self):
        """After a wake or a start after a gap: the keeper's minutes first (two minutes at most, the first time),
        then a run back over the whole gap. While some coin's minutes do not yet reach the present (a day or a week closed:
        the keeper fills them from Kraken's trades, which takes longer), the gap stays open and the next check looks back over
        it again; it closes only after a run back on complete minutes. True when it closed."""
        if self.gap_from is None:
            self.gap_from = self.last_ok
        if not self.catch_tries:
            until = self.clock() + 120
            self.phase = "candles"
            while not self._halt.is_set() and self.clock() < until and not self.fresh():
                self._halt.wait(2)
        self.catch_tries += 1
        complete = self.fresh()
        self.phase = "detecting"
        self._settle()  # the open trades ended from the fresh minutes, before the run back
        self.run_break = {"from": self.gap_from, "to": self.woke_at, "final": complete}
        try:
            self.once(since=self.gap_from)
        except Exception as e:  # noqa: BLE001 (the next tick tries again)
            self.log(f"live detection after the wake failed: {str(e)[-300:]}")
            self.last_error = str(e)[-300:]
            self.last_error_at = int(self.clock() * 1000)  # the status: when it failed
            self.record(ok=False, error=self.last_error)
            self.retry_at = self.clock() + 60
            return False
        finally:
            self.run_break = None
        if not complete:
            # the minutes of the gap are still coming: looked back over again at the next check, until they are all here
            self.phase = "candles"
            self.retry_at = self.clock() + self.cycle
            return False
        self.woke_at = None
        self.phase = None
        self.gap_from = None
        self.catch_tries = 0
        return True

    def wait_ready(self, now, most=90):
        """Waits until every coin's minutes reach the 5m close before `now`, `most` seconds at most. True when they do."""
        close = int(now - (now % self.cycle)) * 1000
        until = self.clock() + most
        while not self._halt.is_set() and self.clock() < until:
            if self.ready(close):
                return True
            self._halt.wait(min(2.0, self.tick))
        return bool(self.ready(close))

    def due(self, now):
        """The next run: 40 seconds after the next 5m boundary."""
        return (
            now
            - (now % self.cycle)
            + 40
            + (self.cycle if now % self.cycle >= 40 else 0)
        )

    def run(self):
        before = self.clock()
        # a server that starts after a gap catches up at once (woke_at set in __init__); one restarted a moment ago runs on
        nxt = self.due(before)
        near_nxt = self.near_due(before)
        settled = before
        while not self._halt.is_set():
            if self._halt.wait(self.tick):
                break
            now = self.clock()
            if self.paused():
                self.woke_at, self.phase, self.gap_from, self.catch_tries = (
                    None,
                    None,
                    None,
                    0,
                )
                self.last_ok = int(now * 1000)
                if now - settled >= 60:
                    settled = now
                    self._write_mark()
                    self._settle()
                nxt = self.due(now)
                before = now
                continue
            # a wall clock that jumped well past the tick: the computer slept (or the process was stopped)
            if now - before > self.tick + 60:
                self.woke_at = self.last_wake = int(now * 1000)
                self.log(
                    f"the computer was away {round((now - before) / 60)} minutes: catching up"
                )
                if self.catch_up():
                    nxt = self.due(self.clock())
            elif self.woke_at and now >= self.retry_at and self.catch_up():
                nxt = self.due(self.clock())
            elif self.wake_due(now) is not None:
                at = self.wake_due(now)
                self.wakes = [t for t in self.wakes if t != at]
                until = self.clock() + 40
                while (
                    not self._halt.is_set()
                    and self.clock() < until
                    and not self.ready(at)
                ):
                    self._halt.wait(min(2.0, self.tick))
                try:
                    self.once()
                except Exception as e:  # noqa: BLE001 (the next cycle tries again)
                    self.log(
                        f"live detection at an order minute failed: {str(e)[-300:]}"
                    )
                    self.last_error = str(e)[-300:]
                    self.last_error_at = int(self.clock() * 1000)
                    self.record(ok=False, error=self.last_error)
            elif now >= nxt:
                nxt = self.due(now)
                self.wait_ready(now)
                try:
                    self.once()
                except Exception as e:  # noqa: BLE001 (the next cycle tries again)
                    self.log(f"live detection failed: {str(e)[-300:]}")
                    self.last_error = str(e)[-300:]
                    self.last_error_at = int(self.clock() * 1000)
                    self.record(ok=False, error=self.last_error)
            if not self.woke_at and now >= near_nxt:
                near_nxt = self.near_due(self.clock())
                try:
                    self.near_once()
                except Exception as e:  # noqa: BLE001 (the next minute tries again)
                    self.log(f"the near check failed: {str(e)[-300:]}")
            if now - settled >= 60:
                settled = now
                self._settle()
            before = now
