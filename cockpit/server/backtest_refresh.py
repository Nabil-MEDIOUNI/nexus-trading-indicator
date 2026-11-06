"""D164: the nightly backtest refresh (tools/refresh-backtest.py) run by the server that keeps the data, once a day at 04:40
Berlin when the history is fresh, or at the trader's word (POST /api/backtest/refresh). Its last run is read from
%LOCALAPPDATA%/nexus-trading-indicator/research/refresh/refresh-last.json. Nothing here decides a setup: the script's gate does, by the
criteria written before."""

import datetime as dt
import json
import os
import subprocess
import sys
import threading
import time
import zoneinfo

import data_home

BERLIN = zoneinfo.ZoneInfo("Europe/Berlin")
LOCAL = data_home.data_home("research", "refresh")


def self_check_last():
    """D166: the last nightly self-check's verdict (tools/self-check.py), or None before the first."""
    try:
        with open(os.path.join(LOCAL, "self-check-last.json"), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def candidate_last():
    """D168: the last backtest run's candidate and its comparison (tools/refresh-backtest.py), or None before the first."""
    try:
        with open(os.path.join(LOCAL, "candidate.json"), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def losses_last():
    """D169: the last Improve from the losses (05_improve/losses.py): each setup's autopsy and its proposals, or None."""
    try:
        with open(os.path.join(LOCAL, "losses-last.json"), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


JOBS = {
    # D168: the trader's three buttons on the Improve page: what each runs, in words, and about how long
    "backtest": {"name": "Run the backtest", "minutes": 105},
    "use": {"name": "Use it", "minutes": 2},
    "check": {
        "name": "Check the system",
        "minutes": 2,
    },  # D173: the days beside their replay (--deep: the 24 hours, an hour)
    "losses": {"name": "Improve from the losses", "minutes": 5},
}


NO_SETUPS = (
    "No setup runs yet. The research builds the first one, "
    "and until then there is nothing to rebuild, change or check."
)


def setups_in(path):
    """The setups of a setups file, an empty list when it is missing, unreadable or empty."""
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, ValueError):
        return []
    got = data.get("setups") if isinstance(data, dict) else data
    return got if isinstance(got, list) else []


class Refresher(threading.Thread):
    def __init__(
        self,
        cockpit_dir,
        port,
        fresh,
        log=print,
        hour=4,
        minute=40,
        tick=60,
        setups_file=None,
    ):
        super().__init__(name="backtest-refresh", daemon=True)
        self.script = os.path.join(cockpit_dir, "tools", "refresh-backtest.py")
        self.setups_file = setups_file or os.path.join(
            cockpit_dir, "setups", "setups.json"
        )  # the setups the jobs rebuild and check, the clean start holds none
        self.losses_script = os.path.join(
            cockpit_dir, "setups", "losses.py"
        )  # D169, written by the research with its first setup
        self.check_script = os.path.join(
            cockpit_dir, "tools", "self-check.py"
        )  # D166: after each refresh
        self.port, self.fresh, self.log, self.hour, self.minute, self.tick = (
            port,
            fresh,
            log,
            hour,
            minute,
            tick,
        )
        self.running = False
        self.job = None  # D168: the job running now (backtest, use, check), its start
        self.job_started = None
        self.history_path = (
            None  # the server sets it: its data folder's improve-history.jsonl
        )
        self.last_error = None
        self._halt = threading.Event()
        self._lock = threading.Lock()

    def missing(self, kind):
        """Why a job cannot run yet, in a sentence, or None. No setup: nothing to rebuild or check."""
        if not setups_in(self.setups_file):
            return NO_SETUPS
        if kind == "losses" and not os.path.isfile(self.losses_script):
            return NO_SETUPS
        return None

    def last(self):
        try:
            with open(os.path.join(LOCAL, "refresh-last.json"), encoding="utf-8") as f:
                return json.load(f)
        except (OSError, ValueError):
            return None

    def status(self):
        last = self.last() or {}
        return {
            "running": self.running,
            "lastStartedAt": last.get("startedAt"),
            "lastEndedAt": last.get("endedAt"),
            "lastEnd": last.get("end"),
            "failed": last.get("failed"),
            "steps": last.get("steps"),
            "lastError": self.last_error,
            "dailyAt": f"{self.hour:02d}:{self.minute:02d} Berlin",
        }

    def due(self, now):
        """True once a day at the hour and minute, Berlin time, when no run has started today."""
        local = dt.datetime.fromtimestamp(now, BERLIN)
        if (local.hour, local.minute) < (self.hour, self.minute):
            return False
        last = self.last() or {}
        started = last.get("startedAt")
        if (
            started
            and dt.datetime.fromtimestamp(started / 1000, BERLIN).date() == local.date()
        ):
            return False
        return True

    def run_now(self, dry=False):
        """One refresh, in this thread; False when one is running."""
        with self._lock:
            if self.running:
                return False
            self.running = True
        try:
            args = [
                sys.executable,
                self.script,
                "--post",
                f"http://127.0.0.1:{self.port}",
            ]
            if dry:
                args.append("--dry")
            r = subprocess.run(args, capture_output=True, text=True, timeout=4 * 3600)
            if r.returncode != 0:
                self.last_error = (r.stderr or r.stdout or "")[-400:]
                self.log(f"the backtest refresh failed: {self.last_error[-200:]}")
            else:
                self.last_error = None
                self.log(
                    "the backtest refresh ran: "
                    + (r.stdout or "").strip().splitlines()[-1][:200]
                )
        except (OSError, subprocess.SubprocessError) as e:
            self.last_error = str(e)[-400:]
            self.log(f"the backtest refresh could not run: {self.last_error[-200:]}")
        finally:
            self.running = False
        return True

    def self_check(self):
        """D166: the system checks itself with the setups that now run (tools/self-check.py): the detector replayed over the
        last day, every forward entry and exit against the candles. The verdict is read by the top bar."""
        try:
            r = subprocess.run(
                [
                    sys.executable,
                    self.check_script,
                    "--url",
                    f"http://127.0.0.1:{self.port}",
                ],
                capture_output=True,
                text=True,
                timeout=5 * 3600,
            )
            v = self_check_last() or {}
            self.log(
                "the self-check passed"
                if v.get("ok")
                else f"the self-check failed: {'; '.join(v.get('problems') or [])[:200] or (r.stderr or '')[-200:]}"
            )
        except (OSError, subprocess.SubprocessError) as e:
            self.log(f"the self-check could not run: {str(e)[-200:]}")

    def start_now(self, dry=False):
        """The trader's word: a refresh in the background; False when one is running."""
        return self.start_job("backtest")

    def args_of(self, kind):
        url = f"http://127.0.0.1:{self.port}"
        if kind == "backtest":
            return [sys.executable, self.script, "--post", url]
        if kind == "use":
            return [sys.executable, self.script, "--use", "--post", url]
        if kind == "losses":
            return [
                sys.executable,
                self.losses_script,
                "--url",
                url,
                "--out",
                os.path.join(LOCAL, "losses-last.json"),
            ]
        return [sys.executable, self.check_script, "--url", url]

    def start_job(self, kind):
        """D168: one job at a time, in the background; False when one is running."""
        if kind not in JOBS:
            raise ValueError(kind)
        with self._lock:
            if self.running:
                return False
            self.running, self.job, self.job_started = (
                True,
                kind,
                int(time.time() * 1000),
            )
        threading.Thread(target=self.run_job, args=(kind,), daemon=True).start()
        return True

    def run_job(self, kind):
        """A job in this thread (the caller set running); its line goes to the history, whatever happened."""
        ok, err = False, None
        try:
            r = subprocess.run(
                self.args_of(kind), capture_output=True, text=True, timeout=5 * 3600
            )
            ok = r.returncode == 0
            if not ok:
                err = (r.stderr or r.stdout or "").strip().splitlines()[-1:] or [
                    "no answer"
                ]
                err = err[0][-300:]
        except (OSError, subprocess.SubprocessError) as e:
            err = str(e)[-300:]
        finally:
            self.last_error = err
            self.record(kind, ok, err)
            self.running, self.job = False, None
        self.log(
            f"{JOBS[kind]['name']}: {'done' if ok else 'failed: ' + str(err)[:200]}"
        )

    def record(self, kind, ok, err):
        if not self.history_path:
            return
        line = {
            "job": kind,
            "startedAt": self.job_started,
            "endedAt": int(time.time() * 1000),
            "ok": ok,
            "error": err,
        }
        if kind in ("backtest", "use"):
            c = candidate_last() or {}
            line["result"] = {
                k: c.get(k)
                for k in ("end", "now", "new", "usable", "why", "used", "traderChoice")
            } | {
                "added": len(c.get("added") or []),
                "dropped": len(c.get("dropped") or []),
            }
        elif kind == "losses":
            v = losses_last() or {}
            line["result"] = {
                "setups": len(v.get("setups") or []),
                "usable": v.get("usable"),
                "tried": v.get("tried"),
            }
        else:
            v = self_check_last() or {}
            line["result"] = {
                k: v.get(k) for k in ("ok", "problems", "replay", "entries", "backtest")
            }
        os.makedirs(os.path.dirname(self.history_path), exist_ok=True)
        with open(self.history_path, "a", encoding="utf-8") as f:
            f.write(json.dumps(line) + chr(10))

    def history(self, n=50):
        try:
            with open(self.history_path, encoding="utf-8") as f:
                rows = [json.loads(x) for x in f if x.strip()]
        except (OSError, ValueError, TypeError):
            rows = []
        return list(reversed(rows[-n:]))

    def improve_status(self):
        """What the Improve page shows: the job running and its step, the last candidate, the last check, the history."""
        last = self.last() or {}
        return {
            "running": self.job if self.running else None,
            "startedAt": self.job_started if self.running else None,
            "step": last.get("step")
            if self.running and self.job in ("backtest", "use")
            else None,
            "plan": last.get("plan")
            if self.running and self.job in ("backtest", "use")
            else None,
            "done": [x["step"] for x in last.get("steps") or []]
            if self.running
            else None,
            "jobs": JOBS,
            "candidate": candidate_last(),
            "check": self_check_last(),
            "losses": losses_last(),
            "history": self.history(),
        }

    def stop(self):
        self._halt.set()

    def run(self):
        while not self._halt.is_set():
            if self._halt.wait(self.tick):
                break
            try:
                if (
                    not self.running
                    and not self.missing("backtest")
                    and self.due(time.time())
                    and self.fresh()
                ):
                    self.run_now()
            except Exception as e:  # noqa: BLE001 - the next minute looks again
                self.log(f"the refresh's clock failed: {str(e)[-200:]}")
