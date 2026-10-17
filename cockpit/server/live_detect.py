"""Live detection of the validated setups (D143, plan 10.9): the server that keeps the data (D58) runs `tools/detect-live.js`
every five minutes, 40 seconds after the 5m close so the keeper has the candle, and imports what it prints into the Found list
under the source "live" (lab_store.import_findings replaces the untouched live findings each time, a taken one keeps its state).
One run at a time, four minutes at most."""

import json
import os
import subprocess
import threading
import time

import lab_store


class Detector(threading.Thread):
    def __init__(self, cockpit_dir, lab_dir, cycle=300.0, log=None, run=None):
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

    def stop(self):
        self._halt.set()

    def _node(self):
        r = subprocess.run(
            ["node", "--no-warnings", self.script],
            capture_output=True,
            text=True,
            timeout=240,
        )
        if r.returncode != 0:
            raise RuntimeError((r.stderr or r.stdout or "")[-300:])
        return json.loads(r.stdout or "{}")

    def once(self):
        """One detection and import. Returns the import's counts."""
        got = self._run()
        findings = got.get("findings") if isinstance(got, dict) else None
        if not isinstance(findings, list):
            raise RuntimeError("the detector printed no findings")
        for e in (got.get("errors") or [])[:3]:
            self.log(f"live detection skipped a coin: {e}")
        counts = lab_store.import_findings(self.lab_dir, findings, "live")
        self.last = dict(counts, at=int(time.time() * 1000), live=len(findings))
        return self.last

    def run(self):
        while not self._halt.is_set():
            # 40 seconds after the next 5m boundary
            now = time.time()
            wait = (300 - now % 300) + 40
            if self._halt.wait(wait):
                break
            try:
                self.once()
            except Exception as e:  # noqa: BLE001 (the next cycle tries again)
                self.log(f"live detection failed: {str(e)[-300:]}")
