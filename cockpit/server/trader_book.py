"""The account (the bodyguard): every trade the system entered, in the order they entered, played against the firm's
three limits.

Each trade risks `riskPct` percent of the account's start and ends at R times it. When the account reaches its target
(+10 percent) it passed. It failed when it reaches its floor (-6 percent, the floor does not move) or when one day loses
`dayLossPct` (3 percent) of the balance that day started with. Either way a new account starts at that minute, and every
account is kept with its trades (the Accounts page). It knows no other limit and picks no trade.

The detector, the forward test and the backtest (the scout) keep every trade and never read this module. It only reads
their rows and never writes to them. The firm's day, for its daily loss limit, turns at 00:30 UTC (01:30 Berlin in
winter, 02:30 in summer): Kraken's program rules, read 20 December 2026 at kraken.com/legal/program-rules, "It is a
percentage-based calculation from your balance at 12:30AM/0030 UTC. This calculation takes place every day at
12:30AM/0030 UTC", and "your balance excludes open positions". The trader's own day (`day_start`, `next_day`, the
bodyguard's day in live_guard.py) stays the Berlin calendar day, from midnight to midnight.

One function for the page (Live), the alerts and the Accounts page.
All amounts are in percent of the account's start.
"""

import datetime as _dt
from zoneinfo import ZoneInfo

DEFAULTS = {
    "riskPct": 1.0,  # what a trade risks, so R can be said in percent of the account
    "floorPct": -6.0,  # the firm's static floor
    "targetPct": 10.0,  # the firm's target that passes the account
    "dayLossPct": 3.0,  # the firm's daily loss limit, of the balance the day started with
}
DAY = 86400000
EPS = 1e-9
BERLIN = ZoneInfo("Europe/Berlin")


def settings(account):
    """The four numbers the account is played with. Any other key (an old settings file) is ignored."""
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


FIRM_DAY_TURN = 30 * 60000  # the firm's day turns at 00:30 UTC


def firm_day(t):
    """The firm's day of minute t (a number that grows by one a day): it turns at 00:30 UTC."""
    return (int(t) - FIRM_DAY_TURN) // DAY


def firm_day_start(t):
    """The minute (ms) the firm's day of t started (00:30 UTC)."""
    return firm_day(t) * DAY + FIRM_DAY_TURN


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
    account that reaches its target, its floor or the daily loss limit closed and the next one started at that minute."""

    def __init__(self, cfg, start=0):
        self.cfg = cfg
        self.open = []  # (trade, risk, account) still running
        self.eq = 0.0
        self.day_eq = {}  # the balance each day started with (percent over the account's start)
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
            "endedBy": None,  # "target", "floor" or "dayLoss"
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
        d = firm_day(x)
        self.day_eq.setdefault(d, self.eq)
        self.eq += pnl
        self.pnl_by_day[d] = self.pnl_by_day.get(d, 0.0) + pnl
        a["equityPct"] = round(self.eq, 4)
        a["peakPct"] = round(max(a["peakPct"], self.eq), 4)
        a["lowPct"] = round(min(a["lowPct"], self.eq), 4)
        by = (
            "target"
            if self.eq >= self.cfg["targetPct"] - EPS
            else "floor"
            if self.eq <= self.cfg["floorPct"] + EPS
            else "dayLoss"
            if self.day_lost(d) >= self.cfg["dayLossPct"] - EPS
            else None
        )
        if by:
            a.update(end=x, result="passed" if by == "target" else "failed", endedBy=by)
            self.accounts.append(self._new(a["n"] + 1, x))
            self.eq = 0.0
            self.day_eq = {}
            self.pnl_by_day = {}

    def day_lost(self, d):
        """What day d lost so far, in percent of the balance the day started with (0 when the day is up)."""
        start_eq = self.day_eq.get(d, self.eq)
        return max(0.0, (start_eq - self.eq) * 100.0 / (100.0 + start_eq))

    def view(self, t, s):
        """What the choosing above may read at minute t, after state(t): the balance, the balance the firm's day started
        with, the risk still open in this account and every open trade (trade, risk, account). A copy: it changes
        nothing."""
        n = self.acct["n"]
        return {
            "t": t,
            "account": n,
            "equity": self.eq,
            "dayStartEq": self.day_eq.get(firm_day(t), self.eq),
            "openRisk": sum(r for _, r, m in self.open if m == n),
            "open": list(self.open),
            "cfg": dict(self.cfg),
            "risk": s["risk"],
        }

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
            "day": self.pnl_by_day.get(firm_day(t), 0.0),
            "lost": self.day_lost(firm_day(t)),
            "risk": self.cfg["riskPct"],
        }


def book(items, account=None, now=None, start=None, choose=None):
    """{"marks": {id: {"book": True | "next" | "left", "risk": r, "account": n}}, "state": {...}, "accounts": [...]} for
    the live trades.

    Every trade entered (an entry price, its order minute) is in the account from its order minute, in the order they
    entered (two of the same minute by their id). A forming one with its expected position (not wide) is
    marked "next": it enters the account when it enters. `start`: the first account's first minute.

    `choose`: the choosing above the book (the bodyguard, live_guard.py), or None for every trade. It is asked
    `choose.risk(view)` for the risk of a trade and `choose.why(f, t, view, kind)` ("entered" or "next") for the reason it
    leaves a trade out, None to take it. `view` is the account at minute t, read only. A trade it leaves out is marked
    "left" with its reason and is never played. The book itself still knows no limit but the firm's three."""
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
            and not f.get("archived")
        ),
        key=lambda f: (f["orderAt"], str(f.get("id"))),
    )
    marks = {}
    for f in entered:
        s = b.state(f["orderAt"])
        if choose is not None:
            v = b.view(f["orderAt"], s)
            s["risk"] = choose.risk(v)
            v["risk"] = s["risk"]
            why = choose.why(f, f["orderAt"], v, "entered")
            if why:
                marks[f["id"]] = {
                    "book": "left",
                    "why": why,
                    "risk": s["risk"],
                    "account": b.acct["n"],
                }
                continue
        b.take(f, s["risk"])
        marks[f["id"]] = {"book": True, "risk": s["risk"], "account": b.acct["n"]}
    now = now if now is not None else (max((f["orderAt"] for f in entered), default=0))
    s = b.state(now)
    if choose is not None:
        v = b.view(now, s)
        s["risk"] = v["risk"] = choose.risk(v)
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
        why = choose.why(f, now, v, "next") if choose is not None else None
        if why:
            marks[f["id"]] = {"book": "left", "why": why, "risk": s["risk"]}
            continue
        marks[f["id"]] = {"book": "next", "risk": s["risk"]}
    state = {
        "start": b.acct["start"],
        "firstStart": start,
        "account": b.acct["n"],
        "equityPct": round(s["equity"], 4),
        "targetPct": cfg["targetPct"],
        "floorPct": cfg["floorPct"],
        "dayLossPct": cfg["dayLossPct"],
        "riskPct": s["risk"],
        "today": {
            "dayStart": day_start(now) if now else None,
            "nextDay": next_day(now) if now else None,
            # the firm's day, for its daily loss limit: from 00:30 UTC
            "firmDayStart": firm_day_start(now) if now else None,
            "firmNextDay": firm_day_start(now) + DAY if now else None,
            "resultPct": round(s["day"], 4),
            "lostPct": round(s["lost"], 4),  # of the balance the day started with
        },
        "open": len(b.open),
        "openIds": [f["id"] for f, _, _ in b.open],
        "taken": b.count,
    }
    return {"marks": marks, "state": state, "accounts": b.accounts}
