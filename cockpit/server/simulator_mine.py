"""Mine or not mine (docs/simulator-design.md, The measures, 2. the old plan (git 118643b9^), phase 9).

His own days can only show what the system misses. A random sample of the backtest's trades shows what it takes that he
never would: each trade without its result, its chart cut at the order moment, marked "mine" or "not mine", a "not mine"
with what he saw that it did not. A mark is final. The result of a marked trade is never shown, only the totals of mine
against not mine, and only once every trade of the sample is marked: totals shown after each mark would give each
trade's result away by their change. The sample is drawn from the run with its own seed, so it is the same each time.

The events are folded by `fold`, the page's part is `view`, the route is `route` (/setups/<id>/mine)."""

import json
import os
import random
import threading

import simulator_courses as C
import simulator_how as H
import simulator_scout as B

EVENTS = ("mine.marked",)
SIZE = 20  # trades in a sample
WORDS_MAX = 1000


def fold(c, e):
    B._blank(c)
    c.setdefault("mine", {})
    t, d = e["type"], e["data"]
    if t != "mine.marked" or c["status"] != "locked":
        return c
    run, item, mark = d.get("run"), d.get("item"), d.get("mark")
    if (
        not isinstance(run, str)
        or not isinstance(item, int)
        or mark not in ("mine", "not-mine")
    ):
        return c
    marks = c["mine"].setdefault(run, {})
    if str(item) not in marks:  # a mark is final
        marks[str(item)] = {"mark": mark, "why": d.get("why") or "", "at": e["berlin"]}
    return c


def _trades(rid):
    """The run's ended trades, oldest first, each with its market."""
    out_dir = os.path.join(B.home(), rid)
    trades = []
    for f in sorted(B._files(out_dir)):
        with open(os.path.join(out_dir, f), encoding="utf-8") as fh:
            m = json.load(fh)
        trades += [
            {**t, "market": m["coin"]}
            for t in m["trades"]
            if t["exit"] in ("stop", "target")
        ]
    return sorted(trades, key=lambda t: (t["formed"], t["market"]))


def sample(rid):
    """The run's sample: SIZE trades drawn with the run's own seed, in the order he is shown them."""
    trades = _trades(rid)
    rng = random.Random(B.seed_of(rid))
    picks = rng.sample(range(len(trades)), min(SIZE, len(trades)))
    return [(i, trades[i]) for i in picks]


def view(c, v):
    B._blank(c)
    c.setdefault("mine", {})
    for s in v["setups"]:
        asked = c["scout_runs"].get(s["id"]) if s["status"] == "named" else None
        if not asked or not os.path.exists(
            os.path.join(B.home(), asked["run"], "done")
        ):
            continue
        rid = asked["run"]
        marks = marks_of(rid, c)
        items = []
        picks = sample(rid)
        for n, (i, t) in enumerate(picks):
            m = marks.get(str(i))
            items.append(
                {
                    "item": i,
                    "n": n + 1,
                    "market": t["market"],
                    "side": t["side"],
                    "formed": t["formed"],
                    # its chart, cut at the order moment: never played past it
                    # asof at the order: the page's now is that moment, so no candle after it is even loaded
                    "chart": f"/chart/{t['market']}/15m?at={_iso(t['formed'])}&cut=1&asof={t['formed']}",
                    "mark": m["mark"] if m else None,
                    "why": m["why"] if m else None,
                }
            )
        done = bool(picks) and all(x["mark"] for x in items)
        if not done:  # the backtest's newest trades never show a sample trade's result before it is marked
            seen = {(t["market"], t["formed"]) for _, t in picks}
            run = (s.get("backtest") or {}).get("run") or {}
            rep = run.get("report") or {}
            if rep.get("newest"):
                rep["newest"] = [
                    t for t in rep["newest"] if (t["market"], t["formed"]) not in seen
                ]
        totals = None
        if done:  # only now: before, a total's change would give a trade's result away
            totals = {}
            for k in ("mine", "not-mine"):
                rs = [t["R"] for i, t in picks if marks[str(i)]["mark"] == k]
                totals[k] = {"n": len(rs), "R": round(sum(rs), 2)}
        s["mine"] = {
            "run": rid,
            "version": asked["version"],
            "items": items,
            "marked": len([x for x in items if x["mark"]]),
            "totals": totals,
        }
    return v


def _iso(ms):
    import datetime

    return datetime.datetime.fromtimestamp(ms / 1000, datetime.timezone.utc).strftime(
        "%Y-%m-%dT%H:%M:%SZ"
    )


_MARKS_LOCK = threading.Lock()  # one mark of a trade at a time, across his simulations


def marks_of(rid, c=None):
    """His marks of one run's sample, from every simulation: a backtest run is shared by every simulation of the same
    locked setup, so the same 20 trades are marked once for him, never twice (two sets of totals would give a single
    trade's result by subtraction)."""
    out = {}
    for cid in C.LOG.courses():
        other = c if c and c["id"] == cid else C.course(cid)
        for k, v in ((other or {}).get("mine") or {}).get(rid, {}).items():
            out.setdefault(k, v)
    return out


def route(method, cid, rest, headers, read_body):
    """POST /setups/<id>/mine {item, mark: "mine" | "not-mine", why}: one trade of the sample marked, for good."""
    key = C._need_key(headers)
    body = C._body(read_body)
    c = B._blank(C.course(cid))
    c.setdefault("mine", {})
    if c["status"] != "locked":
        raise C._not_playing("marks a trade")
    sid = rest[1]
    asked = c["scout_runs"].get(sid)
    if not asked or not os.path.exists(os.path.join(B.home(), asked["run"], "done")):
        raise C.Problem(
            409,
            "backtest-first",
            "The backtest first",
            "A sample is drawn from a finished backtest.",
        )
    rid, item, mark, why = (
        asked["run"],
        body.get("item"),
        body.get("mark"),
        body.get("why"),
    )
    if (
        not isinstance(item, int)
        or isinstance(item, bool)
        or item not in {i for i, _ in sample(rid)}
    ):
        H._bad("/item", "a trade of the sample")
    if mark not in ("mine", "not-mine"):
        H._bad("/mark", "mine or not-mine")
    if mark == "not-mine" and (
        not isinstance(why, str) or not 1 <= len(why.strip()) <= WORDS_MAX
    ):
        H._bad("/why", f"what you saw that it did not, 1 to {WORDS_MAX} characters")
    data = {
        "setup": sid,
        "run": rid,
        "item": item,
        "mark": mark,
        "why": (why or "").strip() if mark == "not-mine" else "",
    }
    with _MARKS_LOCK, C.LOG.hold(cid):
        same = C.LOG.same_request(cid, key, "mine.marked", data)
        if same is False:
            raise C._key_reused()
        if same:
            return 200, {"Idempotent-Replayed": "true"}, H.view(B._blank(C.course(cid)))
        if str(item) in marks_of(rid, C.course(cid)):
            raise C.Problem(409, "marked", "Marked already", "A mark is final.")
        C._write(cid, key, "mine.marked", data)
        return 200, {}, H.view(B._blank(C.course(cid)))
