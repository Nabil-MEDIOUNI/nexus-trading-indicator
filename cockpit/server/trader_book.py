"""The account: every trade the system entered, in the order they entered, played against the firm's two limits.

Each trade risks `riskPct` percent of the account's start and ends at R times it. When the account reaches its target
(+10 percent) it passed, when it reaches its floor (-6 percent, the floor does not move) it failed. Either way a new account
starts at that minute, and every account is kept with its trades (the Accounts page).

The detector, the forward test and the backtest keep every trade and never read this module. It only reads their rows and
never writes to them. The day here is the Berlin calendar day, used to say today's result.

One function for the page (Live), the alerts and the Accounts page.
All amounts are in percent of the account's start.
"""

import datetime as _dt
from zoneinfo import ZoneInfo

DEFAULTS = {
    "riskPct": 1.0,  # what a trade risks, so R can be said in percent of the account
    "floorPct": -6.0,  # the firm's static floor
    "targetPct": 10.0,  # the firm's target that passes the account
}
DAY = 86400000
EPS = 1e-9
BERLIN = ZoneInfo("Europe/Berlin")


def settings(account):
    """The three numbers the account is played with. Any other key (an old settings file) is ignored."""
    out = dict(DEFAULTS)
    for k in DEFAULTS:
        v = (account or {}).get(k)
        if isinstance(v, (int, float)) and not isinstance(v, bool):
            out[k] = float(v)
    return out


_days = {}


def _day(t):
    """The Berlin calendar day of minute t (an ordinal): the day starts and resets at midnight Berlin time."""
    k = int(t) // 3600000  # Berlin's offset is whole hours: one answer an hour
    d = _days.get(k)
    if d is None:
        if len(_days) > 200000:
            _days.clear()
        d = _days[k] = _dt.datetime.fromtimestamp(k * 3600, BERLIN).date().toordinal()
    return d


def day_start(t):
    """The minute (ms) the Berlin day of t started."""
    d = _dt.date.fromordinal(_day(t))
    return int(_dt.datetime(d.year, d.month, d.day, tzinfo=BERLIN).timestamp() * 1000)


def next_day(t):
    """The minute (ms) the next Berlin day starts."""
    d = _dt.date.fromordinal(_day(t) + 1)
    return int(_dt.datetime(d.year, d.month, d.day, tzinfo=BERLIN).timestamp() * 1000)


def _exit(f):
    r = f.get("result") or {}
    return (
        r.get("at")
        if isinstance(r.get("R"), (int, float))
        and isinstance(r.get("at"), (int, float))
        else None
    )


class _Book:
    """The account in time order: its closed trades folded into the balance and the day once, its open trades kept, an
    account that reaches its target or its floor closed and the next one started at that minute."""

    def __init__(self, cfg, start=0):
        self.cfg = cfg
        self.open = []  # (trade, risk, account) still running
        self.eq = 0.0
        self.pnl_by_day = {}
        self.count = 0
        self.accounts = [self._new(1, start)]

    @staticmethod
    def _new(n, start):
        return {
            "n": n,
            "start": start,
            "end": None,
            "result": None,
            "equityPct": 0.0,
            "peakPct": 0.0,
            "lowPct": 0.0,
            "trades": [],
        }

    @property
    def acct(self):
        return self.accounts[-1]

    def take(self, f, r):
        self.open.append((f, r, self.acct["n"]))
        self.count += 1
        self.acct["trades"].append(
            {
                "id": f.get("id"),
                "coin": f.get("coin"),
                "side": f.get("side"),
                "setup": f.get("setup"),
                "orderAt": f.get("orderAt"),
                "riskPct": r,
            }
        )

    def _settle(self, f, r, n, x):
        pnl = f["result"]["R"] * r
        a = self.accounts[n - 1]
        for t in a["trades"]:
            if t["id"] == f.get("id"):
                t.update(exitAt=x, R=f["result"]["R"], pnlPct=round(pnl, 4))
        if (
            a is not self.acct
        ):  # an account already ended: its last trade settles into it alone
            a["equityPct"] = round(a["equityPct"] + pnl, 4)
            return
        d = _day(x)
        self.eq += pnl
        self.pnl_by_day[d] = self.pnl_by_day.get(d, 0.0) + pnl
        a["equityPct"] = round(self.eq, 4)
        a["peakPct"] = round(max(a["peakPct"], self.eq), 4)
        a["lowPct"] = round(min(a["lowPct"], self.eq), 4)
        done = (
            "passed"
            if self.eq >= self.cfg["targetPct"] - EPS
            else "failed"
            if self.eq <= self.cfg["floorPct"] + EPS
            else None
        )
        if done:
            a.update(end=x, result=done)
            self.accounts.append(self._new(a["n"] + 1, x))
            self.eq = 0.0
            self.pnl_by_day = {}

    def state(self, t):
        """The account at minute t (t never goes back): its balance and today's result."""
        due = sorted(
            (x, i)
            for i, (f, _, _) in enumerate(self.open)
            if (x := _exit(f)) is not None and x <= t
        )
        if due:
            gone = {i for _, i in due}
            for x, i in due:
                f, r, n = self.open[i]
                self._settle(f, r, n, x)
            self.open = [o for i, o in enumerate(self.open) if i not in gone]
        return {
            "equity": self.eq,
            "day": self.pnl_by_day.get(_day(t), 0.0),
            "risk": self.cfg["riskPct"],
        }


def book(items, account=None, now=None, start=None, rank=None):
    """{"marks": {id: {"book": True | "next", "risk": r, "account": n}}, "state": {...}, "accounts": [...]} for the
    live trades.

    Every trade entered (an entry price, its order minute) is in the account from its order minute, in the order they
    entered (`rank` only orders two trades of the same minute). A forming one with its expected position (not wide) is
    marked "next": it enters the account when it enters. `start`: the first account's first minute."""
    cfg = settings(account)
    start = start or 0
    b = _Book(cfg, start)
    entered = sorted(
        (
            f
            for f in items
            if f.get("entry")
            and isinstance(f.get("orderAt"), (int, float))
            and f["orderAt"] >= start
            and not f.get("folded")
            and not f.get("archived")
        ),
        key=lambda f: (f["orderAt"], (rank or (lambda g: str(g.get("id"))))(f)),
    )
    marks = {}
    for f in entered:
        s = b.state(f["orderAt"])
        b.take(f, s["risk"])
        marks[f["id"]] = {"book": True, "risk": s["risk"], "account": b.acct["n"]}
    now = now if now is not None else (max((f["orderAt"] for f in entered), default=0))
    s = b.state(now)
    for f in items:
        p = f.get("plan") or {}
        live = f.get("live") or {}
        if (
            f.get("entry")
            or live.get("state") != "forming"
            or not p.get("expected")
            or p.get("wide")
        ):
            continue
        marks[f["id"]] = {"book": "next", "risk": s["risk"]}
    state = {
        "start": b.acct["start"],
        "firstStart": start,
        "account": b.acct["n"],
        "equityPct": round(s["equity"], 4),
        "targetPct": cfg["targetPct"],
        "floorPct": cfg["floorPct"],
        "riskPct": s["risk"],
        "today": {
            "dayStart": day_start(now) if now else None,
            "nextDay": next_day(now) if now else None,
            "resultPct": round(s["day"], 4),
        },
        "open": len(b.open),
        "openIds": [f["id"] for f, _, _ in b.open],
        "taken": b.count,
    }
    return {"marks": marks, "state": state, "accounts": b.accounts}
