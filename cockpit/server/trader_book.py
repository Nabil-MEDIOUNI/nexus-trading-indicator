"""D177, the trader's book: which of the system's trades the trader takes, under the prop account's two limits by design.

The scout (the detector, the forward test, the backtest) keeps every trade. The book takes a trade, in the order trades enter,
only when (1) its coin has no trade in the book open, (2) the day's losses so far, plus the risk of the book's open trades,
plus this trade's risk stay inside the day's budget (so even if every open trade hit its stop at once, the day holds), and
(3) the account, minus that same risk, stays above its floor. The risk a trade halves once the account is down to the brake.
One function for the page (Live's Your trades and the path), the alerts, and the research that plays it over the four years.

All amounts are in percent of the account's start: a trade risks `risk` percent and ends at R times it.
"""

DEFAULTS = {
    "riskPct": 0.5,  # the risk a trade
    "dayBudgetPct": 2.0,  # the most the day may lose, open trades counted at their stops (the prop allows 3; D177: 2 played best
    # with 1 percent of room: every weekly start of the four years passed, a median of 9.5 days)
    "brakeAtPct": -3.0,  # from here down, a trade risks brakeRiskPct
    "brakeRiskPct": 0.25,
    "floorPct": -6.0,  # the prop's static floor
    "targetPct": 10.0,  # the evaluation's target
    "maxOpen": 1,  # D177, the trader: one trade at a time, the next after it closes
}
AFTER_SHOWN = 3  # the trades shown as what comes next
PROP_DAY = 30 * 60000  # the prop day starts at 00:30 UTC
DAY = 86400000
EPS = 1e-9


def settings(account):
    out = dict(DEFAULTS)
    for k in DEFAULTS:
        v = (account or {}).get(k)
        if isinstance(v, (int, float)) and not isinstance(v, bool):
            out[k] = float(v)
    return out


def _day(t):
    return (t - PROP_DAY) // DAY


def _exit(f):
    r = f.get("result") or {}
    return (
        r.get("at")
        if isinstance(r.get("R"), (int, float))
        and isinstance(r.get("at"), (int, float))
        else None
    )


class _Book:
    """The book in time order: its closed trades folded into the equity and the day's losses once, its open trades kept."""

    def __init__(self, cfg):
        self.cfg = cfg
        self.open = []  # (trade, risk) still running
        self.eq = 0.0
        self.lost_by_day = {}
        self.pnl_by_day = {}  # D177: the day's result, for "today" on Live
        self.count = 0

    def take(self, f, r):
        self.open.append((f, r))
        self.count += 1

    def state(self, t):
        """The account at minute t (t never goes back): equity from the closed trades, today's losses, the open risk."""
        still = []
        for f, r in self.open:
            x = _exit(f)
            if x is not None and x <= t:
                pnl = f["result"]["R"] * r
                self.eq += pnl
                self.pnl_by_day[_day(x)] = self.pnl_by_day.get(_day(x), 0.0) + pnl
                if pnl < 0:
                    self.lost_by_day[_day(x)] = self.lost_by_day.get(_day(x), 0.0) - pnl
            else:
                still.append((f, r))
        self.open = still
        coins = {}
        for f, _ in self.open:
            coins.setdefault(f.get("coin"), f["orderAt"])
        brake = self.eq <= self.cfg["brakeAtPct"] + EPS
        return {
            "equity": self.eq,
            "lost": self.lost_by_day.get(_day(t), 0.0),
            "day": self.pnl_by_day.get(_day(t), 0.0),
            "open": sum(r for _, r in self.open),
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
                "since": min(x["orderAt"] for x, _ in self.open),
            }
        if after:
            s = dict(s, open=0.0)
        if s["lost"] + s["open"] + s["risk"] > self.cfg["dayBudgetPct"] + EPS:
            return s, {
                "code": "budget",
                "lost": round(s["lost"], 4),
                "open": round(s["open"], 4),
                "budget": self.cfg["dayBudgetPct"],
                "risk": s["risk"],
            }
        if s["equity"] - s["open"] - s["risk"] <= self.cfg["floorPct"] + EPS:
            return s, {
                "code": "floor",
                "equity": round(s["equity"], 4),
                "floor": self.cfg["floorPct"],
            }
        return s, None


def book(items, account=None, now=None, start=None, rank=None):
    """{"marks": {id: {"book": True | "next" | False, "risk": r, "why": {...}}}, "state": {...}} for the live trades.

    A trade entered (an entry price, its order minute) is judged at its order minute; a forming one with its expected
    position (not wide) is judged at `now` as if it entered now ("next": it fits). `start`: the account's first minute."""
    cfg = settings(account)
    b = _Book(cfg)
    start = start or 0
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
        key=lambda f: (f["orderAt"], str(f.get("id"))),
    )
    marks = {}
    for f in entered:
        s, why = b.fits(f, f["orderAt"])
        if why:
            marks[f["id"]] = {"book": False, "why": why}
        else:
            b.take(f, s["risk"])
            marks[f["id"]] = {"book": True, "risk": s["risk"]}
    now = now if now is not None else (max((f["orderAt"] for f in entered), default=0))
    # D177, the trader: "the system highlights the trades that I should really take now": of the forming trades that would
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
    room = (
        min(
            int(
                (max(0.0, cfg["dayBudgetPct"] - s["lost"] - s["open"]) + EPS)
                // s["risk"]
            ),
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
    left = max(0.0, cfg["dayBudgetPct"] - s["lost"] - s["open"])
    state = {
        "start": start,
        "equityPct": round(s["equity"], 4),
        "targetPct": cfg["targetPct"],
        "floorPct": cfg["floorPct"],
        "brake": s["brake"],
        "riskPct": s["risk"],
        "today": {
            "resultPct": round(s["day"], 4),
            "lostPct": round(s["lost"], 4),
            "openRiskPct": round(s["open"], 4),
            "budgetPct": cfg["dayBudgetPct"],
            "leftPct": round(left, 4),
            "canTake": min(
                int((left + EPS) // s["risk"]),
                max(0, int(cfg["maxOpen"]) - len(b.open)),
            )
            if s["risk"] > 0
            else 0,
            "stopped": s["lost"] + s["risk"]
            > cfg["dayBudgetPct"] + EPS,  # the day's budget is used by losses
        },
        "maxOpen": int(cfg["maxOpen"]),
        "open": len(b.open),
        "openIds": [f["id"] for f, _ in b.open],
        "taken": b.count,
    }
    return {"marks": marks, "state": state}
