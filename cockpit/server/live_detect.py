"""Live detection of the validated setups (D143, plan 10.9): the server that keeps the data (D58) runs `tools/detect-live.js`
every five minutes, 40 seconds after the 5m close so the keeper has the candle, and imports what it prints into the Found list
under the source "live" (lab_store.import_findings replaces the untouched live findings each time, a taken one keeps its state).
One run at a time, four minutes at most.

D158, the trader: "I closed my laptop and when I reopened it it shows trades that already closed as still in trade ... I can't
have the system miss the trades it could have detected". The loop ticks every 15 seconds on the wall clock: a jump of the wall
clock is a wake, and then the detector waits for the keeper to bring every coin's minutes up to date (two minutes at most) and
runs at once, reading back to its last run (14 days at most). Every minute, and after each run, the server ends the open trades
itself from the stored minutes (settle, lab_store.settle_live). `status()` says when it last ran and whether it is catching up."""

import json
import os
import subprocess
import threading
import time

import lab_store


class Detector(threading.Thread):
    def __init__(
        self,
        cockpit_dir,
        lab_dir,
        cycle=300.0,
        log=None,
        run=None,
        settle=None,
        fresh=None,
        tick=15.0,
        clock=None,
    ):
        super().__init__(daemon=True, name="live-detector")
        self.script = os.path.join(cockpit_dir, "tools", "detect-live.js")
        self.lab_dir = lab_dir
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
        self.last_ok = None  # the wall clock (ms) of the last run that imported
        self.woke_at = None  # the wall clock (ms) of the last wake still being caught up, else None
        self.retry_at = (
            0  # a catch up that failed tries again after a minute, not every tick
        )

    def stop(self):
        self._halt.set()

    def _node(self, since=None):
        args = ["node", "--no-warnings", self.script]
        if since:
            args += ["--since", str(int(since))]
        r = subprocess.run(
            args,
            capture_output=True,
            text=True,
            timeout=240,
        )
        if r.returncode != 0:
            raise RuntimeError((r.stderr or r.stdout or "")[-300:])
        return json.loads(r.stdout or "{}")

    def status(self):
        """What the page needs to trust what it shows: when the last detection ran, and whether one is catching up."""
        now = self.clock() * 1000
        behind = (
            self.last_ok is not None and now - self.last_ok > (self.cycle + 120) * 1000
        )
        return {
            "lastRunAt": self.last_ok,
            # only a start or a wake is catching up; a detector that fell behind (runs failing) says so apart
            "catchingUp": bool(self.woke_at) or self.last_ok is None,
            "behind": bool(behind and not self.woke_at),
            "wokeAt": self.woke_at,
        }

    def once(self, since=None):
        """One detection and import. Returns the import's counts."""
        try:
            got = self._run(since) if since else self._run()
        except TypeError:  # a run that takes no window (the tests' fakes)
            got = self._run()
        findings = got.get("findings") if isinstance(got, dict) else None
        if not isinstance(findings, list):
            raise RuntimeError("the detector printed no findings")
        for e in (got.get("errors") or [])[:3]:
            self.log(f"live detection skipped a coin: {e}")
        counts = lab_store.import_findings(self.lab_dir, findings, "live")
        self.last = dict(counts, at=int(time.time() * 1000), live=len(findings))
        self.last_ok = int(self.clock() * 1000)
        self._settle()
        return self.last

    def _settle(self):
        try:
            self.settle()
        except Exception as e:  # noqa: BLE001 (the next minute tries again)
            self.log(f"settling the open trades failed: {str(e)[-300:]}")

    def catch_up(self):
        """After a wake: the keeper's minutes first (two minutes at most), then a run back to the last one."""
        until = self.clock() + 120
        while not self._halt.is_set() and self.clock() < until and not self.fresh():
            self._halt.wait(5)
        since = self.last_ok
        try:
            self.once(since=since)
        except Exception as e:  # noqa: BLE001 (the next tick tries again)
            self.log(f"live detection after the wake failed: {str(e)[-300:]}")
            self.retry_at = self.clock() + 60
            return False
        self.woke_at = None
        return True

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
        self.woke_at = int(
            before * 1000
        )  # a server that just started catches up at once too, not at the next 5m mark
        nxt = self.due(before)
        settled = before
        while not self._halt.is_set():
            if self._halt.wait(self.tick):
                break
            now = self.clock()
            # a wall clock that jumped well past the tick: the computer slept (or the process was stopped)
            if now - before > self.tick + 60:
                self.woke_at = int(now * 1000)
                self.log(
                    f"the computer was away {round((now - before) / 60)} minutes: catching up"
                )
                if self.catch_up():
                    nxt = self.due(self.clock())
            elif self.woke_at and now >= self.retry_at and self.catch_up():
                nxt = self.due(self.clock())
            elif now >= nxt:
                nxt = self.due(now)
                try:
                    self.once()
                except Exception as e:  # noqa: BLE001 (the next cycle tries again)
                    self.log(f"live detection failed: {str(e)[-300:]}")
            if now - settled >= 60:
                settled = now
                self._settle()
            before = now
