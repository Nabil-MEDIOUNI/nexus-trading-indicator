"""The bodyguard (docs/simulator-design.md, The bodyguard, decision 31. the old plan (git 118643b9^), phase 11).

The scout finds and measures every trade of a locked setup. The bodyguard chooses which of them the account takes, and
hands that shorter list to trader_book.book, which plays it against the firm's three limits and nothing else. It never
changes a scout row. Its rules are the trader's own, kept in his simulation: only setups in the state Earned, one trade at
a time (a new trade only once the one before has closed), and of two earned trades at one moment the setup with the
stronger record (its average R on the history before its exam). Every trade it leaves out is logged with its reason and
how that trade did, so the cost of choosing is seen.

  choose(trades, states, records, one_at_a_time=True) -> (taken, left)
  accounts(trades, starts, settings) -> {"started", "passed", "floor", "day_loss", "open", "trades_to_pass", "days_to_pass"}
  against_no_choice(trades, starts, settings), shuffled(trades, starts, settings, n, seed), later_years(...)

A trade row is the scout's: {id, setup, market, formed, filled, at, exit, R}. Times in ms, results in R.
"""

import datetime as _dt
import json
import random

import live_guard
import trader_book

LEFT = {
    "state": "The setup is not earned",
    "open": "A trade was still open",
    "ranked": "Another earned setup ranked higher",
}
ENDED = ("stop", "target")


def _ended(t):
    return (
        t.get("exit") in ENDED
        and isinstance(t.get("R"), (int, float))
        and isinstance(t.get("at"), (int, float))
    )


def choose(trades, states, records, one_at_a_time=True):
    """The trades the account takes, in the order they were filled, and the ones it left out with their reason. A trade
    still running at the end of the history is never taken: its result is not known."""
    rows = sorted(
        (t for t in trades if t.get("filled") is not None),
        key=lambda t: (t["filled"], str(t.get("id"))),
    )
    taken, left, busy_until = [], [], None
    i = 0
    while i < len(rows):
        same = [rows[i]]
        while (
            i + len(same) < len(rows)
            and rows[i + len(same)]["filled"] == rows[i]["filled"]
        ):
            same.append(rows[i + len(same)])
        i += len(same)
        earned = [t for t in same if states.get(t.get("setup")) == "earned"]
        for t in same:
            if t not in earned:
                left.append({**t, "why": "state"})
        if not earned:
            continue
        # a setup with no record yet ranks below every setup with one, a record of 0 or less included
        earned.sort(
            key=lambda t: (
                records.get(t.get("setup")) is None,
                -(records.get(t.get("setup")) or 0),
                str(t.get("id")),
            )
        )
        best, rest = earned[0], earned[1:]
        for t in rest:
            left.append({**t, "why": "ranked"})
        if one_at_a_time and busy_until is not None and best["filled"] < busy_until:
            left.append({**best, "why": "open"})
            continue
        if not _ended(best):
            # still running when the history ends: its result is not known, it is neither taken nor left. The account
            # holds it to the end, so no later trade is taken beside it
            busy_until = float("inf")
            continue
        taken.append(best)
        busy_until = best["at"]
    return taken, left


def left_summary(left):
    """What it left out, a row a reason: how many, and what they did a trade (their average R where they ended)."""
    out = []
    for why, words in LEFT.items():
        xs = [t for t in left if t["why"] == why]
        rs = [t["R"] for t in xs if _ended(t)]
        out.append(
            {
                "why": why,
                "words": words,
                "n": len(xs),
                "avg_r": round(sum(rs) / len(rs), 3) if rs else None,
            }
        )
    return out


def _items(trades):
    """Scout rows as the book reads them: entered at their fill, ended at their exit with their R."""
    return [
        {
            "id": str(t.get("id")),
            "coin": t.get("market"),
            "setup": t.get("setup"),
            "entry": True,
            "orderAt": t["filled"],
            "result": {"R": t["R"], "at": t["at"]},
        }
        for t in trades
        if _ended(t)
    ]


def accounts(trades, starts, settings=None, guard=None):
    """An account started on each of the start moments, played forward on the trades it would really have met by
    trader_book.book (the daily limit included), with his own rules above it when `guard` holds them (live_guard.py). Each start counts once: passed, ended at the floor, ended on a day's
    loss, or still open at the end of the history."""
    import bisect

    items = sorted(_items(trades), key=lambda f: f["orderAt"])
    times = [f["orderAt"] for f in items]
    got = {
        "started": 0,
        "passed": 0,
        "floor": 0,
        "day_loss": 0,
        "open": 0,
        "trades_to_pass": [],
        "days_to_pass": [],
    }
    for s in starts:
        got["started"] += 1
        a = bisect.bisect_left(times, s)
        if a >= len(items):
            got["open"] += 1
            continue
        # only the first account is read: the book is given a window of the trades after the start, twice as long each
        # time until that account has ended or the history has. The same answer as the whole list, at a fraction
        span, first = 60 * trader_book.DAY, None
        while True:
            z = bisect.bisect_left(times, s + span)
            mine = items[a:z]
            end_of_window = (
                max(f["result"]["at"] for f in mine) + 1
            )  # every exit of the window played
            first = live_guard.play(mine, settings, guard, now=end_of_window, start=s)[
                "accounts"
            ][0]
            if (first.get("endedBy") and first["end"] < s + span) or z >= len(
                items
            ):  # no later trade can come before its end
                break
            span *= 2
        by = first.get("endedBy")
        if by == "target":
            got["passed"] += 1
            got["trades_to_pass"].append(len(first.get("trades") or []))
            got["days_to_pass"].append(round((first["end"] - s) / trader_book.DAY, 1))
        elif by == "floor":
            got["floor"] += 1
        elif by == "dayLoss":
            got["day_loss"] += 1
        else:
            got["open"] += 1
    return got


def rate(a):
    """The share passed of the accounts that ended, in percent (an account still open has no result yet)."""
    ended = a["passed"] + a["floor"] + a["day_loss"]
    return round(100 * a["passed"] / ended, 1) if ended else None


def against_no_choice(trades, starts, settings=None):
    """The same accounts taking whichever scout trade comes next when free: every setup counts as earned, one at a time."""
    every = {t.get("setup"): "earned" for t in trades}
    taken, _ = choose(trades, every, {}, True)
    return accounts(taken, starts, settings)


def shuffled(taken, starts, settings=None, n=200, seed=1):
    """The same trades with their results in shuffled orders: the range of the share passed, from the 5th to the 95th
    in a hundred. A seeded shuffle, the same answer twice."""
    rnd, shares = random.Random(seed), []
    rs = [t["R"] for t in taken]
    for _ in range(n):
        rnd.shuffle(rs)
        moved = [{**t, "R": r} for t, r in zip(taken, rs)]
        x = rate(accounts(moved, starts, settings))
        if x is not None:
            shares.append(x)
    if not shares:
        return None
    shares.sort()
    return [
        shares[int(0.05 * (len(shares) - 1))],
        shares[int(0.95 * (len(shares) - 1))],
    ]


def later_years(trades, states, starts, settings=None, split=None):
    """The ranking set on the older years and the accounts played on the later ones: the records are each setup's
    average R before the split, the accounts start after it."""
    old = [t for t in trades if t.get("filled", 0) < split and _ended(t)]
    rec = {}
    for t in old:
        rec.setdefault(t.get("setup"), []).append(t["R"])
    records = {k: sum(v) / len(v) for k, v in rec.items()}
    later = [t for t in trades if t.get("filled", 0) >= split]
    taken, _ = choose(later, states, records, True)
    return accounts(taken, [s for s in starts if s >= split], settings)


# ---------------------------------------------------------------- the simulation's part: his states, the account

import os  # noqa: E402
import threading  # noqa: E402

import simulator_courses as C  # noqa: E402
import simulator_how as H  # noqa: E402
import simulator_scout as B  # noqa: E402

EVENTS = ("setup.state",)
STATES = ("learning", "watch", "earned")


def fold(c, e):
    """His word on a setup's state. Earned only once its exam passed, on watch only once its backtest ran: an event that
    does not fit is passed over."""
    c.setdefault("states", {})
    d = e["data"]
    if (
        e["type"] == "setup.state"
        and d.get("state") in STATES
        and isinstance(d.get("setup"), str)
    ):
        c["states"][d["setup"]] = {"state": d["state"], "at": e["berlin"]}
    return c


def _trades_of(c, sid):
    """The scout's ended trades of a setup's latest backtest, and its record (their average R)."""
    asked = (c.get("scout_runs") or {}).get(sid)
    if not asked:
        return [], None
    out = os.path.join(B.home(), asked["run"])
    if not os.path.exists(os.path.join(out, "done")):
        return [], None
    rows = []
    files = sorted(B._files(out))
    # a market with under 12 months before the Exam counts in no gate, the account neither (PLAN.md Chapter 2)
    young = B.young_markets({f[: -len(".json")] for f in files})
    for f in files:
        with open(os.path.join(out, f), encoding="utf-8") as fh:
            m = json.load(fh)
        if m["coin"] in young:
            continue
        for i, t in enumerate(m["trades"]):
            if t.get("thin"):
                continue  # a thin window counts in no gate, the account neither (PLAN.md Chapter 2)
            rows.append(
                {**t, "id": f"{sid}:{m['coin']}:{i}", "setup": sid, "market": m["coin"]}
            )
    rs = [t["R"] for t in rows if _ended(t)]
    return rows, (sum(rs) / len(rs) if rs else None)


_CACHE = {}  # the account's numbers, by what they were played from
_CACHE_LOCK = threading.Lock()


def rules_of(c):
    """The four numbers its account is played with, from the copy of his rules saved with the simulation (PLAN.md
    Chapter 2: a later change of Settings never rewrites a result). Settings keep the floor as a loss of 6 and the target
    as passPct, the book a floor of -6 and targetPct. One made before has no copy: the book's own numbers, as always."""
    r = c.get("rules")
    if not isinstance(r, dict):
        return None
    out = {}
    for mine, book_key, sign in (
        ("riskPct", "riskPct", 1),
        ("passPct", "targetPct", 1),
        ("floorPct", "floorPct", -1),
        ("dayLossPct", "dayLossPct", 1),
    ):
        v = r.get(mine)
        if isinstance(v, (int, float)) and not isinstance(v, bool):
            out[book_key] = sign * abs(float(v)) if sign < 0 else float(v)
    return trader_book.settings(out)


def account(c):
    """The account on history: every earned setup's backtest trades chosen, an account started on every day of their span,
    and its three checks. Kept until the states or the runs change."""
    states = {k: v["state"] for k, v in (c.get("states") or {}).items()}
    earned = sorted(k for k, v in states.items() if v == "earned")
    rules = rules_of(c)
    key = (
        c["id"],
        tuple(sorted((rules or {}).items())),
        json.dumps((c.get("rules") or {}).get("guard"), sort_keys=True),
        tuple(earned),
        tuple(
            sorted(
                ((c.get("scout_runs") or {}).get(k) or {}).get("run", "")
                for k in states
            )
        ),
    )
    with _CACHE_LOCK:
        if key in _CACHE:
            return _CACHE[key]
    trades, records = [], {}
    for sid in states:
        rows, rec = _trades_of(c, sid)
        trades += rows
        if rec is not None:
            records[sid] = rec
    if not earned or not trades:
        got = {"earned": earned, "ready": False}
    else:
        taken, left = choose(trades, states, records)
        span = [t["filled"] for t in trades if t.get("filled") is not None]
        first, last = trader_book.day_start(min(span)), max(span)
        starts = list(range(first, last, trader_book.DAY))
        guard = (c.get("rules") or {}).get("guard")
        mine = accounts(taken, starts, rules, guard)
        free = against_no_choice(
            [t for t in trades if t["setup"] in states], starts, rules
        )
        years = sorted(
            {
                _dt.datetime.fromtimestamp(s / 1000, _dt.timezone.utc).year
                for s in starts
            }
        )
        split = None
        if len(years) >= 2:
            mid = years[len(years) // 2]
            split = int(
                _dt.datetime(mid, 1, 1, tzinfo=_dt.timezone.utc).timestamp() * 1000
            )
        got = {
            "earned": earned,
            "ready": True,
            "accounts": mine,
            "rate": rate(mine),
            "taken": len(taken),
            "free": {"accounts": free, "rate": rate(free)},
            "left": left_summary(left),
            "shuffled": shuffled(
                taken, starts[:: max(1, len(starts) // 120)], rules, n=100
            ),
            "later": (
                {
                    "from_year": years[len(years) // 2],
                    "accounts": (
                        lt := later_years(trades, states, starts, rules, split=split)
                    ),
                    "rate": rate(lt),
                }
                if split
                else None
            ),
        }
    with _CACHE_LOCK:
        _CACHE.clear()  # one at a time: the newest asked
        _CACHE[key] = got
    return got


def view(c, v):
    """Each named setup's state, and what the page may offer: watch once its backtest ran, earned once its exam passed."""
    states = c.get("states") or {}
    for s in v["setups"]:
        if s["status"] != "named":
            continue
        run = (s.get("backtest") or {}).get("run") or {}
        exam = s.get("exam") or {}
        s["state"] = {
            "now": (states.get(s["id"]) or {}).get("state", "learning"),
            "can_watch": run.get("state") == "done",
            "can_earn": bool(exam.get("result") and exam["result"].get("passed")),
        }
    return v


def graduate(cid, headers, read_body):
    """POST /courses/<id>/system: Make it a system, on his word, once a setup earned its place. The release names each
    earned setup with its locked version and conditions: Live trades exactly that (phase 12), and a later change makes a
    new release, never this one."""
    import simulator_check as X

    key = C._need_key(headers)
    read_body()
    with C.LOG.hold(cid):
        if C.LOG.key_used(cid, key):
            return 200, {"Idempotent-Replayed": "true"}, C._public(C.course(cid))
        c = B._blank(C.course(cid))
        if not c:
            raise C._not_found()
        if c["status"] != "locked":
            raise C._not_playing("becomes a system")
        states = {k: v["state"] for k, v in (c.get("states") or {}).items()}
        locks = {y["setup"]: y for y in X.locked(c)}
        release = [
            {
                "setup": sid,
                "version": locks[sid]["version"],
                "conditions": locks[sid]["conditions"],
            }
            for sid, st in sorted(states.items())
            if st == "earned" and sid in locks
        ]
        if not release:
            raise C.Problem(
                409,
                "nothing-earned",
                "No setup has earned its place",
                "A system starts from a setup that earned its place on your word.",
            )
        C._write(cid, key, "course.graduated", {"release": release})
    return 200, {}, C._public(C.course(cid))


def route(method, cid, rest, headers, read_body):
    """POST /setups/<id>/state {state}: his word on a setup's state. GET /account: the account on history."""
    if rest == ["account"] and method == "GET":
        read_body()
        c = C.course(cid)
        return 200, {}, account(B._blank(c))
    key = C._need_key(headers)
    body = C._body(read_body)
    sid, state = rest[1], body.get("state")
    if state not in STATES:
        raise C._invalid([{"pointer": "/state", "detail": "learning, watch or earned"}])
    with C.LOG.hold(cid):
        if C.LOG.key_used(cid, key):
            return 200, {"Idempotent-Replayed": "true"}, H.view(B._blank(C.course(cid)))
        c = B._blank(C.course(cid))
        if c["status"] != "locked":
            raise C._not_playing("sets a state")
        s = next(
            (
                x
                for x in H.view(c)["setups"]
                if x["id"] == sid and x["status"] == "named"
            ),
            None,
        )
        if not s:
            raise C.Problem(
                404, "not-found", "Not found", "There is no setup at this address."
            )
        st = s.get("state") or {}
        if state == "watch" and not st.get("can_watch"):
            raise C.Problem(
                409,
                "backtest-first",
                "The backtest first",
                "A setup goes on watch once its backtest ran.",
            )
        if state == "earned" and not st.get("can_earn"):
            raise C.Problem(
                409,
                "exam-first",
                "The exam first",
                "A setup earns its place once it passed its exam.",
            )
        C._write(cid, key, "setup.state", {"setup": sid, "state": state})
    return 200, {}, H.view(B._blank(C.course(cid)))
