"""His why as claims (PLAN.md Chapter 5, Claims): each sentence of his why becomes claims of a fixed list, in plain code,
so it works with AI switched off. The list grows only when he approves a new type. A sentence no type covers is a
candidate for a new type, said, never dropped.

    parse(text) -> {"claims": [{"type", "params", "words"}], "candidates": [sentence], "sentences": n}

A sentence is cut into clauses (at commas, "and", "but", "so", "then"), and each clause is read once:
  a stop, a target or a skip takes the clause whole, its level a parameter ("stop above the previous day high")
  a Fibonacci or a ratio is a tool ("entry at the 0.62 of this leg")
  else bias, trigger, level and zone are read side by side ("Asia low got swept": a trigger and a level)
A bias needs a timeframe and a structure word or "is" ("1H swing is bearish", "Daily is bullish"), so "5m CHoCH up" is
a trigger only. A trigger needs its timeframe, but a sweep of a named level does not ("Asia low got swept"). The
clauses of one sentence give one claim a type, each filling the other's empty parameters."""

import re

TYPES = ("bias", "trigger", "level", "zone", "tool", "stop", "target", "skip")

_TF = [
    (r"\b1[ -]?m(in(ute)?s?)?\b|\bone minute\b", "1m"),
    (r"\b5[ -]?m(in(ute)?s?)?\b|\bfive minutes?\b", "5m"),
    (r"\b15[ -]?m(in(ute)?s?)?\b|\bfifteen minutes?\b", "15m"),
    (r"\b30[ -]?m(in(ute)?s?)?\b|\bthirty minutes?\b", "30m"),
    (r"\b1[ -]?h(our)?s?\b|\bh1\b|\bone hour\b|\bhourly\b", "1h"),
    (r"\b4[ -]?h(our)?s?\b|\bh4\b|\bfour hours?\b", "4h"),
    (r"\bdaily\b|\b1d\b|\bd1\b", "1d"),
    (r"\bweekly\b|\b1w\b", "1w"),
    (r"\bhtf\b|\bhigher time ?frames?\b", "htf"),
]
# his named levels: the longest name first, so "previous day high" is never read as "day high"
_LEVELS = [
    (
        r"\b(previous|prior|yesterday'?s?) ?(day|daily) high\b|\bpdh\b",
        "previous day high",
    ),
    (
        r"\b(previous|prior|yesterday'?s?) ?(day|daily) low\b|\bpdl\b",
        "previous day low",
    ),
    (r"\b(previous|prior|last) ?week'?s? high\b|\bpwh\b", "previous week high"),
    (r"\b(previous|prior|last) ?week'?s? low\b|\bpwl\b", "previous week low"),
    (r"\bweekly high\b", "weekly high"),
    (r"\bweekly low\b", "weekly low"),
    (r"\bdaily high\b", "daily high"),
    (r"\bdaily low\b", "daily low"),
    (r"\basian? (session |range )?high\b", "Asia high"),
    (r"\basian? (session |range )?low\b", "Asia low"),
    (r"\blondon high\b", "London high"),
    (r"\blondon low\b", "London low"),
    (r"\bnew york high\b|\bny high\b", "New York high"),
    (r"\bnew york low\b|\bny low\b", "New York low"),
    (r"\bequal highs\b", "equal highs"),
    (r"\bequal lows\b", "equal lows"),
    (r"\b(swing|internal) high\b", "swing high"),
    (r"\b(swing|internal) low\b", "swing low"),
    (r"\bsupport\b", "support"),
    (r"\bresistance\b", "resistance"),
    (r"\bliquidity (above|below)\b", "liquidity"),
]
_ZONES = [
    (r"\bfvg\b|\bfair value gap\b|\bimbalance\b", "fair value gap"),
    (r"\border ?block\b|\bob\b", "order block"),
    (r"\bsupply( zone)?\b", "supply"),
    (r"\bdemand( zone)?\b", "demand"),
    (r"\bpremium\b", "premium"),
    (r"\bdiscount\b", "discount"),
]
_RATIO = r"\b0?\.(5|618|62|705|79|382|786)\b(?!\s?%)|\b(50|61\.8|70\.5|79) ?%"
_TOOL = rf"\bfib(onacci)?\b|\bgolden pocket\b|\bequilibrium\b|{_RATIO}"
_STOP = r"\bstop(?! hunt)\b|\bsl\b|\binvalidation\b"
_TARGET = (
    r"\btarget(ed|ing|s)?\b|\btp\b|\btake profit\b|\btook profit\b|\btaking profit\b|\bquick win\b|\brunner\b"
    r"|\bpartials?\b|\b\d+(\.\d+)? ?r\b|\b(rr|r:r|risk reward)\b"
)
_SKIP = (
    r"\bskip(ped|ping)?\b|\bno trade\b|\bpass(ed)?\b(?! (through|above|below|over|under|into)\b)|\bdidn'?t take\b"
    r"|\bdid not take\b|\btoo deep\b|\bno reaction\b|\bchop(py)?\b|\bnothing clean\b|\btoo late\b|\btoo far\b"
    r"|\bwindow was ending\b|\bsession was ending\b"
)
_STRUCT = r"\bswing\b|\binternal\b|\bstructure\b|\btrend\b|\bbias\b|\bema\b"
_ADJ = r"\b(bullish|bearish|uptrend|downtrend)\b"
_DIR = r"\b(bullish|bearish|up|down|long|short|uptrend|downtrend)\b"
_SAID = r"\b(is|are|was|turned)\b"
_EVENT = [
    (
        r"\bchoch\b|\bchange of character\b|\bflip(ped|s)?\b|\bmss\b|\bmarket structure shift\b",
        "CHoCH",
    ),
    (r"\bbos\b|\bbreak of structure\b|\bbroke structure\b", "BOS"),
]
_SWEEP = (
    r"\bswe(e)?pt?\b|\bsweep(s|ing)?\b|\bgrab(bed)?\b|\braid(ed)?\b|\btaken\b|\bstop hunt\b"
    r"|\btook\b(?! (profit|partials|the long|the short|the trade|it)\b)"
)


def _find(pairs, s):
    return next((name for pat, name in pairs if re.search(pat, s)), None)


def _dir(s):
    """The direction a clause says: the word after the structure it names when it names one ("Short because the 1H
    swing is bullish" is a swing up), else the first. "not" or "no longer" before it gives "not up" or "not down"."""
    found = list(re.finditer(_DIR, s))
    if not found:
        return None
    st = re.search(r"\b(swing|internal|ema|structure|trend)\b", s)
    m = next((x for x in found if st and x.start() > st.start()), found[0])
    d = "up" if m.group(1) in ("bullish", "up", "long", "uptrend") else "down"
    before = s[max(0, m.start() - 16) : m.start()]
    return (
        f"not {d}"
        if re.search(r"\b(not|no longer|isn'?t|wasn'?t|never)\b", before)
        else d
    )


def _r(s):
    m = re.search(r"\b(\d+(\.\d+)?) ?r\b", s) or re.search(
        r"\b1 ?: ?(\d+(\.\d+)?)\b", s
    )  # "2R", or "RR is 1:3"
    return float(m.group(1)) if m else None


def sentences(text):
    """His why cut into sentences: at a full stop, a question or an exclamation mark, or a new line. A price's dot stays."""
    out = []
    for line in str(text or "").splitlines():
        out += [x.strip() for x in re.split(r"(?<=[.!?])\s+", line) if x.strip()]
    return out


def clauses(sentence):
    return [
        x.strip()
        for x in re.split(r",|;|\bbut\b|\band\b|\bso\b|\bthen\b", sentence.lower())
        if x.strip(" .!?")
    ]


def _bias(c, tf, zone, event):
    """A bias is said: a timeframe with its swing, internal or EMA state, or "Daily is bullish". A break of structure is
    an event: a bias beside it only when its swing or internal state is said ("1H internal turned bearish with a CHoCH")."""
    if not tf or not _dir(c):
        return False
    if event:
        return bool(re.search(r"\b(swing|internal)\b", c) and re.search(_SAID, c))
    if zone:
        return False
    return bool(re.search(_STRUCT, c) or re.search(_ADJ, c) or re.search(_SAID, c))


def _clause(c):
    """The claims of one clause, each {type, params}."""
    tf = _find(_TF, c)
    level = _find(_LEVELS, c)
    if re.search(_STOP, c):
        return [
            {
                "type": "stop",
                "params": {"side": _side(c), "level": level, "tool": _ratio(c)},
            }
        ]
    if re.search(_TARGET, c):
        return [{"type": "target", "params": {"R": _r(c), "level": level, "tf": tf}}]
    if re.search(_SKIP, c):
        return [{"type": "skip", "params": {}}]
    if re.search(_TOOL, c):
        return [
            {"type": "tool", "params": {"tool": "fib", "ratio": _ratio(c), "tf": tf}}
        ]
    out = []
    zone = _find(_ZONES, c)
    event = _find(_EVENT, c)
    sweep = bool(re.search(_SWEEP, c)) and level is not None
    bias_word = re.search(r"\b(long|short|bullish|bearish) bias\b", c)
    if _bias(c, tf, zone, event):
        kind = next(
            (k for k in ("swing", "internal", "ema") if re.search(rf"\b{k}\b", c)), None
        )
        out.append({"type": "bias", "params": {"tf": tf, "kind": kind, "dir": _dir(c)}})
    elif bias_word:
        out.append(
            {
                "type": "bias",
                "params": {"tf": tf, "kind": None, "dir": _dir(bias_word.group(0))},
            }
        )
    if (event and tf) or sweep:
        out.append(
            {
                "type": "trigger",
                "params": {
                    "tf": tf,
                    "event": event or "sweep",
                    "dir": _dir(c) if event else None,
                    "level": level,
                    # the structure that broke, when he names it (the engine reads the internal one)
                    "kind": next(
                        (k for k in ("swing", "internal") if re.search(rf"\b{k}\b", c)),
                        None,
                    )
                    if event
                    else None,
                },
            }
        )
    if level:
        # "close" or "far" is what the check holds the distance to, in Asia ranges (the review of Chapter 5, M5)
        near = (
            True
            if re.search(r"\b(close|near|nearby|right at|just (above|below))\b", c)
            else False
            if re.search(r"\b(far|away|distant)\b", c)
            else None
        )
        out.append({"type": "level", "params": {"name": level, "near": near}})
    if zone:
        out.append({"type": "zone", "params": {"kind": zone, "tf": tf, "dir": _dir(c)}})
    return out


def _side(c):
    m = re.search(r"\b(above|over|behind|beyond|below|under|beneath)\b", c)
    if not m:
        return None
    w = m.group(1)
    return (
        "above"
        if w in ("above", "over")
        else "below"
        if w in ("below", "under", "beneath")
        else "beyond"
    )


def _ratio(c):
    m = re.search(
        r"\b0?\.(5|618|62|705|79|382|786)\b(?!\s?%)", c
    )  # "0.5% above entry" is no ratio
    if m:
        return float("0." + m.group(1))
    m = re.search(r"\b(50|61\.8|70\.5|79) ?%", c)  # "the 50% retrace"
    if m:
        return {"50": 0.5, "61.8": 0.618, "70.5": 0.705, "79": 0.79}[m.group(1)]
    if re.search(r"\bgolden pocket\b", c):
        return 0.62
    if re.search(r"\bequilibrium\b", c):
        return 0.5
    return None


def _of_sentence(s):
    found = []
    for c in clauses(s):
        for x in _clause(c):
            # clauses of one type merge only when they do not disagree ("target the Asia high, about 2R" is one target,
            # "1H swing is bearish, 1H internal is bullish" two biases: the review of Chapter 5, H2)
            same = next(
                (
                    y
                    for y in found
                    if y["type"] == x["type"]
                    and all(
                        y["params"].get(k) in (None, v)
                        for k, v in x["params"].items()
                        if v is not None
                    )
                ),
                None,
            )
            if same is None:
                found.append(x)
            else:
                for k, v in x["params"].items():
                    if same["params"].get(k) is None and v is not None:
                        same["params"][k] = v
    return found


def parse(text):
    """His why as claims, sentence by sentence: each claim with its type, its parameters and his own words. A sentence
    no type covers is a candidate for a new type."""
    claims, candidates, sents = [], [], sentences(text)
    for s in sents:
        found = _of_sentence(s)
        if not found:
            candidates.append(s)
        claims += [{**x, "words": s} for x in found]
    return {"claims": claims, "candidates": candidates, "sentences": len(sents)}


def types_of(sentence):
    """The claim types one sentence maps to, in the list's order (for the tests)."""
    got = {x["type"] for x in _of_sentence(sentence)}
    return [t for t in TYPES if t in got]


# ---- each claim against the engine at the cursor (PLAN.md Chapter 5, Claims: "What the engine checks")
DAY = 86400000
# the minutes his levels are read from: the previous week whole from any cursor, Sunday 23:59 too (review 5, M2)
LEVELS_SPAN = 15 * DAY
HOUR = 3600000
_TF_STATE = {"htf": "4h"}  # "HTF" is read on the 4H


def levels_at(rows, at):
    """His named levels at the cursor, from the 1m candles before it: each {price, swept}. A session's high and low come
    from its last box (reviews_clock.sessions), the previous Berlin day and week from their minutes. Swept: a minute after
    the level was made, before the cursor, traded beyond it."""
    import reviews_clock as RC

    rows = [r for r in rows or [] if r[0] < at]
    out = {}

    def put(name, price, made, side):
        if price is None:
            return
        after = [r for r in rows if r[0] > made]
        swept = any((r[2] > price) if side == "high" else (r[3] < price) for r in after)
        out[name] = {
            "price": price,
            "swept": swept,
            "made": made,
        }  # made: kept on the server, never shown

    for box in reversed(RC.sessions(rows, at, keep=40, raw=True)):
        name = {"Asia": "Asia", "London": "London", "New York AM": "New York"}.get(
            box["name"]
        )
        if name and f"{name} high" not in out:
            put(f"{name} high", box["high"], box["_hiAt"], "high")
            put(f"{name} low", box["low"], box["_loAt"], "low")

    def day_of(t):
        return (t + RC.berlin_offset_hours(t) * HOUR) // DAY

    today = day_of(at)
    for name, pick in (
        ("previous day", lambda d: d == today - 1),
        ("previous week", lambda d: (d + 3) // 7 == (today + 3) // 7 - 1),
    ):
        span = [r for r in rows if pick(day_of(r[0]))]
        if span:
            hi = max(span, key=lambda r: r[2])
            lo = min(span, key=lambda r: r[3])
            put(f"{name} high", hi[2], hi[0], "high")
            put(f"{name} low", lo[3], lo[0], "low")
    return out


def first_cross(rows, level, high):
    """The first minute after a level was made that traded through it, or None (the review of Chapter 5, M3: never a
    minute before the level was there)."""
    made = level.get("made", -1)
    hit = next(
        (
            r
            for r in rows
            if r[0] > made
            and (r[2] > level["price"] if high else r[3] < level["price"])
        ),
        None,
    )
    return hit[0] if hit else None


_TF_MS = {
    "1m": 60000,
    "5m": 300000,
    "15m": 900000,
    "30m": 1800000,
    "1h": 3600000,
    "4h": 14400000,
    "1d": 86400000,
}
RECENT_CANDLES = (
    12  # a break he names as his trigger is one of the last 12 candles of its timeframe
)


def _ago(ms):
    m = round(ms / 60000)
    return f"{m} minutes ago" if m < 120 else f"{round(m / 60)} hours ago"


def _pct(a, b):
    return round(100 * (a - b) / b, 2)


def _away(level, price):
    d = _pct(level, price)
    return f"{abs(d):.2f}% {'above' if d > 0 else 'below'}"


def check(claims, state, levels, price, pos=None):
    """Each claim with the engine's value beside it and whether they agree: {**claim, "engine": words or None, "agree":
    True, False or None}. None: the engine has no answer for it, said so. Never a price: directions, distances in
    percent and R, so a blind window shows nothing it should not. state: the entry state at the cursor
    (tools/entry-state.js), levels: levels_at(), price: the price now, pos: his position {side, entry, stop, target}."""
    out = []
    for c in claims:
        p, t = c["params"], c["type"]
        engine = agree = None
        f = (state or {}).get(_TF_STATE.get(p.get("tf"), p.get("tf"))) or {}
        if t == "bias" and f:
            kind = p.get("kind") or "swing"
            v = (
                f["internal"]["state"]
                if kind == "internal"
                else f["ema"]["state"]
                if kind == "ema"
                else f["swing"]["bias"]
            )
            engine = f"{p['tf'].upper() if p['tf'] != '1d' else 'Daily'} {kind} {v}"
            want = p.get("dir") or ""
            agree = v != want[4:] if want.startswith("not ") else v == want
        elif (
            t == "trigger"
            and p.get("event") in ("CHoCH", "BOS")
            and p.get("kind") == "swing"
        ):
            engine = "the engine reads the breaks of internal structure only"  # no answer, said (M4)
        elif t == "trigger" and p.get("event") in ("CHoCH", "BOS") and f:
            lb = f["internal"].get("lastBreak")
            age = (
                f["closedTo"] - lb["at"]
                if lb
                and isinstance(f.get("closedTo"), (int, float))
                and lb.get("at") is not None
                else None
            )
            engine = (
                (
                    f"last break {lb['kind']} {lb['dir']}"
                    + (f", {_ago(age)}" if age is not None else "")
                )
                if lb
                else "no break yet"
            )
            # the break he names is a recent one: within the last candles of its timeframe (the review of Chapter 5, M4)
            recent = age is None or age <= RECENT_CANDLES * _TF_MS.get(
                p.get("tf"), 300000
            )
            agree = bool(
                lb
                and lb["kind"] == p["event"]
                and (p.get("dir") is None or lb["dir"] == p["dir"])
                and recent
            )
        elif (
            t == "trigger"
            and p.get("event") == "sweep"
            and p.get("level") in (levels or {})
        ):
            lv = levels[p["level"]]
            engine = f"{p['level']} {'swept' if lv['swept'] else 'not swept'}"
            agree = lv["swept"]
        elif t == "level" and p.get("name") in (levels or {}) and price:
            lv = levels[p["name"]]
            # its distance in percent and in Asia ranges: "close" agrees within one range, "far" beyond it (M5)
            hi, lo = (
                (levels.get("Asia high") or {}).get("price"),
                (levels.get("Asia low") or {}).get("price"),
            )
            ranges = (
                abs(lv["price"] - price) / (hi - lo) if hi and lo and hi > lo else None
            )
            engine = (
                f"{p['name']} {_away(lv['price'], price)}"
                + (f", {ranges:.1f} Asia ranges" if ranges is not None else "")
                + f", {'swept' if lv['swept'] else 'not swept'}"
            )
            near = p.get("near")
            agree = None if near is None or ranges is None else (ranges <= 1) == near
        elif t == "zone" and p.get("kind") == "fair value gap":
            g = (state or {}).get(p.get("tf") or "15m") or {}
            fvg = g.get("fvg") or {}
            if fvg.get("inside"):
                engine, agree = (
                    f"inside a {fvg['inside']['dir']} gap",
                    p.get("dir")
                    in (None, "up" if fvg["inside"]["dir"] == "bullish" else "down"),
                )
            elif g:
                near = [z for z in (fvg.get("above"), fvg.get("below")) if z]
                engine = (
                    ", ".join(
                        f"a {z['dir']} gap {_away((z['lo'] + z['hi']) / 2, price)}"
                        for z in near
                    )
                    or "no gap drawn"
                )
                agree = False
        elif t == "stop" and pos:
            lv = (levels or {}).get(p.get("level"))
            if lv:
                beyond = (
                    pos["stop"] > lv["price"]
                    if pos["side"] == "short"
                    else pos["stop"] < lv["price"]
                )
                engine = f"stop {abs(_pct(pos['stop'], lv['price'])):.2f}% {'beyond' if beyond else 'inside'} the {p['level']}"
                # the side he says, above or below, is checked too (the review of Chapter 5, L6)
                side = p.get("side")
                on_side = (
                    (pos["stop"] > lv["price"])
                    if side == "above"
                    else (pos["stop"] < lv["price"])
                    if side == "below"
                    else True
                )
                agree = beyond and on_side
            else:
                engine = (
                    f"stop {abs(_pct(pos['stop'], pos['entry'])):.2f}% from the entry"
                )
        elif t == "target" and pos:
            r = abs(pos["target"] - pos["entry"]) / abs(pos["entry"] - pos["stop"])
            lv = (levels or {}).get(p.get("level"))
            engine = f"target {r:.1f}R" + (
                f", {abs(_pct(pos['target'], lv['price'])):.2f}% from the {p['level']}"
                if lv
                else ""
            )
            if p.get("R") is not None:
                agree = abs(r - p["R"]) <= 0.25
            elif lv:
                agree = abs(_pct(pos["target"], lv["price"])) <= 0.2
        out.append({**c, "engine": engine, "agree": agree})
    return out
