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
              His day is the Berlin day. The day counts every closed trade of the account that ended in it, and the
              risk still open. Each account keeps its own day, his count of trades and his sides too
  maxDay      at most this many trades a Berlin day, counted on the day of their order
  maxSide     at most this many trades a Berlin day on one side
  halfAtPct   the risk is halved while the account's balance is at or below this (for example -3)
  hours       {"from": "08:00", "to": "22:00"}: a trade is proposed and taken only when its order falls in these Berlin
              hours
  fitLimits   (on unless set false) a trade whose stop would take the account to the firm's floor or past the firm's day
              line is not proposed. The halved risk is the risk it is checked at
  maxStopPct  his widest stop, in percent of the entry (for example 3): a trade whose stop is further is not proposed
  sizeFit     (on unless set false) a trade whose size needs more leverage than Kraken allows on its market (the risk in
              percent divided by the stop in percent, against the market's leverage in engine/markets.js) is not
              proposed. A market not in the list gets 2, the lowest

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
    "maxStopPct",
    "sizeFit",
)
LEVERAGE_OTHER = 2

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
    "stopWide": "Its stop is further from the entry than your widest stop.",
    "size": "Its size needs more leverage than Kraken allows on this market.",
    "unshown": "Live never showed it to you before it entered.",
    "notStarted": "You confirmed it for an account that has not started.",
}


def _pos(f, k):
    v = f.get(k)
    if _num(v) and v > 0:
        return float(v)
    v = (f.get("plan") or {}).get(k)
    return float(v) if _num(v) and v > 0 else None


def stop_pct(f):
    """The stop's distance from the entry, in percent of the entry, or None when either is not known."""
    e, s = _pos(f, "entry"), _pos(f, "stop")
    if e is None or s is None or e == s:
        return None
    return abs(e - s) * 100.0 / e


_leverage = None


def leverage_of(coin):
    """Kraken's leverage on the market, read from the one list of markets. A market not in it gets the lowest, 2."""
    global _leverage
    if _leverage is None:
        import markets

        _leverage = {m["coin"]: m.get("leverage") for m in markets.MARKETS}
    v = _leverage.get(coin)
    return v if _num(v) and v > 0 else LEVERAGE_OTHER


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
        for k in ("fitLimits", "sizeFit"):
            if self.rules[k] is None:
                self.rules[k] = True
        self.base = float(risk_pct)
        self.taken = []  # (trade, risk, account id, the minute it was taken)

    def risk(self, v):
        h = self.rules["halfAtPct"]
        if _num(h) and v["equity"] <= h + EPS:
            return self.base / 2
        return self.base

    def _today(self, t, acct="1.1"):
        """His Berlin day at minute t on one account: the closed result in percent, and the trades taken in it. Each
        account keeps its own day (his rule 13), as the lab's chain() does: the funded account after a pass, or the new
        evaluation after a fail, starts its day at zero."""
        d = trader_book._day(t)
        closed, n, sides = 0.0, 0, {}
        for f, r, k, when in self.taken:
            if k != acct:
                continue
            res = f.get("result") or {}
            at = res.get("at")
            if (
                _num(res.get("R"))
                and _num(at)
                and at <= t
                and trader_book._day(at) == d
            ):
                closed += res["R"] * r
            if trader_book._day(when) == d and when <= t:
                n += 1
                sides[_side(f)] = sides.get(_side(f), 0) + 1
        return closed, n, sides

    def why(self, f, t, v, kind, last=True):
        """The key of the reason a trade is left out at minute t, or None to take it (`kind`: "entered" or "next"). A trade
        entered and taken is kept for his day."""
        w = self.judge(f, t, v, kind)
        if w is None and kind == "entered":
            self.taken.append((f, v["risk"], v.get("accountId", "1.1"), t))
        return w

    def judge(self, f, t, v, kind):
        """The reason a trade would be left out at minute t, or None. It changes nothing."""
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
        sp = stop_pct(f)
        if _num(ru["maxStopPct"]) and sp is not None and sp > ru["maxStopPct"] + EPS:
            return "stopWide"
        if (
            ru["sizeFit"]
            and sp is not None
            and v["risk"] / sp > leverage_of(f.get("coin")) + EPS
        ):
            return "size"
        mine = [o for o in v["open"] if o[2] == v["account"]]
        if ru["oneAtATime"] and mine:
            return "open"
        r = v["risk"]
        closed, n, sides = self._today(t, v.get("accountId", "1.1"))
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
        return None


def check(rules):
    """His rules as Settings keep them, each checked, or None (every rule off). Raises ValueError with the reason."""
    if rules is None:
        return None
    if not isinstance(rules, dict) or set(rules) - set(KEYS):
        raise ValueError(
            "Your rules: earned, oneAtATime, dayStopR, maxDay, maxSide, halfAtPct, hours, fitLimits, maxStopPct and sizeFit."
        )
    out = {}
    for k, v in rules.items():
        if v is None:
            out[k] = None
        elif k == "earned":
            if not isinstance(v, list) or not all(isinstance(x, str) for x in v):
                raise ValueError("Earned setups: a list of setup names.")
            out[k] = list(v)
        elif k in ("oneAtATime", "fitLimits", "sizeFit"):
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
        elif k == "maxStopPct":
            if not _num(v) or not 0 < v <= 100:
                raise ValueError("Widest stop: more than 0 percent, at most 100.")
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


def play(items, account=None, rules=None, now=None, start=None, slots=1):
    """trader_book.book with the bodyguard's rules above it. No rules: the book alone, every trade taken. `slots`: how
    many accounts at once."""
    if rules is None:
        return trader_book.book(items, account, now=now, start=start, slots=slots)
    cfg = trader_book.settings(account)
    g = Guard(rules, cfg["riskPct"])
    return trader_book.book(items, account, now=now, start=start, choose=g, slots=slots)


class Confirmed:
    """The choosing on Live: the bodyguard's rules (a Guard, or None for no rules) over his own word. The book plays only
    the trades he confirmed (live_choices.py, his rule 38), and each proposal is judged against them, so his day, his
    count and his open trade are his real ones.

    An entered trade he confirmed is played at the risk in force, whatever the rules now say: he took it. An entered trade
    he did not confirm is left out: "proposed" when the rules would take it and Live showed it to him as "next" before it
    entered, "unshown" when Live never did (a replay after a restart), else the rules' reason."""

    def __init__(self, guard, confirmed, shown):
        self.guard = guard
        # {id: the account he confirmed it for ("k.n"), or None when he did not say (one account)}
        self.confirmed = (
            dict(confirmed)
            if isinstance(confirmed, dict)
            else {k: None for k in (confirmed or ())}
        )
        self.shown = set(shown or ())

    def risk(self, v):
        return self.guard.risk(v) if self.guard is not None else v["risk"]

    def pin(self, f):
        """The account he confirmed trade f for, or None."""
        return self.confirmed.get(f.get("id"))

    def why(self, f, t, v, kind, last=True):
        w = self.guard.judge(f, t, v, kind) if self.guard is not None else None
        if kind != "entered":
            return w
        if f.get("id") in self.confirmed:
            # he took it: on the account he named, else on the first account the rules allow, else the last one offered
            if w is None or last or self.pin(f):
                if self.guard is not None:
                    self.guard.taken.append(
                        (f, v["risk"], v.get("accountId", "1.1"), t)
                    )
                return None
            return w
        if w:
            return w
        return "proposed" if f.get("id") in self.shown else "unshown"


def play_confirmed(
    items,
    account=None,
    rules=None,
    confirmed=(),
    shown=(),
    now=None,
    start=None,
    slots=1,
):
    """The book of his confirmed trades with the bodyguard's proposals marked. A mark is True (his trade, played), "next"
    (a forming proposal), "proposed" (entered, proposed and shown, not confirmed: never counted) or "left" with `why`.
    A proposal names the account it is proposed to. `confirmed`: the ids he confirmed, or {id: account} with the account
    he confirmed each for."""
    cfg = trader_book.settings(account)
    g = Guard(rules, cfg["riskPct"]) if rules is not None else None
    return trader_book.book(
        items,
        account,
        now=now,
        start=start,
        choose=Confirmed(g, confirmed, shown),
        slots=slots,
    )
