"""The trader's book (the bodyguard): which of the system's trades the trader takes, under the account's limits.

The scout (the detector, the forward test, the backtest) keeps every trade and never reads this module. The book only reads
what the scout produced. It takes a trade, in the order trades enter, only when (1) its coin has no trade in the book open,
(2) fewer than `maxOpen` trades are open, (3) the day's net loss so far, plus the risk of the book's open trades, plus this
trade's risk stay inside the day's stop (so even if every open trade hit its stop at once, the day holds), and (4) the
account, minus that same risk, stays above its floor. The risk a trade halves once the account is down to the brake.

the day starts at midnight Berlin time; the day's loss is the balance under the one the day started with, in percent
of that balance; when the account passes (+10) or touches its floor (-6) a new account starts at that minute, and the book
keeps every account with its trades (the Accounts page).

One function for the page (Live), the alerts, and the research that plays it over the four years.
All amounts are in percent of the account's start: a trade risks `risk` percent and ends at R times it.
"""

import datetime as _dt
from zoneinfo import ZoneInfo

DEFAULTS = {
    "riskPct": 1.0,  # the trader's rule: 1 percent a trade
    "dayBudgetPct": 1.0,  # the trader's own day stop (the hard limit is hardDayPct)
    "hardDayPct": 3.0,  # the account's hard day limit, of the day's starting balance
    "brakeAtPct": -3.0,  # from here down, a trade risks brakeRiskPct
    "brakeRiskPct": 0.5,
    "floorPct": -6.0,  # the static floor
    "targetPct": 10.0,  # the target that passes the account
    "maxOpen": 1,  # the trader: one trade at a time, the next after it closes
}
AFTER_SHOWN = 3  # the trades shown as what comes next
DAY = 86400000
EPS = 1e-9
BERLIN = ZoneInfo("Europe/Berlin")


def settings(account):
    out = dict(DEFAULTS)
    for k in DEFAULTS:
        v = (account or {}).get(k)
        if isinstance(v, (int, float)) and not isinstance(v, bool):
            out[k] = float(v)
    if "brakeRiskPct" not in (account or {}):
        out["brakeRiskPct"] = out["riskPct"] / 2  # the brake halves the risk a trade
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
    """The book in time order: its closed trades folded into the account and the day once, its open trades kept, an
    account that passes or touches its floor closed and the next one started at that minute."""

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
        self.day_eq.setdefault(d, self.eq)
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
            self.day_eq = {d: 0.0}
            self.pnl_by_day = {}

    def state(self, t):
        """The account at minute t (t never goes back): its balance, today's net loss, the open risk."""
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
        mine = [o for o in self.open if o[2] == self.acct["n"]]
        coins = {}
        for f, _, _ in self.open:
            coins.setdefault(f.get("coin"), f["orderAt"])
        d = _day(t)
        start_eq = self.day_eq.get(d, self.eq)
        lost = max(0.0, (start_eq - self.eq) * 100.0 / (100.0 + start_eq))
        brake = self.eq <= self.cfg["brakeAtPct"] + EPS
        return {
            "equity": self.eq,
            "lost": lost,
            "day": self.pnl_by_day.get(d, 0.0),
            "open": sum(r for _, r, _ in mine),
            "coins": coins,
            "brake": brake,
            "risk": self.cfg["brakeRiskPct"] if brake else self.cfg["riskPct"],
        }

    def fits(self, f, t, after=False):
        """Whether f fits at t; `after`: as if the open trades had closed (what comes next once they end)."""
        s = self.state(t)
        if not after and f.get("coin") in s["coins"]:
            return s, {"code": "coin", "since": s["coins"][f.get("coin")]}
        if not after and len(self.open) >= int(self.cfg["maxOpen"]):
            return s, {
                "code": "open",
                "max": int(self.cfg["maxOpen"]),
                "since": min(x["orderAt"] for x, _, _ in self.open),
            }
        if after:
            s = dict(s, open=0.0)
        # a trade may at worst touch the floor (that ends the account, and the next starts), never cross it. With less room
        # left above the floor than a trade's risk, the trade risks what is left: refusing it froze the account for good (found
        # twice: at -5 with 1 percent, then at -5.5 after a half point win)
        room = s["equity"] - s["open"] - self.cfg["floorPct"]
        if room <= EPS:
            return s, {
                "code": "floor",
                "equity": round(s["equity"], 4),
                "floor": self.cfg["floorPct"],
            }
        if room < s["risk"]:
            s = dict(s, risk=round(room, 4))
        budget = min(self.cfg["dayBudgetPct"], self.cfg["hardDayPct"])
        if s["lost"] + s["open"] + s["risk"] > budget + EPS:
            return s, {
                "code": "budget",
                "lost": round(s["lost"], 4),
                "open": round(s["open"], 4),
                "budget": self.cfg["dayBudgetPct"],
                "risk": s["risk"],
            }
        return s, None


def book(items, account=None, now=None, start=None, rank=None):
    """{"marks": {id: {"book": True | "next" | "after" | False, "risk": r, "why": {...}}}, "state": {...},
    "accounts": [...]} for the live trades.

    A trade entered (an entry price, its order minute) is judged at its order minute; a forming one with its expected
    position (not wide) is judged at `now` as if it entered now ("next": it fits). `start`: the first account's first minute."""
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
        s, why = b.fits(f, f["orderAt"])
        if why:
            marks[f["id"]] = {"book": False, "why": why}
        else:
            b.take(f, s["risk"])
            marks[f["id"]] = {"book": True, "risk": s["risk"], "account": b.acct["n"]}
    now = now if now is not None else (max((f["orderAt"] for f in entered), default=0))
    # the trader: "the system highlights the trades that I should really take now": of the forming trades that would
    # fit now, the best one per coin (the pick order: `rank`, smaller first), then the best across coins, as many as the day's
    # room holds; the others wait, each with why
    fitting, waiting, rank = (
        [],
        [],
        rank or (lambda f: (str(f.get("setup")), str(f.get("id")))),
    )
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
        s, why = b.fits(f, now)
        if why and why["code"] in ("open", "coin"):
            s2, why2 = b.fits(f, now, after=True)
            if not why2:
                waiting.append(f)
                continue
        if why:
            marks[f["id"]] = {"book": False, "why": why}
        else:
            fitting.append(f)
    s = b.state(now)
    budget = min(cfg["dayBudgetPct"], cfg["hardDayPct"])
    room = (
        min(
            int((max(0.0, budget - s["lost"] - s["open"]) + EPS) // s["risk"]),
            max(0, int(cfg["maxOpen"]) - len(b.open)),
        )
        if s["risk"] > 0
        else 0
    )
    # what comes next: the best few that fit once the open trades close, one per coin
    later = {}
    for f in sorted(waiting, key=rank):
        later.setdefault(f.get("coin"), f)
    shown = {f["id"] for f in sorted(later.values(), key=rank)[:AFTER_SHOWN]}
    for f in waiting:
        marks[f["id"]] = (
            {"book": "after", "risk": s["risk"]}
            if f["id"] in shown
            else {
                "book": False,
                "why": {"code": "open", "max": int(cfg["maxOpen"]), "later": True},
            }
        )
    best = {}
    for f in sorted(fitting, key=rank):
        best.setdefault(f.get("coin"), f)
    picks = sorted(best.values(), key=rank)[:room]
    chosen = {f["id"] for f in picks}
    for f in fitting:
        if f["id"] in chosen:
            marks[f["id"]] = {"book": "next", "risk": s["risk"]}
        elif best.get(f.get("coin")) is not f:
            marks[f["id"]] = {
                "book": False,
                "why": {"code": "better", "into": best[f.get("coin")]["id"]},
            }
        else:
            marks[f["id"]] = {"book": False, "why": {"code": "room", "room": room}}
    s = b.state(now)
    left = max(0.0, budget - s["lost"] - s["open"])
    state = {
        "start": b.acct["start"],
        "firstStart": start,
        "account": b.acct["n"],
        "equityPct": round(s["equity"], 4),
        "targetPct": cfg["targetPct"],
        "floorPct": cfg["floorPct"],
        "brake": s["brake"],
        "riskPct": s["risk"],
        "today": {
            "dayStart": day_start(now) if now else None,
            "nextDay": next_day(now) if now else None,
            "resultPct": round(s["day"], 4),
            "lostPct": round(s["lost"], 4),
            "openRiskPct": round(s["open"], 4),
            "budgetPct": cfg["dayBudgetPct"],
            "hardPct": cfg["hardDayPct"],
            "leftPct": round(left, 4),
            "canTake": min(
                int((left + EPS) // s["risk"]),
                max(0, int(cfg["maxOpen"]) - len(b.open)),
            )
            if s["risk"] > 0
            else 0,
            "stopped": s["lost"] + s["risk"]
            > budget + EPS,  # the day's stop is reached by its net loss
        },
        "maxOpen": int(cfg["maxOpen"]),
        "open": len(b.open),
        "openIds": [f["id"] for f, _, _ in b.open],
        "taken": b.count,
    }
    return {"marks": marks, "state": state, "accounts": b.accounts}
