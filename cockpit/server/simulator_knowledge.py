"""What the Simulator knows of the trader's way of reading (docs/simulator-levels-proposal.md, level 1, "How you read").

Each drawing he leaves on a day is read from where it sits among the chart's facts at the moment he first saved it
(simulator_facts.facts_at): the tool it marks, the timeframe he drew it on, his session then and the 4H swing then. The
reading is only proposed: nothing counts until he answers it (yes, or something else in his own words, a concept of his).

The map, per item (the seven Cockpit tools and every concept he named):
  * facets: the situations met, a pair of his session and the 4H swing (up, down, range)
  * coverage: of the facets seen, the share with 2 confirmed observations or more
  * gaps: facets a day he played showed (the facts at his session starts had the tool there) where he marked nothing of it
  * guesses: at each of his session starts, before the day moved past it, whether he marks the item in that session (his
    rate in that facet, Laplace smoothed, yes at 0.5 or more), scored once the session has passed. Read from the events in
    order, so a guess only uses answers written before the day reached the session and drawings saved before its start
  * confidence: the Wilson 95 percent lower bound of the hits, known at coverage 1 and confidence at the bar

The facts take about 0.2 s a read (2026-11-21), so every caller gives a budget of reads and the answers are kept in memory
by market and moment. A facts failure leaves a drawing unread, never an error. Tests replace facts_at on simulator_facts."""

import calendar
import collections
import hashlib
import math
import threading
import time

import simulator_blind as B
import simulator_facts as F
import simulator_rounds as S
from reviews_replies import plain_text

LEVEL = 1
BAR = 0.8  # the confidence an item needs to be known
COVERED = 2  # confirmed observations that cover a facet
NEAR_PCT = 0.0015  # a drawing within 0.15 percent of a fact's level marks it
READS_PER_VIEW = 8  # facts read for one round's proposals
READS_PER_MAP = 12  # facts read for the knowledge map
READS_FOR_GAPS = 5  # facts read for the gaps a deal looks for
READS_PER_DEAL = 8  # facts read for the days a deal weighs
DEAL_SAMPLE = 20  # days a deal weighs at most
FAILED_FOR = 60  # seconds a failed read is not tried again

# the seven Cockpit tools of level 1, in the order the map shows them
TOOLS = {
    "structure": "Market structure",
    "choch_bos": "CHoCH and BOS",
    "ema": "EMA channel",
    "fvg": "Fair value gaps",
    "liquidity": "Liquidity",
    "sessions": "Sessions",
    "volume": "Volume",
}
OTHER = {
    "fib": "Fibonacci",
    "own_level": "A level of his own",
    "own_line": "A line of his own",
}
# which fact a level marks when two are as near: the order of the design
PRIORITY = ("structure", "choch_bos", "fvg", "liquidity", "sessions", "ema")
NOUN = {
    "structure": "market structure level",
    "choch_bos": "CHoCH or BOS level",
    "ema": "EMA channel line",
    "fvg": "fair value gap",
    "liquidity": "liquidity level",
    "sessions": "session high or low",
    "fib": "Fibonacci",
    "own_level": "level of your own",
    "own_line": "line of your own",
}
PART = {
    "structure": "market structure",
    "choch_bos": "a CHoCH or BOS",
    "ema": "the EMA channel",
    "fvg": "a fair value gap",
    "liquidity": "liquidity",
    "sessions": "a session high or low",
    "own_level": "a level of your own",
}
SESSION_IN = {
    "london": "in London",
    "after_london": "after London",
    "ny_am": "in NY AM",
    "ny_midday": "in NY midday",
    "ny_pm": "in NY PM",
}
TF_WORDS = {
    "1m": "1m",
    "5m": "5m",
    "15m": "15m",
    "1h": "1H",
    "4h": "4H",
    "1d": "Daily",
    "1w": "Weekly",
}
HTF = ("up", "down", "range")
HTF_WORDS = {"up": "going up", "down": "going down", "range": "ranging"}
READ_TOOLS = ("horzray", "rect", "fib", "path", "long", "short")
NY_PM_END = (16, 0)  # the New York clock, as web/killzones.js

# ---- the facts, kept by market and moment: they never change once the moment has passed
_LOCK = threading.Lock()
_FACTS = collections.OrderedDict()  # (coin, at) -> facts
_SUMMARY = {}  # (coin, at) -> (the 4H swing, the tools there): small, kept for every session start read
_FAILED = {}  # (coin, at) -> when it failed
_MINUTES = (
    collections.OrderedDict()
)  # (coin, date, at) -> (the day's base, the session levels)
KEPT = 512


def clear():
    """Forget every reading kept (tests)."""
    with _LOCK:
        _FACTS.clear()
        _SUMMARY.clear()
        _FAILED.clear()
        _MINUTES.clear()


def _keep(store, k, v):
    store[k] = v
    store.move_to_end(k)
    while len(store) > KEPT:
        store.popitem(last=False)


def _facts(coin, at, budget):
    """The facts at a moment, kept or read while the budget ([reads left]) allows. None when not read: a failure (tried
    again after FAILED_FOR) or no budget left. {} is a gap in the history."""
    k = (coin, int(at))
    with _LOCK:
        if k in _FACTS:
            _FACTS.move_to_end(k)
            return _FACTS[k]
        failed = _FAILED.get(k)
        if failed is not None and time.monotonic() - failed < FAILED_FOR:
            return None
    if budget[0] <= 0:
        return None
    budget[0] -= 1
    try:
        got = F.facts_at(coin, int(at))
    except F.FactsFailed:
        with _LOCK:
            _FAILED[k] = time.monotonic()
        return None
    if not isinstance(got, dict):
        return None
    with _LOCK:
        _FAILED.pop(k, None)
        _keep(_FACTS, k, got)
    return got


def htf_of(facts):
    """The 4H swing at the moment: up, down or range. None when the facts hold no 4H."""
    f = (facts or {}).get("4h")
    if not isinstance(f, dict):
        return None
    b = (f.get("swing") or {}).get("bias")
    return b if b in ("up", "down") else "range"


def present(facts):
    """The tools the chart shows at the moment, on any timeframe. The sessions are drawn every day."""
    out = set()
    for f in (facts or {}).values():
        if not isinstance(f, dict):
            continue
        sw = f.get("swing") or {}
        if sw.get("last") or sw.get("bias") in ("up", "down"):
            out.add("structure")
        if (f.get("internal") or {}).get("lastBreak"):
            out.add("choch_bos")
        if (f.get("ema") or {}).get("state") in ("up", "down"):
            out.add("ema")
        g = f.get("fvg") or {}
        if g.get("inside") or g.get("above") or g.get("below"):
            out.add("fvg")
        lq = f.get("liquidity") or {}
        if lq.get("above") or lq.get("below") or lq.get("swept"):
            out.add("liquidity")
        if (f.get("volume") or {}).get("lastVsAverage") is not None:
            out.add("volume")
    if out:
        out.add("sessions")
    return out


def _summary(coin, at, budget):
    """(the 4H swing, the tools there) at a moment, or None when it is not read."""
    k = (coin, int(at))
    with _LOCK:
        if k in _SUMMARY:
            return _SUMMARY[k]
    facts = _facts(coin, at, budget)
    if not facts:
        return None
    got = (htf_of(facts), frozenset(present(facts)))
    with _LOCK:
        _SUMMARY[k] = got
    return got


def _num(v):
    return S._num(v) and v > 0


def fact_levels(facts):
    """[(price, item)]: every level the facts name, on every timeframe."""
    out = []

    def add(p, item):
        if _num(p):
            out.append((float(p), item))

    for f in (facts or {}).values():
        if not isinstance(f, dict):
            continue
        for x in (f.get("swing") or {}).get("last") or []:
            if isinstance(x, dict):
                add(x.get("price"), "structure")
        b = (f.get("internal") or {}).get("lastBreak")
        if isinstance(b, dict):
            add(b.get("level"), "choch_bos")
        for z in (f.get("fvg") or {}).values():
            if isinstance(z, dict):
                add(z.get("lo"), "fvg")
                add(z.get("hi"), "fvg")
        lq = f.get("liquidity") or {}
        for side in ("above", "below"):
            if isinstance(lq.get(side), dict):
                add(lq[side].get("price"), "liquidity")
        for x in lq.get("swept") or []:
            if isinstance(x, dict):
                add(x.get("price"), "liquidity")
        em = f.get("ema") or {}
        add(em.get("fast"), "ema")
        add(em.get("slow"), "ema")
    return out


# ---- his sessions on a date
def _ny(date, h, mi):
    """A time of the New York clock on a Berlin date, as S.checkpoints reads it."""
    clock = S.readable_days.reviews_clock
    y, m, d = (int(x) for x in date.split("-"))
    off = clock.ny_offset_hours(calendar.timegm((y, m, d, 12, 0, 0)) * 1000)
    guess = calendar.timegm((y, m, d, h + off, mi, 0)) * 1000
    at = clock.ny_offset_hours(guess)
    return guess if at == off else calendar.timegm((y, m, d, h + at, mi, 0)) * 1000


def windows(c, date):
    """[(key, start, end)] of the course's sessions on a date, in the day's order: each runs to the next checkpoint, NY PM
    to 16:00 New York."""
    order = [k for k, _ in S.CHECKPOINTS]
    starts = dict(S.checkpoints(date, order))
    mine = c["config"]["windows"]["checkpoints"]
    out = []
    for i, k in enumerate(order):
        if k in mine:
            end = starts[order[i + 1]] if i + 1 < len(order) else _ny(date, *NY_PM_END)
            out.append((k, starts[k], end))
    return out


def session_at(c, date, at):
    for k, s, e in windows(c, date):
        if s <= at < e:
            return k
    return None


def _day_prices(c, r, at):
    """(the day's 07:00 price, the high and low of each of his sessions begun by the moment), from the minutes closed by
    it. None when the minutes are not there."""
    k = (r["coin"], r["date"], int(at))
    with _LOCK:
        if k in _MINUTES:
            return _MINUTES[k]
    start = S.day_bounds(r["date"])[0]
    try:
        ones = [m for m in B.minutes(r["coin"], start - B.DAY, at) if m[0] + B.M <= at]
    except Exception:  # noqa: BLE001 - no minutes, no reading: never an error
        return None
    base = B.day_base(ones, start)
    levels = []
    for _, s, e in windows(c, r["date"]):
        inside = [m for m in ones if s <= m[0] < e]
        if inside:
            levels += [max(m[2] for m in inside), min(m[3] for m in inside)]
    got = (base, levels)
    with _LOCK:
        _keep(_MINUTES, k, got)
    return got


# ---- a drawing read
def read_drawing(c, r, d, budget):
    """{"item", "parts", "tf", "session", "htf"} of a drawing, or None when it cannot be read now (no moment, a moment
    after the day's, no facts, no prices)."""
    tool, at = d.get("tool"), d.get("at")
    if tool not in READ_TOOLS or not isinstance(at, int) or isinstance(at, bool):
        return None
    if at > r["moment"]:
        return None  # never a fact the day has not reached
    facts = _facts(r["coin"], at, budget)
    if not facts:
        return None
    day = _day_prices(c, r, at)
    if day is None:
        return None
    base, session_levels = day
    if c["config"]["blindness"]["prices_as_percent"]:
        if not base:
            return None
        k = base / 100.0
    else:
        k = 1.0
    levels = fact_levels(facts) + [(p, "sessions") for p in session_levels]

    def nearest(p):
        best = None
        for lv, item in levels:
            dist = abs(lv - p)
            if dist <= NEAR_PCT * p:
                key = (dist, PRIORITY.index(item))
                if best is None or key < best[0]:
                    best = (key, item)
        return best

    pts = [x["p"] * k for x in d.get("points") or []]
    parts = None
    if tool == "fib":
        item = "fib"
    elif tool == "path":
        item = "own_line"
    elif tool in ("long", "short"):
        item = "position"
        parts = {}
        for name, p in zip(("entry", "stop", "target"), pts):
            got = nearest(p)
            parts[name] = got[1] if got else "own_level"
    else:
        found = [x for x in (nearest(p) for p in pts[:2]) if x]
        item = min(found)[1] if found else "own_level"
    return {
        "item": item,
        "parts": parts,
        "tf": d.get("tf") if d.get("tf") in TF_WORDS else None,
        "session": session_at(c, r["date"], at),
        "htf": htf_of(facts),
    }


def name_of(item, tool=None, names=None):
    if item == "position":
        return "Long position" if tool == "long" else "Short position"
    return TOOLS.get(item) or OTHER.get(item) or (names or {}).get(item) or item


def words_of(read, tool):
    """One plain line: "A 15m fair value gap in London, the 4H going down." """
    noun = tool if read["item"] == "position" else NOUN.get(read["item"], read["item"])
    tf = TF_WORDS.get(read.get("tf") or "")
    head = (tf + " " if tf else "") + noun
    line = ("An " if head[:1].lower() in "aeiou" else "A ") + head
    line += " " + SESSION_IN.get(read.get("session"), "outside your sessions")
    if read.get("htf") in HTF_WORDS:
        line += f", the 4H {HTF_WORDS[read['htf']]}"
    if read.get("parts"):
        line += ": " + ", ".join(
            f"{k} at {PART.get(v, v)}" for k, v in read["parts"].items()
        )
    return plain_text(line + ".")


def proposals(c, r, reads=READS_PER_VIEW):
    """One proposal per drawing read and not answered yet."""
    budget, out = [reads], []
    answered = r.get("answers") or {}
    for d in r.get("drawings") or []:
        if d["id"] in answered:
            continue
        got = read_drawing(c, r, d, budget)
        if not got:
            continue
        out.append(
            {
                "drawing": d["id"],
                "item": got["item"],
                "name": name_of(got["item"], d["tool"]),
                "tf": got["tf"],
                "session": got["session"],
                "htf": got["htf"],
                "words": words_of(got, d["tool"]),
            }
        )
    return out


def concept_key(words):
    """A concept of his own, by his words lowercased and trimmed."""
    return " ".join(words.lower().split())


def answer_data(rid, d, read, answer, words):
    """The data of a drawing.answered event: the reading frozen as he answered it."""
    return {
        "round": rid,
        "drawing": d["id"],
        "tool": d["tool"],
        "answer": answer,
        "words": words,
        "read": read["item"],
        "item": read["item"] if answer == "yes" else concept_key(words),
        "parts": read["parts"],
        "tf": read["tf"],
        "session": read["session"],
        "htf": read["htf"],
        "at": d["at"],
        "said": words_of(read, d["tool"]),
    }


# ---- the map
def observations(c):
    """[{item, round, at, n, session, htf, tf}]: one per item each answer confirms (a position's: its parts' items)."""
    out = []
    for rid, r in (c.get("rounds") or {}).items():
        for a in (r.get("answers") or {}).values():
            if a["answer"] == "yes" and a["item"] == "position":
                items = sorted({v for v in (a.get("parts") or {}).values() if v})
            else:
                items = [a["item"]]
            for it in items:
                out.append(
                    {
                        "item": it,
                        "round": rid,
                        "at": a["at"],
                        "n": a["n"],
                        "session": a.get("session"),
                        "htf": a.get("htf"),
                        "tf": a.get("tf"),
                    }
                )
    return out


def instances(c, budget):
    """Every session of his a played day reached: {round, key, s, e, g (the event that reached it), p (the event that
    passed its end, or None), htf, present (None when the facts are not read)}, in the order reached."""
    out = []
    for rid, r in (c.get("rounds") or {}).items():
        start = S.day_bounds(r["date"])[0]
        moves = r.get("moved") or []
        for key, s, e in windows(c, r["date"]):
            g = (
                int(rid[1:])
                if start >= s
                else next((n for n, to in moves if to >= s), None)
            )
            if g is None:
                continue
            p = next((n for n, to in moves if to >= e), None)
            sm = _summary(r["coin"], s, budget)
            out.append(
                {
                    "round": rid,
                    "key": key,
                    "s": s,
                    "e": e,
                    "g": g,
                    "p": p,
                    "htf": sm[0] if sm else None,
                    "present": sm[1] if sm else None,
                }
            )
    out.sort(key=lambda i: (i["g"], i["s"]))
    return out


def wilson(hits, n, z=1.96):
    """The lower bound of the Wilson 95 percent interval of hits over n, 0 when n is 0."""
    if n <= 0:
        return 0.0
    p = hits / n
    centre = p + z * z / (2 * n)
    margin = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return max(0.0, (centre - margin) / (1 + z * z / n))


def _share(mine, inst, i):
    """The guess at one session of his (i): the share of the sessions like it (the same session, the same 4H swing) that
    had passed when the day reached it in which he marked the item, Laplace smoothed. None when he had not used the item
    yet. Only what was known when the day reached the session: answers written before, drawings saved before its start."""
    before = [
        o
        for o in mine
        if o["n"] < i["g"] and (o["round"] != i["round"] or o["at"] < i["s"])
    ]
    if not before:
        return None  # an item he had not used yet is not guessed
    prior = [
        j
        for j in inst
        if j["p"] is not None
        and j["p"] < i["g"]
        and j["key"] == i["key"]
        and j["htf"] == i["htf"]
    ]
    marks = sum(
        1
        for j in prior
        if any(o["round"] == j["round"] and j["s"] <= o["at"] < j["e"] for o in before)
    )
    return (marks + 1) / (len(prior) + 2)


def _guesses(mine, inst):
    """(n, hits) of the guesses on one item."""
    n = hits = 0
    for i in inst:
        if i["htf"] is None or i["p"] is None:
            continue
        share = _share(mine, inst, i)
        if share is None:
            continue
        guess = share >= 0.5
        actual = any(
            o["round"] == i["round"] and i["s"] <= o["at"] < i["e"] for o in mine
        )
        n += 1
        hits += guess == actual
    return n, hits


def _gap_line(name, key, htf):
    return plain_text(
        f"{name}: never shown {SESSION_IN.get(key, key)} with the 4H {HTF_WORDS[htf]}."
    )


def names_and_order(c, obs):
    """({concept: the name he gave it}, the map's items in order: the seven tools, then each item as he first used it)."""
    names, order = {}, list(TOOLS)
    for rid, r in sorted((c.get("rounds") or {}).items(), key=lambda x: int(x[0][1:])):
        for a in sorted((r.get("answers") or {}).values(), key=lambda a: a["n"]):
            if a["answer"] == "other":
                names.setdefault(a["item"], " ".join((a.get("words") or "").split()))
    for o in sorted(obs, key=lambda o: o["n"]):
        if o["item"] not in order:
            order.append(o["item"])
    return names, order


def his_words(c):
    """{item: [{words, written_at, review}]}: his corrections of the reviews, newest first."""
    out = collections.defaultdict(list)
    for rv in c.get("reviews") or []:
        for item, x in (rv.get("corrections") or {}).items():
            out[item].append(
                (
                    x["n"],
                    {
                        "words": x["words"],
                        "written_at": x["written_at"],
                        "review": rv["id"],
                    },
                )
            )
    return {k: [x for _, x in sorted(v, key=lambda t: -t[0])] for k, v in out.items()}


def _map(c, reads):
    """(the knowledge answer, the open gaps as {(item, session, 4H)})."""
    budget = [reads]
    obs = observations(c)
    inst = instances(c, budget)
    names, order = names_and_order(c, obs)
    words = his_words(c)
    sess_order = [k for k, _ in S.CHECKPOINTS]
    items, open_gaps = [], set()
    for item in order:
        mine = [o for o in obs if o["item"] == item]
        counts = collections.Counter(
            (o["session"], o["htf"]) for o in mine if o["session"] and o["htf"]
        )
        shown = {
            (i["key"], i["htf"])
            for i in inst
            if i["htf"] and i["present"] is not None and item in i["present"]
        }
        seen = set(counts) | shown
        covered = {f for f in seen if counts[f] >= COVERED}
        coverage = len(covered) / len(seen) if seen else 0.0
        gaps = sorted(
            (f for f in shown if counts[f] == 0),
            key=lambda f: (sess_order.index(f[0]), HTF.index(f[1])),
        )
        open_gaps |= {(item, k, h) for k, h in gaps}
        n, hits = _guesses(mine, inst)
        conf = wilson(hits, n)
        name = name_of(item, names=names)
        items.append(
            {
                "key": item,
                "name": name,
                "observations": len(mine),
                "facets": {"seen": len(seen), "covered": len(covered)},
                "coverage": round(coverage, 4),
                "guesses": {"n": n, "hits": hits},
                "confidence": round(conf, 4),
                "known": coverage >= 1 and conf >= BAR,
                "gaps": [_gap_line(name, k, h) for k, h in gaps],
                "his_words": words.get(item, []),
            }
        )
    used = [x for x in items if x["observations"]]
    return {
        "level": LEVEL,
        "bar": BAR,
        "items": items,
        "next_open": bool(used) and all(x["known"] for x in used),
    }, open_gaps


READS_FOR_EXPECT = 4  # facts read for what a round expects


def expect(c, rid, reads=READS_FOR_EXPECT):
    """[{item, name, session, p}]: the items the system expects him to mark in the next of his sessions, with the share
    the map's guess gives (_share, yes at 0.5 or more), the likeliest first. The session is the one he is in when it began
    by the day's moment and he has drawn nothing in it yet, else the next to begin. The 4H swing is read at the session's
    start when the day has reached it, else at the moment: never a candle the day has not reached. [] with no history."""
    r = c["rounds"][rid]
    moment = r["moment"]
    drawn = [
        d.get("at") for d in r.get("drawings") or [] if isinstance(d.get("at"), int)
    ]
    target = None
    for key, s, e in windows(c, r["date"]):
        if s <= moment < e and not any(s <= at < e for at in drawn):
            target = (key, s, e)
            break
        if s > moment:
            target = (key, s, e)
            break
    obs = observations(c)
    if target is None or not obs:
        return []
    key, s, e = target
    budget = [reads]
    sm = _summary(r["coin"], min(s, moment), budget)
    if not sm or sm[0] is None:
        return []
    start = S.day_bounds(r["date"])[0]
    moves = r.get("moved") or []
    if start >= s:
        g = int(rid[1:])
    else:
        g = next((n for n, to in moves if to >= s), None)
    if g is None:
        g = math.inf  # not reached yet: every answer written so far was written before
    inst = instances(c, budget)
    i = {"round": rid, "key": key, "s": s, "e": e, "g": g, "p": None, "htf": sm[0]}
    names, order = names_and_order(c, obs)
    out = []
    for item in order:
        share = _share([o for o in obs if o["item"] == item], inst, i)
        if share is not None and share >= 0.5:
            out.append(
                {
                    "item": item,
                    "name": name_of(item, names=names),
                    "session": key,
                    "p": round(share, 4),
                }
            )
    out.sort(key=lambda x: -x["p"])
    return out


def knowledge(c, reads=READS_PER_MAP):
    return _map(c, reads)[0]


def open_gaps(c, reads=READS_FOR_GAPS):
    return _map(c, reads)[1]


# ---- the day that fills gaps
def pick(c, choices, seed, gaps, reads=READS_PER_DEAL):
    """The (market, date) to deal: of the plain draw and a seeded sample of the others (DEAL_SAMPLE in all), the one whose
    facts at his session starts hold the most open gaps, the earlier in the sample on a tie. The plain draw when nothing
    is known, nothing is read or no day holds a gap."""
    plain = choices[seed % len(choices)]
    if not gaps:
        return plain

    def rank(x):
        return hashlib.sha256(f"{seed}|{x[0]}|{x[1]}".encode("utf-8")).hexdigest()

    others = sorted((x for x in choices if x != plain), key=rank)
    sample = [plain] + others[: DEAL_SAMPLE - 1]
    keys = {k for _, k, _ in gaps}
    budget, best = [reads], (0, plain)
    for coin, date in sample:
        score = 0
        for key, s, _ in windows(c, date):
            if key not in keys:
                continue
            sm = _summary(coin, s, budget)
            if sm:
                score += sum(
                    1 for it, k, h in gaps if k == key and h == sm[0] and it in sm[1]
                )
        if score > best[0]:
            best = (score, (coin, date))
    return best[1]
