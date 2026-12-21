"""The bodyguard's own rules on each trade it proposes (docs/simulator-design.md decision 31, rule 6 of his word).

The scout (the detector, the forward test, the backtest) finds every trade and knows nothing of the account. The book
(trader_book.py) plays the trades it is handed against the firm's three limits and nothing else. Between the two, the
bodyguard decides which trades it proposes to the trader and which ones the account takes. This module holds its rules.
They are the trader's own, kept in his settings (`guard` in cockpit/data/settings.json) or in the copy of his rules a
simulation keeps, never fixed here. A rule that is not set is off. With no rules at all the book takes every trade, as
before.

  earned      a list of setups: a trade of any other setup is never proposed (None: every setup the detector watches)
  oneAtATime  a new trade only once the trade before has closed
  dayStopR    his day stop in R: a trade is proposed only while one more loss cannot take his day past -dayStopR R.
              His day is the Berlin day. The day counts every closed trade that ended in it, of any account, and the
              risk still open
  maxDay      at most this many trades a Berlin day, counted on the day of their order
  maxSide     at most this many trades a Berlin day on one side
  halfAtPct   the risk is halved while the account's balance is at or below this (for example -3)
  hours       {"from": "08:00", "to": "22:00"}: a trade is proposed and taken only when its order falls in these Berlin
              hours
  fitLimits   (on unless set false) a trade whose stop would take the account to the firm's floor or past the firm's day
              line is not proposed. The halved risk is the risk it is checked at

A forming trade whose order time has passed (its plan's `endsBy`, or the row's `expiresAt`) is never proposed: it is
stale, whatever the rules.

Each trade left out keeps its reason, the key of WHY. The rows of the scout are never changed.
"""

import datetime as _dt

import trader_book

EPS = 1e-9
KEYS = (
    "earned",
    "oneAtATime",
    "dayStopR",
    "maxDay",
    "maxSide",
    "halfAtPct",
    "hours",
    "fitLimits",
)

WHY = {
    "earned": "The setup has not earned its place.",
    "stale": "Its order time has passed.",
    "hours": "Its order falls outside your trading hours.",
    "open": "A trade is still open.",
    "dayStop": "Your day stop. One more loss would take today past your limit.",
    "maxDay": "Today already has your number of trades.",
    "maxSide": "Today already has your number of trades on this side.",
    "floor": "Its stop would take the account to the firm's floor.",
    "dayLine": "Its stop would take today past the firm's daily loss line.",
}


def _num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def _side(f):
    s = f.get("side")
    if s in (1, "long", "buy", "Long", "LONG"):
        return "long"
    if s in (-1, "short", "sell", "Short", "SHORT"):
        return "short"
    return str(s)


def _minute_of_day(t):
    d = _dt.datetime.fromtimestamp(int(t) / 1000, trader_book.BERLIN)
    return d.hour * 60 + d.minute


def _hm(s):
    h, m = s.split(":")
    return int(h) * 60 + int(m)


def in_hours(t, hours):
    """True when minute t (ms) falls in the Berlin hours {"from", "to"} (to not included). An overnight span wraps."""
    if not hours:
        return True
    a, z, m = _hm(hours["from"]), _hm(hours["to"]), _minute_of_day(t)
    return a <= m < z if a < z else (m >= a or m < z)


def _ends(f):
    p = f.get("plan") or {}
    for v in (p.get("endsBy"), f.get("expiresAt")):
        if _num(v):
            return v
    return None


def _order_minute(f, now):
    """The minute a forming trade's order is typed: its plan's decide minute when that is still ahead, else now."""
    p = f.get("plan") or {}
    for v in (p.get("decideAt"), f.get("orderAt")):
        if _num(v) and v > now:
            return v
    return now


class Guard:
    """The choosing handed to trader_book.book. It keeps the trades the account took, with their risk, so his day counts
    every account of the day."""

    def __init__(self, rules, risk_pct):
        self.rules = {k: (rules or {}).get(k) for k in KEYS}
        if self.rules["fitLimits"] is None:
            self.rules["fitLimits"] = True
        self.base = float(risk_pct)
        self.taken = []  # (trade, risk)

    def risk(self, v):
        h = self.rules["halfAtPct"]
        if _num(h) and v["equity"] <= h + EPS:
            return self.base / 2
        return self.base

    def _today(self, t):
        """His Berlin day at minute t: the closed result in percent, and the trades ordered in it."""
        d = trader_book._day(t)
        closed, n, sides = 0.0, 0, {}
        for f, r in self.taken:
            res = f.get("result") or {}
            at = res.get("at")
            if (
                _num(res.get("R"))
                and _num(at)
                and at <= t
                and trader_book._day(at) == d
            ):
                closed += res["R"] * r
            if trader_book._day(f["orderAt"]) == d and f["orderAt"] <= t:
                n += 1
                sides[_side(f)] = sides.get(_side(f), 0) + 1
        return closed, n, sides

    def why(self, f, t, v, kind):
        """The key of the reason a trade is left out at minute t, or None to take it (`kind`: "entered" or "next")."""
        ru = self.rules
        if ru["earned"] is not None and f.get("setup") not in ru["earned"]:
            return "earned"
        if kind == "next":
            e = _ends(f)
            if e is not None and e <= t:
                return "stale"
            when = _order_minute(f, t)
        else:
            when = t
        if ru["hours"] and not in_hours(when, ru["hours"]):
            return "hours"
        mine = [o for o in v["open"] if o[2] == v["account"]]
        if ru["oneAtATime"] and mine:
            return "open"
        r = v["risk"]
        closed, n, sides = self._today(t)
        if (
            _num(ru["dayStopR"])
            and closed - v["openRisk"] - r < -ru["dayStopR"] * r - EPS
        ):
            return "dayStop"
        if _num(ru["maxDay"]) and n >= ru["maxDay"]:
            return "maxDay"
        if _num(ru["maxSide"]) and sides.get(_side(f), 0) >= ru["maxSide"]:
            return "maxSide"
        if ru["fitLimits"]:
            cfg = v["cfg"]
            low = v["equity"] - v["openRisk"] - r
            if low <= cfg["floorPct"] + EPS:
                return "floor"
            s = v["dayStartEq"]
            if (s - low) * 100.0 / (100.0 + s) >= cfg["dayLossPct"] - EPS:
                return "dayLine"
        if kind == "entered":
            self.taken.append((f, r))
        return None


def check(rules):
    """His rules as Settings keep them, each checked, or None (every rule off). Raises ValueError with the reason."""
    if rules is None:
        return None
    if not isinstance(rules, dict) or set(rules) - set(KEYS):
        raise ValueError(
            "Your rules: earned, oneAtATime, dayStopR, maxDay, maxSide, halfAtPct, hours and fitLimits."
        )
    out = {}
    for k, v in rules.items():
        if v is None:
            out[k] = None
        elif k == "earned":
            if not isinstance(v, list) or not all(isinstance(x, str) for x in v):
                raise ValueError("Earned setups: a list of setup names.")
            out[k] = list(v)
        elif k in ("oneAtATime", "fitLimits"):
            if not isinstance(v, bool):
                raise ValueError(f"{k}: true or false.")
            out[k] = v
        elif k in ("maxDay", "maxSide"):
            if not _num(v) or int(v) != v or not 1 <= v <= 100:
                raise ValueError(f"{k}: a whole number from 1 to 100.")
            out[k] = int(v)
        elif k == "dayStopR":
            if not _num(v) or not 0 < v <= 100:
                raise ValueError("Day stop: more than 0 R, at most 100.")
            out[k] = float(v)
        elif k == "halfAtPct":
            if not _num(v) or not -100 < v < 0:
                raise ValueError("Halved risk: a balance below 0 percent.")
            out[k] = float(v)
        elif k == "hours":
            import re

            ok = (
                isinstance(v, dict)
                and set(v) == {"from", "to"}
                and all(
                    isinstance(v[x], str)
                    and re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", v[x])
                    for x in ("from", "to")
                )
                and v["from"] != v["to"]
            )
            if not ok:
                raise ValueError(
                    "Trading hours: from and to as two Berlin times, for example 08:00 and 22:00."
                )
            out[k] = {"from": v["from"], "to": v["to"]}
    return out


def play(items, account=None, rules=None, now=None, start=None):
    """trader_book.book with the bodyguard's rules above it. No rules: the book alone, every trade taken."""
    if rules is None:
        return trader_book.book(items, account, now=now, start=start)
    cfg = trader_book.settings(account)
    g = Guard(rules, cfg["riskPct"])
    return trader_book.book(items, account, now=now, start=start, choose=g)
