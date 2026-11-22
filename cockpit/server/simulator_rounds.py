"""The dealer of the Simulator's days (docs/simulator-level1-plan.md step 1, docs/simulator.md "The days").

A locked game deals a round: a readable date of one of its learning markets (readable_days.py), before its sealed months, a
weekday unless it deals weekends, never a date it has seen (on any market: the same date tells the same story everywhere),
never from its watched live date on. The draw is seeded by the game and the request's key, so a retry deals the same day.
What the game hides (the market, the date) never leaves the server while the round is blind."""

import calendar
import hashlib
import math
import os
import re
import time

import data_home
import readable_days

H = 3600000
M = 60000


def day_bounds(date):
    """A dealt day's first moment (07:00 Berlin) and last (23:59 Berlin). 07:00 takes the offset in force at that hour: the
    clocks change at 01:00 UTC, so on the change days the night is 23 or 25 hours long (a fresh review, 2026-11-21)."""
    y, m, d = (int(x) for x in date.split("-"))
    seven = calendar.timegm((y, m, d, 7, 0, 0)) * 1000
    start = seven - readable_days.reviews_clock.berlin_offset_hours(seven) * H
    return start, readable_days.midnight(readable_days.next_date(date)) - M


# the checkpoints on the New York clock the sessions are anchored to, in the day's order (web/killzones.js, the twin)
CHECKPOINTS = (
    ("london", (2, 0)),
    ("after_london", (5, 0)),
    ("ny_am", (9, 30)),
    ("ny_midday", (11, 0)),
    ("ny_pm", (13, 30)),
)


def checkpoints(date, keys):
    """[(key, ms)] of the game's checkpoints on a Berlin date, in the day's order. As the page's killzones.js: the New York
    offset at noon UTC of the date, and on a day New York changes its clock, the offset at the edge itself decides."""
    clock = readable_days.reviews_clock
    y, m, d = (int(x) for x in date.split("-"))
    off = clock.ny_offset_hours(calendar.timegm((y, m, d, 12, 0, 0)) * 1000)
    out = []
    for key, (h, mi) in CHECKPOINTS:
        if key not in keys:
            continue
        guess = calendar.timegm((y, m, d, h + off, mi, 0)) * 1000
        at = clock.ny_offset_hours(guess)
        out.append(
            (
                key,
                guess
                if at == off
                else calendar.timegm((y, m, d, h + at, mi, 0)) * 1000,
            )
        )
    return out


# level 1's units: one tool each, as the entry read (engine/entry-state.js) states it (docs/simulator-level1-plan.md step 4)
UNITS = ("structure", "choch_bos", "ema", "fvg", "liquidity", "volume")
EXAM_READS = 20  # the marks of a unit's last EXAM_DAYS days must be at least this many


EXAM_DAYS = 5  # from at least five dealt days: the tools are learned on unseen days, never on one or two


def exam_window(marks):
    """Every mark ([verdict, round, tf]) of the unit's last EXAM_DAYS dealt days: what the exam judges. A day counts as a
    whole, however many marks he made on it (the full browser run, 2026-11-21: the last 20 marks of a unit read on every
    timeframe came from one or two days and could never pass)."""
    days = []
    for m in reversed(marks):  # the last EXAM_DAYS days, by their newest mark
        if m[1] not in days:
            days.append(m[1])
            if len(days) == EXAM_DAYS:
                break
    keep = set(days)
    # read once a request for /units: the fold keeps its own tally, constant time a mark (a review, 2026-11-21: C1)
    return [m for m in marks if m[1] in keep]


def tally(days, mark):
    """A unit's marks counted by day, the newest last: [[round, marks, right], ...], the last 10 days kept. Returns the list.
    The exam reads its last EXAM_DAYS lines: the same answer as exam_window, without walking the marks (a review, C1)."""
    hit = next((x for x in reversed(days) if x[0] == mark[1]), None)
    if hit is None:
        hit = [mark[1], 0, 0]
        days.append(hit)
        del days[:-10]
    elif (
        hit is not days[-1]
    ):  # a mark on an older day (two rounds played at once through the API): it moves to the end
        days.remove(hit)
        days.append(hit)
    hit[1] += 1
    hit[2] += 1 if mark[0] == "right" else 0
    return days


def day_tally_holds(days, facts_pct):
    """The exam on a tally: the last EXAM_DAYS days, EXAM_READS marks at least, facts_pct percent right."""
    last = days[-EXAM_DAYS:]
    n, right = sum(x[1] for x in last), sum(x[2] for x in last)
    return len(last) >= EXAM_DAYS and n >= EXAM_READS and right * 100 >= facts_pct * n


def unit_passes(marks, facts_pct):
    """True when the marks of the unit's last EXAM_DAYS days are at least EXAM_READS, from EXAM_DAYS days, and hold at least
    facts_pct percent right."""
    w = exam_window(marks)
    return (
        len(w) >= EXAM_READS
        and len({m[1] for m in w}) >= EXAM_DAYS
        and sum(1 for m in w if m[0] == "right") * 100 >= facts_pct * len(w)
    )


VIEW_TFS = (
    "1m",
    "5m",
    "15m",
    "1h",
)  # what he sees on these is seen (docs/simulator.md, Seen)
VIEW_MAX_MS = 60 * 86400000  # no screen holds more than this of 1H candles

SIDES = ("up", "down", "neither")  # the side he leans to at a stop (level 2)


def stops(g, r):
    """The moments a level 2 day waits for his read: 07:00, then the game's checkpoints (docs/simulator-level2-plan.md)."""
    start = day_bounds(r["date"])[0]
    keys = g["config"]["windows"]["checkpoints"]
    return [start] + [
        at for _, at in checkpoints(r["date"], keys) if start < at <= r["end"]
    ]


def lean_problems(steps, first, side, sure, words):
    """What is wrong with a read, as [{"pointer", "detail"}]: one check for the API and the fold, so the log never holds a read
    the API refuses (a fresh review, 2026-11-21, B1). `first`: the read is the day's plan at 07:00, its words are needed."""
    bad = []
    if side not in SIDES:
        bad.append({"pointer": "/side", "detail": "up, down or neither"})
    if not isinstance(sure, int) or isinstance(sure, bool) or not 1 <= sure <= steps:
        bad.append({"pointer": "/sure", "detail": f"how sure, 1 to {steps}"})
    if not isinstance(words, str) or len(words) > 1000:
        bad.append(
            {"pointer": "/words", "detail": "his words, at most 1000 characters"}
        )
    elif first and not words.strip():
        bad.append(
            {
                "pointer": "/words",
                "detail": "the day's plan: the story and why you lean that way",
            }
        )
    return bad


REPEAT_FROM_DAYS = (
    20  # no day comes back before the game has dealt this many blind days
)
REPEAT_AFTER_DAYS = 30  # a day comes back at the earliest this many days after its first play: it is not remembered
REPEAT_GAP_ROUNDS = 10  # and only after this many rounds were dealt since


def played_on(r):
    """The Berlin date he last played a day on: his last read's, else the deal's (a review of step 3, N3: a day dealt long
    ago and played last week is fresh in his mind)."""
    times = [str(x.get("given") or "") for x in r.get("leans") or []] + [str(r["at"])]
    return max(t for t in times if t)[:10]


def repeats_possible(g):
    """Whether this game can ever deal a repeat: a share above 0, the market, the date and the prices hidden (a game that
    shows any of them would announce the day). Without repeats, his own agreement is never measured."""
    blind = g["config"]["blindness"]
    return bool(
        blind.get("repeat_pct", 0) > 0
        and blind.get("coin_hidden")
        and blind.get("date_hidden")
        and blind.get("prices_as_percent")
    )


def repeat_pick(g, key, today):
    """The day this deal brings back unannounced, or None (docs/simulator-level2-plan.md step 3). A level 2 game deals a
    repeat as its blindness.repeat_pct share of deals, drawn from the game and the request's key (a retry gets the same
    answer). The day is one he played blind on level 2 and ended, with his reads, dealt at least REPEAT_AFTER_DAYS before
    today and REPEAT_GAP_ROUNDS rounds ago, never brought back before. Occasion noise is measured on days not remembered
    (Kahneman, Sibony and Sunstein, "Noise", 2021)."""
    import datetime

    blind = g["config"]["blindness"]
    if g.get("level", 1) < 2 or not (
        blind.get("coin_hidden")
        and blind.get("date_hidden")
        and blind.get("prices_as_percent")
    ):
        return None  # a game that shows the date, the market or the prices would announce the day (a review, B1)
    rounds = g.get("rounds") or {}
    order = sorted(rounds, key=lambda x: int(x[1:]))
    if sum(1 for x in order if rounds[x]["kind"] == "blind") < REPEAT_FROM_DAYS:
        return None
    seed = int(
        hashlib.sha256(f"{g['id']}|{key}|repeat".encode("utf-8")).hexdigest(), 16
    )
    if seed % 10000 >= g["config"]["blindness"].get("repeat_pct", 0) * 100:
        return None
    done = {r.get("of") for r in rounds.values() if r["kind"] == "repeat"}
    now = datetime.date.fromisoformat(today)
    ok = []
    for i, rid in enumerate(order):
        r = rounds[rid]
        if (
            r["kind"] != "blind"
            or r.get("level", 1)
            != g.get(
                "level", 1
            )  # a day of the level he is on: like with like (level 3, B3)
            or r["moment"] < r["end"]
            or not r.get("leans")
            or rid in done
            or len(order) - 1 - i < REPEAT_GAP_ROUNDS
            or (now - datetime.date.fromisoformat(played_on(r))).days
            < REPEAT_AFTER_DAYS
        ):
            continue
        ok.append(rid)
    return ok[(seed // 10000) % len(ok)] if ok else None


# level 2's exit (docs/simulator-level2-plan.md step 4), written before any read existed
L2_LAST = 100  # the mirror is judged on his last this many blind checkpoints
L2_DAYS = 20  # from at least this many blind days
L2_REPEAT_DAYS = 8  # his own agreement from at least this many repeated days
L2_REPEAT_READS = 40  # and this many repeated checkpoints
L2_WITHIN = 5  # the mirror at most this many points below his own agreement
L2_ABOVE = 5  # and at least this many points above his most common side
L2_PARTS = ("reads", "days", "repeat_reads", "repeat_days", "close", "above")


HELD_MIN_PCT = 0.1  # a move smaller than this share of the day's open is neither side


def held_side(p0, p1, base):
    """Where the market went from one stop to the next: up, down or neither (under HELD_MIN_PCT of the day's open). It scores
    his "how sure" against what happened, and is never a grade of his read. None without a price."""
    if p0 is None or p1 is None or not base:
        return None
    move = (p1 - p0) / base * 100
    return "neither" if abs(move) < HELD_MIN_PCT else "up" if move > 0 else "down"


def kappa(pairs):
    """Cohen's kappa of [[a, b], ...]: the agreement beyond what the two sides' own shares give by chance. None when chance
    alone agrees always (one side only) or there is nothing to count. A band is a rule of thumb only: the exit compares
    against his own agreement and a baseline, never a band."""
    n = len(pairs)
    if not n:
        return None
    po = sum(1 for a, b in pairs if a == b) / n
    sides = {x for p in pairs for x in p[:2]}
    pe = sum(
        (sum(1 for p in pairs if p[0] == s) / n)
        * (sum(1 for p in pairs if p[1] == s) / n)
        for s in sides
    )
    return None if pe >= 1 else round((po - pe) / (1 - pe), 3)


def reading_measures(agree, selfp):
    """Level 2's measures. agree: [[the mirror's side, his side, round], ...] at his blind checkpoints with facts, in order.
    selfp: [[his side on the first play, his side on the repeat, repeat round], ...]. The mirror is judged on his last
    L2_LAST, against the side he chose most over the same checkpoints and against his own agreement on repeats. Exact
    fractions: 5 points is 5 points, never a rounding."""
    from fractions import Fraction as F

    last = agree[-L2_LAST:]
    right = sum(1 for m, h, _ in last if m == h)
    tops = {}
    for _, h, _ in last:
        tops[h] = tops.get(h, 0) + 1
    mirror = F(right, len(last)) * 100 if last else F(0)
    base = F(max(tops.values()), len(last)) * 100 if last else F(0)
    same = sum(1 for a, b, _ in selfp if a == b)
    himself = F(same, len(selfp)) * 100 if selfp else F(0)
    out = {
        "reads": len(agree),
        "days": len({x[2] for x in agree}),
        "repeat_reads": len(selfp),
        "repeat_days": len({x[2] for x in selfp}),
        "mirror": round(float(mirror), 1),
        "base": round(float(base), 1),
        "self": round(float(himself), 1),
        "kappa_mirror": kappa([x[:2] for x in last]),
        "kappa_self": kappa([x[:2] for x in selfp]),
        "needed": {
            "reads": L2_LAST,
            "days": L2_DAYS,
            "repeat_reads": L2_REPEAT_READS,
            "repeat_days": L2_REPEAT_DAYS,
            "within": L2_WITHIN,
            "above": L2_ABOVE,
        },
    }
    holds = {
        "reads": len(agree) >= L2_LAST,
        "days": out["days"] >= L2_DAYS,
        "repeat_reads": len(selfp) >= L2_REPEAT_READS,
        "repeat_days": out["repeat_days"] >= L2_REPEAT_DAYS,
        "close": bool(last) and bool(selfp) and mirror >= himself - L2_WITHIN,
        "above": bool(last) and mirror >= base + L2_ABOVE,
    }
    out["missing"] = [p for p in L2_PARTS if not holds[p]]
    out["opens"] = not out["missing"]
    return out


POSITION_SIDES = ("long", "short")  # level 3


def _num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


# the questions after a decision (level 4 step 2): the design's list, from Klein's Critical Decision Method, in plain words.
# Never written by Claude, never a reason suggested: each asks him about his own moment of decision
QUESTIONS = {
    "position": (
        "What did you notice first?",
        "Which timeframe gave you the context, and which one the entry?",
        "What confirmed it?",
        "Why this entry, and not a better price later?",
        "Why the stop there: what would it mean if price reached it?",
        "Why that target: what draws price there?",
        "What would have made you skip this?",
    ),
    "skip": (
        "What would have made it a trade?",
        "Which timeframe told you to wait?",
        "What would you watch for at the next checkpoint?",
    ),
}
ALWAYS = "What would have made you skip this?"  # every position asks it: the option he did not take


def questions(gid, rid, at, kind):
    """The questions for a decision: a position gets two drawn and ALWAYS, a skip two of its three. Drawn by the game, the
    day and the moment, so they are the same on every answer and every reload, and never need Claude."""
    import hashlib

    seed = int(
        hashlib.sha256(
            f"{gid}|{rid}|{at}|{kind}|questions".encode("utf-8")
        ).hexdigest(),
        16,
    )
    pool = [q for q in QUESTIONS[kind] if q != ALWAYS]
    picks = []
    for _ in range(2):
        seed, i = divmod(seed, len(pool))
        picks.append(pool.pop(i))
    return picks + [ALWAYS] if kind == "position" else picks


def answers_of(answers, n):
    """His answers to n questions: (the answers as kept, problems). One answer a question, each 1 to 2000 characters."""
    if not isinstance(answers, list) or len(answers) != n:
        return None, [
            {
                "pointer": "/answers",
                "detail": f"one answer for each of the {n} questions",
            }
        ]
    bad = [
        {"pointer": f"/answers/{i}", "detail": "an answer of 1 to 2000 characters"}
        for i, a in enumerate(answers)
        if not isinstance(a, str) or not 1 <= len(a.strip()) <= 2000
    ]
    return (None, bad) if bad else ([a.strip() for a in answers], [])


def decision_at(r, at):
    """The decision of a day at a moment: ("position", it) or ("skip", it), or (None, None)."""
    for p in r.get("positions") or []:
        if p["at"] == at:
            return "position", p
    for x in r.get("skips") or []:
        if x["at"] == at:
            return "skip", x
    return None, None


DRAWING_TOOLS = ("horzray", "path", "rect", "fib", "long", "short", "measure")


def drawings_of(drawings):
    """His drawings on a day as kept: (the list, problems). At most 500, each a known tool with 1 to 50 points of a time and
    a price, an id and a style of at most 4000 characters as JSON. Facts only: never what he drew."""
    import json

    if not isinstance(drawings, list) or len(drawings) > 500:
        return None, [
            {"pointer": "/drawings", "detail": "a list of at most 500 drawings"}
        ]
    kept = []
    for i, d in enumerate(drawings):
        pts = d.get("points") if isinstance(d, dict) else None
        ok = (
            isinstance(d, dict)
            and isinstance(d.get("id"), str)
            and 1 <= len(d["id"]) <= 64
            and d.get("tool") in DRAWING_TOOLS
            and isinstance(pts, list)
            and 1 <= len(pts) <= 50
            and all(
                isinstance(p, dict)
                and isinstance(p.get("t"), (int, float))
                and not isinstance(p.get("t"), bool)
                and isinstance(p.get("p"), (int, float))
                and not isinstance(p.get("p"), bool)
                for p in pts
            )
            and isinstance(d.get("style", {}), dict)
            and len(json.dumps(d.get("style", {}))) <= 4000
        )
        if not ok:
            return None, [
                {
                    "pointer": f"/drawings/{i}",
                    "detail": "a drawing of a known tool with its points",
                }
            ]
        kept.append(
            {
                "id": d["id"],
                "tool": d["tool"],
                "points": [{"t": p["t"], "p": p["p"]} for p in pts],
                "style": d.get("style", {}),
                **(
                    {"template": d["template"]}
                    if isinstance(d.get("template"), str)
                    else {}
                ),
                **({"locked": True} if d.get("locked") is True else {}),
            }
        )
    return kept, []


def talk_open(r, kind, dec):
    """The lesson talk of a decision opens once its result is shown to him: a position answered and closed, a skip answered
    on a day that has reached 23:59."""
    if r.get(
        "teach"
    ):  # a teach day: the talk opens with the decision, Claude seeing up to the moment only
        return True
    if r.get("level", 1) < 4 or dec.get("answers") is None:
        return False
    return bool(dec.get("closed")) if kind == "position" else r["moment"] >= r["end"]


def unanswered(g, r):
    """The moments of a level 4 day's decisions still waiting for his answers."""
    if r.get("level", 1) < 4 or r.get("teach"):
        return []
    return [
        x["at"]
        for x in (r.get("positions") or []) + (r.get("skips") or [])
        if x.get("answers") is None
    ]


def why_of(why):
    """His why with a decision (level 4 step 1): {"tools": level 1's units he used, at least one, "words": his own, 1 to
    2000 characters, "sure": 1 to 3}. Returns (the why as kept, problems). Facts only: never a judgement of his reason."""
    if not isinstance(why, dict):
        return None, [
            {
                "pointer": "/why",
                "detail": "your why: the tools you used, your words, how sure you are",
            }
        ]
    tools, words, sure = why.get("tools"), why.get("words"), why.get("sure")
    bad = []
    if not isinstance(tools, list) or not tools or any(t not in UNITS for t in tools):
        bad.append(
            {
                "pointer": "/why/tools",
                "detail": "the tools you used, at least one: " + ", ".join(UNITS),
            }
        )
    if not isinstance(words, str) or not 1 <= len(words.strip()) <= 2000:
        bad.append(
            {
                "pointer": "/why/words",
                "detail": "your why in your words, 1 to 2000 characters",
            }
        )
    if (
        isinstance(sure, bool) or not isinstance(sure, int) or sure not in (1, 2, 3)
    ):  # 2.0 is not a step (a review, N5)
        bad.append({"pointer": "/why/sure", "detail": "how sure you are, 1 to 3"})
    if bad:
        return None, bad
    return {"tools": sorted(set(tools)), "words": words.strip(), "sure": sure}, []


def position_problems(side, entry, stop, target, tick=None):
    """What is wrong with a position, as [{"pointer", "detail"}], in the market's prices: one check for the API and the fold
    (docs/simulator-level3-plan.md step 1). With no entry, only the side and the two values. With the entry and the market's
    tick (read from its minutes), the whole check. Facts only, never a limit of his own: prices above zero, the stop on the
    losing side and the target on the winning side, each at least a tick from the entry (a fresh review, B1: a stop given at
    the entry came back off by a hair for one base in ten)."""
    bad = []
    if side not in POSITION_SIDES:
        bad.append({"pointer": "/side", "detail": "long or short"})
    if not _num(stop) or stop <= 0:
        bad.append({"pointer": "/stop", "detail": "the stop, a price above zero"})
    if not _num(target) or target <= 0:
        bad.append({"pointer": "/target", "detail": "the target, a price above zero"})
    if bad or entry is None:
        return bad
    if not _num(entry) or entry <= 0 or not _num(tick) or tick <= 0:
        return [
            {"pointer": "/entry", "detail": "no price to enter at"}
        ]  # never from the API: a hand edit (B2)
    least = tick * 0.98  # a tick, less the float noise position_result allows (EPS)
    down, up = (stop, target) if side == "long" else (target, stop)
    if not entry - down >= least:
        bad.append(
            {
                "pointer": "/stop" if side == "long" else "/target",
                "detail": f"a {side}'s {'stop' if side == 'long' else 'target'} is at least a tick under the entry",
            }
        )
    if not up - entry >= least:
        bad.append(
            {
                "pointer": "/target" if side == "long" else "/stop",
                "detail": f"a {side}'s {'target' if side == 'long' else 'stop'} is at least a tick above the entry",
            }
        )
    return bad


def open_position(g):
    """(round id, position) of the game's position still open, or None: one at a time, over every day."""
    for rid, r in (g.get("rounds") or {}).items():
        for p in r.get("positions") or []:
            if not p.get("closed"):
                return rid, p
    return None


def shown_price(g, p, v):
    """A price as the page shows it: on the day's scale (its open reads 100) when the game hides prices."""
    return (
        round(v * 100 / p["base"], 8)
        if g["config"]["blindness"]["prices_as_percent"]
        else v
    )


L3_DAYS = 40  # level 3's exit: this many level 3 blind days played to their end (docs/simulator-level3-plan.md step 4)


def deciding_measures(each, days, min_trades):
    """His results in R from the R of each trade, in order: the total, the average a trade (expectancy), the win rate
    beside them, and what the exit still misses. No bar on the results: the exit is that they are counted."""
    n = len(each)
    out = {
        "days": days,
        "trades": n,
        "each": list(each),
        "total_r": round(sum(each), 3),
        "expectancy": round(sum(each) / n, 3) if n else None,
        "win_rate": round(100 * sum(1 for x in each if x > 0) / n, 1) if n else None,
        "needed": {"days": L3_DAYS, "trades": min_trades},
    }
    out["missing"] = [
        k
        for k, ok in (("days", days >= L3_DAYS), ("trades", n >= min_trades))
        if not ok
    ]
    out["opens"] = not out["missing"]
    return out


KINDS = ("blind",)  # practice, repeat and exam come with the levels that use them


def INDEX():
    """Where the readable days' index is kept (built from the history by the history keeper). NEXUS_READABLE_INDEX moves it:
    each test server keeps its own, never the machine's."""
    return os.environ.get("NEXUS_READABLE_INDEX") or data_home.data_home(
        "readable-days.sqlite"
    )


def TODAY():
    """Today's Berlin date: the sealed months count back from it. NEXUS_TODAY sets it for a test server (as the page's ?asof)."""
    fake = os.environ.get("NEXUS_TODAY", "")
    # only a test server (its own data folder) may set it, and only as a date: the trader's server never freezes its sealed months
    if (
        fake
        and os.environ.get("NEXUS_JOURNAL_DIR")
        and re.fullmatch(r"\d{4}-\d{2}-\d{2}", fake)
    ):
        return fake
    return readable_days.date_of(int(time.time() * 1000))


def sealed_from(today, months):
    """The first sealed Berlin date: the same day of the month, `months` before today (the end of a shorter month when it
    has no such day)."""
    y, m, d = (int(x) for x in today.split("-"))
    m -= months
    while m < 1:
        m, y = m + 12, y - 1
    d = min(d, calendar.monthrange(y, m)[1])
    return f"{y:04d}-{m:02d}-{d:02d}"


class NotReady(Exception):
    """The readable days' index is not there yet."""


def draw(g, key, seen=()):
    """The (market, date) a deal with this key gives the game, or None when no day is left. `seen`: the dates seen in every
    game (the trader is one person)."""
    path = INDEX()
    c = g["config"]
    # a teach day is dealt from all his markets: the split into learning and test markets is the levels' exam
    coins = c["markets"]["learning"] + (
        c["markets"]["test"] if g.get("mode") == "teach" else []
    )
    if not readable_days.ready(path, coins):
        raise NotReady(
            path
        )  # the first count still runs: a deal now would draw from a part, or find nothing
    seen = set(seen) | set(g.get("seen") or {})
    live = c["days"].get("watched_live_from")
    before = sealed_from(TODAY(), c["days"]["sealed_months"])
    if live and live < before:
        before = live  # from the date he watched live on, nothing is dealt blind
    by_coin = readable_days.pool(
        path,
        sorted(coins),
        pct=c["days"]["readable_pct"],
        before=before,
        weekends=c["days"]["weekends"],
        seen=seen,
    )
    choices = [(coin, d) for coin in sorted(by_coin) for d in by_coin[coin]]
    if not choices:
        return None
    seed = int(hashlib.sha256(f"{g['id']}|{key}".encode("utf-8")).hexdigest(), 16)
    return choices[seed % len(choices)]


def view(g, rid, r):
    """A round as the page may see it: never the market or the date while the game hides them."""
    blind = g["config"]["blindness"]
    out = {
        "id": rid,
        "kind": "blind"
        if r["kind"] == "repeat"
        else r["kind"],  # a repeat is never told apart (level 2 step 3)
        "status": r.get("status", "open"),
        "dealt_at": r["at"],
        "moment": r[
            "moment"
        ],  # true times: the page never shows their date (the plan, step 2)
        "end": r["end"],
        # the units marked at this moment, by timeframe: a reload shows them done (the reading's words stay on the server)
        "level": r.get(
            "level", 1
        ),  # the level it was dealt on: a level 1 day keeps level 1's screen
        "stops": stops(g, r) if r.get("level", 1) >= 2 else [],
        "leans": [dict(x) for x in r.get("leans") or []],  # his own reads, as given
        # his positions and his skips (level 3), on the chart's scale: the day's open price never leaves the server
        "positions": [
            {
                "at": p["at"],
                "side": p["side"],
                "entry": shown_price(g, p, p["entry"]),
                "stop": shown_price(g, p, p["stop"]),
                "target": shown_price(g, p, p["target"]),
                "target_r": round(
                    abs(p["target"] - p["entry"]) / abs(p["entry"] - p["stop"]), 2
                ),
                "why": p.get("why"),  # his why, frozen with it (level 4 step 1)
                # the questions after it and his answers (level 4 step 2): none on a level 3 day
                "questions": questions(g["id"], rid, p["at"], "position")
                if r.get("level", 1) >= 4 and not r.get("teach")
                else [],
                "answers": p.get("answers"),
                "lesson": p.get(
                    "lesson"
                ),  # the talk after the result, apart from the record (level 4 step 3)
                # its result once the day has passed its exit, never before (level 3 step 2)
                "result": {k: v for k, v in p["closed"].items() if k != "ran_to"}
                if p.get("closed")
                and (r.get("level", 1) < 4 or p.get("answers") is not None)
                else None,  # how far it was played stays on the server, and on level 4 the result waits for his answers
            }
            for p in r.get("positions") or []
        ],
        "teach": bool(r.get("teach")),  # a teach game's day (the teach plan)
        "drawings": r.get("drawings") or [],  # his drawings on the day, as he left them
        "talk": r.get("talk"),  # the day's own talk with Claude
        "skips": [
            {
                **dict(x),
                "questions": questions(g["id"], rid, x["at"], "skip")
                if r.get("level", 1) >= 4 and not r.get("teach")
                else [],
                "answers": x.get("answers"),
            }
            for x in r.get("skips") or []
        ],
        # the mirror's prediction at a stop, only once his read there is in: shown first, it would lead him (level 2 step 2)
        "predictions": [
            {k: x.get(k) for k in ("at", "side", "p", "basis", "near", "reads")}
            for x in r.get("predictions") or []
            if any(y["at"] == x["at"] for y in r.get("leans") or [])
        ],
        "marked": sorted(
            {
                f"{x['unit']}@{x['tf']}"
                for x in r.get("reads") or []
                if x["at"] == r["moment"]
            }
        ),
    }
    if not blind["coin_hidden"]:
        out["coin"] = r["coin"]
    if not blind["date_hidden"]:
        out["date"] = r["date"]
    return out
