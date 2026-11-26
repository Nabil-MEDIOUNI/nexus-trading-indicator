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
    (r"\b1 ?m(in)?\b|\b1-minute\b", "1m"),
    (r"\b5 ?m(in)?\b", "5m"),
    (r"\b15 ?m(in)?\b", "15m"),
    (r"\b30 ?m(in)?\b", "30m"),
    (r"\b1 ?h(our)?\b|\bh1\b", "1h"),
    (r"\b4 ?h(our)?\b|\bh4\b", "4h"),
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
    (r"\basian? high\b", "Asia high"),
    (r"\basian? low\b", "Asia low"),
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
_RATIO = r"\b0?\.(5|618|62|705|79|382|786)\b|\b(50|61\.8|70\.5|79) ?%"
_TOOL = rf"\bfib(onacci)?\b|\bgolden pocket\b|\bequilibrium\b|{_RATIO}"
_STOP = r"\bstop(?! hunt)\b|\bsl\b|\binvalidation\b"
_TARGET = r"\btarget(ed|ing|s)?\b|\btp\b|\btake profit\b|\bquick win\b|\brunner\b|\bpartials?\b|\b\d+(\.\d+)? ?r\b"
_SKIP = (
    r"\bskip(ped|ping)?\b|\bno trade\b|\bpass(ed)?\b|\bdidn'?t take\b|\bdid not take\b|\btoo deep\b|\bno reaction\b"
    r"|\bchop(py)?\b|\bnothing clean\b|\bnews\b|\btoo late\b|\btoo far\b|\bwindow was ending\b|\bsession was ending\b"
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
_SWEEP = r"\bswe(e)?pt?\b|\bsweep(s|ing)?\b|\bgrab(bed)?\b|\braid(ed)?\b|\btook\b|\btaken\b|\bstop hunt\b"


def _find(pairs, s):
    return next((name for pat, name in pairs if re.search(pat, s)), None)


def _dir(s):
    m = re.search(_DIR, s)
    if not m:
        return None
    return "up" if m.group(1) in ("bullish", "up", "long", "uptrend") else "down"


def _r(s):
    m = re.search(r"\b(\d+(\.\d+)?) ?r\b", s)
    return float(m.group(1)) if m else None


def sentences(text):
    """His why cut into sentences: at a full stop, a question or an exclamation mark, or a new line. A price's dot stays."""
    out = []
    for line in str(text or "").splitlines():
        out += [
            x.strip() for x in re.split(r"(?<=[.!?])\s+(?=[A-Z0-9])", line) if x.strip()
        ]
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
                },
            }
        )
    if level:
        out.append({"type": "level", "params": {"name": level}})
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
    m = re.search(r"\b0?\.(5|618|62|705|79|382|786)\b", c)
    if m:
        return float("0." + m.group(1))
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
        out[name] = {"price": price, "swept": swept}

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
            agree = v == p.get("dir")
        elif t == "trigger" and p.get("event") in ("CHoCH", "BOS") and f:
            lb = f["internal"].get("lastBreak")
            engine = f"last break {lb['kind']} {lb['dir']}" if lb else "no break yet"
            agree = bool(
                lb
                and lb["kind"] == p["event"]
                and (p.get("dir") is None or lb["dir"] == p["dir"])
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
            engine = f"{p['name']} {_away(lv['price'], price)}, {'swept' if lv['swept'] else 'not swept'}"
            agree = True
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
                agree = beyond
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
