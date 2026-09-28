"""What if: the alternatives Nexus had for a closed trade, and the backtest of a change to the live rule.

Two things, both research only, both independent of the AI review (they work with it switched off):
  - alternatives(trade_id): the same-time candidates of engine/post-review.js for a closed trade (the original setup, the other
    Nexus setups confirmed at the same moment, and the research variants: another stop or another target for the same setup),
    each settled by the normal trade rules. Saved in data/whatif/ once every candidate has ended, so a trade is built once.
  - test(key): the live rule against the live rule with one change (tools/test-change.js: the last year, the year before as
    holdout and the last 90 days). key is "variant:<id>" (another stop or target) or "condition:<skip:|only:|relax:|style:...>"
    (an AI correction). One test runs at a time in the background; results are kept in data/whatif-tests.json for the day.
Nothing here writes a setting: a change goes live only through the trader's Valid on the Progress page.
"""

import hashlib
import json
import logging
import os
import queue
import re
import subprocess
import threading
import time

import ai_review

log = logging.getLogger("nexus.whatif")
HERE = os.path.dirname(os.path.abspath(__file__))
TOOL = os.path.join(HERE, "..", "tools", "test-change.js")
KEY_RE = re.compile(
    r"(variant:[A-Za-z0-9.\-]{1,40}|condition:(skip|only|relax|style):[A-Za-z0-9+&.\-]{1,120})"
)
TEST_TIMEOUT = 15 * 60  # two backtests of two years each, on a busy machine


def _today():
    return time.strftime("%Y-%m-%d", time.gmtime())


class WhatIf:
    def __init__(self, data_dir):
        self.dir = data_dir
        self.alt_dir = os.path.join(data_dir, "whatif")
        self.file = os.path.join(data_dir, "whatif-tests.json")
        self.lock = threading.Lock()
        self.jobs = queue.Queue()
        self.tests = self._load()
        # a test cut off by a server stop runs again when asked
        for t in self.tests.values():
            if t.get("status") == "pending":
                t.update(
                    status="unavailable", error="the server stopped during the test"
                )
        threading.Thread(target=self._worker, daemon=True).start()

    def _load(self):
        try:
            with open(self.file, encoding="utf-8") as f:
                d = json.load(f)
            return d if isinstance(d, dict) else {}
        except (OSError, ValueError):
            return {}

    def _save(self):
        tmp = self.file + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(self.tests, f, indent=1)
        os.replace(tmp, self.file)

    # ---- the alternatives of one trade

    def _alt_path(self, trade_id):
        return os.path.join(
            self.alt_dir, hashlib.sha1(trade_id.encode("utf-8")).hexdigest() + ".json"
        )

    def alternatives(self, trade_id, server_url):
        if not (isinstance(trade_id, str) and 0 < len(trade_id) <= 300):
            raise ValueError("id must be a text of 1 to 300 characters")
        path = self._alt_path(trade_id)
        try:
            with open(path, encoding="utf-8") as f:
                return json.load(f)
        except (OSError, ValueError):
            pass
        snap = ai_review.snapshot_of(trade_id, server_url)
        cands = [
            {
                k: c.get(k)
                for k in (
                    "id",
                    "kind",
                    "text",
                    "styleId",
                    "grade",
                    "dir",
                    "tf",
                    "confirmedAt",
                    "entry",
                    "stop",
                    "target",
                    "rewardR",
                    "result",
                )
            }
            for c in snap.get("candidates") or []
            if c.get("kind") != "no_trade"
        ]
        for c in cands:
            if c["kind"] == "variant":
                c["testKey"] = c["id"]
        out = {
            "tradeId": trade_id,
            "entryAt": snap.get("entryAt"),
            "source": snap.get("source"),
            "engine": snap.get("engine"),
            "nexusChecks": (snap.get("entry") or {}).get("nexusChecks"),
            "candidates": cands,
            "builtAt": int(time.time() * 1000),
        }
        if all((c.get("result") or {}).get("status") == "closed" for c in cands):
            os.makedirs(self.alt_dir, exist_ok=True)
            with open(path, "w", encoding="utf-8") as f:
                json.dump(out, f)
        return out

    # ---- the backtest of one change

    def test(self, key):
        """Queue the backtest of one change once a day; a finished test of today is returned as it is."""
        if not (isinstance(key, str) and KEY_RE.fullmatch(key)):
            raise ValueError(
                "key must be variant:<id> or condition:<skip:|only:|relax:|style:...>"
            )
        with self.lock:
            old = self.tests.get(key)
            if old and (
                old.get("status") == "pending"
                or (old.get("status") == "done" and old.get("day") == _today())
            ):
                return old, False
            rec = {
                "key": key,
                "status": "pending",
                "day": _today(),
                "requestedAt": int(time.time() * 1000),
            }
            self.tests[key] = rec
            self._save()
        self.jobs.put(key)
        return rec, True

    def all(self):
        with self.lock:
            return json.loads(json.dumps(self.tests))

    def _worker(self):
        while True:
            key = self.jobs.get()
            try:
                result = self._run(key)
                upd = {"status": "done", "result": result}
            except Exception as err:  # noqa: BLE001 - a failed test is "unavailable", never a change
                log.warning("what-if test %s unavailable: %s", key, err)
                upd = {"status": "unavailable", "error": str(err)[:200]}
            with self.lock:
                self.tests[key] = dict(
                    self.tests.get(key) or {"key": key},
                    finishedAt=int(time.time() * 1000),
                    **upd,
                )
                self._save()

    def _run(self, key):
        kind, _, value = key.partition(":")
        tool = os.environ.get("NEXUS_TEST_CHANGE_TOOL") or TOOL
        r = subprocess.run(
            [
                os.environ.get("NODE") or "node",
                tool,
                "--variant" if kind == "variant" else "--condition",
                key if kind == "variant" else value,
            ],
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=TEST_TIMEOUT,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        if r.returncode != 0:
            raise RuntimeError(
                (r.stderr or r.stdout or "the test failed").strip()[-200:]
            )
        out = json.loads(r.stdout)
        if not isinstance(out, dict) or "verdict" not in out:
            raise RuntimeError("the test gave no verdict")
        return out
