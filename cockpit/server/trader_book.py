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


def _num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def fill_at(f):
    """The minute an entered trade's order filled, or None while it still waits. A row that says nothing of its fill was
    filled at its order (a market entry)."""
    for v in (f.get("filledAt"), (f.get("result") or {}).get("filledAt")):
        if _num(v):
            return v
    lv = f.get("live") or {}
    if lv.get("state") == "entry" and not _num((f.get("result") or {}).get("R")):
        return None
    if lv.get("state") in ("active", "closed") and _num(lv.get("since")):
        return lv["since"]
    return f.get("orderAt")


def placeable(f, t):
    """True when a parked trade can still be placed at minute t: its order has not filled yet and its order time has not
    passed. Never a stale one."""
    if (f.get("live") or {}).get("state") == "expired":
        return False
    filled = fill_at(f)
    if filled is not None and filled <= t:
        return False
    for v in ((f.get("plan") or {}).get("endsBy"), f.get("expiresAt")):
        if _num(v) and v <= t:
            return False
    return True


class _Book:
    """One account slot in time order: its closed trades folded into the balance and the day once, its open trades kept,
    an account that reaches its target, its floor or the daily loss limit closed and the next one started at that minute.
    The next one after a pass is the funded account (a payout at the target), after a fail a new evaluation."""

    def __init__(self, cfg, start=0, slot=1):
        self.cfg = cfg
        self.slot = slot
        self.open = []  # (trade, risk, account) still running
        self.eq = 0.0
        self.day_eq = {}  # the balance each day started with (percent over the account's start)
        self.pnl_by_day = {}
        self.count = 0
        self.idle = start  # the minute its last trade ended: the account that waited longest takes a new trade
        self.fresh = []  # the accounts started since the book last looked: (minute, passed before)
        self.held = []  # the trades proposed to it and not confirmed yet: (trade, until)
        self.accounts = [self._new(1, start, slot, "evaluation")]

    @staticmethod
    def _new(n, start, slot=1, phase="evaluation"):
        return {
            "n": n,
            "slot": slot,
            "id": f"{slot}.{n}",
            "phase": phase,  # "evaluation", or "funded" after a pass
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

    def take(self, f, r, t=None):
        self.open.append((f, r, self.acct["n"]))
        self.count += 1
        t_ = {
            "id": f.get("id"),
            "coin": f.get("coin"),
            "side": f.get("side"),
            "setup": f.get("setup"),
            "orderAt": f.get("orderAt"),
            "riskPct": r,
        }
        if t is not None and t != f.get("orderAt"):
            t_["takenAt"] = t  # a parked trade the next account took
        self.acct["trades"].append(t_)

    def busy(self):
        n = self.acct["n"]
        return any(m == n for _, _, m in self.open)

    def reserved(self, t):
        return any(f.get("orderAt", t) <= t < until for f, until in self.held)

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
        self.idle = max(self.idle, x)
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
            # a pass starts the funded account on the same rules, a fail a new evaluation
            phase = "funded" if by == "target" else "evaluation"
            self.accounts.append(self._new(a["n"] + 1, x, self.slot, phase))
            self.fresh.append((x, by == "target"))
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
            "slot": self.slot,
            "accountId": self.acct["id"],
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

    def summary(self, now, s):
        """This slot's account now, for the page."""
        return {
            "slot": self.slot,
            "account": self.acct["n"],
            "accountId": self.acct["id"],
            "phase": self.acct["phase"],
            "start": self.acct["start"],
            "equityPct": round(s["equity"], 4),
            "riskPct": s["risk"],
            "today": {
                "resultPct": round(s["day"], 4),
                "lostPct": round(s["lost"], 4),
            },
            "open": sum(1 for _ in self.open if _[2] == self.acct["n"]),
            "openIds": [f["id"] for f, _, m in self.open if m == self.acct["n"]],
            "idleSince": self.idle,
            "taken": self.count,
        }


# a reason the rules give that ends the search: the trade is the trader's to confirm on this account, or Live never showed it
_FINAL = ("proposed", "unshown")


def book(items, account=None, now=None, start=None, choose=None, slots=1):
    """{"marks": {id: {"book": True | "next" | "left" | "proposed", "risk": r, "account": n, "slot": k, "accountId":
    "k.n"}}, "state": {...}, "accounts": [...]} for the live trades.

    `slots`: how many accounts he runs at once (his rule 13), 1 by default. Each slot holds one account at a time, on its
    own balance and its own firm's day. Every trade entered (an entry price, its order minute) goes, in the order they
    entered (two of the same minute by their id), to the free account that has waited longest: the one whose last trade
    ended first. Never to two accounts. When no account takes it because each has a trade open, it is parked
    (`parked`: True, and listed in the state with its reason). When an account passes, its slot starts the funded account
    at that minute, and that account is offered the parked trades that can still be placed (placeable), oldest first.
    A forming one with its expected position (not wide) is marked "next" on the account it would go to. `start`: the
    first account's first minute.

    `choose`: the choosing above the book (the bodyguard, live_guard.py), or None for every trade. It is asked
    `choose.risk(view)` for the risk of a trade and `choose.why(f, t, view, kind, last)` ("entered" or "next") for the
    reason this account leaves a trade out, None to take it. `last` is True on the last account the trade can go to.
    `choose.pin(f)`, when it has one, names the account he confirmed a trade for ("k.n"). `view` is the account at minute
    t, read only. A trade every account leaves out is marked "left" with the reason of the account that waited longest
    and is never played. The book itself still knows no limit but the firm's three."""
    cfg = settings(account)
    start = start or 0
    slots = max(1, int(slots or 1))
    lanes = [_Book(cfg, start, k + 1) for k in range(slots)]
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
    parked = []  # the trades no account could take because each had a trade open, oldest first
    pinned = []  # the trades he confirmed for an account of a slot that has not started yet
    pin = getattr(choose, "pin", None)

    def judged(lane, t):
        s = lane.state(t)
        if choose is not None:
            v = lane.view(t, s)
            s["risk"] = v["risk"] = choose.risk(v)
            return s, v
        return s, None

    def mark(lane, f, book_, r, **more):
        out = {
            "book": book_,
            "risk": r,
            "account": lane.acct["n"],
            "slot": lane.slot,
            "accountId": lane.acct["id"],
        }
        out.update(more)
        marks[f["id"]] = out

    def order(t):
        """The slots in the order a new trade is offered: a free one first, one not held by a proposal, then the one that
        waited longest."""
        return sorted(
            lanes, key=lambda b_: (b_.busy(), b_.reserved(t), b_.idle, b_.slot)
        )

    def offer(f, t, kind, tries):
        """Offers trade f at minute t to each slot of `tries` in turn. Returns (slot, why) of the slot that takes it
        (why None) or keeps it as a proposal, else (None, the reasons)."""
        whys = []
        for i, lane in enumerate(tries):
            s, v = judged(lane, t)
            if choose is None:
                return lane, None, s
            w = choose.why(f, t, v, kind, last=i == len(tries) - 1)
            if w is None or w in _FINAL:
                return lane, w, s
            whys.append((lane, w, s))
        return None, whys, None

    def enter(f, t, from_parked=None):
        """Trade f entered (or offered from the parked list) at minute t. Returns True when an account took it or holds it
        as a proposal."""
        want = pin(f) if pin is not None else None
        tries = order(t)
        if want:
            slot, _, n = str(want).partition(".")
            lane = (
                lanes[int(slot) - 1]
                if slot.isdigit() and 1 <= int(slot) <= slots
                else None
            )
            if lane is not None and n.isdigit():
                if int(n) > lane.acct["n"]:
                    pinned.append(
                        (f, want)
                    )  # confirmed for an account of this slot that starts later
                    return True
                if int(n) == lane.acct["n"]:
                    tries = [lane]
        lane, w, s = offer(f, t, "entered", tries)
        if lane is not None and w is None:
            lane.take(f, s["risk"], t)
            more = {"fromParked": t} if from_parked else {}
            mark(lane, f, True, s["risk"], **more)
            return True
        if (
            lane is not None and w == "unshown"
        ):  # Live never showed it to him: never proposed after the fact
            mark(lane, f, "left", s["risk"], why=w)
            return True
        if (
            lane is not None
        ):  # his to confirm on this account: the account is held while the trade may still be his
            end = _exit(f)
            lane.held.append((f, end if end is not None else float("inf")))
            mark(lane, f, "proposed", s["risk"])
            return True
        if from_parked:
            return False
        first_lane, first_why, s0 = w[0]
        busy = any(x == "open" for _, x, _ in w)
        why = "open" if busy else first_why
        out = {
            "book": "left",
            "why": why,
            "risk": s0["risk"],
            "account": first_lane.acct["n"],
        }
        if busy:
            out["parked"] = True
            parked.append(f)
        marks[f["id"]] = out
        return False

    def settle(t):
        """Every slot settled to minute t. An account that started (a pass or a fail) is first given the trades he
        confirmed for it, then after a pass the parked trades that can still be placed, in time order."""
        while True:
            fresh = []
            for lane in lanes:
                lane.state(t)
                fresh += [(x, lane.slot, won, lane) for x, won in lane.fresh]
                lane.fresh = []
            if not fresh:
                return
            for x, _, won, lane in sorted(fresh, key=lambda e: (e[0], e[1])):
                aid = lane.acct["id"] if lane.acct["start"] == x else None
                for f, want in [p for p in pinned if p[1] == aid]:
                    pinned.remove((f, want))
                    enter(f, x)
                if not won:
                    continue
                for f in list(parked):
                    if not placeable(f, x):
                        continue
                    if enter(f, x, from_parked=True):
                        parked.remove(f)

    for f in entered:
        settle(f["orderAt"])
        enter(f, f["orderAt"])
    now = now if now is not None else (max((f["orderAt"] for f in entered), default=0))
    settle(now)
    for f, _ in pinned:
        marks[f["id"]] = {"book": "left", "why": "notStarted", "risk": cfg["riskPct"]}
    states = {}
    for lane in lanes:
        states[lane.slot] = judged(lane, now)
    # the forming ones in the order they formed (then by id), so each proposal names the same account at every reading
    forming = sorted(
        (f for f in items if not f.get("entry")),
        key=lambda f: (
            f.get("formingSince") or f.get("touchAt") or f.get("orderAt") or 0,
            str(f.get("id")),
        ),
    )
    for f in forming:
        p = f.get("plan") or {}
        live = f.get("live") or {}
        if (
            f.get("entry")
            or live.get("state") != "forming"
            or not p.get("expected")
            or p.get("wide")
        ):
            continue
        if choose is None:
            lane = order(now)[0]
            lane.held.append((f, float("inf")))
            mark(lane, f, "next", states[lane.slot][0]["risk"])
            continue
        whys, took = [], None
        tries = order(now)
        want = pin(f) if pin is not None else None
        mine = [b_ for b_ in lanes if b_.acct["id"] == want]
        if mine:  # he confirmed it for this account: it stays proposed there
            tries = mine
        for i, lane in enumerate(tries):
            s, v = states[lane.slot]
            w = choose.why(f, now, v, "next", last=i == len(tries) - 1)
            if w is None:
                took = lane
                break
            whys.append((lane, w, s))
        if took is not None:
            took.held.append((f, float("inf")))
            mark(took, f, "next", states[took.slot][0]["risk"])
            continue
        first_why, s0 = whys[0][1], whys[0][2]
        why = "open" if any(x == "open" for _, x, _ in whys) else first_why
        marks[f["id"]] = {"book": "left", "why": why, "risk": s0["risk"]}
    one = lanes[0]
    s = states[1][0]
    state = {
        "start": one.acct["start"],
        "firstStart": start,
        "account": one.acct["n"],
        "accountId": one.acct["id"],
        "phase": one.acct["phase"],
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
        "open": sum(len(b_.open) for b_ in lanes),
        "openIds": [f["id"] for b_ in lanes for f, _, _ in b_.open],
        "taken": sum(b_.count for b_ in lanes),
        "slots": slots,
        "lanes": [lane.summary(now, states[lane.slot][0]) for lane in lanes],
        # the trades parked because every account had a trade open, never taken since: each with its reason
        "parked": [
            {"id": f["id"], "why": marks[f["id"]]["why"], "orderAt": f.get("orderAt")}
            for f in parked
        ],
    }
    accounts = sorted(
        (a for b_ in lanes for a in b_.accounts),
        key=lambda a: (a["start"], a["slot"], a["n"]),
    )
    return {"marks": marks, "state": state, "accounts": accounts}
