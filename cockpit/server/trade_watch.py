"""D179, the trader: "keep the trend and closes today (improved)", then "no need for trend": one of Live's columns, read only.

`Holds`: how long the backtest's trades of a setup family took to close, by the stop's size (under 1, 1 to 2, 2 percent and
more of the entry). For a trade that has run `age` minutes with `left` minutes to midnight Berlin: the share of the backtest's
trades that ran past `age` and closed by `age + left` (Closes today), and the middle of their holds (by when half had closed).
A setup not entered yet is read as if it entered now (age 0) at its planned stop. A cell with fewer than MIN_N trades reads the
family's trades of every stop size, then every family's.
"""

import bisect
import json
import os
import threading
import time
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

BERLIN = ZoneInfo("Europe/Berlin")
MIN_N = 30
BUCKETS = (
    1.0,
    2.0,
)  # the stop's size in percent of the entry: under 1, 1 to 2, 2 and more
OPEN = ("near", "forming", "entry", "active")


def family(setup):
    s = str(setup or "")
    for tail in (" (forming)", " (near)"):
        s = s[: -len(tail)] if s.endswith(tail) else s
    return s.split(", ")[0]


def bucket(entry, stop):
    try:
        p = 100 * abs(float(entry) - float(stop)) / float(entry)
    except (TypeError, ValueError, ZeroDivisionError):
        return None
    return sum(p >= b for b in BUCKETS)


def next_midnight(now):
    d = datetime.fromtimestamp(now / 1000, BERLIN).date() + timedelta(days=1)
    return int(datetime(d.year, d.month, d.day, tzinfo=BERLIN).timestamp() * 1000)


class Holds:
    """The backtest's holds in minutes, sorted, per (family, stop size), per family and for all."""

    def __init__(self, path):
        self.path, self.mtime, self.cells = path, None, {}
        self.lock, self.loading = threading.Lock(), False

    def _load(self):
        try:
            m = os.path.getmtime(self.path)
        except OSError:
            return
        if m == self.mtime:
            return
        with open(self.path, encoding="utf-8") as f:
            rows = json.load(f)
        cells = {}
        for x in rows:
            r = x.get("result") or {}
            if not r.get("at") or not x.get("orderAt"):
                continue
            h = (int(r["at"]) - int(x["orderAt"])) / 60000
            if h < 0:
                continue
            fam, b = family(x.get("setup")), bucket(x.get("entry"), x.get("stop"))
            for k in ((fam, b), (fam, None), (None, None)):
                cells.setdefault(k, []).append(h)
        for v in cells.values():
            v.sort()
        self.cells, self.mtime = cells, m

    def warm(self):
        try:
            with self.lock:
                self._load()
        finally:
            self.loading = False

    def ready(self):
        """True once the file is read and unchanged; otherwise reads it in the background (18 MB, a second or two) and says
        False, so a request never waits on it."""
        try:
            if self.mtime is not None and os.path.getmtime(self.path) == self.mtime:
                return True
        except OSError:
            return False
        if not self.loading:
            self.loading = True
            threading.Thread(target=self.warm, daemon=True).start()
        return False

    def odds(self, setup, entry, stop, age, left):
        """{closeToday, closeIn, n, basis}: the share closed within `left` more minutes of the trades that ran `age`, and the
        middle of their remaining minutes; None without enough trades."""
        with self.lock:
            self._load()
            fam, b = family(setup), bucket(entry, stop)
            for basis, k in (
                ("setup and stop size", (fam, b)),
                ("setup", (fam, None)),
                ("every setup", (None, None)),
            ):
                hs = self.cells.get(k) or []
                rest = hs[bisect.bisect_right(hs, age) :]
                if len(rest) >= MIN_N:
                    j = bisect.bisect_right(rest, age + left)
                    return {
                        "closeToday": round(j / len(rest), 3),
                        "closeIn": round(rest[len(rest) // 2] - age),
                        "n": len(rest),
                        "basis": basis,
                    }
        return None


def position(f):
    """(entry, stop, since, entered) of an open live row: a trade's own, a setup's planned one as if it entered now."""
    st = (f.get("live") or {}).get("state")
    if f.get("entry") and f.get("stop") and st == "active":
        return (
            f["entry"],
            f["stop"],
            int((f.get("live") or {}).get("since") or f["orderAt"]),
            True,
        )
    if f.get("entry") and f.get("stop") and st == "entry":
        return f["entry"], f["stop"], None, False
    pl = f.get("plan") or {}
    e = pl.get("entry") or pl.get("level")
    if e and pl.get("stop"):
        return e, pl["stop"], None, False
    return None


def close_today(items, holds, now=None, wait=False):
    """{id: {closeToday, closeBy, n, basis, entered}} for every open live row with a position or a plan."""
    now = int(time.time() * 1000) if now is None else now
    left = (next_midnight(now) - now) / 60000
    out = {}
    if wait:
        holds.warm()
    elif not holds.ready():
        return out
    for f in items:
        if (
            f.get("source") != "live"
            or (f.get("result") or {}).get("exit")
            or (f.get("live") or {}).get("state") not in OPEN
        ):
            continue
        p = position(f)
        if not p:
            continue
        entry, stop, since, entered = p
        o = holds.odds(
            f.get("setup"),
            entry,
            stop,
            max(0.0, (now - since) / 60000) if since else 0.0,
            left,
        )
        if o:
            out[f["id"]] = dict(o, closeBy=now + o["closeIn"] * 60000, entered=entered)
    return out
